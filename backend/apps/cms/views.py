from datetime import timedelta
import csv
from django.contrib.contenttypes.models import ContentType
from django.db import models as dj_models
from django.db.models import Avg, Count, Q
from django.db.models.functions import TruncDate
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.models import SiteSettings, Statistic, TrustedClient
from apps.enquiries.models import Enquiry
from apps.faqs.models import FAQ
from apps.panel_auth.audit import record_audit_log
from apps.panel_auth.models import AuditLog
from apps.panel_auth.permissions import HasPanelCapability, IsPanelUser, user_has_capability
from apps.portfolio.models import PortfolioProject
from apps.pricing.models import PricingPlan
from apps.products.models import Product, ProductFeature, ProductScreenshot
from apps.services.models import Service, ServiceBenefit
from apps.testimonials.models import Testimonial
from apps.tools.models import Tool

from .models import (
    BlogArticle,
    BlogCategory,
    ContentRevision,
    ConversionWidget,
    HomepageSection,
    MediaAsset,
    NavigationItem,
    Page,
    PreviewToken,
    SEOConfiguration,
)
from .serializers import (
    BlogArticleSerializer,
    BlogCategorySerializer,
    ContentRevisionSerializer,
    ConversionWidgetSerializer,
    HomepageSectionSerializer,
    MediaAssetSerializer,
    NavigationItemSerializer,
    PageSerializer,
    PanelFAQSerializer,
    PanelLeadSerializer,
    PanelPortfolioSerializer,
    PanelPricingPlanSerializer,
    PanelProductFeatureSerializer,
    PanelProductScreenshotSerializer,
    PanelProductSerializer,
    PanelServiceBenefitSerializer,
    PanelServiceSerializer,
    PanelSiteSettingsSerializer,
    PanelStatisticSerializer,
    PanelTestimonialSerializer,
    PanelToolSerializer,
    PanelTrustedClientSerializer,
    SEOConfigurationSerializer,
)
from .services import build_revision_snapshot, get_revisions_for, publish_due_scheduled_items


def _csv_safe(value):
    s = '' if value is None else str(value)
    if s and s[0] in ('=', '+', '-', '@', '\t', '\r'):
        return "'" + s
    return s


# ==============================================================================
# PUBLIC CMS READ-ONLY ENDPOINTS (NEVER EXPOSE DRAFTS)
# ==============================================================================

class PublicCMSBootstrapView(APIView):
    """
    Single consolidated public CMS payload containing strictly published content:
    - homepage sections (only published & visible)
    - navigation links grouped by location
    - SEO overrides keyed by canonical route_path
    - active published conversion widgets within schedule window
    - published custom pages summary
    """
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        publish_due_scheduled_items()
        now = timezone.now()

        sections_map = {}
        for sec in HomepageSection.objects.filter(is_visible=True, published_at__isnull=False).order_by('display_order'):
            sections_map[sec.section_key] = {
                'title': sec.title,
                'display_order': sec.display_order,
                'payload': sec.published_payload or {},
            }

        nav_groups: dict[str, list[dict]] = {}
        for item in NavigationItem.objects.filter(is_visible=True, is_published=True).order_by('display_order', 'id'):
            nav_groups.setdefault(item.location, []).append(
                {
                    'id': item.id,
                    'parent_id': item.parent_id,
                    'label': item.label,
                    'url': item.url,
                    'description': item.description,
                    'is_external': item.is_external,
                    'open_in_new_tab': item.open_in_new_tab,
                    'display_order': item.display_order,
                }
            )

        seo_map = {}
        for seo in SEOConfiguration.objects.filter(status='published'):
            seo_map[seo.route_path] = {
                'seo_title': seo.seo_title,
                'meta_description': seo.meta_description,
                'keywords': seo.keywords,
                'canonical_url': seo.canonical_url,
                'robots_directive': seo.robots_directive,
                'og_title': seo.og_title or seo.seo_title,
                'og_description': seo.og_description or seo.meta_description,
                'og_image_url': seo.og_image.get_public_url() if seo.og_image else seo.og_image_url,
                'twitter_title': seo.twitter_title or seo.og_title or seo.seo_title,
                'twitter_description': seo.twitter_description or seo.og_description or seo.meta_description,
                'twitter_image_url': seo.twitter_image_url or (seo.og_image.get_public_url() if seo.og_image else seo.og_image_url),
                'schema_type': seo.schema_type,
                'schema_json': seo.schema_json,
            }

        widgets = []
        for w in ConversionWidget.objects.filter(is_active=True, status='published').order_by('widget_type', 'id'):
            if w.scheduled_start and w.scheduled_start > now:
                continue
            if w.scheduled_end and w.scheduled_end < now:
                continue
            widgets.append(
                {
                    'key': w.key,
                    'widget_type': w.widget_type,
                    'title': w.title,
                    'config': w.published_config or {},
                }
            )

        pages = [
            {'title': p.title, 'slug': p.slug, 'summary': p.summary}
            for p in Page.objects.filter(status='published', is_system_route=False).order_by('title')
        ]

        return Response(
            {
                'homepage_sections': sections_map,
                'navigation': nav_groups,
                'seo': seo_map,
                'conversion_widgets': widgets,
                'custom_pages': pages,
            }
        )


class PublicPageDetailView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request, slug):
        publish_due_scheduled_items()
        page = get_object_or_404(Page, slug=slug, status='published')
        return Response(
            {
                'title': page.title,
                'slug': page.slug,
                'summary': page.summary,
                'sections': page.published_sections or [],
                'hero_image_url': page.hero_image.get_public_url() if page.hero_image else '',
                'cta_label': page.cta_label,
                'cta_url': page.cta_url,
                'published_at': page.published_at,
            }
        )


class PublicBlogListView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        publish_due_scheduled_items()
        qs = BlogArticle.objects.filter(status='published').select_related('category', 'featured_image')
        cat = request.query_params.get('category')
        tag = request.query_params.get('tag')
        if cat:
            qs = qs.filter(category__slug=cat)
        if tag:
            qs = qs.filter(tags_csv__icontains=tag)
        data = [
            {
                'id': a.id,
                'title': a.title,
                'slug': a.slug,
                'category': a.category.name if a.category else '',
                'category_slug': a.category.slug if a.category else '',
                'tags': [t.strip() for t in a.tags_csv.split(',') if t.strip()],
                'author_name': a.author_name,
                'read_time': a.read_time,
                'excerpt': a.excerpt,
                'featured_image_url': a.featured_image.get_public_url() if a.featured_image else a.featured_image_url,
                'related_product_slug': a.related_product_slug,
                'published_at': a.published_at,
            }
            for a in qs.order_by('-published_at', '-id')
        ]
        return Response(data)


class PublicBlogDetailView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request, slug):
        publish_due_scheduled_items()
        a = get_object_or_404(
            BlogArticle.objects.select_related('category', 'featured_image').prefetch_related('related_articles'),
            slug=slug,
            status='published',
        )
        return Response(
            {
                'id': a.id,
                'title': a.title,
                'slug': a.slug,
                'category': a.category.name if a.category else '',
                'category_slug': a.category.slug if a.category else '',
                'tags': [t.strip() for t in a.tags_csv.split(',') if t.strip()],
                'author_name': a.author_name,
                'read_time': a.read_time,
                'excerpt': a.excerpt,
                'html': a.published_html,
                'featured_image_url': a.featured_image.get_public_url() if a.featured_image else a.featured_image_url,
                'related_product_slug': a.related_product_slug,
                'internal_links': a.internal_links,
                'related_articles': [
                    {'title': r.title, 'slug': r.slug, 'excerpt': r.excerpt}
                    for r in a.related_articles.filter(status='published')
                ],
                'seo_title': a.seo_title or a.title,
                'seo_description': a.seo_description or a.excerpt,
                'keywords': a.keywords,
                'og_image_url': a.og_image_url,
                'canonical_url': a.canonical_url,
                'published_at': a.published_at,
                'updated_at': a.updated_at,
            }
        )


class PublicPreviewResolveView(APIView):
    """
    Secure token-gated preview endpoint for drafts.
    Adds X-Robots-Tag: noindex, nofollow on every response.
    """
    permission_classes = [permissions.AllowAny]

    def get(self, request, token):
        pt = PreviewToken.resolve(token)
        if not pt:
            res = Response({'detail': 'Preview token is invalid or has expired.'}, status=status.HTTP_404_NOT_FOUND)
            res['X-Robots-Tag'] = 'noindex, nofollow'
            return res

        payload = None
        if pt.resource_type == 'homepage_section':
            obj = get_object_or_404(HomepageSection, pk=pt.object_id)
            payload = {
                'resource_type': 'homepage_section',
                'section_key': obj.section_key,
                'title': obj.title,
                'is_visible': obj.draft_visible,
                'payload': obj.draft_payload,
            }
        elif pt.resource_type == 'page':
            obj = get_object_or_404(Page, pk=pt.object_id)
            payload = {
                'resource_type': 'page',
                'title': obj.title,
                'slug': obj.slug,
                'summary': obj.summary,
                'sections': obj.draft_sections,
                'cta_label': obj.cta_label,
                'cta_url': obj.cta_url,
            }
        elif pt.resource_type == 'blog_article':
            obj = get_object_or_404(BlogArticle, pk=pt.object_id)
            payload = {
                'resource_type': 'blog_article',
                'title': obj.title,
                'slug': obj.slug,
                'excerpt': obj.excerpt,
                'html': obj.draft_html,
                'author_name': obj.author_name,
                'read_time': obj.read_time,
                'related_product_slug': obj.related_product_slug,
            }
        elif pt.resource_type == 'product':
            obj = get_object_or_404(Product, pk=pt.object_id)
            payload = {'resource_type': 'product', 'slug': obj.slug, 'draft': obj.draft_payload or {}}
        elif pt.resource_type == 'service':
            obj = get_object_or_404(Service, pk=pt.object_id)
            payload = {'resource_type': 'service', 'slug': obj.slug, 'draft': obj.draft_payload or {}}
        elif pt.resource_type == 'tool':
            obj = get_object_or_404(Tool, pk=pt.object_id)
            payload = {'resource_type': 'tool', 'slug': obj.slug, 'draft': obj.draft_payload or {}}
        else:
            res = Response({'detail': 'Unknown preview resource type.'}, status=status.HTTP_404_NOT_FOUND)
            res['X-Robots-Tag'] = 'noindex, nofollow'
            return res

        res = Response({'preview': True, 'expires_at': pt.expires_at, 'data': payload})
        res['X-Robots-Tag'] = 'noindex, nofollow'
        return res


# ==============================================================================
# AUTHENTICATED PANEL WORKSPACE APIS (RBAC ENFORCED)
# ==============================================================================

class PanelDashboardView(APIView):
    permission_classes = [IsPanelUser, HasPanelCapability]
    required_capability = 'dashboard.view'

    def get(self, request):
        publish_due_scheduled_items()
        user = request.user
        lead_stats = {}
        recent_leads = []
        attribution_summary = {}

        if user_has_capability(user, 'leads.view'):
            counts = Enquiry.objects.values('status').annotate(total=Count('id'))
            lead_stats = {c['status']: c['total'] for c in counts}
            recent_leads = PanelLeadSerializer(Enquiry.objects.all()[:6], many=True).data

        if user_has_capability(user, 'marketing.view') or user_has_capability(user, 'leads.view'):
            total_enquiries = Enquiry.objects.count()
            top_sources = list(
                Enquiry.objects.values('source_page')
                .annotate(total=Count('id'), avg_score=Avg('engagement_score'))
                .order_by('-total')[:8]
            )
            by_interest = list(
                Enquiry.objects.values('enquiry_type').annotate(total=Count('id')).order_by('-total')[:8]
            )
            by_utm_source = list(
                Enquiry.objects.values('utm_source')
                .annotate(total=Count('id'), avg_score=Avg('engagement_score'))
                .order_by('-total')[:8]
            )
            by_contact_method = list(
                Enquiry.objects.values('preferred_contact_method')
                .annotate(total=Count('id'))
                .order_by('-total')
            )
            avg_eng = Enquiry.objects.aggregate(avg=Avg('engagement_score')).get('avg') or 0
            converted_count = Enquiry.objects.filter(status='converted').count()
            qualified_count = Enquiry.objects.filter(
                status__in=['qualified', 'proposal_sent', 'converted']
            ).count()
            today_date = timezone.now().date()
            start_date = today_date - timedelta(days=13)
            trend_rows = {
                row['day']: row['total']
                for row in Enquiry.objects.filter(created_at__date__gte=start_date)
                .annotate(day=TruncDate('created_at'))
                .values('day')
                .annotate(total=Count('id'))
            }
            daily_trend = []
            for offset in range(14):
                d = start_date + timedelta(days=offset)
                daily_trend.append({
                    'date': d.isoformat(),
                    'label': d.strftime('%b %d'),
                    'total': trend_rows.get(d, 0),
                })

            attribution_summary = {
                'top_source_pages': top_sources,
                'by_interest': by_interest,
                'by_utm_source': [
                    {
                        'utm_source': row['utm_source'] or 'direct',
                        'total': row['total'],
                        'avg_score': round(float(row['avg_score'] or 0), 1),
                    }
                    for row in by_utm_source
                ],
                'by_contact_method': by_contact_method,
                'daily_trend': daily_trend,
                'total_enquiries': total_enquiries,
                'avg_engagement_score': round(float(avg_eng), 1),
                'converted_count': converted_count,
                'qualified_count': qualified_count,
                'conversion_rate': round((converted_count / total_enquiries) * 100, 1) if total_enquiries else 0.0,
            }

        recent_audit = []
        if user_has_capability(user, 'audit.view'):
            recent_audit = list(
                AuditLog.objects.values(
                    'id', 'actor_username', 'action', 'resource_type', 'summary', 'created_at'
                )[:8]
            )

        return Response(
            {
                'counts': {
                    'products_published': Product.objects.filter(is_published=True).count(),
                    'products_total': Product.objects.count(),
                    'tools_published': Tool.objects.filter(is_published=True).count(),
                    'tools_total': Tool.objects.count(),
                    'services_active': Service.objects.filter(is_active=True).count(),
                    'pages_published': Page.objects.filter(status='published').count(),
                    'pages_draft': Page.objects.filter(status='draft').count(),
                    'articles_published': BlogArticle.objects.filter(status='published').count(),
                    'articles_draft': BlogArticle.objects.filter(status='draft').count(),
                    'homepage_published': HomepageSection.objects.filter(status='published', is_visible=True).count(),
                    'media_assets': MediaAsset.objects.count(),
                    'testimonials_published': Testimonial.objects.filter(is_published=True).count(),
                    'pricing_plans': PricingPlan.objects.filter(is_published=True).count(),
                    'seo_configs': SEOConfiguration.objects.count(),
                    'conversion_widgets': ConversionWidget.objects.filter(is_active=True).count(),
                    'enquiries_new': lead_stats.get('new', 0),
                    'enquiries_total': Enquiry.objects.count() if user_has_capability(user, 'leads.view') else None,
                },
                'lead_status_breakdown': lead_stats,
                'recent_leads': recent_leads,
                'analytics': attribution_summary,
                'recent_audit_logs': recent_audit,
            }
        )


class RevisionMixin:
    resource_type_key = ''

    def _record_revision(self, obj, snapshot: dict, status_label: str, user, note: str = ''):
        return ContentRevision.create_snapshot(
            obj,
            snapshot=snapshot,
            status_label=status_label,
            user=user,
            note=note,
        )

    @action(detail=True, methods=['get'])
    def revisions(self, request, pk=None):
        obj = self.get_object()
        revs = get_revisions_for(obj)[:25]
        return Response(ContentRevisionSerializer(revs, many=True).data)

    @action(detail=True, methods=['post'], url_path='preview-token')
    def preview_token(self, request, pk=None):
        obj = self.get_object()
        _, raw_token = PreviewToken.issue(
            resource_type=self.resource_type_key,
            object_id=obj.pk,
            user=request.user,
            minutes=45,
        )
        return Response({'token': raw_token, 'resource_type': self.resource_type_key, 'object_id': obj.pk})


class PanelHomepageSectionViewSet(RevisionMixin, viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'cms.view',
        'POST': 'cms.edit',
        'PUT': 'cms.edit',
        'PATCH': 'cms.edit',
        'DELETE': 'cms.delete',
    }
    resource_type_key = 'homepage_section'
    serializer_class = HomepageSectionSerializer
    queryset = HomepageSection.objects.all().order_by('display_order', 'id')
    http_method_names = ['get', 'post', 'patch', 'put']

    def perform_update(self, serializer):
        obj = serializer.save(updated_by=self.request.user)
        if obj.status == 'published' and obj.draft_payload != obj.published_payload:
            obj.status = 'draft'
            obj.save(update_fields=['status'])
        self._record_revision(obj, build_revision_snapshot(obj), obj.status, self.request.user, 'Draft updated')
        record_audit_log(
            request=self.request,
            action='update',
            resource_type='homepage_section',
            resource_id=obj.section_key,
            summary=f'Saved draft for homepage section "{obj.section_key}"',
        )

    @action(detail=True, methods=['post'])
    def publish(self, request, pk=None):
        if not user_has_capability(request.user, 'cms.publish'):
            return Response({'detail': 'Publish permission required.'}, status=status.HTTP_403_FORBIDDEN)
        obj = self.get_object()
        before = {'published_payload': obj.published_payload, 'is_visible': obj.is_visible}
        obj.published_payload = obj.draft_payload
        obj.is_visible = obj.draft_visible
        obj.status = 'published'
        obj.published_at = timezone.now()
        obj.scheduled_publish_at = None
        obj.updated_by = request.user
        obj.save()
        self._record_revision(obj, build_revision_snapshot(obj), 'published', request.user, 'Published live')
        record_audit_log(
            request=request,
            action='publish',
            resource_type='homepage_section',
            resource_id=obj.section_key,
            summary=f'Published homepage section "{obj.section_key}"',
            before_data=before,
            after_data={'published_payload': obj.published_payload, 'is_visible': obj.is_visible},
        )
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=['post'])
    def unpublish(self, request, pk=None):
        if not user_has_capability(request.user, 'cms.publish'):
            return Response({'detail': 'Publish permission required.'}, status=status.HTTP_403_FORBIDDEN)
        obj = self.get_object()
        obj.is_visible = False
        obj.status = 'draft'
        obj.save()
        record_audit_log(
            request=request,
            action='unpublish',
            resource_type='homepage_section',
            resource_id=obj.section_key,
            summary=f'Unpublished homepage section "{obj.section_key}"',
        )
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=['post'])
    def restore(self, request, pk=None):
        obj = self.get_object()
        rev_id = request.data.get('revision_id')
        ct = ContentType.objects.get_for_model(HomepageSection)
        rev = get_object_or_404(ContentRevision, pk=rev_id, content_type=ct, object_id=str(obj.pk))
        snap = rev.snapshot or {}
        obj.title = snap.get('title', obj.title)
        obj.draft_payload = snap.get('draft_payload', obj.draft_payload)
        obj.draft_visible = snap.get('draft_visible', obj.draft_visible)
        obj.status = 'draft'
        obj.save()
        record_audit_log(
            request=request,
            action='restore',
            resource_type='homepage_section',
            resource_id=obj.section_key,
            summary=f'Restored revision #{rev.revision_number} into draft for "{obj.section_key}"',
        )
        return Response(self.get_serializer(obj).data)


class PanelPageViewSet(RevisionMixin, viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'cms.view',
        'POST': 'cms.edit',
        'PUT': 'cms.edit',
        'PATCH': 'cms.edit',
        'DELETE': 'cms.delete',
    }
    resource_type_key = 'page'
    serializer_class = PageSerializer
    queryset = Page.objects.all().order_by('is_system_route', 'title')

    def perform_create(self, serializer):
        obj = serializer.save(updated_by=self.request.user, status='draft')
        self._record_revision(obj, build_revision_snapshot(obj), 'draft', self.request.user, 'Page created')
        record_audit_log(
            request=self.request,
            action='create',
            resource_type='page',
            resource_id=obj.id,
            summary=f'Created page "{obj.title}" (/{obj.slug})',
        )

    def perform_update(self, serializer):
        obj = serializer.save(updated_by=self.request.user)
        self._record_revision(obj, build_revision_snapshot(obj), obj.status, self.request.user, 'Draft saved')
        record_audit_log(
            request=self.request,
            action='update',
            resource_type='page',
            resource_id=obj.id,
            summary=f'Updated draft of page "{obj.title}"',
        )

    def perform_destroy(self, instance):
        if instance.is_system_route:
            raise ValidationError('Protected system routes cannot be deleted.')
        title = instance.title
        pid = instance.id
        instance.delete()
        record_audit_log(
            request=self.request,
            action='delete',
            resource_type='page',
            resource_id=pid,
            summary=f'Deleted page "{title}"',
        )

    @action(detail=True, methods=['post'])
    def publish(self, request, pk=None):
        if not user_has_capability(request.user, 'cms.publish'):
            return Response({'detail': 'Publish permission required.'}, status=status.HTTP_403_FORBIDDEN)
        obj = self.get_object()
        schedule_at = request.data.get('scheduled_publish_at')
        if schedule_at:
            from django.utils.dateparse import parse_datetime
            dt = parse_datetime(schedule_at)
            if not dt or dt <= timezone.now():
                raise ValidationError({'scheduled_publish_at': 'Scheduled publish time must be in the future.'})
            obj.status = 'scheduled'
            obj.scheduled_publish_at = dt
            obj.updated_by = request.user
            obj.save()
            record_audit_log(
                request=request,
                action='update',
                resource_type='page',
                resource_id=obj.id,
                summary=f'Scheduled page "{obj.title}" for {dt.isoformat()}',
            )
            return Response(self.get_serializer(obj).data)

        obj.published_sections = obj.draft_sections
        obj.status = 'published'
        obj.published_at = timezone.now()
        obj.scheduled_publish_at = None
        obj.updated_by = request.user
        obj.save()
        self._record_revision(obj, build_revision_snapshot(obj), 'published', request.user, 'Published page')
        record_audit_log(
            request=request,
            action='publish',
            resource_type='page',
            resource_id=obj.id,
            summary=f'Published page "{obj.title}" (/{obj.slug})',
        )
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=['post'])
    def unpublish(self, request, pk=None):
        if not user_has_capability(request.user, 'cms.publish'):
            return Response({'detail': 'Publish permission required.'}, status=status.HTTP_403_FORBIDDEN)
        obj = self.get_object()
        if obj.is_system_route:
            raise ValidationError('Core system routes cannot be completely unpublished.')
        obj.status = 'draft'
        obj.scheduled_publish_at = None
        obj.save()
        record_audit_log(
            request=request,
            action='unpublish',
            resource_type='page',
            resource_id=obj.id,
            summary=f'Unpublished page "{obj.title}"',
        )
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=['post'])
    def restore(self, request, pk=None):
        obj = self.get_object()
        ct = ContentType.objects.get_for_model(Page)
        rev = get_object_or_404(ContentRevision, pk=request.data.get('revision_id'), content_type=ct, object_id=str(obj.pk))
        snap = rev.snapshot or {}
        obj.title = snap.get('title', obj.title)
        obj.summary = snap.get('summary', obj.summary)
        obj.draft_sections = snap.get('draft_sections', obj.draft_sections)
        obj.cta_label = snap.get('cta_label', obj.cta_label)
        obj.cta_url = snap.get('cta_url', obj.cta_url)
        obj.save()
        record_audit_log(
            request=request,
            action='restore',
            resource_type='page',
            resource_id=obj.id,
            summary=f'Restored revision #{rev.revision_number} for page "{obj.title}"',
        )
        return Response(self.get_serializer(obj).data)


class PanelProductViewSet(RevisionMixin, viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'cms.view',
        'POST': 'cms.edit',
        'PUT': 'cms.edit',
        'PATCH': 'cms.edit',
        'DELETE': 'cms.delete',
    }
    resource_type_key = 'product'
    serializer_class = PanelProductSerializer
    queryset = Product.objects.prefetch_related('features', 'screenshots').order_by('display_order', 'id')

    def perform_create(self, serializer):
        obj = serializer.save()
        self._record_revision(obj, build_revision_snapshot(obj), 'draft', self.request.user, 'Product created')
        record_audit_log(
            request=self.request,
            action='create',
            resource_type='product',
            resource_id=obj.slug,
            summary=f'Created product "{obj.name}"',
        )

    def perform_update(self, serializer):
        obj = serializer.save()
        self._record_revision(obj, build_revision_snapshot(obj), 'updated', self.request.user, 'Product updated')
        record_audit_log(
            request=self.request,
            action='update',
            resource_type='product',
            resource_id=obj.slug,
            summary=f'Updated product "{obj.name}"',
        )

    def perform_destroy(self, instance):
        name = instance.name
        slug = instance.slug
        instance.delete()
        record_audit_log(
            request=self.request,
            action='delete',
            resource_type='product',
            resource_id=slug,
            summary=f'Deleted product "{name}"',
        )

    @action(detail=True, methods=['post'])
    def publish(self, request, pk=None):
        if not user_has_capability(request.user, 'cms.publish'):
            return Response({'detail': 'Publish permission required.'}, status=status.HTTP_403_FORBIDDEN)
        obj = self.get_object()
        draft = obj.draft_payload or {}
        for field in ('name', 'tagline', 'short_description', 'full_description', 'status', 'product_url', 'accent_color', 'is_featured', 'display_order'):
            if field in draft:
                setattr(obj, field, draft[field])
        obj.is_published = True
        obj.draft_payload = None
        obj.save()
        self._record_revision(obj, build_revision_snapshot(obj), 'published', request.user, 'Published product draft')
        record_audit_log(
            request=request,
            action='publish',
            resource_type='product',
            resource_id=obj.slug,
            summary=f'Published product "{obj.name}"',
        )
        return Response(self.get_serializer(obj).data)


class PanelProductFeatureViewSet(viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'cms.view',
        'POST': 'cms.edit',
        'PUT': 'cms.edit',
        'PATCH': 'cms.edit',
        'DELETE': 'cms.delete',
    }
    serializer_class = PanelProductFeatureSerializer
    queryset = ProductFeature.objects.select_related('product').order_by('product_id', 'display_order', 'id')


class PanelProductScreenshotViewSet(viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'cms.view',
        'POST': 'cms.edit',
        'PUT': 'cms.edit',
        'PATCH': 'cms.edit',
        'DELETE': 'cms.delete',
    }
    serializer_class = PanelProductScreenshotSerializer
    queryset = ProductScreenshot.objects.select_related('product').order_by('product_id', 'display_order', 'id')


class PanelServiceViewSet(RevisionMixin, viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'cms.view',
        'POST': 'cms.edit',
        'PUT': 'cms.edit',
        'PATCH': 'cms.edit',
        'DELETE': 'cms.delete',
    }
    resource_type_key = 'service'
    serializer_class = PanelServiceSerializer
    queryset = Service.objects.prefetch_related('benefits').order_by('display_order', 'id')

    def perform_create(self, serializer):
        obj = serializer.save()
        self._record_revision(obj, build_revision_snapshot(obj), 'created', self.request.user, 'Service created')
        record_audit_log(request=self.request, action='create', resource_type='service', resource_id=obj.slug, summary=f'Created service "{obj.name}"')

    def perform_update(self, serializer):
        obj = serializer.save()
        self._record_revision(obj, build_revision_snapshot(obj), 'updated', self.request.user, 'Service updated')
        record_audit_log(request=self.request, action='update', resource_type='service', resource_id=obj.slug, summary=f'Updated service "{obj.name}"')

    @action(detail=True, methods=['post'])
    def publish(self, request, pk=None):
        if not user_has_capability(request.user, 'cms.publish'):
            return Response({'detail': 'Publish permission required.'}, status=status.HTTP_403_FORBIDDEN)
        obj = self.get_object()
        draft = obj.draft_payload or {}
        for field in ('name', 'short_description', 'full_description', 'icon_name', 'display_order', 'is_active'):
            if field in draft:
                setattr(obj, field, draft[field])
        obj.is_active = True
        obj.draft_payload = None
        obj.save()
        record_audit_log(request=request, action='publish', resource_type='service', resource_id=obj.slug, summary=f'Published service "{obj.name}"')
        return Response(self.get_serializer(obj).data)


class PanelToolViewSet(RevisionMixin, viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'cms.view',
        'POST': 'cms.edit',
        'PUT': 'cms.edit',
        'PATCH': 'cms.edit',
        'DELETE': 'cms.delete',
    }
    resource_type_key = 'tool'
    serializer_class = PanelToolSerializer
    queryset = Tool.objects.all().order_by('display_order', 'id')

    def perform_create(self, serializer):
        obj = serializer.save()
        self._record_revision(obj, build_revision_snapshot(obj), 'created', self.request.user, 'Tool created')
        record_audit_log(
            request=self.request,
            action='create',
            resource_type='tool',
            resource_id=obj.slug,
            summary=f'Created tool "{obj.name}"',
        )

    def perform_update(self, serializer):
        obj = serializer.save()
        self._record_revision(obj, build_revision_snapshot(obj), 'updated', self.request.user, 'Tool updated')
        record_audit_log(
            request=self.request,
            action='update',
            resource_type='tool',
            resource_id=obj.slug,
            summary=f'Updated tool "{obj.name}"',
        )

    def perform_destroy(self, instance):
        name = instance.name
        slug = instance.slug
        instance.delete()
        record_audit_log(
            request=self.request,
            action='delete',
            resource_type='tool',
            resource_id=slug,
            summary=f'Deleted tool "{name}"',
        )

    @action(detail=True, methods=['post'])
    def publish(self, request, pk=None):
        if not user_has_capability(request.user, 'cms.publish'):
            return Response({'detail': 'Publish permission required.'}, status=status.HTTP_403_FORBIDDEN)
        obj = self.get_object()
        draft = obj.draft_payload or {}
        for field in (
            'name', 'role', 'tagline', 'badge', 'status', 'accent_color', 'logo_url',
            'starting_price', 'platform', 'audience', 'short_description', 'long_description',
            'license_name', 'license_price', 'license_price_display', 'license_billing_period',
            'license_tagline', 'license_features', 'stats', 'workflow_headline',
            'workflow_subheadline', 'workflow_steps', 'key_highlights', 'features',
            'system_requirements', 'faqs', 'display_order',
        ):
            if field in draft:
                setattr(obj, field, draft[field])
        obj.is_published = True
        obj.draft_payload = None
        obj.save()
        self._record_revision(obj, build_revision_snapshot(obj), 'published', request.user, 'Published tool draft')
        record_audit_log(
            request=request,
            action='publish',
            resource_type='tool',
            resource_id=obj.slug,
            summary=f'Published tool "{obj.name}"',
        )
        return Response(self.get_serializer(obj).data)


class PanelServiceBenefitViewSet(viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'cms.view',
        'POST': 'cms.edit',
        'PUT': 'cms.edit',
        'PATCH': 'cms.edit',
        'DELETE': 'cms.delete',
    }
    serializer_class = PanelServiceBenefitSerializer
    queryset = ServiceBenefit.objects.select_related('service').order_by('service_id', 'display_order', 'id')


class PanelPricingViewSet(viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'cms.view',
        'POST': 'cms.edit',
        'PUT': 'cms.edit',
        'PATCH': 'cms.edit',
        'DELETE': 'cms.delete',
    }
    serializer_class = PanelPricingPlanSerializer
    queryset = PricingPlan.objects.select_related('product', 'tool').order_by('display_order', 'id')

    def perform_create(self, serializer):
        obj = serializer.save()
        record_audit_log(request=self.request, action='create', resource_type='pricing', resource_id=obj.id, summary=f'Created pricing plan "{obj.name}"')

    def perform_update(self, serializer):
        obj = serializer.save()
        record_audit_log(request=self.request, action='update', resource_type='pricing', resource_id=obj.id, summary=f'Updated pricing plan "{obj.name}"')

    def perform_destroy(self, instance):
        name = instance.name
        pid = instance.id
        instance.delete()
        record_audit_log(request=self.request, action='delete', resource_type='pricing', resource_id=pid, summary=f'Deleted pricing plan "{name}"')


class PanelFAQViewSet(viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'cms.view',
        'POST': 'cms.edit',
        'PUT': 'cms.edit',
        'PATCH': 'cms.edit',
        'DELETE': 'cms.delete',
    }
    serializer_class = PanelFAQSerializer
    queryset = FAQ.objects.all().order_by('category', 'display_order', 'id')


class PanelPortfolioViewSet(viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'cms.view',
        'POST': 'cms.edit',
        'PUT': 'cms.edit',
        'PATCH': 'cms.edit',
        'DELETE': 'cms.delete',
    }
    serializer_class = PanelPortfolioSerializer
    queryset = PortfolioProject.objects.all().order_by('display_order', '-created_at')


class PanelStatisticViewSet(viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'cms.view',
        'POST': 'cms.edit',
        'PUT': 'cms.edit',
        'PATCH': 'cms.edit',
        'DELETE': 'cms.delete',
    }
    serializer_class = PanelStatisticSerializer
    queryset = Statistic.objects.all().order_by('display_order', 'id')


class PanelTrustedClientViewSet(viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'cms.view',
        'POST': 'cms.edit',
        'PUT': 'cms.edit',
        'PATCH': 'cms.edit',
        'DELETE': 'cms.delete',
    }
    serializer_class = PanelTrustedClientSerializer
    queryset = TrustedClient.objects.all().order_by('display_order', 'id')


class PanelTestimonialViewSet(viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'cms.view',
        'POST': 'cms.edit',
        'PUT': 'cms.edit',
        'PATCH': 'cms.edit',
        'DELETE': 'cms.delete',
    }
    serializer_class = PanelTestimonialSerializer
    queryset = Testimonial.objects.select_related('related_product').order_by('display_order', '-created_at')

    def perform_create(self, serializer):
        obj = serializer.save()
        record_audit_log(
            request=self.request,
            action='create',
            resource_type='testimonial',
            resource_id=obj.id,
            summary=f'Created testimonial by "{obj.customer_name}"',
        )

    def perform_update(self, serializer):
        obj = serializer.save()
        record_audit_log(
            request=self.request,
            action='update',
            resource_type='testimonial',
            resource_id=obj.id,
            summary=f'Updated testimonial by "{obj.customer_name}"',
        )

    def perform_destroy(self, instance):
        name = instance.customer_name
        tid = instance.id
        instance.delete()
        record_audit_log(
            request=self.request,
            action='delete',
            resource_type='testimonial',
            resource_id=tid,
            summary=f'Deleted testimonial by "{name}"',
        )


class PanelSiteSettingsView(APIView):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'cms.view',
        'PATCH': 'cms.edit',
        'POST': 'cms.publish',
    }

    def get(self, request):
        obj, _ = SiteSettings.objects.get_or_create(pk=1)
        return Response(PanelSiteSettingsSerializer(obj).data)

    def patch(self, request):
        obj, _ = SiteSettings.objects.get_or_create(pk=1)
        before = PanelSiteSettingsSerializer(obj).data
        serializer = PanelSiteSettingsSerializer(obj, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        record_audit_log(
            request=request,
            action='update',
            resource_type='site_settings',
            resource_id=1,
            summary='Updated Site Settings configuration',
            before_data=before,
            after_data=serializer.data,
        )
        return Response(serializer.data)

    def post(self, request):
        obj, _ = SiteSettings.objects.get_or_create(pk=1)
        before = PanelSiteSettingsSerializer(obj).data
        draft = obj.draft_payload if isinstance(obj.draft_payload, dict) else {}
        incoming = request.data if isinstance(request.data, dict) else {}
        live_fields = (
            'company_name',
            'tagline',
            'hero_headline',
            'hero_subheadline',
            'hero_video_url',
            'footer_description',
            'general_email',
            'support_email',
            'location_text',
            'map_embed_url',
            'social_linkedin',
            'social_twitter',
            'social_github',
            'social_youtube',
            'meta_title',
            'meta_description',
        )
        merged = {k: draft[k] for k in live_fields if k in draft}
        for k in live_fields:
            if k in incoming:
                merged[k] = incoming[k]
        merged['draft_payload'] = None
        serializer = PanelSiteSettingsSerializer(obj, data=merged, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        record_audit_log(
            request=request,
            action='publish',
            resource_type='site_settings',
            resource_id=1,
            summary='Published Site Settings configuration',
            before_data=before,
            after_data=serializer.data,
        )
        return Response(serializer.data)


class PanelNavigationViewSet(viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'cms.view',
        'POST': 'cms.edit',
        'PUT': 'cms.edit',
        'PATCH': 'cms.edit',
        'DELETE': 'cms.delete',
    }
    serializer_class = NavigationItemSerializer
    queryset = NavigationItem.objects.all().order_by('location', 'display_order', 'id')

    def perform_create(self, serializer):
        obj = serializer.save()
        record_audit_log(request=self.request, action='create', resource_type='navigation', resource_id=obj.id, summary=f'Added navigation item "{obj.label}"')

    def perform_update(self, serializer):
        obj = serializer.save()
        record_audit_log(request=self.request, action='update', resource_type='navigation', resource_id=obj.id, summary=f'Updated navigation item "{obj.label}"')

    def perform_destroy(self, instance):
        lbl = instance.label
        nid = instance.id
        instance.delete()
        record_audit_log(request=self.request, action='delete', resource_type='navigation', resource_id=nid, summary=f'Removed navigation item "{lbl}"')

    @action(detail=False, methods=['post'])
    def reorder(self, request):
        items = request.data.get('items', [])
        if not isinstance(items, list):
            raise ValidationError('items must be a list of {id, display_order}.')
        for entry in items:
            NavigationItem.objects.filter(pk=entry.get('id')).update(display_order=int(entry.get('display_order', 0)))
        record_audit_log(request=request, action='update', resource_type='navigation', summary='Reordered navigation items')
        return Response({'success': True})


class PanelBlogCategoryViewSet(viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'cms.view',
        'POST': 'blog.edit',
        'PUT': 'blog.edit',
        'PATCH': 'blog.edit',
        'DELETE': 'cms.delete',
    }
    serializer_class = BlogCategorySerializer
    queryset = BlogCategory.objects.all().order_by('name')


class PanelBlogArticleViewSet(RevisionMixin, viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'cms.view',
        'POST': 'blog.edit',
        'PUT': 'blog.edit',
        'PATCH': 'blog.edit',
        'DELETE': 'cms.delete',
    }
    resource_type_key = 'blog_article'
    serializer_class = BlogArticleSerializer
    queryset = BlogArticle.objects.select_related('category', 'featured_image').order_by('-updated_at', '-id')

    def perform_create(self, serializer):
        obj = serializer.save(updated_by=self.request.user, status='draft')
        self._record_revision(obj, build_revision_snapshot(obj), 'draft', self.request.user, 'Article created')
        record_audit_log(request=self.request, action='create', resource_type='blog_article', resource_id=obj.id, summary=f'Created article "{obj.title}"')

    def perform_update(self, serializer):
        obj = serializer.save(updated_by=self.request.user)
        self._record_revision(obj, build_revision_snapshot(obj), obj.status, self.request.user, 'Draft updated')
        record_audit_log(request=self.request, action='update', resource_type='blog_article', resource_id=obj.id, summary=f'Updated article "{obj.title}"')

    def perform_destroy(self, instance):
        title = instance.title
        aid = instance.id
        instance.delete()
        record_audit_log(request=self.request, action='delete', resource_type='blog_article', resource_id=aid, summary=f'Deleted article "{title}"')

    @action(detail=True, methods=['post'])
    def publish(self, request, pk=None):
        if not user_has_capability(request.user, 'cms.publish'):
            return Response({'detail': 'Publish permission required.'}, status=status.HTTP_403_FORBIDDEN)
        obj = self.get_object()
        schedule_at = request.data.get('scheduled_publish_at')
        if schedule_at:
            from django.utils.dateparse import parse_datetime
            dt = parse_datetime(schedule_at)
            if not dt or dt <= timezone.now():
                raise ValidationError({'scheduled_publish_at': 'Scheduled publish time must be in the future.'})
            obj.status = 'scheduled'
            obj.scheduled_publish_at = dt
            obj.updated_by = request.user
            obj.save()
            record_audit_log(request=request, action='update', resource_type='blog_article', resource_id=obj.id, summary=f'Scheduled article "{obj.title}"')
            return Response(self.get_serializer(obj).data)

        obj.published_html = obj.draft_html
        obj.status = 'published'
        obj.published_at = obj.published_at or timezone.now()
        obj.scheduled_publish_at = None
        obj.updated_by = request.user
        obj.save()
        self._record_revision(obj, build_revision_snapshot(obj), 'published', request.user, 'Published article')
        record_audit_log(request=request, action='publish', resource_type='blog_article', resource_id=obj.id, summary=f'Published article "{obj.title}"')
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=['post'])
    def unpublish(self, request, pk=None):
        if not user_has_capability(request.user, 'cms.publish'):
            return Response({'detail': 'Publish permission required.'}, status=status.HTTP_403_FORBIDDEN)
        obj = self.get_object()
        obj.status = 'draft'
        obj.scheduled_publish_at = None
        obj.save()
        record_audit_log(request=request, action='unpublish', resource_type='blog_article', resource_id=obj.id, summary=f'Unpublished article "{obj.title}"')
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=['post'])
    def restore(self, request, pk=None):
        obj = self.get_object()
        ct = ContentType.objects.get_for_model(BlogArticle)
        rev = get_object_or_404(ContentRevision, pk=request.data.get('revision_id'), content_type=ct, object_id=str(obj.pk))
        snap = rev.snapshot or {}
        for field in ('title', 'excerpt', 'draft_html', 'tags_csv', 'author_name', 'read_time', 'related_product_slug', 'seo_title', 'seo_description', 'keywords', 'og_image_url', 'canonical_url'):
            if field in snap:
                setattr(obj, field, snap[field])
        obj.save()
        record_audit_log(request=request, action='restore', resource_type='blog_article', resource_id=obj.id, summary=f'Restored revision #{rev.revision_number} for "{obj.title}"')
        return Response(self.get_serializer(obj).data)


class PanelSEOConfigViewSet(RevisionMixin, viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'seo.view',
        'POST': 'seo.edit',
        'PUT': 'seo.edit',
        'PATCH': 'seo.edit',
        'DELETE': 'cms.delete',
    }
    resource_type_key = 'seo_config'
    serializer_class = SEOConfigurationSerializer
    queryset = SEOConfiguration.objects.select_related('og_image').order_by('route_path')

    def perform_create(self, serializer):
        obj = serializer.save()
        self._record_revision(obj, build_revision_snapshot(obj), obj.status, self.request.user, 'SEO config created')
        record_audit_log(request=self.request, action='create', resource_type='seo_config', resource_id=obj.route_path, summary=f'Created SEO config for {obj.route_path}')

    def perform_update(self, serializer):
        obj = serializer.save()
        self._record_revision(obj, build_revision_snapshot(obj), obj.status, self.request.user, 'SEO config updated')
        record_audit_log(request=self.request, action='update', resource_type='seo_config', resource_id=obj.route_path, summary=f'Updated SEO metadata for {obj.route_path}')

    def perform_destroy(self, instance):
        if instance.is_protected_route:
            raise ValidationError('Core indexable system route SEO configs cannot be deleted.')
        route = instance.route_path
        sid = instance.id
        instance.delete()
        record_audit_log(request=self.request, action='delete', resource_type='seo_config', resource_id=sid, summary=f'Deleted SEO config "{route}"')

    @action(detail=True, methods=['post'])
    def publish(self, request, pk=None):
        if not user_has_capability(request.user, 'cms.publish') and not user_has_capability(request.user, 'seo.edit'):
            return Response({'detail': 'Publish permission required.'}, status=status.HTTP_403_FORBIDDEN)
        obj = self.get_object()
        obj.status = 'published'
        obj.published_at = timezone.now()
        obj.save()
        record_audit_log(request=request, action='publish', resource_type='seo_config', resource_id=obj.route_path, summary=f'Published SEO metadata for {obj.route_path}')
        return Response(self.get_serializer(obj).data)


class PanelConversionWidgetViewSet(viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'marketing.view',
        'POST': 'marketing.manage',
        'PUT': 'marketing.manage',
        'PATCH': 'marketing.manage',
        'DELETE': 'marketing.manage',
    }
    serializer_class = ConversionWidgetSerializer
    queryset = ConversionWidget.objects.all().order_by('widget_type', 'id')

    def perform_update(self, serializer):
        obj = serializer.save()
        record_audit_log(request=self.request, action='update', resource_type='conversion_widget', resource_id=obj.key, summary=f'Saved draft conversion widget "{obj.key}"')

    @action(detail=True, methods=['post'])
    def publish(self, request, pk=None):
        obj = self.get_object()
        obj.published_config = obj.draft_config
        obj.status = 'published'
        obj.save()
        record_audit_log(request=request, action='publish', resource_type='conversion_widget', resource_id=obj.key, summary=f'Published CTA/popup widget "{obj.key}"')
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=['post'])
    def unpublish(self, request, pk=None):
        obj = self.get_object()
        obj.is_active = False
        obj.status = 'draft'
        obj.save()
        record_audit_log(request=request, action='unpublish', resource_type='conversion_widget', resource_id=obj.key, summary=f'Unpublished CTA/popup widget "{obj.key}"')
        return Response(self.get_serializer(obj).data)


class PanelMediaAssetViewSet(viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'media.view',
        'POST': 'media.manage',
        'PUT': 'media.manage',
        'PATCH': 'media.manage',
        'DELETE': 'media.delete',
    }
    serializer_class = MediaAssetSerializer
    queryset = MediaAsset.objects.all().order_by('-created_at', 'id')

    def get_queryset(self):
        qs = super().get_queryset()
        media_type = self.request.query_params.get('media_type')
        q = self.request.query_params.get('q')
        unused = self.request.query_params.get('unused')
        if media_type:
            qs = qs.filter(media_type=media_type)
        if q:
            qs = qs.filter(Q(title__icontains=q) | Q(alt_text__icontains=q))
        if unused == 'true':
            unused_ids = [asset.id for asset in qs if not asset.find_references()]
            qs = qs.filter(id__in=unused_ids)
        return qs

    def perform_create(self, serializer):
        obj = serializer.save(uploaded_by=self.request.user)
        record_audit_log(request=self.request, action='media_upload', resource_type='media_asset', resource_id=obj.id, summary=f'Uploaded media asset "{obj.title}" ({obj.mime_type or obj.media_type})')

    def perform_update(self, serializer):
        obj = serializer.save()
        record_audit_log(request=self.request, action='update', resource_type='media_asset', resource_id=obj.id, summary=f'Updated metadata for media asset "{obj.title}"')

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        refs = instance.find_references()
        force = request.query_params.get('force') == 'true'
        if refs and not force:
            return Response(
                {
                    'detail': 'Media asset is referenced by published/draft content. Replace references or pass ?force=true to confirm.',
                    'references': refs,
                },
                status=status.HTTP_409_CONFLICT,
            )
        title = instance.title
        mid = instance.id
        if instance.file:
            instance.file.delete(save=False)
        instance.delete()
        record_audit_log(request=request, action='media_delete', resource_type='media_asset', resource_id=mid, summary=f'Deleted media asset "{title}"')
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=['get'])
    def references(self, request, pk=None):
        instance = self.get_object()
        return Response({'id': instance.id, 'references': instance.find_references()})

    @action(detail=True, methods=['post'])
    def replace(self, request, pk=None):
        instance = self.get_object()
        uploaded = request.FILES.get('file')
        if not uploaded:
            raise ValidationError({'file': 'A replacement file is required.'})
        serializer = self.get_serializer(instance, data={'file': uploaded}, partial=True)
        serializer.is_valid(raise_exception=True)
        if instance.file:
            instance.file.delete(save=False)
        serializer.save()
        record_audit_log(request=request, action='media_replace', resource_type='media_asset', resource_id=instance.id, summary=f'Replaced underlying file for "{instance.title}"')
        return Response(serializer.data)


class PanelLeadViewSet(viewsets.ModelViewSet):
    permission_classes = [IsPanelUser, HasPanelCapability]
    capability_by_method = {
        'GET': 'leads.view',
        'PATCH': 'leads.manage',
        'PUT': 'leads.manage',
        'DELETE': 'users.manage',
    }
    serializer_class = PanelLeadSerializer
    http_method_names = ['get', 'patch', 'put', 'delete']

    def get_queryset(self):
        qs = Enquiry.objects.all().order_by('-created_at')
        st = self.request.query_params.get('status')
        etype = self.request.query_params.get('enquiry_type')
        q = self.request.query_params.get('q')
        if st:
            qs = qs.filter(status=st)
        if etype:
            qs = qs.filter(enquiry_type=etype)
        if q:
            qs = qs.filter(
                dj_models.Q(full_name__icontains=q)
                | dj_models.Q(company_name__icontains=q)
                | dj_models.Q(email__icontains=q)
                | dj_models.Q(phone__icontains=q)
                | dj_models.Q(subject__icontains=q)
            )
        return qs

    def perform_update(self, serializer):
        before = {'status': self.get_object().status, 'admin_notes': self.get_object().admin_notes}
        obj = serializer.save()
        record_audit_log(
            request=self.request,
            action='update',
            resource_type='lead',
            resource_id=obj.id,
            summary=f'Updated lead #{obj.id} status to "{obj.status}"',
            before_data=before,
            after_data={'status': obj.status, 'admin_notes': obj.admin_notes},
        )

    @action(detail=False, methods=['get'])
    def export(self, request):
        if not user_has_capability(request.user, 'leads.export'):
            return Response({'detail': 'Lead export permission required.'}, status=status.HTTP_403_FORBIDDEN)
        qs = self.get_queryset()
        response = HttpResponse(content_type='text/csv')
        response['Content-Disposition'] = 'attachment; filename="kdr_leads_export.csv"'
        writer = csv.writer(response)
        writer.writerow([
            'Lead ID', 'Created At', 'Status', 'Full Name', 'Organization / City',
            'Phone', 'Email', 'Preferred Contact', 'Interest', 'Context',
            'Source Page', 'UTM Source', 'UTM Medium', 'UTM Campaign', 'Engagement Score', 'Subject', 'Message',
        ])
        count = 0
        for obj in qs:
            count += 1
            writer.writerow([
                obj.id,
                obj.created_at.isoformat(),
                _csv_safe(obj.status),
                _csv_safe(obj.full_name),
                _csv_safe(obj.company_name),
                _csv_safe(obj.phone),
                _csv_safe(obj.email),
                _csv_safe(obj.preferred_contact_method),
                _csv_safe(obj.enquiry_type),
                _csv_safe(obj.requirement_context),
                _csv_safe(obj.source_page),
                _csv_safe(obj.utm_source),
                _csv_safe(obj.utm_medium),
                _csv_safe(obj.utm_campaign),
                obj.engagement_score,
                _csv_safe(obj.subject),
                _csv_safe(obj.message),
            ])
        record_audit_log(
            request=request,
            action='lead_export',
            resource_type='lead',
            summary=f'Exported {count} lead records to CSV',
        )
        return response


def _canonical_route(path_str: str) -> str:
    clean = '/' + (path_str or '').strip().lstrip('/')
    if clean != '/' and not clean.endswith('/'):
        clean += '/'
    return clean


class PublicSitemapXmlView(APIView):
    """
    Generates dynamic XML sitemap with 100% verified, indexable, canonical trailing-slash routes.
    Includes homepage, active products, services, published blog articles, and pages.
    Excludes drafts, scheduled content, admin, auth, and API endpoints.
    """
    permission_classes = [permissions.AllowAny]

    def get(self, request, *args, **kwargs):
        publish_due_scheduled_items()
        base = 'https://kdrsoftwares.in'
        now = timezone.now()
        today_str = now.strftime('%Y-%m-%d')

        urls = [
            {'loc': f'{base}/', 'lastmod': today_str, 'priority': '1.0', 'changefreq': 'weekly'},
            {'loc': f'{base}/about/', 'lastmod': today_str, 'priority': '0.80', 'changefreq': 'monthly'},
            {'loc': f'{base}/careers/', 'lastmod': today_str, 'priority': '0.70', 'changefreq': 'monthly'},
            {'loc': f'{base}/products/', 'lastmod': today_str, 'priority': '0.95', 'changefreq': 'weekly'},
            {'loc': f'{base}/products/officeflow/plans/starter/', 'lastmod': today_str, 'priority': '0.85', 'changefreq': 'monthly'},
            {'loc': f'{base}/products/officeflow/plans/growth/', 'lastmod': today_str, 'priority': '0.85', 'changefreq': 'monthly'},
            {'loc': f'{base}/products/officeflow/plans/pro/', 'lastmod': today_str, 'priority': '0.85', 'changefreq': 'monthly'},
            {'loc': f'{base}/services/', 'lastmod': today_str, 'priority': '0.95', 'changefreq': 'weekly'},
            {'loc': f'{base}/tools/', 'lastmod': today_str, 'priority': '0.90', 'changefreq': 'weekly'},
            {'loc': f'{base}/blog/', 'lastmod': today_str, 'priority': '0.85', 'changefreq': 'weekly'},
            {'loc': f'{base}/portfolio/', 'lastmod': today_str, 'priority': '0.80', 'changefreq': 'monthly'},
            {'loc': f'{base}/privacy/', 'lastmod': today_str, 'priority': '0.40', 'changefreq': 'yearly'},
            {'loc': f'{base}/terms/', 'lastmod': today_str, 'priority': '0.40', 'changefreq': 'yearly'},
            {'loc': f'{base}/cookies/', 'lastmod': today_str, 'priority': '0.35', 'changefreq': 'yearly'},
            {'loc': f'{base}/refund-policy/', 'lastmod': today_str, 'priority': '0.35', 'changefreq': 'yearly'},
        ]

        for p in Product.objects.filter(is_published=True).order_by('display_order', 'id'):
            urls.append({
                'loc': f'{base}{_canonical_route(f"/products/{p.slug}")}',
                'lastmod': p.updated_at.strftime('%Y-%m-%d'),
                'priority': '0.95' if p.slug in ('officeflow', 'formflow') else '0.90',
                'changefreq': 'weekly',
            })

        for s in Service.objects.filter(is_active=True).order_by('display_order', 'id'):
            urls.append({
                'loc': f'{base}{_canonical_route(f"/services/{s.slug}")}',
                'lastmod': today_str,
                'priority': '0.85',
                'changefreq': 'monthly',
            })

        for t in Tool.objects.filter(is_published=True).order_by('display_order', 'id'):
            urls.append({
                'loc': f'{base}{_canonical_route(f"/tools/{t.slug}")}',
                'lastmod': t.updated_at.strftime('%Y-%m-%d'),
                'priority': '0.85',
                'changefreq': 'monthly',
            })

        for a in BlogArticle.objects.filter(status='published', published_at__lte=now).order_by('-published_at', 'id'):
            urls.append({
                'loc': f'{base}{_canonical_route(f"/blog/{a.slug}")}',
                'lastmod': (a.updated_at or a.published_at).strftime('%Y-%m-%d'),
                'priority': '0.80',
                'changefreq': 'monthly',
            })

        for pg in Page.objects.filter(status='published', is_system_route=False, published_at__lte=now).order_by('id'):
            urls.append({
                'loc': f'{base}{_canonical_route(f"/pages/{pg.slug}")}',
                'lastmod': (pg.updated_at or pg.published_at).strftime('%Y-%m-%d'),
                'priority': '0.60',
                'changefreq': 'monthly',
            })

        seen_locs = set()
        xml_lines = [
            '<?xml version="1.0" encoding="UTF-8"?>',
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ]
        for u in urls:
            if u['loc'] in seen_locs:
                continue
            seen_locs.add(u['loc'])
            xml_lines.append('  <url>')
            xml_lines.append(f"    <loc>{u['loc']}</loc>")
            if 'lastmod' in u:
                xml_lines.append(f"    <lastmod>{u['lastmod']}</lastmod>")
            if 'changefreq' in u:
                xml_lines.append(f"    <changefreq>{u['changefreq']}</changefreq>")
            if 'priority' in u:
                xml_lines.append(f"    <priority>{u['priority']}</priority>")
            xml_lines.append('  </url>')
        xml_lines.append('</urlset>')

        return HttpResponse('\n'.join(xml_lines), content_type='application/xml')


