from datetime import timedelta
from django.contrib.auth import get_user_model
from django.core import mail as django_mail
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.cms.models import EmailTemplate
from apps.km.models import KMArticle, KMCustomerFAQ, KMPricingPlan, KMProductFeature
from apps.panel_auth.models import AdminProfile, PanelRole
from apps.panel_auth.permissions import ensure_default_panel_roles

from .models import (
    MailCampaign,
    MailCampaignRecipient,
    MailContact,
    MailMessage,
    MailSuppression,
    MailboxAccess,
    MailboxAccount,
)

User = get_user_model()


@override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')
class KMAndMailFullIntegrationTests(TestCase):
    def setUp(self):
        ensure_default_panel_roles()

        self.super_admin = User.objects.create_user(
            username='sadmin', email='sa@kdrsoftwares.in', password='StrongPassword!123', is_superuser=True
        )
        AdminProfile.objects.create(user=self.super_admin, role=AdminProfile.ROLE_SUPER_ADMIN)

        self.mkt_exec = User.objects.create_user(
            username='mktexec', email='exec@kdrsoftwares.in', password='StrongPassword!123'
        )
        AdminProfile.objects.create(user=self.mkt_exec, role=AdminProfile.ROLE_MARKETING_EXECUTIVE)

        self.mail_admin = User.objects.create_user(
            username='mailadm', email='mailadm@kdrsoftwares.in', password='StrongPassword!123'
        )
        AdminProfile.objects.create(user=self.mail_admin, role=AdminProfile.ROLE_MAIL_ADMIN)

        self.viewer = User.objects.create_user(
            username='viewer1', email='viewer@kdrsoftwares.in', password='StrongPassword!123'
        )
        AdminProfile.objects.create(user=self.viewer, role=AdminProfile.ROLE_VIEWER)

        self.hello_mb = MailboxAccount.objects.create(
            email='hello@kdrsoftwares.in',
            display_name='KDR Softwares',
            mailbox_type='primary',
            is_default_sender=True,
        )
        MailboxAccess.objects.create(
            user=self.mkt_exec, mailbox=self.hello_mb, can_read=True, can_send=True, can_manage=True
        )
        MailboxAccess.objects.create(
            user=self.viewer, mailbox=self.hello_mb, can_read=True, can_send=False, can_manage=False
        )

        # Seed verified KM facts + restricted technical doc + archived historical price
        KMArticle.objects.create(
            slug='cardflow-mkt-pitch',
            title='CardFlow Agency Pitch',
            record_type='product_overview',
            product_slug='cardflow',
            summary='Multi-institution ID-card data management.',
            draft_content='CardFlow pitch',
            published_content='CardFlow pitch',
            status='published',
            approval_status='published',
            visibility='company_wide',
            is_verified=True,
        )
        KMArticle.objects.create(
            slug='vps-secrets-infra',
            title='Production Server SSH & Infra Notes',
            record_type='infrastructure',
            product_slug='infrastructure',
            summary='Internal VPS topology.',
            draft_content='SSH notes',
            published_content='SSH notes',
            status='published',
            visibility='restricted',
            is_verified=True,
        )
        KMPricingPlan.objects.create(
            product_slug='cardflow',
            plan_name='Professional',
            price_display='₹749',
            numeric_price=749,
            billing_period='+ ₹4,999 one-time setup',
            is_active=True,
            is_current=True,
            approval_status='approved',
            verified_at=timezone.now(),
        )
        KMPricingPlan.objects.create(
            product_slug='vidyaflow',
            plan_name='Business (Legacy)',
            price_display='₹16,999',
            numeric_price=16999,
            is_active=False,
            is_current=False,
            approval_status='archived',
            discount_notes='Historical superseded rate',
        )
        KMProductFeature.objects.create(
            product_slug='eazeflow',
            name='Windows Offline Execution',
            description='Offline desktop mode for 75/100 tools.',
            availability_status='available_with_limitations',
            limitations='Professional & Premium tiers only.',
            approval_status='approved',
        )
        KMCustomerFAQ.objects.create(
            product_slug='cardflow',
            question='How many assistants per admin?',
            answer='Up to 100 assistants per admin.',
            approval_status='approved',
        )

    def test_granular_role_matrix_and_explicit_deny_precedence(self):
        client = APIClient()

        # Marketing Executive can search marketing KM & pricing, CANNOT see restricted VPS docs, CANNOT modify pricing or access mail settings
        client.force_authenticate(user=self.mkt_exec)
        search_res = client.get('/api/v1/panel/km/search/?q=CardFlow')
        self.assertEqual(search_res.status_code, status.HTTP_200_OK)
        self.assertTrue(search_res.data['has_verified_match'])
        self.assertEqual(len(search_res.data['pricing_matches']), 1)

        restricted_search = client.get('/api/v1/panel/km/search/?q=Production%20Server%20SSH')
        self.assertFalse(restricted_search.data['has_verified_match'])
        self.assertIn('Information not verified', restricted_search.data['unverified_notice'])

        self.assertEqual(
            client.post('/api/v1/panel/km/pricing-plans/', {'product_slug': 'cardflow', 'plan_name': 'Hack', 'price_display': '₹1'}).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(client.get('/api/v1/panel/mail/domain-config/').status_code, status.HTTP_200_OK)
        self.assertEqual(client.patch('/api/v1/panel/mail/domain-config/', {'smtp_port': 2525}).status_code, status.HTTP_403_FORBIDDEN)

        # Mail Administrator has mail.admin, CANNOT view KM!
        client.force_authenticate(user=self.mail_admin)
        self.assertEqual(client.patch('/api/v1/panel/mail/domain-config/', {'smtp_port': 587}).status_code, status.HTTP_200_OK)
        self.assertEqual(client.get('/api/v1/panel/km/pricing-plans/').status_code, status.HTTP_403_FORBIDDEN)

        # Viewer can read assigned mailbox, CANNOT send mail
        client.force_authenticate(user=self.viewer)
        self.assertEqual(client.get('/api/v1/panel/mail/messages/').status_code, status.HTTP_200_OK)
        self.assertEqual(
            client.post('/api/v1/panel/mail/messages/compose/', {
                'mailbox_id': self.hello_mb.id,
                'to': ['x@example.com'],
                'subject': 'Nope',
                'body_text': 'Denied',
                'action': 'send',
            }, format='json').status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Explicit deny overrides grants on Super Admin or Role
        client.force_authenticate(user=self.super_admin)
        custom_role = PanelRole.objects.get(slug='marketing_executive')
        role_upd = client.patch(f'/api/v1/panel/roles/{custom_role.id}/', {
            'allowed_km_products': ['vidyaflow'],
        }, format='json')
        self.assertEqual(role_upd.status_code, status.HTTP_200_OK)

        # Now Marketing Executive scoped to vidyaflow only cannot see CardFlow pricing!
        client.force_authenticate(user=self.mkt_exec)
        scoped_prices = client.get('/api/v1/panel/km/pricing-plans/')
        self.assertEqual(len(scoped_prices.data), 1)  # Only historical or vidyaflow (since cardflow excluded)
        self.assertEqual(scoped_prices.data[0]['product_slug'], 'vidyaflow')

    def test_pricing_approval_archives_old_current_plan(self):
        client = APIClient()
        client.force_authenticate(user=self.super_admin)

        draft = client.post('/api/v1/panel/km/pricing-plans/', {
            'product_slug': 'cardflow',
            'plan_name': 'Professional',
            'price_display': '₹799',
            'numeric_price': 799,
            'billing_period': '+ ₹4,999 setup',
        }, format='json')
        self.assertEqual(draft.status_code, status.HTTP_201_CREATED)
        app = client.post(f'/api/v1/panel/km/pricing-plans/{draft.data["id"]}/approve/', {})
        self.assertEqual(app.status_code, status.HTTP_200_OK)
        # Verify old Professional ₹749 was archived so only 1 current Professional plan exists
        current_pros = KMPricingPlan.objects.filter(product_slug='cardflow', plan_name='Professional', is_current=True)
        self.assertEqual(current_pros.count(), 1)
        self.assertEqual(current_pros.first().price_display, '₹799')

    def test_shared_inbox_workflow_followup_and_internal_notes(self):
        client = APIClient()
        client.force_authenticate(user=self.mkt_exec)

        msg = MailMessage.objects.create(
            mailbox=self.hello_mb,
            folder='inbox',
            direction='inbound',
            message_id='<shared-01@client.com>',
            from_email='buyer@school.in',
            to_recipients=[{'email': 'hello@kdrsoftwares.in'}],
            subject='Need School Software Quote',
            body_text='Please quote VidyaFlow.',
        )
        followup_dt = (timezone.now() + timedelta(days=2)).replace(microsecond=0)
        wf = client.patch(f'/api/v1/panel/mail/messages/{msg.id}/workflow/', {
            'assigned_to_id': self.mkt_exec.id,
            'conversation_status': 'in_progress',
            'priority': 'high',
            'follow_up_at': followup_dt.isoformat(),
        }, format='json')
        self.assertEqual(wf.status_code, status.HTTP_200_OK)
        self.assertEqual(wf.data['conversation_status'], 'in_progress')

        note = client.post(f'/api/v1/panel/mail/messages/{msg.id}/add-note/', {
            'note': 'Checked KM pricing: quote VidyaFlow Starter ₹3,999/yr.',
        }, format='json')
        self.assertEqual(note.status_code, status.HTTP_201_CREATED)
        msg.refresh_from_db()
        self.assertEqual(msg.internal_notes.count(), 1)
        self.assertEqual(msg.priority, 'high')

    def test_contact_csv_compliance_campaign_and_unsubscribe(self):
        client = APIClient()
        client.force_authenticate(user=self.super_admin)

        # 1. CSV Import with duplicate & missing consent check
        csv_payload = (
            'name,email,company,product_interest,consent_status\n'
            'Opted Lead,opted@school.in,Alpha School,vidyaflow,opted_in\n'
            'Enquiry Only,noopt@school.in,Beta School,vidyaflow,not_set\n'
            'Bad Email,notanemail,Corp,cardflow,opted_in\n'
            'Opted Lead Dup,opted@school.in,Alpha School,vidyaflow,opted_in\n'
        )
        imp = client.post('/api/v1/panel/mail/contacts/import-csv/', {'csv_text': csv_payload}, format='json')
        self.assertEqual(imp.status_code, status.HTTP_200_OK)
        self.assertEqual(imp.data['imported'], 2)
        self.assertEqual(imp.data['skipped_duplicates'], 1)
        self.assertEqual(imp.data['invalid_rows'], 1)

        # 2. Marketing Executive creates a campaign; CANNOT send directly without mail.campaigns.send permission
        client.force_authenticate(user=self.mkt_exec)
        camp_res = client.post('/api/v1/panel/mail/campaigns/', {
            'name': 'VidyaFlow Spring Promo',
            'sender_mailbox': self.hello_mb.id,
            'subject': 'Hello {{full_name}} — VidyaFlow',
            'body_text': 'VidyaFlow plans start at ₹3,999/yr.',
            'body_html': '<p>Check <a href="https://kdrsoftwares.in/products/vidyaflow/">VidyaFlow</a> plans.</p>',
            'enable_click_tracking': True,
            'segment_filters': {'product_interest': 'vidyaflow'},
        }, format='json')
        self.assertEqual(camp_res.status_code, status.HTTP_201_CREATED)
        camp_id = camp_res.data['id']

        prev = client.post(f'/api/v1/panel/mail/campaigns/{camp_id}/preview-audience/', {})
        self.assertEqual(prev.data['eligible_count'], 1)
        self.assertEqual(prev.data['unconsented_excluded'], 1)

        # Marketing Exec cannot self-approve via PATCH or launch (requires mail.campaigns.send)
        deny_patch_status = client.patch(f'/api/v1/panel/mail/campaigns/{camp_id}/', {'status': 'approved'}, format='json')
        self.assertEqual(deny_patch_status.status_code, status.HTTP_403_FORBIDDEN)
        deny_launch = client.post(f'/api/v1/panel/mail/campaigns/{camp_id}/launch/', {})
        self.assertEqual(deny_launch.status_code, status.HTTP_403_FORBIDDEN)

        # Super Admin launches campaign -> sends ONLY to opted@school.in with unsubscribe link
        client.force_authenticate(user=self.super_admin)
        django_mail.outbox.clear()
        launch = client.post(f'/api/v1/panel/mail/campaigns/{camp_id}/launch/', {})
        self.assertEqual(launch.status_code, status.HTTP_200_OK)
        self.assertEqual(launch.data['dispatch']['accepted'], 1)
        self.assertEqual(len(django_mail.outbox), 1)
        self.assertEqual(django_mail.outbox[0].to, ['Opted Lead <opted@school.in>'])
        self.assertIn('/api/v1/mail/unsubscribe/', django_mail.outbox[0].body)
        html_alt = django_mail.outbox[0].alternatives[0][0]
        self.assertIn('/api/v1/mail/c/', html_alt)
        self.assertIn('admin.kdrsoftwares.in/api/v1/mail/unsubscribe/', django_mail.outbox[0].body)

        # 3. Recipient clicks unsubscribe -> permanently suppressed & unsubscribed from future campaigns
        recip = MailCampaignRecipient.objects.get(campaign_id=camp_id, email='opted@school.in')
        unsub = self.client.get(f'/api/v1/mail/unsubscribe/{recip.unsubscribe_token}/?format=json')
        self.assertEqual(unsub.status_code, status.HTTP_200_OK)
        self.assertTrue(MailSuppression.objects.filter(email='opted@school.in', is_active=True).exists())
        self.assertEqual(MailContact.objects.get(email='opted@school.in').consent_status, 'unsubscribed')

        # Re-preview audience -> now 0 eligible!
        prev2 = client.post(f'/api/v1/panel/mail/campaigns/{camp_id}/preview-audience/', {})
        self.assertEqual(prev2.data['eligible_count'], 0)

        # 4. Click redirect security: block arbitrary external open redirects and unknown tokens
        bad_token = self.client.get('/api/v1/mail/c/nonexistent-token-123/?u=https://evil.example.com/')
        self.assertEqual(bad_token.status_code, status.HTTP_404_NOT_FOUND)
        bad_redir = self.client.get(f'/api/v1/mail/c/{recip.tracking_token}/?u=https://evil.example.com/phish')
        self.assertEqual(bad_redir.status_code, status.HTTP_400_BAD_REQUEST)
        ok_redir = self.client.get(f'/api/v1/mail/c/{recip.tracking_token}/?u=https://kdrsoftwares.in/vidyaflow')
        self.assertEqual(ok_redir.status_code, status.HTTP_302_FOUND)

        # 5. Mail retention cleanup removes expired Trash items
        from apps.mail.models import MailDomainConfig, MailMessage
        from apps.mail.services import cleanup_expired_mail_retention
        from datetime import timedelta
        from django.utils import timezone

        MailDomainConfig.objects.update_or_create(domain='kdrsoftwares.in', defaults={'retention_trash_days': 7, 'retention_spam_days': 7})
        old_trash = MailMessage.objects.create(
            mailbox=self.hello_mb,
            folder='trash',
            direction='inbound',
            message_id='<old-trash@kdrsoftwares.in>',
            from_email='old@example.com',
            subject='Old Trash',
        )
        MailMessage.objects.filter(id=old_trash.id).update(updated_at=timezone.now() - timedelta(days=10))
        ret_res = cleanup_expired_mail_retention()
        self.assertEqual(ret_res['trash_deleted'], 1)

    def test_km_to_mail_snippets_and_pricing_drift_detection(self):
        client = APIClient()
        client.force_authenticate(user=self.mkt_exec)

        snip = client.get('/api/v1/panel/mail/km-snippets/')
        self.assertEqual(snip.status_code, status.HTTP_200_OK)
        self.assertEqual(len(snip.data['approved_pricing']), 1)
        self.assertEqual(snip.data['approved_pricing'][0]['price_display'], '₹749')

        # Create template containing obsolete ₹16,999 historical price -> drift check catches it!
        EmailTemplate.objects.create(
            template_key='old_quote',
            name='Legacy Quote Template',
            subject='Old Price ₹16,999',
            body_text='Annual fee ₹16,999',
            is_active=True,
        )
        drift = client.get('/api/v1/panel/mail/pricing-drift-check/')
        self.assertTrue(drift.data['has_drift'])
        self.assertEqual(drift.data['warnings'][0]['matched_legacy_price'], '₹16,999')
