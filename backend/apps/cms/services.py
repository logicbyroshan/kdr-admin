from django.contrib.contenttypes.models import ContentType
from django.utils import timezone
from apps.core.models import SiteSettings
from apps.products.models import Product
from apps.services.models import Service
from apps.tools.models import Tool
from .models import (
    BlogArticle,
    ContentRevision,
    HomepageSection,
    Page,
    SEOConfiguration,
)


def publish_due_scheduled_items() -> int:
    """Promote scheduled items whose scheduled_publish_at timestamp has passed."""
    now = timezone.now()
    count = 0

    for sec in HomepageSection.objects.filter(status='scheduled', scheduled_publish_at__lte=now):
        sec.published_payload = sec.draft_payload
        sec.is_visible = sec.draft_visible
        sec.status = 'published'
        sec.published_at = now
        sec.scheduled_publish_at = None
        sec.save()
        count += 1

    for page in Page.objects.filter(status='scheduled', scheduled_publish_at__lte=now):
        page.published_sections = page.draft_sections
        page.status = 'published'
        page.published_at = now
        page.scheduled_publish_at = None
        page.save()
        count += 1

    for article in BlogArticle.objects.filter(status='scheduled', scheduled_publish_at__lte=now):
        article.published_html = article.draft_html
        article.status = 'published'
        article.published_at = now
        article.scheduled_publish_at = None
        article.save()
        count += 1

    return count


def build_revision_snapshot(obj) -> dict:
    if isinstance(obj, HomepageSection):
        return {
            'title': obj.title,
            'draft_payload': obj.draft_payload,
            'draft_visible': obj.draft_visible,
            'display_order': obj.display_order,
        }
    if isinstance(obj, Page):
        return {
            'title': obj.title,
            'summary': obj.summary,
            'draft_sections': obj.draft_sections,
            'cta_label': obj.cta_label,
            'cta_url': obj.cta_url,
            'hero_image_id': obj.hero_image_id,
        }
    if isinstance(obj, BlogArticle):
        return {
            'title': obj.title,
            'excerpt': obj.excerpt,
            'draft_html': obj.draft_html,
            'tags_csv': obj.tags_csv,
            'author_name': obj.author_name,
            'read_time': obj.read_time,
            'related_product_slug': obj.related_product_slug,
            'seo_title': obj.seo_title,
            'seo_description': obj.seo_description,
            'keywords': obj.keywords,
            'og_image_url': obj.og_image_url,
            'canonical_url': obj.canonical_url,
        }
    if isinstance(obj, SEOConfiguration):
        return {
            'seo_title': obj.seo_title,
            'meta_description': obj.meta_description,
            'keywords': obj.keywords,
            'canonical_url': obj.canonical_url,
            'robots_directive': obj.robots_directive,
            'og_title': obj.og_title,
            'og_description': obj.og_description,
            'og_image_url': obj.og_image_url,
            'twitter_title': obj.twitter_title,
            'twitter_description': obj.twitter_description,
            'twitter_image_url': obj.twitter_image_url,
            'schema_type': obj.schema_type,
            'schema_json': obj.schema_json,
        }
    if isinstance(obj, Product):
        return obj.draft_payload or {
            'name': obj.name,
            'tagline': obj.tagline,
            'short_description': obj.short_description,
            'full_description': obj.full_description,
            'status': obj.status,
            'product_url': obj.product_url,
            'accent_color': obj.accent_color,
            'is_featured': obj.is_featured,
            'display_order': obj.display_order,
        }
    if isinstance(obj, Service):
        return obj.draft_payload or {
            'name': obj.name,
            'short_description': obj.short_description,
            'full_description': obj.full_description,
            'icon_name': obj.icon_name,
            'display_order': obj.display_order,
            'is_active': obj.is_active,
        }
    if isinstance(obj, Tool):
        return obj.draft_payload or {
            'name': obj.name,
            'role': obj.role,
            'tagline': obj.tagline,
            'badge': obj.badge,
            'status': obj.status,
            'accent_color': obj.accent_color,
            'logo_url': obj.logo_url,
            'starting_price': obj.starting_price,
            'platform': obj.platform,
            'audience': obj.audience,
            'short_description': obj.short_description,
            'long_description': obj.long_description,
            'license_name': obj.license_name,
            'license_price': obj.license_price,
            'license_price_display': obj.license_price_display,
            'license_billing_period': obj.license_billing_period,
            'license_tagline': obj.license_tagline,
            'license_features': obj.license_features,
            'stats': obj.stats,
            'workflow_headline': obj.workflow_headline,
            'workflow_subheadline': obj.workflow_subheadline,
            'workflow_steps': obj.workflow_steps,
            'key_highlights': obj.key_highlights,
            'features': obj.features,
            'system_requirements': obj.system_requirements,
            'faqs': obj.faqs,
            'display_order': obj.display_order,
            'is_published': obj.is_published,
        }
    if isinstance(obj, SiteSettings):
        return obj.draft_payload or {
            'company_name': obj.company_name,
            'tagline': obj.tagline,
            'hero_headline': obj.hero_headline,
            'hero_subheadline': obj.hero_subheadline,
            'hero_video_url': obj.hero_video_url,
            'footer_description': obj.footer_description,
            'general_email': obj.general_email,
            'support_email': obj.support_email,
            'location_text': obj.location_text,
            'map_embed_url': obj.map_embed_url,
            'social_linkedin': obj.social_linkedin,
            'social_twitter': obj.social_twitter,
            'social_github': obj.social_github,
            'social_youtube': obj.social_youtube,
            'meta_title': obj.meta_title,
            'meta_description': obj.meta_description,
        }
    return {}


def get_revisions_for(obj):
    ct = ContentType.objects.get_for_model(obj.__class__)
    return ContentRevision.objects.filter(content_type=ct, object_id=str(obj.pk)).order_by('-revision_number')

