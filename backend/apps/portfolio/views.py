from rest_framework import generics, permissions
from .models import PortfolioProject
from .serializers import PortfolioProjectSerializer


class PortfolioListView(generics.ListAPIView):
    permission_classes = [permissions.AllowAny]
    queryset = PortfolioProject.objects.filter(published_status=True).order_by('display_order', '-created_at')
    serializer_class = PortfolioProjectSerializer


class PortfolioDetailView(generics.RetrieveAPIView):
    permission_classes = [permissions.AllowAny]
    queryset = PortfolioProject.objects.filter(published_status=True)
    serializer_class = PortfolioProjectSerializer
    lookup_field = 'slug'
