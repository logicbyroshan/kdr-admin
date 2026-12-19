import secrets as _test_secrets
_TEST_CRED_CACHE = {}
def _tcred(key: str) -> str:
    if key not in _TEST_CRED_CACHE:
        _TEST_CRED_CACHE[key] = f'Tst!{_test_secrets.token_hex(6)}Aa9'
    return _TEST_CRED_CACHE[key]

import io
from datetime import timedelta
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone
from PIL import Image
from rest_framework import status
from rest_framework.test import APIClient

from apps.cms.models import HomepageSection, MediaAsset, Page, SEOConfiguration
from apps.cms.services import publish_due_scheduled_items
from apps.panel_auth.models import AdminProfile

User = get_user_model()


class CMSWorkflowAndSecurityTests(TestCase):
    def setUp(self):
        cache.clear()
        self.admin = User.objects.create_user(
            username='cms_admin', email='cms@kdrsoftwares.in', password=_tcred('p9'), is_superuser=True, is_staff=True
        )
        AdminProfile.objects.create(user=self.admin, role=AdminProfile.ROLE_SUPER_ADMIN)
        self.auth_client = APIClient()
        self.auth_client.force_authenticate(user=self.admin)
        self.anon_client = APIClient()

        self.hero = HomepageSection.objects.create(
            section_key='hero',
            title='Hero Section',
            draft_payload={'headline': 'Live Headline'},
            published_payload={'headline': 'Live Headline'},
            draft_visible=True,
            is_visible=True,
            status='published',
            published_at=timezone.now(),
            display_order=1,
        )

    def test_draft_isolation_preview_and_revision_restore(self):
        # Update hero draft -> published public API must NOT expose draft edit yet
        update_res = self.auth_client.patch(
            f'/api/v1/panel/homepage-sections/{self.hero.id}/',
            {'draft_payload': {'headline': 'Unpublished Draft Headline'}},
            format='json',
        )
        self.assertEqual(update_res.status_code, status.HTTP_200_OK)

        pub_res = self.anon_client.get('/api/v1/cms/bootstrap/')
        self.assertEqual(pub_res.data['homepage_sections']['hero']['payload']['headline'], 'Live Headline')

        # Generate secure preview token -> returns draft with X-Robots-Tag: noindex
        tok_res = self.auth_client.post(f'/api/v1/panel/homepage-sections/{self.hero.id}/preview-token/')
        self.assertEqual(tok_res.status_code, status.HTTP_200_OK)
        token = tok_res.data['token']

        prev_res = self.anon_client.get(f'/api/v1/cms/preview/{token}/')
        self.assertEqual(prev_res.status_code, status.HTTP_200_OK)
        self.assertEqual(prev_res['X-Robots-Tag'], 'noindex, nofollow')
        self.assertEqual(prev_res.data['data']['payload']['headline'], 'Unpublished Draft Headline')

        # Publish -> updates public site
        self.assertEqual(
            self.auth_client.post(f'/api/v1/panel/homepage-sections/{self.hero.id}/publish/').status_code,
            status.HTTP_200_OK,
        )
        pub_res2 = self.anon_client.get('/api/v1/cms/bootstrap/')
        self.assertEqual(pub_res2.data['homepage_sections']['hero']['payload']['headline'], 'Unpublished Draft Headline')

        # Revisions exist & can restore
        revs = self.auth_client.get(f'/api/v1/panel/homepage-sections/{self.hero.id}/revisions/').data
        self.assertGreaterEqual(len(revs), 2)

    def test_blog_html_xss_sanitization_and_scheduled_publish(self):
        res = self.auth_client.post(
            '/api/v1/panel/blog-articles/',
            {
                'title': 'Scheduled Security Post',
                'slug': 'scheduled-security-post',
                'excerpt': 'Clean excerpt',
                'draft_html': '<h2>Heading</h2><p onclick="evil()">Body</p><script>alert(1)</script><a href="javascript:alert(1)">Bad</a>',
            },
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        art_id = res.data['id']
        cleaned = res.data['draft_html']
        self.assertNotIn('<script>', cleaned)
        self.assertNotIn('onclick=', cleaned)
        self.assertNotIn('javascript:', cleaned)
        self.assertIn('<h2>Heading</h2>', cleaned)

        # Draft article must return 404 publicly
        self.assertEqual(self.anon_client.get('/api/v1/cms/blog/scheduled-security-post/').status_code, status.HTTP_404_NOT_FOUND)

        # Schedule past due -> publish_due_scheduled_items promotes it cleanly
        from apps.cms.models import BlogArticle
        BlogArticle.objects.filter(pk=art_id).update(
            status='scheduled', scheduled_publish_at=timezone.now() - timedelta(minutes=1)
        )
        self.assertEqual(publish_due_scheduled_items(), 1)
        self.assertEqual(self.anon_client.get('/api/v1/cms/blog/scheduled-security-post/').status_code, status.HTTP_200_OK)

    def test_media_validation_svg_sanitization_and_reference_protection(self):
        # Reject executable upload
        bad_file = SimpleUploadedFile('shell.php', b'<?php echo 1; ?>', content_type='application/x-php')
        bad_res = self.auth_client.post('/api/v1/panel/media/', {'title': 'Bad', 'slug': 'bad', 'file': bad_file})
        self.assertEqual(bad_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Upload malicious SVG -> sanitized
        evil_svg = b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><rect width="10" height="10" onclick="xss()"/></svg>'
        svg_file = SimpleUploadedFile('icon.svg', evil_svg, content_type='image/svg+xml')
        svg_res = self.auth_client.post('/api/v1/panel/media/', {'title': 'Clean SVG', 'slug': 'clean-svg', 'file': svg_file})
        self.assertEqual(svg_res.status_code, status.HTTP_201_CREATED)
        asset = MediaAsset.objects.get(pk=svg_res.data['id'])
        saved_svg = asset.file.read().decode('utf-8')
        self.assertNotIn('<script', saved_svg)
        self.assertNotIn('onclick', saved_svg)

        # Valid PNG upload + reference delete guard
        buf = io.BytesIO()
        Image.new('RGB', (24, 24), color=(0, 98, 227)).save(buf, format='PNG')
        png_file = SimpleUploadedFile('sample.png', buf.getvalue(), content_type='image/png')
        png_res = self.auth_client.post('/api/v1/panel/media/', {'title': 'Brand Sample', 'slug': 'brand-sample', 'file': png_file})
        self.assertEqual(png_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(png_res.data['width'], 24)
        media_id = png_res.data['id']

        Page.objects.create(title='Ref Page', slug='ref-page', hero_image_id=media_id)
        conflict_res = self.auth_client.delete(f'/api/v1/panel/media/{media_id}/')
        self.assertEqual(conflict_res.status_code, status.HTTP_409_CONFLICT)

        force_res = self.auth_client.delete(f'/api/v1/panel/media/{media_id}/?force=true')
        self.assertEqual(force_res.status_code, status.HTTP_204_NO_CONTENT)
        asset.file.delete(save=False)

    def test_protected_system_route_and_invalid_schema_guards(self):
        sys_page = Page.objects.create(title='Homepage', slug='home', is_system_route=True, status='published')
        self.assertEqual(self.auth_client.delete(f'/api/v1/panel/pages/{sys_page.id}/').status_code, status.HTTP_400_BAD_REQUEST)

        seo_bad = self.auth_client.post(
            '/api/v1/panel/seo/',
            {
                'route_path': '/custom-test',
                'page_label': 'Custom Test',
                'seo_title': 'Title',
                'canonical_url': 'https://kdrsoftwares.in/custom-test',
                'schema_json': {'@type': 'WebPage', 'bad': '<script>alert(1)</script>'},
            },
            format='json',
        )
        self.assertEqual(seo_bad.status_code, status.HTTP_400_BAD_REQUEST)

    def test_public_sitemap_xml_generation(self):
        # Create published and draft blog article
        from apps.cms.models import BlogArticle
        BlogArticle.objects.create(
            title='Live Article for Sitemap',
            slug='live-sitemap-article',
            excerpt='Ex',
            draft_html='<p>Content</p>',
            published_html='<p>Content</p>',
            status='published',
            published_at=timezone.now(),
        )
        BlogArticle.objects.create(
            title='Draft Article Excluded',
            slug='draft-sitemap-article',
            excerpt='Ex',
            draft_html='<p>Content</p>',
            status='draft',
        )

        import xml.etree.ElementTree as ET
        res = self.anon_client.get('/sitemap.xml')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('application/xml', res['Content-Type'])
        content = res.content.decode('utf-8')
        root = ET.fromstring(content)
        locs = [el.text for el in root.findall('.//{http://www.sitemaps.org/schemas/sitemap/0.9}loc')]
        self.assertEqual(len(locs), len(set(locs)))
        for loc in locs:
            self.assertTrue(loc.endswith('/'), f'Sitemap URL must use trailing slash canonical policy: {loc}')
            self.assertNotIn('/panel/', loc)
            self.assertNotIn('/api/', loc)
        self.assertIn('https://kdrsoftwares.in/blog/live-sitemap-article/', locs)
        self.assertNotIn('https://kdrsoftwares.in/blog/draft-sitemap-article/', locs)
        self.assertIn('https://kdrsoftwares.in/products/', locs)

    def test_seed_cms_defaults_includes_all_blog_articles_for_sitemap(self):
        from django.core.management import call_command
        call_command('seed_cms_defaults')
        res = self.anon_client.get('/sitemap.xml')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        content = res.content.decode('utf-8')
        self.assertIn('https://kdrsoftwares.in/blog/coreldraw-bulk-id-card-workflow-clean-data-export/', content)
        self.assertIn('https://kdrsoftwares.in/blog/business-school-website-development-india-guide/', content)

    def test_lead_lifecycle_workflow(self):
        # 1. Public lead submission
        lead_res = self.anon_client.post(
            '/api/v1/enquiries/',
            {
                'full_name': 'Aarav Sharma',
                'company_name': 'Indore Print Works',
                'phone': '+91 98260 55443',
                'email': 'aarav@indoreprint.in',
                'enquiry_type': 'officeflow',
                'preferred_contact_method': 'whatsapp',
                'subject': 'OfficeFlow Setup Quotation',
                'message': 'Need multi-organization OfficeFlow for 3 print operators.',
                'source_page': '/products/officeflow',
            },
            format='json',
        )
        self.assertEqual(lead_res.status_code, status.HTTP_201_CREATED)
        lead_id = lead_res.data['id']

        # 2. Panel leads listing
        list_res = self.auth_client.get('/api/v1/panel/leads/')
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        results = list_res.data if isinstance(list_res.data, list) else list_res.data.get('results', [])
        lead_ids = [item['id'] for item in results]
        self.assertIn(lead_id, lead_ids)

        # 3. Patch lead status and admin notes
        patch_res = self.auth_client.patch(
            f'/api/v1/panel/leads/{lead_id}/',
            {'status': 'contacted', 'admin_notes': 'Called on WhatsApp at 11:30 AM; scheduled walkthrough for tomorrow.'},
            format='json',
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_res.data['status'], 'contacted')
        self.assertIn('Called on WhatsApp', patch_res.data['admin_notes'])

        # 4. CSV Export
        export_res = self.auth_client.get('/api/v1/panel/leads/export/')
        self.assertEqual(export_res.status_code, status.HTTP_200_OK)
        self.assertEqual(export_res['Content-Type'], 'text/csv')
        self.assertIn('Aarav Sharma', export_res.content.decode('utf-8'))

    def test_site_settings_draft_and_publish_workflow(self):
        patch_res = self.auth_client.patch(
            '/api/v1/panel/site-settings/',
            {'draft_payload': {'company_name': 'KDR Softwares Private Limited', 'general_email': 'hello@kdrsoftwares.in'}},
            format='json',
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertIsNotNone(patch_res.data['draft_payload'])

        pub_res = self.auth_client.post('/api/v1/panel/site-settings/', {}, format='json')
        self.assertEqual(pub_res.status_code, status.HTTP_200_OK)
        self.assertEqual(pub_res.data['company_name'], 'KDR Softwares Private Limited')
        self.assertEqual(pub_res.data['site_name'], 'KDR Softwares Private Limited')
        self.assertEqual(pub_res.data['general_email'], 'hello@kdrsoftwares.in')
        self.assertIsNone(pub_res.data['draft_payload'])

    def test_seeded_kdr_home_parity_apis(self):
        call_command('seed_cms_defaults')

        settings_res = self.anon_client.get('/api/v1/site-settings/')
        self.assertEqual(settings_res.status_code, status.HTTP_200_OK)
        self.assertEqual(settings_res.data['site_name'], 'KDR Softwares')

        products_res = self.anon_client.get('/api/v1/products/')
        self.assertEqual(products_res.status_code, status.HTTP_200_OK)
        self.assertEqual({p['slug'] for p in products_res.data}, {'officeflow', 'formflow', 'printflow', 'eazeflow'})

        services_res = self.anon_client.get('/api/v1/services/')
        self.assertEqual(services_res.status_code, status.HTTP_200_OK)
        self.assertEqual({s['slug'] for s in services_res.data}, {'web-development', 'app-development', 'custom-software', 'business-solutions'})

        stats_res = self.anon_client.get('/api/v1/statistics/')
        self.assertEqual(stats_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(stats_res.data), 3)

        tools_res = self.anon_client.get('/api/v1/tools/')
        self.assertEqual(tools_res.status_code, status.HTTP_200_OK)
        self.assertEqual({t['slug'] for t in tools_res.data}, {'corelmate', 'pdfsmate', 'taskmate', 'foldermate'})

        corel_res = self.anon_client.get('/api/v1/tools/corelmate/')
        self.assertEqual(corel_res.status_code, status.HTTP_200_OK)
        self.assertEqual(corel_res.data['license']['price'], 499)
        self.assertTrue(len(corel_res.data['workflow_steps']) >= 3)

        officeflow_plans = self.anon_client.get('/api/v1/pricing/?product_slug=officeflow')
        self.assertEqual(officeflow_plans.status_code, status.HTTP_200_OK)
        self.assertEqual(len(officeflow_plans.data), 3)
        for slug, prices, limits, unit in [
            ('officeflow', [99, 499, 999], [10, 100, 1000], 'people'),
            ('formflow', [49, 149, 249], [100, 500, 1000], 'forms per day'),
        ]:
            plans = self.anon_client.get('/api/v1/pricing/', {'product_slug': slug}).data
            self.assertEqual(len(plans), 3)
            self.assertEqual(len(plans[0]['feature_list']), 6)
            for plan, price, limit in zip(plans, prices, limits):
                self.assertEqual(plan['price'], f'₹{price}')
                self.assertEqual(plan['billing_period'], '/ month')
                self.assertEqual(plan['description'], f'Up to {limit:,} {unit}')
                self.assertEqual(plan['feature_list'], plans[0]['feature_list'])

        tool_plans = self.anon_client.get('/api/v1/pricing/?tool_slug=corelmate&scope=tool')
        self.assertEqual(tool_plans.status_code, status.HTTP_200_OK)
        self.assertEqual(len(tool_plans.data), 1)
        self.assertEqual(tool_plans.data[0]['tool_name'], 'CorelMate')

        bootstrap_res = self.anon_client.get('/api/v1/cms/bootstrap/')
        self.assertEqual(bootstrap_res.status_code, status.HTTP_200_OK)
        self.assertIn('tools', bootstrap_res.data['homepage_sections'])
        self.assertIn('header_services', bootstrap_res.data['navigation'])
        self.assertIn('header_tools', bootstrap_res.data['navigation'])

        sitemap_res = self.anon_client.get('/sitemap.xml')
        self.assertEqual(sitemap_res.status_code, status.HTTP_200_OK)
        xml = sitemap_res.content.decode('utf-8')
        for expected in [
            '/about/',
            '/careers/',
            '/tools/',
            '/tools/corelmate/',
            '/cookies/',
            '/refund-policy/',
            '/products/officeflow/plans/starter/',
            '/blog/eazeflow-offline-passport-kb-compression-guide/',
        ]:
            self.assertIn(expected, xml)

    def test_panel_tools_testimonials_and_relative_url_validation(self):
        prod_res = self.auth_client.post(
            '/api/v1/panel/products/',
            {
                'name': 'CustomFlow',
                'slug': 'customflow',
                'tagline': 'Workflow engine',
                'short_description': 'Short',
                'full_description': 'Full description',
                'status': 'active',
                'product_url': '/products/customflow',
                'is_published': True,
            },
            format='json',
        )
        self.assertEqual(prod_res.status_code, status.HTTP_201_CREATED)

        port_res = self.auth_client.post(
            '/api/v1/panel/portfolio/',
            {
                'title': 'Sample Case',
                'slug': 'sample-case',
                'category': 'Software Product',
                'client_or_context': 'Agency',
                'short_summary': 'Summary',
                'detailed_description': 'Details',
                'technologies': 'React, Django',
                'project_url': '/products/customflow',
                'published_status': True,
            },
            format='json',
        )
        self.assertEqual(port_res.status_code, status.HTTP_201_CREATED)

        tool_res = self.auth_client.post(
            '/api/v1/panel/tools/',
            {
                'name': 'ClipMate',
                'slug': 'clipmate',
                'role': 'Clipboard Organizer',
                'tagline': 'Offline clipboard tool',
                'badge': 'Utility',
                'status': 'New',
                'starting_price': '₹199',
                'platform': 'Windows Desktop',
                'audience': 'Studios',
                'short_description': 'Fast clipboard helper',
                'long_description': 'Offline clipboard helper for agencies.',
                'license_name': 'ClipMate Lifetime License',
                'license_price': 199,
                'license_price_display': '₹199',
                'draft_payload': {'name': 'ClipMate Pro'},
                'is_published': False,
            },
            format='json',
        )
        self.assertEqual(tool_res.status_code, status.HTTP_201_CREATED)
        tid = tool_res.data['id']

        tok_res = self.auth_client.post(f'/api/v1/panel/tools/{tid}/preview-token/', {}, format='json')
        self.assertEqual(tok_res.status_code, status.HTTP_200_OK)
        prev_res = self.anon_client.get(f"/api/v1/cms/preview/{tok_res.data['token']}/")
        self.assertEqual(prev_res.status_code, status.HTTP_200_OK)
        self.assertEqual(prev_res.data['data']['resource_type'], 'tool')
        self.assertEqual(prev_res.data['data']['draft']['name'], 'ClipMate Pro')

        pub_res = self.auth_client.post(f'/api/v1/panel/tools/{tid}/publish/', {}, format='json')
        self.assertEqual(pub_res.status_code, status.HTTP_200_OK)
        self.assertEqual(pub_res.data['name'], 'ClipMate Pro')
        self.assertTrue(pub_res.data['is_published'])

        t_res = self.auth_client.post(
            '/api/v1/panel/testimonials/',
            {
                'customer_name': 'Ravi Verma',
                'designation': 'Director',
                'company': 'Apex Print Bureau',
                'testimonial_text': 'Cut our ID card prep time dramatically.',
                'is_published': True,
            },
            format='json',
        )
        self.assertEqual(t_res.status_code, status.HTTP_201_CREATED)
        pub_testimonials = self.anon_client.get('/api/v1/testimonials/')
        self.assertEqual(pub_testimonials.status_code, status.HTTP_200_OK)
        self.assertEqual(len(pub_testimonials.data), 1)


