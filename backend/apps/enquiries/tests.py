from unittest.mock import patch

from django.core.cache import cache
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase
from .models import Enquiry


class EnquirySubmissionTests(APITestCase):
    def setUp(self):
        cache.clear()

    def test_valid_enquiry_with_attribution(self):
        url = reverse('api-enquiries-create')
        payload = {
            'full_name': 'Rohan Verma',
            'company_name': 'Bright School Indore',
            'phone': '+91 98260 11223',
            'email': 'principal@brightschool.example.in',
            'enquiry_type': 'formflow',
            'preferred_contact_method': 'whatsapp',
            'requirement_context': '650 students',
            'subject': 'FormFlow Demo Request',
            'message': 'Looking for school fee and attendance system demo.',
            'source_page': '/products/formflow',
            'utm_source': 'google',
            'utm_medium': 'organic',
            'engagement_score': 7,
        }
        res = self.client.post(url, payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(res.data['success'])
        lead = Enquiry.objects.get(id=res.data['id'])
        self.assertEqual(lead.enquiry_type, 'formflow')
        self.assertEqual(lead.source_page, '/products/formflow')
        self.assertEqual(lead.engagement_score, 7)

    @patch('apps.enquiries.views.send_mail', side_effect=OSError('Unavailable'))
    def test_notification_failure_preserves_enquiry(self, send):
        with self.assertLogs('apps.enquiries.views', level='ERROR') as log:
            response = self.client.post(reverse('api-enquiries-create'), {
                'full_name': 'Notification Test',
                'email': 'contact@example.org',
                'message': 'Please contact me about pricing.',
                'subject': 'Pricing',
            }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(Enquiry.objects.filter(pk=response.data['id']).exists())
        self.assertFalse(send.call_args.kwargs['fail_silently'])
        self.assertNotIn('contact@example.org', log.output[0])

    def test_duplicate_submission_prevented(self):
        url = reverse('api-enquiries-create')
        payload = {
            'full_name': 'Print Agency',
            'company_name': 'Indore Print Co',
            'phone': '+91 98260 99887',
            'email': 'agency@example.in',
            'enquiry_type': 'officeflow',
            'subject': 'OfficeFlow Quote',
            'message': 'Need quotation for 25 schools ID card season.',
        }
        res1 = self.client.post(url, payload, format='json')
        self.assertEqual(res1.status_code, status.HTTP_201_CREATED)

        res2 = self.client.post(url, payload, format='json')
        self.assertEqual(res2.status_code, status.HTTP_200_OK)
        self.assertTrue(res2.data.get('duplicate_prevented'))
        self.assertEqual(Enquiry.objects.filter(phone='+91 98260 99887').count(), 1)

    def test_honeypot_blocks_bot(self):
        url = reverse('api-enquiries-create')
        payload = {
            'full_name': 'Spam Bot',
            'company_name': 'BotNet',
            'phone': '+91 90000 00000',
            'email': 'bot@example.com',
            'enquiry_type': 'general',
            'subject': 'Cheap SEO links',
            'message': 'Buy backlinks now for instant ranking!',
            'website_url_hp': 'http://spam.example.com',
        }
        res = self.client.post(url, payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Enquiry.objects.filter(full_name='Spam Bot').count(), 0)

    def test_tool_app_dev_and_newsletter_email_duplicate_guard(self):
        url = reverse('api-enquiries-create')

        tool_res = self.client.post(
            url,
            {
                'full_name': 'Karan Joshi',
                'phone': '+91 98111 22334',
                'email': 'karan@printshop.example.in',
                'enquiry_type': 'corelmate',
                'subject': 'CorelMate Lifetime License',
                'message': 'Need CorelMate X8-2024 license activation details.',
            },
            format='json',
        )
        self.assertEqual(tool_res.status_code, status.HTTP_201_CREATED)

        app_res = self.client.post(
            url,
            {
                'full_name': 'Meera Nair',
                'phone': '+91 98222 33445',
                'email': 'meera@school.example.in',
                'enquiry_type': 'app_development',
                'subject': 'Android Companion App Enquiry',
                'message': 'Looking for offline Android verification app development.',
            },
            format='json',
        )
        self.assertEqual(app_res.status_code, status.HTTP_201_CREATED)

        news_payload = {
            'full_name': 'Newsletter Subscriber',
            'phone': '',
            'email': 'sub@agency.example.in',
            'enquiry_type': 'newsletter',
            'subject': 'KDR Product Updates Newsletter',
            'message': 'Subscribed via footer newsletter widget.',
        }
        n1 = self.client.post(url, news_payload, format='json')
        self.assertEqual(n1.status_code, status.HTTP_201_CREATED)

        n2 = self.client.post(url, news_payload, format='json')
        self.assertEqual(n2.status_code, status.HTTP_200_OK)
        self.assertTrue(n2.data.get('duplicate_prevented'))
        self.assertEqual(Enquiry.objects.filter(email='sub@agency.example.in').count(), 1)

    def test_phone_only_and_missing_contact(self):
        url = reverse('api-enquiries-create')
        payload = dict(full_name='Phone Lead', subject='Demo', message='Request callback')
        self.assertEqual(self.client.post(url, payload, format='json').status_code, 400)
        payload.update(phone='9876543210', email='')
        response = self.client.post(url, payload, format='json')
        self.assertEqual(response.status_code, 201)
        self.assertEqual(Enquiry.objects.get(pk=response.data['id']).email, '')

    def test_catalogue_limit_does_not_block_panel_csrf(self):
        import time
        cache.set('throttle_anon_127.0.0.1', [time.time()] * 120, 60)
        self.assertEqual(self.client.get('/api/v1/products/').status_code, 429)
        self.assertEqual(self.client.get('/api/v1/panel/auth/csrf/').status_code, 200)
