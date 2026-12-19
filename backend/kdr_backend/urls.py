"""
URL configuration for KDR Softwares corporate backend.
Provides versioned public APIs (/api/v1/, /api/v1/cms/) and RBAC panel APIs (/api/v1/panel/).
Default Django admin UI has been removed in favor of the custom KDR Panel at panel.kdrsoftwares.in.
"""

from django.conf import settings
from django.conf.urls.static import static
from django.urls import include, path, re_path
from django.views.static import serve
from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.cms.views import PublicSitemapXmlView
from apps.core.views import SiteSettingsView, StatisticListView, TrustedClientListView
from apps.enquiries.views import EnquiryCreateView
from apps.faqs.views import FAQListView
from apps.portfolio.views import PortfolioDetailView, PortfolioListView
from apps.pricing.views import PricingPlanListView
from apps.products.views import ProductDetailView, ProductListView
from apps.services.views import ServiceDetailView, ServiceListView
from apps.testimonials.views import TestimonialListView
from apps.tools.views import ToolDetailView, ToolListView


class HealthCheckView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        return Response({'status': 'ok', 'service': 'kdr-base'})


api_v1_patterns = [
    path('health/', HealthCheckView.as_view(), name='api-health'),
    path('site-settings/', SiteSettingsView.as_view(), name='api-site-settings'),
    path('statistics/', StatisticListView.as_view(), name='api-statistics'),
    path('trusted-clients/', TrustedClientListView.as_view(), name='api-trusted-clients'),
    path('products/', ProductListView.as_view(), name='api-products-list'),
    path('products/<slug:slug>/', ProductDetailView.as_view(), name='api-products-detail'),
    path('tools/', ToolListView.as_view(), name='api-tools-list'),
    path('tools/<slug:slug>/', ToolDetailView.as_view(), name='api-tools-detail'),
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
]

urlpatterns = [
    path('sitemap.xml', PublicSitemapXmlView.as_view(), name='public-sitemap-xml'),
    path('api/v1/', include(api_v1_patterns)),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
    urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)
else:
    urlpatterns += [
        re_path(
            r'^media/(?P<path>(?:cms|clients|products|services|portfolio|tools|testimonials)/.+)$',
            serve,
            {'document_root': settings.MEDIA_ROOT},
        ),
    ]
