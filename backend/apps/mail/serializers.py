from rest_framework import serializers

from .dms_client import (
    DMSProvisioningError,
    dms_change_password,
    dms_create_mailbox,
    dms_set_quota,
    dms_set_restriction,
    validate_mailbox_address,
    validate_strong_mailbox_password,
)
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
from .services import build_snippet, get_or_create_domain_config, html_to_plain_text, normalize_recipients, sanitize_email_html


class MailDomainConfigSerializer(serializers.ModelSerializer):
    smtp_password = serializers.CharField(write_only=True, required=False, allow_blank=True)
    has_smtp_password = serializers.SerializerMethodField()

    class Meta:
        model = MailDomainConfig
        fields = [
            'id',
            'domain',
            'mail_host',
            'vps_ip',
            'smtp_host',
            'smtp_port',
            'smtp_use_tls',
            'smtp_use_ssl',
            'smtp_username',
            'smtp_password',
            'has_smtp_password',
            'smtp_mode',
            'imap_host',
            'imap_port',
            'imap_use_ssl',
            'inbound_webhook_secret',
            'dkim_selector',
            'dkim_public_key',
            'dkim_private_key_path',
            'spf_expected',
            'dmarc_expected',
            'dns_verification_cache',
            'last_dns_checked_at',
            'auto_ack_enquiry_enabled',
            'enquiry_ack_template_key',
            'enquiry_notify_template_key',
            'enquiry_notify_recipients',
            'retention_trash_days',
            'retention_spam_days',
            'max_attachment_mb',
            'block_remote_images_by_default',
            'updated_at',
        ]
        read_only_fields = ['dns_verification_cache', 'last_dns_checked_at', 'updated_at']

    def get_has_smtp_password(self, obj) -> bool:
        return bool(obj.smtp_password_encrypted)

    def update(self, instance, validated_data):
        raw_pw = validated_data.pop('smtp_password', None)
        obj = super().update(instance, validated_data)
        if raw_pw is not None and raw_pw != '':
            obj.set_smtp_password(raw_pw)
            obj.save(update_fields=['smtp_password_encrypted', 'updated_at'])
        return obj


class MailboxAccessSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source='user.username', read_only=True)
    user_email = serializers.CharField(source='user.email', read_only=True)
    mailbox_email = serializers.CharField(source='mailbox.email', read_only=True)

    class Meta:
        model = MailboxAccess
        fields = [
            'id',
            'user',
            'username',
            'user_email',
            'mailbox',
            'mailbox_email',
            'can_read',
            'can_send',
            'can_manage',
            'is_default',
            'created_at',
        ]


class MailboxAccountSerializer(serializers.ModelSerializer):
    username = serializers.CharField(write_only=True, required=False, allow_blank=True)
    email = serializers.CharField(required=False, allow_blank=True)
    password = serializers.CharField(write_only=True, required=False, allow_blank=True)
    confirm_password = serializers.CharField(write_only=True, required=False, allow_blank=True)
    has_password = serializers.SerializerMethodField()
    unread_count = serializers.SerializerMethodField()
    message_count = serializers.SerializerMethodField()
    used_mb = serializers.SerializerMethodField()
    available_mb = serializers.SerializerMethodField()
    usage_percent = serializers.SerializerMethodField()

    class Meta:
        model = MailboxAccount
        fields = [
            'id',
            'username',
            'email',
            'local_part',
            'domain',
            'display_name',
            'description',
            'mailbox_type',
            'password',
            'confirm_password',
            'has_password',
            'quota_mb',
            'used_bytes',
            'server_usage_bytes',
            'total_messages_server',
            'server_provisioned',
            'used_mb',
            'available_mb',
            'usage_percent',
            'message_count',
            'is_active',
            'is_default_sender',
            'aliases',
            'forward_to',
            'keep_local_copy_on_forward',
            'signature_html',
            'signature_text',
            'auto_reply_enabled',
            'auto_reply_subject',
            'auto_reply_body',
            'auto_reply_start',
            'auto_reply_end',
            'imap_sync_enabled',
            'last_imap_sync_at',
            'last_imap_uid',
            'uid_validity',
            'last_imap_error',
            'unread_count',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'local_part',
            'domain',
            'used_bytes',
            'server_usage_bytes',
            'total_messages_server',
            'server_provisioned',
            'last_imap_sync_at',
            'last_imap_uid',
            'uid_validity',
            'last_imap_error',
            'created_at',
            'updated_at',
        ]

    def get_has_password(self, obj) -> bool:
        return bool(obj.password_hash)

    def get_unread_count(self, obj) -> int:
        return obj.messages.filter(folder=MailMessage.FOLDER_INBOX, is_read=False).count()

    def get_message_count(self, obj) -> int:
        if obj.total_messages_server is not None:
            return max(obj.total_messages_server, obj.messages.count())
        return obj.messages.count()

    def get_used_mb(self, obj) -> float:
        effective_bytes = obj.server_usage_bytes if obj.server_usage_bytes is not None else (obj.used_bytes or 0)
        return round(effective_bytes / (1024 * 1024), 2)

    def get_available_mb(self, obj) -> float:
        quota = float(obj.quota_mb or 2048)
        return round(max(0.0, quota - self.get_used_mb(obj)), 2)

    def get_usage_percent(self, obj) -> float:
        quota = float(obj.quota_mb or 2048)
        if quota <= 0:
            return 0.0
        return round(min(100.0, (self.get_used_mb(obj) / quota) * 100.0), 1)

    def validate(self, attrs):
        domain_cfg = get_or_create_domain_config()
        allowed_domain = domain_cfg.domain or 'kdrsoftwares.in'

        raw_username = (attrs.pop('username', '') or '').strip()
        raw_email = (attrs.get('email') or '').strip()

        if self.instance is None:
            addr_input = raw_email or raw_username
            if not addr_input:
                raise serializers.ValidationError({'email': 'Mailbox username or email address is required.'})
            try:
                clean_email = validate_mailbox_address(addr_input, allowed_domain=allowed_domain)
            except ValueError as exc:
                raise serializers.ValidationError({'email': str(exc)}) from exc

            if MailboxAccount.objects.filter(email=clean_email).exists():
                raise serializers.ValidationError({'email': f'Mailbox {clean_email} already exists.'})
            attrs['email'] = clean_email
        elif raw_email and raw_email.lower() != self.instance.email.lower():
            raise serializers.ValidationError({'email': 'Primary mailbox email address cannot be renamed.'})

        raw_pw = attrs.get('password')
        confirm_pw = attrs.pop('confirm_password', None)
        if raw_pw:
            if confirm_pw is not None and confirm_pw != '' and raw_pw != confirm_pw:
                raise serializers.ValidationError({'confirm_password': 'Passwords do not match.'})
            target_email = attrs.get('email') or (self.instance.email if self.instance else '')
            try:
                validate_strong_mailbox_password(raw_pw, target_email)
            except ValueError as exc:
                raise serializers.ValidationError({'password': str(exc)}) from exc

        quota = attrs.get('quota_mb')
        if quota is not None and (quota < 50 or quota > 102400):
            raise serializers.ValidationError({'quota_mb': 'Quota must be between 50 MB and 102400 MB.'})

        return attrs

    def create(self, validated_data):
        raw_pw = validated_data.pop('password', '')
        email_addr = validated_data['email']
        quota_mb = validated_data.get('quota_mb', 2048)

        provisioned = False
        if raw_pw:
            try:
                dms_res = dms_create_mailbox(email_addr, raw_pw, quota_mb=quota_mb)
                provisioned = bool(dms_res.get('provisioned', False))
            except (DMSProvisioningError, ValueError) as exc:
                raise serializers.ValidationError({'detail': str(exc)}) from exc

        mailbox = MailboxAccount(**validated_data)
        mailbox.server_provisioned = provisioned
        if raw_pw:
            mailbox.set_mailbox_password(raw_pw)
        mailbox.save()
        return mailbox

    def update(self, instance, validated_data):
        raw_pw = validated_data.pop('password', None)
        new_quota = validated_data.get('quota_mb')
        new_active = validated_data.get('is_active')

        if raw_pw:
            try:
                dms_change_password(instance.email, raw_pw)
            except (DMSProvisioningError, ValueError) as exc:
                raise serializers.ValidationError({'detail': str(exc)}) from exc

        if new_quota is not None and new_quota != instance.quota_mb:
            try:
                dms_set_quota(instance.email, new_quota)
            except (DMSProvisioningError, ValueError) as exc:
                raise serializers.ValidationError({'detail': str(exc)}) from exc

        if new_active is not None and new_active != instance.is_active:
            try:
                dms_set_restriction(instance.email, suspend=not new_active)
            except (DMSProvisioningError, ValueError) as exc:
                raise serializers.ValidationError({'detail': str(exc)}) from exc

        mailbox = super().update(instance, validated_data)
        if raw_pw:
            mailbox.set_mailbox_password(raw_pw)
            mailbox.save(update_fields=['password_hash', 'dovecot_password_hash', 'smtp_credential_encrypted', 'updated_at'])
        return mailbox


class MailFolderSerializer(serializers.ModelSerializer):
    message_count = serializers.SerializerMethodField()

    class Meta:
        model = MailFolder
        fields = ['id', 'mailbox', 'name', 'slug', 'color', 'sort_order', 'message_count', 'created_at']
        read_only_fields = ['slug', 'created_at']

    def get_message_count(self, obj) -> int:
        return obj.messages.count()


SAFE_PREVIEW_MIME_TYPES = {
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/webp',
    'image/gif',
    'application/pdf',
    'text/plain',
}


class MailAttachmentSerializer(serializers.ModelSerializer):
    download_url = serializers.SerializerMethodField()
    preview_url = serializers.SerializerMethodField()
    can_preview = serializers.SerializerMethodField()

    class Meta:
        model = MailAttachment
        fields = [
            'id',
            'filename',
            'content_type',
            'file_size',
            'sha256',
            'is_inline',
            'download_url',
            'preview_url',
            'can_preview',
            'created_at',
        ]

    def get_download_url(self, obj) -> str:
        path = f'/api/v1/panel/mail/attachments/{obj.id}/download/'
        request = self.context.get('request')
        return request.build_absolute_uri(path) if request else path

    def get_preview_url(self, obj) -> str:
        path = f'/api/v1/panel/mail/attachments/{obj.id}/download/?inline=1'
        request = self.context.get('request')
        return request.build_absolute_uri(path) if request else path

    def get_can_preview(self, obj) -> bool:
        ctype = (obj.content_type or '').split(';')[0].strip().lower()
        return ctype in SAFE_PREVIEW_MIME_TYPES


class MailInternalNoteSerializer(serializers.ModelSerializer):
    author_username = serializers.ReadOnlyField(source='author.username')

    class Meta:
        model = MailInternalNote
        fields = ['id', 'message', 'author', 'author_username', 'note', 'created_at']
        read_only_fields = ['id', 'author', 'created_at']


class MailMessageListSerializer(serializers.ModelSerializer):
    mailbox_email = serializers.CharField(source='mailbox.email', read_only=True)
    mailbox_display_name = serializers.CharField(source='mailbox.display_name', read_only=True)
    assigned_to_username = serializers.ReadOnlyField(source='assigned_to.username')

    class Meta:
        model = MailMessage
        fields = [
            'id',
            'mailbox',
            'mailbox_email',
            'mailbox_display_name',
            'folder',
            'custom_folder',
            'direction',
            'message_id',
            'thread_id',
            'from_name',
            'from_email',
            'to_recipients',
            'subject',
            'snippet',
            'is_read',
            'is_starred',
            'is_important',
            'has_attachments',
            'labels',
            'delivery_status',
            'scheduled_for',
            'snoozed_until',
            'sent_at',
            'received_at',
            'imap_uid',
            'uid_validity',
            'imap_folder',
            'assigned_to',
            'assigned_to_username',
            'conversation_status',
            'priority',
            'follow_up_at',
            'related_enquiry',
            'created_at',
        ]


class MailMessageDetailSerializer(serializers.ModelSerializer):
    mailbox_email = serializers.CharField(source='mailbox.email', read_only=True)
    mailbox_display_name = serializers.CharField(source='mailbox.display_name', read_only=True)
    assigned_to_username = serializers.ReadOnlyField(source='assigned_to.username')
    attachments = MailAttachmentSerializer(many=True, read_only=True)
    internal_notes = MailInternalNoteSerializer(many=True, read_only=True)
    thread_messages = serializers.SerializerMethodField()
    delivery_logs = serializers.SerializerMethodField()

    class Meta:
        model = MailMessage
        fields = [
            'id',
            'mailbox',
            'mailbox_email',
            'mailbox_display_name',
            'folder',
            'custom_folder',
            'direction',
            'message_id',
            'thread_id',
            'in_reply_to',
            'references_header',
            'from_name',
            'from_email',
            'reply_to_email',
            'to_recipients',
            'cc_recipients',
            'bcc_recipients',
            'subject',
            'snippet',
            'body_text',
            'body_html',
            'raw_headers',
            'spam_score',
            'auth_results',
            'is_read',
            'is_starred',
            'is_important',
            'has_attachments',
            'labels',
            'delivery_status',
            'scheduled_for',
            'snoozed_until',
            'sent_at',
            'received_at',
            'imap_uid',
            'uid_validity',
            'imap_folder',
            'assigned_to',
            'assigned_to_username',
            'conversation_status',
            'priority',
            'follow_up_at',
            'related_enquiry',
            'attachments',
            'internal_notes',
            'thread_messages',
            'delivery_logs',
            'created_at',
            'updated_at',
        ]

    def get_thread_messages(self, obj):
        if not obj.thread_id:
            return []
        peers = (
            MailMessage.objects.filter(mailbox=obj.mailbox, thread_id=obj.thread_id)
            .exclude(id=obj.id)
            .order_by('created_at', 'id')[:20]
        )
        return MailMessageListSerializer(peers, many=True).data

    def get_delivery_logs(self, obj):
        return MailDeliveryLogSerializer(obj.delivery_logs.all()[:10], many=True).data


class ComposeMailSerializer(serializers.Serializer):
    mailbox_id = serializers.IntegerField()
    draft_id = serializers.IntegerField(required=False, allow_null=True)
    to = serializers.JSONField()
    cc = serializers.JSONField(required=False, default=list)
    bcc = serializers.JSONField(required=False, default=list)
    subject = serializers.CharField(max_length=500, allow_blank=True, default='')
    body_text = serializers.CharField(required=False, allow_blank=True, default='')
    body_html = serializers.CharField(required=False, allow_blank=True, default='')
    in_reply_to = serializers.CharField(required=False, allow_blank=True, default='')
    references_header = serializers.CharField(required=False, allow_blank=True, default='')
    action = serializers.ChoiceField(choices=['send', 'draft', 'schedule'], default='send')
    scheduled_for = serializers.DateTimeField(required=False, allow_null=True)
    include_signature = serializers.BooleanField(default=True)
    related_enquiry_id = serializers.IntegerField(required=False, allow_null=True)

    def validate(self, attrs):
        to_list = normalize_recipients(attrs.get('to'))
        cc_list = normalize_recipients(attrs.get('cc'))
        bcc_list = normalize_recipients(attrs.get('bcc'))
        action = attrs.get('action', 'send')

        if action in ('send', 'schedule') and not (to_list or cc_list or bcc_list):
            raise serializers.ValidationError({'to': 'At least one valid recipient email is required.'})
        if action == 'schedule' and not attrs.get('scheduled_for'):
            raise serializers.ValidationError({'scheduled_for': 'A future scheduled timestamp is required.'})

        attrs['to_normalized'] = to_list
        attrs['cc_normalized'] = cc_list
        attrs['bcc_normalized'] = bcc_list
        attrs['body_html_clean'] = sanitize_email_html(attrs.get('body_html', ''))
        if not attrs.get('body_text') and attrs['body_html_clean']:
            attrs['body_text'] = html_to_plain_text(attrs['body_html_clean'])
        attrs['snippet'] = build_snippet(attrs.get('body_text', ''), attrs['body_html_clean'])
        return attrs


class MailContactSerializer(serializers.ModelSerializer):
    assigned_to_username = serializers.ReadOnlyField(source='assigned_to.username')

    class Meta:
        model = MailContact
        fields = [
            'id',
            'name',
            'email',
            'company',
            'phone',
            'group',
            'product_interest',
            'source',
            'location',
            'tags',
            'notes',
            'consent_status',
            'consent_source',
            'consent_timestamp',
            'assigned_to',
            'assigned_to_username',
            'source_enquiry',
            'last_contacted_at',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['last_contacted_at', 'created_at', 'updated_at']


class MailDeliveryLogSerializer(serializers.ModelSerializer):
    mailbox_email = serializers.CharField(source='mailbox.email', read_only=True)

    class Meta:
        model = MailDeliveryLog
        fields = [
            'id',
            'message',
            'mailbox',
            'mailbox_email',
            'direction',
            'sender_email',
            'recipient_email',
            'subject',
            'status',
            'smtp_host',
            'smtp_code',
            'smtp_response',
            'error_message',
            'retry_count',
            'max_retries',
            'next_retry_at',
            'external_queue_id',
            'created_at',
            'updated_at',
        ]


class MailSuppressionSerializer(serializers.ModelSerializer):
    class Meta:
        model = MailSuppression
        fields = ['id', 'email', 'reason', 'diagnostic_code', 'bounce_count', 'is_active', 'created_at', 'updated_at']


class MailCampaignRecipientSerializer(serializers.ModelSerializer):
    contact_name = serializers.ReadOnlyField(source='contact.name')

    class Meta:
        model = MailCampaignRecipient
        fields = [
            'id',
            'campaign',
            'contact',
            'contact_name',
            'email',
            'status',
            'clicks_count',
            'opens_count',
            'sent_at',
            'error_message',
        ]


class MailCampaignSerializer(serializers.ModelSerializer):
    sender_email = serializers.ReadOnlyField(source='sender_mailbox.email')
    created_by_username = serializers.ReadOnlyField(source='created_by.username')
    approved_by_username = serializers.ReadOnlyField(source='approved_by.username')

    class Meta:
        model = MailCampaign
        fields = [
            'id',
            'name',
            'objective',
            'sender_mailbox',
            'sender_email',
            'reply_to_email',
            'template',
            'subject',
            'body_text',
            'body_html',
            'segment_filters',
            'status',
            'scheduled_for',
            'end_at',
            'throttle_per_minute',
            'enable_open_tracking',
            'enable_click_tracking',
            'km_pricing_reference_snapshot',
            'selected_count',
            'queued_count',
            'accepted_count',
            'bounced_count',
            'failed_count',
            'unsubscribe_count',
            'click_count',
            'open_count_estimate',
            'created_by',
            'created_by_username',
            'approved_by',
            'approved_by_username',
            'started_at',
            'completed_at',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'selected_count',
            'queued_count',
            'accepted_count',
            'bounced_count',
            'failed_count',
            'unsubscribe_count',
            'click_count',
            'open_count_estimate',
            'created_by',
            'approved_by',
            'started_at',
            'completed_at',
            'created_at',
            'updated_at',
        ]
