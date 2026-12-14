import base64
import csv
from datetime import timedelta
import hashlib
import hmac
import io
from email.utils import make_msgid
import os
import re

from django.db import transaction
from django.db.models import Count, Q
from django.http import FileResponse, Http404, HttpResponse, HttpResponseRedirect
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.text import slugify
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.cms.views import _csv_safe
from apps.enquiries.models import Enquiry
from apps.panel_auth.audit import record_audit_log
from apps.panel_auth.models import AdminProfile
from apps.panel_auth.permissions import (
    HasPanelCapability,
    IsPanelUser,
    get_allowed_km_products,
    get_effective_data_scope,
    get_user_profile,
    user_has_capability,
)

from .dms_client import (
    DMSProvisioningError,
    dms_change_password,
    dms_delete_mailbox,
    dms_get_mailbox_usage,
    dms_set_restriction,
    validate_strong_mailbox_password,
)
from .dns_checks import test_imap_connection, test_smtp_connection, verify_domain_dns
from .models import (
    MailAttachment,
    MailCampaign,
    MailCampaignRecipient,
    MailContact,
    MailDeliveryLog,
    MailDomainConfig,
    MailFolder,
    MailInternalNote,
    MailMessage,
    MailSuppression,
    MailboxAccess,
    MailboxAccount,
)
from .serializers import (
    SAFE_PREVIEW_MIME_TYPES,
    ComposeMailSerializer,
    MailAttachmentSerializer,
    MailCampaignRecipientSerializer,
    MailCampaignSerializer,
    MailContactSerializer,
    MailDeliveryLogSerializer,
    MailDomainConfigSerializer,
    MailFolderSerializer,
    MailInternalNoteSerializer,
    MailMessageDetailSerializer,
    MailMessageListSerializer,
    MailSuppressionSerializer,
    MailboxAccessSerializer,
    MailboxAccountSerializer,
)
from .services import (
    detect_template_pricing_drift,
    dispatch_campaign,
    dispatch_mail_message,
    get_or_create_domain_config,
    ingest_raw_rfc822,
    parse_gmail_search_query,
    process_due_mail_queue,
    render_email_template,
    resolve_campaign_audience,
    sync_imap_flags_and_folder,
    sync_mailbox_via_imap,
    validate_attachment_file,
    wake_due_snoozed_messages,
)


def _accessible_mailboxes_qs(user):
    profile = get_user_profile(user)
    if profile and profile.role == AdminProfile.ROLE_SUPER_ADMIN:
        return MailboxAccount.objects.all()
    if user_has_capability(user, 'mail.admin'):
        return MailboxAccount.objects.all()
    granted_ids = MailboxAccess.objects.filter(user=user, can_read=True).values_list('mailbox_id', flat=True)
    return MailboxAccount.objects.filter(id__in=granted_ids, is_active=True)


def _user_can_send_from(user, mailbox: MailboxAccount) -> bool:
    if user_has_capability(user, 'mail.admin'):
        return True
    if not user_has_capability(user, 'mail.send'):
        return False
    return MailboxAccess.objects.filter(user=user, mailbox=mailbox, can_send=True).exists()


class MailDashboardView(APIView):
    permission_classes = [IsPanelUser, HasPanelCapability]
    required_capability = 'mail.view'

    def get(self, request):
        wake_due_snoozed_messages()
        mailboxes = _accessible_mailboxes_qs(request.user)
        mailbox_ids = list(mailboxes.values_list('id', flat=True))
        all_messages_qs = MailMessage.objects.filter(mailbox_id__in=mailbox_ids)

        scoped_mb_id = request.query_params.get('mailbox')
        if scoped_mb_id and scoped_mb_id != 'all' and str(scoped_mb_id).isdigit():
            messages_qs = all_messages_qs.filter(mailbox_id=int(scoped_mb_id))
        else:
            messages_qs = all_messages_qs

        now = timezone.now()
        last_24h = now - timedelta(hours=24)
        last_7d = now - timedelta(days=7)

        logs_qs = MailDeliveryLog.objects.filter(Q(mailbox_id__in=mailbox_ids) | Q(mailbox__isnull=True))
        domain_cfg = get_or_create_domain_config()

        folder_counts = {
            'all_inboxes': all_messages_qs.filter(folder=MailMessage.FOLDER_INBOX).count(),
            'all_inboxes_unread': all_messages_qs.filter(folder=MailMessage.FOLDER_INBOX, is_read=False).count(),
            'inbox': messages_qs.filter(folder=MailMessage.FOLDER_INBOX).count(),
            'inbox_unread': messages_qs.filter(folder=MailMessage.FOLDER_INBOX, is_read=False).count(),
            'assigned_to_me': messages_qs.filter(assigned_to=request.user).exclude(folder=MailMessage.FOLDER_TRASH).count(),
            'starred': messages_qs.filter(is_starred=True).exclude(folder=MailMessage.FOLDER_TRASH).count(),
            'snoozed': messages_qs.filter(folder=MailMessage.FOLDER_SNOOZED).count(),
            'important': messages_qs.filter(is_important=True).exclude(folder=MailMessage.FOLDER_TRASH).count(),
            'sent': messages_qs.filter(folder=MailMessage.FOLDER_SENT).count(),
            'drafts': messages_qs.filter(folder=MailMessage.FOLDER_DRAFTS).count(),
            'scheduled': messages_qs.filter(folder=MailMessage.FOLDER_SCHEDULED).count(),
            'archive': messages_qs.filter(folder=MailMessage.FOLDER_ARCHIVE).count(),
            'spam': messages_qs.filter(folder=MailMessage.FOLDER_SPAM).count(),
            'trash': messages_qs.filter(folder=MailMessage.FOLDER_TRASH).count(),
        }

        sent_7d = logs_qs.filter(
            direction__in=['outbound', 'automation'],
            status__in=['accepted_by_smtp', 'delivered'],
            created_at__gte=last_7d,
        ).count()
        bounced_7d = logs_qs.filter(status='bounced', created_at__gte=last_7d).count()
        failed_7d = logs_qs.filter(status__in=['failed', 'deferred'], created_at__gte=last_7d).count()
        received_7d = all_messages_qs.filter(direction='inbound', created_at__gte=last_7d).count()

        recent_logs = MailDeliveryLogSerializer(logs_qs[:8], many=True).data

        # Build recent correspondents list for Compose autocomplete
        correspondents_map: dict[str, str] = {}
        for c in MailContact.objects.all()[:60]:
            correspondents_map[c.email.lower()] = c.name or c.email
        for m in all_messages_qs.only('from_email', 'from_name', 'to_recipients')[:80]:
            if m.from_email and '@' in m.from_email:
                correspondents_map.setdefault(m.from_email.lower(), m.from_name or m.from_email)
            for r in (m.to_recipients or []):
                if isinstance(r, dict) and r.get('email'):
                    correspondents_map.setdefault(r['email'].lower(), r.get('name') or r['email'])

        correspondents = [
            {'email': em, 'name': nm}
            for em, nm in list(correspondents_map.items())[:100]
        ]

        return Response({
            'mailboxes_count': mailboxes.count(),
            'active_mailboxes': mailboxes.filter(is_active=True).count(),
            'contacts_count': MailContact.objects.count(),
            'suppressed_count': MailSuppression.objects.filter(is_active=True).count(),
            'folder_counts': folder_counts,
            'correspondents': correspondents,
            'metrics_24h': {
                'sent': logs_qs.filter(direction__in=['outbound', 'automation'], created_at__gte=last_24h).count(),
                'received': all_messages_qs.filter(direction='inbound', created_at__gte=last_24h).count(),
            },
            'metrics_7d': {
                'sent_or_accepted': sent_7d,
                'received': received_7d,
                'bounced': bounced_7d,
                'failed_or_deferred': failed_7d,
            },
            'domain_health': {
                'domain': domain_cfg.domain,
                'mail_host': domain_cfg.mail_host,
                'smtp_mode': domain_cfg.smtp_mode,
                'last_dns_checked_at': domain_cfg.last_dns_checked_at,
                'dns_all_passed': bool((domain_cfg.dns_verification_cache or {}).get('all_passed', False)),
                'dns_checks': (domain_cfg.dns_verification_cache or {}).get('checks', []),
            },
            'recent_logs': recent_logs,
        })


class MailboxAccountViewSet(viewsets.ModelViewSet):
    serializer_class = MailboxAccountSerializer
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'mail.view',
        'POST': 'mail.view',
        'PUT': 'mail.admin',
        'PATCH': 'mail.manage',
        'DELETE': 'mail.admin',
    }

    def get_queryset(self):
        return _accessible_mailboxes_qs(self.request.user)

    def perform_create(self, serializer):
        if not user_has_capability(self.request.user, 'mail.admin'):
            raise PermissionDenied('Requires mail.admin capability to create corporate mailboxes.')
        mb = serializer.save()
        MailboxAccess.objects.get_or_create(
            user=self.request.user,
            mailbox=mb,
            defaults={'can_read': True, 'can_send': True, 'can_manage': True, 'is_default': mb.is_default_sender},
        )
        record_audit_log(
            request=self.request,
            action='create',
            resource_type='mailbox',
            resource_id=mb.id,
            summary=f'Created mailbox {mb.email} (quota={mb.quota_mb}MB)',
        )

    def perform_update(self, serializer):
        mb = self.get_object()
        if not user_has_capability(self.request.user, 'mail.admin'):
            has_manage = MailboxAccess.objects.filter(
                user=self.request.user, mailbox=mb, can_manage=True
            ).exists()
            if not has_manage:
                raise PermissionDenied('You do not have management access for this mailbox.')
        updated = serializer.save()
        record_audit_log(
            request=self.request,
            action='update',
            resource_type='mailbox',
            resource_id=updated.id,
            summary=f'Updated mailbox settings for {updated.email}',
        )

    def destroy(self, request, *args, **kwargs):
        mb = self.get_object()
        confirm_email = (
            request.query_params.get('confirm_email')
            or (request.data.get('confirm_email') if isinstance(request.data, dict) else '')
            or ''
        ).strip().lower()
        if confirm_email != mb.email.lower():
            return Response(
                {'detail': f'Confirmation required: pass confirm_email="{mb.email}" to permanently delete this mailbox.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        delete_server = str(
            request.query_params.get('delete_server_storage', 'true')
        ).lower() not in ('false', '0', 'no')
        if delete_server:
            try:
                dms_delete_mailbox(mb.email)
            except (DMSProvisioningError, ValueError) as exc:
                return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        mb_email = mb.email
        mb_id = mb.id
        mb.delete()
        record_audit_log(
            request=request,
            action='delete',
            resource_type='mailbox',
            resource_id=mb_id,
            summary=f'Permanently deleted mailbox {mb_email} (server_storage_deleted={delete_server})',
        )
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=['post'], url_path='delete-mailbox')
    def delete_mailbox(self, request, pk=None):
        if not user_has_capability(request.user, 'mail.admin'):
            raise PermissionDenied('Requires mail.admin capability to delete a mailbox.')
        mb = self.get_object()
        confirm_email = (request.data.get('confirm_email') or '').strip().lower()
        if confirm_email != mb.email.lower():
            return Response(
                {'detail': f'Please type "{mb.email}" exactly to confirm permanent deletion.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        delete_server = bool(request.data.get('delete_server_storage', True))
        if delete_server:
            try:
                dms_delete_mailbox(mb.email)
            except (DMSProvisioningError, ValueError) as exc:
                return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        mb_email = mb.email
        mb_id = mb.id
        mb.delete()
        record_audit_log(
            request=request,
            action='delete',
            resource_type='mailbox',
            resource_id=mb_id,
            summary=f'Permanently deleted mailbox {mb_email} (server_storage_deleted={delete_server})',
        )
        return Response({'deleted': True, 'email': mb_email})

    @action(detail=True, methods=['post'], url_path='reset-password')
    def reset_password(self, request, pk=None):
        """Admin-initiated mailbox password reset."""
        if not user_has_capability(request.user, 'mail.admin'):
            raise PermissionDenied('Requires mail.admin capability to reset mailbox passwords.')
        mb = self.get_object()
        new_pw = request.data.get('new_password') or ''
        confirm_pw = request.data.get('confirm_password')
        if confirm_pw is not None and new_pw != confirm_pw:
            return Response({'detail': 'New password and confirm password do not match.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            validate_strong_mailbox_password(new_pw, mb.email)
            dms_change_password(mb.email, new_pw)
        except (ValueError, DMSProvisioningError) as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        mb.set_mailbox_password(new_pw)
        mb.save(update_fields=['password_hash', 'dovecot_password_hash', 'smtp_credential_encrypted', 'updated_at'])
        record_audit_log(
            request=request,
            action='update',
            resource_type='mailbox',
            resource_id=mb.id,
            summary=f'Admin reset mailbox password for {mb.email}',
        )
        return Response({'ok': True, 'email': mb.email, 'detail': f'Password updated for {mb.email}.'})

    @action(detail=True, methods=['post'], url_path='change-password')
    def change_password(self, request, pk=None):
        """Mailbox owner self-service password change requiring current password verification."""
        mb = self.get_object()
        current_pw = request.data.get('current_password') or ''
        new_pw = request.data.get('new_password') or ''
        confirm_pw = request.data.get('confirm_password')

        if not current_pw:
            return Response({'detail': 'Current password is required.'}, status=status.HTTP_400_BAD_REQUEST)
        if not mb.check_mailbox_password(current_pw):
            return Response({'detail': 'Current password is incorrect.'}, status=status.HTTP_400_BAD_REQUEST)
        if confirm_pw is not None and new_pw != confirm_pw:
            return Response({'detail': 'New password and confirm password do not match.'}, status=status.HTTP_400_BAD_REQUEST)
        if current_pw == new_pw:
            return Response({'detail': 'New password must be different from the current password.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            validate_strong_mailbox_password(new_pw, mb.email)
            dms_change_password(mb.email, new_pw)
        except (ValueError, DMSProvisioningError) as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        mb.set_mailbox_password(new_pw)
        mb.save(update_fields=['password_hash', 'dovecot_password_hash', 'smtp_credential_encrypted', 'updated_at'])
        record_audit_log(
            request=request,
            action='update',
            resource_type='mailbox',
            resource_id=mb.id,
            summary=f'Self-service mailbox password change for {mb.email}',
        )
        return Response({'ok': True, 'email': mb.email, 'detail': f'Password changed successfully for {mb.email}.'})

    @action(detail=True, methods=['post'], url_path='toggle-status')
    def toggle_status(self, request, pk=None):
        """Suspends or reactivates a mailbox on Docker Mailserver and in Django."""
        if not user_has_capability(request.user, 'mail.admin'):
            raise PermissionDenied('Requires mail.admin capability to suspend or reactivate mailboxes.')
        mb = self.get_object()
        target_active = request.data.get('is_active')
        if target_active is None:
            target_active = not mb.is_active
        else:
            target_active = bool(target_active)

        try:
            dms_set_restriction(mb.email, suspend=not target_active)
        except (DMSProvisioningError, ValueError) as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        mb.is_active = target_active
        mb.save(update_fields=['is_active', 'updated_at'])
        record_audit_log(
            request=request,
            action='update',
            resource_type='mailbox',
            resource_id=mb.id,
            summary=f'{"Activated" if target_active else "Suspended"} mailbox {mb.email}',
        )
        return Response(MailboxAccountSerializer(mb).data)

    @action(detail=True, methods=['get'], url_path='usage')
    def usage(self, request, pk=None):
        """Returns real mailbox storage quota, usage, message count, and sync status."""
        mb = self.get_object()
        dms_stats = dms_get_mailbox_usage(mb.email)
        update_fields = []
        if dms_stats.get('used_bytes') is not None:
            mb.server_usage_bytes = int(dms_stats['used_bytes'])
            update_fields.append('server_usage_bytes')
        if dms_stats.get('message_count') is not None:
            mb.total_messages_server = int(dms_stats['message_count'])
            update_fields.append('total_messages_server')
        if update_fields:
            update_fields.append('updated_at')
            mb.save(update_fields=update_fields)

        ser = MailboxAccountSerializer(mb).data
        telemetry_status = dms_stats.get('telemetry_status') or (
            'live' if mb.server_usage_bytes is not None else ('cached_db' if mb.used_bytes > 0 else 'unavailable')
        )
        return Response({
            **ser,
            'telemetry_status': telemetry_status,
            'dms_error': dms_stats.get('error', ''),
        })

    @action(detail=True, methods=['post'], url_path='sync-imap')
    def sync_imap(self, request, pk=None):
        mailbox = self.get_object()
        res = sync_mailbox_via_imap(mailbox)
        return Response(res, status=status.HTTP_200_OK if res.get('ok') else status.HTTP_400_BAD_REQUEST)

    @action(detail=False, methods=['post'], url_path='sync-all')
    def sync_all(self, request):
        mailboxes = _accessible_mailboxes_qs(request.user).filter(is_active=True, imap_sync_enabled=True)
        results = []
        total_synced = 0
        for mb in mailboxes:
            r = sync_mailbox_via_imap(mb)
            total_synced += int(r.get('synced') or 0)
            results.append({'mailbox': mb.email, **r})
        return Response({
            'ok': True,
            'mailboxes_checked': len(results),
            'total_synced': total_synced,
            'results': results,
        })


class MailboxAccessViewSet(viewsets.ModelViewSet):
    queryset = MailboxAccess.objects.select_related('user', 'mailbox').all()
    serializer_class = MailboxAccessSerializer
    permission_classes = [IsPanelUser, HasPanelCapability]
    required_capability = 'mail.admin'


class MailFolderViewSet(viewsets.ModelViewSet):
    serializer_class = MailFolderSerializer
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'mail.view',
        'POST': 'mail.manage',
        'PATCH': 'mail.manage',
        'DELETE': 'mail.manage',
    }

    def get_queryset(self):
        mailbox_ids = _accessible_mailboxes_qs(self.request.user).values_list('id', flat=True)
        qs = MailFolder.objects.filter(mailbox_id__in=mailbox_ids)
        mb_id = self.request.query_params.get('mailbox')
        if mb_id:
            qs = qs.filter(mailbox_id=mb_id)
        return qs

    def perform_create(self, serializer):
        name = serializer.validated_data.get('name', 'Folder')
        mb = serializer.validated_data['mailbox']
        base_slug = slugify(name) or 'folder'
        slug = base_slug
        idx = 2
        while MailFolder.objects.filter(mailbox=mb, slug=slug).exists():
            slug = f'{base_slug}-{idx}'
            idx += 1
        serializer.save(slug=slug)


class MailMessageViewSet(viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'mail.view',
        'POST': 'mail.send',
        'PUT': ['mail.manage', 'mail.send'],
        'PATCH': ['mail.manage', 'mail.send'],
        'DELETE': ['mail.manage', 'mail.send'],
    }
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get_serializer_class(self):
        if self.action == 'retrieve':
            return MailMessageDetailSerializer
        return MailMessageListSerializer

    def get_queryset(self):
        wake_due_snoozed_messages()
        mailbox_ids = _accessible_mailboxes_qs(self.request.user).values_list('id', flat=True)
        qs = MailMessage.objects.filter(mailbox_id__in=mailbox_ids).select_related('mailbox', 'custom_folder', 'assigned_to')

        scope = get_effective_data_scope(get_user_profile(self.request.user))
        if scope == 'own':
            qs = qs.filter(Q(created_by=self.request.user) | Q(assigned_to=self.request.user))

        folder = self.request.query_params.get('folder')
        mailbox_id = self.request.query_params.get('mailbox')
        if folder != 'all_inboxes' and mailbox_id and mailbox_id != 'all':
            qs = qs.filter(mailbox_id=mailbox_id)

        if folder == 'all_inboxes':
            qs = qs.filter(folder=MailMessage.FOLDER_INBOX)
        elif folder == 'starred':
            qs = qs.filter(is_starred=True).exclude(folder=MailMessage.FOLDER_TRASH)
        elif folder == 'important':
            qs = qs.filter(is_important=True).exclude(folder=MailMessage.FOLDER_TRASH)
        elif folder == 'snoozed':
            qs = qs.filter(folder=MailMessage.FOLDER_SNOOZED)
        elif folder == 'assigned_to_me':
            qs = qs.filter(assigned_to=self.request.user).exclude(folder=MailMessage.FOLDER_TRASH)
        elif folder == 'all_mail':
            qs = qs.exclude(folder__in=[MailMessage.FOLDER_TRASH, MailMessage.FOLDER_SPAM])
        elif folder:
            qs = qs.filter(folder=folder)

        conv_status = self.request.query_params.get('conversation_status')
        if conv_status:
            qs = qs.filter(conversation_status=conv_status)

        assigned_filter = self.request.query_params.get('assigned_to')
        if assigned_filter == 'me':
            qs = qs.filter(assigned_to=self.request.user)
        elif assigned_filter == 'unassigned':
            qs = qs.filter(assigned_to__isnull=True)
        elif assigned_filter and assigned_filter.isdigit():
            qs = qs.filter(assigned_to_id=int(assigned_filter))

        custom_folder_id = self.request.query_params.get('custom_folder')
        if custom_folder_id:
            qs = qs.filter(custom_folder_id=custom_folder_id)

        is_read = self.request.query_params.get('is_read')
        if is_read in ('true', '1'):
            qs = qs.filter(is_read=True)
        elif is_read in ('false', '0'):
            qs = qs.filter(is_read=False)

        is_starred = self.request.query_params.get('is_starred')
        if is_starred in ('true', '1'):
            qs = qs.filter(is_starred=True)

        if self.request.query_params.get('has_attachments') in ('true', '1'):
            qs = qs.filter(has_attachments=True)

        search = (self.request.query_params.get('search') or '').strip()
        if search:
            qs = qs.filter(parse_gmail_search_query(search))

        return qs

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        paginate_flag = (request.query_params.get('paginate') or '').lower() in ('true', '1', 'yes')
        if not paginate_flag:
            serializer = self.get_serializer(queryset[:250], many=True)
            return Response(serializer.data)

        try:
            page = max(1, int(request.query_params.get('page', 1)))
        except ValueError:
            page = 1
        try:
            page_size = min(100, max(1, int(request.query_params.get('page_size', 50))))
        except ValueError:
            page_size = 50

        total_count = queryset.count()
        total_pages = max(1, (total_count + page_size - 1) // page_size)
        if page > total_pages:
            page = total_pages
        offset = (page - 1) * page_size
        items = queryset[offset : offset + page_size]
        serializer = self.get_serializer(items, many=True)
        return Response({
            'results': serializer.data,
            'count': total_count,
            'page': page,
            'page_size': page_size,
            'total_pages': total_pages,
            'has_next': page < total_pages,
            'has_prev': page > 1,
        })

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        if not instance.is_read and request.query_params.get('mark_read', 'true').lower() != 'false':
            instance.is_read = True
            instance.save(update_fields=['is_read', 'updated_at'])
            sync_imap_flags_and_folder([instance], 'mark_read')
        serializer = self.get_serializer(instance)
        return Response(serializer.data)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        if instance.folder != MailMessage.FOLDER_DRAFTS and not user_has_capability(request.user, 'mail.manage'):
            raise PermissionDenied('Requires mail.manage permission to permanently delete non-draft messages.')
        sync_imap_flags_and_folder([instance], 'delete_forever')
        instance.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=False, methods=['post'], url_path='compose', parser_classes=[JSONParser, MultiPartParser, FormParser])
    def compose(self, request):
        serializer = ComposeMailSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        mailbox = get_object_or_404(_accessible_mailboxes_qs(request.user), id=data['mailbox_id'])
        if data['action'] in ('send', 'schedule') and not _user_can_send_from(request.user, mailbox):
            return Response(
                {'detail': f'You are not authorized to send email from {mailbox.email}.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        domain_cfg = get_or_create_domain_config()
        uploaded_files = request.FILES.getlist('attachments')
        for f in uploaded_files:
            try:
                validate_attachment_file(f.name, f.size, max_mb=domain_cfg.max_attachment_mb)
            except ValueError as exc:
                return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            msg = None
            if data.get('draft_id'):
                msg = MailMessage.objects.filter(
                    id=data['draft_id'],
                    mailbox=mailbox,
                    folder=MailMessage.FOLDER_DRAFTS,
                ).first()

            in_reply_to = data.get('in_reply_to', '').strip()
            parent = MailMessage.objects.filter(message_id=in_reply_to).first() if in_reply_to else None
            thread_id = parent.thread_id if (parent and parent.thread_id) else (in_reply_to or '')

            msg_fields = {
                'mailbox': mailbox,
                'direction': 'draft' if data['action'] == 'draft' else 'outbound',
                'folder': (
                    MailMessage.FOLDER_DRAFTS
                    if data['action'] == 'draft'
                    else (MailMessage.FOLDER_SCHEDULED if data['action'] == 'schedule' else MailMessage.FOLDER_SENT)
                ),
                'in_reply_to': in_reply_to,
                'references_header': data.get('references_header', ''),
                'from_name': mailbox.display_name,
                'from_email': mailbox.email,
                'to_recipients': data['to_normalized'],
                'cc_recipients': data['cc_normalized'],
                'bcc_recipients': data['bcc_normalized'],
                'subject': data.get('subject') or '(No Subject)',
                'snippet': data['snippet'],
                'body_text': data.get('body_text', ''),
                'body_html': data['body_html_clean'],
                'is_read': True,
                'delivery_status': 'draft' if data['action'] == 'draft' else ('scheduled' if data['action'] == 'schedule' else 'queued'),
                'scheduled_for': data.get('scheduled_for') if data['action'] == 'schedule' else None,
                'related_enquiry_id': data.get('related_enquiry_id'),
                'created_by': request.user,
            }

            if msg:
                for k, v in msg_fields.items():
                    setattr(msg, k, v)
                if not msg.message_id:
                    msg.message_id = make_msgid(domain=mailbox.domain)
                if not msg.thread_id:
                    msg.thread_id = thread_id or msg.message_id
                msg.save()
            else:
                new_mid = make_msgid(domain=mailbox.domain)
                msg_fields['message_id'] = new_mid
                msg_fields['thread_id'] = thread_id or new_mid
                msg = MailMessage.objects.create(**msg_fields)

            for f in uploaded_files:
                raw = f.read()
                f.seek(0)
                digest = hashlib.sha256(raw).hexdigest()
                MailAttachment.objects.create(
                    message=msg,
                    file=f,
                    filename=f.name[:255],
                    content_type=(getattr(f, 'content_type', '') or 'application/octet-stream')[:120],
                    file_size=f.size,
                    sha256=digest,
                )
            if uploaded_files:
                msg.has_attachments = True
                msg.save(update_fields=['has_attachments'])

        dispatch_result = None
        if data['action'] == 'send':
            dispatch_result = dispatch_mail_message(msg, include_signature=data.get('include_signature', True))
            record_audit_log(
                request=request,
                action='create',
                resource_type='mail_message',
                resource_id=msg.id,
                summary=f'Dispatched email "{msg.subject[:60]}" from {mailbox.email}',
            )

        return Response(
            {
                'message': MailMessageDetailSerializer(msg).data,
                'dispatch': dispatch_result,
            },
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=['post'], url_path='add-note')
    def add_note(self, request, pk=None):
        if not user_has_capability(request.user, 'mail.manage'):
            raise PermissionDenied('Requires mail.manage permission to post internal collaboration notes.')
        msg = self.get_object()
        note_txt = (request.data.get('note') or '').strip()
        if not note_txt:
            return Response({'detail': 'Note text is required.'}, status=status.HTTP_400_BAD_REQUEST)
        note_obj = MailInternalNote.objects.create(message=msg, author=request.user, note=note_txt)
        return Response(MailInternalNoteSerializer(note_obj).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['patch'], url_path='workflow')
    def update_workflow(self, request, pk=None):
        if not user_has_capability(request.user, 'mail.manage'):
            raise PermissionDenied('Requires mail.manage permission to assign or change status.')
        msg = self.get_object()
        for field in ('assigned_to_id', 'conversation_status', 'priority', 'follow_up_at'):
            if field in request.data:
                if field == 'assigned_to_id':
                    msg.assigned_to_id = request.data.get('assigned_to_id') or None
                else:
                    setattr(msg, field, request.data.get(field) or None if field == 'follow_up_at' else request.data.get(field))
        msg.save()
        return Response(MailMessageDetailSerializer(msg).data)

    @action(detail=False, methods=['post'], url_path='bulk-action')
    def bulk_action(self, request):
        from django.utils.dateparse import parse_datetime

        ids = request.data.get('ids') or []
        act = request.data.get('action')
        if not ids or not act:
            return Response({'detail': 'ids and action are required.'}, status=status.HTTP_400_BAD_REQUEST)

        mailbox_ids = _accessible_mailboxes_qs(request.user).values_list('id', flat=True)
        qs = MailMessage.objects.filter(id__in=ids, mailbox_id__in=mailbox_ids).select_related('mailbox')
        msg_list = list(qs)

        if act == 'mark_read':
            updated = qs.update(is_read=True)
            sync_imap_flags_and_folder(msg_list, act)
        elif act == 'mark_unread':
            updated = qs.update(is_read=False)
            sync_imap_flags_and_folder(msg_list, act)
        elif act == 'star':
            updated = qs.update(is_starred=True)
            sync_imap_flags_and_folder(msg_list, act)
        elif act == 'unstar':
            updated = qs.update(is_starred=False)
            sync_imap_flags_and_folder(msg_list, act)
        elif act == 'important':
            updated = qs.update(is_important=True)
        elif act == 'unimportant':
            updated = qs.update(is_important=False)
        elif act == 'snooze':
            raw_until = request.data.get('snoozed_until')
            dt = parse_datetime(str(raw_until)) if raw_until else (timezone.now() + timedelta(hours=4))
            if dt and timezone.is_naive(dt):
                dt = timezone.make_aware(dt)
            updated = qs.update(folder=MailMessage.FOLDER_SNOOZED, snoozed_until=dt)
        elif act == 'unsnooze':
            updated = qs.update(folder=MailMessage.FOLDER_INBOX, snoozed_until=None)
        elif act in ('move_inbox', 'move_archive', 'move_spam', 'move_trash'):
            target_folder = act.replace('move_', '')
            updated = qs.update(folder=target_folder, snoozed_until=None)
            sync_imap_flags_and_folder(msg_list, act)
        elif act == 'delete_forever':
            sync_imap_flags_and_folder(msg_list, act)
            updated, _ = qs.delete()
        else:
            return Response({'detail': f'Unsupported action: {act}'}, status=status.HTTP_400_BAD_REQUEST)

        return Response({'updated': updated, 'action': act})


class MailAttachmentDownloadView(APIView):
    permission_classes = [IsPanelUser, HasPanelCapability]
    required_capability = 'mail.view'

    def get(self, request, pk: int):
        mailbox_ids = _accessible_mailboxes_qs(request.user).values_list('id', flat=True)
        att = get_object_or_404(MailAttachment, id=pk, message__mailbox_id__in=mailbox_ids)
        if not att.file:
            raise Http404('Attachment file missing')

        ctype = (att.content_type or 'application/octet-stream').split(';')[0].strip().lower()
        inline_requested = (request.query_params.get('inline') or '').lower() in ('1', 'true', 'yes')
        is_safe_inline = inline_requested and ctype in SAFE_PREVIEW_MIME_TYPES

        resp = FileResponse(att.file.open('rb'), content_type=ctype if is_safe_inline else (att.content_type or 'application/octet-stream'))
        disposition = 'inline' if is_safe_inline else 'attachment'
        safe_name = re.sub(r'[^A-Za-z0-9._ -]', '_', os.path.basename(att.filename or 'attachment')).strip() or 'attachment'
        resp['Content-Disposition'] = f'{disposition}; filename="{safe_name}"'
        resp['X-Content-Type-Options'] = 'nosniff'
        resp['Content-Security-Policy'] = "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; object-src 'self'"
        return resp


class MailContactViewSet(viewsets.ModelViewSet):
    serializer_class = MailContactSerializer
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': ['mail.contacts.view', 'mail.view'],
        'POST': ['mail.contacts.manage', 'mail.manage'],
        'PUT': ['mail.contacts.manage', 'mail.manage'],
        'PATCH': ['mail.contacts.manage', 'mail.manage'],
        'DELETE': ['mail.contacts.manage', 'mail.manage'],
    }
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get_queryset(self):
        qs = MailContact.objects.select_related('assigned_to').all()
        scope = get_effective_data_scope(get_user_profile(self.request.user))
        if scope == 'own':
            qs = qs.filter(assigned_to=self.request.user)
        elif scope == 'assigned':
            qs = qs.filter(Q(assigned_to=self.request.user) | Q(assigned_to__isnull=True))
        group = self.request.query_params.get('group')
        if group:
            qs = qs.filter(group=group)
        consent = self.request.query_params.get('consent_status')
        if consent:
            qs = qs.filter(consent_status=consent)
        prod = self.request.query_params.get('product_interest')
        if prod:
            qs = qs.filter(product_interest=prod)
        q = (self.request.query_params.get('search') or '').strip()
        if q:
            qs = qs.filter(Q(name__icontains=q) | Q(email__icontains=q) | Q(company__icontains=q))
        return qs

    @action(detail=False, methods=['post'], url_path='sync-enquiries')
    def sync_enquiries(self, request):
        created_count = 0
        for enq in Enquiry.objects.exclude(email='').order_by('-created_at')[:500]:
            _, created = MailContact.objects.get_or_create(
                email=enq.email.strip().lower(),
                defaults={
                    'name': enq.full_name,
                    'company': enq.company_name or '',
                    'phone': enq.phone or '',
                    'group': 'lead',
                    'product_interest': enq.enquiry_type or '',
                    'source': 'enquiry',
                    'consent_status': 'not_set',  # Enquiry never implies marketing opt-in
                    'source_enquiry': enq,
                },
            )
            if created:
                created_count += 1
        return Response({'synced_new': created_count, 'total_contacts': MailContact.objects.count()})

    @action(detail=False, methods=['post'], url_path='import-csv')
    def import_csv(self, request):
        if not user_has_capability(request.user, 'mail.contacts.import'):
            raise PermissionDenied('Requires mail.contacts.import permission.')
        csv_file = request.FILES.get('file')
        csv_text = request.data.get('csv_text', '')
        if csv_file:
            raw = csv_file.read().decode('utf-8', errors='replace')
        else:
            raw = str(csv_text)
        if not raw.strip():
            return Response({'detail': 'No CSV content provided.'}, status=status.HTTP_400_BAD_REQUEST)

        reader = csv.DictReader(io.StringIO(raw))
        imported = 0
        skipped_duplicates = 0
        invalid_rows = 0

        for row in reader:
            norm = {str(k).strip().lower(): str(v).strip() for k, v in row.items() if k}
            email_val = (norm.get('email') or '').lower()
            if not email_val or '@' not in email_val or '.' not in email_val.split('@')[-1]:
                invalid_rows += 1
                continue
            if MailContact.objects.filter(email=email_val).exists():
                skipped_duplicates += 1
                continue

            raw_consent = norm.get('consent_status', 'not_set').lower()
            consent = raw_consent if raw_consent in ('not_set', 'opted_in', 'unsubscribed') else 'not_set'
            MailContact.objects.create(
                email=email_val,
                name=norm.get('name') or email_val.split('@')[0],
                company=norm.get('company') or '',
                phone=norm.get('phone') or '',
                group=norm.get('group') if norm.get('group') in dict(MailContact.GROUPS) else 'general',
                product_interest=norm.get('product_interest') or '',
                source='csv_import',
                consent_status=consent,
                consent_source=norm.get('consent_source') or ('csv_import' if consent == 'opted_in' else ''),
                consent_timestamp=timezone.now() if consent == 'opted_in' else None,
            )
            imported += 1

        return Response({
            'imported': imported,
            'skipped_duplicates': skipped_duplicates,
            'invalid_rows': invalid_rows,
        })

    @action(detail=False, methods=['get'], url_path='export-csv')
    def export_csv(self, request):
        if not (user_has_capability(request.user, 'mail.contacts.import') or user_has_capability(request.user, 'leads.export')):
            raise PermissionDenied('Export permission required.')
        qs = self.get_queryset()
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(['name', 'email', 'company', 'phone', 'group', 'product_interest', 'consent_status', 'source'])
        for c in qs:
            writer.writerow([
                _csv_safe(c.name),
                _csv_safe(c.email),
                _csv_safe(c.company),
                _csv_safe(c.phone),
                _csv_safe(c.group),
                _csv_safe(c.product_interest),
                _csv_safe(c.consent_status),
                _csv_safe(c.source),
            ])
        resp = HttpResponse(buf.getvalue(), content_type='text/csv')
        resp['Content-Disposition'] = 'attachment; filename="kdr-mail-contacts.csv"'
        return resp


class MailDeliveryLogViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = MailDeliveryLogSerializer
    permission_classes = [IsPanelUser, HasPanelCapability]
    required_capability = 'mail.view'

    def get_queryset(self):
        mailbox_ids = _accessible_mailboxes_qs(self.request.user).values_list('id', flat=True)
        qs = MailDeliveryLog.objects.filter(Q(mailbox_id__in=mailbox_ids) | Q(mailbox__isnull=True))
        st = self.request.query_params.get('status')
        if st:
            qs = qs.filter(status=st)
        direction = self.request.query_params.get('direction')
        if direction:
            qs = qs.filter(direction=direction)
        q = (self.request.query_params.get('search') or '').strip()
        if q:
            qs = qs.filter(
                Q(recipient_email__icontains=q)
                | Q(sender_email__icontains=q)
                | Q(subject__icontains=q)
            )
        return qs[:200]

    @action(detail=True, methods=['post'], url_path='retry')
    def retry_log(self, request, pk=None):
        log = self.get_object()
        if not log.message:
            return Response({'detail': 'Original message not attached.'}, status=status.HTTP_400_BAD_REQUEST)
        if not _user_can_send_from(request.user, log.message.mailbox):
            return Response({'detail': 'Not authorized to retry sending from this mailbox.'}, status=status.HTTP_403_FORBIDDEN)
        log.retry_count += 1
        log.save(update_fields=['retry_count', 'updated_at'])
        res = dispatch_mail_message(log.message, include_signature=False)
        return Response(res)

    @action(detail=False, methods=['post'], url_path='process-queue')
    def run_queue(self, request):
        if not user_has_capability(request.user, 'mail.send'):
            return Response({'detail': 'Forbidden'}, status=status.HTTP_403_FORBIDDEN)
        result = process_due_mail_queue()
        return Response(result)


class MailSuppressionViewSet(viewsets.ModelViewSet):
    queryset = MailSuppression.objects.all()
    serializer_class = MailSuppressionSerializer
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'mail.view',
        'POST': 'mail.manage',
        'PATCH': 'mail.manage',
        'DELETE': 'mail.admin',
    }


class MailDomainConfigView(APIView):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'mail.view',
        'PATCH': 'mail.admin',
        'POST': 'mail.admin',
    }

    def get(self, request):
        cfg = get_or_create_domain_config()
        return Response(MailDomainConfigSerializer(cfg).data)

    def patch(self, request):
        cfg = get_or_create_domain_config()
        serializer = MailDomainConfigSerializer(cfg, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        record_audit_log(
            request=request,
            action='update',
            resource_type='mail_domain_config',
            resource_id=updated.id,
            summary=f'Updated domain & transport config for {updated.domain}',
        )
        return Response(MailDomainConfigSerializer(updated).data)


class MailVerifyDnsView(APIView):
    permission_classes = [IsPanelUser, HasPanelCapability]
    required_capability = 'mail.view'

    def post(self, request):
        cfg = get_or_create_domain_config()
        result = verify_domain_dns(cfg)
        return Response(result)


class MailTestConnectionView(APIView):
    permission_classes = [IsPanelUser, HasPanelCapability]
    required_capability = 'mail.admin'

    def post(self, request):
        cfg = get_or_create_domain_config()
        mode = request.data.get('protocol', 'smtp')
        mailbox_id = request.data.get('mailbox_id')
        mailbox = MailboxAccount.objects.filter(id=mailbox_id).first() if mailbox_id else None

        if mode == 'imap':
            username = mailbox.email if mailbox else request.data.get('username', cfg.smtp_username)
            password = (mailbox.get_mailbox_secret() if mailbox else '') or request.data.get('password', '')
            res = test_imap_connection(
                host=request.data.get('host', cfg.imap_host),
                port=int(request.data.get('port', cfg.imap_port)),
                use_ssl=bool(request.data.get('use_ssl', cfg.imap_use_ssl)),
                username=username,
                password=password,
            )
            return Response(res)

        username = cfg.smtp_username or (mailbox.email if mailbox else '')
        password = cfg.get_smtp_password() or (mailbox.get_mailbox_secret() if mailbox else '') or request.data.get('password', '')
        res = test_smtp_connection(
            host=request.data.get('host', cfg.smtp_host),
            port=int(request.data.get('port', cfg.smtp_port)),
            use_tls=bool(request.data.get('use_tls', cfg.smtp_use_tls)),
            use_ssl=bool(request.data.get('use_ssl', cfg.smtp_use_ssl)),
            username=username,
            password=password,
        )
        return Response(res)


class MailTemplateTestSendView(APIView):
    permission_classes = [IsPanelUser, HasPanelCapability]
    required_capability = 'mail.send'

    def post(self, request):
        template_key = request.data.get('template_key')
        to_email = (request.data.get('to_email') or '').strip().lower()
        mailbox_id = request.data.get('mailbox_id')
        sample_context = request.data.get('context') or {
            'lead_id': 'DEMO-101',
            'full_name': request.user.get_full_name() or request.user.username,
            'email': to_email,
            'phone': '+91 98765 43210',
            'product_interest': 'CardFlow Enterprise',
            'preferred_contact_method': 'email',
            'message': 'Template test preview sent from KDR Panel.',
        }
        if not template_key or not to_email:
            return Response({'detail': 'template_key and to_email are required.'}, status=status.HTTP_400_BAD_REQUEST)

        mailbox = (
            _accessible_mailboxes_qs(request.user).filter(id=mailbox_id).first()
            or _accessible_mailboxes_qs(request.user).first()
        )
        if not mailbox:
            return Response({'detail': 'No accessible mailbox available.'}, status=status.HTTP_400_BAD_REQUEST)

        rendered = render_email_template(template_key, sample_context)
        if not rendered:
            return Response({'detail': f'Active template "{template_key}" not found.'}, status=status.HTTP_404_NOT_FOUND)

        msg = MailMessage.objects.create(
            mailbox=mailbox,
            folder=MailMessage.FOLDER_SENT,
            direction='outbound',
            from_name=mailbox.display_name,
            from_email=mailbox.email,
            to_recipients=[{'name': '', 'email': to_email}],
            subject=f"[Test] {rendered['subject']}",
            body_text=rendered['body_text'],
            body_html=rendered['body_html'],
            is_read=True,
            delivery_status='queued',
            created_by=request.user,
        )
        res = dispatch_mail_message(msg, include_signature=True)
        return Response({'message_id': msg.id, 'dispatch': res})


from rest_framework.parsers import BaseParser


class Rfc822Parser(BaseParser):
    media_type = 'message/rfc822'

    def parse(self, stream, media_type=None, parser_context=None):
        return stream.read()


class PlainTextEmailParser(BaseParser):
    media_type = 'text/plain'

    def parse(self, stream, media_type=None, parser_context=None):
        return stream.read()


class InboundWebhookIngestView(APIView):
    """
    Receives raw RFC 5322 email messages piped from Postfix / Dovecot LMTP / Docker Mailserver.
    Authenticated strictly via X-KDR-Mail-Secret header using constant-time hmac.compare_digest.
    """

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    parser_classes = [Rfc822Parser, PlainTextEmailParser, JSONParser]

    def post(self, request):
        cfg = get_or_create_domain_config()
        provided = (request.META.get('HTTP_X_KDR_MAIL_SECRET') or '').strip()
        expected = (cfg.inbound_webhook_secret or '').strip()
        if not expected or not hmac.compare_digest(provided, expected):
            return Response({'detail': 'Unauthorized webhook secret.'}, status=status.HTTP_403_FORBIDDEN)

        if isinstance(request.data, dict):
            raw_email = request.data.get('raw_rfc822') or ''
            target_email = (request.data.get('target_mailbox') or '').strip().lower()
        else:
            raw_email = request.data
            target_email = (request.query_params.get('target_mailbox') or '').strip().lower()

        if isinstance(raw_email, str):
            raw_bytes = raw_email.encode('utf-8', errors='replace')
        else:
            raw_bytes = bytes(raw_email)

        if not raw_bytes.strip():
            return Response({'detail': 'Empty email payload.'}, status=status.HTTP_400_BAD_REQUEST)

        target_mb = MailboxAccount.objects.filter(email=target_email, is_active=True).first() if target_email else None

        mail_obj = ingest_raw_rfc822(raw_bytes, target_mailbox=target_mb)
        return Response({'id': mail_obj.id, 'mailbox': mail_obj.mailbox.email, 'subject': mail_obj.subject}, status=status.HTTP_201_CREATED)


class MailCampaignViewSet(viewsets.ModelViewSet):
    serializer_class = MailCampaignSerializer
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'mail.campaigns.view',
        'POST': 'mail.campaigns.create',
        'PUT': 'mail.campaigns.create',
        'PATCH': 'mail.campaigns.create',
        'DELETE': 'mail.campaigns.send',
    }

    def get_queryset(self):
        mailbox_ids = _accessible_mailboxes_qs(self.request.user).values_list('id', flat=True)
        return MailCampaign.objects.filter(sender_mailbox_id__in=mailbox_ids).select_related(
            'sender_mailbox', 'created_by', 'approved_by'
        )

    def perform_create(self, serializer):
        mailbox = serializer.validated_data['sender_mailbox']
        if not _user_can_send_from(self.request.user, mailbox):
            raise PermissionDenied(f'Not authorized to create campaigns using {mailbox.email}.')
        camp = serializer.save(created_by=self.request.user, status='draft')
        record_audit_log(
            request=self.request,
            action='create',
            resource_type='mail_campaign',
            resource_id=camp.id,
            summary=f'Created marketing campaign "{camp.name}"',
        )

    def perform_update(self, serializer):
        requested_status = serializer.validated_data.get('status')
        if requested_status in ('approved', 'scheduled', 'sending', 'completed'):
            if not user_has_capability(self.request.user, 'mail.campaigns.send'):
                raise PermissionDenied('Requires mail.campaigns.send permission to approve or schedule campaigns.')
        serializer.save()

    @action(detail=True, methods=['post'], url_path='preview-audience')
    def preview_audience(self, request, pk=None):
        camp = self.get_object()
        res = resolve_campaign_audience(camp)
        return Response({
            'total_matching_segment': res['total_matching_segment'],
            'eligible_count': res['eligible_count'],
            'unconsented_excluded': res['unconsented_excluded'],
            'suppressed_excluded': res['suppressed_excluded'],
            'sample_recipients': [
                {'name': c.name, 'email': c.email, 'group': c.group, 'product_interest': c.product_interest}
                for c in res['eligible_contacts'][:15]
            ],
        })

    @action(detail=True, methods=['post'], url_path='send-test')
    def send_test(self, request, pk=None):
        camp = self.get_object()
        to_email = (request.data.get('to_email') or '').strip().lower()
        if not to_email or '@' not in to_email:
            return Response({'detail': 'Valid to_email required.'}, status=status.HTTP_400_BAD_REQUEST)
        msg = MailMessage.objects.create(
            mailbox=camp.sender_mailbox,
            folder=MailMessage.FOLDER_SENT,
            direction='outbound',
            from_name=camp.sender_mailbox.display_name,
            from_email=camp.sender_mailbox.email,
            to_recipients=[{'name': '', 'email': to_email}],
            subject=f'[Test Campaign] {camp.subject}',
            body_text=camp.body_text,
            body_html=camp.body_html,
            is_read=True,
            delivery_status='queued',
            created_by=request.user,
        )
        res = dispatch_mail_message(msg, include_signature=False)
        return Response({'dispatch': res})

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        if not user_has_capability(request.user, 'mail.campaigns.send'):
            raise PermissionDenied('Requires mail.campaigns.send capability to approve marketing campaigns.')
        camp = self.get_object()
        camp.status = 'scheduled' if camp.scheduled_for else 'approved'
        camp.approved_by = request.user
        camp.save(update_fields=['status', 'approved_by', 'updated_at'])
        record_audit_log(
            request=request,
            action='publish',
            resource_type='mail_campaign',
            resource_id=camp.id,
            summary=f'Approved marketing campaign "{camp.name}"',
        )
        return Response(MailCampaignSerializer(camp).data)

    @action(detail=True, methods=['post'])
    def launch(self, request, pk=None):
        if not user_has_capability(request.user, 'mail.campaigns.send'):
            raise PermissionDenied('Requires mail.campaigns.send permission to dispatch campaigns.')
        camp = self.get_object()
        if camp.status not in ('approved', 'scheduled'):
            camp.approved_by = request.user
            camp.status = 'approved'
            camp.save(update_fields=['status', 'approved_by', 'updated_at'])
        res = dispatch_campaign(camp)
        record_audit_log(
            request=request,
            action='publish',
            resource_type='mail_campaign',
            resource_id=camp.id,
            summary=f'Dispatched campaign "{camp.name}" ({res.get("accepted", 0)} accepted, {res.get("suppressed_excluded", 0)} excluded)',
        )
        return Response({'campaign': MailCampaignSerializer(camp).data, 'dispatch': res})

    @action(detail=True, methods=['post'])
    def cancel(self, request, pk=None):
        camp = self.get_object()
        camp.status = 'cancelled'
        camp.save(update_fields=['status', 'updated_at'])
        return Response(MailCampaignSerializer(camp).data)

    @action(detail=True, methods=['get'])
    def recipients(self, request, pk=None):
        camp = self.get_object()
        recs = camp.recipients.select_related('contact').all()[:300]
        return Response(MailCampaignRecipientSerializer(recs, many=True).data)


class KMToMailSnippetsView(APIView):
    """Supplies verified KM product descriptions, active pricing, and FAQs for direct Mail insertion."""

    permission_classes = [IsPanelUser, HasPanelCapability]
    required_capability = 'km.view'

    def get(self, request):
        from apps.km.models import KMArticle, KMCustomerFAQ, KMPricingPlan

        allowed_products = get_allowed_km_products(get_user_profile(request.user))
        can_price = user_has_capability(request.user, 'km.pricing.view')

        articles_qs = KMArticle.objects.filter(
            is_deleted=False,
            status='published',
            is_verified=True,
            record_type__in=['product_overview', 'comparison', 'offer', 'marketing_copy'],
        ).exclude(visibility='restricted')
        if allowed_products:
            articles_qs = articles_qs.filter(product_slug__in=allowed_products)

        pricing = []
        if can_price:
            p_qs = KMPricingPlan.objects.filter(is_current=True, is_active=True, approval_status='approved')
            if allowed_products:
                p_qs = p_qs.filter(product_slug__in=allowed_products)
            for p in p_qs:
                pricing.append({
                    'id': p.id,
                    'product': p.get_product_slug_display(),
                    'product_slug': p.product_slug,
                    'plan_name': p.plan_name,
                    'price_display': p.price_display,
                    'billing_period': p.billing_period,
                    'setup_fee_display': p.setup_fee_display,
                    'summary_snippet': (
                        f"{p.get_product_slug_display()} — {p.plan_name}: {p.price_display} ({p.billing_period}). "
                        f"Setup: {p.setup_fee_display}. Key includes: {', '.join((p.included_features or [])[:3])}."
                    ),
                })

        faqs = []
        faq_qs = KMCustomerFAQ.objects.filter(approval_status='approved')
        if allowed_products:
            faq_qs = faq_qs.filter(product_slug__in=allowed_products)
        for f in faq_qs[:20]:
            faqs.append({
                'id': f.id,
                'product': f.get_product_slug_display(),
                'question': f.question,
                'answer': f.answer,
            })

        return Response({
            'product_pitches': [
                {
                    'id': a.id,
                    'product': a.get_product_slug_display(),
                    'title': a.title,
                    'summary': a.summary,
                    'verified_at': a.verified_at,
                }
                for a in articles_qs[:15]
            ],
            'approved_pricing': pricing,
            'approved_faqs': faqs,
        })


class PricingDriftCheckView(APIView):
    permission_classes = [IsPanelUser, HasPanelCapability]
    required_capability = 'mail.view'

    def get(self, request):
        warnings = detect_template_pricing_drift()
        return Response({'warnings': warnings, 'has_drift': len(warnings) > 0})


TRANSPARENT_1PX_GIF = base64.b64decode('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7')


class PublicMailUnsubscribeView(APIView):
    """One-click RFC 8058 / GDPR compliant unsubscribe using unique recipient token."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def _process_unsub(self, token: str):
        recip = MailCampaignRecipient.objects.select_related('campaign', 'contact').filter(unsubscribe_token=token).first()
        if not recip:
            return None
        if recip.status != 'unsubscribed':
            recip.status = 'unsubscribed'
            recip.save(update_fields=['status'])
            recip.campaign.unsubscribe_count += 1
            recip.campaign.save(update_fields=['unsubscribe_count', 'updated_at'])
        if recip.contact:
            recip.contact.consent_status = 'unsubscribed'
            recip.contact.save(update_fields=['consent_status', 'updated_at'])
        MailSuppression.objects.update_or_create(
            email=recip.email.lower(),
            defaults={
                'reason': 'unsubscribe',
                'diagnostic_code': f'One-click unsubscribe from campaign #{recip.campaign_id}',
                'is_active': True,
            },
        )
        return recip

    def get(self, request, token: str):
        from django.utils.html import escape
        recip = self._process_unsub(token)
        if not recip:
            return HttpResponse('<h2>Invalid unsubscribe token.</h2>', status=404, content_type='text/html')
        if request.query_params.get('format') == 'json':
            return Response({'unsubscribed': True, 'email': recip.email})
        return HttpResponse(
            f'<html><body style="font-family:\'Space Grotesk\',-apple-system,BlinkMacSystemFont,sans-serif;padding:40px;max-width:520px;margin:auto;">'
            f'<h2>You have been unsubscribed</h2>'
            f'<p><code>{escape(recip.email)}</code> has been permanently removed from KDR Softwares marketing lists.</p>'
            f'</body></html>',
            content_type='text/html',
        )

    def post(self, request, token: str):
        recip = self._process_unsub(token)
        if not recip:
            return Response({'detail': 'Invalid token.'}, status=status.HTTP_404_NOT_FOUND)
        return Response({'unsubscribed': True, 'email': recip.email})


class PublicMailOpenPixelView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def get(self, request, token: str):
        recip = MailCampaignRecipient.objects.select_related('campaign').filter(tracking_token=token).first()
        if recip and recip.campaign.enable_open_tracking:
            recip.opens_count += 1
            recip.save(update_fields=['opens_count'])
            recip.campaign.open_count_estimate += 1
            recip.campaign.save(update_fields=['open_count_estimate', 'updated_at'])
        return HttpResponse(TRANSPARENT_1PX_GIF, content_type='image/gif')


class PublicMailClickRedirectView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def get(self, request, token: str):
        from urllib.parse import urlparse
        from django.conf import settings as dj_settings

        target = (request.query_params.get('u') or '').strip()
        parsed = urlparse(target)
        if parsed.scheme not in ('http', 'https') or not parsed.netloc:
            return Response({'detail': 'Invalid target URL.'}, status=status.HTTP_400_BAD_REQUEST)

        recip = MailCampaignRecipient.objects.select_related('campaign').filter(tracking_token=token).first()
        if not recip:
            return Response({'detail': 'Invalid tracking token.'}, status=status.HTTP_404_NOT_FOUND)

        sig = (request.query_params.get('sig') or '').strip()
        expected_sig = hmac.new(
            dj_settings.SECRET_KEY.encode('utf-8'),
            f'{token}:{target}'.encode('utf-8'),
            'sha256',
        ).hexdigest()
        host = (parsed.hostname or '').lower()
        is_kdr_host = host == 'kdrsoftwares.in' or host.endswith('.kdrsoftwares.in')
        in_campaign_body = target in (recip.campaign.body_html or '') or target in (recip.campaign.body_text or '')
        if not (is_kdr_host or in_campaign_body or (sig and hmac.compare_digest(sig, expected_sig))):
            return Response({'detail': 'Redirect target not authorized for this campaign.'}, status=status.HTTP_400_BAD_REQUEST)

        if recip.campaign.enable_click_tracking:
            recip.clicks_count += 1
            recip.save(update_fields=['clicks_count'])
            recip.campaign.click_count += 1
            recip.campaign.save(update_fields=['click_count', 'updated_at'])
        return HttpResponseRedirect(target)
