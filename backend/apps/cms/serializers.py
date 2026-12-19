from rest_framework import serializers
from apps.core.models import SiteSettings, Statistic, TrustedClient
from apps.enquiries.models import Enquiry
from apps.faqs.models import FAQ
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
    SEOConfiguration,
)
from .validators import inspect_and_sanitize_media, sanitize_html, validate_safe_url, validate_schema_markup


class MediaAssetSerializer(serializers.ModelSerializer):
    public_url = serializers.SerializerMethodField()
    reference_count = serializers.SerializerMethodField()

    class Meta:
        model = MediaAsset
        fields = [
            'id',
            'title',
            'slug',
            'file',
            'external_url',
            'public_url',
            'media_type',
            'mime_type',
            'alt_text',
            'description',
            'width',
            'height',
            'file_size',
            'reference_count',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['media_type', 'mime_type', 'width', 'height', 'file_size', 'created_at', 'updated_at']

    def get_public_url(self, obj):
        return obj.get_public_url()

    def get_reference_count(self, obj):
        return len(obj.find_references())

    def validate(self, attrs):
        uploaded = attrs.get('file')
        if uploaded:
            meta = inspect_and_sanitize_media(uploaded)
            if meta['sanitized_file'] is not None:
                attrs['file'] = meta['sanitized_file']
            attrs['media_type'] = meta['media_type']
            attrs['mime_type'] = meta['mime_type']
            attrs['width'] = meta['width']
            attrs['height'] = meta['height']
            attrs['file_size'] = meta['file_size']
        elif attrs.get('external_url'):
            attrs['external_url'] = validate_safe_url(attrs['external_url'])
        return attrs


class HomepageSectionSerializer(serializers.ModelSerializer):
    class Meta:
        model = HomepageSection
        fields = [
            'id',
            'section_key',
            'title',
            'draft_payload',
            'published_payload',
            'draft_visible',
            'is_visible',
            'status',
            'display_order',
            'scheduled_publish_at',
            'published_at',
            'updated_at',
        ]
        read_only_fields = ['published_payload', 'is_visible', 'published_at', 'updated_at']


class PageSerializer(serializers.ModelSerializer):
    hero_image_url = serializers.SerializerMethodField()

    class Meta:
        model = Page
        fields = [
            'id',
            'title',
            'slug',
            'is_system_route',
            'summary',
            'draft_sections',
            'published_sections',
            'hero_image',
            'hero_image_url',
            'cta_label',
            'cta_url',
            'status',
            'scheduled_publish_at',
            'published_at',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['is_system_route', 'published_sections', 'published_at', 'created_at', 'updated_at']

    def get_hero_image_url(self, obj):
        return obj.hero_image.get_public_url() if obj.hero_image else ''

    def validate_slug(self, value):
        cleaned = value.strip().lower()
        if self.instance and self.instance.is_system_route and cleaned != self.instance.slug:
            raise serializers.ValidationError('Protected system route slugs cannot be altered.')
        if not self.instance and cleaned in Page.PROTECTED_SYSTEM_SLUGS:
            raise serializers.ValidationError('This slug is reserved by a system route.')
        return cleaned

    def validate_cta_url(self, value):
        return validate_safe_url(value)

    def validate_draft_sections(self, sections):
        if not isinstance(sections, list):
            raise serializers.ValidationError('Page sections must be a structured list.')
        cleaned = []
        for idx, sec in enumerate(sections):
            if not isinstance(sec, dict):
                raise serializers.ValidationError(f'Section #{idx + 1} must be an object.')
            sec_copy = dict(sec)
            if 'html' in sec_copy and isinstance(sec_copy['html'], str):
                sec_copy['html'] = sanitize_html(sec_copy['html'])
            if 'cta_url' in sec_copy and isinstance(sec_copy['cta_url'], str):
                sec_copy['cta_url'] = validate_safe_url(sec_copy['cta_url'])
            cleaned.append(sec_copy)
        return cleaned


class NavigationItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = NavigationItem
        fields = [
            'id',
            'location',
            'parent',
            'label',
            'url',
            'description',
            'is_external',
            'open_in_new_tab',
            'is_visible',
            'is_published',
            'display_order',
            'updated_at',
        ]

    def validate_url(self, value):
        return validate_safe_url(value)


class BlogCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = BlogCategory
        fields = ['id', 'name', 'slug', 'description']


class BlogArticleSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)
    featured_image_resolved = serializers.SerializerMethodField()

    class Meta:
        model = BlogArticle
        fields = [
            'id',
            'title',
            'slug',
            'category',
            'category_name',
            'tags_csv',
            'author_name',
            'read_time',
            'excerpt',
            'draft_html',
            'published_html',
            'featured_image',
            'featured_image_url',
            'featured_image_resolved',
            'related_product_slug',
            'related_articles',
            'internal_links',
            'seo_title',
            'seo_description',
            'keywords',
            'og_image_url',
            'canonical_url',
            'status',
            'scheduled_publish_at',
            'published_at',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['published_html', 'published_at', 'created_at', 'updated_at']

    def get_featured_image_resolved(self, obj):
        if obj.featured_image:
            return obj.featured_image.get_public_url()
        return obj.featured_image_url

    def validate_draft_html(self, value):
        return sanitize_html(value)

    def validate_canonical_url(self, value):
        return validate_safe_url(value)


class SEOConfigurationSerializer(serializers.ModelSerializer):
    class Meta:
        model = SEOConfiguration
        fields = [
            'id',
            'route_path',
            'page_label',
            'is_protected_route',
            'seo_title',
            'meta_description',
            'keywords',
            'canonical_url',
            'robots_directive',
            'og_title',
            'og_description',
            'og_image',
            'og_image_url',
            'twitter_title',
            'twitter_description',
            'twitter_image_url',
            'schema_type',
            'schema_json',
            'draft_data',
            'status',
            'published_at',
            'updated_at',
        ]
        read_only_fields = ['is_protected_route', 'published_at', 'updated_at']

    def validate_route_path(self, value):
        cleaned = '/' + value.strip().lstrip('/')
        if any(cleaned.lower().startswith(bad) for bad in ('/robots.txt', '/sitemap.xml')):
            raise serializers.ValidationError('Core SEO infrastructure routes cannot be overwritten here.')
        return cleaned

    def validate_schema_json(self, value):
        validate_schema_markup(value)
        return value

    def validate_canonical_url(self, value):
        return validate_safe_url(value)


class ConversionWidgetSerializer(serializers.ModelSerializer):
    class Meta:
        model = ConversionWidget
        fields = [
            'id',
            'key',
            'widget_type',
            'title',
            'draft_config',
            'published_config',
            'is_active',
            'status',
            'scheduled_start',
            'scheduled_end',
            'updated_at',
        ]
        read_only_fields = ['published_config', 'updated_at']

    def validate_draft_config(self, cfg):
        if not isinstance(cfg, dict):
            raise serializers.ValidationError('Widget config must be a JSON object.')
        copy = dict(cfg)
        if 'destination_url' in copy:
            copy['destination_url'] = validate_safe_url(str(copy['destination_url']))
        # Enforce non-deceptive popup UX
        if copy.get('dismissible') is False:
            copy['dismissible'] = True
        cap = copy.get('frequency_cap_hours')
        if cap is not None and int(cap) < 1:
            raise serializers.ValidationError('Popup frequency cap must be at least 1 hour.')
        return copy


class ContentRevisionSerializer(serializers.ModelSerializer):
    created_by_username = serializers.CharField(source='created_by.username', read_only=True)

    class Meta:
        model = ContentRevision
        fields = [
            'id',
            'object_id',
            'object_repr',
            'revision_number',
            'status_label',
            'snapshot',
            'note',
            'created_by_username',
            'created_at',
        ]


class PanelProductFeatureSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductFeature
        fields = ['id', 'product', 'title', 'description', 'icon_name', 'is_roadmap', 'display_order']


class PanelProductScreenshotSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductScreenshot
        fields = ['id', 'product', 'caption', 'image', 'display_order']


class PanelProductSerializer(serializers.ModelSerializer):
    features = PanelProductFeatureSerializer(many=True, read_only=True)
    screenshots = PanelProductScreenshotSerializer(many=True, read_only=True)

    class Meta:
        model = Product
        fields = [
            'id',
            'name',
            'slug',
            'tagline',
            'short_description',
            'full_description',
            'status',
            'product_url',
            'logo',
            'cover_image',
            'accent_color',
            'is_featured',
            'is_published',
            'draft_payload',
            'display_order',
            'features',
            'screenshots',
            'created_at',
            'updated_at',
        ]

    def validate_product_url(self, value):
        return validate_safe_url(value)


class PanelServiceBenefitSerializer(serializers.ModelSerializer):
    class Meta:
        model = ServiceBenefit
        fields = ['id', 'service', 'title', 'description', 'display_order']


class PanelServiceSerializer(serializers.ModelSerializer):
    benefits = PanelServiceBenefitSerializer(many=True, read_only=True)

    class Meta:
        model = Service
        fields = [
            'id',
            'name',
            'slug',
            'short_description',
            'full_description',
            'icon_name',
            'cover_image',
            'display_order',
            'is_active',
            'draft_payload',
            'benefits',
            'created_at',
        ]


class PanelPricingPlanSerializer(serializers.ModelSerializer):
    def validate(self, attrs):
        product = attrs.get('product', getattr(self.instance, 'product_id', None))
        tool = attrs.get('tool', getattr(self.instance, 'tool_id', None))
        if product and tool:
            raise serializers.ValidationError({'tool': 'Choose either a product or a tool.'})
        return attrs

    product_name = serializers.CharField(source='product.name', read_only=True)
    tool_name = serializers.CharField(source='tool.name', read_only=True)

    class Meta:
        model = PricingPlan
        fields = [
            'id',
            'product',
            'product_name',
            'tool',
            'tool_name',
            'scope',
            'name',
            'price',
            'billing_period',
            'description',
            'features',
            'cta_text',
            'cta_url',
            'is_featured',
            'display_order',
            'is_published',
            'created_at',
        ]

    def validate_cta_url(self, value):
        return validate_safe_url(value)


class PanelFAQSerializer(serializers.ModelSerializer):
    class Meta:
        model = FAQ
        fields = ['id', 'question', 'answer', 'category', 'display_order', 'is_published', 'created_at']


class PanelPortfolioSerializer(serializers.ModelSerializer):
    class Meta:
        model = PortfolioProject
        fields = [
            'id',
            'title',
            'slug',
            'category',
            'client_or_context',
            'short_summary',
            'detailed_description',
            'technologies',
            'cover_image',
            'project_url',
            'is_featured',
            'display_order',
            'published_status',
            'created_at',
        ]

    def validate_project_url(self, value):
        return validate_safe_url(value)


class PanelToolSerializer(serializers.ModelSerializer):
    license = serializers.SerializerMethodField()

    class Meta:
        model = Tool
        fields = [
            'id',
            'name',
            'slug',
            'role',
            'tagline',
            'badge',
            'status',
            'accent_color',
            'logo',
            'logo_url',
            'starting_price',
            'platform',
            'audience',
            'short_description',
            'long_description',
            'license',
            'license_name',
            'license_price',
            'license_price_display',
            'license_billing_period',
            'license_tagline',
            'license_features',
            'stats',
            'workflow_headline',
            'workflow_subheadline',
            'workflow_steps',
            'key_highlights',
            'features',
            'system_requirements',
            'faqs',
            'display_order',
            'is_published',
            'draft_payload',
            'created_at',
            'updated_at',
        ]

    def get_license(self, obj):
        return {
            'name': obj.license_name,
            'price': obj.license_price,
            'price_display': obj.license_price_display,
            'billing_period': obj.license_billing_period,
            'tagline': obj.license_tagline,
            'features': obj.license_features or [],
        }

    def validate_logo_url(self, value):
        return validate_safe_url(value)


class PanelTestimonialSerializer(serializers.ModelSerializer):
    related_product_name = serializers.CharField(source='related_product.name', read_only=True)

    class Meta:
        model = Testimonial
        fields = [
            'id',
            'customer_name',
            'designation',
            'company',
            'testimonial_text',
            'image',
            'related_product',
            'related_product_name',
            'display_order',
            'is_published',
            'created_at',
        ]


class PanelStatisticSerializer(serializers.ModelSerializer):
    class Meta:
        model = Statistic
        fields = ['id', 'label', 'value', 'suffix', 'description', 'display_order', 'is_published', 'created_at']


class PanelTrustedClientSerializer(serializers.ModelSerializer):
    class Meta:
        model = TrustedClient
        fields = ['id', 'name', 'category', 'tag', 'summary', 'image', 'image_url', 'link_url', 'display_order', 'is_published']


class PanelSiteSettingsSerializer(serializers.ModelSerializer):
    site_name = serializers.ReadOnlyField(source='company_name')

    class Meta:
        model = SiteSettings
        fields = [
            'id',
            'company_name',
            'site_name',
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
            'draft_payload',
            'updated_at',
        ]


class PanelLeadSerializer(serializers.ModelSerializer):
    enquiry_type_display = serializers.CharField(source='get_enquiry_type_display', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)

    class Meta:
        model = Enquiry
        fields = [
            'id',
            'full_name',
            'company_name',
            'email',
            'phone',
            'enquiry_type',
            'enquiry_type_display',
            'subject',
            'message',
            'preferred_contact_method',
            'requirement_context',
            'source_page',
            'utm_source',
            'utm_medium',
            'utm_campaign',
            'engagement_score',
            'status',
            'status_display',
            'admin_notes',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id',
            'full_name',
            'company_name',
            'email',
            'phone',
            'enquiry_type',
            'subject',
            'message',
            'preferred_contact_method',
            'requirement_context',
            'source_page',
            'utm_source',
            'utm_medium',
            'utm_campaign',
            'engagement_score',
            'created_at',
            'updated_at',
        ]


