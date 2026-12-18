from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import (
    PanelBlogArticleViewSet,
    PanelBlogCategoryViewSet,
    PanelConversionWidgetViewSet,
    PanelDashboardView,
    PanelFAQViewSet,
    PanelHomepageSectionViewSet,
    PanelLeadViewSet,
    PanelMediaAssetViewSet,
    PanelNavigationViewSet,
    PanelPageViewSet,
    PanelPortfolioViewSet,
    PanelPricingViewSet,
    PanelProductFeatureViewSet,
    PanelProductScreenshotViewSet,
    PanelProductViewSet,
    PanelSEOConfigViewSet,
    PanelServiceBenefitViewSet,
    PanelServiceViewSet,
    PanelSiteSettingsView,
    PanelStatisticViewSet,
    PanelTestimonialViewSet,
    PanelToolViewSet,
    PanelTrustedClientViewSet,
)

router = DefaultRouter()
router.register(r'homepage-sections', PanelHomepageSectionViewSet, basename='panel-homepage-sections')
router.register(r'pages', PanelPageViewSet, basename='panel-pages')
router.register(r'products', PanelProductViewSet, basename='panel-products')
router.register(r'product-features', PanelProductFeatureViewSet, basename='panel-product-features')
router.register(r'product-screenshots', PanelProductScreenshotViewSet, basename='panel-product-screenshots')
router.register(r'services', PanelServiceViewSet, basename='panel-services')
router.register(r'service-benefits', PanelServiceBenefitViewSet, basename='panel-service-benefits')
router.register(r'tools', PanelToolViewSet, basename='panel-tools')
router.register(r'pricing', PanelPricingViewSet, basename='panel-pricing')
router.register(r'faqs', PanelFAQViewSet, basename='panel-faqs')
router.register(r'portfolio', PanelPortfolioViewSet, basename='panel-portfolio')
router.register(r'statistics', PanelStatisticViewSet, basename='panel-statistics')
router.register(r'trusted-clients', PanelTrustedClientViewSet, basename='panel-trusted-clients')
router.register(r'testimonials', PanelTestimonialViewSet, basename='panel-testimonials')
router.register(r'navigation', PanelNavigationViewSet, basename='panel-navigation')
router.register(r'blog-categories', PanelBlogCategoryViewSet, basename='panel-blog-categories')
router.register(r'blog-articles', PanelBlogArticleViewSet, basename='panel-blog-articles')
router.register(r'seo', PanelSEOConfigViewSet, basename='panel-seo')
router.register(r'conversion-widgets', PanelConversionWidgetViewSet, basename='panel-conversion-widgets')
router.register(r'media', PanelMediaAssetViewSet, basename='panel-media')
router.register(r'leads', PanelLeadViewSet, basename='panel-leads')

urlpatterns = [
    path('dashboard/', PanelDashboardView.as_view(), name='panel-dashboard'),
    path('site-settings/', PanelSiteSettingsView.as_view(), name='panel-site-settings'),
    path('', include(router.urls)),
]

