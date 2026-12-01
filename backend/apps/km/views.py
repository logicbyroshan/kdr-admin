import json
import os
from django.db import models as dj_models
from django.http import StreamingHttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.text import slugify
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.panel_auth.models import AuditLog
from apps.panel_auth.permissions import (
    HasPanelCapability,
    IsPanelUser,
    get_allowed_km_products,
    get_user_profile,
    user_has_capability,
)

from .models import (
    KMAIConfig,
    KMAnswerTemplate,
    KMArticle,
    KMCollection,
    KMConflictRecord,
    KMConversation,
    KMConversationMessage,
    KMCustomerFAQ,
    KMDocument,
    KMFavorite,
    KMKnowledgeChunk,
    KMMessageFeedback,
    KMPredefinedQA,
    KMPricingPlan,
    KMProductFeature,
    KMReadingHistory,
    KMRelationship,
    KMRevision,
    KMSalesPlaybook,
    KMUnansweredQuery,
    KMUseCase,
)
from .rag_engine import (
    detect_knowledge_conflicts_for_text,
    extract_uploaded_document_text,
    generate_assistant_response,
    get_dynamic_suggested_prompts,
    get_or_create_ai_config,
    ingest_url_content,
    rebuild_km_index,
    reindex_single_article,
)
from .serializers import (
    KMAIConfigSerializer,
    KMAnswerTemplateSerializer,
    KMArticleDetailSerializer,
    KMArticleListSerializer,
    KMArticleWriteSerializer,
    KMCollectionSerializer,
    KMConflictRecordSerializer,
    KMConversationDetailSerializer,
    KMConversationListSerializer,
    KMConversationMessageSerializer,
    KMCustomerFAQSerializer,
    KMDocumentSerializer,
    KMMessageFeedbackSerializer,
    KMPredefinedQASerializer,
    KMPricingPlanSerializer,
    KMProductFeatureSerializer,
    KMRelationshipSerializer,
    KMRevisionSerializer,
    KMSalesPlaybookSerializer,
    KMUnansweredQuerySerializer,
    KMUseCaseSerializer,
)


def record_km_audit(request, action_name: str, resource_id: str, summary: str, before=None, after=None):
    try:
        actor = request.user if request and request.user.is_authenticated else None
        username = actor.username if actor else 'system'
        role = getattr(getattr(actor, 'panel_profile', None), 'role', '') if actor else ''
        AuditLog.objects.create(
            actor=actor,
            actor_username=username,
            actor_role=role,
            action=action_name,
            resource_type='km_article',
            resource_id=str(resource_id),
            summary=summary,
            before_data=before,
            after_data=after,
            ip_address=request.META.get('REMOTE_ADDR') if request else None,
            user_agent=request.META.get('HTTP_USER_AGENT', '')[:255] if request else '',
        )
    except Exception:
        pass


class KMCollectionViewSet(viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'km.view',
        'POST': 'km.manage',
        'PUT': 'km.manage',
        'PATCH': 'km.manage',
        'DELETE': 'km.manage',
    }
    serializer_class = KMCollectionSerializer
    queryset = KMCollection.objects.all().order_by('display_order', 'name')

    def get_queryset(self):
        qs = super().get_queryset()
        if not user_has_capability(self.request.user, 'km.restricted'):
            qs = qs.exclude(visibility='restricted')
        return qs

    @action(detail=False, methods=['get'])
    def tree(self, request):
        collections = self.get_queryset()
        top_level = collections.filter(parent__isnull=True)
        serializer = self.get_serializer(top_level, many=True)
        return Response(serializer.data)


class KMArticleViewSet(viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'km.view',
        'POST': 'km.edit',
        'PUT': 'km.edit',
        'PATCH': 'km.edit',
        'DELETE': 'km.delete',
    }

    def get_serializer_class(self):
        if self.action in ['create', 'update', 'partial_update']:
            return KMArticleWriteSerializer
        if self.action == 'retrieve':
            return KMArticleDetailSerializer
        return KMArticleListSerializer

    def get_queryset(self):
        qs = KMArticle.objects.filter(is_deleted=False).select_related(
            'collection', 'owner', 'author', 'reviewer', 'verified_by'
        )

        user = self.request.user
        profile = get_user_profile(user)
        has_restricted = user_has_capability(user, 'km.restricted')
        allowed_products = get_allowed_km_products(profile)

        # Visibility filters
        if not has_restricted:
            qs = qs.exclude(visibility='restricted')

        if allowed_products:
            qs = qs.filter(dj_models.Q(product_slug__in=allowed_products) | dj_models.Q(product_slug=''))

        # Filter out other people's private articles unless super admin
        if not user.is_superuser:
            qs = qs.exclude(dj_models.Q(visibility='private') & ~dj_models.Q(author=user))

        # Query Parameters
        rec_type = self.request.query_params.get('record_type')
        if rec_type:
            qs = qs.filter(record_type=rec_type)

        prod_slug = self.request.query_params.get('product_slug')
        if prod_slug:
            qs = qs.filter(product_slug=prod_slug)

        col_id = self.request.query_params.get('collection')
        if col_id:
            qs = qs.filter(collection_id=col_id)

        stat = self.request.query_params.get('status')
        if stat:
            qs = qs.filter(status=stat)

        verified = self.request.query_params.get('is_verified')
        if verified is not None:
            qs = qs.filter(is_verified=verified.lower() in ['true', '1'])

        tag = self.request.query_params.get('tag')
        if tag:
            qs = qs.filter(tags__icontains=tag)

        pinned = self.request.query_params.get('is_pinned')
        if pinned is not None:
            qs = qs.filter(is_pinned=pinned.lower() in ['true', '1'])

        q = self.request.query_params.get('q')
        if q:
            qs = qs.filter(
                dj_models.Q(title__icontains=q)
                | dj_models.Q(summary__icontains=q)
                | dj_models.Q(slug__icontains=q)
                | dj_models.Q(draft_content__icontains=q)
                | dj_models.Q(published_content__icontains=q)
            )

        return qs

    def perform_create(self, serializer):
        article = serializer.save()
        record_km_audit(
            request=self.request,
            action_name='create',
            resource_id=str(article.id),
            summary=f'Created knowledge article "{article.title}" [{article.record_type}]',
            after={'title': article.title, 'status': article.status, 'version': article.version},
        )

    def perform_update(self, serializer):
        before = {'title': self.get_object().title, 'status': self.get_object().status, 'version': self.get_object().version}
        article = serializer.save()
        record_km_audit(
            request=self.request,
            action_name='update',
            resource_id=str(article.id),
            summary=f'Updated knowledge article "{article.title}" (v{article.version})',
            before=before,
            after={'title': article.title, 'status': article.status, 'version': article.version},
        )

    def perform_destroy(self, instance):
        if not user_has_capability(self.request.user, 'km.delete'):
            raise PermissionDenied('Delete permission required for knowledge articles.')
        instance.soft_delete()
        record_km_audit(
            request=self.request,
            action_name='delete',
            resource_id=str(instance.id),
            summary=f'Soft-deleted knowledge article "{instance.title}"',
        )

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        if not user_has_capability(request.user, 'km.approve'):
            raise PermissionDenied('Approval permission (km.approve) required.')
        article = self.get_object()
        article.approval_status = 'approved'
        article.approved_by = request.user
        article.approved_at = timezone.now()
        article.is_verified = True
        article.verified_by = request.user
        article.verified_at = timezone.now()
        article.last_reviewed_at = timezone.now()
        article.save(update_fields=[
            'approval_status', 'approved_by', 'approved_at',
            'is_verified', 'verified_by', 'verified_at', 'last_reviewed_at', 'updated_at',
        ])
        record_km_audit(
            request=request,
            action_name='publish',
            resource_id=str(article.id),
            summary=f'Approved official marketing knowledge "{article.title}"',
        )
        return Response({'success': True, 'approval_status': 'approved', 'is_verified': True})

    @action(detail=True, methods=['post'])
    def publish(self, request, pk=None):
        if not user_has_capability(request.user, 'km.publish'):
            raise PermissionDenied('Publish permission required.')
        article = self.get_object()
        before_status = article.status
        article.published_content = article.draft_content
        article.status = 'published'
        article.approval_status = 'published'
        if not article.approved_by:
            article.approved_by = request.user
            article.approved_at = timezone.now()
        article.save(update_fields=['published_content', 'status', 'approval_status', 'approved_by', 'approved_at', 'updated_at'])
        conflicts = detect_knowledge_conflicts_for_text(
            title=article.title,
            product_slug=article.product_slug or 'corporate',
            text=article.published_content or article.draft_content,
            exclude_article_id=article.id,
            detected_by='article_publish',
        )
        chunks_count = reindex_single_article(article)

        record_km_audit(
            request=request,
            action_name='publish',
            resource_id=str(article.id),
            summary=f'Published article "{article.title}" (v{article.version})',
            before={'status': before_status},
            after={'status': 'published'},
        )
        return Response({
            'success': True,
            'status': 'published',
            'version': article.version,
            'chunks_indexed': chunks_count,
            'conflicts_detected': conflicts,
        })

    @action(detail=True, methods=['post'])
    def reindex(self, request, pk=None):
        """Re-indexes chunks for a single article cleanly without rebuilding the whole corpus."""
        if not (user_has_capability(request.user, 'km.edit') or user_has_capability(request.user, 'km.manage')):
            raise PermissionDenied('Edit or manage permission required.')
        article = self.get_object()
        chunks_count = reindex_single_article(article)
        return Response({'success': True, 'article_id': article.id, 'chunks_indexed': chunks_count})

    @action(detail=True, methods=['post'])
    def unpublish(self, request, pk=None):
        if not user_has_capability(request.user, 'km.publish'):
            raise PermissionDenied('Publish permission required.')
        article = self.get_object()
        article.status = 'draft'
        article.approval_status = 'draft'
        article.save(update_fields=['status', 'approval_status', 'updated_at'])
        rebuild_km_index()
        record_km_audit(
            request=request,
            action_name='unpublish',
            resource_id=str(article.id),
            summary=f'Unpublished article "{article.title}" to draft',
        )
        return Response({'success': True, 'status': 'draft'})

    @action(detail=True, methods=['post'])
    def request_review(self, request, pk=None):
        article = self.get_object()
        reviewer_id = request.data.get('reviewer_id')
        article.status = 'in_review'
        article.approval_status = 'in_review'
        if reviewer_id:
            article.reviewer_id = reviewer_id
        article.save(update_fields=['status', 'approval_status', 'reviewer', 'updated_at'])
        return Response({'success': True, 'status': 'in_review'})

    @action(detail=True, methods=['post'])
    def verify(self, request, pk=None):
        if not user_has_capability(request.user, 'km.publish'):
            raise PermissionDenied('Verification permission required.')
        article = self.get_object()
        next_review_days = int(request.data.get('next_review_days', 90))
        article.is_verified = True
        article.verified_at = timezone.now()
        article.verified_by = request.user
        article.last_reviewed_at = timezone.now()
        article.next_review_at = timezone.now() + timezone.timedelta(days=next_review_days)
        article.save(update_fields=['is_verified', 'verified_at', 'verified_by', 'last_reviewed_at', 'next_review_at'])

        record_km_audit(
            request=request,
            action_name='update',
            resource_id=str(article.id),
            summary=f'Verified article "{article.title}" (next review in {next_review_days} days)',
        )
        return Response({'success': True, 'is_verified': True, 'next_review_at': article.next_review_at})

    @action(detail=True, methods=['post'])
    def restore_revision(self, request, pk=None):
        if not user_has_capability(request.user, 'km.edit'):
            raise PermissionDenied('Edit permission required.')
        article = self.get_object()
        rev_id = request.data.get('revision_id')
        revision = article.revisions.filter(id=rev_id).first()
        if not revision:
            return Response({'error': 'Revision not found.'}, status=status.HTTP_404_NOT_FOUND)

        before = {'title': article.title, 'version': article.version}
        article.title = revision.title
        article.summary = revision.summary
        article.draft_content = revision.content
        article.metadata = revision.metadata
        article.version += 1
        article.update_word_count()
        article.save()

        KMRevision.objects.create(
            article=article,
            version=article.version,
            title=article.title,
            summary=article.summary,
            content=article.draft_content,
            metadata=article.metadata,
            created_by=request.user,
            change_summary=f'Restored from revision v{revision.version}',
        )

        record_km_audit(
            request=request,
            action_name='restore',
            resource_id=str(article.id),
            summary=f'Restored article "{article.title}" to revision v{revision.version}',
            before=before,
            after={'version': article.version},
        )
        return Response({'success': True, 'version': article.version})

    @action(detail=True, methods=['get'])
    def compare_revisions(self, request, pk=None):
        article = self.get_object()
        v1_num = request.query_params.get('v1')
        v2_num = request.query_params.get('v2')
        if not v1_num or not v2_num:
            return Response({'error': 'v1 and v2 version numbers required.'}, status=status.HTTP_400_BAD_REQUEST)

        rev1 = article.revisions.filter(version=v1_num).first()
        rev2 = article.revisions.filter(version=v2_num).first()
        if not rev1 or not rev2:
            return Response({'error': 'One or both revisions not found.'}, status=status.HTTP_404_NOT_FOUND)

        return Response({
            'v1': KMRevisionSerializer(rev1).data,
            'v2': KMRevisionSerializer(rev2).data,
        })

    @action(detail=True, methods=['post'])
    def toggle_favorite(self, request, pk=None):
        article = self.get_object()
        fav = KMFavorite.objects.filter(user=request.user, article=article).first()
        if fav:
            fav.delete()
            return Response({'is_favorited': False})
        KMFavorite.objects.create(user=request.user, article=article)
        return Response({'is_favorited': True})

    @action(detail=True, methods=['post'])
    def record_view(self, request, pk=None):
        article = self.get_object()
        KMArticle.objects.filter(pk=article.pk).update(view_count=dj_models.F('view_count') + 1)
        if request.user.is_authenticated:
            KMReadingHistory.objects.update_or_create(
                user=request.user,
                article=article,
                defaults={'viewed_at': timezone.now()},
            )
        return Response({'success': True})

    @action(detail=True, methods=['post'])
    def duplicate(self, request, pk=None):
        source = self.get_object()
        copy_title = f'{source.title} (Copy)'
        copy_slug = f'{source.slug}-copy-{int(timezone.now().timestamp())}'
        new_article = KMArticle.objects.create(
            title=copy_title,
            slug=copy_slug,
            summary=source.summary,
            collection=source.collection,
            record_type=source.record_type,
            product_slug=source.product_slug,
            status='draft',
            visibility=source.visibility,
            owner=request.user,
            author=request.user,
            tags=source.tags,
            draft_content=source.draft_content or source.published_content,
            metadata=source.metadata,
        )
        new_article.update_word_count()
        new_article.save()
        return Response(KMArticleDetailSerializer(new_article, context={'request': request}).data, status=status.HTTP_201_CREATED)


class KMRelationshipViewSet(viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'km.view',
        'POST': 'km.edit',
        'DELETE': 'km.edit',
    }
    serializer_class = KMRelationshipSerializer
    queryset = KMRelationship.objects.all()

    def get_queryset(self):
        qs = super().get_queryset()
        art_id = self.request.query_params.get('article_id')
        if art_id:
            qs = qs.filter(dj_models.Q(source_article_id=art_id) | dj_models.Q(target_article_id=art_id))
        return qs


class KMDocumentViewSet(viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'km.view',
        'POST': 'km.edit',
        'PATCH': 'km.edit',
        'DELETE': 'km.delete',
    }
    serializer_class = KMDocumentSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    queryset = KMDocument.objects.filter(is_deleted=False)

    def perform_create(self, serializer):
        uploaded_file = self.request.FILES.get('file')
        size = uploaded_file.size if uploaded_file else 0
        extracted = ''
        ext = 'other'
        if uploaded_file:
            raw_bytes = uploaded_file.read()
            uploaded_file.seek(0)
            extraction = extract_uploaded_document_text(uploaded_file.name, raw_bytes)
            extracted = extraction['extracted_text']
            ext = extraction['file_type']

        # Unreviewed uploaded documents NEVER auto-publish as verified truth!
        req_status = serializer.validated_data.get('approval_status', 'in_review')
        if req_status in ('approved', 'published') and not user_has_capability(self.request.user, 'km.approve'):
            req_status = 'in_review'
        elif 'approval_status' not in self.request.data:
            req_status = 'in_review'

        serializer.save(
            uploaded_by=self.request.user,
            file_size=size,
            file_type=ext,
            extracted_text=extracted,
            approval_status=req_status,
        )

    @action(detail=False, methods=['post'], url_path='extract-preview', parser_classes=[MultiPartParser, FormParser])
    def extract_preview(self, request):
        """Extracts text from uploaded PDF/DOCX/TXT/MD/CSV/XLSX/HTML for admin review before saving/publishing."""
        if not user_has_capability(request.user, 'km.edit'):
            raise PermissionDenied('Requires km.edit capability to upload and extract documents.')
        uploaded_file = request.FILES.get('file')
        if not uploaded_file:
            return Response({'detail': 'File is required.'}, status=status.HTTP_400_BAD_REQUEST)
        raw_bytes = uploaded_file.read()
        result = extract_uploaded_document_text(uploaded_file.name, raw_bytes)
        prod_slug = (request.data.get('product_slug') or 'corporate').strip()
        if result.get('extracted_text'):
            result['conflicts_detected'] = detect_knowledge_conflicts_for_text(
                title=uploaded_file.name,
                product_slug=prod_slug,
                text=result['extracted_text'],
                detected_by='upload_preview',
            )
        else:
            result['conflicts_detected'] = []
        return Response(result)

    @action(detail=False, methods=['post'], url_path='ingest-url')
    def ingest_url(self, request):
        """SSRF-safe public website URL extraction for admin review (saved only as draft/in_review, never auto-published)."""
        if not user_has_capability(request.user, 'km.edit'):
            raise PermissionDenied('Requires km.edit capability to ingest website URLs.')
        url = (request.data.get('url') or '').strip()
        if not url:
            return Response({'detail': 'URL is required.'}, status=status.HTTP_400_BAD_REQUEST)
        prod_slug = (request.data.get('product_slug') or 'corporate').strip()
        save_draft = bool(request.data.get('save_draft', True))

        try:
            res = ingest_url_content(url)
        except ValueError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as exc:
            return Response({'detail': f'Failed to fetch URL content: {exc}'}, status=status.HTTP_400_BAD_REQUEST)

        conflicts = detect_knowledge_conflicts_for_text(
            title=res['title'],
            product_slug=prod_slug,
            text=res['extracted_text'],
            detected_by='url_ingestion',
        )
        res['conflicts_detected'] = conflicts

        if save_draft and res['extracted_text']:
            doc = KMDocument.objects.create(
                title=(request.data.get('title') or res['title'])[:255],
                file_type='url',
                asset_type='guide',
                product_slug=prod_slug,
                version_label='url-import',
                approval_status='in_review',
                uploaded_by=request.user,
                visibility='company_wide',
                extracted_text=res['extracted_text'],
            )
            res['document'] = KMDocumentSerializer(doc).data

        return Response(res, status=status.HTTP_201_CREATED if save_draft and res.get('document') else status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='approve-to-article')
    def approve_to_article(self, request, pk=None):
        """Promotes a reviewed document into a published, indexed KMArticle after administrator review."""
        if not (user_has_capability(request.user, 'km.publish') or user_has_capability(request.user, 'km.approve')):
            raise PermissionDenied('Requires km.publish or km.approve capability to publish uploaded knowledge.')
        doc = self.get_object()
        title = (request.data.get('title') or doc.title).strip()
        product_slug = (request.data.get('product_slug') or doc.product_slug or 'corporate').strip()
        record_type = (request.data.get('record_type') or 'tech_doc').strip()
        content = (request.data.get('content') or doc.extracted_text or '').strip()
        if not content:
            return Response({'detail': 'Document has no reviewed content to publish.'}, status=status.HTTP_400_BAD_REQUEST)

        base_slug = slugify(title)[:200] or f'doc-{doc.id}'
        slug = base_slug
        idx = 2
        while KMArticle.objects.filter(slug=slug).exists():
            slug = f'{base_slug[:190]}-{idx}'
            idx += 1

        article = KMArticle.objects.create(
            title=title[:255],
            slug=slug,
            summary=f'Approved knowledge imported from {doc.title}',
            product_slug=product_slug,
            record_type=record_type,
            status='published',
            approval_status='published',
            visibility=doc.visibility,
            owner=request.user,
            author=request.user,
            approved_by=request.user,
            approved_at=timezone.now(),
            is_verified=True,
            verified_by=request.user,
            verified_at=timezone.now(),
            last_reviewed_at=timezone.now(),
            draft_content=content,
            published_content=content,
            metadata={'fact_status': 'confirmed', 'imported_from_document_id': doc.id},
        )
        article.update_word_count()
        article.save(update_fields=['word_count'])
        KMRevision.objects.create(
            article=article,
            version=1,
            title=article.title,
            summary=article.summary,
            content=content,
            created_by=request.user,
            change_summary=f'Approved and published from uploaded document #{doc.id}',
        )

        doc.approval_status = 'published'
        doc.product_slug = product_slug
        doc.extracted_text = content
        doc.article = article
        doc.save(update_fields=['approval_status', 'product_slug', 'extracted_text', 'article', 'updated_at'])

        idx_res = rebuild_km_index()
        record_km_audit(
            request=request,
            action_name='publish',
            resource_id=str(article.id),
            summary=f'Approved document "{doc.title}" into published KM guide "{article.title}"',
        )
        return Response({
            'article': KMArticleDetailSerializer(article, context={'request': request}).data,
            'index': idx_res,
        }, status=status.HTTP_201_CREATED)


class KMProductFeatureViewSet(viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'km.view',
        'POST': 'km.edit',
        'PUT': 'km.edit',
        'PATCH': 'km.edit',
        'DELETE': 'km.delete',
    }
    serializer_class = KMProductFeatureSerializer

    def get_queryset(self):
        qs = KMProductFeature.objects.all()
        allowed_products = get_allowed_km_products(get_user_profile(self.request.user))
        if allowed_products:
            qs = qs.filter(product_slug__in=allowed_products)
        prod = self.request.query_params.get('product_slug')
        if prod:
            qs = qs.filter(product_slug=prod)
        st = self.request.query_params.get('availability_status')
        if st:
            qs = qs.filter(availability_status=st)
        return qs

    def perform_create(self, serializer):
        can_approve = user_has_capability(self.request.user, 'km.approve')
        req_status = serializer.validated_data.get('approval_status', 'draft')
        if not can_approve and req_status in ('approved', 'published'):
            req_status = 'in_review'
        obj = serializer.save(owner=self.request.user, approval_status=req_status)
        record_km_audit(self.request, 'create', obj.id, f'Created KM feature "{obj.name}" ({obj.product_slug})')

    def perform_update(self, serializer):
        if serializer.validated_data.get('approval_status') in ('approved', 'published'):
            if not user_has_capability(self.request.user, 'km.approve'):
                raise PermissionDenied('Requires km.approve capability to mark feature as approved/published.')
        obj = serializer.save()
        if obj.approval_status == 'approved':
            rebuild_km_index()
        record_km_audit(self.request, 'update', obj.id, f'Updated KM feature "{obj.name}"')

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        if not user_has_capability(request.user, 'km.approve'):
            raise PermissionDenied('Requires km.approve capability to certify official product features.')
        obj = self.get_object()
        obj.approval_status = 'approved'
        obj.verified_by = request.user
        obj.verified_at = timezone.now()
        obj.save(update_fields=['approval_status', 'verified_by', 'verified_at', 'updated_at'])
        rebuild_km_index()
        record_km_audit(request, 'publish', obj.id, f'Approved KM feature "{obj.name}"')
        return Response(self.get_serializer(obj).data)


class KMPricingPlanViewSet(viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'km.pricing.view',
        'POST': 'km.pricing.edit',
        'PUT': 'km.pricing.edit',
        'PATCH': 'km.pricing.edit',
        'DELETE': 'km.pricing.approve',
    }
    serializer_class = KMPricingPlanSerializer

    def get_queryset(self):
        qs = KMPricingPlan.objects.all()
        allowed_products = get_allowed_km_products(get_user_profile(self.request.user))
        if allowed_products:
            qs = qs.filter(product_slug__in=allowed_products)
        prod = self.request.query_params.get('product_slug')
        if prod:
            qs = qs.filter(product_slug=prod)
        current_only = self.request.query_params.get('current_only')
        if current_only in ('true', '1'):
            qs = qs.filter(is_current=True, is_active=True)
        return qs

    def perform_create(self, serializer):
        # Draft/unapproved unless user has pricing.approve or explicitly approved
        can_approve = user_has_capability(self.request.user, 'km.pricing.approve')
        status_val = serializer.validated_data.get('approval_status', 'draft')
        if not can_approve and status_val in ('approved', 'published'):
            status_val = 'in_review'
        obj = serializer.save(
            approval_status=status_val,
            verified_by=self.request.user if status_val in ('approved', 'published') else None,
            verified_at=timezone.now() if status_val in ('approved', 'published') else None,
        )
        record_km_audit(self.request, 'create', obj.id, f'Created KM pricing plan "{obj.product_slug} - {obj.plan_name}"')

    def perform_update(self, serializer):
        can_approve = user_has_capability(self.request.user, 'km.pricing.approve')
        status_val = serializer.validated_data.get('approval_status')
        if not can_approve and status_val in ('approved', 'published'):
            raise PermissionDenied('Only authorized Pricing Approvers can mark pricing as approved.')
        obj = serializer.save()
        record_km_audit(self.request, 'update', obj.id, f'Updated KM pricing plan "{obj.product_slug} - {obj.plan_name}"')

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        if not user_has_capability(request.user, 'km.pricing.approve'):
            raise PermissionDenied('Requires km.pricing.approve permission.')
        plan = self.get_object()
        # Retire any prior current plans with same product + plan name into historical archive
        KMPricingPlan.objects.filter(
            product_slug=plan.product_slug,
            plan_name__iexact=plan.plan_name,
            is_current=True,
        ).exclude(id=plan.id).update(is_current=False, is_active=False, approval_status='archived')

        plan.approval_status = 'approved'
        plan.is_current = True
        plan.is_active = True
        plan.verified_by = request.user
        plan.verified_at = timezone.now()
        plan.save()
        rebuild_km_index()
        record_km_audit(request, 'publish', plan.id, f'Approved official KM pricing "{plan.product_slug} {plan.plan_name}" ({plan.price_display})')
        return Response(self.get_serializer(plan).data)


class KMCustomerFAQViewSet(viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'km.view',
        'POST': 'km.edit',
        'PATCH': 'km.edit',
        'DELETE': 'km.delete',
    }
    serializer_class = KMCustomerFAQSerializer

    def get_queryset(self):
        qs = KMCustomerFAQ.objects.all()
        allowed_products = get_allowed_km_products(get_user_profile(self.request.user))
        if allowed_products:
            qs = qs.filter(product_slug__in=allowed_products)
        prod = self.request.query_params.get('product_slug')
        if prod:
            qs = qs.filter(product_slug=prod)
        return qs


class KMSalesPlaybookViewSet(viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'km.view',
        'POST': ['km.playbooks.edit', 'km.edit'],
        'PATCH': ['km.playbooks.edit', 'km.edit'],
        'DELETE': 'km.delete',
    }
    serializer_class = KMSalesPlaybookSerializer

    def get_queryset(self):
        qs = KMSalesPlaybook.objects.all()
        allowed_products = get_allowed_km_products(get_user_profile(self.request.user))
        if allowed_products:
            qs = qs.filter(product_slug__in=allowed_products)
        prod = self.request.query_params.get('product_slug')
        if prod:
            qs = qs.filter(product_slug=prod)
        et = self.request.query_params.get('entry_type')
        if et:
            qs = qs.filter(entry_type=et)
        return qs

    def perform_create(self, serializer):
        serializer.save(updated_by=self.request.user, last_verified_at=timezone.now())

    def perform_update(self, serializer):
        inst = self.get_object()
        serializer.save(updated_by=self.request.user, version=inst.version + 1, last_verified_at=timezone.now())


class KMUseCaseViewSet(viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'km.view',
        'POST': 'km.edit',
        'PATCH': 'km.edit',
        'DELETE': 'km.delete',
    }
    serializer_class = KMUseCaseSerializer

    def get_queryset(self):
        qs = KMUseCase.objects.all()
        allowed_products = get_allowed_km_products(get_user_profile(self.request.user))
        if allowed_products:
            qs = qs.filter(product_slug__in=allowed_products)
        prod = self.request.query_params.get('product_slug')
        if prod:
            qs = qs.filter(product_slug=prod)
        return qs


class KMDashboardView(APIView):
    permission_classes = [IsPanelUser, HasPanelCapability]
    required_capability = 'km.view'

    def get(self, request):
        has_restricted = user_has_capability(request.user, 'km.restricted')
        allowed_products = get_allowed_km_products(get_user_profile(request.user))
        base_qs = KMArticle.objects.filter(is_deleted=False)
        if not has_restricted:
            base_qs = base_qs.exclude(visibility='restricted')
        if allowed_products:
            base_qs = base_qs.filter(dj_models.Q(product_slug__in=allowed_products) | dj_models.Q(product_slug=''))

        total = base_qs.count()
        published = base_qs.filter(status='published').count()
        drafts = base_qs.filter(status='draft').count()
        in_review = base_qs.filter(status='in_review').count()
        verified = base_qs.filter(is_verified=True).count()

        now = timezone.now()
        needs_attention_qs = base_qs.filter(
            dj_models.Q(is_verified=False)
            | dj_models.Q(next_review_at__isnull=False, next_review_at__lte=now)
        ).order_by('next_review_at', '-updated_at')[:8]

        recently_updated = base_qs.order_by('-updated_at')[:6]
        continue_reading_ids = KMReadingHistory.objects.filter(
            user=request.user
        ).order_by('-viewed_at').values_list('article_id', flat=True)[:5]
        continue_reading = base_qs.filter(id__in=continue_reading_ids)

        pricing_qs = KMPricingPlan.objects.filter(is_current=True, is_active=True)
        features_qs = KMProductFeature.objects.all()
        if allowed_products:
            pricing_qs = pricing_qs.filter(product_slug__in=allowed_products)
            features_qs = features_qs.filter(product_slug__in=allowed_products)

        stale_pricing = pricing_qs.filter(next_review_at__isnull=False, next_review_at__lte=now).count()
        stale_features = features_qs.filter(next_review_at__isnull=False, next_review_at__lte=now).count()

        by_record_type = list(base_qs.values('record_type').annotate(count=dj_models.Count('id')).order_by('-count'))
        by_product = list(base_qs.exclude(product_slug='').values('product_slug').annotate(count=dj_models.Count('id')).order_by('-count'))
        ai_cfg = get_or_create_ai_config()

        # Enriched Intelligence & Governance Analytics
        user_questions_qs = KMConversationMessage.objects.filter(role='user')
        assistant_msgs_qs = KMConversationMessage.objects.filter(role='assistant')
        total_conversations = KMConversation.objects.filter(is_archived=False).count()
        total_questions = user_questions_qs.count()
        low_confidence_count = assistant_msgs_qs.filter(confidence_status__in=['no_match', 'unverified']).count()
        escalations_count = assistant_msgs_qs.filter(escalated=True).count()
        helpful_feedback_count = KMMessageFeedback.objects.filter(rating='helpful').count()
        not_helpful_feedback_count = KMMessageFeedback.objects.filter(rating='not_helpful').count()

        top_questions = list(
            user_questions_qs.values('content', 'product_context')
            .annotate(count=dj_models.Count('id'))
            .order_by('-count')[:6]
        )
        failed_retrievals = list(
            KMUnansweredQuery.objects.filter(status='open')
            .values('id', 'question', 'product_context', 'reason', 'occurrence_count')
            .order_by('-occurrence_count', '-updated_at')[:8]
        )
        top_objections = list(
            assistant_msgs_qs.filter(intent='objection')
            .values('resolved_product')
            .annotate(count=dj_models.Count('id'))
            .order_by('-count')[:6]
        )

        # Top cited sources aggregated cleanly across recent assistant answers
        source_counter: dict[str, int] = {}
        for srcs in assistant_msgs_qs.order_by('-created_at').values_list('sources', flat=True)[:250]:
            for item in (srcs or []):
                lbl = item.get('source_label') or item.get('title')
                if lbl:
                    source_counter[lbl] = source_counter.get(lbl, 0) + 1
        top_sources = [
            {'source_label': k, 'count': v}
            for k, v in sorted(source_counter.items(), key=lambda x: x[1], reverse=True)[:8]
        ]

        context = {'request': request}
        return Response({
            'total_articles': total,
            'published_count': published,
            'draft_count': drafts,
            'in_review_count': in_review,
            'verified_count': verified,
            'active_pricing_plans_count': pricing_qs.filter(approval_status='approved').count(),
            'product_features_count': features_qs.count(),
            'faqs_count': KMCustomerFAQ.objects.count(),
            'playbooks_count': KMSalesPlaybook.objects.count(),
            'predefined_qas_count': KMPredefinedQA.objects.filter(approval_status='approved').count(),
            'answer_templates_count': KMAnswerTemplate.objects.filter(is_active=True).count(),
            'open_conflicts_count': KMConflictRecord.objects.filter(status='open').count(),
            'overdue_reviews_count': needs_attention_qs.count() + stale_pricing + stale_features,
            'needs_attention_count': needs_attention_qs.count(),
            'products_covered': len(by_product),
            'total_chunks_indexed': KMKnowledgeChunk.objects.count(),
            'last_indexed_at': ai_cfg.last_indexed_at,
            'open_gaps_count': KMUnansweredQuery.objects.filter(status='open').count(),
            'total_conversations': total_conversations,
            'total_questions': total_questions,
            'low_confidence_count': low_confidence_count,
            'escalations_count': escalations_count,
            'helpful_feedback_count': helpful_feedback_count,
            'not_helpful_feedback_count': not_helpful_feedback_count,
            'top_questions': top_questions,
            'failed_retrievals': failed_retrievals,
            'top_sources': top_sources,
            'top_objections': top_objections,
            'by_record_type': by_record_type,
            'by_product': by_product,
            'recently_updated': KMArticleListSerializer(recently_updated, many=True, context=context).data,
            'continue_reading': KMArticleListSerializer(continue_reading, many=True, context=context).data,
            'needs_attention': KMArticleListSerializer(needs_attention_qs, many=True, context=context).data,
        })


class KMSearchView(APIView):
    permission_classes = [IsPanelUser, HasPanelCapability]
    required_capability = 'km.view'

    def get(self, request):
        query = request.query_params.get('q', '').strip()
        if not query:
            return Response({
                'results': [],
                'pricing_matches': [],
                'feature_matches': [],
                'faq_matches': [],
                'playbook_matches': [],
                'has_verified_match': False,
                'total': 0,
            })

        has_restricted = user_has_capability(request.user, 'km.restricted')
        can_view_pricing = user_has_capability(request.user, 'km.pricing.view')
        allowed_products = get_allowed_km_products(get_user_profile(request.user))
        prod_slug = request.query_params.get('product_slug')

        tokens = [t.lower() for t in query.split() if len(t) >= 2]
        if not tokens:
            tokens = [query.lower()]

        def _score_filter(qs, fields):
            q_obj = dj_models.Q()
            for field in fields:
                q_obj |= dj_models.Q(**{f'{field}__icontains': query})
            for tok in tokens:
                if tok in ('what', 'is', 'the', 'for', 'how', 'many', 'does', 'can', 'are', 'with', 'its'):
                    continue
                for field in fields:
                    q_obj |= dj_models.Q(**{f'{field}__icontains': tok})
            return qs.filter(q_obj).distinct()

        # 1. Exact Pricing Matches (highest priority for Marketing/Sales)
        pricing_matches = []
        if can_view_pricing:
            p_qs = KMPricingPlan.objects.filter(is_current=True, is_active=True, approval_status='approved')
            if allowed_products:
                p_qs = p_qs.filter(product_slug__in=allowed_products)
            if prod_slug:
                p_qs = p_qs.filter(product_slug=prod_slug)
            p_qs = _score_filter(p_qs, ['product_slug', 'plan_name', 'price_display', 'billing_period', 'capacity_limit', 'included_features'])
            pricing_matches = KMPricingPlanSerializer(p_qs[:8], many=True).data

        # 2. Exact Feature Matches
        f_qs = KMProductFeature.objects.filter(approval_status='approved')
        if allowed_products:
            f_qs = f_qs.filter(product_slug__in=allowed_products)
        if prod_slug:
            f_qs = f_qs.filter(product_slug=prod_slug)
        f_qs = _score_filter(f_qs, ['product_slug', 'name', 'category', 'description', 'customer_benefit', 'limitations'])
        feature_matches = KMProductFeatureSerializer(f_qs[:10], many=True).data

        # 3. Exact FAQ Matches
        faq_qs = KMCustomerFAQ.objects.filter(approval_status='approved')
        if allowed_products:
            faq_qs = faq_qs.filter(product_slug__in=allowed_products)
        if prod_slug:
            faq_qs = faq_qs.filter(product_slug=prod_slug)
        faq_qs = _score_filter(faq_qs, ['product_slug', 'question', 'answer', 'tags'])
        faq_matches = KMCustomerFAQSerializer(faq_qs[:8], many=True).data

        # 4. Playbook & Objection Matches
        pb_qs = KMSalesPlaybook.objects.filter(approval_status='approved')
        if allowed_products:
            pb_qs = pb_qs.filter(product_slug__in=allowed_products)
        if prod_slug:
            pb_qs = pb_qs.filter(product_slug=prod_slug)
        pb_qs = _score_filter(pb_qs, ['product_slug', 'title', 'customer_statement', 'recommended_response', 'supporting_facts'])
        playbook_matches = KMSalesPlaybookSerializer(pb_qs[:6], many=True).data

        # 5. Article / Overview / Comparison Matches
        art_qs = KMArticle.objects.filter(is_deleted=False)
        if not has_restricted:
            art_qs = art_qs.exclude(visibility='restricted')
        if allowed_products:
            art_qs = art_qs.filter(dj_models.Q(product_slug__in=allowed_products) | dj_models.Q(product_slug=''))
        if prod_slug:
            art_qs = art_qs.filter(product_slug=prod_slug)
        rec_type = request.query_params.get('record_type')
        if rec_type:
            art_qs = art_qs.filter(record_type=rec_type)

        art_qs = _score_filter(art_qs, ['title', 'summary', 'slug', 'tags', 'product_slug', 'published_content', 'draft_content'])
        article_results = sorted(
            art_qs[:20],
            key=lambda x: (
                0 if query.lower() in x.title.lower() else
                1 if query.lower() in x.summary.lower() else
                2
            ),
        )
        article_serialized = KMArticleListSerializer(article_results, many=True, context={'request': request}).data

        total_hits = (
            len(pricing_matches)
            + len(feature_matches)
            + len(faq_matches)
            + len(playbook_matches)
            + len(article_serialized)
        )

        direct_answer = None
        if pricing_matches:
            top = pricing_matches[0]
            direct_answer = f"{top['product_display']} — {top['plan_name']}: {top['price_display']} ({top['billing_period']}) | Setup: {top['setup_fee_display']}"
        elif faq_matches:
            direct_answer = f"FAQ: {faq_matches[0]['question']} -> {faq_matches[0]['answer']}"
        elif feature_matches:
            f0 = feature_matches[0]
            direct_answer = f"{f0['product_display']} Feature ({f0['availability_display']}): {f0['name']} — {f0['description']}"
        elif playbook_matches:
            direct_answer = f"Playbook: {playbook_matches[0]['title']} — {playbook_matches[0]['recommended_response'][:260]}"

        return Response({
            'query': query,
            'total': total_hits,
            'has_verified_match': total_hits > 0,
            'direct_answer': direct_answer,
            'unverified_notice': (
                None
                if total_hits > 0
                else 'Information not verified. Confirm with the authorized product owner before communicating this to a customer.'
            ),
            'pricing_matches': pricing_matches,
            'feature_matches': feature_matches,
            'faq_matches': faq_matches,
            'playbook_matches': playbook_matches,
            'results': article_serialized,
        })


def _sse_stream_generator(assistant_msg: KMConversationMessage, conversation: KMConversation):
    """Streams an assistant reply in responsive SSE token chunks followed by final structured metadata."""
    content = assistant_msg.content or ''
    step = 48
    for i in range(0, len(content), step):
        chunk = content[i : i + step]
        yield f"data: {json.dumps({'type': 'delta', 'delta': chunk}, ensure_ascii=False)}\n\n"
    payload = {
        'type': 'done',
        'conversation': KMConversationListSerializer(conversation).data,
        'message': KMConversationMessageSerializer(assistant_msg).data,
    }
    yield f"data: {json.dumps(payload, ensure_ascii=False)}\n\n"


class KMConversationViewSet(viewsets.ModelViewSet):
    """User-scoped GPT-style conversations with multi-turn RAG synthesis and SSE streaming."""

    permission_classes = [IsPanelUser, HasPanelCapability]
    required_capability = 'km.view'

    def get_serializer_class(self):
        if self.action == 'retrieve':
            return KMConversationDetailSerializer
        return KMConversationListSerializer

    def get_queryset(self):
        qs = KMConversation.objects.filter(user=self.request.user, is_archived=False)
        q = (self.request.query_params.get('q') or '').strip()
        if q:
            qs = qs.filter(
                dj_models.Q(title__icontains=q)
                | dj_models.Q(messages__content__icontains=q)
            ).distinct()
        prod = self.request.query_params.get('product_context')
        if prod and prod != 'all':
            qs = qs.filter(product_context=prod)
        return qs

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    @action(detail=True, methods=['post'])
    def ask(self, request, pk=None):
        conversation = self.get_object()
        question = (request.data.get('question') or request.data.get('message') or '').strip()
        if not question:
            return Response({'detail': 'Question text is required.'}, status=status.HTTP_400_BAD_REQUEST)

        product_override = (request.data.get('product_context') or '').strip() or None
        stream_mode = bool(request.data.get('stream', False))

        has_restricted = user_has_capability(request.user, 'km.restricted')
        can_view_pricing = user_has_capability(request.user, 'km.pricing.view')
        allowed_products = get_allowed_km_products(get_user_profile(request.user))

        res = generate_assistant_response(
            conversation=conversation,
            user_query=question,
            user=request.user,
            product_override=product_override,
            has_restricted=has_restricted,
            can_view_pricing=can_view_pricing,
            allowed_products=allowed_products,
            persist_user_message=True,
        )
        assistant_msg = res['assistant_message']

        if stream_mode:
            resp = StreamingHttpResponse(
                _sse_stream_generator(assistant_msg, res['conversation']),
                content_type='text/event-stream',
            )
            resp['Cache-Control'] = 'no-cache'
            resp['X-Accel-Buffering'] = 'no'
            return resp

        return Response({
            'conversation': KMConversationListSerializer(res['conversation']).data,
            'message': KMConversationMessageSerializer(assistant_msg, context={'request': request}).data,
        }, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'])
    def regenerate(self, request, pk=None):
        conversation = self.get_object()
        last_user_msg = conversation.messages.filter(role='user').order_by('-created_at', '-id').first()
        if not last_user_msg:
            return Response({'detail': 'No user question found to regenerate.'}, status=status.HTTP_400_BAD_REQUEST)

        # Remove trailing assistant message(s) after last user prompt
        conversation.messages.filter(role='assistant', created_at__gte=last_user_msg.created_at).delete()

        product_override = (request.data.get('product_context') or '').strip() or None
        stream_mode = bool(request.data.get('stream', False))
        has_restricted = user_has_capability(request.user, 'km.restricted')
        can_view_pricing = user_has_capability(request.user, 'km.pricing.view')
        allowed_products = get_allowed_km_products(get_user_profile(request.user))

        res = generate_assistant_response(
            conversation=conversation,
            user_query=last_user_msg.content,
            user=request.user,
            product_override=product_override,
            has_restricted=has_restricted,
            can_view_pricing=can_view_pricing,
            allowed_products=allowed_products,
            persist_user_message=False,
        )
        assistant_msg = res['assistant_message']
        if stream_mode:
            resp = StreamingHttpResponse(
                _sse_stream_generator(assistant_msg, res['conversation']),
                content_type='text/event-stream',
            )
            resp['Cache-Control'] = 'no-cache'
            resp['X-Accel-Buffering'] = 'no'
            return resp

        return Response({
            'conversation': KMConversationListSerializer(res['conversation']).data,
            'message': KMConversationMessageSerializer(assistant_msg, context={'request': request}).data,
        })


class KMSuggestionsView(APIView):
    permission_classes = [IsPanelUser, HasPanelCapability]
    required_capability = 'km.view'

    def get(self, request):
        prod = (request.query_params.get('product_slug') or 'all').strip()
        can_view_pricing = user_has_capability(request.user, 'km.pricing.view')
        prompts = get_dynamic_suggested_prompts(product_slug=prod, can_view_pricing=can_view_pricing)
        return Response({'product_slug': prod, 'suggestions': prompts})


class KMMessageFeedbackView(APIView):
    permission_classes = [IsPanelUser, HasPanelCapability]
    required_capability = 'km.view'

    def post(self, request, pk: int):
        msg = get_object_or_404(
            KMConversationMessage,
            id=pk,
            conversation__user=request.user,
            role='assistant',
        )
        rating = (request.data.get('rating') or '').strip()
        if rating not in ('helpful', 'not_helpful'):
            return Response({'detail': 'rating must be "helpful" or "not_helpful".'}, status=status.HTTP_400_BAD_REQUEST)
        comment = (request.data.get('comment') or '').strip()

        prev_user = msg.conversation.messages.filter(role='user', created_at__lte=msg.created_at).order_by('-created_at', '-id').first()
        q_text = prev_user.content if prev_user else ''

        fb, _ = KMMessageFeedback.objects.update_or_create(
            message=msg,
            user=request.user,
            defaults={
                'rating': rating,
                'comment': comment[:1000],
                'question_text': q_text[:1000],
                'product_context': msg.product_context,
                'retrieved_sources': msg.sources,
                'model_used': msg.model_used,
            },
        )

        if rating == 'not_helpful' and q_text:
            existing_gap = KMUnansweredQuery.objects.filter(
                question__iexact=q_text.strip(),
                product_context=msg.product_context,
                status='open',
            ).first()
            if existing_gap:
                existing_gap.reason = 'negative_feedback'
                existing_gap.occurrence_count += 1
                if comment:
                    existing_gap.notes = f'{existing_gap.notes}\nFeedback: {comment}'.strip()[:1000]
                existing_gap.save(update_fields=['reason', 'occurrence_count', 'notes', 'updated_at'])
            else:
                KMUnansweredQuery.objects.create(
                    question=q_text.strip()[:1000],
                    product_context=msg.product_context,
                    user=request.user,
                    reason='negative_feedback',
                    notes=comment[:1000],
                )

        return Response(KMMessageFeedbackSerializer(fb).data, status=status.HTTP_201_CREATED)


class KMUnansweredQueryViewSet(viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': ['km.edit', 'km.manage'],
        'POST': ['km.edit', 'km.manage'],
        'PATCH': ['km.edit', 'km.manage'],
        'DELETE': 'km.delete',
    }
    serializer_class = KMUnansweredQuerySerializer
    queryset = KMUnansweredQuery.objects.all()

    @action(detail=True, methods=['post'], url_path='draft-qa')
    def draft_qa(self, request, pk=None):
        """
        Converts an open Knowledge Gap into a DRAFT Predefined Q&A entry (never auto-published!).
        Requires an administrator with km.approve to review and publish before assistant use.
        """
        gap = self.get_object()
        prod_slug = (request.data.get('product_slug') or (gap.product_context if gap.product_context != 'all' else 'corporate') or 'corporate').strip()
        short_answer = (request.data.get('short_answer') or '').strip()
        detailed_answer = (request.data.get('detailed_answer') or gap.notes or f'Draft answer needed for: {gap.question}').strip()
        intent = (request.data.get('intent') or 'factual').strip()

        tpl = KMAnswerTemplate.objects.filter(intent=intent, is_active=True).first()
        qa = KMPredefinedQA.objects.create(
            product_slug=prod_slug,
            intent=intent,
            canonical_question=gap.question[:500],
            short_answer=short_answer,
            detailed_answer=detailed_answer,
            template=tpl,
            approval_status='draft',
            is_verified=False,
            is_active=True,
            created_by=request.user,
        )
        record_km_audit(
            request=request,
            action_name='create',
            resource_id=str(qa.id),
            summary=f'Created DRAFT Predefined Q&A #{qa.id} from Knowledge Gap #{gap.id} (unapproved)',
        )
        return Response(KMPredefinedQASerializer(qa).data, status=status.HTTP_201_CREATED)


class KMAnswerTemplateViewSet(viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'km.view',
        'POST': 'km.manage',
        'PUT': 'km.manage',
        'PATCH': 'km.manage',
        'DELETE': 'km.manage',
    }
    serializer_class = KMAnswerTemplateSerializer
    queryset = KMAnswerTemplate.objects.all()


class KMPredefinedQAViewSet(viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'km.view',
        'POST': ['km.edit', 'km.manage'],
        'PUT': ['km.edit', 'km.manage'],
        'PATCH': ['km.edit', 'km.manage'],
        'DELETE': 'km.delete',
    }
    serializer_class = KMPredefinedQASerializer

    def get_queryset(self):
        qs = KMPredefinedQA.objects.all().select_related('template', 'approved_by')
        if not user_has_capability(self.request.user, 'km.restricted'):
            qs = qs.filter(is_restricted=False)
        if not user_has_capability(self.request.user, 'km.pricing.view'):
            qs = qs.exclude(intent='pricing')
        prod = self.request.query_params.get('product_slug')
        if prod and prod != 'all':
            qs = qs.filter(product_slug=prod)
        intent = self.request.query_params.get('intent')
        if intent:
            qs = qs.filter(intent=intent)
        status_param = self.request.query_params.get('approval_status')
        if status_param:
            qs = qs.filter(approval_status=status_param)
        q = (self.request.query_params.get('q') or '').strip()
        if q:
            qs = qs.filter(
                dj_models.Q(canonical_question__icontains=q)
                | dj_models.Q(short_answer__icontains=q)
                | dj_models.Q(detailed_answer__icontains=q)
            )
        return qs

    def perform_create(self, serializer):
        can_approve = user_has_capability(self.request.user, 'km.approve')
        req_status = serializer.validated_data.get('approval_status', 'draft')
        if req_status == 'approved' and not can_approve:
            req_status = 'draft'
        qa = serializer.save(
            created_by=self.request.user,
            approval_status=req_status,
            is_verified=(req_status == 'approved'),
            approved_by=self.request.user if req_status == 'approved' else None,
            approved_at=timezone.now() if req_status == 'approved' else None,
        )
        if qa.approval_status == 'approved':
            rebuild_km_index()

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        if not (user_has_capability(request.user, 'km.approve') or user_has_capability(request.user, 'km.publish')):
            raise PermissionDenied('Approval permission (km.approve or km.publish) required.')
        qa = self.get_object()
        qa.approval_status = 'approved'
        qa.is_verified = True
        qa.is_active = True
        qa.approved_by = request.user
        qa.approved_at = timezone.now()
        qa.save(update_fields=['approval_status', 'is_verified', 'is_active', 'approved_by', 'approved_at', 'updated_at'])
        rebuild_km_index()
        record_km_audit(
            request=request,
            action_name='approve',
            resource_id=str(qa.id),
            summary=f'Approved Predefined Q&A #{qa.id} ({qa.product_slug})',
        )
        return Response(KMPredefinedQASerializer(qa).data)


class KMConflictRecordViewSet(viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': ['km.edit', 'km.manage'],
        'POST': ['km.edit', 'km.manage'],
        'PUT': ['km.approve', 'km.manage'],
        'PATCH': ['km.approve', 'km.manage'],
        'DELETE': 'km.delete',
    }
    serializer_class = KMConflictRecordSerializer
    queryset = KMConflictRecord.objects.all().select_related('resolved_by')

    def get_queryset(self):
        qs = super().get_queryset()
        status_param = self.request.query_params.get('status')
        if status_param:
            qs = qs.filter(status=status_param)
        prod = self.request.query_params.get('product_slug')
        if prod and prod != 'all':
            qs = qs.filter(product_slug=prod)
        return qs

    @action(detail=True, methods=['post'])
    def resolve(self, request, pk=None):
        if not (user_has_capability(request.user, 'km.approve') or user_has_capability(request.user, 'km.manage')):
            raise PermissionDenied('Conflict resolution requires km.approve or km.manage capability.')
        conflict = self.get_object()
        conflict.status = 'resolved'
        conflict.resolution_summary = (request.data.get('resolution_summary') or conflict.recommended_truth or 'Verified by administrator').strip()
        if request.data.get('recommended_truth'):
            conflict.recommended_truth = request.data.get('recommended_truth').strip()
        conflict.resolved_by = request.user
        conflict.resolved_at = timezone.now()
        conflict.save()
        record_km_audit(
            request=request,
            action_name='update',
            resource_id=str(conflict.id),
            summary=f'Resolved KM Conflict #{conflict.id}: {conflict.title}',
        )
        return Response(KMConflictRecordSerializer(conflict).data)

    @action(detail=True, methods=['post'])
    def dismiss(self, request, pk=None):
        if not (user_has_capability(request.user, 'km.approve') or user_has_capability(request.user, 'km.manage')):
            raise PermissionDenied('Dismissal requires km.approve or km.manage capability.')
        conflict = self.get_object()
        conflict.status = 'dismissed'
        conflict.resolution_summary = (request.data.get('resolution_summary') or 'Marked intentional distinction').strip()
        conflict.resolved_by = request.user
        conflict.resolved_at = timezone.now()
        conflict.save()
        return Response(KMConflictRecordSerializer(conflict).data)


class KMEvaluateView(APIView):
    permission_classes = [IsPanelUser, HasPanelCapability]
    required_capability = 'km.manage'

    def post(self, request):
        from .eval_suite import run_km_evaluation

        report = run_km_evaluation(actor_user=request.user)
        return Response(report)


class KMAIConfigView(APIView):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'km.view',
        'PATCH': 'km.manage',
        'PUT': 'km.manage',
    }

    def get(self, request):
        cfg = get_or_create_ai_config()
        return Response(KMAIConfigSerializer(cfg).data)

    def patch(self, request):
        cfg = get_or_create_ai_config()
        serializer = KMAIConfigSerializer(cfg, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        record_km_audit(
            request=request,
            action_name='update',
            resource_id=str(updated.id),
            summary=f'Updated KM AI configuration (provider={updated.provider}, model={updated.model_name})',
        )
        return Response(KMAIConfigSerializer(updated).data)


class KMReindexView(APIView):
    permission_classes = [IsPanelUser, HasPanelCapability]
    required_capability = ['km.edit', 'km.manage']

    def post(self, request):
        res = rebuild_km_index()
        record_km_audit(
            request=request,
            action_name='update',
            resource_id='index',
            summary=f'Rebuilt KM RAG vector/keyword index ({res["chunks_indexed"]} chunks)',
        )
        return Response(res)

