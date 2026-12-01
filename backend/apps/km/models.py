from django.conf import settings
from django.db import models
from django.utils import timezone


class KMCollection(models.Model):
    """
    Hierarchical collection/category tree for organizing knowledge records.
    """
    VISIBILITY_CHOICES = [
        ('company_wide', 'Company Wide'),
        ('team_only', 'Team Only'),
        ('restricted', 'Restricted'),
        ('private', 'Private'),
    ]

    name = models.CharField(max_length=150)
    slug = models.SlugField(max_length=160, unique=True, db_index=True)
    description = models.TextField(blank=True, default='')
    icon = models.CharField(max_length=60, default='Folder')
    parent = models.ForeignKey(
        'self',
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='children',
    )
    display_order = models.PositiveIntegerField(default=0)
    is_system = models.BooleanField(default=False)
    visibility = models.CharField(
        max_length=32,
        choices=VISIBILITY_CHOICES,
        default='company_wide',
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['display_order', 'name']
        verbose_name = 'KM Collection'
        verbose_name_plural = 'KM Collections'

    def __str__(self) -> str:
        if self.parent:
            return f'{self.parent.name} / {self.name}'
        return self.name


class KMArticle(models.Model):
    """
    Core Knowledge Management record.
    Unifies articles, technical documentation, architecture specs, APIs, DB schemas,
    SOPs, troubleshooting runbooks, incident reports, ADRs, projects, and configs.
    """
    RECORD_TYPES = [
        # Marketing & Sales Primary Types
        ('product_overview', 'Product Overview & Pitch'),
        ('comparison', 'Product Comparison & Cross-Sell'),
        ('playbook', 'Sales Playbook & Script'),
        ('objection', 'Objection Handling'),
        ('faq', 'Customer FAQ'),
        ('use_case', 'Customer Use Case / Case Study'),
        ('offer', 'Offer & Promotion'),
        ('brand_guideline', 'Brand Guidelines'),
        ('competitor', 'Competitor Intelligence'),
        ('marketing_copy', 'Marketing Copy & Templates'),
        # Restricted Internal / Technical Types
        ('article', 'General Article'),
        ('tech_doc', 'Technical Documentation'),
        ('architecture', 'Architecture & Design'),
        ('api_ref', 'API Reference'),
        ('db_model', 'Database & Data Model'),
        ('infrastructure', 'Infrastructure & Server'),
        ('deployment', 'Deployment & Release'),
        ('sop', 'Standard Operating Procedure (SOP)'),
        ('troubleshooting', 'Troubleshooting Runbook'),
        ('incident', 'Incident Report & Postmortem'),
        ('decision', 'Architecture Decision Record (ADR)'),
        ('project', 'Project Specification'),
        ('config', 'Configuration Registry'),
        ('glossary', 'Glossary Entry'),
    ]

    APPROVAL_STATUS_CHOICES = [
        ('draft', 'Draft'),
        ('in_review', 'In Review'),
        ('approved', 'Approved'),
        ('published', 'Published'),
        ('archived', 'Archived'),
    ]

    PRODUCT_SLUGS = [
        ('cardflow', 'CardFlow'),
        ('vidyaflow', 'VidyaFlow'),
        ('printflow', 'PrintFlow'),
        ('eazeflow', 'EazeFlow'),
        ('web_services', 'Web Services & Hosting'),
        ('infrastructure', 'Core Infrastructure'),
        ('corporate', 'Corporate & Operations'),
    ]

    STATUS_CHOICES = [
        ('draft', 'Draft'),
        ('in_review', 'In Review'),
        ('published', 'Published'),
        ('archived', 'Archived'),
    ]

    VISIBILITY_CHOICES = [
        ('company_wide', 'Company Wide'),
        ('team_only', 'Team Only'),
        ('restricted', 'Restricted'),
        ('private', 'Private'),
    ]

    title = models.CharField(max_length=255, db_index=True)
    slug = models.SlugField(max_length=255, db_index=True)
    summary = models.TextField(blank=True, default='')
    collection = models.ForeignKey(
        KMCollection,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='articles',
    )
    record_type = models.CharField(
        max_length=40,
        choices=RECORD_TYPES,
        default='article',
        db_index=True,
    )
    product_slug = models.CharField(
        max_length=40,
        choices=PRODUCT_SLUGS,
        blank=True,
        default='',
        db_index=True,
    )
    status = models.CharField(
        max_length=32,
        choices=STATUS_CHOICES,
        default='draft',
        db_index=True,
    )
    visibility = models.CharField(
        max_length=32,
        choices=VISIBILITY_CHOICES,
        default='company_wide',
        db_index=True,
    )
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='owned_km_articles',
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='authored_km_articles',
    )
    reviewer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='reviewing_km_articles',
    )
    tags = models.JSONField(default=list, blank=True)
    draft_content = models.TextField(blank=True, default='')
    published_content = models.TextField(blank=True, default='')
    version = models.PositiveIntegerField(default=1)
    word_count = models.PositiveIntegerField(default=0)

    # Verification & Review Schedule
    approval_status = models.CharField(
        max_length=24,
        choices=APPROVAL_STATUS_CHOICES,
        default='draft',
        db_index=True,
    )
    approved_at = models.DateTimeField(null=True, blank=True)
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='approved_km_articles',
    )
    is_verified = models.BooleanField(default=False, db_index=True)
    verified_at = models.DateTimeField(null=True, blank=True)
    verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='verified_km_articles',
    )
    last_reviewed_at = models.DateTimeField(null=True, blank=True)
    next_review_at = models.DateTimeField(null=True, blank=True, db_index=True)

    # Knowledge Governance, Language & Source-of-Truth Hierarchy
    synonyms = models.JSONField(default=list, blank=True)
    customer_audience = models.CharField(max_length=120, blank=True, default='')
    language = models.CharField(max_length=16, default='en', db_index=True)
    source_name = models.CharField(max_length=255, blank=True, default='')
    source_type = models.CharField(max_length=40, blank=True, default='manual')
    source_hierarchy_rank = models.PositiveSmallIntegerField(default=2, db_index=True)
    effective_date = models.DateField(null=True, blank=True)
    expiry_date = models.DateField(null=True, blank=True, db_index=True)

    # Type-Specific Extensible Metadata (e.g. incident severity, ADR status, HTTP method, server specs)
    metadata = models.JSONField(default=dict, blank=True)

    # Analytics & State
    view_count = models.PositiveIntegerField(default=0)
    is_pinned = models.BooleanField(default=False, db_index=True)
    is_deleted = models.BooleanField(default=False, db_index=True)
    deleted_at = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-is_pinned', '-updated_at', '-id']
        verbose_name = 'KM Article'
        verbose_name_plural = 'KM Articles'
        indexes = [
            models.Index(fields=['record_type', 'status']),
            models.Index(fields=['product_slug', 'status']),
            models.Index(fields=['is_deleted', 'status']),
        ]

    def __str__(self) -> str:
        return f'[{self.get_record_type_display()}] {self.title} (v{self.version})'

    def update_word_count(self):
        text = self.draft_content or self.published_content or ''
        self.word_count = len(text.split())

    def soft_delete(self):
        self.is_deleted = True
        self.deleted_at = timezone.now()
        self.save(update_fields=['is_deleted', 'deleted_at'])

    def restore(self):
        self.is_deleted = False
        self.deleted_at = None
        self.save(update_fields=['is_deleted', 'deleted_at'])


class KMRevision(models.Model):
    """
    Immutable version snapshot preserving complete change history.
    """
    article = models.ForeignKey(
        KMArticle,
        on_delete=models.CASCADE,
        related_name='revisions',
    )
    version = models.PositiveIntegerField()
    title = models.CharField(max_length=255)
    summary = models.TextField(blank=True, default='')
    content = models.TextField(blank=True, default='')
    metadata = models.JSONField(default=dict, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
    )
    change_summary = models.CharField(max_length=255, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-version', '-created_at']
        unique_together = [['article', 'version']]
        verbose_name = 'KM Revision'
        verbose_name_plural = 'KM Revisions'

    def __str__(self) -> str:
        return f'{self.article.title} - Revision v{self.version}'


class KMRelationship(models.Model):
    """
    Semantic bidirectional relationship between knowledge records.
    (e.g. CardFlow -> Architecture -> Django Backend -> Database Schema -> Deployment Guide)
    """
    RELATIONSHIP_TYPES = [
        ('relates_to', 'Relates To'),
        ('implements', 'Implements'),
        ('documents', 'Documents'),
        ('depends_on', 'Depends On'),
        ('troubleshoots', 'Troubleshoots'),
        ('decided_by', 'Decided By'),
        ('deployed_by', 'Deployed By'),
    ]

    source_article = models.ForeignKey(
        KMArticle,
        on_delete=models.CASCADE,
        related_name='outgoing_relationships',
    )
    target_article = models.ForeignKey(
        KMArticle,
        on_delete=models.CASCADE,
        related_name='incoming_relationships',
    )
    relationship_type = models.CharField(
        max_length=40,
        choices=RELATIONSHIP_TYPES,
        default='relates_to',
    )
    notes = models.CharField(max_length=255, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = [['source_article', 'target_article', 'relationship_type']]
        ordering = ['-created_at']
        verbose_name = 'KM Relationship'
        verbose_name_plural = 'KM Relationships'

    def __str__(self) -> str:
        return f'{self.source_article.title} -> [{self.get_relationship_type_display()}] -> {self.target_article.title}'


class KMDocument(models.Model):
    """
    Marketing asset & internal document repository with access controls, versioning, and approval state.
    """
    ASSET_TYPES = [
        ('brochure', 'Product Brochure'),
        ('screenshot', 'Product Screenshot'),
        ('demo_video', 'Demo Video'),
        ('walkthrough', 'Product Walkthrough'),
        ('logo', 'Logo / Brand Asset'),
        ('social_creative', 'Social Media Creative'),
        ('email_copy', 'Approved Email Copy'),
        ('whatsapp_copy', 'WhatsApp Template Copy'),
        ('ad_copy', 'Advertisement Copy'),
        ('presentation', 'Sales Presentation / Deck'),
        ('proposal_template', 'Proposal / Quotation Template'),
        ('other', 'General File / Attachment'),
    ]

    title = models.CharField(max_length=255)
    file = models.FileField(upload_to='km/documents/%Y/%m/')
    file_type = models.CharField(max_length=40, default='other')
    asset_type = models.CharField(max_length=32, choices=ASSET_TYPES, default='other', db_index=True)
    product_slug = models.CharField(max_length=40, blank=True, default='', db_index=True)
    version_label = models.CharField(max_length=32, default='v1.0')
    approval_status = models.CharField(
        max_length=24,
        choices=KMArticle.APPROVAL_STATUS_CHOICES,
        default='approved',
        db_index=True,
    )
    is_marketing_asset = models.BooleanField(default=True, db_index=True)
    mime_type = models.CharField(max_length=120, blank=True, default='')
    file_size = models.PositiveIntegerField(default=0)
    article = models.ForeignKey(
        KMArticle,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='attachments',
    )
    collection = models.ForeignKey(
        KMCollection,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='documents',
    )
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
    )
    visibility = models.CharField(
        max_length=32,
        choices=KMArticle.VISIBILITY_CHOICES,
        default='company_wide',
    )
    extracted_text = models.TextField(blank=True, default='')
    is_deleted = models.BooleanField(default=False)
    deleted_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = 'KM Document'
        verbose_name_plural = 'KM Documents'

    def __str__(self) -> str:
        return f'{self.title} ({self.file_type}, {self.file_size} bytes)'


class KMReadingHistory(models.Model):
    """
    Tracks user access history for 'Continue Reading' and 'Recently Viewed' sections.
    """
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='km_reading_history',
    )
    article = models.ForeignKey(
        KMArticle,
        on_delete=models.CASCADE,
        related_name='read_by_users',
    )
    viewed_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-viewed_at']
        unique_together = [['user', 'article']]
        verbose_name = 'KM Reading History'
        verbose_name_plural = 'KM Reading Histories'


class KMFavorite(models.Model):
    """
    User bookmarks for quick access.
    """
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='km_favorites',
    )
    article = models.ForeignKey(
        KMArticle,
        on_delete=models.CASCADE,
        related_name='favorited_by_users',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        unique_together = [['user', 'article']]
        verbose_name = 'KM Favorite'
        verbose_name_plural = 'KM Favorites'


class KMProductFeature(models.Model):
    """Authoritative product feature capability registry with verified availability states."""

    AVAILABILITY_CHOICES = [
        ('available', 'Available'),
        ('available_with_limitations', 'Available with Limitations'),
        ('under_development', 'Under Development'),
        ('planned', 'Planned'),
        ('discontinued', 'Discontinued'),
    ]

    product_slug = models.CharField(max_length=40, choices=KMArticle.PRODUCT_SLUGS, db_index=True)
    name = models.CharField(max_length=180, db_index=True)
    category = models.CharField(max_length=100, default='Core Workflow')
    description = models.TextField()
    customer_benefit = models.TextField(blank=True, default='')
    availability_status = models.CharField(
        max_length=32, choices=AVAILABILITY_CHOICES, default='available', db_index=True
    )
    limitations = models.TextField(blank=True, default='')
    applicable_plans = models.JSONField(default=list, blank=True)
    supporting_media_url = models.CharField(max_length=400, blank=True, default='')
    approval_status = models.CharField(
        max_length=24, choices=KMArticle.APPROVAL_STATUS_CHOICES, default='approved', db_index=True
    )
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='owned_km_features'
    )
    verified_at = models.DateTimeField(null=True, blank=True)
    verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='verified_km_features'
    )
    next_review_at = models.DateTimeField(null=True, blank=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['product_slug', 'category', 'name']

    def __str__(self) -> str:
        return f'[{self.product_slug}] {self.name} ({self.availability_status})'


class KMPricingPlan(models.Model):
    """Official approved pricing catalog with historical version tracking & expiry controls."""

    product_slug = models.CharField(max_length=40, choices=KMArticle.PRODUCT_SLUGS, db_index=True)
    plan_name = models.CharField(max_length=120, db_index=True)
    badge = models.CharField(max_length=80, blank=True, default='')
    price_display = models.CharField(max_length=80)
    numeric_price = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    currency = models.CharField(max_length=10, default='INR')
    billing_period = models.CharField(max_length=120, default='annual')
    setup_fee_display = models.CharField(max_length=120, blank=True, default='₹0 / Included')
    included_features = models.JSONField(default=list, blank=True)
    feature_limits = models.TextField(blank=True, default='')
    user_limit = models.CharField(max_length=120, blank=True, default='')
    capacity_limit = models.CharField(max_length=160, blank=True, default='')
    addons = models.JSONField(default=list, blank=True)
    additional_usage_charges = models.TextField(blank=True, default='')
    discount_notes = models.TextField(blank=True, default='')
    eligibility = models.TextField(blank=True, default='')
    promotional_terms = models.TextField(blank=True, default='')
    renewal_conditions = models.TextField(blank=True, default='')
    effective_date = models.DateTimeField(null=True, blank=True)
    expiry_date = models.DateTimeField(null=True, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)
    is_current = models.BooleanField(
        default=True,
        db_index=True,
        help_text='True for currently active public pricing; False for historical/archived pricing versions.',
    )
    approval_status = models.CharField(
        max_length=24, choices=KMArticle.APPROVAL_STATUS_CHOICES, default='approved', db_index=True
    )
    previous_version = models.ForeignKey(
        'self', on_delete=models.SET_NULL, null=True, blank=True, related_name='superseded_by'
    )
    verified_at = models.DateTimeField(null=True, blank=True)
    verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='verified_km_prices'
    )
    next_review_at = models.DateTimeField(null=True, blank=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-is_current', 'product_slug', 'numeric_price', 'id']

    def __str__(self) -> str:
        tag = 'CURRENT' if self.is_current and self.is_active else 'HISTORICAL'
        return f'[{tag}] {self.product_slug} - {self.plan_name} ({self.price_display})'


class KMCustomerFAQ(models.Model):
    """Structured customer FAQ entries linked to verified products and plans."""

    product_slug = models.CharField(max_length=40, choices=KMArticle.PRODUCT_SLUGS, db_index=True)
    category = models.CharField(max_length=80, default='General')
    question = models.CharField(max_length=400, db_index=True)
    answer = models.TextField()
    tags = models.JSONField(default=list, blank=True)
    related_plan_name = models.CharField(max_length=120, blank=True, default='')
    visibility = models.CharField(
        max_length=32, choices=KMArticle.VISIBILITY_CHOICES, default='company_wide', db_index=True
    )
    approval_status = models.CharField(
        max_length=24, choices=KMArticle.APPROVAL_STATUS_CHOICES, default='approved', db_index=True
    )
    verified_at = models.DateTimeField(null=True, blank=True)
    next_review_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['product_slug', 'category', 'id']


class KMSalesPlaybook(models.Model):
    """Editable sales playbook, demo scripts, objection handling & closing guides."""

    ENTRY_TYPES = [
        ('intro', 'Product Introduction'),
        ('discovery', 'Discovery Questions'),
        ('qualification', 'Qualification Questions'),
        ('demo_script', 'Demonstration Script'),
        ('objection', 'Objection Handling'),
        ('followup', 'Follow-Up Script'),
        ('closing', 'Closing Guidance'),
        ('cross_sell', 'Cross-Selling Opportunity'),
        ('upsell', 'Upselling Guidance'),
        ('renewal', 'Renewal Conversation'),
    ]

    entry_type = models.CharField(max_length=24, choices=ENTRY_TYPES, default='objection', db_index=True)
    product_slug = models.CharField(max_length=40, choices=KMArticle.PRODUCT_SLUGS, db_index=True)
    title = models.CharField(max_length=255)
    objection_category = models.CharField(max_length=120, blank=True, default='')
    customer_statement = models.TextField(blank=True, default='')
    recommended_response = models.TextField()
    supporting_facts = models.TextField(blank=True, default='')
    relevant_limitations = models.TextField(blank=True, default='')
    followup_question = models.CharField(max_length=400, blank=True, default='')
    version = models.PositiveIntegerField(default=1)
    approval_status = models.CharField(
        max_length=24, choices=KMArticle.APPROVAL_STATUS_CHOICES, default='approved', db_index=True
    )
    last_verified_at = models.DateTimeField(null=True, blank=True)
    next_review_at = models.DateTimeField(null=True, blank=True, db_index=True)
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['product_slug', 'entry_type', 'id']


class KMUseCase(models.Model):
    """Customer use cases clearly distinguishing verified case studies from illustrative scenarios."""

    CASE_TYPES = [
        ('illustrative', 'Typical Customer Use Case'),
        ('verified_case_study', 'Verified Customer Case Study'),
    ]

    title = models.CharField(max_length=255)
    product_slug = models.CharField(max_length=40, choices=KMArticle.PRODUCT_SLUGS, db_index=True)
    customer_type = models.CharField(max_length=160)
    problem_statement = models.TextField()
    recommended_features = models.JSONField(default=list, blank=True)
    expected_benefits = models.TextField()
    implementation_approach = models.TextField(blank=True, default='')
    case_study_type = models.CharField(max_length=32, choices=CASE_TYPES, default='illustrative')
    approval_status = models.CharField(
        max_length=24, choices=KMArticle.APPROVAL_STATUS_CHOICES, default='approved', db_index=True
    )
    verified_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['product_slug', 'id']


class KMKnowledgeChunk(models.Model):
    """
    Indexed, searchable knowledge chunk for Retrieval-Augmented Generation (RAG).
    Unifies published KMArticles, KMProductFeatures, KMPricingPlans, KMCustomerFAQs,
    KMSalesPlaybooks, KMUseCases, and approved KMDocuments into fast, product-scoped chunks.
    """

    SOURCE_TYPES = [
        ('article', 'Knowledge Article / Guide'),
        ('feature', 'Product Feature Specification'),
        ('pricing', 'Pricing Plan Record'),
        ('faq', 'Customer FAQ'),
        ('playbook', 'Sales Playbook & Objection Guide'),
        ('use_case', 'Customer Use Case'),
        ('document', 'Uploaded Document'),
    ]

    FACT_STATUS_CHOICES = [
        ('confirmed', 'Confirmed & Available'),
        ('planned', 'Planned / Roadmap'),
        ('historical', 'Historical / Superseded'),
        ('unverified', 'Unverified / Needs Confirmation'),
    ]

    source_type = models.CharField(max_length=24, choices=SOURCE_TYPES, db_index=True)
    source_id = models.PositiveIntegerField(db_index=True)
    title = models.CharField(max_length=255, db_index=True)
    product_slug = models.CharField(max_length=40, blank=True, default='corporate', db_index=True)
    category = models.CharField(max_length=100, blank=True, default='General', db_index=True)
    fact_status = models.CharField(
        max_length=24,
        choices=FACT_STATUS_CHOICES,
        default='confirmed',
        db_index=True,
    )
    chunk_index = models.PositiveIntegerField(default=0)
    content = models.TextField()
    keywords = models.JSONField(default=list, blank=True)
    embedding = models.JSONField(default=list, blank=True)
    source_label = models.CharField(max_length=255, blank=True, default='')
    version = models.PositiveIntegerField(default=1)
    is_restricted = models.BooleanField(default=False, db_index=True)
    is_pricing = models.BooleanField(default=False, db_index=True)
    verified_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['source_type', 'source_id', 'chunk_index']
        indexes = [
            models.Index(fields=['product_slug', 'fact_status']),
            models.Index(fields=['source_type', 'source_id']),
        ]

    def __str__(self) -> str:
        return f'[{self.product_slug}:{self.source_type}] {self.title} (#{self.chunk_index})'


class KMAIConfig(models.Model):
    """
    Centralized AI model & RAG configuration.
    Keeps API keys encrypted exclusively on the backend.
    """

    PROVIDER_CHOICES = [
        ('rag_synthesizer', 'KDR Grounded RAG Synthesizer (Built-In Verified Engine)'),
        ('gemini', 'Google Gemini API'),
        ('openai', 'OpenAI Compatible API'),
        ('anthropic', 'Anthropic Claude API'),
        ('ollama', 'Local Ollama / Self-Hosted LLM'),
    ]

    provider = models.CharField(max_length=32, choices=PROVIDER_CHOICES, default='rag_synthesizer')
    model_name = models.CharField(max_length=120, default='kdr-knowledge-rag-v2')
    api_endpoint = models.CharField(max_length=255, blank=True, default='')
    api_key_encrypted = models.TextField(blank=True, default='')
    temperature = models.FloatField(default=0.2)
    max_tokens = models.PositiveIntegerField(default=1800)
    timeout_seconds = models.PositiveIntegerField(default=25)
    enable_streaming = models.BooleanField(default=True)
    confidence_threshold = models.FloatField(default=0.42)
    enable_hinglish = models.BooleanField(default=True)
    default_language = models.CharField(max_length=16, default='auto')
    system_instructions = models.TextField(
        blank=True,
        default=(
            'You are KDR Knowledge Assistant, the official product and technical intelligence assistant '
            'for KDR Softwares. Answer strictly using verified KDR knowledge. Never invent features or prices. '
            'Distinguish clearly between Available, Planned, and Historical facts.'
        ),
    )
    last_indexed_at = models.DateTimeField(null=True, blank=True)
    total_chunks_indexed = models.PositiveIntegerField(default=0)
    total_requests = models.PositiveIntegerField(default=0)
    total_tokens_used = models.BigIntegerField(default=0)
    last_error = models.TextField(blank=True, default='')
    updated_at = models.DateTimeField(auto_now=True)

    def set_api_key(self, raw_key: str):
        from apps.mail.crypto import encrypt_secret
        self.api_key_encrypted = encrypt_secret(raw_key.strip()) if raw_key.strip() else ''

    def get_api_key(self) -> str:
        if not self.api_key_encrypted:
            return ''
        from apps.mail.crypto import decrypt_secret
        try:
            return decrypt_secret(self.api_key_encrypted)
        except Exception:
            return ''


class KMConversation(models.Model):
    """
    Multi-turn GPT-style conversation session scoped to an authenticated user.
    Tracks selected product context, active topic product for pronoun resolution, and rolling summary.
    """

    PRODUCT_CONTEXT_CHOICES = [
        ('all', 'All KDR Products'),
        ('cardflow', 'CardFlow'),
        ('vidyaflow', 'VidyaFlow'),
        ('printflow', 'PrintFlow'),
        ('eazeflow', 'EazeFlow'),
        ('web_services', 'Web Services'),
        ('corporate', 'KDR General Knowledge'),
    ]

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='km_conversations',
    )
    title = models.CharField(max_length=255, default='New Conversation')
    product_context = models.CharField(
        max_length=40,
        choices=PRODUCT_CONTEXT_CHOICES,
        default='all',
        db_index=True,
    )
    active_topic_product = models.CharField(
        max_length=40,
        blank=True,
        default='',
        help_text='Most recently discussed specific product slug for multi-turn pronoun resolution',
    )
    conversation_summary = models.TextField(
        blank=True,
        default='',
        help_text='Rolling summary of earlier turns to bound context-window usage',
    )
    language = models.CharField(max_length=16, default='auto')
    is_pinned = models.BooleanField(default=False, db_index=True)
    is_archived = models.BooleanField(default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True, db_index=True)

    class Meta:
        ordering = ['-is_pinned', '-updated_at', '-id']

    def __str__(self) -> str:
        return f'[{self.product_context}] {self.title} ({self.user.username})'


class KMConversationMessage(models.Model):
    """Individual user or assistant message within a KMConversation."""

    ROLE_CHOICES = [
        ('user', 'User'),
        ('assistant', 'Assistant'),
        ('system', 'System Context Switch'),
    ]

    CONFIDENCE_CHOICES = [
        ('verified', 'Verified Knowledge Match'),
        ('partial', 'Partial / Multi-Source Synthesis'),
        ('unverified', 'Unverified / Needs Confirmation'),
        ('no_match', 'No Verified Match Found'),
    ]

    conversation = models.ForeignKey(
        KMConversation,
        on_delete=models.CASCADE,
        related_name='messages',
    )
    role = models.CharField(max_length=16, choices=ROLE_CHOICES, db_index=True)
    content = models.TextField()
    product_context = models.CharField(max_length=40, default='all')
    resolved_product = models.CharField(max_length=40, blank=True, default='')
    sources = models.JSONField(default=list, blank=True)
    suggested_followups = models.JSONField(default=list, blank=True)
    model_used = models.CharField(max_length=120, blank=True, default='')
    token_usage = models.PositiveIntegerField(default=0)
    confidence_status = models.CharField(
        max_length=24,
        choices=CONFIDENCE_CHOICES,
        default='verified',
    )
    intent = models.CharField(max_length=40, blank=True, default='factual')
    confidence_score = models.FloatField(default=1.0)
    template_used = models.CharField(max_length=64, blank=True, default='')
    escalated = models.BooleanField(default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['created_at', 'id']


class KMMessageFeedback(models.Model):
    """User rating (Helpful / Not Helpful) and optional feedback on an assistant answer."""

    RATING_CHOICES = [
        ('helpful', 'Helpful'),
        ('not_helpful', 'Not Helpful'),
    ]

    message = models.ForeignKey(
        KMConversationMessage,
        on_delete=models.CASCADE,
        related_name='feedbacks',
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='km_message_feedbacks',
    )
    rating = models.CharField(max_length=16, choices=RATING_CHOICES, db_index=True)
    comment = models.TextField(blank=True, default='')
    question_text = models.TextField(blank=True, default='')
    product_context = models.CharField(max_length=40, blank=True, default='all')
    retrieved_sources = models.JSONField(default=list, blank=True)
    model_used = models.CharField(max_length=120, blank=True, default='')
    is_resolved = models.BooleanField(default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        unique_together = [['message', 'user']]


class KMUnansweredQuery(models.Model):
    """Tracks unanswered questions or knowledge gaps for administrator review."""

    REASON_CHOICES = [
        ('no_knowledge_match', 'No Matching Verified Knowledge'),
        ('unverified_only', 'Only Unverified / Planned Records Found'),
        ('negative_feedback', 'Flagged Not Helpful by User'),
    ]

    STATUS_CHOICES = [
        ('open', 'Open Knowledge Gap'),
        ('addressed', 'Addressed in Knowledge Base'),
        ('ignored', 'Ignored / Out of Scope'),
    ]

    question = models.TextField()
    product_context = models.CharField(max_length=40, default='all', db_index=True)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
    )
    reason = models.CharField(max_length=32, choices=REASON_CHOICES, default='no_knowledge_match')
    occurrence_count = models.PositiveIntegerField(default=1)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='open', db_index=True)
    notes = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-occurrence_count', '-updated_at']


class KMAnswerTemplate(models.Model):
    """
    Reusable structured Markdown answer template bound to query intents
    so responses across sales, pricing, comparisons, troubleshooting, and objections stay consistent.
    """

    INTENT_CHOICES = [
        ('factual', 'Factual / Product Explanation'),
        ('feature', 'Feature Availability & Limits'),
        ('pricing', 'Pricing & Commercial Plans'),
        ('comparison', 'Comparison / Cross-Sell'),
        ('troubleshooting', 'Troubleshooting & Configuration'),
        ('sales', 'Sales Pitch & Demo Positioning'),
        ('objection', 'Sales Objection Counter'),
        ('support', 'Support & Escalation'),
    ]

    slug = models.SlugField(max_length=80, unique=True, db_index=True)
    name = models.CharField(max_length=120)
    intent = models.CharField(max_length=32, choices=INTENT_CHOICES, db_index=True)
    description = models.TextField(blank=True, default='')
    structure_markdown = models.TextField(
        help_text='Markdown layout supporting placeholders like {title}, {short_answer}, {detailed_answer}, {pricing_table}, {sources}.'
    )
    required_sections = models.JSONField(default=list, blank=True)
    forbidden_claims = models.JSONField(default=list, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)
    is_verified = models.BooleanField(default=True)
    approval_status = models.CharField(
        max_length=24, choices=KMArticle.APPROVAL_STATUS_CHOICES, default='approved', db_index=True
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['intent', 'name']

    def __str__(self) -> str:
        return f'[{self.intent}] {self.name}'


class KMPredefinedQA(models.Model):
    """
    Curated canonical Q&A knowledge bank with alternative phrasings, synonyms, Hinglish support,
    short & detailed approved answers, and priority template binding.
    """

    FACT_STATUS_CHOICES = [
        ('available', 'Currently Available'),
        ('planned', 'Planned / Roadmap'),
        ('in_development', 'In Development'),
        ('historical', 'Historical / Superseded'),
    ]

    LANGUAGE_CHOICES = [
        ('en', 'English'),
        ('hi_en', 'Hinglish / Hindi-English'),
    ]

    product_slug = models.CharField(max_length=40, choices=KMArticle.PRODUCT_SLUGS, db_index=True)
    intent = models.CharField(max_length=32, choices=KMAnswerTemplate.INTENT_CHOICES, default='factual', db_index=True)
    canonical_question = models.CharField(max_length=500, db_index=True)
    alternative_phrasings = models.JSONField(default=list, blank=True)
    synonyms = models.JSONField(default=list, blank=True)
    language = models.CharField(max_length=16, choices=LANGUAGE_CHOICES, default='en', db_index=True)
    short_answer = models.TextField(blank=True, default='')
    detailed_answer = models.TextField()
    template = models.ForeignKey(
        KMAnswerTemplate,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='predefined_qas',
    )
    confidence_requirement = models.FloatField(default=0.72)
    related_articles = models.ManyToManyField(KMArticle, blank=True, related_name='predefined_qas')
    fact_status = models.CharField(max_length=24, choices=FACT_STATUS_CHOICES, default='available', db_index=True)
    approval_status = models.CharField(
        max_length=24, choices=KMArticle.APPROVAL_STATUS_CHOICES, default='draft', db_index=True
    )
    is_verified = models.BooleanField(default=False, db_index=True)
    is_active = models.BooleanField(default=True, db_index=True)
    is_restricted = models.BooleanField(default=False, db_index=True)
    hit_count = models.PositiveIntegerField(default=0)
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='approved_predefined_qas',
    )
    approved_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='created_predefined_qas',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-is_verified', '-hit_count', 'product_slug', 'id']

    def __str__(self) -> str:
        return f'[{self.product_slug}/{self.intent}] {self.canonical_question[:80]}'


class KMConflictRecord(models.Model):
    """
    Registry of contradictory knowledge across source code, marketing pages, pricing records, and uploaded docs.
    Conflicts must never be resolved silently; admins inspect and formally resolve them here.
    """

    CONFLICT_TYPES = [
        ('limit_mismatch', 'Capacity / Limit Mismatch'),
        ('pricing_mismatch', 'Pricing / Fee Mismatch'),
        ('feature_status_mismatch', 'Released vs Roadmap Mismatch'),
        ('duplicate_overlap', 'High-Similarity Duplicate Overlap'),
        ('factual_contradiction', 'General Factual Contradiction'),
    ]

    SEVERITY_CHOICES = [
        ('high', 'High Priority'),
        ('medium', 'Medium Priority'),
        ('low', 'Low Priority'),
    ]

    STATUS_CHOICES = [
        ('open', 'Open Review Required'),
        ('resolved', 'Resolved by Administrator'),
        ('dismissed', 'Dismissed / Intentional Distinction'),
    ]

    title = models.CharField(max_length=255)
    product_slug = models.CharField(max_length=40, choices=KMArticle.PRODUCT_SLUGS, db_index=True)
    conflict_type = models.CharField(max_length=32, choices=CONFLICT_TYPES, default='factual_contradiction', db_index=True)
    field_or_topic = models.CharField(max_length=160, blank=True, default='')
    source_a_label = models.CharField(max_length=255)
    source_a_value = models.TextField()
    source_a_rank = models.PositiveSmallIntegerField(default=2)
    source_b_label = models.CharField(max_length=255)
    source_b_value = models.TextField()
    source_b_rank = models.PositiveSmallIntegerField(default=4)
    severity = models.CharField(max_length=16, choices=SEVERITY_CHOICES, default='medium', db_index=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='open', db_index=True)
    recommended_truth = models.TextField(blank=True, default='')
    resolution_summary = models.TextField(blank=True, default='')
    detected_by = models.CharField(max_length=64, default='audit')
    resolved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='resolved_km_conflicts',
    )
    resolved_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['status', '-severity', '-updated_at']

    def __str__(self) -> str:
        return f'[{self.status.upper()}][{self.product_slug}] {self.title}'


