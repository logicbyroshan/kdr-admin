"""
URL configuration for KDR Softwares corporate backend.
Provides versioned public APIs (/api/v1/, /api/v1/cms/) and RBAC panel APIs (/api/v1/panel/).
Default Django admin UI has been removed in favor of the custom KDR Panel at panel.kdrsoftwares.in.
"""

from django.conf import settings
from django.conf.urls.static import static
from django.urls import include, path
from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.cms.views import PublicSitemapXmlView
from apps.core.views import SiteSettingsView, StatisticListView, TrustedClientListView
from apps.enquiries.views import EnquiryCreateView
from apps.faqs.views import FAQListView
from apps.mail.views import (
    PublicMailClickRedirectView,
    PublicMailOpenPixelView,
    PublicMailUnsubscribeView,
)
from apps.portfolio.views import PortfolioDetailView, PortfolioListView
from apps.pricing.views import PricingPlanListView
from apps.products.views import ProductDetailView, ProductListView
from apps.services.views import ServiceDetailView, ServiceListView
from apps.testimonials.views import TestimonialListView


class HealthCheckView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        return Response({'status': 'ok'})


api_v1_patterns = [
    path('health/', HealthCheckView.as_view(), name='api-health'),
    path('site-settings/', SiteSettingsView.as_view(), name='api-site-settings'),
    path('statistics/', StatisticListView.as_view(), name='api-statistics'),
    path('trusted-clients/', TrustedClientListView.as_view(), name='api-trusted-clients'),
    path('products/', ProductListView.as_view(), name='api-products-list'),
    path('products/<slug:slug>/', ProductDetailView.as_view(), name='api-products-detail'),
    path('services/', ServiceListView.as_view(), name='api-services-list'),
    path('services/<slug:slug>/', ServiceDetailView.as_view(), name='api-services-detail'),
    path('portfolio/', PortfolioListView.as_view(), name='api-portfolio-list'),
    path('portfolio/<slug:slug>/', PortfolioDetailView.as_view(), name='api-portfolio-detail'),
    path('testimonials/', TestimonialListView.as_view(), name='api-testimonials-list'),
    path('faqs/', FAQListView.as_view(), name='api-faqs-list'),
    path('pricing/', PricingPlanListView.as_view(), name='api-pricing-list'),
    path('enquiries/', EnquiryCreateView.as_view(), name='api-enquiries-create'),
    path('cms/', include('apps.cms.urls')),
    path('panel/', include('apps.panel_auth.urls')),
    path('panel/', include('apps.cms.panel_urls')),
    path('panel/km/', include('apps.km.urls')),
    path('panel/mail/', include('apps.mail.urls')),
    path('mail/unsubscribe/<str:token>/', PublicMailUnsubscribeView.as_view(), name='public-mail-unsubscribe'),
    path('mail/o/<str:token>.gif', PublicMailOpenPixelView.as_view(), name='public-mail-open-pixel'),
    path('mail/c/<str:token>/', PublicMailClickRedirectView.as_view(), name='public-mail-click'),
]

urlpatterns = [
    path('sitemap.xml', PublicSitemapXmlView.as_view(), name='public-sitemap-xml'),
    path('api/v1/', include(api_v1_patterns)),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
    urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)
