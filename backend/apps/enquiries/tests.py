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
            'enquiry_type': 'vidyaflow',
            'preferred_contact_method': 'whatsapp',
            'requirement_context': '650 students',
            'subject': 'VidyaFlow Demo Request',
            'message': 'Looking for school fee and attendance system demo.',
            'source_page': '/products/vidyaflow',
            'utm_source': 'google',
            'utm_medium': 'organic',
            'engagement_score': 7,
        }
        res = self.client.post(url, payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(res.data['success'])
        lead = Enquiry.objects.get(id=res.data['id'])
        self.assertEqual(lead.enquiry_type, 'vidyaflow')
        self.assertEqual(lead.source_page, '/products/vidyaflow')
        self.assertEqual(lead.engagement_score, 7)

    def test_duplicate_submission_prevented(self):
        url = reverse('api-enquiries-create')
        payload = {
            'full_name': 'Print Agency',
            'company_name': 'Indore Print Co',
            'phone': '+91 98260 99887',
            'email': 'agency@example.in',
            'enquiry_type': 'cardflow',
            'subject': 'CardFlow Quote',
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
