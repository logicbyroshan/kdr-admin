from django.conf import settings
from django.core.exceptions import PermissionDenied
from django.db import models
from django.utils import timezone


class PanelRole(models.Model):
    """Customizable RBAC Role Template with granular capabilities and data scope."""

    DATA_SCOPE_CHOICES = [
        ('all', 'All Records'),
        ('team', 'Team Records'),
        ('assigned', 'Assigned Records'),
        ('own', 'Own Records Only'),
        ('selected', 'Explicitly Selected Records'),
    ]

    slug = models.SlugField(max_length=64, unique=True, db_index=True)
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True, default='')
    is_system = models.BooleanField(default=False)
    capabilities = models.JSONField(default=list, blank=True)
    data_scope = models.CharField(max_length=24, choices=DATA_SCOPE_CHOICES, default='assigned')
    allowed_km_products = models.JSONField(default=list, blank=True)
    allowed_km_collections = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['name']

    def __str__(self) -> str:
        return f'{self.name} ({self.slug})'


class AdminProfile(models.Model):
    ROLE_SUPER_ADMIN = 'super_admin'
    ROLE_SOFTWARE_MANAGEMENT = 'software_management'
    ROLE_CONTENT_MANAGER = 'content_manager'
    ROLE_MARKETING_MANAGER = 'marketing_manager'
    ROLE_MARKETING_EXECUTIVE = 'marketing_executive'
    ROLE_SALES_MANAGER = 'sales_manager'
    ROLE_SALES_EXECUTIVE = 'sales_executive'
    ROLE_MAIL_ADMIN = 'mail_admin'
    ROLE_VIEWER = 'viewer'

    ROLE_CHOICES = [
        (ROLE_SUPER_ADMIN, 'Super Admin'),
        (ROLE_SOFTWARE_MANAGEMENT, 'Software Management'),
        (ROLE_CONTENT_MANAGER, 'Content Manager'),
        (ROLE_MARKETING_MANAGER, 'Marketing Manager'),
        (ROLE_MARKETING_EXECUTIVE, 'Marketing Executive'),
        (ROLE_SALES_MANAGER, 'Sales Manager'),
        (ROLE_SALES_EXECUTIVE, 'Sales Executive'),
        (ROLE_MAIL_ADMIN, 'Mail Administrator'),
        (ROLE_VIEWER, 'Viewer'),
    ]

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='panel_profile',
    )
    role = models.CharField(
        max_length=64,
        default=ROLE_CONTENT_MANAGER,
        db_index=True,
    )
    custom_role = models.ForeignKey(
        PanelRole,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='assigned_profiles',
    )
    team_name = models.CharField(max_length=80, blank=True, default='')
    extra_capabilities = models.JSONField(default=list, blank=True)
    revoked_capabilities = models.JSONField(default=list, blank=True)
    data_scope_override = models.CharField(max_length=24, blank=True, default='')
    allowed_products_override = models.JSONField(default=list, blank=True)
    is_suspended = models.BooleanField(default=False, db_index=True)
    timezone = models.CharField(max_length=64, default='Asia/Kolkata')
    mfa_enabled = models.BooleanField(default=False)
    mfa_secret = models.CharField(max_length=64, blank=True, default='')
    failed_login_attempts = models.PositiveIntegerField(default=0)
    locked_until = models.DateTimeField(null=True, blank=True)
    last_login_ip = models.GenericIPAddressField(null=True, blank=True)
    must_rotate_password = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['user__username']

    def get_role_display(self) -> str:
        if self.custom_role:
            return self.custom_role.name
        mapping = dict(self.ROLE_CHOICES)
        return mapping.get(self.role, self.role.replace('_', ' ').title())

    def is_locked(self) -> bool:
        return bool(self.is_suspended or (self.locked_until and self.locked_until > timezone.now()))

    def __str__(self) -> str:
        return f'{self.user.username} ({self.get_role_display()})'


class PanelSecurityPolicy(models.Model):
    require_mfa_for_super_admin = models.BooleanField(default=False)
    max_failed_attempts = models.PositiveIntegerField(default=5)
    lockout_minutes = models.PositiveIntegerField(default=15)
    session_timeout_minutes = models.PositiveIntegerField(default=480)
    enforce_tablet_desktop_policy = models.BooleanField(default=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Panel Security Policy'

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    @classmethod
    def get_active(cls) -> 'PanelSecurityPolicy':
        policy, _ = cls.objects.get_or_create(pk=1)
        return policy


class AuditLog(models.Model):
    ACTION_CHOICES = [
        ('login_success', 'Login Success'),
        ('login_failed', 'Login Failed'),
        ('logout', 'Logout'),
        ('create', 'Content Created'),
        ('update', 'Content Updated'),
        ('delete', 'Content Deleted'),
        ('publish', 'Published'),
        ('unpublish', 'Unpublished'),
        ('restore', 'Revision Restored'),
        ('user_create', 'User Created'),
        ('role_change', 'Role Changed'),
        ('permission_change', 'Permission / Account Updated'),
        ('security_change', 'Security Policy Changed'),
        ('lead_export', 'Lead Export'),
        ('media_upload', 'Media Uploaded'),
        ('media_replace', 'Media Replaced'),
        ('media_delete', 'Media Deleted'),
    ]

    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='panel_audit_logs',
    )
    actor_username = models.CharField(max_length=150, db_index=True)
    actor_role = models.CharField(max_length=32, blank=True, default='')
    action = models.CharField(max_length=32, choices=ACTION_CHOICES, db_index=True)
    resource_type = models.CharField(max_length=80, db_index=True)
    resource_id = models.CharField(max_length=80, blank=True, default='')
    summary = models.CharField(max_length=255)
    before_data = models.JSONField(null=True, blank=True)
    after_data = models.JSONField(null=True, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.CharField(max_length=255, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['-created_at', '-id']

    def save(self, *args, **kwargs):
        if self.pk is not None:
            raise PermissionDenied('Audit logs are immutable and cannot be modified.')
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise PermissionDenied('Audit logs are immutable and cannot be deleted.')

    def __str__(self) -> str:
        return f'[{self.created_at:%Y-%m-%d %H:%M}] {self.actor_username} -> {self.action} ({self.resource_type})'

