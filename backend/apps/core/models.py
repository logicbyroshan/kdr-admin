from django.db import models


class SiteSettings(models.Model):
    company_name = models.CharField(max_length=150, default="KDR Softwares")
    tagline = models.CharField(max_length=255, default="Software Products & Custom Technology Solutions")
    hero_headline = models.CharField(
        max_length=255, 
        default="We turn complex operations into powerful digital solutions."
    )
    hero_subheadline = models.TextField(
        default="From innovative software products like OfficeFlow to custom-built enterprise systems, we help businesses simplify operations, eliminate bottlenecks and scale with confidence."
    )
    hero_video_url = models.CharField(
        max_length=500,
        blank=True,
        default="/hero-bg.mp4",
        help_text="URL to an MP4 video for the hero background. Leave blank or use default for technical motion loop."
    )
    footer_description = models.TextField(
        default="KDR Softwares develops practical software products and custom technology solutions that empower organizations to automate workflows and scale with confidence."
    )
    general_email = models.EmailField(default="contact@kdrsoftwares.in")
    support_email = models.EmailField(default="support@kdrsoftwares.in")
    location_text = models.CharField(max_length=255, default="Navlakha, Indore, Madhya Pradesh, India")
    map_embed_url = models.TextField(
        default="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d14723.364964673898!2d75.8711467!3d22.6974786!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3962fd27dbbc1c79%3A0xe5f9be8f9b98ff30!2sNavlakha%2C%20Indore%2C%20Madhya%20Pradesh!5e0!3m2!1sen!2sin!4v1700000000000!5m2!1sen!2sin",
        help_text="Google Maps Embed URL for Navlakha, Indore"
    )
    social_linkedin = models.URLField(blank=True, default="https://linkedin.com/company/kdrsoftwares")
    social_twitter = models.URLField(blank=True, default="https://x.com/kdrsoftwares")
    social_github = models.URLField(blank=True, default="https://github.com/kdrsoftwares")
    social_youtube = models.URLField(blank=True, default="https://youtube.com/@kdrsoftwares")
    
    meta_title = models.CharField(
        max_length=255, 
        default="KDR Softwares — Software Products & Custom Technology Solutions"
    )
    meta_description = models.TextField(
        default="KDR Softwares builds practical software products like OfficeFlow and provides high-performance custom software, web, mobile, and AI solutions for businesses."
    )
    draft_payload = models.JSONField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Site Setting"
        verbose_name_plural = "Site Settings"

    def __str__(self):
        return f"{self.company_name} Configuration"

    def save(self, *args, **kwargs):
        # Guarantee singleton pattern
        self.pk = 1
        super().save(*args, **kwargs)


class Statistic(models.Model):
    label = models.CharField(max_length=120)
    value = models.CharField(max_length=60, help_text="e.g. 100,000+ or 3 or 99.9%")
    suffix = models.CharField(max_length=30, blank=True, help_text="e.g. Cards or Products")
    description = models.CharField(
        max_length=255, 
        help_text="Accurate, non-exaggerated description of what this metric represents"
    )
    display_order = models.PositiveIntegerField(default=0)
    is_published = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['display_order', 'id']
        verbose_name = "Impact Statistic"
        verbose_name_plural = "Impact Statistics"

    def __str__(self):
        return f"{self.label}: {self.value} {self.suffix}"


class TrustedClient(models.Model):
    """
    Manageable cards displayed docked below the hero section.
    Can showcase verified production partners, commercial agency clients,
    or key operational use cases.
    """
    name = models.CharField(max_length=150, help_text="Client or partner name (e.g. Commercial ID Production Agency)")
    category = models.CharField(max_length=80, default="Featured Partner", help_text="Category tag (e.g. Featured Partner, Commercial Agency, Production Client)")
    tag = models.CharField(max_length=80, default="100k+ Cards Workflow", help_text="Metric badge or highlight (e.g. 100k+ Cards, CorelDRAW Export)")
    summary = models.TextField(help_text="Concise description of the client deployment or capability")
    image = models.ImageField(upload_to='clients/', blank=True, null=True, help_text="Thumbnail image or logo")
    image_url = models.CharField(max_length=500, blank=True, help_text="Optional external image or fallback asset URL")
    link_url = models.CharField(max_length=255, default="/products/officeflow", help_text="Target URL or page link")
    display_order = models.PositiveIntegerField(default=0)
    is_published = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['display_order', 'id']
        verbose_name = "Trusted Client Card"
        verbose_name_plural = "Trusted Client Cards"

    def __str__(self):
        return f"{self.name} [{self.category}]"
