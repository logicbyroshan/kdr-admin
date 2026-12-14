"""
Core transactional email services for KDR Mail Platform:
- HTML sanitization & dangerous attachment validation
- Variable-interpolated EmailTemplate rendering
- Real SMTP outbound delivery & queue retry processing
- Real IMAP sync & Postfix pipe/webhook inbound ingestion
- DSN Bounce parsing & Suppression list enforcement
- Automated Website Enquiry acknowledgement & notification pipeline
"""

from datetime import timedelta
import email
from email import policy
from email.header import decode_header
from email.utils import formataddr, getaddresses, make_msgid, parsedate_to_datetime
import hashlib
import hmac
from html import escape, unescape
from html.parser import HTMLParser
import imaplib
import logging
import os
import re
import smtplib
import ssl
import time
from typing import Iterable
from urllib.parse import quote

from django.conf import settings
from django.core.files.base import ContentFile
from django.core.mail import EmailMultiAlternatives, get_connection
from django.db import transaction
from django.utils import timezone

from apps.cms.models import EmailTemplate

from .models import (
    MailAttachment,
    MailCampaign,
    MailCampaignRecipient,
    MailContact,
    MailDeliveryLog,
    MailDomainConfig,
    MailMessage,
    MailSuppression,
    MailboxAccount,
)

logger = logging.getLogger(__name__)

BLOCKED_ATTACHMENT_EXTENSIONS = {
    '.exe', '.bat', '.cmd', '.com', '.msi', '.msp', '.vbs', '.vbe',
    '.js', '.jse', '.wsf', '.wsh', '.ps1', '.scr', '.pif', '.dll',
    '.sys', '.drv', '.cpl', '.hta', '.jar', '.sh',
}

SAFE_EMAIL_TAGS = {
    'p', 'div', 'span', 'br', 'hr', 'strong', 'b', 'em', 'i', 'u', 's',
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li',
    'blockquote', 'code', 'pre', 'a', 'img', 'table', 'thead', 'tbody',
    'tfoot', 'tr', 'th', 'td', 'small', 'sub', 'sup',
}
VOID_EMAIL_TAGS = {'br', 'hr', 'img'}
SKIP_EMAIL_TAGS = {'script', 'style', 'iframe', 'object', 'embed', 'applet', 'svg', 'form', 'meta', 'link', 'base'}
ALLOWED_EMAIL_ATTRS = {
    'a': {'href', 'title', 'target', 'rel', 'style'},
    'img': {'src', 'alt', 'width', 'height', 'title', 'style'},
    'th': {'colspan', 'rowspan', 'align', 'valign', 'style'},
    'td': {'colspan', 'rowspan', 'align', 'valign', 'style'},
    'table': {'border', 'cellpadding', 'cellspacing', 'width', 'align', 'style'},
}
GLOBAL_EMAIL_ATTRS = {'style'}
SAFE_EMAIL_URI_RE = re.compile(r'^(https?://|mailto:|tel:|cid:|/|#)', re.IGNORECASE)
SAFE_DATA_IMAGE_RE = re.compile(r'^data:image/(png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=\s]+$', re.IGNORECASE)
DANGEROUS_STYLE_RE = re.compile(r'(expression\s*\(|javascript:|vbscript:|url\s*\()', re.IGNORECASE)


def _is_safe_email_uri(value: str) -> bool:
    if not value:
        return True
    cleaned = re.sub(r'[\x00-\x20]+', '', value)
    lower = cleaned.lower()
    if lower.startswith(('javascript:', 'vbscript:', 'data:text/html', 'data:image/svg+xml')):
        return False
    if lower.startswith('data:'):
        return bool(SAFE_DATA_IMAGE_RE.match(cleaned))
    return bool(SAFE_EMAIL_URI_RE.match(cleaned))


class _EmailHTMLSanitizer(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.chunks: list[str] = []
        self.skip_depth = 0

    def handle_starttag(self, tag, attrs):
        tag_l = tag.lower()
        if tag_l in SKIP_EMAIL_TAGS:
            if tag_l not in VOID_EMAIL_TAGS and tag_l not in ('meta', 'link', 'base'):
                self.skip_depth += 1
            return
        if self.skip_depth > 0 or tag_l not in SAFE_EMAIL_TAGS:
            return

        allowed = ALLOWED_EMAIL_ATTRS.get(tag_l, set()) | GLOBAL_EMAIL_ATTRS
        clean_attrs = []
        has_blank_target = False
        for attr_name, attr_val in attrs:
            name_l = attr_name.lower()
            if name_l.startswith('on') or name_l not in allowed:
                continue
            val = (attr_val or '').strip()
            if name_l in ('href', 'src') and not _is_safe_email_uri(val):
                continue
            if name_l == 'style' and DANGEROUS_STYLE_RE.search(val):
                continue
            if name_l == 'target' and val == '_blank':
                has_blank_target = True
            clean_attrs.append(f'{name_l}="{escape(val, quote=True)}"')

        if tag_l == 'a' and has_blank_target:
            clean_attrs = [a for a in clean_attrs if not a.startswith('rel=')]
            clean_attrs.append('rel="noopener noreferrer"')

        attr_str = (' ' + ' '.join(clean_attrs)) if clean_attrs else ''
        self.chunks.append(f'<{tag_l}{attr_str}>')

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)

    def handle_endtag(self, tag):
        tag_l = tag.lower()
        if tag_l in SKIP_EMAIL_TAGS:
            if self.skip_depth > 0:
                self.skip_depth -= 1
            return
        if self.skip_depth > 0 or tag_l not in SAFE_EMAIL_TAGS or tag_l in VOID_EMAIL_TAGS:
            return
        self.chunks.append(f'</{tag_l}>')

    def handle_data(self, data):
        if self.skip_depth == 0:
            self.chunks.append(escape(data, quote=False))

    def handle_entityref(self, name):
        if self.skip_depth == 0:
            self.chunks.append(f'&{name};')

    def handle_charref(self, name):
        if self.skip_depth == 0:
            self.chunks.append(f'&#{name};')


def sanitize_email_html(raw_html: str) -> str:
    """Allowlist HTML sanitizer stripping scripts, SVG/embeds, event handlers, and unsafe URIs."""
    if not raw_html:
        return ''
    parser = _EmailHTMLSanitizer()
    parser.feed(raw_html)
    parser.close()
    return ''.join(parser.chunks).strip()


def html_to_plain_text(html_content: str) -> str:
    if not html_content:
        return ''
    text = re.sub(r'<\s*br\s*/?>', '\n', html_content, flags=re.IGNORECASE)
    text = re.sub(r'</\s*(p|div|li|tr|h[1-6])\s*>', '\n', text, flags=re.IGNORECASE)
    text = re.sub(r'<[^>]+>', '', text)
    text = re.sub(r'\n{3,}', '\n\n', text)
    return text.strip()


def build_snippet(body_text: str, body_html: str = '') -> str:
    source = (body_text or '').strip() or html_to_plain_text(body_html)
    compact = re.sub(r'\s+', ' ', source).strip()
    return compact[:260]


def validate_attachment_file(filename: str, size_bytes: int, max_mb: int = 15):
    _, ext = os.path.splitext((filename or '').lower())
    if ext in BLOCKED_ATTACHMENT_EXTENSIONS:
        raise ValueError(f'Attachment extension "{ext}" is blocked by security policy.')
    max_bytes = max_mb * 1024 * 1024
    if size_bytes > max_bytes:
        raise ValueError(f'Attachment "{filename}" exceeds the {max_mb} MB size limit.')


def get_or_create_domain_config() -> MailDomainConfig:
    config = MailDomainConfig.objects.first()
    if not config:
        config = MailDomainConfig.objects.create(
            domain='kdrsoftwares.in',
            mail_host='mail.kdrsoftwares.in',
            vps_ip='144.79.166.17',
        )
    return config


def normalize_recipients(raw_list) -> list[dict]:
    """Converts mixed strings or {name, email} dicts into clean normalized recipient dicts."""
    if not raw_list:
        return []
    if isinstance(raw_list, str):
        raw_items = [r.strip() for r in raw_list.split(',') if r.strip()]
    elif isinstance(raw_list, (list, tuple)):
        raw_items = list(raw_list)
    else:
        return []

    normalized = []
    for item in raw_items:
        if isinstance(item, dict):
            addr = (item.get('email') or '').strip().lower()
            name = (item.get('name') or '').strip()
            if addr and '@' in addr:
                normalized.append({'name': name, 'email': addr})
        elif isinstance(item, str):
            parsed = getaddresses([item])
            for name, addr in parsed:
                addr = (addr or '').strip().lower()
                if addr and '@' in addr:
                    normalized.append({'name': (name or '').strip(), 'email': addr})
    return normalized


def render_email_template(template_key: str, context: dict) -> dict | None:
    """Loads an active EmailTemplate by key and interpolates {{variable}} placeholders."""
    tpl = EmailTemplate.objects.filter(template_key=template_key, is_active=True).first()
    if not tpl:
        return None

    def _sub(raw: str, html_escape: bool = False) -> str:
        out = raw or ''
        for key, value in context.items():
            val_str = '' if value is None else str(value)
            if html_escape:
                val_str = escape(val_str)
            out = out.replace(f'{{{{{key}}}}}', val_str)
        return out

    return {
        'template': tpl,
        'subject': _sub(tpl.subject, html_escape=False),
        'body_text': _sub(tpl.body_text, html_escape=False),
        'body_html': sanitize_email_html(_sub(tpl.body_html, html_escape=True)) if tpl.body_html else '',
    }


def append_signature(body_text: str, body_html: str, mailbox: MailboxAccount | None) -> tuple[str, str]:
    if not mailbox:
        return body_text, body_html
    sig_txt = (mailbox.signature_text or '').strip()
    sig_html = (mailbox.signature_html or '').strip()
    out_text = body_text or ''
    out_html = body_html or ''
    if sig_txt and sig_txt not in out_text:
        out_text = f'{out_text.rstrip()}\n\n--\n{sig_txt}'.strip()
    if sig_html and sig_html not in out_html:
        if not out_html and out_text:
            out_html = '<p>' + escape(body_text or '').replace('\n', '<br>') + '</p>'
        out_html = f'{out_html}<br><div class="kdr-signature">{sanitize_email_html(sig_html)}</div>'
    return out_text, out_html


def _resolve_smtp_transport(mailbox: MailboxAccount | None, domain_config: MailDomainConfig) -> dict:
    """Resolves SMTP transport parameters in priority order: Django console/testing, domain config, mailbox secret."""
    backend_path = getattr(settings, 'EMAIL_BACKEND', 'django.core.mail.backends.smtp.EmailBackend')
    mailbox_secret = mailbox.get_mailbox_secret() if mailbox else ''
    domain_secret = domain_config.get_smtp_password()

    if 'locmem' in backend_path or 'console' in backend_path or 'filebased' in backend_path:
        # When running Django automated tests or explicit dev console backend without overriding SMTP config
        if domain_config.smtp_mode != 'external_relay' and not (domain_secret or mailbox_secret):
            return {
                'mode': 'django_backend',
                'backend': backend_path,
                'host': backend_path,
                'port': 0,
            }

    host = (domain_config.smtp_host or getattr(settings, 'EMAIL_HOST', '') or '').strip()
    port = int(domain_config.smtp_port or getattr(settings, 'EMAIL_PORT', 587) or 587)
    use_tls = domain_config.smtp_use_tls
    use_ssl = domain_config.smtp_use_ssl

    if domain_config.smtp_mode == 'local_postfix':
        host = '127.0.0.1'
        port = 25 if not use_tls else 587
        use_tls = False if port == 25 else use_tls

    username = domain_config.smtp_username or (mailbox.email if mailbox_secret else getattr(settings, 'EMAIL_HOST_USER', ''))
    password = domain_secret or mailbox_secret or getattr(settings, 'EMAIL_HOST_PASSWORD', '')

    return {
        'mode': 'smtp',
        'host': host,
        'port': port,
        'use_tls': use_tls,
        'use_ssl': use_ssl,
        'username': username,
        'password': password,
    }


def dispatch_mail_message(message: MailMessage, include_signature: bool = True) -> dict:
    """
    Executes real SMTP delivery for a MailMessage across To/Cc/Bcc recipients.
    Checks MailSuppression list first, logs exact SMTP handoff results per recipient,
    and updates message delivery_status & sent_at accurately.
    """
    domain_config = get_or_create_domain_config()
    mailbox = message.mailbox

    all_recipients = (
        normalize_recipients(message.to_recipients)
        + normalize_recipients(message.cc_recipients)
        + normalize_recipients(message.bcc_recipients)
    )
    if not all_recipients:
        raise ValueError('At least one valid recipient email is required.')

    body_text = message.body_text or html_to_plain_text(message.body_html)
    body_html = sanitize_email_html(message.body_html)
    if include_signature:
        body_text, body_html = append_signature(body_text, body_html, mailbox)

    if not message.message_id:
        domain = mailbox.domain if mailbox else domain_config.domain
        message.message_id = make_msgid(domain=domain)

    if not message.thread_id:
        message.thread_id = message.in_reply_to or message.message_id

    message.body_text = body_text
    message.body_html = body_html
    message.snippet = build_snippet(body_text, body_html)
    message.delivery_status = 'sending'
    message.save(update_fields=['message_id', 'thread_id', 'body_text', 'body_html', 'snippet', 'delivery_status', 'updated_at'])

    suppressed_emails = set(
        MailSuppression.objects.filter(
            email__in=[r['email'] for r in all_recipients],
            is_active=True,
        ).values_list('email', flat=True)
    )

    deliverable_to = [r for r in normalize_recipients(message.to_recipients) if r['email'] not in suppressed_emails]
    deliverable_cc = [r for r in normalize_recipients(message.cc_recipients) if r['email'] not in suppressed_emails]
    deliverable_bcc = [r for r in normalize_recipients(message.bcc_recipients) if r['email'] not in suppressed_emails]

    for sup_email in suppressed_emails:
        MailDeliveryLog.objects.create(
            message=message,
            mailbox=mailbox,
            direction='outbound' if message.direction != 'system' else 'automation',
            sender_email=message.from_email,
            recipient_email=sup_email,
            subject=message.subject,
            status='suppressed',
            error_message='Recipient is on active MailSuppression list (bounce/complaint/unsubscribe).',
        )

    deliverable_all = deliverable_to + deliverable_cc + deliverable_bcc
    if not deliverable_all:
        message.delivery_status = 'failed'
        message.save(update_fields=['delivery_status', 'updated_at'])
        return {'sent': False, 'reason': 'All recipients are suppressed.', 'logs_created': len(suppressed_emails)}

    transport = _resolve_smtp_transport(mailbox, domain_config)
    from_header = formataddr((message.from_name or mailbox.display_name, message.from_email))

    headers = {'Message-ID': message.message_id}
    if message.in_reply_to:
        headers['In-Reply-To'] = message.in_reply_to
    if message.references_header:
        headers['References'] = message.references_header
    if message.reply_to_email:
        headers['Reply-To'] = message.reply_to_email

    email_obj = EmailMultiAlternatives(
        subject=message.subject,
        body=body_text or ' ',
        from_email=from_header,
        to=[formataddr((r['name'], r['email'])) if r['name'] else r['email'] for r in deliverable_to],
        cc=[formataddr((r['name'], r['email'])) if r['name'] else r['email'] for r in deliverable_cc],
        bcc=[formataddr((r['name'], r['email'])) if r['name'] else r['email'] for r in deliverable_bcc],
        headers=headers,
    )
    if body_html:
        email_obj.attach_alternative(body_html, 'text/html')

    for att in message.attachments.all():
        try:
            with att.file.open('rb') as f:
                email_obj.attach(att.filename, f.read(), att.content_type or 'application/octet-stream')
        except Exception as exc:
            logger.warning('Could not attach %s during dispatch: %s', att.filename, exc)

    now = timezone.now()
    direction_log = 'automation' if message.direction == 'system' else 'outbound'

    try:
        if transport['mode'] == 'django_backend':
            conn = get_connection(backend=transport['backend'], fail_silently=False)
            email_obj.connection = conn
            sent_count = email_obj.send(fail_silently=False)
            smtp_note = f'Dispatched via {transport["backend"]} (count={sent_count})'
            status_val = 'accepted_by_smtp'
            code_val = '250'
        else:
            host = transport['host']
            port = transport['port']
            conn = get_connection(
                backend='django.core.mail.backends.smtp.EmailBackend',
                host=host,
                port=port,
                username=transport['username'] or None,
                password=transport['password'] or None,
                use_tls=transport['use_tls'],
                use_ssl=transport['use_ssl'],
                timeout=12,
                fail_silently=False,
            )
            email_obj.connection = conn
            sent_count = email_obj.send(fail_silently=False)
            smtp_note = f'Accepted by SMTP {host}:{port} (count={sent_count})'
            status_val = 'accepted_by_smtp'
            code_val = '250'

        message.delivery_status = 'sent'
        message.folder = MailMessage.FOLDER_SENT
        message.sent_at = now
        message.save(update_fields=['delivery_status', 'folder', 'sent_at', 'updated_at'])

        for rec in deliverable_all:
            MailDeliveryLog.objects.create(
                message=message,
                mailbox=mailbox,
                direction=direction_log,
                sender_email=message.from_email,
                recipient_email=rec['email'],
                subject=message.subject,
                status=status_val,
                smtp_host=transport.get('host', ''),
                smtp_code=code_val,
                smtp_response=smtp_note,
            )
            MailContact.objects.filter(email=rec['email']).update(last_contacted_at=now)

        return {'sent': True, 'status': status_val, 'smtp_response': smtp_note}

    except (smtplib.SMTPException, OSError, TimeoutError) as exc:
        err_str = str(exc)
        is_transient = isinstance(exc, (smtplib.SMTPConnectError, smtplib.SMTPServerDisconnected, TimeoutError, OSError))
        log_status = 'deferred' if is_transient else 'failed'
        next_retry = (now + timedelta(minutes=10)) if is_transient else None

        message.delivery_status = log_status
        message.save(update_fields=['delivery_status', 'updated_at'])

        for rec in deliverable_all:
            MailDeliveryLog.objects.create(
                message=message,
                mailbox=mailbox,
                direction=direction_log,
                sender_email=message.from_email,
                recipient_email=rec['email'],
                subject=message.subject,
                status=log_status,
                smtp_host=transport.get('host', ''),
                smtp_code=str(getattr(exc, 'smtp_code', '') or ''),
                error_message=err_str[:1000],
                next_retry_at=next_retry,
            )
        return {'sent': False, 'status': log_status, 'error': err_str}


def _decode_mime_header(value: str | None) -> str:
    if not value:
        return ''
    parts = decode_header(value)
    decoded = []
    for chunk, charset in parts:
        if isinstance(chunk, bytes):
            decoded.append(chunk.decode(charset or 'utf-8', errors='replace'))
        else:
            decoded.append(str(chunk))
    return ''.join(decoded).strip()


def resolve_target_mailbox(recipient_addresses: Iterable[str]) -> MailboxAccount | None:
    """Matches an inbound recipient address to an active MailboxAccount (direct or alias)."""
    addrs = [a.strip().lower() for a in recipient_addresses if a]
    if not addrs:
        return None
    direct = MailboxAccount.objects.filter(email__in=addrs, is_active=True).first()
    if direct:
        return direct
    for mb in MailboxAccount.objects.filter(is_active=True):
        aliases = {a.strip().lower() for a in (mb.aliases or []) if isinstance(a, str)}
        if aliases.intersection(addrs):
            return mb
    return None


def _parse_auth_headers(raw_headers: dict) -> dict:
    auth_raw = str(raw_headers.get('Authentication-Results') or raw_headers.get('authentication-results') or '')
    lower = auth_raw.lower()
    return {
        'spf': 'pass' if 'spf=pass' in lower else ('fail' if 'spf=fail' in lower else 'unknown'),
        'dkim': 'pass' if 'dkim=pass' in lower else ('fail' if 'dkim=fail' in lower else 'unknown'),
        'dmarc': 'pass' if 'dmarc=pass' in lower else ('fail' if 'dmarc=fail' in lower else 'unknown'),
        'raw': auth_raw[:500],
    }


def _handle_bounce_dsn_if_applicable(from_email: str, subject: str, body_text: str, mailbox: MailboxAccount | None):
    """Detects RFC 3464 Delivery Status Notifications and updates logs + suppression list."""
    lower_from = (from_email or '').lower()
    lower_subj = (subject or '').lower()
    is_dsn = (
        'mailer-daemon' in lower_from
        or 'postmaster@' in lower_from
        or 'undelivered mail' in lower_subj
        or 'delivery status notification' in lower_subj
        or 'mail delivery failed' in lower_subj
    )
    if not is_dsn:
        return False

    domain = mailbox.domain if mailbox else 'kdrsoftwares.in'
    dsn_header_emails = set(
        re.findall(
            r'(?:Final-Recipient|Original-Recipient|X-Failed-Recipients)\s*:\s*(?:rfc822;\s*)?([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})',
            body_text or '',
            re.IGNORECASE,
        )
    )
    emails_in_body = set(re.findall(r'[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', body_text or ''))
    # Prefer structured DSN recipient headers; otherwise only match emails we actually logged outbound delivery for.
    header_targets = {e.lower() for e in dsn_header_emails if not e.lower().endswith(f'@{domain}')}
    body_candidates = {e.lower() for e in emails_in_body if not e.lower().endswith(f'@{domain}')}
    logged_targets = set(
        MailDeliveryLog.objects.filter(recipient_email__in=body_candidates).values_list('recipient_email', flat=True)
    ) if body_candidates else set()
    bounced_targets = sorted(header_targets | logged_targets)

    is_hard_bounce = bool(re.search(r'\b5\.[0-7]\.[0-9]|\b55[0-4]\b|user unknown|does not exist|no such user', body_text or '', re.IGNORECASE))

    for target in bounced_targets:
        recent_log = MailDeliveryLog.objects.filter(recipient_email=target).order_by('-created_at').first()
        if recent_log:
            recent_log.status = 'bounced'
            recent_log.error_message = (body_text or '')[:800]
            recent_log.save(update_fields=['status', 'error_message', 'updated_at'])
            if recent_log.message:
                recent_log.message.delivery_status = 'bounced'
                recent_log.message.save(update_fields=['delivery_status', 'updated_at'])

        if is_hard_bounce:
            sup, created = MailSuppression.objects.get_or_create(
                email=target,
                defaults={
                    'reason': 'hard_bounce',
                    'diagnostic_code': (body_text or '')[:500],
                    'bounce_count': 1,
                    'is_active': True,
                },
            )
            if not created:
                sup.bounce_count += 1
                sup.reason = 'hard_bounce'
                sup.diagnostic_code = (body_text or '')[:500]
                sup.is_active = True
                sup.save(update_fields=['bounce_count', 'reason', 'diagnostic_code', 'is_active', 'updated_at'])
    return True


def _trigger_auto_reply_and_forwarding(inbound_msg: MailMessage, mailbox: MailboxAccount):
    """Safely triggers forwarding and Out-Of-Office auto-reply with strict loop prevention."""
    raw_headers = inbound_msg.raw_headers or {}
    auto_submitted = str(raw_headers.get('Auto-Submitted') or '').lower()
    lower_from = (inbound_msg.from_email or '').lower()

    is_automated_sender = (
        auto_submitted in ('auto-replied', 'auto-generated')
        or 'mailer-daemon' in lower_from
        or 'postmaster@' in lower_from
        or 'noreply' in lower_from
        or 'no-reply' in lower_from
        or lower_from == mailbox.email.lower()
    )

    if not is_automated_sender and inbound_msg.folder == MailMessage.FOLDER_INBOX and mailbox.is_auto_reply_active_now():
        reply_subject = mailbox.auto_reply_subject.strip() or f'Re: {inbound_msg.subject}'
        reply_msg = MailMessage.objects.create(
            mailbox=mailbox,
            folder=MailMessage.FOLDER_SENT,
            direction='system',
            in_reply_to=inbound_msg.message_id,
            thread_id=inbound_msg.thread_id or inbound_msg.message_id,
            from_name=mailbox.display_name,
            from_email=mailbox.email,
            to_recipients=[{'name': inbound_msg.from_name, 'email': inbound_msg.from_email}],
            subject=reply_subject,
            body_text=mailbox.auto_reply_body,
            body_html='<p>' + escape(mailbox.auto_reply_body).replace('\n', '<br>') + '</p>',
            is_read=True,
            delivery_status='queued',
        )
        dispatch_mail_message(reply_msg, include_signature=True)

    # Forwarding rules
    for fwd_email in (mailbox.forward_to or []):
        if isinstance(fwd_email, str) and '@' in fwd_email and fwd_email.lower() != mailbox.email.lower():
            fwd_msg = MailMessage.objects.create(
                mailbox=mailbox,
                folder=MailMessage.FOLDER_SENT,
                direction='system',
                from_name=f'{inbound_msg.from_name or inbound_msg.from_email} (via {mailbox.email})',
                from_email=mailbox.email,
                reply_to_email=inbound_msg.from_email,
                to_recipients=[{'name': '', 'email': fwd_email.strip().lower()}],
                subject=f'Fwd: {inbound_msg.subject}',
                body_text=inbound_msg.body_text,
                body_html=inbound_msg.body_html,
                is_read=True,
                delivery_status='queued',
            )
            dispatch_mail_message(fwd_msg, include_signature=False)


@transaction.atomic
def ingest_raw_rfc822(
    raw_bytes: bytes,
    target_mailbox: MailboxAccount | None = None,
    imap_uid: int | None = None,
    uid_validity: int = 0,
    imap_folder: str = 'INBOX',
    folder_override: str | None = None,
    is_read_override: bool | None = None,
    is_starred_override: bool | None = None,
) -> MailMessage:
    """Parses raw RFC 5322 MIME email bytes (from IMAP or Postfix pipe) into MailMessage + MailAttachments."""
    msg = email.message_from_bytes(raw_bytes, policy=policy.default)

    from_list = getaddresses([msg.get('From', '')])
    from_name = _decode_mime_header(from_list[0][0]) if from_list else ''
    from_email = (from_list[0][1] if from_list and from_list[0][1] else 'unknown@unknown.invalid').strip().lower()

    to_parsed = [{'name': _decode_mime_header(n), 'email': a.strip().lower()} for n, a in getaddresses(msg.get_all('To', [])) if a]
    cc_parsed = [{'name': _decode_mime_header(n), 'email': a.strip().lower()} for n, a in getaddresses(msg.get_all('Cc', [])) if a]

    delivered_to = [a.strip().lower() for _, a in getaddresses(msg.get_all('Delivered-To', []) + msg.get_all('X-Original-To', [])) if a]
    candidate_addrs = [r['email'] for r in to_parsed + cc_parsed] + delivered_to

    mailbox = target_mailbox or resolve_target_mailbox(candidate_addrs)
    if not mailbox:
        mailbox = MailboxAccount.objects.filter(is_active=True).first()
    if not mailbox:
        raise ValueError('No active MailboxAccount exists to receive inbound message.')

    message_id = (msg.get('Message-ID') or '').strip() or make_msgid(domain=mailbox.domain)
    existing = MailMessage.objects.filter(mailbox=mailbox, message_id=message_id).first()
    if existing:
        update_fields = []
        if imap_uid and existing.imap_uid != imap_uid:
            existing.imap_uid = imap_uid
            update_fields.append('imap_uid')
        if uid_validity and existing.uid_validity != uid_validity:
            existing.uid_validity = uid_validity
            update_fields.append('uid_validity')
        if imap_folder and existing.imap_folder != imap_folder:
            existing.imap_folder = imap_folder
            update_fields.append('imap_folder')
        if is_read_override is not None and existing.is_read != is_read_override:
            existing.is_read = is_read_override
            update_fields.append('is_read')
        if is_starred_override is not None and existing.is_starred != is_starred_override:
            existing.is_starred = is_starred_override
            update_fields.append('is_starred')
        if update_fields:
            update_fields.append('updated_at')
            existing.save(update_fields=update_fields)
        return existing

    in_reply_to = (msg.get('In-Reply-To') or '').strip()
    references = (msg.get('References') or '').strip()

    parent = MailMessage.objects.filter(message_id=in_reply_to).first() if in_reply_to else None
    thread_id = parent.thread_id if parent and parent.thread_id else (in_reply_to or message_id)

    subject = _decode_mime_header(msg.get('Subject')) or '(No Subject)'
    date_hdr = msg.get('Date')
    try:
        received_at = parsedate_to_datetime(date_hdr) if date_hdr else timezone.now()
        if timezone.is_naive(received_at):
            received_at = timezone.make_aware(received_at)
    except Exception:
        received_at = timezone.now()

    body_text_parts = []
    body_html_parts = []
    attachment_payloads = []

    if msg.is_multipart():
        for part in msg.walk():
            cdisp = str(part.get_content_disposition() or '').lower()
            ctype = part.get_content_type()
            filename = _decode_mime_header(part.get_filename())
            if filename or cdisp == 'attachment':
                payload = part.get_payload(decode=True) or b''
                attachment_payloads.append({
                    'filename': filename or 'attachment.bin',
                    'content_type': ctype,
                    'payload': payload,
                    'is_inline': cdisp == 'inline',
                    'content_id': (part.get('Content-ID') or '').strip('<>'),
                })
            elif ctype == 'text/plain':
                body_text_parts.append(part.get_content())
            elif ctype == 'text/html':
                body_html_parts.append(part.get_content())
    else:
        ctype = msg.get_content_type()
        content = msg.get_content()
        if ctype == 'text/html':
            body_html_parts.append(str(content))
        else:
            body_text_parts.append(str(content))

    body_text = '\n'.join(str(p) for p in body_text_parts).strip()
    body_html = sanitize_email_html('\n'.join(str(p) for p in body_html_parts))
    if not body_text and body_html:
        body_text = html_to_plain_text(body_html)

    raw_headers = {k: str(v) for k, v in msg.items()}
    spam_flag = str(raw_headers.get('X-Spam-Flag') or raw_headers.get('X-Spam-Status') or '').lower()
    default_folder = (
        MailMessage.FOLDER_SPAM
        if ('yes' in spam_flag and 'x-spam-flag' in {k.lower() for k in raw_headers})
        else MailMessage.FOLDER_INBOX
    )
    folder = folder_override or default_folder
    direction = 'outbound' if (folder == MailMessage.FOLDER_SENT or from_email == mailbox.email.lower()) else 'inbound'

    mail_obj = MailMessage.objects.create(
        mailbox=mailbox,
        folder=folder,
        direction=direction,
        message_id=message_id,
        thread_id=thread_id,
        in_reply_to=in_reply_to,
        references_header=references,
        from_name=from_name,
        from_email=from_email,
        to_recipients=to_parsed,
        cc_recipients=cc_parsed,
        subject=subject[:500],
        snippet=build_snippet(body_text, body_html),
        body_text=body_text,
        body_html=body_html,
        raw_headers=raw_headers,
        auth_results=_parse_auth_headers(raw_headers),
        is_read=bool(is_read_override) if is_read_override is not None else (direction == 'outbound'),
        is_starred=bool(is_starred_override) if is_starred_override is not None else False,
        has_attachments=False,
        delivery_status='sent' if direction == 'outbound' else 'received',
        received_at=received_at,
        sent_at=received_at if direction == 'outbound' else None,
        imap_uid=imap_uid,
        uid_validity=uid_validity,
        imap_folder=imap_folder or 'INBOX',
    )

    total_new_bytes = len(raw_bytes)
    domain_cfg = get_or_create_domain_config()
    saved_attachments = 0
    for att in attachment_payloads:
        try:
            validate_attachment_file(att['filename'], len(att['payload']), max_mb=domain_cfg.max_attachment_mb)
            digest = hashlib.sha256(att['payload']).hexdigest()
            att_model = MailAttachment(
                message=mail_obj,
                filename=att['filename'][:255],
                content_type=att['content_type'][:120],
                file_size=len(att['payload']),
                sha256=digest,
                is_inline=att['is_inline'],
                content_id=att['content_id'][:160],
            )
            att_model.file.save(att['filename'][:200], ContentFile(att['payload']), save=True)
            saved_attachments += 1
            total_new_bytes += len(att['payload'])
        except ValueError as exc:
            logger.warning('Blocked inbound attachment %s: %s', att['filename'], exc)

    if saved_attachments:
        mail_obj.has_attachments = True
        mail_obj.save(update_fields=['has_attachments'])

    mailbox.used_bytes += total_new_bytes
    mailbox.save(update_fields=['used_bytes', 'updated_at'])

    MailDeliveryLog.objects.create(
        message=mail_obj,
        mailbox=mailbox,
        direction='bounce' if _handle_bounce_dsn_if_applicable(from_email, subject, body_text, mailbox) else 'inbound',
        sender_email=from_email,
        recipient_email=mailbox.email,
        subject=subject[:500],
        status='received',
        smtp_response='Inbound message stored',
    )

    _trigger_auto_reply_and_forwarding(mail_obj, mailbox)
    return mail_obj


IMAP_FOLDER_TO_APP_FOLDER = {
    'INBOX': MailMessage.FOLDER_INBOX,
    'Sent': MailMessage.FOLDER_SENT,
    'Drafts': MailMessage.FOLDER_DRAFTS,
    'Archive': MailMessage.FOLDER_ARCHIVE,
    'Junk': MailMessage.FOLDER_SPAM,
    'Spam': MailMessage.FOLDER_SPAM,
    'Trash': MailMessage.FOLDER_TRASH,
}

APP_FOLDER_TO_IMAP_FOLDER = {
    MailMessage.FOLDER_INBOX: 'INBOX',
    MailMessage.FOLDER_SENT: 'Sent',
    MailMessage.FOLDER_DRAFTS: 'Drafts',
    MailMessage.FOLDER_ARCHIVE: 'Archive',
    MailMessage.FOLDER_SPAM: 'Junk',
    MailMessage.FOLDER_TRASH: 'Trash',
}


def _extract_uidvalidity(conn: imaplib.IMAP4) -> int:
    try:
        uv_list = conn.response('UIDVALIDITY')[1]
        if uv_list and uv_list[0]:
            return int(uv_list[0])
    except Exception:
        pass
    return 0


def sync_mailbox_via_imap(mailbox: MailboxAccount, limit: int = 50, folders: list[str] | None = None) -> dict:
    r"""
    Connects to real Dovecot/IMAP server over SSL/TLS (port 993), tracks per-folder
    UID and UIDVALIDITY cursors, pulls new messages without duplicates, and updates
    flag states (\Seen, \Flagged).
    """
    domain_cfg = get_or_create_domain_config()
    host = (domain_cfg.imap_host or '').strip()
    port = int(domain_cfg.imap_port or 993)
    secret = mailbox.get_mailbox_secret()

    if not host or not secret:
        return {'ok': False, 'synced': 0, 'error': 'IMAP host or mailbox secret not configured.'}

    target_folders = folders or ['INBOX', 'Sent', 'Drafts', 'Archive', 'Junk', 'Trash']
    folder_state = dict(mailbox.folder_uid_state or {})
    synced = 0
    total_server_messages = 0

    try:
        ctx = ssl.create_default_context()
        if domain_cfg.imap_use_ssl:
            conn = imaplib.IMAP4_SSL(host, port, ssl_context=ctx, timeout=15)
        else:
            conn = imaplib.IMAP4(host, port, timeout=15)
        conn.login(mailbox.email, secret)

        for imap_folder in target_folders:
            try:
                sel_typ, sel_data = conn.select(imap_folder)
                if sel_typ != 'OK':
                    continue
            except Exception:
                continue

            if sel_data and sel_data[0]:
                try:
                    total_server_messages += int(sel_data[0])
                except Exception:
                    pass

            current_uv = _extract_uidvalidity(conn)
            f_cursor = dict(folder_state.get(imap_folder) or {})
            stored_uv = int(f_cursor.get('uidvalidity') or (mailbox.uid_validity if imap_folder == 'INBOX' else 0))
            last_uid = int(f_cursor.get('last_uid') or (mailbox.last_imap_uid if imap_folder == 'INBOX' else 0))

            if current_uv and stored_uv and current_uv != stored_uv:
                # UIDVALIDITY reset detected on server: reset folder cursor
                last_uid = 0

            criteria = f'UID {last_uid + 1}:*' if last_uid else 'ALL'
            typ, data = conn.uid('search', None, criteria)
            if typ == 'OK' and data and data[0]:
                uids = [int(u) for u in data[0].split() if int(u) > last_uid]
                for uid in uids[-limit:]:
                    res_typ, msg_data = conn.uid('fetch', str(uid), '(FLAGS RFC822)')
                    if res_typ == 'OK' and msg_data:
                        raw_bytes = None
                        flags_str = ''
                        for item in msg_data:
                            if isinstance(item, tuple) and len(item) >= 2:
                                meta_bytes = item[0] if isinstance(item[0], bytes) else b''
                                flags_str = meta_bytes.decode('utf-8', errors='replace')
                                raw_bytes = item[1]
                                break
                        if raw_bytes:
                            is_seen = '\\Seen' in flags_str
                            is_flagged = '\\Flagged' in flags_str
                            app_folder = IMAP_FOLDER_TO_APP_FOLDER.get(imap_folder, MailMessage.FOLDER_INBOX)
                            ingest_raw_rfc822(
                                raw_bytes,
                                target_mailbox=mailbox,
                                imap_uid=uid,
                                uid_validity=current_uv,
                                imap_folder=imap_folder,
                                folder_override=app_folder,
                                is_read_override=is_seen,
                                is_starred_override=is_flagged,
                            )
                            synced += 1
                            last_uid = max(last_uid, uid)

            folder_state[imap_folder] = {
                'uidvalidity': current_uv or stored_uv,
                'last_uid': last_uid,
            }
            if imap_folder == 'INBOX':
                mailbox.last_imap_uid = last_uid
                if current_uv:
                    mailbox.uid_validity = current_uv

        conn.logout()
        mailbox.folder_uid_state = folder_state
        mailbox.total_messages_server = total_server_messages
        mailbox.server_provisioned = True
        mailbox.last_imap_sync_at = timezone.now()
        mailbox.last_imap_error = ''
        mailbox.save(
            update_fields=[
                'last_imap_sync_at',
                'last_imap_uid',
                'uid_validity',
                'folder_uid_state',
                'total_messages_server',
                'server_provisioned',
                'last_imap_error',
                'updated_at',
            ]
        )
        return {
            'ok': True,
            'synced': synced,
            'last_imap_uid': mailbox.last_imap_uid,
            'uid_validity': mailbox.uid_validity,
            'total_messages_server': total_server_messages,
        }
    except Exception as exc:
        mailbox.last_imap_error = str(exc)[:250]
        mailbox.save(update_fields=['last_imap_error', 'updated_at'])
        return {'ok': False, 'synced': synced, 'error': str(exc)}


def sync_imap_flags_and_folder(messages: Iterable[MailMessage], action: str) -> int:
    r"""
    Pushes flag updates (\Seen, \Flagged), folder moves, or permanent deletes back to
    Dovecot IMAP when messages have an `imap_uid` and the mailbox has IMAP sync credentials.
    Safely no-ops when running in local/offline test mode.
    """
    msg_list = [m for m in messages if m.imap_uid and m.mailbox and m.mailbox.imap_sync_enabled]
    if not msg_list:
        return 0

    domain_cfg = get_or_create_domain_config()
    host = (domain_cfg.imap_host or '').strip()
    port = int(domain_cfg.imap_port or 993)
    if not host:
        return 0

    by_mailbox: dict[int, list[MailMessage]] = {}
    for m in msg_list:
        by_mailbox.setdefault(m.mailbox_id, []).append(m)

    synced_ops = 0
    for _, mb_msgs in by_mailbox.items():
        mb = mb_msgs[0].mailbox
        secret = mb.get_mailbox_secret()
        if not secret:
            continue
        try:
            ctx = ssl.create_default_context()
            conn = (
                imaplib.IMAP4_SSL(host, port, ssl_context=ctx, timeout=8)
                if domain_cfg.imap_use_ssl
                else imaplib.IMAP4(host, port, timeout=8)
            )
            conn.login(mb.email, secret)
            for m in mb_msgs:
                src_folder = m.imap_folder or 'INBOX'
                sel_typ, _ = conn.select(src_folder)
                if sel_typ != 'OK':
                    continue
                uid_str = str(m.imap_uid)
                if action == 'mark_read':
                    conn.uid('store', uid_str, '+FLAGS', '(\\Seen)')
                elif action == 'mark_unread':
                    conn.uid('store', uid_str, '-FLAGS', '(\\Seen)')
                elif action == 'star':
                    conn.uid('store', uid_str, '+FLAGS', '(\\Flagged)')
                elif action == 'unstar':
                    conn.uid('store', uid_str, '-FLAGS', '(\\Flagged)')
                elif action in ('move_inbox', 'move_archive', 'move_spam', 'move_trash'):
                    app_dest = action.replace('move_', '')
                    imap_dest = APP_FOLDER_TO_IMAP_FOLDER.get(app_dest, 'INBOX')
                    if imap_dest != src_folder:
                        conn.create(imap_dest)
                        cp_typ, _ = conn.uid('copy', uid_str, imap_dest)
                        if cp_typ == 'OK':
                            conn.uid('store', uid_str, '+FLAGS', '(\\Deleted)')
                            conn.expunge()
                elif action == 'delete_forever':
                    conn.uid('store', uid_str, '+FLAGS', '(\\Deleted)')
                    conn.expunge()
                synced_ops += 1
            conn.logout()
        except Exception as exc:
            logger.debug('IMAP write-back skipped/failed for %s: %s', mb.email, exc)
    return synced_ops


def wake_due_snoozed_messages() -> int:
    """Wakes up snoozed messages whose snoozed_until timestamp has arrived."""
    now = timezone.now()
    woken = MailMessage.objects.filter(
        folder=MailMessage.FOLDER_SNOOZED,
        snoozed_until__isnull=False,
        snoozed_until__lte=now,
    ).update(
        folder=MailMessage.FOLDER_INBOX,
        is_read=False,
        snoozed_until=None,
    )
    return woken


def parse_gmail_search_query(raw_query: str):
    """
    Parses Gmail-style search syntax into a Django Q object:
    Supported operators:
    - from:<sender>
    - to:<recipient>
    - subject:<word or "quoted phrase">
    - has:attachment
    - is:unread / is:read / is:starred / is:important / is:snoozed
    - after:YYYY/MM/DD or after:YYYY-MM-DD
    - before:YYYY/MM/DD or before:YYYY-MM-DD
    - mailbox:<address>
    - in:<folder> or folder:<folder>
    - Free-text words and "quoted phrases"
    """
    from datetime import datetime
    from django.db.models import Q

    q_str = (raw_query or '').strip()
    if not q_str:
        return Q()

    token_re = re.compile(r'([a-zA-Z_]+):(?:"([^"]+)"|([^\s]+))|"([^"]+)"|([^\s]+)')
    combined_q = Q()

    for match in token_re.finditer(q_str):
        op_key, op_quoted, op_val, phrase, word = match.groups()
        if op_key:
            key = op_key.lower()
            val = (op_quoted if op_quoted is not None else op_val or '').strip()
            if not val:
                continue
            val_lower = val.lower()

            if key == 'from':
                combined_q &= (Q(from_email__icontains=val) | Q(from_name__icontains=val))
            elif key == 'to':
                combined_q &= (Q(to_recipients__icontains=val) | Q(cc_recipients__icontains=val))
            elif key == 'subject':
                combined_q &= Q(subject__icontains=val)
            elif key == 'mailbox':
                combined_q &= Q(mailbox__email__icontains=val)
            elif key in ('in', 'folder'):
                if val_lower == 'starred':
                    combined_q &= Q(is_starred=True)
                elif val_lower == 'important':
                    combined_q &= Q(is_important=True)
                elif val_lower not in ('all', 'all_inboxes', 'anywhere'):
                    combined_q &= Q(folder=val_lower)
            elif key == 'has':
                if val_lower in ('attachment', 'attachments', 'file', 'files'):
                    combined_q &= Q(has_attachments=True)
            elif key == 'is':
                if val_lower == 'unread':
                    combined_q &= Q(is_read=False)
                elif val_lower == 'read':
                    combined_q &= Q(is_read=True)
                elif val_lower == 'starred':
                    combined_q &= Q(is_starred=True)
                elif val_lower == 'important':
                    combined_q &= Q(is_important=True)
                elif val_lower == 'snoozed':
                    combined_q &= (Q(folder=MailMessage.FOLDER_SNOOZED) | Q(snoozed_until__isnull=False))
            elif key in ('after', 'since'):
                norm_dt = val.replace('/', '-')
                try:
                    dt = datetime.strptime(norm_dt, '%Y-%m-%d').date()
                    combined_q &= (
                        Q(received_at__date__gte=dt)
                        | Q(sent_at__date__gte=dt)
                        | Q(created_at__date__gte=dt)
                    )
                except ValueError:
                    pass
            elif key in ('before', 'until'):
                norm_dt = val.replace('/', '-')
                try:
                    dt = datetime.strptime(norm_dt, '%Y-%m-%d').date()
                    combined_q &= (
                        Q(received_at__date__lte=dt)
                        | Q(sent_at__date__lte=dt)
                        | Q(created_at__date__lte=dt)
                    )
                except ValueError:
                    pass
            else:
                # Unknown operator key: treat as free text search
                term = f'{key}:{val}'
                combined_q &= (
                    Q(subject__icontains=term)
                    | Q(body_text__icontains=term)
                    | Q(snippet__icontains=term)
                )
        else:
            term = (phrase if phrase is not None else word or '').strip()
            if term:
                combined_q &= (
                    Q(subject__icontains=term)
                    | Q(from_email__icontains=term)
                    | Q(from_name__icontains=term)
                    | Q(body_text__icontains=term)
                    | Q(snippet__icontains=term)
                    | Q(to_recipients__icontains=term)
                )

    return combined_q


def cleanup_expired_mail_retention() -> dict:
    """Purges old Trash and Spam messages past configured domain retention days."""
    cfg = get_or_create_domain_config()
    now = timezone.now()
    trash_deleted = 0
    spam_deleted = 0

    if cfg.retention_trash_days and cfg.retention_trash_days > 0:
        trash_cutoff = now - timedelta(days=int(cfg.retention_trash_days))
        trash_deleted, _ = MailMessage.objects.filter(
            folder=MailMessage.FOLDER_TRASH,
            updated_at__lt=trash_cutoff,
        ).delete()

    if cfg.retention_spam_days and cfg.retention_spam_days > 0:
        spam_cutoff = now - timedelta(days=int(cfg.retention_spam_days))
        spam_deleted, _ = MailMessage.objects.filter(
            folder=MailMessage.FOLDER_SPAM,
            updated_at__lt=spam_cutoff,
        ).delete()

    return {'trash_deleted': trash_deleted, 'spam_deleted': spam_deleted}


def process_due_mail_queue() -> dict:
    """Dispatches due scheduled MailMessages, wakes snoozed messages, and retries deferred MailDeliveryLogs."""
    now = timezone.now()
    dispatched_scheduled = 0
    retried_logs = 0
    woken_snoozed = wake_due_snoozed_messages()

    due_messages = MailMessage.objects.filter(
        folder=MailMessage.FOLDER_SCHEDULED,
        delivery_status='scheduled',
        scheduled_for__lte=now,
    )
    for msg in due_messages:
        dispatch_mail_message(msg, include_signature=True)
        dispatched_scheduled += 1

    due_retries = MailDeliveryLog.objects.filter(
        status='deferred',
        next_retry_at__lte=now,
    ).select_related('message')
    retried_message_ids: set[int] = set()
    for log in due_retries:
        if log.retry_count >= log.max_retries:
            log.status = 'failed'
            log.next_retry_at = None
            log.save(update_fields=['status', 'next_retry_at', 'updated_at'])
            continue
        if not log.message or log.message_id in retried_message_ids:
            # Supersede duplicate deferred log entries for the same message in this batch
            log.status = 'failed'
            log.next_retry_at = None
            log.save(update_fields=['status', 'next_retry_at', 'updated_at'])
            continue
        retried_message_ids.add(log.message_id)
        log.retry_count += 1
        log.status = 'failed'
        log.next_retry_at = None
        log.save(update_fields=['retry_count', 'status', 'next_retry_at', 'updated_at'])
        dispatch_mail_message(log.message, include_signature=False)
        retried_logs += 1

    due_campaigns = MailCampaign.objects.filter(
        status='scheduled',
        scheduled_for__lte=now,
    )
    campaigns_dispatched = 0
    for camp in due_campaigns:
        dispatch_campaign(camp)
        campaigns_dispatched += 1

    return {
        'scheduled_dispatched': dispatched_scheduled,
        'retries_attempted': retried_logs,
        'campaigns_dispatched': campaigns_dispatched,
        'woken_snoozed': woken_snoozed,
    }


def handle_enquiry_notifications(enquiry):
    """
    Replaces ad-hoc send_mail with full KDR Mail integration:
    1. Syncs/updates MailContact from Enquiry (keeping consent_status='not_set' — enquiry != marketing opt-in)
    2. Dispatches templated admin alert (`admin_notify`) via active mailbox
    3. Dispatches templated customer auto-acknowledgement (`enquiry_ack`) if enabled
    """
    domain_cfg = get_or_create_domain_config()
    sender_mailbox = (
        MailboxAccount.objects.filter(is_active=True, is_default_sender=True).first()
        or MailboxAccount.objects.filter(is_active=True).first()
    )
    if not sender_mailbox:
        return

    # 1. Create or update MailContact (NEVER auto-subscribe inbound enquiry into marketing consent)
    if enquiry.email:
        contact, created = MailContact.objects.get_or_create(
            email=enquiry.email.strip().lower(),
            defaults={
                'name': enquiry.full_name,
                'company': enquiry.company_name or '',
                'phone': enquiry.phone or '',
                'group': 'lead',
                'product_interest': enquiry.enquiry_type or '',
                'source': 'enquiry',
                'consent_status': 'not_set',
                'source_enquiry': enquiry,
            },
        )
        if not created and not contact.source_enquiry_id:
            contact.source_enquiry = enquiry
            if not contact.product_interest and enquiry.enquiry_type:
                contact.product_interest = enquiry.enquiry_type
            contact.save(update_fields=['source_enquiry', 'product_interest', 'updated_at'])

    ctx = {
        'lead_id': enquiry.id,
        'full_name': enquiry.full_name,
        'email': enquiry.email,
        'phone': enquiry.phone or 'Not provided',
        'company_name': enquiry.company_name or 'Not specified',
        'product_interest': enquiry.get_enquiry_type_display(),
        'preferred_contact_method': enquiry.preferred_contact_method,
        'subject': enquiry.subject,
        'message': enquiry.message,
        'source_page': enquiry.source_page,
    }

    # 2. Admin Notification
    notify_raw = (domain_cfg.enquiry_notify_recipients or '').strip()
    notify_addrs = [r.strip() for r in notify_raw.split(',') if '@' in r] or [sender_mailbox.email]
    rendered_admin = render_email_template(domain_cfg.enquiry_notify_template_key, ctx)

    admin_subj = (
        rendered_admin['subject']
        if rendered_admin
        else f"[New KDR Lead #{enquiry.id}] {enquiry.get_enquiry_type_display()} - {enquiry.company_name or enquiry.full_name}"
    )
    admin_text = (
        rendered_admin['body_text']
        if rendered_admin
        else (
            f"New enquiry received on KDR Softwares:\n\n"
            f"Lead ID: #{enquiry.id}\n"
            f"Full Name: {enquiry.full_name}\n"
            f"Organization / City: {enquiry.company_name or 'Not specified'}\n"
            f"Phone / WhatsApp: {enquiry.phone or 'Not provided'}\n"
            f"Email: {enquiry.email}\n"
            f"Interest: {enquiry.get_enquiry_type_display()}\n"
            f"Subject: {enquiry.subject}\n\n"
            f"Message:\n{enquiry.message}\n"
        )
    )
    admin_html = rendered_admin['body_html'] if rendered_admin else ''

    admin_msg = MailMessage.objects.create(
        mailbox=sender_mailbox,
        folder=MailMessage.FOLDER_SENT,
        direction='system',
        from_name=sender_mailbox.display_name,
        from_email=sender_mailbox.email,
        reply_to_email=enquiry.email or '',
        to_recipients=[{'name': 'KDR Team', 'email': addr.lower()} for addr in notify_addrs],
        subject=admin_subj[:500],
        body_text=admin_text,
        body_html=admin_html,
        is_read=True,
        related_enquiry=enquiry,
        delivery_status='queued',
    )
    dispatch_mail_message(admin_msg, include_signature=False)

    # 3. Customer Auto-Acknowledgement
    if domain_cfg.auto_ack_enquiry_enabled and enquiry.email:
        rendered_ack = render_email_template(domain_cfg.enquiry_ack_template_key, ctx)
        if rendered_ack:
            ack_msg = MailMessage.objects.create(
                mailbox=sender_mailbox,
                folder=MailMessage.FOLDER_SENT,
                direction='system',
                from_name=sender_mailbox.display_name,
                from_email=sender_mailbox.email,
                to_recipients=[{'name': enquiry.full_name, 'email': enquiry.email.strip().lower()}],
                subject=rendered_ack['subject'][:500],
                body_text=rendered_ack['body_text'],
                body_html=rendered_ack['body_html'],
                is_read=True,
                related_enquiry=enquiry,
                delivery_status='queued',
            )
            dispatch_mail_message(ack_msg, include_signature=True)


def resolve_campaign_audience(campaign: MailCampaign) -> dict:
    """
    Applies campaign segment_filters strictly requiring `consent_status='opted_in'`
    and excluding any active `MailSuppression` emails.
    """
    filters = campaign.segment_filters or {}
    qs = MailContact.objects.all()

    if filters.get('group'):
        qs = qs.filter(group=filters['group'])
    if filters.get('product_interest'):
        qs = qs.filter(product_interest=filters['product_interest'])
    if filters.get('location'):
        qs = qs.filter(location__icontains=filters['location'])
    if filters.get('tag'):
        qs = qs.filter(tags__icontains=filters['tag'])

    total_matching_segment = qs.count()
    opted_in_qs = qs.filter(consent_status='opted_in')
    unconsented_excluded = total_matching_segment - opted_in_qs.count()

    suppressed_set = set(
        MailSuppression.objects.filter(is_active=True).values_list('email', flat=True)
    )
    eligible = []
    suppressed_excluded = 0
    for contact in opted_in_qs.order_by('id'):
        if contact.email.lower() in suppressed_set:
            suppressed_excluded += 1
        else:
            eligible.append(contact)

    return {
        'total_matching_segment': total_matching_segment,
        'eligible_contacts': eligible,
        'eligible_count': len(eligible),
        'unconsented_excluded': unconsented_excluded,
        'suppressed_excluded': suppressed_excluded,
    }


def dispatch_campaign(campaign: MailCampaign) -> dict:
    """
    Executes a permission-based MailCampaign responsibly:
    - Requires approved/scheduled status (or explicit launch after approval)
    - Excludes suppressed or non-opted-in contacts
    - Appends mandatory sender identification + one-click unsubscribe link per recipient
    - Tracks real queued/accepted/failed counts separately (no fabricated reads)
    """
    if campaign.status == 'cancelled':
        return {'sent': 0, 'failed': 0, 'skipped': 0, 'reason': 'Campaign cancelled.'}
    if campaign.end_at and timezone.now() > campaign.end_at:
        campaign.status = 'completed'
        campaign.completed_at = timezone.now()
        campaign.save(update_fields=['status', 'completed_at', 'updated_at'])
        return {'sent': 0, 'failed': 0, 'skipped': 0, 'reason': 'Campaign end window has passed.'}

    audience = resolve_campaign_audience(campaign)
    eligible_contacts = audience['eligible_contacts']

    campaign.status = 'sending'
    campaign.started_at = timezone.now()
    campaign.selected_count = len(eligible_contacts)
    campaign.save(update_fields=['status', 'started_at', 'selected_count', 'updated_at'])

    public_api_origin = (getattr(settings, 'PANEL_PUBLIC_URL', '') or 'https://admin.kdrsoftwares.in').strip().rstrip('/')
    if 'panel.kdrsoftwares.in' in public_api_origin:
        public_api_origin = public_api_origin.replace('panel.kdrsoftwares.in', 'admin.kdrsoftwares.in')

    secret_bytes = (getattr(settings, 'SECRET_KEY', '') or '').encode('utf-8')
    is_locmem = 'locmem' in (getattr(settings, 'EMAIL_BACKEND', '') or '').lower()
    throttle_delay = (
        min(60.0 / float(campaign.throttle_per_minute), 2.0)
        if (campaign.throttle_per_minute and campaign.throttle_per_minute > 0 and not is_locmem)
        else 0.0
    )

    def _rewrite_tracked_links(raw_html: str, tracking_token: str) -> str:
        if not raw_html or not campaign.enable_click_tracking:
            return raw_html

        def _sub_href(match):
            prefix, q, raw_url = match.group(1), match.group(2), match.group(3)
            target_url = unescape(raw_url).strip()
            low = target_url.lower()
            if not low.startswith(('http://', 'https://')) or '/api/v1/mail/unsubscribe/' in low or '/api/v1/mail/c/' in low:
                return match.group(0)
            sig = hmac.new(secret_bytes, f'{tracking_token}:{target_url}'.encode('utf-8'), 'sha256').hexdigest()
            tracked = f'{public_api_origin}/api/v1/mail/c/{tracking_token}/?u={quote(target_url, safe="")}&sig={sig}'
            return f'{prefix}{q}{escape(tracked, quote=True)}{q}'

        return re.sub(r'(<a\b[^>]*?\bhref\s*=\s*)(["\'])(https?://[^"\']+)\2', _sub_href, raw_html, flags=re.IGNORECASE)

    mailbox = campaign.sender_mailbox
    accepted = 0
    failed = 0
    suppressed_count = audience['suppressed_excluded']

    for idx, contact in enumerate(eligible_contacts):
        if campaign.end_at and timezone.now() > campaign.end_at:
            break
        recip, _ = MailCampaignRecipient.objects.get_or_create(
            campaign=campaign,
            email=contact.email.lower(),
            defaults={'contact': contact, 'status': 'queued'},
        )

        # Double-check suppression right before send
        if MailSuppression.objects.filter(email=contact.email.lower(), is_active=True).exists():
            recip.status = 'skipped_suppressed'
            recip.save(update_fields=['status'])
            suppressed_count += 1
            continue

        unsub_url = f'{public_api_origin}/api/v1/mail/unsubscribe/{recip.unsubscribe_token}/'
        ctx = {
            'full_name': contact.name,
            'email': contact.email,
            'company_name': contact.company or '',
            'product_interest': contact.product_interest or '',
        }

        subj = campaign.subject
        txt = campaign.body_text or html_to_plain_text(campaign.body_html)
        html = sanitize_email_html(campaign.body_html or '')
        for k, v in ctx.items():
            subj = subj.replace(f'{{{{{k}}}}}', str(v))
            txt = txt.replace(f'{{{{{k}}}}}', str(v))
            html = html.replace(f'{{{{{k}}}}}', escape(str(v)))
        html = _rewrite_tracked_links(html, recip.tracking_token)

        footer_txt = f'\n\n---\nKDR Softwares | Indore, India\nUnsubscribe from marketing updates: {unsub_url}'
        footer_html = (
            f'<hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0;">'
            f'<p style="font-size:11px;color:#64748b;">KDR Softwares &bull; Business Communications<br>'
            f'To opt out of future marketing emails, <a href="{unsub_url}">unsubscribe here</a>.</p>'
        )
        if campaign.enable_open_tracking:
            pixel_url = f'{public_api_origin}/api/v1/mail/o/{recip.tracking_token}.gif'
            footer_html += f'<img src="{pixel_url}" width="1" height="1" alt="" style="display:none;" />'

        msg = MailMessage.objects.create(
            mailbox=mailbox,
            folder=MailMessage.FOLDER_SENT,
            direction='outbound',
            from_name=mailbox.display_name,
            from_email=mailbox.email,
            reply_to_email=campaign.reply_to_email or mailbox.email,
            to_recipients=[{'name': contact.name, 'email': contact.email}],
            subject=subj[:500],
            body_text=txt + footer_txt,
            body_html=(html or f'<p>{escape(txt).replace(chr(10), "<br>")}</p>') + footer_html,
            is_read=True,
            delivery_status='queued',
        )
        res = dispatch_mail_message(msg, include_signature=False)
        if res.get('sent'):
            recip.status = 'accepted_by_smtp'
            recip.sent_at = timezone.now()
            accepted += 1
        else:
            recip.status = 'failed'
            recip.error_message = res.get('error') or res.get('reason') or ''
            failed += 1
        recip.save(update_fields=['status', 'sent_at', 'error_message'])
        if throttle_delay > 0 and idx + 1 < len(eligible_contacts):
            time.sleep(throttle_delay)

    campaign.status = 'completed'
    campaign.completed_at = timezone.now()
    campaign.queued_count = len(eligible_contacts)
    campaign.accepted_count = accepted
    campaign.failed_count = failed
    campaign.save(update_fields=[
        'status', 'completed_at', 'queued_count', 'accepted_count', 'failed_count', 'updated_at',
    ])
    return {
        'selected': len(eligible_contacts),
        'accepted': accepted,
        'failed': failed,
        'suppressed_excluded': suppressed_count,
    }


def detect_template_pricing_drift() -> list[dict]:
    """
    Cross-checks EmailTemplates & active/draft MailCampaigns against KM historical archived prices
    so marketing teams are warned before sending outdated pricing claims.
    """
    from apps.km.models import KMPricingPlan

    historical = list(KMPricingPlan.objects.filter(is_current=False))
    stale_tokens = []
    for h in historical:
        if h.price_display and h.price_display not in ('0', '₹0'):
            stale_tokens.append({
                'token': h.price_display,
                'product_slug': h.product_slug,
                'legacy_plan': h.plan_name,
                'note': h.discount_notes or 'Historical superseded pricing',
            })

    warnings = []
    for tpl in EmailTemplate.objects.filter(is_active=True):
        combined = f'{tpl.subject} {tpl.body_text} {tpl.body_html}'
        for item in stale_tokens:
            if item['token'] in combined:
                warnings.append({
                    'resource_type': 'email_template',
                    'id': tpl.id,
                    'name': tpl.name,
                    'matched_legacy_price': item['token'],
                    'product_slug': item['product_slug'],
                    'detail': item['note'],
                })

    for camp in MailCampaign.objects.filter(status__in=['draft', 'pending_approval', 'approved', 'scheduled']):
        combined = f'{camp.subject} {camp.body_text} {camp.body_html}'
        for item in stale_tokens:
            if item['token'] in combined:
                warnings.append({
                    'resource_type': 'campaign',
                    'id': camp.id,
                    'name': camp.name,
                    'matched_legacy_price': item['token'],
                    'product_slug': item['product_slug'],
                    'detail': item['note'],
                })
    return warnings
