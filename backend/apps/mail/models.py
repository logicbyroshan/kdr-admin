import secrets
from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from django.db import models
from django.utils import timezone

from .crypto import decrypt_secret, dovecot_ssha512_hash, encrypt_secret


def generate_webhook_secret() -> str:
    return secrets.token_urlsafe(32)


class MailDomainConfig(models.Model):
    """Domain, DNS, SMTP/IMAP transport, and enquiry-automation settings."""

    domain = models.CharField(max_length=120, unique=True, default='kdrsoftwares.in')
    mail_host = models.CharField(max_length=160, default='mail.kdrsoftwares.in')
    vps_ip = models.CharField(max_length=64, default='144.79.166.17')

    # Outbound SMTP Server Configuration
    smtp_host = models.CharField(max_length=160, default='mail.kdrsoftwares.in')
    smtp_port = models.PositiveIntegerField(default=587)
    smtp_use_tls = models.BooleanField(default=True)
    smtp_use_ssl = models.BooleanField(default=False)
    smtp_username = models.CharField(max_length=160, blank=True, default='')
    smtp_password_encrypted = models.TextField(blank=True, default='')
    smtp_mode = models.CharField(
        max_length=24,
        choices=[
            ('self_hosted', 'Self-Hosted Postfix (STARTTLS/587)'),
            ('local_postfix', 'Localhost Postfix Relay (127.0.0.1:25/587)'),
            ('external_relay', 'External SMTP Relay'),
        ],
        default='self_hosted',
    )

    # Inbound IMAP Configuration
    imap_host = models.CharField(max_length=160, default='mail.kdrsoftwares.in')
    imap_port = models.PositiveIntegerField(default=993)
    imap_use_ssl = models.BooleanField(default=True)

    # Postfix/Pipe Inbound Webhook Secret
    inbound_webhook_secret = models.CharField(max_length=128, default=generate_webhook_secret)

    # DNS & Authentication Metadata
    dkim_selector = models.CharField(max_length=60, default='mail')
    dkim_public_key = models.TextField(blank=True, default='')
    dkim_private_key_path = models.CharField(
        max_length=255, blank=True, default='/etc/rspamd/dkim/kdrsoftwares.in.mail.key'
    )
    spf_expected = models.CharField(
        max_length=255,
        default='v=spf1 mx a:mail.kdrsoftwares.in ip4:144.79.166.17 ~all',
    )
    dmarc_expected = models.CharField(
        max_length=255,
        default='v=DMARC1; p=quarantine; sp=quarantine; rua=mailto:dmarc@kdrsoftwares.in; adkim=r; aspf=r;',
    )
    dns_verification_cache = models.JSONField(default=dict, blank=True)
    last_dns_checked_at = models.DateTimeField(null=True, blank=True)

    # Enquiry & Website Automation Integration
    auto_ack_enquiry_enabled = models.BooleanField(default=True)
    enquiry_ack_template_key = models.CharField(max_length=80, default='enquiry_ack')
    enquiry_notify_template_key = models.CharField(max_length=80, default='admin_notify')
    enquiry_notify_recipients = models.TextField(
        default='hello@kdrsoftwares.in,sales@kdrsoftwares.in',
        help_text='Comma-separated internal mailboxes/emails notified on website enquiry',
    )

    # Retention & Security Policies
    retention_trash_days = models.PositiveIntegerField(default=30)
    retention_spam_days = models.PositiveIntegerField(default=30)
    max_attachment_mb = models.PositiveIntegerField(default=15)
    block_remote_images_by_default = models.BooleanField(default=True)

    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['domain']

    def set_smtp_password(self, raw_password: str):
        self.smtp_password_encrypted = encrypt_secret(raw_password)

    def get_smtp_password(self) -> str:
        if not self.smtp_password_encrypted:
            return ''
        try:
            return decrypt_secret(self.smtp_password_encrypted)
        except ValueError:
            return ''

    def __str__(self) -> str:
        return f'{self.domain} ({self.mail_host})'


class MailboxAccount(models.Model):
    """Virtual mailbox account supporting Webmail UI, Postfix/Dovecot SQL sync, quotas & auto-replies."""

    MAILBOX_TYPES = [
        ('primary', 'Primary / Corporate Mailbox'),
        ('department', 'Department / Shared Inbox'),
        ('noreply', 'Automated / No-Reply Dispatch'),
        ('alias_only', 'Forward / Alias Only'),
    ]

    email = models.EmailField(unique=True, db_index=True)
    local_part = models.CharField(max_length=100, db_index=True)
    domain = models.CharField(max_length=120, default='kdrsoftwares.in', db_index=True)
    display_name = models.CharField(max_length=150)
    mailbox_type = models.CharField(max_length=24, choices=MAILBOX_TYPES, default='department')

    # Credentials
    password_hash = models.CharField(max_length=255, blank=True, default='')
    dovecot_password_hash = models.CharField(
        max_length=255,
        blank=True,
        default='',
        help_text='Salted {SSHA512} digest compatible with Dovecot/Postfix SQL passdb',
    )
    smtp_credential_encrypted = models.TextField(
        blank=True,
        default='',
        help_text='Encrypted per-mailbox SMTP/IMAP auth secret for outbound relay & IMAP sync',
    )

    # Quota & Status
    quota_mb = models.PositiveIntegerField(default=2048)
    used_bytes = models.BigIntegerField(default=0)
    server_usage_bytes = models.BigIntegerField(
        null=True,
        blank=True,
        help_text='Real Dovecot/DMS maildir usage in bytes when reported by server; null if unavailable',
    )
    total_messages_server = models.PositiveIntegerField(
        null=True,
        blank=True,
        help_text='Total messages reported by IMAP/Dovecot server; null if unavailable',
    )
    server_provisioned = models.BooleanField(
        default=False,
        help_text='True once mailbox creation/existence is confirmed on Docker Mailserver',
    )
    description = models.TextField(blank=True, default='')
    is_active = models.BooleanField(default=True, db_index=True)
    is_default_sender = models.BooleanField(default=False)

    # Routing: Aliases & Forwarding
    aliases = models.JSONField(default=list, blank=True)
    forward_to = models.JSONField(default=list, blank=True)
    keep_local_copy_on_forward = models.BooleanField(default=True)

    # Signature & Out-of-Office Auto-Reply
    signature_html = models.TextField(blank=True, default='')
    signature_text = models.TextField(blank=True, default='')
    auto_reply_enabled = models.BooleanField(default=False)
    auto_reply_subject = models.CharField(max_length=255, blank=True, default='')
    auto_reply_body = models.TextField(blank=True, default='')
    auto_reply_start = models.DateTimeField(null=True, blank=True)
    auto_reply_end = models.DateTimeField(null=True, blank=True)

    # IMAP Sync Cursor
    imap_sync_enabled = models.BooleanField(default=True)
    last_imap_sync_at = models.DateTimeField(null=True, blank=True)
    last_imap_uid = models.PositiveIntegerField(default=0)
    uid_validity = models.BigIntegerField(default=0)
    folder_uid_state = models.JSONField(
        default=dict,
        blank=True,
        help_text='Per-folder IMAP UIDVALIDITY and last UID cursor tracking',
    )
    last_imap_error = models.CharField(max_length=255, blank=True, default='')

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-is_default_sender', 'email']

    def save(self, *args, **kwargs):
        if self.email and '@' in self.email:
            self.email = self.email.strip().lower()
            self.local_part, self.domain = self.email.split('@', 1)
        super().save(*args, **kwargs)

    def set_mailbox_password(self, raw_password: str):
        self.password_hash = make_password(raw_password)
        self.dovecot_password_hash = dovecot_ssha512_hash(raw_password)
        self.smtp_credential_encrypted = encrypt_secret(raw_password)

    def check_mailbox_password(self, raw_password: str) -> bool:
        if not self.password_hash:
            return False
        return check_password(raw_password, self.password_hash)

    def get_mailbox_secret(self) -> str:
        if not self.smtp_credential_encrypted:
            return ''
        try:
            return decrypt_secret(self.smtp_credential_encrypted)
        except ValueError:
            return ''

    def is_auto_reply_active_now(self) -> bool:
        if not self.auto_reply_enabled or not self.auto_reply_body.strip():
            return False
        now = timezone.now()
        if self.auto_reply_start and now < self.auto_reply_start:
            return False
        if self.auto_reply_end and now > self.auto_reply_end:
            return False
        return True

    def __str__(self) -> str:
        return f'{self.display_name} <{self.email}>'


class MailboxAccess(models.Model):
    """Granular permission mapping between KDR Panel users and corporate Mailboxes."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='mailbox_accesses',
    )
    mailbox = models.ForeignKey(
        MailboxAccount,
        on_delete=models.CASCADE,
        related_name='user_accesses',
    )
    can_read = models.BooleanField(default=True)
    can_send = models.BooleanField(default=True)
    can_manage = models.BooleanField(default=False)
    is_default = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('user', 'mailbox')
        ordering = ['-is_default', 'id']

    def __str__(self) -> str:
        return f'{self.user} -> {self.mailbox.email}'


class MailFolder(models.Model):
    """Custom user/mailbox folders & color labels beyond system folders."""

    mailbox = models.ForeignKey(
        MailboxAccount,
        on_delete=models.CASCADE,
        related_name='custom_folders',
    )
    name = models.CharField(max_length=80)
    slug = models.SlugField(max_length=90)
    color = models.CharField(max_length=24, default='#0062E3')
    sort_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('mailbox', 'slug')
        ordering = ['sort_order', 'name']

    def __str__(self) -> str:
        return f'{self.mailbox.email}/{self.name}'


class MailMessage(models.Model):
    """Persisted inbound, outbound, draft, and scheduled email messages."""

    FOLDER_INBOX = 'inbox'
    FOLDER_SENT = 'sent'
    FOLDER_DRAFTS = 'drafts'
    FOLDER_SNOOZED = 'snoozed'
    FOLDER_SCHEDULED = 'scheduled'
    FOLDER_ARCHIVE = 'archive'
    FOLDER_SPAM = 'spam'
    FOLDER_TRASH = 'trash'

    FOLDER_CHOICES = [
        (FOLDER_INBOX, 'Inbox'),
        (FOLDER_SENT, 'Sent'),
        (FOLDER_DRAFTS, 'Drafts'),
        (FOLDER_SNOOZED, 'Snoozed'),
        (FOLDER_SCHEDULED, 'Scheduled'),
        (FOLDER_ARCHIVE, 'Archive'),
        (FOLDER_SPAM, 'Spam'),
        (FOLDER_TRASH, 'Trash'),
    ]

    DIRECTION_CHOICES = [
        ('inbound', 'Inbound'),
        ('outbound', 'Outbound'),
        ('draft', 'Draft'),
        ('system', 'Automated / System'),
    ]

    DELIVERY_STATUS_CHOICES = [
        ('draft', 'Draft'),
        ('scheduled', 'Scheduled'),
        ('queued', 'Queued'),
        ('sending', 'Sending'),
        ('accepted_by_smtp', 'Accepted by SMTP'),
        ('sent', 'Sent'),
        ('delivered', 'Delivered'),
        ('deferred', 'Deferred'),
        ('bounced', 'Bounced'),
        ('failed', 'Failed'),
        ('received', 'Received'),
    ]

    mailbox = models.ForeignKey(
        MailboxAccount,
        on_delete=models.CASCADE,
        related_name='messages',
    )
    folder = models.CharField(max_length=20, choices=FOLDER_CHOICES, default=FOLDER_INBOX, db_index=True)
    custom_folder = models.ForeignKey(
        MailFolder,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='messages',
    )
    direction = models.CharField(max_length=16, choices=DIRECTION_CHOICES, default='inbound', db_index=True)

    # Threading & RFC 5322 Headers
    message_id = models.CharField(max_length=255, db_index=True)
    thread_id = models.CharField(max_length=255, blank=True, default='', db_index=True)
    in_reply_to = models.CharField(max_length=255, blank=True, default='', db_index=True)
    references_header = models.TextField(blank=True, default='')

    # Addressing
    from_name = models.CharField(max_length=160, blank=True, default='')
    from_email = models.EmailField(db_index=True)
    reply_to_email = models.EmailField(blank=True, default='')
    to_recipients = models.JSONField(default=list)
    cc_recipients = models.JSONField(default=list, blank=True)
    bcc_recipients = models.JSONField(default=list, blank=True)

    # Content
    subject = models.CharField(max_length=500, blank=True, default='(No Subject)')
    snippet = models.CharField(max_length=280, blank=True, default='')
    body_text = models.TextField(blank=True, default='')
    body_html = models.TextField(blank=True, default='')
    raw_headers = models.JSONField(default=dict, blank=True)
    spam_score = models.FloatField(default=0.0)
    auth_results = models.JSONField(
        default=dict,
        blank=True,
        help_text='Parsed SPF, DKIM, DMARC verification state for inbound mail',
    )

    # State Flags
    is_read = models.BooleanField(default=False, db_index=True)
    is_starred = models.BooleanField(default=False, db_index=True)
    is_important = models.BooleanField(default=False, db_index=True)
    has_attachments = models.BooleanField(default=False)
    labels = models.JSONField(default=list, blank=True)

    # Delivery & Scheduling
    delivery_status = models.CharField(
        max_length=24,
        choices=DELIVERY_STATUS_CHOICES,
        default='received',
        db_index=True,
    )
    scheduled_for = models.DateTimeField(null=True, blank=True, db_index=True)
    snoozed_until = models.DateTimeField(null=True, blank=True, db_index=True)
    sent_at = models.DateTimeField(null=True, blank=True, db_index=True)
    received_at = models.DateTimeField(null=True, blank=True, db_index=True)
    imap_uid = models.PositiveIntegerField(null=True, blank=True, db_index=True)
    uid_validity = models.BigIntegerField(default=0)
    imap_folder = models.CharField(max_length=100, blank=True, default='INBOX')

    # Shared Inbox & CRM Collaboration
    assigned_to = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='assigned_mail_messages',
    )
    conversation_status = models.CharField(
        max_length=24,
        choices=[
            ('open', 'Open'),
            ('in_progress', 'In Progress'),
            ('waiting_customer', 'Waiting Customer'),
            ('resolved', 'Resolved'),
        ],
        default='open',
        db_index=True,
    )
    priority = models.CharField(
        max_length=16,
        choices=[('low', 'Low'), ('normal', 'Normal'), ('high', 'High'), ('urgent', 'Urgent')],
        default='normal',
    )
    follow_up_at = models.DateTimeField(null=True, blank=True, db_index=True)

    # Relations
    related_enquiry = models.ForeignKey(
        'enquiries.Enquiry',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='mail_messages',
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='authored_mail_messages',
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-received_at', '-sent_at', '-created_at', '-id']
        indexes = [
            models.Index(fields=['mailbox', 'folder', '-created_at']),
            models.Index(fields=['mailbox', 'is_read', 'folder']),
            models.Index(fields=['thread_id', 'created_at']),
        ]

    def __str__(self) -> str:
        return f'[{self.folder}] {self.subject[:60]} ({self.from_email})'


class MailAttachment(models.Model):
    """Secure file attachment associated with a MailMessage."""

    message = models.ForeignKey(
        MailMessage,
        on_delete=models.CASCADE,
        related_name='attachments',
    )
    file = models.FileField(upload_to='mail/attachments/%Y/%m/')
    filename = models.CharField(max_length=255)
    content_type = models.CharField(max_length=120, default='application/octet-stream')
    file_size = models.PositiveIntegerField(default=0)
    sha256 = models.CharField(max_length=64, blank=True, default='')
    is_inline = models.BooleanField(default=False)
    content_id = models.CharField(max_length=160, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['id']

    def __str__(self) -> str:
        return f'{self.filename} ({self.file_size} bytes)'


class MailContact(models.Model):
    """Corporate address book, marketing consent status & segmentation metadata."""

    GROUPS = [
        ('lead', 'Lead / Prospect'),
        ('client', 'Active Client'),
        ('partner', 'Partner'),
        ('vendor', 'Vendor'),
        ('team', 'Internal Team'),
        ('general', 'General Contact'),
    ]

    CONSENT_CHOICES = [
        ('not_set', 'No Marketing Consent (Transactional Only)'),
        ('opted_in', 'Opted In (Marketing Eligible)'),
        ('unsubscribed', 'Unsubscribed / Opted Out'),
        ('bounced', 'Bounced / Invalid'),
    ]

    name = models.CharField(max_length=160)
    email = models.EmailField(unique=True, db_index=True)
    company = models.CharField(max_length=160, blank=True, default='')
    phone = models.CharField(max_length=50, blank=True, default='')
    group = models.CharField(max_length=24, choices=GROUPS, default='general', db_index=True)
    product_interest = models.CharField(max_length=60, blank=True, default='', db_index=True)
    source = models.CharField(max_length=60, blank=True, default='manual')
    location = models.CharField(max_length=120, blank=True, default='')
    tags = models.JSONField(default=list, blank=True)
    notes = models.TextField(blank=True, default='')
    consent_status = models.CharField(
        max_length=24,
        choices=CONSENT_CHOICES,
        default='not_set',
        db_index=True,
    )
    consent_source = models.CharField(max_length=160, blank=True, default='')
    consent_timestamp = models.DateTimeField(null=True, blank=True)
    assigned_to = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='assigned_mail_contacts',
    )
    source_enquiry = models.ForeignKey(
        'enquiries.Enquiry',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='mail_contacts',
    )
    last_contacted_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['name', 'email']

    def save(self, *args, **kwargs):
        if self.email:
            self.email = self.email.strip().lower()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f'{self.name} <{self.email}>'


class MailDeliveryLog(models.Model):
    """
    Real SMTP/Inbound delivery audit trail.
    Distinguishes `accepted_by_smtp` (relay handoff) from verified `delivered` vs `bounced` / `failed`.
    """

    STATUS_CHOICES = [
        ('queued', 'Queued'),
        ('sending', 'Sending'),
        ('accepted_by_smtp', 'Accepted by SMTP Server'),
        ('delivered', 'Delivered'),
        ('deferred', 'Deferred (Will Retry)'),
        ('bounced', 'Bounced'),
        ('complained', 'Spam Complaint'),
        ('failed', 'Failed'),
        ('suppressed', 'Blocked by Suppression List'),
        ('received', 'Inbound Received'),
    ]

    DIRECTION_CHOICES = [
        ('outbound', 'Outbound'),
        ('inbound', 'Inbound'),
        ('bounce', 'Bounce / DSN'),
        ('automation', 'Automated Enquiry / System'),
    ]

    message = models.ForeignKey(
        MailMessage,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='delivery_logs',
    )
    mailbox = models.ForeignKey(
        MailboxAccount,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='delivery_logs',
    )
    direction = models.CharField(max_length=20, choices=DIRECTION_CHOICES, default='outbound', db_index=True)
    sender_email = models.EmailField(db_index=True)
    recipient_email = models.EmailField(db_index=True)
    subject = models.CharField(max_length=500, blank=True, default='')
    status = models.CharField(max_length=24, choices=STATUS_CHOICES, default='queued', db_index=True)
    smtp_host = models.CharField(max_length=200, blank=True, default='')
    smtp_code = models.CharField(max_length=32, blank=True, default='')
    smtp_response = models.TextField(blank=True, default='')
    error_message = models.TextField(blank=True, default='')
    retry_count = models.PositiveSmallIntegerField(default=0)
    max_retries = models.PositiveSmallIntegerField(default=3)
    next_retry_at = models.DateTimeField(null=True, blank=True, db_index=True)
    external_queue_id = models.CharField(max_length=160, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at', '-id']

    def __str__(self) -> str:
        return f'[{self.status}] {self.sender_email} -> {self.recipient_email}'


class MailSuppression(models.Model):
    """Bounce / Complaint / Unsubscribe suppression list preventing further outbound dispatches."""

    REASON_CHOICES = [
        ('hard_bounce', 'Hard Bounce (5xx Permanent Failure)'),
        ('soft_bounce_limit', 'Repeated Soft Bounces'),
        ('complaint', 'Spam / Abuse Complaint'),
        ('unsubscribe', 'Recipient Unsubscribed'),
        ('manual_block', 'Manually Suppressed by Admin'),
    ]

    email = models.EmailField(unique=True, db_index=True)
    reason = models.CharField(max_length=32, choices=REASON_CHOICES, default='hard_bounce')
    diagnostic_code = models.TextField(blank=True, default='')
    bounce_count = models.PositiveIntegerField(default=1)
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-updated_at', '-id']

    def save(self, *args, **kwargs):
        if self.email:
            self.email = self.email.strip().lower()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f'{self.email} ({self.reason})'


class MailInternalNote(models.Model):
    """Internal team-only collaboration note attached to a shared inbox thread."""

    message = models.ForeignKey(
        MailMessage,
        on_delete=models.CASCADE,
        related_name='internal_notes',
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
    )
    note = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['created_at', 'id']


class MailCampaign(models.Model):
    """Permission-based, rate-limited email marketing campaign with compliance tracking."""

    STATUS_CHOICES = [
        ('draft', 'Draft'),
        ('pending_approval', 'Pending Approval'),
        ('approved', 'Approved'),
        ('scheduled', 'Scheduled'),
        ('sending', 'Sending'),
        ('completed', 'Completed'),
        ('cancelled', 'Cancelled'),
    ]

    name = models.CharField(max_length=180)
    objective = models.CharField(max_length=255, blank=True, default='')
    sender_mailbox = models.ForeignKey(
        MailboxAccount,
        on_delete=models.PROTECT,
        related_name='campaigns',
    )
    reply_to_email = models.EmailField(blank=True, default='')
    template = models.ForeignKey(
        'cms.EmailTemplate',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='campaigns',
    )
    subject = models.CharField(max_length=500)
    body_text = models.TextField(blank=True, default='')
    body_html = models.TextField(blank=True, default='')
    segment_filters = models.JSONField(default=dict, blank=True)
    status = models.CharField(max_length=24, choices=STATUS_CHOICES, default='draft', db_index=True)
    scheduled_for = models.DateTimeField(null=True, blank=True, db_index=True)
    end_at = models.DateTimeField(null=True, blank=True)
    throttle_per_minute = models.PositiveIntegerField(default=30)
    enable_open_tracking = models.BooleanField(default=False)
    enable_click_tracking = models.BooleanField(default=True)
    km_pricing_reference_snapshot = models.JSONField(default=dict, blank=True)

    # Metrics
    selected_count = models.PositiveIntegerField(default=0)
    queued_count = models.PositiveIntegerField(default=0)
    accepted_count = models.PositiveIntegerField(default=0)
    bounced_count = models.PositiveIntegerField(default=0)
    failed_count = models.PositiveIntegerField(default=0)
    unsubscribe_count = models.PositiveIntegerField(default=0)
    click_count = models.PositiveIntegerField(default=0)
    open_count_estimate = models.PositiveIntegerField(default=0)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='created_mail_campaigns',
    )
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='approved_mail_campaigns',
    )
    started_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at', '-id']

    def __str__(self) -> str:
        return f'{self.name} [{self.status}]'


class MailCampaignRecipient(models.Model):
    """Individual recipient dispatch record with unsubscribe token & event telemetry."""

    STATUS_CHOICES = [
        ('pending', 'Pending'),
        ('queued', 'Queued'),
        ('accepted_by_smtp', 'Accepted by SMTP'),
        ('bounced', 'Bounced'),
        ('failed', 'Failed'),
        ('unsubscribed', 'Unsubscribed'),
        ('skipped_suppressed', 'Skipped (Suppressed / Opted Out)'),
    ]

    campaign = models.ForeignKey(
        MailCampaign,
        on_delete=models.CASCADE,
        related_name='recipients',
    )
    contact = models.ForeignKey(
        MailContact,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='campaign_deliveries',
    )
    email = models.EmailField(db_index=True)
    status = models.CharField(max_length=24, choices=STATUS_CHOICES, default='pending', db_index=True)
    unsubscribe_token = models.CharField(max_length=64, unique=True, db_index=True, default=generate_webhook_secret)
    tracking_token = models.CharField(max_length=64, unique=True, db_index=True, default=generate_webhook_secret)
    clicks_count = models.PositiveIntegerField(default=0)
    opens_count = models.PositiveIntegerField(default=0)
    sent_at = models.DateTimeField(null=True, blank=True)
    error_message = models.TextField(blank=True, default='')

    class Meta:
        unique_together = ('campaign', 'email')
        ordering = ['id']
