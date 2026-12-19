import secrets as _test_secrets
_TEST_CRED_CACHE = {}
def _tcred(key: str) -> str:
    if key not in _TEST_CRED_CACHE:
        _TEST_CRED_CACHE[key] = f'Tst!{_test_secrets.token_hex(6)}Aa9'
    return _TEST_CRED_CACHE[key]

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.exceptions import PermissionDenied
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from apps.enquiries.models import Enquiry
from apps.panel_auth.models import AdminProfile, AuditLog, PanelSecurityPolicy
from apps.panel_auth.totp import _totp_at, generate_totp_secret

User = get_user_model()


class PanelAuthAndRBACTests(TestCase):
    def setUp(self):
        cache.clear()
        PanelSecurityPolicy.objects.update_or_create(
            pk=1, defaults={'max_failed_attempts': 3, 'lockout_minutes': 15}
        )
        self.super_user = User.objects.create_user(
            username='superadmin', email='super@kdrsoftwares.in', password=_tcred('p1'), is_superuser=True, is_staff=True
        )
        AdminProfile.objects.create(user=self.super_user, role=AdminProfile.ROLE_SUPER_ADMIN)

        self.content_user = User.objects.create_user(
            username='editor1', email='editor@kdrsoftwares.in', password=_tcred('p2')
        )
        AdminProfile.objects.create(user=self.content_user, role=AdminProfile.ROLE_CONTENT_MANAGER)

        self.marketing_user = User.objects.create_user(
            username='marketer1', email='mkt@kdrsoftwares.in', password=_tcred('p3')
        )
        AdminProfile.objects.create(user=self.marketing_user, role=AdminProfile.ROLE_MARKETING_MANAGER)

        self.sales_user = User.objects.create_user(
            username='sales1', email='sales@kdrsoftwares.in', password=_tcred('p4')
        )
        AdminProfile.objects.create(user=self.sales_user, role=AdminProfile.ROLE_SALES_MANAGER)

    def test_unauthenticated_panel_endpoints_denied(self):
        client = APIClient()
        for url in (
            '/api/v1/panel/dashboard/',
            '/api/v1/panel/leads/',
            '/api/v1/panel/users/',
            '/api/v1/panel/audit-logs/',
            '/api/v1/panel/homepage-sections/',
        ):
            res = client.get(url)
            self.assertIn(res.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN))

    def test_public_trusted_clients_rejects_anonymous_post(self):
        client = APIClient()
        res = client.post('/api/v1/trusted-clients/', {'name': 'Evil'}, format='json')
        self.assertEqual(res.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)

    def test_csrf_enforced_for_session_mutations(self):
        client = APIClient(enforce_csrf_checks=True)
        res = client.post(
            '/api/v1/panel/auth/login/',
            {'username': 'superadmin', 'password': _tcred('p1')},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

        csrf_res = client.get('/api/v1/panel/auth/csrf/')
        token = csrf_res.cookies['csrftoken'].value
        login_res = client.post(
            '/api/v1/panel/auth/login/',
            {'username': 'superadmin', 'password': _tcred('p1')},
            format='json',
            HTTP_X_CSRFTOKEN=token,
        )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)

        # Authenticated session mutation WITHOUT rotated CSRF token must be rejected
        no_csrf_mut = client.post(
            '/api/v1/panel/pages/',
            {'title': 'CSRF Check', 'slug': 'csrf-check'},
            format='json',
        )
        self.assertEqual(no_csrf_mut.status_code, status.HTTP_403_FORBIDDEN)

    def test_account_lockout_and_audit_log_immutability(self):
        client = APIClient()
        for _ in range(3):
            res = client.post(
                '/api/v1/panel/auth/login/',
                {'username': 'content_missing_or_wrong', 'password': 'wrong'},
                format='json',
            )
            self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)

        for _ in range(3):
            res = client.post(
                '/api/v1/panel/auth/login/',
                {'username': 'editor1', 'password': 'WrongPassword!' * 2},
                format='json',
            )
        locked_res = client.post(
            '/api/v1/panel/auth/login/',
            {'username': 'editor1', 'password': _tcred('p2')},
            format='json',
        )
        self.assertEqual(locked_res.status_code, status.HTTP_423_LOCKED)

        log = AuditLog.objects.first()
        self.assertIsNotNone(log)
        self.assertNotIn('WrongPassword', str(log.summary))
        with self.assertRaises(PermissionDenied):
            log.summary = 'tampered'
            log.save()
        with self.assertRaises(PermissionDenied):
            log.delete()

    def test_totp_mfa_login_flow(self):
        secret = generate_totp_secret()
        profile = self.super_user.panel_profile
        profile.mfa_secret = secret
        profile.mfa_enabled = True
        profile.save()

        client = APIClient()
        step1 = client.post(
            '/api/v1/panel/auth/login/',
            {'username': 'superadmin', 'password': _tcred('p1')},
            format='json',
        )
        self.assertEqual(step1.status_code, status.HTTP_202_ACCEPTED)
        self.assertTrue(step1.data.get('mfa_required'))

        import time
        otp = _totp_at(secret, int(time.time()) // 30)
        step2 = client.post(
            '/api/v1/panel/auth/login/',
            {'username': 'superadmin', 'password': _tcred('p1'), 'otp_code': otp},
            format='json',
        )
        self.assertEqual(step2.status_code, status.HTTP_200_OK)

    def test_rbac_role_isolation_and_csv_formula_escaping(self):
        Enquiry.objects.create(
            full_name='=cmd|calc',
            company_name='+EvilOrg',
            email='lead@example.com',
            phone='+91 9876543210',
            subject='Test Lead',
            message='Interested in OfficeFlow',
        )

        # Sales manager CAN access leads & export CSV, CANNOT edit pages or manage users
        sales_client = APIClient()
        sales_client.force_authenticate(user=self.sales_user)
        self.assertEqual(sales_client.get('/api/v1/panel/leads/').status_code, status.HTTP_200_OK)
        export_res = sales_client.get('/api/v1/panel/leads/export/')
        self.assertEqual(export_res.status_code, status.HTTP_200_OK)
        body_text = export_res.content.decode('utf-8')
        self.assertIn("'=cmd|calc", body_text)
        self.assertIn("'+EvilOrg", body_text)
        self.assertEqual(sales_client.get('/api/v1/panel/pages/').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(sales_client.get('/api/v1/panel/users/').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(sales_client.get('/api/v1/panel/audit-logs/').status_code, status.HTTP_403_FORBIDDEN)

        # Content manager CAN view/create pages & SEO, CANNOT access leads or privilege escalation
        content_client = APIClient()
        content_client.force_authenticate(user=self.content_user)
        self.assertEqual(content_client.get('/api/v1/panel/pages/').status_code, status.HTTP_200_OK)
        self.assertEqual(content_client.get('/api/v1/panel/leads/').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(
            content_client.patch(f'/api/v1/panel/users/{self.content_user.id}/', {'role': 'super_admin'}, format='json').status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Marketing manager CAN manage conversion widgets & SEO, CANNOT access leads or users
        mkt_client = APIClient()
        mkt_client.force_authenticate(user=self.marketing_user)
        self.assertEqual(mkt_client.get('/api/v1/panel/conversion-widgets/').status_code, status.HTTP_200_OK)
        self.assertEqual(mkt_client.get('/api/v1/panel/leads/').status_code, status.HTTP_403_FORBIDDEN)

    def test_delegated_user_manager_cannot_escalate_to_super_admin(self):
        self.content_user.panel_profile.extra_capabilities = ['users.manage', 'roles.manage']
        self.content_user.panel_profile.save(update_fields=['extra_capabilities'])
        delegated = APIClient()
        delegated.force_authenticate(user=self.content_user)

        # Cannot create a super_admin user
        create_res = delegated.post('/api/v1/panel/users/', {
            'username': 'rogue_super',
            'email': 'rogue@kdrsoftwares.in',
            'password': 'Str0ng!Password#99',
            'role': 'super_admin',
        }, format='json')
        self.assertEqual(create_res.status_code, status.HTTP_403_FORBIDDEN)

        # Cannot modify or reset super_user
        reset_res = delegated.post(f'/api/v1/panel/users/{self.super_user.id}/reset-password/', {
            'new_password': _tcred('pw_other'),
        }, format='json')
        self.assertEqual(reset_res.status_code, status.HTTP_403_FORBIDDEN)

    def test_weak_password_returns_400_and_custom_role_self_demotion_blocked(self):
        from django.contrib.auth.tokens import default_token_generator
        from django.utils.encoding import force_bytes
        from django.utils.http import urlsafe_base64_encode
        from apps.panel_auth.models import PanelRole

        client = APIClient()
        uid = urlsafe_base64_encode(force_bytes(self.content_user.pk))
        token = default_token_generator.make_token(self.content_user)
        weak_confirm = client.post('/api/v1/panel/auth/password-reset-confirm/', {
            'uid': uid,
            'token': token,
            'new_password': '123',
        }, format='json')
        self.assertEqual(weak_confirm.status_code, status.HTTP_400_BAD_REQUEST)

        super_client = APIClient()
        super_client.force_authenticate(user=self.super_user)
        weak_admin_reset = super_client.post(f'/api/v1/panel/users/{self.content_user.id}/reset-password/', {
            'new_password': '123',
        }, format='json')
        self.assertEqual(weak_admin_reset.status_code, status.HTTP_400_BAD_REQUEST)

        viewer_role, _ = PanelRole.objects.get_or_create(
            slug='custom_viewer_test',
            defaults={'name': 'Custom Viewer', 'capabilities': ['dashboard.view'], 'data_scope': 'own'},
        )
        demote_res = super_client.patch(f'/api/v1/panel/users/{self.super_user.id}/', {
            'custom_role': viewer_role.id,
        }, format='json')
        self.assertEqual(demote_res.status_code, status.HTTP_400_BAD_REQUEST)

