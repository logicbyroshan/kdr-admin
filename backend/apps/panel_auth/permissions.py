from rest_framework.permissions import BasePermission
from .models import AdminProfile, PanelRole

CAPABILITY_CATALOG = [
    # Dashboard & Core
    {'key': 'dashboard.view', 'module': 'Core', 'section': 'Dashboard', 'action': 'View Overview'},
    # CMS & Public Website
    {'key': 'cms.view', 'module': 'CMS', 'section': 'Pages & Content', 'action': 'View'},
    {'key': 'cms.edit', 'module': 'CMS', 'section': 'Pages & Content', 'action': 'Create & Edit'},
    {'key': 'cms.publish', 'module': 'CMS', 'section': 'Pages & Content', 'action': 'Publish'},
    {'key': 'cms.delete', 'module': 'CMS', 'section': 'Pages & Content', 'action': 'Delete'},
    {'key': 'blog.edit', 'module': 'CMS', 'section': 'Blog', 'action': 'Write & Edit'},
    {'key': 'seo.view', 'module': 'CMS', 'section': 'SEO', 'action': 'View'},
    {'key': 'seo.edit', 'module': 'CMS', 'section': 'SEO', 'action': 'Configure'},
    {'key': 'media.view', 'module': 'CMS', 'section': 'Media Library', 'action': 'View'},
    {'key': 'media.manage', 'module': 'CMS', 'section': 'Media Library', 'action': 'Upload & Replace'},
    {'key': 'media.delete', 'module': 'CMS', 'section': 'Media Library', 'action': 'Delete'},
    {'key': 'marketing.view', 'module': 'Marketing', 'section': 'Popups & CTAs', 'action': 'View'},
    {'key': 'marketing.manage', 'module': 'Marketing', 'section': 'Popups & CTAs', 'action': 'Configure'},
    # Leads & Enquiries
    {'key': 'leads.view', 'module': 'Leads', 'section': 'Customer Enquiries', 'action': 'View'},
    {'key': 'leads.manage', 'module': 'Leads', 'section': 'Customer Enquiries', 'action': 'Manage & Assign'},
    {'key': 'leads.export', 'module': 'Leads', 'section': 'Customer Enquiries', 'action': 'Export CSV'},
    # Knowledge Management (KM)
    {'key': 'km.view', 'module': 'KM', 'section': 'Marketing Knowledge', 'action': 'View Approved Knowledge'},
    {'key': 'km.edit', 'module': 'KM', 'section': 'Marketing Knowledge', 'action': 'Create & Edit Drafts'},
    {'key': 'km.approve', 'module': 'KM', 'section': 'Approval Workflow', 'action': 'Approve Knowledge'},
    {'key': 'km.publish', 'module': 'KM', 'section': 'Approval Workflow', 'action': 'Publish Official Content'},
    {'key': 'km.delete', 'module': 'KM', 'section': 'Marketing Knowledge', 'action': 'Delete / Archive'},
    {'key': 'km.manage', 'module': 'KM', 'section': 'Collections & Admin', 'action': 'Configure Collections'},
    {'key': 'km.pricing.view', 'module': 'KM', 'section': 'Pricing & Plans', 'action': 'View Approved Pricing'},
    {'key': 'km.pricing.edit', 'module': 'KM', 'section': 'Pricing & Plans', 'action': 'Draft Pricing Updates'},
    {'key': 'km.pricing.approve', 'module': 'KM', 'section': 'Pricing & Plans', 'action': 'Approve Official Pricing'},
    {'key': 'km.playbooks.edit', 'module': 'KM', 'section': 'Sales Playbooks & Scripts', 'action': 'Create & Edit'},
    {'key': 'km.resources.manage', 'module': 'KM', 'section': 'Marketing Resources', 'action': 'Upload & Manage Assets'},
    {'key': 'km.restricted', 'module': 'KM', 'section': 'Technical & Internal Area', 'action': 'View Restricted Docs'},
    # Mail Platform & Campaigns
    {'key': 'mail.view', 'module': 'Mail', 'section': 'Inbox & Webmail', 'action': 'View Inbox & Threads'},
    {'key': 'mail.send', 'module': 'Mail', 'section': 'Compose & Reply', 'action': 'Send, Reply & Forward'},
    {'key': 'mail.manage', 'module': 'Mail', 'section': 'Shared Inbox & Folders', 'action': 'Assign, Note & Organize'},
    {'key': 'mail.delete', 'module': 'Mail', 'section': 'Inbox & Webmail', 'action': 'Archive & Delete'},
    {'key': 'mail.contacts.view', 'module': 'Mail', 'section': 'Contacts', 'action': 'View Contacts'},
    {'key': 'mail.contacts.manage', 'module': 'Mail', 'section': 'Contacts', 'action': 'Create & Edit Contacts'},
    {'key': 'mail.contacts.import', 'module': 'Mail', 'section': 'Contacts', 'action': 'Import / Export CSV'},
    {'key': 'mail.templates.view', 'module': 'Mail', 'section': 'Email Templates', 'action': 'View & Preview'},
    {'key': 'mail.templates.edit', 'module': 'Mail', 'section': 'Email Templates', 'action': 'Create & Edit'},
    {'key': 'mail.templates.approve', 'module': 'Mail', 'section': 'Email Templates', 'action': 'Approve Official Templates'},
    {'key': 'mail.campaigns.view', 'module': 'Mail', 'section': 'Campaigns & Reports', 'action': 'View Campaigns & Reports'},
    {'key': 'mail.campaigns.create', 'module': 'Mail', 'section': 'Campaigns & Reports', 'action': 'Create & Schedule Campaigns'},
    {'key': 'mail.campaigns.send', 'module': 'Mail', 'section': 'Campaigns & Reports', 'action': 'Approve & Send Campaigns'},
    {'key': 'mail.admin', 'module': 'Mail', 'section': 'Mail Administration', 'action': 'Mailboxes, SMTP/IMAP & DNS'},
    # System & Security
    {'key': 'users.manage', 'module': 'Administration', 'section': 'Team Members', 'action': 'Create & Manage Users'},
    {'key': 'roles.manage', 'module': 'Administration', 'section': 'Roles & Permissions', 'action': 'Configure Roles & Matrix'},
    {'key': 'security.manage', 'module': 'Administration', 'section': 'Security Policy', 'action': 'Configure Auth & Lockouts'},
    {'key': 'audit.view', 'module': 'Administration', 'section': 'Audit Logs', 'action': 'View Immutable Logs'},
]

ALL_CAPABILITIES = {c['key'] for c in CAPABILITY_CATALOG}

ROLE_PERMISSIONS = {
    AdminProfile.ROLE_SUPER_ADMIN: set(ALL_CAPABILITIES),
    AdminProfile.ROLE_SOFTWARE_MANAGEMENT: {
        'dashboard.view',
        'cms.view', 'cms.edit', 'cms.publish',
        'seo.view', 'media.view',
        'km.view', 'km.edit', 'km.approve', 'km.publish', 'km.manage',
        'km.pricing.view', 'km.pricing.edit', 'km.pricing.approve', 'km.restricted',
        'mail.view', 'mail.send',
    },
    AdminProfile.ROLE_CONTENT_MANAGER: {
        'dashboard.view',
        'cms.view', 'cms.edit', 'cms.publish', 'cms.delete', 'blog.edit',
        'seo.view', 'seo.edit',
        'media.view', 'media.manage', 'media.delete',
        'km.view', 'km.edit', 'km.publish', 'km.pricing.view', 'km.playbooks.edit', 'km.resources.manage',
        'mail.view', 'mail.send', 'mail.templates.view', 'mail.templates.edit',
    },
    AdminProfile.ROLE_MARKETING_MANAGER: {
        'dashboard.view',
        'cms.view', 'cms.publish', 'blog.edit',
        'seo.view', 'seo.edit',
        'media.view', 'media.manage',
        'marketing.view', 'marketing.manage',
        'km.view', 'km.edit', 'km.publish', 'km.pricing.view', 'km.playbooks.edit', 'km.resources.manage',
        'mail.view', 'mail.send', 'mail.manage', 'mail.delete',
        'mail.contacts.view', 'mail.contacts.manage', 'mail.contacts.import',
        'mail.templates.view', 'mail.templates.edit', 'mail.templates.approve',
        'mail.campaigns.view', 'mail.campaigns.create', 'mail.campaigns.send',
    },
    AdminProfile.ROLE_MARKETING_EXECUTIVE: {
        'dashboard.view',
        'km.view', 'km.pricing.view',
        'mail.view', 'mail.send', 'mail.manage',
        'mail.contacts.view', 'mail.contacts.manage',
        'mail.templates.view',
        'mail.campaigns.view', 'mail.campaigns.create',
    },
    AdminProfile.ROLE_SALES_MANAGER: {
        'dashboard.view',
        'leads.view', 'leads.manage', 'leads.export',
        'km.view', 'km.pricing.view', 'km.playbooks.edit',
        'mail.view', 'mail.send', 'mail.manage', 'mail.delete',
        'mail.contacts.view', 'mail.contacts.manage',
        'mail.templates.view', 'mail.campaigns.view',
    },
    AdminProfile.ROLE_SALES_EXECUTIVE: {
        'dashboard.view',
        'leads.view', 'leads.manage',
        'km.view', 'km.pricing.view',
        'mail.view', 'mail.send', 'mail.manage',
        'mail.contacts.view',
        'mail.templates.view',
    },
    AdminProfile.ROLE_MAIL_ADMIN: {
        'dashboard.view',
        'mail.view', 'mail.send', 'mail.manage', 'mail.delete',
        'mail.contacts.view', 'mail.contacts.manage', 'mail.contacts.import',
        'mail.templates.view', 'mail.templates.edit', 'mail.templates.approve',
        'mail.campaigns.view', 'mail.campaigns.create', 'mail.campaigns.send',
        'mail.admin',
    },
    AdminProfile.ROLE_VIEWER: {
        'dashboard.view',
        'km.view', 'km.pricing.view',
        'mail.view',
        'mail.contacts.view',
        'mail.templates.view',
    },
}

DEFAULT_ROLE_DESCRIPTIONS = {
    AdminProfile.ROLE_SUPER_ADMIN: ('Super Admin', 'Full unrestricted administrative access across KDR Panel, Mail, KM & Security.', 'all'),
    AdminProfile.ROLE_SOFTWARE_MANAGEMENT: ('Software Management', 'Software/product catalog management, official pricing approval, and restricted internal technical knowledge.', 'all'),
    AdminProfile.ROLE_MARKETING_MANAGER: ('Marketing Manager', 'Manages marketing KM content, playbooks, marketing assets, email templates, contacts & campaigns.', 'team'),
    AdminProfile.ROLE_MARKETING_EXECUTIVE: ('Marketing Executive', 'Reads approved KM knowledge & pricing, replies to assigned conversations & prepares campaign drafts.', 'assigned'),
    AdminProfile.ROLE_SALES_MANAGER: ('Sales Manager', 'Manages customer leads, shared inbox assignments, approved KM product facts, pricing & sales playbooks.', 'team'),
    AdminProfile.ROLE_SALES_EXECUTIVE: ('Sales Executive', 'Reads approved KM facts/pricing and responds to assigned customer enquiries & email threads.', 'assigned'),
    AdminProfile.ROLE_MAIL_ADMIN: ('Mail Administrator', 'Manages corporate mailboxes, aliases, SMTP/IMAP servers, DNS authentication & delivery logs.', 'all'),
    AdminProfile.ROLE_CONTENT_MANAGER: ('Content Manager', 'Creates & publishes public website CMS content, blog guides, KM content & email templates.', 'all'),
    AdminProfile.ROLE_VIEWER: ('Viewer', 'Read-only access to explicitly permitted KM records and assigned mailbox folders.', 'selected'),
}


def ensure_default_panel_roles():
    """Creates or preserves built-in PanelRole templates in database."""
    for slug, caps in ROLE_PERMISSIONS.items():
        name, desc, scope = DEFAULT_ROLE_DESCRIPTIONS.get(
            slug, (slug.replace('_', ' ').title(), '', 'assigned')
        )
        PanelRole.objects.get_or_create(
            slug=slug,
            defaults={
                'name': name,
                'description': desc,
                'is_system': True,
                'capabilities': sorted(caps),
                'data_scope': scope,
            },
        )


def get_user_profile(user):
    if not user or not user.is_authenticated or not user.is_active:
        return None
    profile = getattr(user, 'panel_profile', None)
    if profile is None:
        profile = AdminProfile.objects.select_related('custom_role').filter(user=user).first()
    if profile is None and user.is_superuser:
        profile, _ = AdminProfile.objects.get_or_create(
            user=user,
            defaults={'role': AdminProfile.ROLE_SUPER_ADMIN},
        )
    return profile


def get_role_capabilities(role_slug: str) -> set[str]:
    if role_slug == AdminProfile.ROLE_SUPER_ADMIN:
        return set(ALL_CAPABILITIES)
    db_role = PanelRole.objects.filter(slug=role_slug).first()
    if db_role:
        return set(db_role.capabilities or [])
    return set(ROLE_PERMISSIONS.get(role_slug, set()))


def get_effective_capabilities(profile_or_user) -> set[str]:
    if isinstance(profile_or_user, AdminProfile):
        profile = profile_or_user
    else:
        profile = get_user_profile(profile_or_user)
    if not profile or profile.is_locked():
        return set()
    if profile.role == AdminProfile.ROLE_SUPER_ADMIN and not profile.revoked_capabilities:
        return set(ALL_CAPABILITIES)

    base = (
        set(profile.custom_role.capabilities or [])
        if profile.custom_role
        else get_role_capabilities(profile.role)
    )
    extra = set(profile.extra_capabilities or [])
    revoked = set(profile.revoked_capabilities or [])
    # Explicit deny (revoked) strictly wins over grants
    return (base | extra) - revoked


def get_effective_data_scope(profile) -> str:
    if not profile:
        return 'own'
    if profile.role == AdminProfile.ROLE_SUPER_ADMIN:
        return 'all'
    if profile.data_scope_override:
        return profile.data_scope_override
    if profile.custom_role:
        return profile.custom_role.data_scope
    db_role = PanelRole.objects.filter(slug=profile.role).first()
    if db_role:
        return db_role.data_scope
    return DEFAULT_ROLE_DESCRIPTIONS.get(profile.role, ('', '', 'assigned'))[2]


def get_allowed_km_products(profile) -> list[str]:
    """Empty list means unrestricted across products unless data_scope restricts further."""
    if not profile or profile.role == AdminProfile.ROLE_SUPER_ADMIN:
        return []
    if profile.allowed_products_override:
        return list(profile.allowed_products_override)
    if profile.custom_role and profile.custom_role.allowed_km_products:
        return list(profile.custom_role.allowed_km_products)
    db_role = PanelRole.objects.filter(slug=profile.role).first()
    if db_role and db_role.allowed_km_products:
        return list(db_role.allowed_km_products)
    return []


def get_allowed_km_collections(profile) -> list[str]:
    """Empty list means unrestricted across KM collections."""
    if not profile or profile.role == AdminProfile.ROLE_SUPER_ADMIN:
        return []
    if profile.custom_role and profile.custom_role.allowed_km_collections:
        return [str(x) for x in profile.custom_role.allowed_km_collections]
    db_role = PanelRole.objects.filter(slug=profile.role).first()
    if db_role and db_role.allowed_km_collections:
        return [str(x) for x in db_role.allowed_km_collections]
    return []


def user_has_capability(user, capability: str) -> bool:
    caps = get_effective_capabilities(user)
    return capability in caps


class IsPanelUser(BasePermission):
    """Requires an authenticated, active panel user who is not suspended or locked out."""

    def has_permission(self, request, view):
        profile = get_user_profile(request.user)
        return bool(profile and not profile.is_locked())


class HasPanelCapability(BasePermission):
    """
    Server-side RBAC enforcement independent of frontend UI.
    Views define either `required_capability = '...'` or `capability_by_method = {'GET': '...', 'POST': '...'}`.
    """

    def has_permission(self, request, view):
        profile = get_user_profile(request.user)
        if not profile or profile.is_locked():
            return False

        cap_map = getattr(view, 'capability_by_method', None)
        if cap_map:
            required = cap_map.get(request.method)
            if required is None:
                required = cap_map.get('*')
        else:
            required = getattr(view, 'required_capability', None)

        if not required:
            return False

        caps = get_effective_capabilities(profile)
        if isinstance(required, (list, tuple, set)):
            return any(c in caps for c in required)

        return required in caps
