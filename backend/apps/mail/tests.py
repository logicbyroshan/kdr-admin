from datetime import timedelta
from email.message import EmailMessage as PyEmailMessage

from django.contrib.auth import get_user_model
from django.core import mail as django_mail
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.cms.models import EmailTemplate
from apps.panel_auth.models import AdminProfile

from .crypto import decrypt_secret, dovecot_ssha512_hash, encrypt_secret, verify_dovecot_ssha512
from .models import (
    MailAttachment,
    MailContact,
    MailDeliveryLog,
    MailDomainConfig,
    MailMessage,
    MailSuppression,
    MailboxAccess,
    MailboxAccount,
)
from .services import process_due_mail_queue, sanitize_email_html

User = get_user_model()


@override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')
class MailPlatformTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin_user = User.objects.create_user(
            username='superadmin', email='admin@kdrsoftwares.in', password='StrongPassword!123', is_superuser=True
        )
        AdminProfile.objects.create(user=self.admin_user, role=AdminProfile.ROLE_SUPER_ADMIN)

        self.sales_user = User.objects.create_user(
            username='salesrep', email='rep@kdrsoftwares.in', password='StrongPassword!123'
        )
        AdminProfile.objects.create(user=self.sales_user, role=AdminProfile.ROLE_SALES_MANAGER)

        self.domain_cfg = MailDomainConfig.objects.create(
            domain='kdrsoftwares.in',
            mail_host='mail.kdrsoftwares.in',
            vps_ip='144.79.166.17',
            inbound_webhook_secret='test-inbound-secret-xyz',
            enquiry_notify_recipients='hello@kdrsoftwares.in',
        )

        self.hello_mb = MailboxAccount.objects.create(
            email='hello@kdrsoftwares.in',
            display_name='KDR Softwares',
            mailbox_type='primary',
            is_default_sender=True,
            aliases=['contact@kdrsoftwares.in'],
            signature_text='Best,\nKDR Team',
            signature_html='<p>Best,<br><strong>KDR Team</strong></p>',
        )
        self.sales_mb = MailboxAccount.objects.create(
            email='sales@kdrsoftwares.in',
            display_name='KDR Sales',
            mailbox_type='department',
        )
        MailboxAccess.objects.create(
            user=self.sales_user,
            mailbox=self.sales_mb,
            can_read=True,
            can_send=True,
            can_manage=False,
        )

        EmailTemplate.objects.create(
            template_key='enquiry_ack',
            name='Enquiry Ack',
            template_type='enquiry_ack',
            subject='Thanks {{full_name}} [Ref #{{lead_id}}]',
            body_text='Hi {{full_name}}, thanks for asking about {{product_interest}}.',
            body_html='<p>Hi <b>{{full_name}}</b>, thanks for asking about {{product_interest}}.</p>',
            is_active=True,
        )

    def test_crypto_vault_and_dovecot_hash(self):
        secret = 'ImapSmtpPass#2026!'
        token = encrypt_secret(secret)
        self.assertTrue(token.startswith('v1:'))
        self.assertEqual(decrypt_secret(token), secret)

        ssha = dovecot_ssha512_hash(secret)
        self.assertTrue(ssha.startswith('{SSHA512}'))
        self.assertTrue(verify_dovecot_ssha512(secret, ssha))
        self.assertFalse(verify_dovecot_ssha512('wrong-pass', ssha))

    def test_html_sanitizer_strips_xss(self):
        dirty = '<p onclick="alert(1)">Hello</p><script>evil()</script><a href="javascript:alert(2)">Click</a>'
        clean = sanitize_email_html(dirty)
        self.assertNotIn('<script', clean)
        self.assertNotIn('onclick', clean)
        self.assertNotIn('javascript:', clean)
        self.assertIn('<p>Hello</p>', clean)

    def test_rbac_mailbox_isolation(self):
        self.client.force_authenticate(user=self.sales_user)
        resp = self.client.get('/api/v1/panel/mail/mailboxes/')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        emails = [m['email'] for m in resp.data]
        self.assertEqual(emails, ['sales@kdrsoftwares.in'])

        # Sales user cannot create mailbox or update domain config
        deny_mb = self.client.post('/api/v1/panel/mail/mailboxes/', {'email': 'new@kdrsoftwares.in', 'display_name': 'New'})
        self.assertEqual(deny_mb.status_code, status.HTTP_403_FORBIDDEN)
        deny_cfg = self.client.patch('/api/v1/panel/mail/domain-config/', {'smtp_port': 465})
        self.assertEqual(deny_cfg.status_code, status.HTTP_403_FORBIDDEN)

        # Sales user cannot send from hello@kdrsoftwares.in (which they don't have access to)
        deny_send = self.client.post('/api/v1/panel/mail/messages/compose/', {
            'mailbox_id': self.hello_mb.id,
            'to': ['client@example.com'],
            'subject': 'Test',
            'body_text': 'Body',
            'action': 'send',
        }, format='json')
        self.assertEqual(deny_send.status_code, status.HTTP_404_NOT_FOUND)

    def test_compose_send_draft_schedule_and_attachments(self):
        self.client.force_authenticate(user=self.admin_user)
        django_mail.outbox.clear()

        # 1. Blocked executable attachment
        bad_file = SimpleUploadedFile('malware.exe', b'MZ...', content_type='application/x-msdownload')
        bad_resp = self.client.post('/api/v1/panel/mail/messages/compose/', {
            'mailbox_id': self.hello_mb.id,
            'to': '["client@example.com"]',
            'subject': 'Bad file',
            'body_text': 'Hello',
            'action': 'send',
            'attachments': bad_file,
        })
        self.assertEqual(bad_resp.status_code, status.HTTP_400_BAD_REQUEST)

        # 2. Save Draft then Send with valid PDF attachment
        pdf_file = SimpleUploadedFile('proposal.pdf', b'%PDF-1.4 test proposal', content_type='application/pdf')
        draft_resp = self.client.post('/api/v1/panel/mail/messages/compose/', {
            'mailbox_id': self.hello_mb.id,
            'to': '["client@example.com"]',
            'subject': 'Project Proposal',
            'body_text': 'Please find the proposal.',
            'action': 'draft',
        }, format='json')
        self.assertEqual(draft_resp.status_code, status.HTTP_201_CREATED)
        draft_id = draft_resp.data['message']['id']
        self.assertEqual(draft_resp.data['message']['folder'], 'drafts')

        send_resp = self.client.post('/api/v1/panel/mail/messages/compose/', {
            'mailbox_id': self.hello_mb.id,
            'draft_id': draft_id,
            'to': '["client@example.com"]',
            'subject': 'Project Proposal Final',
            'body_text': 'Please find the attached final proposal.',
            'action': 'send',
            'attachments': pdf_file,
        })
        self.assertEqual(send_resp.status_code, status.HTTP_201_CREATED)
        self.assertTrue(send_resp.data['dispatch']['sent'])
        self.assertEqual(len(django_mail.outbox), 1)
        self.assertIn('KDR Team', django_mail.outbox[0].body)
        self.assertEqual(len(django_mail.outbox[0].attachments), 1)

        msg = MailMessage.objects.get(id=draft_id)
        self.assertEqual(msg.folder, 'sent')
        self.assertEqual(msg.delivery_status, 'sent')
        self.assertTrue(msg.has_attachments)
        att = MailAttachment.objects.get(message=msg)
        dl_resp = self.client.get(f'/api/v1/panel/mail/attachments/{att.id}/download/')
        self.assertEqual(dl_resp.status_code, status.HTTP_200_OK)

        # 3. Scheduled Email + Queue Worker Dispatch
        sched_resp = self.client.post('/api/v1/panel/mail/messages/compose/', {
            'mailbox_id': self.hello_mb.id,
            'to': ['client@example.com'],
            'subject': 'Scheduled Followup',
            'body_text': 'Checking in.',
            'action': 'schedule',
            'scheduled_for': (timezone.now() - timedelta(minutes=1)).isoformat(),
        }, format='json')
        self.assertEqual(sched_resp.status_code, status.HTTP_201_CREATED)
        self.assertEqual(sched_resp.data['message']['folder'], 'scheduled')

        q_res = process_due_mail_queue()
        self.assertEqual(q_res['scheduled_dispatched'], 1)
        self.assertEqual(len(django_mail.outbox), 2)

    def test_inbound_webhook_alias_autoreply_and_bounce_suppression(self):
        # 1. Invalid webhook secret rejected
        bad = self.client.post('/api/v1/panel/mail/inbound/ingest/', b'Subject: hi\n\nhi', content_type='text/plain')
        self.assertEqual(bad.status_code, status.HTTP_403_FORBIDDEN)

        # 2. Configure Out-Of-Office auto-reply on hello@
        self.hello_mb.auto_reply_enabled = True
        self.hello_mb.auto_reply_subject = 'Out of Office'
        self.hello_mb.auto_reply_body = 'We received your message and will respond shortly.'
        self.hello_mb.save()
        django_mail.outbox.clear()

        # 3. Send inbound RFC822 message addressed to alias contact@kdrsoftwares.in
        py_msg = PyEmailMessage()
        py_msg['From'] = 'Alice Client <alice@clientcorp.com>'
        py_msg['To'] = 'contact@kdrsoftwares.in'
        py_msg['Subject'] = 'Need CardFlow Quote'
        py_msg['Message-ID'] = '<alice-001@clientcorp.com>'
        py_msg.set_content('Hi KDR team, please share CardFlow pricing.')

        ingest_resp = self.client.post(
            '/api/v1/panel/mail/inbound/ingest/',
            py_msg.as_bytes(),
            content_type='message/rfc822',
            HTTP_X_KDR_MAIL_SECRET='test-inbound-secret-xyz',
        )
        self.assertEqual(ingest_resp.status_code, status.HTTP_201_CREATED)
        self.assertEqual(ingest_resp.data['mailbox'], 'hello@kdrsoftwares.in')
        # Auto-reply should have triggered once
        self.assertEqual(len(django_mail.outbox), 1)
        self.assertEqual(django_mail.outbox[0].to, ['Alice Client <alice@clientcorp.com>'])

        # 4. Simulate Mailer-Daemon hard bounce DSN -> triggers suppression & blocks future send
        MailDeliveryLog.objects.create(
            mailbox=self.hello_mb,
            direction='outbound',
            sender_email='hello@kdrsoftwares.in',
            recipient_email='deadbox@nowhere.invalid',
            subject='Outreach',
            status='accepted_by_smtp',
        )
        dsn = PyEmailMessage()
        dsn['From'] = 'MAILER-DAEMON@mail.kdrsoftwares.in'
        dsn['To'] = 'hello@kdrsoftwares.in'
        dsn['Subject'] = 'Undelivered Mail Returned to Sender'
        dsn['Message-ID'] = '<dsn-999@mail.kdrsoftwares.in>'
        dsn.set_content('550 5.1.1 <deadbox@nowhere.invalid>: User unknown in virtual mailbox table')

        self.client.post(
            '/api/v1/panel/mail/inbound/ingest/',
            dsn.as_bytes(),
            content_type='message/rfc822',
            HTTP_X_KDR_MAIL_SECRET='test-inbound-secret-xyz',
        )
        self.assertTrue(MailSuppression.objects.filter(email='deadbox@nowhere.invalid', is_active=True).exists())

        # Attempt sending to suppressed address -> blocked cleanly
        self.client.force_authenticate(user=self.admin_user)
        django_mail.outbox.clear()
        sup_send = self.client.post('/api/v1/panel/mail/messages/compose/', {
            'mailbox_id': self.hello_mb.id,
            'to': ['deadbox@nowhere.invalid'],
            'subject': 'Try again',
            'body_text': 'Should be blocked.',
            'action': 'send',
        }, format='json')
        self.assertFalse(sup_send.data['dispatch']['sent'])
        self.assertEqual(len(django_mail.outbox), 0)

    def test_enquiry_integration_creates_contact_and_dispatches_ack(self):
        django_mail.outbox.clear()
        resp = self.client.post('/api/v1/enquiries/', {
            'full_name': 'Ramesh Kumar',
            'email': 'ramesh@schoolerp.in',
            'phone': '9876543210',
            'company_name': 'Sunrise Public School',
            'enquiry_type': 'vidyaflow',
            'subject': 'VidyaFlow Demo Request',
            'message': 'Interested in 1500 student licenses.',
            'source_page': '/products/vidyaflow',
        }, format='json')
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
        self.assertTrue(MailContact.objects.filter(email='ramesh@schoolerp.in', group='lead').exists())
        # Should send 1 admin notify + 1 customer ack
        self.assertEqual(len(django_mail.outbox), 2)

    def test_bulk_message_actions_and_contact_sync(self):
        self.client.force_authenticate(user=self.admin_user)
        m1 = MailMessage.objects.create(
            mailbox=self.hello_mb,
            folder='inbox',
            direction='inbound',
            message_id='<m1@example.com>',
            from_email='one@example.com',
            to_recipients=[{'email': 'hello@kdrsoftwares.in'}],
            subject='Msg 1',
            body_text='Body 1',
            is_read=False,
        )
        m2 = MailMessage.objects.create(
            mailbox=self.hello_mb,
            folder='inbox',
            direction='inbound',
            message_id='<m2@example.com>',
            from_email='two@example.com',
            to_recipients=[{'email': 'hello@kdrsoftwares.in'}],
            subject='Msg 2',
            body_text='Body 2',
            is_read=False,
        )
        r1 = self.client.post('/api/v1/panel/mail/messages/bulk-action/', {
            'ids': [m1.id, m2.id],
            'action': 'mark_read',
        }, format='json')
        self.assertEqual(r1.status_code, status.HTTP_200_OK)
        self.assertEqual(r1.data['updated'], 2)
        m1.refresh_from_db()
        self.assertTrue(m1.is_read)

        r2 = self.client.post('/api/v1/panel/mail/messages/bulk-action/', {
            'ids': [m1.id],
            'action': 'move_trash',
        }, format='json')
        self.assertEqual(r2.status_code, status.HTTP_200_OK)
        m1.refresh_from_db()
        self.assertEqual(m1.folder, 'trash')

        r3 = self.client.post('/api/v1/panel/mail/messages/bulk-action/', {
            'ids': [m1.id],
            'action': 'delete_forever',
        }, format='json')
        self.assertEqual(r3.status_code, status.HTTP_200_OK)
        self.assertFalse(MailMessage.objects.filter(id=m1.id).exists())

    def test_mailbox_lifecycle_create_duplicate_password_suspend_quota_delete_and_dms_rollback(self):
        """Covers Section 17.1: Full frontend mailbox management lifecycle & DMS failure rollback."""
        from apps.panel_auth.models import AuditLog

        self.client.force_authenticate(user=self.admin_user)

        # 1. Reject invalid email address / external domain / weak password
        bad_addr = self.client.post('/api/v1/panel/mail/mailboxes/', {
            'username': 'bad..user',
            'display_name': 'Bad User',
            'password': 'StrongPassword!2026',
            'confirm_password': 'StrongPassword!2026',
        }, format='json')
        self.assertEqual(bad_addr.status_code, status.HTTP_400_BAD_REQUEST)

        weak_pw = self.client.post('/api/v1/panel/mail/mailboxes/', {
            'username': 'hr',
            'display_name': 'KDR HR',
            'password': 'short',
            'confirm_password': 'short',
        }, format='json')
        self.assertEqual(weak_pw.status_code, status.HTTP_400_BAD_REQUEST)

        mismatch_pw = self.client.post('/api/v1/panel/mail/mailboxes/', {
            'username': 'hr',
            'display_name': 'KDR HR',
            'password': 'StrongPassword!2026',
            'confirm_password': 'DifferentPassword!2026',
        }, format='json')
        self.assertEqual(mismatch_pw.status_code, status.HTTP_400_BAD_REQUEST)

        # 2. Simulate Docker Mailserver provisioning failure -> MUST NOT create DB record
        with self.settings(KDR_DMS_AGENT_MODE='fail_simulation'):
            dms_fail = self.client.post('/api/v1/panel/mail/mailboxes/', {
                'username': 'hr',
                'display_name': 'KDR HR',
                'password': 'StrongPassword!2026',
                'confirm_password': 'StrongPassword!2026',
                'quota_mb': 4096,
            }, format='json')
            self.assertEqual(dms_fail.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertFalse(MailboxAccount.objects.filter(email='hr@kdrsoftwares.in').exists())

        # 3. Create new mailbox successfully
        create_resp = self.client.post('/api/v1/panel/mail/mailboxes/', {
            'username': 'hr',
            'display_name': 'KDR Human Resources',
            'password': 'StrongPassword!2026',
            'confirm_password': 'StrongPassword!2026',
            'quota_mb': 4096,
            'description': 'HR recruitment and onboarding mailbox',
        }, format='json')
        self.assertEqual(create_resp.status_code, status.HTTP_201_CREATED)
        hr_id = create_resp.data['id']
        self.assertEqual(create_resp.data['email'], 'hr@kdrsoftwares.in')
        self.assertEqual(create_resp.data['quota_mb'], 4096)
        self.assertTrue(create_resp.data['has_password'])
        self.assertNotIn('password', create_resp.data)

        # 4. Reject duplicate mailbox creation
        dup_resp = self.client.post('/api/v1/panel/mail/mailboxes/', {
            'username': 'hr',
            'display_name': 'Duplicate HR',
            'password': 'StrongPassword!2026',
            'confirm_password': 'StrongPassword!2026',
        }, format='json')
        self.assertEqual(dup_resp.status_code, status.HTTP_400_BAD_REQUEST)

        # 5. Self-service password change (verifies current password)
        wrong_curr = self.client.post(f'/api/v1/panel/mail/mailboxes/{hr_id}/change-password/', {
            'current_password': 'WrongCurrentPassword!1',
            'new_password': 'NewStrongPassword!2027',
            'confirm_password': 'NewStrongPassword!2027',
        }, format='json')
        self.assertEqual(wrong_curr.status_code, status.HTTP_400_BAD_REQUEST)

        ok_change = self.client.post(f'/api/v1/panel/mail/mailboxes/{hr_id}/change-password/', {
            'current_password': 'StrongPassword!2026',
            'new_password': 'NewStrongPassword!2027',
            'confirm_password': 'NewStrongPassword!2027',
        }, format='json')
        self.assertEqual(ok_change.status_code, status.HTTP_200_OK)
        hr_mb = MailboxAccount.objects.get(id=hr_id)
        self.assertTrue(hr_mb.check_mailbox_password('NewStrongPassword!2027'))

        # 6. Admin password reset
        admin_reset = self.client.post(f'/api/v1/panel/mail/mailboxes/{hr_id}/reset-password/', {
            'new_password': 'AdminResetPassword#2028',
            'confirm_password': 'AdminResetPassword#2028',
        }, format='json')
        self.assertEqual(admin_reset.status_code, status.HTTP_200_OK)
        hr_mb.refresh_from_db()
        self.assertTrue(hr_mb.check_mailbox_password('AdminResetPassword#2028'))

        # Verify no plaintext password ever leaked into AuditLog
        all_audits = ' '.join(AuditLog.objects.values_list('summary', flat=True))
        self.assertNotIn('StrongPassword!2026', all_audits)
        self.assertNotIn('NewStrongPassword!2027', all_audits)
        self.assertNotIn('AdminResetPassword#2028', all_audits)

        # 7. Suspend and reactivate mailbox
        suspend_resp = self.client.post(f'/api/v1/panel/mail/mailboxes/{hr_id}/toggle-status/', {
            'is_active': False,
        }, format='json')
        self.assertEqual(suspend_resp.status_code, status.HTTP_200_OK)
        self.assertFalse(suspend_resp.data['is_active'])

        activate_resp = self.client.post(f'/api/v1/panel/mail/mailboxes/{hr_id}/toggle-status/', {
            'is_active': True,
        }, format='json')
        self.assertEqual(activate_resp.status_code, status.HTTP_200_OK)
        self.assertTrue(activate_resp.data['is_active'])

        # 8. Update quota & check usage telemetry endpoint
        quota_resp = self.client.patch(f'/api/v1/panel/mail/mailboxes/{hr_id}/', {
            'quota_mb': 8192,
            'display_name': 'KDR Talent & HR',
        }, format='json')
        self.assertEqual(quota_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(quota_resp.data['quota_mb'], 8192)

        usage_resp = self.client.get(f'/api/v1/panel/mail/mailboxes/{hr_id}/usage/')
        self.assertEqual(usage_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(usage_resp.data['quota_mb'], 8192)
        self.assertIn('telemetry_status', usage_resp.data)

        # 9. Delete mailbox requires exact confirm_email
        del_unconfirmed = self.client.post(f'/api/v1/panel/mail/mailboxes/{hr_id}/delete-mailbox/', {
            'confirm_email': 'wrong@kdrsoftwares.in',
        }, format='json')
        self.assertEqual(del_unconfirmed.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertTrue(MailboxAccount.objects.filter(id=hr_id).exists())

        del_confirmed = self.client.post(f'/api/v1/panel/mail/mailboxes/{hr_id}/delete-mailbox/', {
            'confirm_email': 'hr@kdrsoftwares.in',
            'delete_server_storage': True,
        }, format='json')
        self.assertEqual(del_confirmed.status_code, status.HTTP_200_OK)
        self.assertFalse(MailboxAccount.objects.filter(id=hr_id).exists())

    def test_unified_inbox_gmail_search_snooze_draft_discard_and_attachment_preview(self):
        """Covers Sections 17.2, 17.3, 17.4, and 17.5: Unified Inbox, Gmail Search, Snooze, Draft Discard, Preview."""
        self.client.force_authenticate(user=self.admin_user)
        now = timezone.now()

        admin_mb = MailboxAccount.objects.create(
            email='admin@kdrsoftwares.in',
            display_name='KDR Admin',
            mailbox_type='primary',
        )

        # Create inbound emails in admin@ and sales@
        msg_admin = MailMessage.objects.create(
            mailbox=admin_mb,
            folder='inbox',
            direction='inbound',
            message_id='<u-admin-1@client.com>',
            from_name='Priya Sharma',
            from_email='priya@enterprise.in',
            to_recipients=[{'email': 'admin@kdrsoftwares.in'}],
            subject='Enterprise SLA Contract Review',
            snippet='Attached is the SLA review document.',
            body_text='Attached is the SLA review document.',
            is_read=False,
            is_starred=True,
            has_attachments=True,
            received_at=now - timedelta(hours=2),
        )
        png_att = MailAttachment.objects.create(
            message=msg_admin,
            file=SimpleUploadedFile('diagram.png', b'\x89PNG\r\n\x1a\nfake', content_type='image/png'),
            filename='diagram.png',
            content_type='image/png',
            file_size=16,
        )

        msg_sales = MailMessage.objects.create(
            mailbox=self.sales_mb,
            folder='inbox',
            direction='inbound',
            message_id='<u-sales-1@school.org>',
            from_name='Vikram Principal',
            from_email='vikram@academy.org',
            to_recipients=[{'email': 'sales@kdrsoftwares.in'}],
            subject='VidyaFlow Annual License Quote',
            snippet='We need a quote for 2000 students.',
            body_text='We need a quote for 2000 students.',
            is_read=False,
            is_starred=False,
            has_attachments=False,
            received_at=now - timedelta(hours=1),
        )

        # 1. Unified Inbox (`folder=all_inboxes`) aggregates both mailboxes chronologically with Received By (`mailbox_email`)
        unified_resp = self.client.get('/api/v1/panel/mail/messages/?folder=all_inboxes&paginate=true&page=1&page_size=50')
        self.assertEqual(unified_resp.status_code, status.HTTP_200_OK)
        results = unified_resp.data['results']
        self.assertEqual(unified_resp.data['count'], 2)
        # Most recent first (msg_sales received 1h ago, msg_admin 2h ago)
        self.assertEqual(results[0]['id'], msg_sales.id)
        self.assertEqual(results[0]['mailbox_email'], 'sales@kdrsoftwares.in')
        self.assertEqual(results[1]['id'], msg_admin.id)
        self.assertEqual(results[1]['mailbox_email'], 'admin@kdrsoftwares.in')

        # 2. Permission isolation in Unified Inbox: sales_user only sees sales@kdrsoftwares.in
        self.client.force_authenticate(user=self.sales_user)
        sales_unified = self.client.get('/api/v1/panel/mail/messages/?folder=all_inboxes&paginate=true')
        self.assertEqual(sales_unified.status_code, status.HTTP_200_OK)
        self.assertEqual(sales_unified.data['count'], 1)
        self.assertEqual(sales_unified.data['results'][0]['mailbox_email'], 'sales@kdrsoftwares.in')

        # 3. Gmail Search Operators (`from:`, `subject:`, `has:attachment`, `is:starred`, `mailbox:`)
        self.client.force_authenticate(user=self.admin_user)
        q_from = self.client.get('/api/v1/panel/mail/messages/?folder=all_inboxes&search=from:priya@enterprise.in')
        self.assertEqual(len(q_from.data), 1)
        self.assertEqual(q_from.data[0]['id'], msg_admin.id)

        q_att = self.client.get('/api/v1/panel/mail/messages/?folder=all_inboxes&search=has:attachment+is:starred')
        self.assertEqual(len(q_att.data), 1)
        self.assertEqual(q_att.data[0]['id'], msg_admin.id)

        q_mb = self.client.get('/api/v1/panel/mail/messages/?folder=all_inboxes&search=mailbox:sales@kdrsoftwares.in+subject:VidyaFlow')
        self.assertEqual(len(q_mb.data), 1)
        self.assertEqual(q_mb.data[0]['id'], msg_sales.id)

        # 4. Safe inline attachment preview vs download
        preview_resp = self.client.get(f'/api/v1/panel/mail/attachments/{png_att.id}/download/?inline=1')
        self.assertEqual(preview_resp.status_code, status.HTTP_200_OK)
        self.assertIn('inline;', preview_resp['Content-Disposition'])
        self.assertEqual(preview_resp['X-Content-Type-Options'], 'nosniff')

        # 5. Snooze message -> moves to `snoozed` folder, and wakes back to `inbox` when due
        past_snooze = (now - timedelta(minutes=5)).isoformat()
        snz_resp = self.client.post('/api/v1/panel/mail/messages/bulk-action/', {
            'ids': [msg_sales.id],
            'action': 'snooze',
            'snoozed_until': past_snooze,
        }, format='json')
        self.assertEqual(snz_resp.status_code, status.HTTP_200_OK)
        msg_sales.refresh_from_db()
        self.assertEqual(msg_sales.folder, 'snoozed')

        # Fetching inbox automatically wakes due snoozed messages
        self.client.get('/api/v1/panel/mail/messages/?folder=all_inboxes')
        msg_sales.refresh_from_db()
        self.assertEqual(msg_sales.folder, 'inbox')
        self.assertIsNone(msg_sales.snoozed_until)

        # 6. Draft autosave and draft discard (`DELETE /mail/messages/{id}/`)
        d_resp = self.client.post('/api/v1/panel/mail/messages/compose/', {
            'mailbox_id': self.sales_mb.id,
            'to': ['vikram@academy.org'],
            'subject': 'Re: VidyaFlow Annual License Quote',
            'body_text': 'Autosaved draft reply...',
            'in_reply_to': msg_sales.message_id,
            'action': 'draft',
        }, format='json')
        self.assertEqual(d_resp.status_code, status.HTTP_201_CREATED)
        draft_id = d_resp.data['message']['id']
        self.assertEqual(d_resp.data['message']['from_email'], 'sales@kdrsoftwares.in')

        discard_resp = self.client.delete(f'/api/v1/panel/mail/messages/{draft_id}/')
        self.assertEqual(discard_resp.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(MailMessage.objects.filter(id=draft_id).exists())

    def test_security_and_retry_regression_guards(self):
        # 1. HTML sanitizer blocks SVG XSS and svg data URIs
        dirty_svg = '<p>Hi</p><svg onload="alert(1)"><circle/></svg><img src="data:image/svg+xml;base64,PHN2Zz4=" alt="x">'
        cleaned = sanitize_email_html(dirty_svg)
        self.assertNotIn('<svg', cleaned)
        self.assertNotIn('onload', cleaned)
        self.assertNotIn('data:image/svg+xml', cleaned)
        self.assertIn('<p>Hi</p>', cleaned)

        # 2. Read-only viewer with mail.view CANNOT PATCH MailMessage
        viewer = User.objects.create_user(username='mail_viewer', email='mviewer@kdrsoftwares.in', password='StrongPassword!123')
        AdminProfile.objects.create(user=viewer, role=AdminProfile.ROLE_VIEWER)
        MailboxAccess.objects.create(user=viewer, mailbox=self.sales_mb, can_read=True, can_send=False, can_manage=False)
        msg = MailMessage.objects.create(
            mailbox=self.sales_mb,
            folder='inbox',
            direction='inbound',
            message_id='<viewer-guard@example.com>',
            from_email='lead@example.com',
            to_recipients=[{'email': 'sales@kdrsoftwares.in'}],
            subject='Read Only',
            body_text='Body',
        )
        self.client.force_authenticate(user=viewer)
        patch_res = self.client.patch(f'/api/v1/panel/mail/messages/{msg.id}/', {'is_read': True}, format='json')
        self.assertEqual(patch_res.status_code, status.HTTP_403_FORBIDDEN)

        # 3. Contact CSV export escapes formula injection
        self.client.force_authenticate(user=self.admin_user)
        MailContact.objects.create(email='csvtest@example.com', name='=HYPERLINK("http://evil")', company='+Injected')
        csv_res = self.client.get('/api/v1/panel/mail/contacts/export-csv/')
        self.assertEqual(csv_res.status_code, status.HTTP_200_OK)
        csv_body = csv_res.content.decode('utf-8')
        self.assertIn("'=HYPERLINK", csv_body)
        self.assertIn("'+Injected", csv_body)

        # 4. Attachment filename header strips quotes/newlines
        evil_att = MailAttachment.objects.create(
            message=msg,
            file=SimpleUploadedFile('report.txt', b'ok', content_type='text/plain'),
            filename='bad";filename="evil.exe',
            content_type='text/plain',
            file_size=2,
        )
        dl_res = self.client.get(f'/api/v1/panel/mail/attachments/{evil_att.id}/download/')
        self.assertEqual(dl_res.status_code, status.HTTP_200_OK)
        self.assertNotIn('";filename="', dl_res['Content-Disposition'])

        # 5. Deferred retry marks old deferred log and dispatches once per message
        out_msg = MailMessage.objects.create(
            mailbox=self.hello_mb,
            folder='sent',
            direction='outbound',
            message_id='<retry-1@kdrsoftwares.in>',
            from_email='hello@kdrsoftwares.in',
            to_recipients=[{'email': 'retry-target@example.com'}],
            subject='Retry Test',
            body_text='Hello',
            delivery_status='deferred',
        )
        old_log = MailDeliveryLog.objects.create(
            message=out_msg,
            mailbox=self.hello_mb,
            direction='outbound',
            sender_email='hello@kdrsoftwares.in',
            recipient_email='retry-target@example.com',
            subject='Retry Test',
            status='deferred',
            next_retry_at=timezone.now() - timedelta(minutes=1),
        )
        django_mail.outbox.clear()
        q1 = process_due_mail_queue()
        self.assertEqual(q1['retries_attempted'], 1)
        old_log.refresh_from_db()
        self.assertNotEqual(old_log.status, 'deferred')
        q2 = process_due_mail_queue()
        self.assertEqual(q2['retries_attempted'], 0)

        # 6. DSN bounce parser ignores unlogged 3rd-party footer emails
        dsn = PyEmailMessage()
        dsn['From'] = 'MAILER-DAEMON@mail.kdrsoftwares.in'
        dsn['To'] = 'hello@kdrsoftwares.in'
        dsn['Subject'] = 'Undelivered Mail Returned to Sender'
        dsn['Message-ID'] = '<dsn-thirdparty@mail.kdrsoftwares.in>'
        dsn.set_content('550 5.1.1 User unknown. Contact postmaster-support@unrelated-isp.example for help.')
        self.client.post(
            '/api/v1/panel/mail/inbound/ingest/',
            dsn.as_bytes(),
            content_type='message/rfc822',
            HTTP_X_KDR_MAIL_SECRET='test-inbound-secret-xyz',
        )
        self.assertFalse(MailSuppression.objects.filter(email='postmaster-support@unrelated-isp.example').exists())


