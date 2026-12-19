from datetime import timedelta
from django.conf import settings
from django.contrib.auth import authenticate, get_user_model, login, logout, update_session_auth_hash
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.mail import send_mail
from django.db.models import Q
from django.middleware.csrf import get_token, rotate_token
from django.utils import timezone
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from django.utils.decorators import method_decorator
from rest_framework import generics, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from .audit import get_client_ip, record_audit_log
from .models import AdminProfile, AuditLog, PanelRole, PanelSecurityPolicy
from .permissions import (
    CAPABILITY_CATALOG,
    ROLE_PERMISSIONS,
    HasPanelCapability,
    IsPanelUser,
    ensure_default_panel_roles,
    get_allowed_km_products,
    get_effective_capabilities,
    get_effective_data_scope,
    get_role_capabilities,
    get_user_profile,
)
from .serializers import (
    AuditLogSerializer,
    PanelLoginSerializer,
    PanelRoleSerializer,
    PanelSecurityPolicySerializer,
    PanelUserSerializer,
    PasswordChangeSerializer,
)
from .totp import build_provisioning_uri, generate_totp_secret, verify_totp_code

User = get_user_model()


class PanelLoginRateThrottle(AnonRateThrottle):
    scope = 'panel_login'
    rate = '10/minute'


class PanelCsrfThrottle(AnonRateThrottle):
    # Public catalogue traffic must not exhaust panel login prerequisites.
    scope = 'panel_csrf'
    rate = '60/minute'


class CsrfCookieView(APIView):
    throttle_classes = [PanelCsrfThrottle]
    permission_classes = [permissions.AllowAny]

    @method_decorator(ensure_csrf_cookie)
    def get(self, request):
        return Response({'csrfToken': get_token(request)})


class PanelLoginView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [PanelLoginRateThrottle]

    @method_decorator(csrf_protect)
    def post(self, request):
        serializer = PanelLoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        username = serializer.validated_data['username'].strip()
        password = serializer.validated_data['password']
        otp_code = (serializer.validated_data.get('otp_code') or '').strip()

        policy = PanelSecurityPolicy.get_active()
        candidate_user = User.objects.filter(username=username).first()
        profile = get_user_profile(candidate_user) if candidate_user else None

        if profile and profile.is_locked():
            record_audit_log(
                request=request,
                actor=candidate_user,
                actor_username=username,
                action='login_failed',
                resource_type='auth_session',
                summary=f'Blocked login attempt during active lockout for {username}',
            )
            return Response(
                {
                    'detail': 'Account temporarily locked due to repeated failed attempts. Please wait or contact a Super Admin.',
                    'locked_until': profile.locked_until,
                },
                status=status.HTTP_423_LOCKED,
            )

        user = authenticate(request, username=username, password=password)
        if not user or not user.is_active:
            if profile:
                profile.failed_login_attempts += 1
                if profile.failed_login_attempts >= policy.max_failed_attempts:
                    profile.locked_until = timezone.now() + timedelta(minutes=policy.lockout_minutes)
                profile.save(update_fields=['failed_login_attempts', 'locked_until', 'updated_at'])

            record_audit_log(
                request=request,
                actor=candidate_user if candidate_user else None,
                actor_username=username,
                action='login_failed',
                resource_type='auth_session',
                summary=f'Invalid panel login attempt for "{username}"',
            )
            return Response(
                {'detail': 'Invalid username or password.'},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        profile = get_user_profile(user)
        if profile is None:
            record_audit_log(
                request=request,
                actor=user,
                action='login_failed',
                resource_type='auth_session',
                summary=f'User "{username}" attempted panel login without an assigned AdminProfile',
            )
            return Response(
                {'detail': 'This account is not authorized for KDR Panel access.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        if profile.mfa_enabled:
            if not otp_code:
                return Response(
                    {'mfa_required': True, 'detail': 'Enter your 6-digit authenticator verification code.'},
                    status=status.HTTP_202_ACCEPTED,
                )
            if not verify_totp_code(profile.mfa_secret, otp_code):
                profile.failed_login_attempts += 1
                if profile.failed_login_attempts >= policy.max_failed_attempts:
                    profile.locked_until = timezone.now() + timedelta(minutes=policy.lockout_minutes)
                profile.save(update_fields=['failed_login_attempts', 'locked_until', 'updated_at'])
                record_audit_log(
                    request=request,
                    actor=user,
                    action='login_failed',
                    resource_type='auth_session',
                    summary=f'Invalid MFA code provided by "{username}"',
                )
                return Response({'detail': 'Invalid MFA verification code.'}, status=status.HTTP_401_UNAUTHORIZED)

        login(request, user)
        rotate_token(request)
        request.session.set_expiry(policy.session_timeout_minutes * 60)

        profile.failed_login_attempts = 0
        profile.locked_until = None
        profile.last_login_ip = get_client_ip(request)
        profile.save(update_fields=['failed_login_attempts', 'locked_until', 'last_login_ip', 'updated_at'])

        record_audit_log(
            request=request,
            actor=user,
            action='login_success',
            resource_type='auth_session',
            resource_id=user.id,
            summary=f'Authenticated into KDR Panel ({profile.get_role_display()})',
        )

        return Response(
            {
                'user': PanelUserSerializer(user).data,
                'mfa_setup_recommended': bool(
                    policy.require_mfa_for_super_admin
                    and profile.role == AdminProfile.ROLE_SUPER_ADMIN
                    and not profile.mfa_enabled
                ),
            }
        )


class PanelLogoutView(APIView):
    permission_classes = [IsPanelUser]

    def post(self, request):
        record_audit_log(
            request=request,
            actor=request.user,
            action='logout',
            resource_type='auth_session',
            resource_id=request.user.id,
            summary=f'{request.user.username} logged out of KDR Panel',
        )
        logout(request)
        return Response({'success': True})


class PanelMeView(APIView):
    permission_classes = [IsPanelUser]

    def get(self, request):
        policy = PanelSecurityPolicy.get_active()
        profile = get_user_profile(request.user)
        return Response(
            {
                'user': PanelUserSerializer(request.user).data,
                'capabilities': sorted(get_effective_capabilities(profile)),
                'data_scope': get_effective_data_scope(profile),
                'allowed_products': get_allowed_km_products(profile),
                'timezone': profile.timezone if profile else 'Asia/Kolkata',
                'policy': PanelSecurityPolicySerializer(policy).data,
                'mfa_setup_recommended': bool(
                    policy.require_mfa_for_super_admin
                    and profile.role == AdminProfile.ROLE_SUPER_ADMIN
                    and not profile.mfa_enabled
                ),
            }
        )


class PanelPasswordChangeView(APIView):
    permission_classes = [IsPanelUser]

    def post(self, request):
        serializer = PasswordChangeSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        if not request.user.check_password(serializer.validated_data['current_password']):
            return Response(
                {'current_password': ['Current password is incorrect.']},
                status=status.HTTP_400_BAD_REQUEST,
            )
        request.user.set_password(serializer.validated_data['new_password'])
        request.user.save(update_fields=['password'])
        update_session_auth_hash(request, request.user)
        profile = get_user_profile(request.user)
        if profile and profile.must_rotate_password:
            profile.must_rotate_password = False
            profile.save(update_fields=['must_rotate_password', 'updated_at'])

        record_audit_log(
            request=request,
            actor=request.user,
            action='security_change',
            resource_type='admin_user',
            resource_id=request.user.id,
            summary='Password updated by user',
        )
        return Response({'success': True, 'message': 'Password updated cleanly.'})


class PanelPasswordResetRequestView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [PanelLoginRateThrottle]

    def post(self, request):
        email = (request.data.get('email') or '').strip()
        if email:
            user = User.objects.filter(email__iexact=email, is_active=True, panel_profile__isnull=False).first()
            if user:
                uid = urlsafe_base64_encode(force_bytes(user.pk))
                token = default_token_generator.make_token(user)
                panel_origin = getattr(settings, 'PANEL_PUBLIC_URL', 'https://admin.kdrsoftwares.in')
                reset_link = f'{panel_origin}/reset-password?uid={uid}&token={token}'
                send_mail(
                    subject='KDR Panel — Password Reset Request',
                    message=(
                        f'Hello {user.username},\n\n'
                        f'Use the link below to reset your KDR Panel password:\n{reset_link}\n\n'
                        'If you did not request this, please ignore this email.'
                    ),
                    from_email=settings.DEFAULT_FROM_EMAIL,
                    recipient_list=[user.email],
                    fail_silently=True,
                )
        return Response(
            {'detail': 'If an authorized panel account matches that email, reset instructions were queued.'}
        )


class PanelPasswordResetConfirmView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [PanelLoginRateThrottle]

    def post(self, request):
        uid = request.data.get('uid', '')
        token = request.data.get('token', '')
        new_password = request.data.get('new_password', '')
        try:
            user_id = force_str(urlsafe_base64_decode(uid))
            user = User.objects.get(pk=user_id, is_active=True)
        except Exception:
            return Response({'detail': 'Invalid or expired reset link.'}, status=status.HTTP_400_BAD_REQUEST)

        if not default_token_generator.check_token(user, token):
            return Response({'detail': 'Invalid or expired reset token.'}, status=status.HTTP_400_BAD_REQUEST)

        from django.contrib.auth.password_validation import validate_password
        from rest_framework.exceptions import ValidationError as DRFValidationError

        try:
            validate_password(new_password, user=user)
        except DjangoValidationError as exc:
            raise DRFValidationError({'detail': ' '.join(exc.messages), 'new_password': exc.messages})
        user.set_password(new_password)
        user.save(update_fields=['password'])
        record_audit_log(
            request=request,
            actor=user,
            action='security_change',
            resource_type='admin_user',
            resource_id=user.id,
            summary='Password reset completed via verified token',
        )
        return Response({'success': True})


class PanelMFASetupView(APIView):
    permission_classes = [IsPanelUser]

    def get(self, request):
        profile = get_user_profile(request.user)
        if not profile.mfa_secret:
            profile.mfa_secret = generate_totp_secret()
            profile.save(update_fields=['mfa_secret', 'updated_at'])
        return Response(
            {
                'mfa_enabled': profile.mfa_enabled,
                'secret': profile.mfa_secret if not profile.mfa_enabled else '',
                'provisioning_uri': (
                    build_provisioning_uri(profile.mfa_secret, request.user.username)
                    if not profile.mfa_enabled
                    else ''
                ),
            }
        )

    def post(self, request):
        profile = get_user_profile(request.user)
        action_mode = request.data.get('action', 'enable')
        otp_code = (request.data.get('otp_code') or '').strip()
        password = request.data.get('password', '')

        if not request.user.check_password(password):
            return Response({'detail': 'Current password verification failed.'}, status=status.HTTP_400_BAD_REQUEST)

        if action_mode == 'enable':
            if not verify_totp_code(profile.mfa_secret, otp_code):
                return Response({'detail': 'Invalid 6-digit authenticator code.'}, status=status.HTTP_400_BAD_REQUEST)
            profile.mfa_enabled = True
            profile.save(update_fields=['mfa_enabled', 'updated_at'])
            record_audit_log(
                request=request,
                actor=request.user,
                action='security_change',
                resource_type='mfa',
                resource_id=request.user.id,
                summary=f'TOTP MFA enabled for {request.user.username}',
            )
            return Response({'mfa_enabled': True})

        if action_mode == 'disable':
            profile.mfa_enabled = False
            profile.mfa_secret = ''
            profile.save(update_fields=['mfa_enabled', 'mfa_secret', 'updated_at'])
            record_audit_log(
                request=request,
                actor=request.user,
                action='security_change',
                resource_type='mfa',
                resource_id=request.user.id,
                summary=f'TOTP MFA disabled for {request.user.username}',
            )
            return Response({'mfa_enabled': False})

        return Response({'detail': 'Unsupported action.'}, status=status.HTTP_400_BAD_REQUEST)


class PanelUserViewSet(viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    required_capability = 'users.manage'
    serializer_class = PanelUserSerializer
    queryset = User.objects.select_related('panel_profile').filter(panel_profile__isnull=False).order_by('id')

    def _is_actor_super_admin(self) -> bool:
        profile = get_user_profile(self.request.user)
        return bool(
            self.request.user.is_superuser
            or (profile and profile.role == AdminProfile.ROLE_SUPER_ADMIN)
        )

    def _guard_super_admin_escalation(self, target_user=None, serializer=None):
        from rest_framework.exceptions import PermissionDenied

        if self._is_actor_super_admin():
            return
        if target_user is not None:
            t_prof = getattr(target_user, 'panel_profile', None)
            if target_user.is_superuser or (t_prof and t_prof.role == AdminProfile.ROLE_SUPER_ADMIN):
                raise PermissionDenied('Only a Super Admin may modify, suspend, reset, or delete a Super Admin account.')
        if serializer is not None:
            prof_data = serializer.validated_data.get('panel_profile', {})
            custom_role = prof_data.get('custom_role')
            req_role = custom_role.slug if custom_role else prof_data.get('role')
            if req_role == AdminProfile.ROLE_SUPER_ADMIN:
                raise PermissionDenied('Only a Super Admin may assign the Super Admin role.')
            actor_caps = get_effective_capabilities(get_user_profile(self.request.user))
            extra_caps = set(prof_data.get('extra_capabilities') or [])
            disallowed = extra_caps - actor_caps
            if disallowed:
                raise PermissionDenied(f'Cannot grant capabilities you do not hold: {", ".join(sorted(disallowed))}')

    def perform_create(self, serializer):
        self._guard_super_admin_escalation(serializer=serializer)
        user = serializer.save()
        record_audit_log(
            request=self.request,
            action='user_create',
            resource_type='admin_user',
            resource_id=user.id,
            summary=f'Created panel user "{user.username}" as {user.panel_profile.role}',
            after_data={'username': user.username, 'role': user.panel_profile.role, 'is_active': user.is_active},
        )

    def perform_update(self, serializer):
        target = self.get_object()
        self._guard_super_admin_escalation(target_user=target, serializer=serializer)
        old_role = target.panel_profile.role
        old_active = target.is_active
        old_suspended = target.panel_profile.is_suspended
        prof_data = serializer.validated_data.get('panel_profile', {})
        custom_role = prof_data.get('custom_role')
        new_role = custom_role.slug if custom_role else prof_data.get('role', old_role)
        new_active = serializer.validated_data.get('is_active', old_active)
        new_suspended = prof_data.get('is_suspended', old_suspended)

        if target.id == self.request.user.id and (new_role != old_role or not new_active or new_suspended):
            from rest_framework.exceptions import ValidationError

            raise ValidationError('You cannot demote, suspend, or deactivate your own active session.')

        user = serializer.save()
        action_name = 'role_change' if user.panel_profile.role != old_role else 'permission_change'
        record_audit_log(
            request=self.request,
            action=action_name,
            resource_type='admin_user',
            resource_id=user.id,
            summary=f'Updated account "{user.username}"',
            before_data={'role': old_role, 'is_active': old_active},
            after_data={'role': user.panel_profile.role, 'is_active': user.is_active},
        )

    def perform_destroy(self, instance):
        self._guard_super_admin_escalation(target_user=instance)
        if instance.id == self.request.user.id:
            from rest_framework.exceptions import ValidationError

            raise ValidationError('Cannot delete your own logged-in account.')
        super_count = AdminProfile.objects.filter(
            role=AdminProfile.ROLE_SUPER_ADMIN, user__is_active=True
        ).count()
        if instance.panel_profile.role == AdminProfile.ROLE_SUPER_ADMIN and super_count <= 1:
            from rest_framework.exceptions import ValidationError

            raise ValidationError('At least one active Super Admin must remain.')

        username = instance.username
        uid = instance.id
        instance.delete()
        record_audit_log(
            request=self.request,
            action='delete',
            resource_type='admin_user',
            resource_id=uid,
            summary=f'Deleted panel user "{username}"',
        )

    @action(detail=True, methods=['post'])
    def unlock(self, request, pk=None):
        user = self.get_object()
        self._guard_super_admin_escalation(target_user=user)
        profile = user.panel_profile
        profile.failed_login_attempts = 0
        profile.locked_until = None
        profile.is_suspended = False
        profile.save(update_fields=['failed_login_attempts', 'locked_until', 'is_suspended', 'updated_at'])
        record_audit_log(
            request=request,
            action='permission_change',
            resource_type='admin_user',
            resource_id=user.id,
            summary=f'Unlocked panel user "{user.username}"',
        )
        return Response(PanelUserSerializer(user).data)

    @action(detail=True, methods=['post'], url_path='toggle-suspend')
    def toggle_suspend(self, request, pk=None):
        target = self.get_object()
        self._guard_super_admin_escalation(target_user=target)
        if target.id == request.user.id:
            from rest_framework.exceptions import ValidationError
            raise ValidationError('You cannot suspend your own active session.')
        profile = target.panel_profile
        profile.is_suspended = not profile.is_suspended
        profile.save(update_fields=['is_suspended', 'updated_at'])
        record_audit_log(
            request=request,
            action='permission_change',
            resource_type='admin_user',
            resource_id=target.id,
            summary=f'{"Suspended" if profile.is_suspended else "Reactivated"} panel user "{target.username}"',
        )
        return Response(PanelUserSerializer(target).data)

    @action(detail=True, methods=['post'], url_path='reset-password')
    def reset_password(self, request, pk=None):
        target = self.get_object()
        self._guard_super_admin_escalation(target_user=target)
        new_pw = (request.data.get('new_password') or '').strip()
        from django.contrib.auth.password_validation import validate_password
        from rest_framework.exceptions import ValidationError as DRFValidationError

        try:
            validate_password(new_pw, user=target)
        except DjangoValidationError as exc:
            raise DRFValidationError({'detail': ' '.join(exc.messages), 'new_password': exc.messages})
        target.set_password(new_pw)
        target.save(update_fields=['password'])
        profile = target.panel_profile
        profile.must_rotate_password = True
        profile.save(update_fields=['must_rotate_password', 'updated_at'])
        record_audit_log(
            request=request,
            action='security_change',
            resource_type='admin_user',
            resource_id=target.id,
            summary=f'Admin reset temporary password for "{target.username}"',
        )
        return Response({'success': True, 'must_rotate_password': True})


class PanelCapabilitiesView(APIView):
    permission_classes = [IsPanelUser]

    def get(self, request):
        return Response({
            'capabilities': CAPABILITY_CATALOG,
            'data_scopes': [
                {'value': v, 'label': l} for v, l in PanelRole.DATA_SCOPE_CHOICES
            ],
        })


class PanelRoleViewSet(viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'users.manage',
        'POST': 'roles.manage',
        'PUT': 'roles.manage',
        'PATCH': 'roles.manage',
        'DELETE': 'roles.manage',
    }
    serializer_class = PanelRoleSerializer

    def get_queryset(self):
        ensure_default_panel_roles()
        return PanelRole.objects.all().order_by('-is_system', 'name')

    def perform_create(self, serializer):
        role = serializer.save(is_system=False)
        record_audit_log(
            request=self.request,
            action='role_change',
            resource_type='panel_role',
            resource_id=role.id,
            summary=f'Created custom role "{role.name}" ({role.slug})',
            after_data={'capabilities': role.capabilities, 'data_scope': role.data_scope},
        )

    def perform_update(self, serializer):
        from rest_framework.exceptions import PermissionDenied

        instance = self.get_object()
        actor_profile = get_user_profile(self.request.user)
        is_super = bool(self.request.user.is_superuser or (actor_profile and actor_profile.role == AdminProfile.ROLE_SUPER_ADMIN))
        if instance.slug == AdminProfile.ROLE_SUPER_ADMIN and not is_super:
            raise PermissionDenied('Only a Super Admin can edit the Super Admin role template.')
        before = {'capabilities': instance.capabilities, 'data_scope': instance.data_scope}
        role = serializer.save()
        # Keep assigned profiles synced
        for prof in AdminProfile.objects.filter(role=role.slug):
            if prof.custom_role_id != role.id:
                prof.custom_role = role
                prof.save(update_fields=['custom_role', 'updated_at'])
        record_audit_log(
            request=self.request,
            action='permission_change',
            resource_type='panel_role',
            resource_id=role.id,
            summary=f'Updated permissions matrix for role "{role.name}"',
            before_data=before,
            after_data={'capabilities': role.capabilities, 'data_scope': role.data_scope},
        )

    def perform_destroy(self, instance):
        if instance.is_system:
            from rest_framework.exceptions import ValidationError
            raise ValidationError('Built-in role templates cannot be deleted (customize or restore defaults instead).')
        name = instance.name
        rid = instance.id
        instance.delete()
        record_audit_log(
            request=self.request,
            action='delete',
            resource_type='panel_role',
            resource_id=rid,
            summary=f'Deleted custom role "{name}"',
        )

    @action(detail=True, methods=['post'])
    def clone(self, request, pk=None):
        source = self.get_object()
        from django.utils.text import slugify
        new_name = (request.data.get('name') or f'{source.name} Copy').strip()
        base_slug = slugify(new_name).replace('-', '_') or 'custom_role'
        slug = base_slug
        idx = 2
        while PanelRole.objects.filter(slug=slug).exists():
            slug = f'{base_slug}_{idx}'
            idx += 1
        cloned = PanelRole.objects.create(
            slug=slug,
            name=new_name,
            description=source.description,
            is_system=False,
            capabilities=list(source.capabilities or []),
            data_scope=source.data_scope,
            allowed_km_products=list(source.allowed_km_products or []),
            allowed_km_collections=list(source.allowed_km_collections or []),
        )
        record_audit_log(
            request=request,
            action='role_change',
            resource_type='panel_role',
            resource_id=cloned.id,
            summary=f'Cloned role "{source.name}" into "{cloned.name}"',
        )
        return Response(PanelRoleSerializer(cloned).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'], url_path='restore-default')
    def restore_default(self, request, pk=None):
        role = self.get_object()
        if role.slug not in ROLE_PERMISSIONS:
            return Response({'detail': 'Not a built-in role template.'}, status=status.HTTP_400_BAD_REQUEST)
        before = {'capabilities': role.capabilities}
        role.capabilities = sorted(ROLE_PERMISSIONS[role.slug])
        role.save(update_fields=['capabilities', 'updated_at'])
        record_audit_log(
            request=request,
            action='restore',
            resource_type='panel_role',
            resource_id=role.id,
            summary=f'Restored built-in capability defaults for "{role.name}"',
            before_data=before,
            after_data={'capabilities': role.capabilities},
        )
        return Response(PanelRoleSerializer(role).data)


class PanelSecurityPolicyView(APIView):
    permission_classes = [IsPanelUser, HasPanelCapability]
    required_capability = 'security.manage'

    def get(self, request):
        policy = PanelSecurityPolicy.get_active()
        return Response(PanelSecurityPolicySerializer(policy).data)

    def patch(self, request):
        policy = PanelSecurityPolicy.get_active()
        before = PanelSecurityPolicySerializer(policy).data
        serializer = PanelSecurityPolicySerializer(policy, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        record_audit_log(
            request=request,
            action='security_change',
            resource_type='security_policy',
            resource_id=policy.pk,
            summary='Updated global panel security policy',
            before_data=before,
            after_data=serializer.data,
        )
        return Response(serializer.data)


class AuditLogListView(generics.ListAPIView):
    permission_classes = [IsPanelUser, HasPanelCapability]
    required_capability = 'audit.view'
    serializer_class = AuditLogSerializer

    def get_queryset(self):
        qs = AuditLog.objects.all().order_by('-created_at', '-id')
        action_filter = self.request.query_params.get('action')
        resource_filter = self.request.query_params.get('resource_type')
        q = self.request.query_params.get('q')
        if action_filter:
            qs = qs.filter(action=action_filter)
        if resource_filter:
            qs = qs.filter(resource_type=resource_filter)
        if q:
            qs = qs.filter(Q(summary__icontains=q) | Q(actor_username__icontains=q))
        return qs[:250]

