from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import (
    AuditLogListView,
    CsrfCookieView,
    PanelCapabilitiesView,
    PanelLoginView,
    PanelLogoutView,
    PanelMFASetupView,
    PanelMeView,
    PanelPasswordChangeView,
    PanelPasswordResetConfirmView,
    PanelPasswordResetRequestView,
    PanelRoleViewSet,
    PanelSecurityPolicyView,
    PanelUserViewSet,
)

router = DefaultRouter()
router.register(r'users', PanelUserViewSet, basename='panel-users')
router.register(r'roles', PanelRoleViewSet, basename='panel-roles')

urlpatterns = [
    path('auth/csrf/', CsrfCookieView.as_view(), name='panel-auth-csrf'),
    path('auth/login/', PanelLoginView.as_view(), name='panel-auth-login'),
    path('auth/logout/', PanelLogoutView.as_view(), name='panel-auth-logout'),
    path('auth/me/', PanelMeView.as_view(), name='panel-auth-me'),
    path('auth/change-password/', PanelPasswordChangeView.as_view(), name='panel-auth-change-password'),
    path('auth/password-reset-request/', PanelPasswordResetRequestView.as_view(), name='panel-auth-reset-request'),
    path('auth/password-reset-confirm/', PanelPasswordResetConfirmView.as_view(), name='panel-auth-reset-confirm'),
    path('auth/mfa/', PanelMFASetupView.as_view(), name='panel-auth-mfa'),
    path('capabilities/', PanelCapabilitiesView.as_view(), name='panel-capabilities'),
    path('security/policy/', PanelSecurityPolicyView.as_view(), name='panel-security-policy'),
    path('audit-logs/', AuditLogListView.as_view(), name='panel-audit-logs'),
    path('', include(router.urls)),
]

