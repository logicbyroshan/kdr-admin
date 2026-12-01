from datetime import timedelta
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from django.core.management import call_command

from apps.km.models import (
    KMAIConfig,
    KMAnswerTemplate,
    KMArticle,
    KMCollection,
    KMConflictRecord,
    KMConversation,
    KMConversationMessage,
    KMDocument,
    KMFavorite,
    KMKnowledgeChunk,
    KMMessageFeedback,
    KMPredefinedQA,
    KMPricingPlan,
    KMReadingHistory,
    KMRelationship,
    KMRevision,
    KMUnansweredQuery,
)
from apps.km.eval_suite import run_km_evaluation
from apps.km.rag_engine import extract_html_to_markdown, rebuild_km_index
from apps.panel_auth.models import AdminProfile, AuditLog

User = get_user_model()


class KMPlatformTests(TestCase):
    def setUp(self):
        cache.clear()
        self.admin = User.objects.create_user(
            username='km_admin',
            email='km_admin@kdrsoftwares.in',
            password='Str0ng!Password#9',
            is_superuser=True,
            is_staff=True,
        )
        AdminProfile.objects.create(user=self.admin, role=AdminProfile.ROLE_SUPER_ADMIN)

        self.writer = User.objects.create_user(
            username='km_writer',
            email='km_writer@kdrsoftwares.in',
            password='Writer!Password#9',
            is_staff=True,
        )
        AdminProfile.objects.create(user=self.writer, role=AdminProfile.ROLE_CONTENT_MANAGER)

        self.auth_client = APIClient()
        self.auth_client.force_authenticate(user=self.admin)

        self.writer_client = APIClient()
        self.writer_client.force_authenticate(user=self.writer)

        self.anon_client = APIClient()

        # Seed initial collection
        self.collection = KMCollection.objects.create(
            name='Engineering & Architecture',
            slug='engineering-architecture',
            description='System designs and technical specifications.',
            icon='Layers',
            display_order=1,
        )

    def test_collection_crud_and_tree(self):
        res = self.auth_client.post(
            '/api/v1/panel/km/collections/',
            {
                'name': 'API Reference',
                'slug': 'api-reference',
                'description': 'Endpoints, headers, and schemas.',
                'icon': 'Code',
                'parent': self.collection.id,
                'display_order': 2,
            },
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        sub_id = res.data['id']

        tree_res = self.auth_client.get('/api/v1/panel/km/collections/tree/')
        self.assertEqual(tree_res.status_code, status.HTTP_200_OK)
        self.assertTrue(len(tree_res.data) >= 1)

    def test_article_lifecycle_draft_publish_and_revisions(self):
        # 1. Create Article Draft
        create_res = self.auth_client.post(
            '/api/v1/panel/km/articles/',
            {
                'title': 'CardFlow Multi-Tenant Architecture',
                'slug': 'cardflow-multi-tenant-architecture',
                'summary': 'Detailed specification of organization isolation.',
                'record_type': 'architecture',
                'product_slug': 'cardflow',
                'collection': self.collection.id,
                'status': 'draft',
                'tags': ['cardflow', 'multi-tenant', 'postgres'],
                'draft_content': '# CardFlow Architecture\n\nOrganization isolation via organization_id.',
                'change_summary': 'Initial architectural spec draft',
            },
            format='json',
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        art_id = create_res.data['id']
        self.assertEqual(create_res.data['status'], 'draft')
        self.assertEqual(create_res.data['version'], 1)

        # 2. Update Draft
        update_res = self.auth_client.patch(
            f'/api/v1/panel/km/articles/{art_id}/',
            {
                'draft_content': '# CardFlow Architecture v2\n\nAdded schema migration steps.',
                'change_summary': 'Updated architecture with migration steps',
            },
            format='json',
        )
        self.assertEqual(update_res.status_code, status.HTTP_200_OK)
        self.assertEqual(update_res.data['version'], 2)

        # 3. Publish Article
        pub_res = self.auth_client.post(f'/api/v1/panel/km/articles/{art_id}/publish/')
        self.assertEqual(pub_res.status_code, status.HTTP_200_OK)
        self.assertEqual(pub_res.data['status'], 'published')

        article = KMArticle.objects.get(id=art_id)
        self.assertEqual(article.status, 'published')
        self.assertIn('Added schema migration steps', article.published_content)

        # 4. Compare revisions
        comp_res = self.auth_client.get(f'/api/v1/panel/km/articles/{art_id}/compare_revisions/?v1=1&v2=2')
        self.assertEqual(comp_res.status_code, status.HTTP_200_OK)
        self.assertIn('v1', comp_res.data)
        self.assertIn('v2', comp_res.data)

        # 5. Restore revision v1
        rev1 = KMRevision.objects.filter(article_id=art_id, version=1).first()
        restore_res = self.auth_client.post(
            f'/api/v1/panel/km/articles/{art_id}/restore_revision/',
            {'revision_id': rev1.id},
            format='json',
        )
        self.assertEqual(restore_res.status_code, status.HTTP_200_OK)
        restored_article = KMArticle.objects.get(id=art_id)
        self.assertIn('Organization isolation via organization_id', restored_article.draft_content)

    def test_semantic_relationships(self):
        art1 = KMArticle.objects.create(
            title='CardFlow Backend API',
            slug='cardflow-backend-api',
            record_type='api_ref',
            product_slug='cardflow',
            draft_content='Endpoints for card processing',
        )
        art2 = KMArticle.objects.create(
            title='CardFlow Database Schema',
            slug='cardflow-db-schema',
            record_type='db_model',
            product_slug='cardflow',
            draft_content='PostgreSQL schema models',
        )

        rel_res = self.auth_client.post(
            '/api/v1/panel/km/relationships/',
            {
                'source_article': art1.id,
                'target_article': art2.id,
                'relationship_type': 'depends_on',
                'notes': 'API endpoints depend on schema models',
            },
            format='json',
        )
        self.assertEqual(rel_res.status_code, status.HTTP_201_CREATED)

        get_res = self.auth_client.get(f'/api/v1/panel/km/relationships/?article_id={art1.id}')
        self.assertEqual(get_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(get_res.data), 1)
        self.assertEqual(get_res.data[0]['relationship_type'], 'depends_on')

    def test_document_upload_and_extraction(self):
        sample_txt = b'# Nginx Configuration Guidelines\nworker_processes auto;\nevents { worker_connections 1024; }'
        uploaded = SimpleUploadedFile('nginx_guide.txt', sample_txt, content_type='text/plain')

        res = self.auth_client.post(
            '/api/v1/panel/km/documents/',
            {
                'title': 'Nginx Reverse Proxy Config',
                'file': uploaded,
                'visibility': 'company_wide',
            },
            format='multipart',
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        doc_id = res.data['id']
        doc = KMDocument.objects.get(id=doc_id)
        self.assertIn('worker_processes auto', doc.extracted_text)

    def test_verification_and_review_schedule(self):
        art = KMArticle.objects.create(
            title='Production Backup SOP',
            slug='production-backup-sop',
            record_type='sop',
            status='published',
            is_verified=False,
        )

        ver_res = self.auth_client.post(
            f'/api/v1/panel/km/articles/{art.id}/verify/',
            {'next_review_days': 60},
            format='json',
        )
        self.assertEqual(ver_res.status_code, status.HTTP_200_OK)
        self.assertTrue(ver_res.data['is_verified'])

        art.refresh_from_db()
        self.assertTrue(art.is_verified)
        self.assertIsNotNone(art.verified_at)
        self.assertIsNotNone(art.next_review_at)

    def test_global_search_and_permission_isolation(self):
        # 1. Company wide article
        KMArticle.objects.create(
            title='VidyaFlow Attendance System',
            slug='vidyaflow-attendance-system',
            record_type='tech_doc',
            product_slug='vidyaflow',
            draft_content='Automated SMS dispatch on absence',
            visibility='company_wide',
            status='published',
        )

        # 2. Restricted article
        KMArticle.objects.create(
            title='Production Cloudflare Secrets and Firewall Topology',
            slug='cloudflare-firewall-topology',
            record_type='infrastructure',
            product_slug='infrastructure',
            draft_content='Internal API origin rules and DDoS mitigations',
            visibility='restricted',
            status='published',
        )

        # Search as Super Admin (has km.restricted capability)
        admin_search = self.auth_client.get('/api/v1/panel/km/search/?q=Firewall')
        self.assertEqual(admin_search.status_code, status.HTTP_200_OK)
        self.assertEqual(admin_search.data['total'], 1)

        # Search as Content Writer (does NOT have km.restricted capability)
        writer_search = self.writer_client.get('/api/v1/panel/km/search/?q=Firewall')
        self.assertEqual(writer_search.status_code, status.HTTP_200_OK)
        self.assertEqual(writer_search.data['total'], 0)  # Restricted article NOT exposed!

    def test_dashboard_metrics(self):
        res = self.auth_client.get('/api/v1/panel/km/dashboard/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('total_articles', res.data)
        self.assertIn('published_count', res.data)
        self.assertIn('by_record_type', res.data)
        self.assertIn('needs_attention', res.data)
        self.assertIn('total_chunks_indexed', res.data)

    def test_seeded_rag_assistant_product_comparisons_accuracy_and_conversations(self):
        """
        Covers Section 14 Acceptance Criteria:
        - Idempotent seeding populates KDR ecosystem & chunks
        - Product & cross-product retrieval (CardFlow vs PrintFlow, VidyaFlow comparison table)
        - Multi-turn pronoun resolution & mid-chat context switching
        - Current vs historical pricing separation & honest no-match refusal
        - Streaming SSE & Regenerate
        - Conversation isolation, rename, pin, search, and feedback
        """
        call_command('seed_km')
        first_chunk_count = KMKnowledgeChunk.objects.count()
        self.assertGreater(first_chunk_count, 30)

        # Idempotent re-seed must not duplicate knowledge records or chunks
        call_command('seed_km')
        self.assertEqual(KMKnowledgeChunk.objects.count(), first_chunk_count)

        # Dynamic starter suggestions generated from real seeded DB
        sug_res = self.auth_client.get('/api/v1/panel/km/suggestions/?product_slug=all')
        self.assertEqual(sug_res.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(len(sug_res.data['suggestions']), 4)

        # 1. Multi-turn conversation with pronoun follow-up ("What is CardFlow?" -> "What are its pricing plans?")
        conv_res = self.auth_client.post('/api/v1/panel/km/conversations/', {
            'product_context': 'cardflow',
        }, format='json')
        self.assertEqual(conv_res.status_code, status.HTTP_201_CREATED)
        conv_id = conv_res.data['id']

        ask1 = self.auth_client.post(f'/api/v1/panel/km/conversations/{conv_id}/ask/', {
            'question': 'What is CardFlow and what are its user roles?',
            'product_context': 'cardflow',
        }, format='json')
        self.assertEqual(ask1.status_code, status.HTTP_201_CREATED)
        ans1 = ask1.data['message']['content']
        self.assertIn('CardFlow', ans1)
        self.assertIn('Owner', ans1)
        self.assertIn('Admin', ans1)
        self.assertIn('Assistant', ans1)
        self.assertGreater(len(ask1.data['message']['sources']), 0)

        # Pronoun follow-up under 'all' context resolves back to active_topic_product='cardflow'
        ask2 = self.auth_client.post(f'/api/v1/panel/km/conversations/{conv_id}/ask/', {
            'question': 'What are its current pricing plans?',
            'product_context': 'all',
        }, format='json')
        self.assertEqual(ask2.status_code, status.HTTP_201_CREATED)
        ans2 = ask2.data['message']['content']
        self.assertIn('₹499', ans2)
        self.assertIn('₹749', ans2)
        self.assertIn('₹999', ans2)

        # 2. Cross-product comparison (CardFlow vs PrintFlow) preserves conversation history
        ask3 = self.auth_client.post(f'/api/v1/panel/km/conversations/{conv_id}/ask/', {
            'question': 'What is the difference between CardFlow and PrintFlow?',
            'product_context': 'all',
        }, format='json')
        self.assertEqual(ask3.status_code, status.HTTP_201_CREATED)
        ans3 = ask3.data['message']['content']
        self.assertIn('CardFlow', ans3)
        self.assertIn('PrintFlow', ans3)
        self.assertIn('| Dimension | CardFlow | PrintFlow |', ans3)

        # 3. VidyaFlow comparison table must quote CURRENT pricing (₹3,999/₹6,999/₹9,999), NOT historical ₹16,999
        ask_vf = self.auth_client.post(f'/api/v1/panel/km/conversations/{conv_id}/ask/', {
            'question': 'Compare VidyaFlow plans.',
            'product_context': 'vidyaflow',
        }, format='json')
        self.assertEqual(ask_vf.status_code, status.HTTP_201_CREATED)
        ans_vf = ask_vf.data['message']['content']
        self.assertIn('₹3,999', ans_vf)
        self.assertIn('₹6,999', ans_vf)
        self.assertIn('₹9,999', ans_vf)
        self.assertNotIn('₹16,999', ans_vf)

        # 4. Out-of-scope / Missing knowledge must refuse cleanly and log KMUnansweredQuery
        ask_missing = self.auth_client.post(f'/api/v1/panel/km/conversations/{conv_id}/ask/', {
            'question': 'Does KDR sell Quantum Blockchain Toothbrushes?',
            'product_context': 'all',
        }, format='json')
        self.assertEqual(ask_missing.status_code, status.HTTP_201_CREATED)
        self.assertEqual(ask_missing.data['message']['confidence_status'], 'no_match')
        self.assertIn('did not find an approved record', ask_missing.data['message']['content'])
        self.assertTrue(KMUnansweredQuery.objects.filter(question__icontains='Quantum Blockchain').exists())

        # 5. SSE Streaming mode & Regenerate
        stream_resp = self.auth_client.post(f'/api/v1/panel/km/conversations/{conv_id}/ask/', {
            'question': 'What features are included in EazeFlow Premium?',
            'product_context': 'eazeflow',
            'stream': True,
        }, format='json')
        self.assertEqual(stream_resp.status_code, status.HTTP_200_OK)
        self.assertIn('text/event-stream', stream_resp['Content-Type'])
        raw_stream = b''.join(stream_resp.streaming_content).decode('utf-8')
        self.assertIn('₹149', raw_stream)
        self.assertIn('"type": "done"', raw_stream)

        regen_res = self.auth_client.post(f'/api/v1/panel/km/conversations/{conv_id}/regenerate/', {
            'product_context': 'eazeflow',
        }, format='json')
        self.assertEqual(regen_res.status_code, status.HTTP_200_OK)
        self.assertIn('₹149', regen_res.data['message']['content'])

        # 6. Rolling conversation summary generated once conversation > 6 messages
        conv_obj = KMConversation.objects.get(id=conv_id)
        self.assertTrue(len(conv_obj.conversation_summary) > 10)

        # 7. Rename, Pin, Search, and Feedback + User Isolation
        patch_conv = self.auth_client.patch(f'/api/v1/panel/km/conversations/{conv_id}/', {
            'title': 'Product Discovery Session',
            'is_pinned': True,
        }, format='json')
        self.assertEqual(patch_conv.status_code, status.HTTP_200_OK)
        self.assertTrue(patch_conv.data['is_pinned'])

        search_conv = self.auth_client.get('/api/v1/panel/km/conversations/?q=Discovery')
        self.assertEqual(len(search_conv.data), 1)

        last_msg_id = regen_res.data['message']['id']
        fb_res = self.auth_client.post(f'/api/v1/panel/km/messages/{last_msg_id}/feedback/', {
            'rating': 'helpful',
            'comment': 'Very accurate comparison.',
        }, format='json')
        self.assertEqual(fb_res.status_code, status.HTTP_201_CREATED)

        # Writer user cannot view or delete Admin's conversation
        other_view = self.writer_client.get(f'/api/v1/panel/km/conversations/{conv_id}/')
        self.assertEqual(other_view.status_code, status.HTTP_404_NOT_FOUND)

    def test_document_upload_review_approval_and_rbac_restrictions(self):
        """
        Tests:
        - Normal Viewer user can chat in Assistant, CANNOT access admin AI config or publish knowledge
        - Uploaded documents stay unindexed (in_review) until reviewed & approved into a KMArticle
        """
        viewer = User.objects.create_user(
            username='km_viewer', email='viewer@kdrsoftwares.in', password='Viewer!Password#9'
        )
        AdminProfile.objects.create(user=viewer, role=AdminProfile.ROLE_VIEWER)
        viewer_client = APIClient()
        viewer_client.force_authenticate(user=viewer)

        # Viewer denied admin operations
        self.assertEqual(
            viewer_client.patch('/api/v1/panel/km/ai-config/', {'temperature': 0.5}, format='json').status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            viewer_client.post('/api/v1/panel/km/reindex/').status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            viewer_client.post('/api/v1/panel/km/articles/', {'title': 'Hack'}, format='json').status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Admin uploads a new TXT guide -> extracted for preview -> staged unapproved
        doc_bytes = b'# CardFlow Offline Dongle Policy\nCardFlow License Dongle Code: ZETA-9910 only on Business Tier.'
        uploaded = SimpleUploadedFile('dongle_policy.txt', doc_bytes, content_type='text/plain')

        prev_res = self.auth_client.post('/api/v1/panel/km/documents/extract-preview/', {'file': uploaded}, format='multipart')
        self.assertEqual(prev_res.status_code, status.HTTP_200_OK)
        self.assertIn('ZETA-9910', prev_res.data['extracted_text'])

        uploaded.seek(0)
        stage_res = self.auth_client.post('/api/v1/panel/km/documents/', {
            'title': 'CardFlow Dongle Guide',
            'file': uploaded,
            'product_slug': 'cardflow',
            'visibility': 'company_wide',
        }, format='multipart')
        self.assertEqual(stage_res.status_code, status.HTTP_201_CREATED)
        doc_id = stage_res.data['id']
        # Unreviewed document MUST remain in_review and NOT indexed into RAG yet!
        self.assertEqual(stage_res.data['approval_status'], 'in_review')
        self.assertFalse(KMKnowledgeChunk.objects.filter(content__icontains='ZETA-9910').exists())

        # Admin reviews & explicitly approves into published KMArticle
        approve_res = self.auth_client.post(f'/api/v1/panel/km/documents/{doc_id}/approve-to-article/', {
            'title': 'CardFlow Hardware Dongle License Policy',
            'product_slug': 'cardflow',
            'record_type': 'tech_doc',
            'content': prev_res.data['extracted_text'],
        }, format='json')
        self.assertEqual(approve_res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(KMKnowledgeChunk.objects.filter(content__icontains='ZETA-9910').exists())

        # Now Viewer asks Assistant and immediately receives grounded answer from newly approved guide
        v_conv = viewer_client.post('/api/v1/panel/km/conversations/', {'product_context': 'cardflow'}, format='json')
        self.assertEqual(v_conv.status_code, status.HTTP_201_CREATED)
        v_ask = viewer_client.post(f'/api/v1/panel/km/conversations/{v_conv.data["id"]}/ask/', {
            'question': 'What is the CardFlow License Dongle Code?',
            'product_context': 'cardflow',
        }, format='json')
        self.assertEqual(v_ask.status_code, status.HTTP_201_CREATED)
        self.assertIn('ZETA-9910', v_ask.data['message']['content'])

        # SSRF protection on AI Configuration endpoint
        ssrf_res = self.auth_client.patch('/api/v1/panel/km/ai-config/', {
            'provider': 'openai',
            'api_endpoint': 'http://127.0.0.1:8025/internal',
        }, format='json')
        self.assertEqual(ssrf_res.status_code, status.HTTP_400_BAD_REQUEST)
        meta_res = self.auth_client.patch('/api/v1/panel/km/ai-config/', {
            'provider': 'gemini',
            'api_endpoint': 'https://169.254.169.254/latest/meta-data/',
        }, format='json')
        self.assertEqual(meta_res.status_code, status.HTTP_400_BAD_REQUEST)


class KMIntelligenceRegressionTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command('seed_km')
        call_command('seed_marketing_km')
        call_command('seed_km_intelligence')

    def setUp(self):
        cache.clear()
        self.admin = User.objects.create_user(
            username='intel_admin',
            email='intel_admin@kdrsoftwares.in',
            password='Str0ng!Password#9',
            is_superuser=True,
            is_staff=True,
        )
        AdminProfile.objects.create(user=self.admin, role=AdminProfile.ROLE_SUPER_ADMIN)

        self.viewer = User.objects.create_user(
            username='intel_viewer',
            email='intel_viewer@kdrsoftwares.in',
            password='Viewer!Password#9',
        )
        AdminProfile.objects.create(user=self.viewer, role=AdminProfile.ROLE_VIEWER)

        self.admin_client = APIClient()
        self.admin_client.force_authenticate(user=self.admin)

        self.viewer_client = APIClient()
        self.viewer_client.force_authenticate(user=self.viewer)

    def test_seeded_intelligence_artifacts_counts_and_conflicts(self):
        self.assertGreaterEqual(KMAnswerTemplate.objects.filter(is_active=True).count(), 7)
        self.assertGreaterEqual(KMPredefinedQA.objects.filter(approval_status='approved').count(), 65)
        self.assertGreaterEqual(KMConflictRecord.objects.filter(status='open').count(), 5)
        self.assertTrue(
            KMConflictRecord.objects.filter(
                product_slug='cardflow',
                conflict_type='limit_mismatch',
                status='open',
            ).exists()
        )

    def test_15_category_evaluation_suite_passes_zero_hallucinations(self):
        report = run_km_evaluation(actor_user=self.admin)
        self.assertEqual(report['categories_covered'], 15)
        self.assertGreaterEqual(report['total_cases'], 28)
        self.assertEqual(
            report['hallucination_rate'],
            0.0,
            f"Unexpected hallucinations: {[r for r in report['results'] if r['hallucination_violations']]}",
        )
        failed = [r for r in report['results'] if not r['passed']]
        self.assertGreaterEqual(
            report['answer_correctness_rate'],
            0.95,
            f'Failed evaluation cases: {failed}',
        )
        self.assertEqual(report['citation_correctness_rate'], 1.0)

    def test_definition_of_done_conversations_hinglish_typos_and_escalation(self):
        conv_res = self.admin_client.post('/api/v1/panel/km/conversations/', {'product_context': 'all'}, format='json')
        self.assertEqual(conv_res.status_code, status.HTTP_201_CREATED)
        cid = conv_res.data['id']

        # CardFlow vs Excel objection
        r1 = self.admin_client.post(f'/api/v1/panel/km/conversations/{cid}/ask/', {
            'question': 'CardFlow is just like Excel / Google Sheets, why pay?',
            'product_context': 'cardflow',
        }, format='json')
        self.assertEqual(r1.status_code, status.HTTP_201_CREATED)
        self.assertEqual(r1.data['message']['intent'], 'objection')
        self.assertIn('Biometric Photo QA', r1.data['message']['content'])

        # Hinglish pricing query
        r2 = self.admin_client.post(f'/api/v1/panel/km/conversations/{cid}/ask/', {
            'question': 'CardFlow ka price aur setup charge kitna hai?',
            'product_context': 'all',
        }, format='json')
        self.assertEqual(r2.status_code, status.HTTP_201_CREATED)
        self.assertIn('4,999', r2.data['message']['content'])
        self.assertGreaterEqual(r2.data['message']['confidence_score'], 0.6)

        # Typo tolerance + conflict notice transparency
        r3 = self.admin_client.post(f'/api/v1/panel/km/conversations/{cid}/ask/', {
            'question': 'Cardflw table field limits?',
            'product_context': 'all',
        }, format='json')
        self.assertEqual(r3.status_code, status.HTTP_201_CREATED)
        self.assertIn('20', r3.data['message']['content'])
        self.assertIn('30', r3.data['message']['content'])

        # Out-of-scope escalation
        r4 = self.admin_client.post(f'/api/v1/panel/km/conversations/{cid}/ask/', {
            'question': 'What does KDR charge for Lunar Mining Robot Firmware?',
            'product_context': 'all',
        }, format='json')
        self.assertEqual(r4.status_code, status.HTTP_201_CREATED)
        self.assertTrue(r4.data['message']['escalated'])
        self.assertIn('Escalation', r4.data['message']['content'])

    def test_ingestion_conflict_detection_ssrf_guard_and_gap_approval_gate(self):
        # HTML extraction preserves headings & tables
        title, md = extract_html_to_markdown(
            '<html><head><title>Pricing Test</title></head><body><h1>CardFlow</h1><table><tr><th>Plan</th><th>Price</th></tr><tr><td>Starter</td><td>499</td></tr></table></body></html>'
        )
        self.assertEqual(title, 'Pricing Test')
        self.assertIn('# CardFlow', md)
        self.assertIn('| Starter | 499 |', md)

        # URL ingestion SSRF blocks loopback & metadata IPs
        ssrf = self.admin_client.post('/api/v1/panel/km/documents/ingest-url/', {
            'url': 'http://127.0.0.1:8000/secret',
            'product_slug': 'cardflow',
        }, format='json')
        self.assertEqual(ssrf.status_code, status.HTTP_400_BAD_REQUEST)

        # Uploading a doc with conflicting unverified INR pricing flags a conflict record
        conflicting_txt = SimpleUploadedFile(
            'bad_pricing.txt',
            '# VidyaFlow Special Price\nVidyaFlow Starter price is ₹12,500 per year setup.'.encode('utf-8'),
            content_type='text/plain',
        )
        prev = self.admin_client.post('/api/v1/panel/km/documents/extract-preview/', {
            'file': conflicting_txt,
            'product_slug': 'vidyaflow',
        }, format='multipart')
        self.assertEqual(prev.status_code, status.HTTP_200_OK)
        self.assertTrue(any(c['type'] == 'pricing_mismatch' for c in prev.data['conflicts_detected']))

        # Gap -> Draft QA MUST enter as draft (unapproved) until explicit admin approval
        gap = KMUnansweredQuery.objects.create(
            question='Does VidyaFlow support Marathi challan export?',
            product_context='vidyaflow',
            status='open',
        )
        draft_res = self.admin_client.post(f'/api/v1/panel/km/gaps/{gap.id}/draft-qa/', {
            'short_answer': 'Draft pending Marathi challan check.',
            'detailed_answer': 'Need Engineering confirmation before approving.',
        }, format='json')
        self.assertEqual(draft_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(draft_res.data['approval_status'], 'draft')
        self.assertFalse(draft_res.data['is_verified'])

        # Viewer denied approval endpoint
        self.assertEqual(
            self.viewer_client.post(f"/api/v1/panel/km/qa-bank/{draft_res.data['id']}/approve/").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        # Admin approves cleanly
        app_res = self.admin_client.post(f"/api/v1/panel/km/qa-bank/{draft_res.data['id']}/approve/")
        self.assertEqual(app_res.status_code, status.HTTP_200_OK)
        self.assertEqual(app_res.data['approval_status'], 'approved')
        self.assertTrue(app_res.data['is_verified'])

        # Conflict resolution endpoint works
        conflict = KMConflictRecord.objects.filter(status='open').first()
        res_c = self.admin_client.post(f'/api/v1/panel/km/conflicts/{conflict.id}/resolve/', {
            'resolution_summary': 'Confirmed verified source code baseline.',
        }, format='json')
        self.assertEqual(res_c.status_code, status.HTTP_200_OK)
        self.assertEqual(res_c.data['status'], 'resolved')

        # Enriched dashboard analytics + on-demand evaluation endpoint
        dash = self.admin_client.get('/api/v1/panel/km/dashboard/')
        self.assertEqual(dash.status_code, status.HTTP_200_OK)
        for key in ('total_conversations', 'total_questions', 'escalations_count', 'open_conflicts_count', 'predefined_qas_count'):
            self.assertIn(key, dash.data)

        ev = self.admin_client.post('/api/v1/panel/km/evaluate/')
        self.assertEqual(ev.status_code, status.HTTP_200_OK)
        self.assertEqual(ev.data['categories_covered'], 15)


