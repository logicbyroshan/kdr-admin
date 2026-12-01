from rest_framework import generics, permissions
from .models import Product
from .serializers import ProductListSerializer, ProductDetailSerializer


class ProductListView(generics.ListAPIView):
    """
    Returns list of published products ordered by display_order.
    """
    permission_classes = [permissions.AllowAny]
    queryset = Product.objects.filter(is_published=True).prefetch_related('features').order_by('display_order', 'id')
    serializer_class = ProductListSerializer


class ProductDetailView(generics.RetrieveAPIView):
    """
    Returns complete product specification, features, roadmap status, and screenshots by slug.
    """
    permission_classes = [permissions.AllowAny]
    queryset = Product.objects.filter(is_published=True).prefetch_related('features', 'screenshots')
    serializer_class = ProductDetailSerializer
    lookup_field = 'slug'
