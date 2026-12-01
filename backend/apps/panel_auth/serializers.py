from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers
from .models import AdminProfile, AuditLog, PanelRole, PanelSecurityPolicy
from .permissions import (
    ALL_CAPABILITIES,
    get_allowed_km_products,
    get_effective_capabilities,
    get_effective_data_scope,
)

User = get_user_model()


class PanelLoginSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    otp_code = serializers.CharField(max_length=12, required=False, allow_blank=True)


class PasswordChangeSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True, trim_whitespace=False)
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_new_password(self, value):
        user = self.context['request'].user
        validate_password(value, user=user)
        return value


class PanelRoleSerializer(serializers.ModelSerializer):
    assigned_member_count = serializers.SerializerMethodField()

    class Meta:
        model = PanelRole
        fields = [
            'id',
            'slug',
            'name',
            'description',
            'is_system',
            'capabilities',
            'data_scope',
            'allowed_km_products',
            'allowed_km_collections',
            'assigned_member_count',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['is_system', 'created_at', 'updated_at']

    def get_assigned_member_count(self, obj) -> int:
        return (
            AdminProfile.objects.filter(custom_role=obj).count()
            + AdminProfile.objects.filter(custom_role__isnull=True, role=obj.slug).count()
        )

    def validate_capabilities(self, value):
        if not isinstance(value, list):
            raise serializers.ValidationError('capabilities must be a list of capability keys.')
        unknown = [c for c in value if c not in ALL_CAPABILITIES]
        if unknown:
            raise serializers.ValidationError(f'Unknown capability key(s): {", ".join(unknown)}')
        return sorted(set(value))


class PanelUserSerializer(serializers.ModelSerializer):
    role = serializers.CharField(source='panel_profile.role', required=False)
    role_label = serializers.CharField(source='panel_profile.get_role_display', read_only=True)
    custom_role = serializers.PrimaryKeyRelatedField(
        source='panel_profile.custom_role',
        queryset=PanelRole.objects.all(),
        required=False,
        allow_null=True,
    )
    team_name = serializers.CharField(source='panel_profile.team_name', required=False, allow_blank=True)
    extra_capabilities = serializers.JSONField(source='panel_profile.extra_capabilities', required=False)
    revoked_capabilities = serializers.JSONField(source='panel_profile.revoked_capabilities', required=False)
    data_scope_override = serializers.CharField(
        source='panel_profile.data_scope_override', required=False, allow_blank=True
    )
    allowed_products_override = serializers.JSONField(
        source='panel_profile.allowed_products_override', required=False
    )
    is_suspended = serializers.BooleanField(source='panel_profile.is_suspended', required=False)
    timezone = serializers.CharField(source='panel_profile.timezone', required=False)
    mfa_enabled = serializers.BooleanField(source='panel_profile.mfa_enabled', read_only=True)
    failed_login_attempts = serializers.IntegerField(
        source='panel_profile.failed_login_attempts', read_only=True
    )
    locked_until = serializers.DateTimeField(source='panel_profile.locked_until', read_only=True)
    last_login_ip = serializers.IPAddressField(source='panel_profile.last_login_ip', read_only=True)
    capabilities = serializers.SerializerMethodField()
    effective_data_scope = serializers.SerializerMethodField()
    effective_allowed_products = serializers.SerializerMethodField()
    password = serializers.CharField(
        write_only=True, required=False, allow_blank=False, trim_whitespace=False
    )

    class Meta:
        model = User
        fields = [
            'id',
            'username',
            'email',
            'first_name',
            'last_name',
            'is_active',
            'last_login',
            'date_joined',
            'role',
            'role_label',
            'custom_role',
            'team_name',
            'extra_capabilities',
            'revoked_capabilities',
            'data_scope_override',
            'allowed_products_override',
            'is_suspended',
            'timezone',
            'mfa_enabled',
            'failed_login_attempts',
            'locked_until',
            'last_login_ip',
            'capabilities',
            'effective_data_scope',
            'effective_allowed_products',
            'password',
        ]
        read_only_fields = ['id', 'last_login', 'date_joined', 'mfa_enabled']

    def get_capabilities(self, obj):
        profile = getattr(obj, 'panel_profile', None)
        if not profile:
            return []
        return sorted(get_effective_capabilities(profile))

    def get_effective_data_scope(self, obj) -> str:
        return get_effective_data_scope(getattr(obj, 'panel_profile', None))

    def get_effective_allowed_products(self, obj) -> list[str]:
        return get_allowed_km_products(getattr(obj, 'panel_profile', None))

    def validate_password(self, value):
        validate_password(value)
        return value

    def _validate_cap_list(self, value):
        if not isinstance(value, list):
            raise serializers.ValidationError('Must be a list of capability keys.')
        unknown = [c for c in value if c not in ALL_CAPABILITIES]
        if unknown:
            raise serializers.ValidationError(f'Unknown capability key(s): {", ".join(unknown)}')
        return sorted(set(value))

    def validate_extra_capabilities(self, value):
        return self._validate_cap_list(value)

    def validate_revoked_capabilities(self, value):
        return self._validate_cap_list(value)

    def create(self, validated_data):
        profile_data = validated_data.pop('panel_profile', {})
        password = validated_data.pop('password', None)
        if not password:
            raise serializers.ValidationError({'password': 'A strong initial password is required.'})
        custom_role = profile_data.get('custom_role')
        role = custom_role.slug if custom_role else profile_data.get('role', AdminProfile.ROLE_CONTENT_MANAGER)
        user = User.objects.create_user(
            username=validated_data['username'],
            email=validated_data.get('email', ''),
            password=password,
            first_name=validated_data.get('first_name', ''),
            last_name=validated_data.get('last_name', ''),
            is_active=validated_data.get('is_active', True),
            is_staff=(role == AdminProfile.ROLE_SUPER_ADMIN),
            is_superuser=(role == AdminProfile.ROLE_SUPER_ADMIN),
        )
        AdminProfile.objects.create(
            user=user,
            role=role,
            custom_role=custom_role,
            team_name=profile_data.get('team_name', ''),
            extra_capabilities=profile_data.get('extra_capabilities', []),
            revoked_capabilities=profile_data.get('revoked_capabilities', []),
            data_scope_override=profile_data.get('data_scope_override', ''),
            allowed_products_override=profile_data.get('allowed_products_override', []),
            is_suspended=profile_data.get('is_suspended', False),
            timezone=profile_data.get('timezone', 'Asia/Kolkata'),
        )
        return user

    def update(self, instance, validated_data):
        profile_data = validated_data.pop('panel_profile', {})
        password = validated_data.pop('password', None)
        for attr in ('username', 'email', 'first_name', 'last_name', 'is_active'):
            if attr in validated_data:
                setattr(instance, attr, validated_data[attr])
        if password:
            instance.set_password(password)
        profile, _ = AdminProfile.objects.get_or_create(user=instance)
        if 'custom_role' in profile_data:
            profile.custom_role = profile_data['custom_role']
            if profile.custom_role:
                profile.role = profile.custom_role.slug
        if 'role' in profile_data:
            profile.role = profile_data['role']
            matching_role = PanelRole.objects.filter(slug=profile.role).first()
            profile.custom_role = matching_role
        for field in (
            'team_name',
            'extra_capabilities',
            'revoked_capabilities',
            'data_scope_override',
            'allowed_products_override',
            'is_suspended',
            'timezone',
        ):
            if field in profile_data:
                setattr(profile, field, profile_data[field])
        instance.is_superuser = profile.role == AdminProfile.ROLE_SUPER_ADMIN
        instance.is_staff = profile.role == AdminProfile.ROLE_SUPER_ADMIN
        profile.save()
        instance.save()
        return instance


class PanelSecurityPolicySerializer(serializers.ModelSerializer):
    class Meta:
        model = PanelSecurityPolicy
        fields = [
            'require_mfa_for_super_admin',
            'max_failed_attempts',
            'lockout_minutes',
            'session_timeout_minutes',
            'enforce_tablet_desktop_policy',
            'updated_at',
        ]
        read_only_fields = ['updated_at']


class AuditLogSerializer(serializers.ModelSerializer):
    action_label = serializers.CharField(source='get_action_display', read_only=True)

    class Meta:
        model = AuditLog
        fields = [
            'id',
            'actor_username',
            'actor_role',
            'action',
            'action_label',
            'resource_type',
            'resource_id',
            'summary',
            'before_data',
            'after_data',
            'ip_address',
            'created_at',
        ]
