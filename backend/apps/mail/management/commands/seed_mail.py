"""
Seeds authentic corporate MailDomainConfig, MailboxAccounts, MailboxAccess grants,
Enquiry-derived MailContacts, and baseline EmailTemplates.
Does NOT fabricate mock emails or fake delivery logs.
"""

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand

from apps.cms.models import EmailTemplate
from apps.enquiries.models import Enquiry
from apps.mail.models import MailContact, MailDomainConfig, MailboxAccess, MailboxAccount


class Command(BaseCommand):
    help = 'Seeds baseline KDR Softwares mailboxes, domain config, enquiry contacts, and email templates.'

    def handle(self, *args, **options):
        cfg, created_cfg = MailDomainConfig.objects.get_or_create(
            domain='kdrsoftwares.in',
            defaults={
                'mail_host': 'mail.kdrsoftwares.in',
                'vps_ip': '144.79.166.17',
                'smtp_host': 'mail.kdrsoftwares.in',
                'smtp_port': 587,
                'smtp_use_tls': True,
                'imap_host': 'mail.kdrsoftwares.in',
                'imap_port': 993,
                'imap_use_ssl': True,
                'enquiry_notify_recipients': 'admin@kdrsoftwares.in,sales@kdrsoftwares.in',
            },
        )
        self.stdout.write(f'Domain config: {cfg.domain} (created={created_cfg})')

        mailboxes_spec = [
            {
                'email': 'admin@kdrsoftwares.in',
                'display_name': 'KDR Softwares Admin',
                'description': 'Primary administrative mailbox provisioned on mail.kdrsoftwares.in (Docker Mailserver 17.0.0)',
                'mailbox_type': 'primary',
                'is_default_sender': True,
                'server_provisioned': True,
                'aliases': ['postmaster@kdrsoftwares.in', 'security@kdrsoftwares.in'],
                'signature_text': 'Warm regards,\nKDR Softwares Administration\nadmin@kdrsoftwares.in | https://kdrsoftwares.in',
                'signature_html': '<p style="margin:0;color:#0f172a;font-weight:600;">KDR Softwares Administration</p><p style="margin:2px 0 0;color:#475569;font-size:12px;">admin@kdrsoftwares.in &bull; <a href="https://kdrsoftwares.in" style="color:#0062E3;">kdrsoftwares.in</a></p>',
            },
            {
                'email': 'sales@kdrsoftwares.in',
                'display_name': 'KDR Sales & Licensing',
                'description': 'Sales, product demos, and licensing mailbox on mail.kdrsoftwares.in (Docker Mailserver 17.0.0)',
                'mailbox_type': 'department',
                'is_default_sender': False,
                'server_provisioned': True,
                'aliases': ['demos@kdrsoftwares.in'],
                'signature_text': 'KDR Softwares Sales Desk\nsales@kdrsoftwares.in',
                'signature_html': '<p style="margin:0;color:#0f172a;font-weight:600;">KDR Sales &amp; Licensing</p><p style="margin:2px 0 0;color:#475569;font-size:12px;">CardFlow &bull; VidyaFlow &bull; PrintFlow &bull; EazeFlow</p>',
            },
            {
                'email': 'hello@kdrsoftwares.in',
                'display_name': 'KDR Softwares',
                'description': 'General public enquiries and customer correspondence',
                'mailbox_type': 'primary',
                'is_default_sender': False,
                'aliases': ['contact@kdrsoftwares.in', 'info@kdrsoftwares.in'],
                'signature_text': 'Warm regards,\nKDR Softwares Team\nhttps://kdrsoftwares.in',
                'signature_html': '<p style="margin:0;color:#0f172a;font-weight:600;">KDR Softwares</p><p style="margin:2px 0 0;color:#475569;font-size:12px;">Custom Software &amp; Automation Systems &bull; <a href="https://kdrsoftwares.in" style="color:#0062E3;">kdrsoftwares.in</a></p>',
            },
            {
                'email': 'support@kdrsoftwares.in',
                'display_name': 'KDR Technical Support',
                'description': 'Customer technical support & helpdesk',
                'mailbox_type': 'department',
                'is_default_sender': False,
                'aliases': ['help@kdrsoftwares.in'],
                'signature_text': 'KDR Softwares Support Desk\nsupport@kdrsoftwares.in',
                'signature_html': '<p style="margin:0;color:#0f172a;font-weight:600;">KDR Technical Support</p><p style="margin:2px 0 0;color:#475569;font-size:12px;">support@kdrsoftwares.in &bull; <a href="https://kdrsoftwares.in" style="color:#0062E3;">kdrsoftwares.in</a></p>',
            },
        ]

        created_mb_count = 0
        for spec in mailboxes_spec:
            mb, created = MailboxAccount.objects.get_or_create(
                email=spec['email'],
                defaults=spec,
            )
            if created:
                created_mb_count += 1

        User = get_user_model()
        all_mailboxes = list(MailboxAccount.objects.all())
        for user in User.objects.filter(is_active=True):
            for mb in all_mailboxes:
                MailboxAccess.objects.get_or_create(
                    user=user,
                    mailbox=mb,
                    defaults={
                        'can_read': True,
                        'can_send': True,
                        'can_manage': bool(user.is_superuser),
                        'is_default': mb.is_default_sender,
                    },
                )

        # Sync existing real Enquiries into MailContacts
        synced_contacts = 0
        for enq in Enquiry.objects.exclude(email=''):
            _, created = MailContact.objects.get_or_create(
                email=enq.email.strip().lower(),
                defaults={
                    'name': enq.full_name,
                    'company': enq.company_name or '',
                    'phone': enq.phone or '',
                    'group': 'lead',
                    'source_enquiry': enq,
                },
            )
            if created:
                synced_contacts += 1

        # Ensure baseline transactional templates exist
        baseline_templates = [
            {
                'template_key': 'enquiry_ack',
                'name': 'Website Enquiry Auto-Acknowledgement',
                'template_type': 'enquiry_ack',
                'subject': 'Thank you for contacting KDR Softwares [Ref #{{lead_id}}]',
                'body_text': (
                    'Hello {{full_name}},\n\n'
                    'Thank you for reaching out to KDR Softwares regarding {{product_interest}}.\n'
                    'We have logged your enquiry under Reference #{{lead_id}} and our team will reach out via {{preferred_contact_method}}.\n\n'
                    'Summary of your request:\n{{message}}\n\n'
                    'Best regards,\nKDR Softwares'
                ),
                'body_html': (
                    '<p>Hello <strong>{{full_name}}</strong>,</p>'
                    '<p>Thank you for reaching out to KDR Softwares regarding <strong>{{product_interest}}</strong>.</p>'
                    '<p>Your request has been logged under Reference <code>#{{lead_id}}</code>, and our engineering/sales desk will respond promptly via {{preferred_contact_method}}.</p>'
                    '<blockquote style="border-left:3px solid #0062E3;padding-left:12px;color:#475569;">{{message}}</blockquote>'
                ),
            },
            {
                'template_key': 'admin_notify',
                'name': 'Internal Lead Notification Alert',
                'template_type': 'admin_notify',
                'subject': '[New KDR Lead #{{lead_id}}] {{product_interest}} - {{company_name}}',
                'body_text': (
                    'New enquiry received on kdrsoftwares.in:\n\n'
                    'Lead ID: #{{lead_id}}\n'
                    'Name: {{full_name}}\n'
                    'Organization: {{company_name}}\n'
                    'Email: {{email}}\n'
                    'Phone: {{phone}}\n'
                    'Interest: {{product_interest}}\n'
                    'Source: {{source_page}}\n\n'
                    'Message:\n{{message}}'
                ),
                'body_html': (
                    '<h3>New Lead #{{lead_id}} &mdash; {{product_interest}}</h3>'
                    '<ul>'
                    '<li><strong>Name:</strong> {{full_name}}</li>'
                    '<li><strong>Organization:</strong> {{company_name}}</li>'
                    '<li><strong>Email:</strong> {{email}}</li>'
                    '<li><strong>Phone:</strong> {{phone}}</li>'
                    '<li><strong>Source Page:</strong> {{source_page}}</li>'
                    '</ul>'
                    '<p><strong>Message:</strong></p>'
                    '<p>{{message}}</p>'
                ),
            },
        ]
        for t in baseline_templates:
            EmailTemplate.objects.get_or_create(template_key=t['template_key'], defaults=t)

        self.stdout.write(
            self.style.SUCCESS(
                f'Mail seed complete: {created_mb_count} mailboxes created, {synced_contacts} contacts imported from enquiries.'
            )
        )
