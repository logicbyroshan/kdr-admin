from django.urls import path
from .views import (
    PublicBlogDetailView,
    PublicBlogListView,
    PublicCMSBootstrapView,
    PublicPageDetailView,
    PublicPreviewResolveView,
    PublicSitemapXmlView,
)

urlpatterns = [
    path('bootstrap/', PublicCMSBootstrapView.as_view(), name='cms-public-bootstrap'),
    path('pages/<slug:slug>/', PublicPageDetailView.as_view(), name='cms-public-page'),
    path('blog/', PublicBlogListView.as_view(), name='cms-public-blog-list'),
    path('blog/<slug:slug>/', PublicBlogDetailView.as_view(), name='cms-public-blog-detail'),
    path('preview/<str:token>/', PublicPreviewResolveView.as_view(), name='cms-public-preview'),
    path('sitemap.xml', PublicSitemapXmlView.as_view(), name='cms-public-sitemap'),
]

