import hashlib
import secrets
from datetime import timedelta
from django.conf import settings
from django.contrib.contenttypes.fields import GenericForeignKey
from django.contrib.contenttypes.models import ContentType
from django.db import models
from django.utils import timezone


PUBLISH_STATUS_CHOICES = [
    ('draft', 'Draft'),
    ('published', 'Published'),
    ('scheduled', 'Scheduled'),
]


class MediaAsset(models.Model):
    MEDIA_TYPES = [
        ('image', 'Image'),
        ('svg', 'SVG Graphic'),
        ('video', 'Video'),
        ('document', 'Document'),
    ]

    title = models.CharField(max_length=180)
    slug = models.SlugField(max_length=180, unique=True)
    file = models.FileField(upload_to='cms/media/%Y/%m/', blank=True, null=True)
    external_url = models.CharField(
        max_length=500,
        blank=True,
        default='',
        help_text='For built-in public brand assets served cleanly from CDN/static paths',
    )
    media_type = models.CharField(max_length=20, choices=MEDIA_TYPES, default='image', db_index=True)
    mime_type = models.CharField(max_length=80, blank=True, default='')
    alt_text = models.CharField(max_length=255, blank=True, default='')
    description = models.TextField(blank=True, default='')
    width = models.PositiveIntegerField(null=True, blank=True)
    height = models.PositiveIntegerField(null=True, blank=True)
    file_size = models.PositiveIntegerField(default=0)
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='uploaded_media_assets',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at', 'id']

    def get_public_url(self) -> str:
        if self.file:
            return self.file.url
        return self.external_url

    def find_references(self) -> list[dict]:
        """Inspect active CMS tables to prevent silent deletion of referenced media."""
        refs: list[dict] = []
        target_urls = {u for u in (self.get_public_url(), self.external_url) if u}

        for page in self.referenced_pages.all():
            refs.append({'type': 'Page', 'id': page.id, 'label': page.title})
        for post in self.referenced_articles.all():
            refs.append({'type': 'BlogArticle', 'id': post.id, 'label': post.title})
        for seo in self.referenced_seo_configs.all():
            refs.append({'type': 'SEOConfiguration', 'id': seo.id, 'label': seo.route_path})

        if target_urls:
            for sec in HomepageSection.objects.all():
                blob = f'{sec.draft_payload} {sec.published_payload}'
                if any(u in blob for u in target_urls):
                    refs.append({'type': 'HomepageSection', 'id': sec.id, 'label': sec.section_key})

        return refs

    def __str__(self) -> str:
        return f'{self.title} ({self.media_type})'


class HomepageSection(models.Model):
    SECTION_CHOICES = [
        ('hero', 'Hero Section'),
        ('trust', 'Trust & Why Choose Section'),
        ('about', 'About & Engineering Philosophy'),
        ('products', 'Products Showcase Section'),
        ('services', 'Services Section'),
        ('statistics', 'Impact Statistics Section'),
        ('portfolio', 'Portfolio Showcase Section'),
        ('pricing', 'Pricing Plans Section'),
        ('faq', 'FAQ Section'),
        ('contact', 'Contact & Map Section'),
        ('footer', 'Footer Configuration'),
    ]

    section_key = models.CharField(max_length=40, choices=SECTION_CHOICES, unique=True)
    title = models.CharField(max_length=150)
    draft_payload = models.JSONField(default=dict)
    published_payload = models.JSONField(default=dict)
    draft_visible = models.BooleanField(default=True)
    is_visible = models.BooleanField(default=True)
    status = models.CharField(max_length=20, choices=PUBLISH_STATUS_CHOICES, default='published', db_index=True)
    display_order = models.PositiveIntegerField(default=0)
    scheduled_publish_at = models.DateTimeField(null=True, blank=True)
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    published_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['display_order', 'id']

    def __str__(self) -> str:
        return f'{self.title} [{self.section_key}]'


class Page(models.Model):
    PROTECTED_SYSTEM_SLUGS = {
        'home',
        'products',
        'services',
        'portfolio',
        'blog',
        'privacy',
        'terms',
    }

    title = models.CharField(max_length=180)
    slug = models.SlugField(max_length=180, unique=True)
    is_system_route = models.BooleanField(default=False)
    summary = models.TextField(blank=True, default='')
    draft_sections = models.JSONField(default=list)
    published_sections = models.JSONField(default=list)
    hero_image = models.ForeignKey(
        MediaAsset,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='referenced_pages',
    )
    cta_label = models.CharField(max_length=80, blank=True, default='')
    cta_url = models.CharField(max_length=255, blank=True, default='')
    status = models.CharField(max_length=20, choices=PUBLISH_STATUS_CHOICES, default='draft', db_index=True)
    scheduled_publish_at = models.DateTimeField(null=True, blank=True)
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    published_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['title', 'id']

    def __str__(self) -> str:
        return f'{self.title} (/{self.slug})'


class NavigationItem(models.Model):
    LOCATION_CHOICES = [
        ('header', 'Primary Header Nav'),
        ('header_products', 'Header Products Dropdown'),
        ('footer_products', 'Footer — Products'),
        ('footer_services', 'Footer — Services'),
        ('footer_tools', 'Footer — Tools'),
        ('footer_company', 'Footer — Company & Legal'),
    ]

    location = models.CharField(max_length=32, choices=LOCATION_CHOICES, db_index=True)
    parent = models.ForeignKey(
        'self',
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='children',
    )
    label = models.CharField(max_length=80)
    url = models.CharField(max_length=255)
    description = models.CharField(max_length=180, blank=True, default='')
    is_external = models.BooleanField(default=False)
    open_in_new_tab = models.BooleanField(default=False)
    is_visible = models.BooleanField(default=True)
    is_published = models.BooleanField(default=True)
    display_order = models.PositiveIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['location', 'display_order', 'id']

    def __str__(self) -> str:
        return f'[{self.location}] {self.label} -> {self.url}'


class BlogCategory(models.Model):
    name = models.CharField(max_length=80)
    slug = models.SlugField(max_length=80, unique=True)
    description = models.CharField(max_length=255, blank=True, default='')

    class Meta:
        ordering = ['name']

    def __str__(self) -> str:
        return self.name


class BlogArticle(models.Model):
    title = models.CharField(max_length=220)
    slug = models.SlugField(max_length=220, unique=True)
    category = models.ForeignKey(
        BlogCategory,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='articles',
    )
    tags_csv = models.CharField(max_length=255, blank=True, default='')
    author_name = models.CharField(max_length=120, default='KDR Softwares Engineering Team')
    read_time = models.CharField(max_length=40, default='5 min read')
    excerpt = models.TextField(blank=True, default='')
    draft_html = models.TextField(blank=True, default='')
    published_html = models.TextField(blank=True, default='')
    featured_image = models.ForeignKey(
        MediaAsset,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='referenced_articles',
    )
    featured_image_url = models.CharField(max_length=500, blank=True, default='')
    related_product_slug = models.CharField(max_length=80, blank=True, default='')
    related_articles = models.ManyToManyField('self', symmetrical=False, blank=True)
    internal_links = models.JSONField(default=list, blank=True)
    seo_title = models.CharField(max_length=255, blank=True, default='')
    seo_description = models.TextField(blank=True, default='')
    keywords = models.CharField(max_length=400, blank=True, default='')
    og_image_url = models.CharField(max_length=500, blank=True, default='')
    canonical_url = models.CharField(max_length=300, blank=True, default='')
    status = models.CharField(max_length=20, choices=PUBLISH_STATUS_CHOICES, default='draft', db_index=True)
    scheduled_publish_at = models.DateTimeField(null=True, blank=True)
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    published_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-published_at', '-created_at', 'id']

    def __str__(self) -> str:
        return self.title


class SEOConfiguration(models.Model):
    route_path = models.CharField(
        max_length=255,
        unique=True,
        help_text='Canonical path starting with / (e.g. /, /products/cardflow, /services/web-development)',
    )
    page_label = models.CharField(max_length=150)
    is_protected_route = models.BooleanField(default=False)
    seo_title = models.CharField(max_length=255)
    meta_description = models.TextField(blank=True, default='')
    keywords = models.CharField(max_length=500, blank=True, default='')
    canonical_url = models.CharField(max_length=300)
    robots_directive = models.CharField(max_length=80, default='index,follow')
    og_title = models.CharField(max_length=255, blank=True, default='')
    og_description = models.TextField(blank=True, default='')
    og_image = models.ForeignKey(
        MediaAsset,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='referenced_seo_configs',
    )
    og_image_url = models.CharField(max_length=500, default='https://kdrsoftwares.in/og-image.png')
    twitter_title = models.CharField(max_length=255, blank=True, default='')
    twitter_description = models.TextField(blank=True, default='')
    twitter_image_url = models.CharField(max_length=500, blank=True, default='')
    schema_type = models.CharField(max_length=60, blank=True, default='WebPage')
    schema_json = models.JSONField(default=dict, blank=True)
    draft_data = models.JSONField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=PUBLISH_STATUS_CHOICES, default='published', db_index=True)
    published_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['route_path']

    def __str__(self) -> str:
        return f'{self.route_path} — {self.seo_title[:50]}'


class ConversionWidget(models.Model):
    WIDGET_TYPES = [
        ('whatsapp', 'WhatsApp Desk CTA'),
        ('cta_button', 'Primary / Quote CTA Config'),
        ('announcement_bar', 'Top Announcement Bar'),
        ('exit_intent', 'Exit-Intent Prompt'),
        ('scroll_prompt', 'Scroll-Triggered Prompt'),
        ('time_prompt', 'Time-Delayed Prompt'),
        ('contextual_prompt', 'Contextual Product Prompt'),
    ]

    key = models.SlugField(max_length=80, unique=True)
    widget_type = models.CharField(max_length=32, choices=WIDGET_TYPES, db_index=True)
    title = models.CharField(max_length=150)
    draft_config = models.JSONField(default=dict)
    published_config = models.JSONField(default=dict)
    is_active = models.BooleanField(default=True)
    status = models.CharField(max_length=20, choices=PUBLISH_STATUS_CHOICES, default='published', db_index=True)
    scheduled_start = models.DateTimeField(null=True, blank=True)
    scheduled_end = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['widget_type', 'id']

    def __str__(self) -> str:
        return f'{self.title} [{self.widget_type}]'


class ContentRevision(models.Model):
    content_type = models.ForeignKey(ContentType, on_delete=models.CASCADE)
    object_id = models.CharField(max_length=64, db_index=True)
    content_object = GenericForeignKey('content_type', 'object_id')
    object_repr = models.CharField(max_length=200)
    revision_number = models.PositiveIntegerField(default=1)
    status_label = models.CharField(max_length=32, default='draft')
    snapshot = models.JSONField(default=dict)
    note = models.CharField(max_length=255, blank=True, default='')
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at', '-id']
        indexes = [
            models.Index(fields=['content_type', 'object_id', '-revision_number']),
        ]

    @classmethod
    def create_snapshot(cls, obj, *, snapshot: dict, status_label: str, user=None, note: str = ''):
        ct = ContentType.objects.get_for_model(obj.__class__)
        last = cls.objects.filter(content_type=ct, object_id=str(obj.pk)).order_by('-revision_number').first()
        next_num = (last.revision_number + 1) if last else 1
        return cls.objects.create(
            content_type=ct,
            object_id=str(obj.pk),
            object_repr=str(obj)[:200],
            revision_number=next_num,
            status_label=status_label,
            snapshot=snapshot,
            note=note[:255],
            created_by=user if (user and getattr(user, 'is_authenticated', False)) else None,
        )


class PreviewToken(models.Model):
    token_hash = models.CharField(max_length=64, unique=True, db_index=True)
    resource_type = models.CharField(max_length=40)
    object_id = models.CharField(max_length=64)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='cms_preview_tokens'
    )
    expires_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)

    @classmethod
    def issue(cls, *, resource_type: str, object_id: str, user, minutes: int = 45) -> tuple['PreviewToken', str]:
        raw = secrets.token_urlsafe(32)
        digest = hashlib.sha256(raw.encode('utf-8')).hexdigest()
        obj = cls.objects.create(
            token_hash=digest,
            resource_type=resource_type,
            object_id=str(object_id),
            created_by=user,
            expires_at=timezone.now() + timedelta(minutes=minutes),
        )
        return obj, raw

    @classmethod
    def resolve(cls, raw_token: str):
        if not raw_token:
            return None
        digest = hashlib.sha256(raw_token.encode('utf-8')).hexdigest()
        obj = cls.objects.filter(token_hash=digest, expires_at__gt=timezone.now()).first()
        return obj


class EmailTemplate(models.Model):
    TEMPLATE_TYPES = [
        ('enquiry_ack', 'Enquiry Acknowledgement'),
        ('contact_confirm', 'Contact Confirmation'),
        ('demo_request', 'Demo Request Schedule'),
        ('admin_notify', 'Admin Lead Notification'),
        ('transactional', 'Transactional / Custom Template'),
    ]

    name = models.CharField(max_length=150)
    template_key = models.SlugField(max_length=80, unique=True)
    template_type = models.CharField(
        max_length=40,
        choices=TEMPLATE_TYPES,
        default='enquiry_ack',
        db_index=True,
    )
    subject = models.CharField(max_length=255)
    body_text = models.TextField(
        help_text='Plaintext template supporting placeholder variables e.g. {{full_name}}, {{email}}, {{product_interest}}, {{lead_id}}'
    )
    body_html = models.TextField(
        blank=True,
        default='',
        help_text='HTML version for rich email presentation',
    )
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['name', 'id']

    def __str__(self) -> str:
        return f'{self.name} [{self.template_key}]'


