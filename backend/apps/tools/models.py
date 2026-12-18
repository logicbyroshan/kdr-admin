from django.db import models


class Tool(models.Model):
    STATUS_CHOICES = [
        ('Available', 'Available'),
        ('Popular', 'Popular'),
        ('New', 'New'),
    ]

    name = models.CharField(max_length=120)
    slug = models.SlugField(max_length=120, unique=True)
    role = models.CharField(max_length=160, blank=True, default='')
    tagline = models.CharField(max_length=255, blank=True, default='')
    badge = models.CharField(max_length=80, blank=True, default='')
    status = models.CharField(max_length=30, choices=STATUS_CHOICES, default='Available')
    accent_color = models.CharField(max_length=30, default='#0062E3')
    logo = models.ImageField(upload_to='tools/logos/', blank=True, null=True)
    logo_url = models.CharField(max_length=255, blank=True, default='')
    starting_price = models.CharField(max_length=40, default='₹199')
    platform = models.CharField(max_length=120, default='Windows Desktop (Offline)')
    audience = models.CharField(max_length=200, blank=True, default='')
    short_description = models.TextField(blank=True, default='')
    long_description = models.TextField(blank=True, default='')

    # License metadata (aligned with KDR Home ToolLicensePlan)
    license_name = models.CharField(max_length=150, blank=True, default='')
    license_price = models.PositiveIntegerField(default=199)
    license_price_display = models.CharField(max_length=40, default='₹199')
    license_billing_period = models.CharField(max_length=60, default='Lifetime')
    license_tagline = models.TextField(blank=True, default='')
    license_features = models.JSONField(default=list, blank=True)

    # Rich structured arrays (stats, workflowSteps, keyHighlights, features, systemRequirements, faqs)
    stats = models.JSONField(default=list, blank=True)
    workflow_headline = models.CharField(max_length=255, blank=True, default='')
    workflow_subheadline = models.TextField(blank=True, default='')
    workflow_steps = models.JSONField(default=list, blank=True)
    key_highlights = models.JSONField(default=list, blank=True)
    features = models.JSONField(default=list, blank=True)
    system_requirements = models.JSONField(default=list, blank=True)
    faqs = models.JSONField(default=list, blank=True)

    display_order = models.PositiveIntegerField(default=0)
    is_published = models.BooleanField(default=True)
    draft_payload = models.JSONField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['display_order', 'id']
        verbose_name = 'Tool'
        verbose_name_plural = 'Tools'

    def __str__(self):
        return self.name
