from rest_framework import generics, permissions
from .models import Service
from .serializers import ServiceSerializer


class ServiceListView(generics.ListAPIView):
    permission_classes = [permissions.AllowAny]
    queryset = Service.objects.filter(is_active=True).prefetch_related('benefits').order_by('display_order', 'id')
    serializer_class = ServiceSerializer


class ServiceDetailView(generics.RetrieveAPIView):
    permission_classes = [permissions.AllowAny]
    queryset = Service.objects.filter(is_active=True).prefetch_related('benefits')
    serializer_class = ServiceSerializer
    lookup_field = 'slug'
