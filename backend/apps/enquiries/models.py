from django.db import models


class Enquiry(models.Model):
    ENQUIRY_TYPES = [
        ('general', 'General Enquiry'),
        ('officeflow', 'OfficeFlow — Office automation'),
        ('formflow', 'FormFlow — Kiosk form filling'),
        ('printflow', 'PrintFlow — Design & Print Workflow'),
        ('eazeflow', 'EazeFlow — Productivity Utilities'),
        ('corelmate', 'CorelMate — CorelDRAW Automation'),
        ('pdfsmate', 'PDFsMate — Offline PDF Suite'),
        ('taskmate', 'TaskMate — Task & Order Tracker'),
        ('foldermate', 'FolderMate — File & Folder Organizer'),
        ('tools', 'Offline Desktop Tools'),
        ('web_development', 'Website Development'),
        ('app_development', 'App Development (Android & Desktop)'),
        ('custom_software', 'Software Development'),
        ('business_solutions', 'Business Technology Solutions'),
        ('website_maintenance', 'Website Maintenance & Support'),
        ('mobile_apps', 'Mobile Application Development'),
        ('ai_solutions', 'AI Solutions'),
        ('newsletter', 'Newsletter Subscription'),
        ('product', 'Product Enquiry (General)'),
        ('partnership', 'Partnership'),
        ('other', 'Other'),
    ]

    STATUS_CHOICES = [
        ('new', 'New'),
        ('contacted', 'Contacted'),
        ('qualified', 'Qualified'),
        ('proposal_sent', 'Proposal Sent'),
        ('converted', 'Converted'),
        ('lost', 'Lost'),
        ('in_review', 'In Review'),
        ('closed', 'Closed'),
    ]

    PREFERRED_CONTACT_CHOICES = [
        ('whatsapp', 'WhatsApp'),
        ('phone', 'Phone Call'),
        ('email', 'Email'),
    ]

    full_name = models.CharField(max_length=120)
    company_name = models.CharField(max_length=150, blank=True, default='')
    email = models.EmailField()
    phone = models.CharField(max_length=40, blank=True)
    enquiry_type = models.CharField(max_length=50, choices=ENQUIRY_TYPES, default='general')
    subject = models.CharField(max_length=200)
    message = models.TextField()
    preferred_contact_method = models.CharField(
        max_length=20,
        choices=PREFERRED_CONTACT_CHOICES,
        default='whatsapp',
        blank=True,
    )
    requirement_context = models.CharField(
        max_length=255,
        blank=True,
        default='',
        help_text="Conditional context such as student strength, card volume, or website scope",
    )

    # First-party attribution & conversion intelligence
    source_page = models.CharField(max_length=255, blank=True, default='/')
    utm_source = models.CharField(max_length=120, blank=True, default='')
    utm_medium = models.CharField(max_length=120, blank=True, default='')
    utm_campaign = models.CharField(max_length=120, blank=True, default='')
    engagement_score = models.PositiveIntegerField(default=0)

    status = models.CharField(max_length=30, choices=STATUS_CHOICES, default='new')
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    admin_notes = models.TextField(blank=True, help_text="Internal notes for KDR Softwares team")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at', '-id']
        indexes = [
            models.Index(fields=['-created_at', '-id'], name='lead_recent_idx'),
            models.Index(fields=['phone', '-created_at'], name='lead_phone_recent_idx'),
        ]
        verbose_name = "Contact Enquiry"
        verbose_name_plural = "Contact Enquiries"

    def __str__(self):
        label = self.company_name or 'Direct Inquiry'
        return f"{self.full_name} ({label}) - {self.get_enquiry_type_display()}"
