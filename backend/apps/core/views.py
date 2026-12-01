from rest_framework import generics, permissions
from rest_framework.response import Response
from rest_framework.views import APIView
from .models import SiteSettings, Statistic, TrustedClient
from .serializers import SiteSettingsSerializer, StatisticSerializer, TrustedClientSerializer


class SiteSettingsView(APIView):
    """
    Public API to fetch active site settings and company metadata.
    """
    permission_classes = [permissions.AllowAny]

    def get(self, request, *args, **kwargs):
        settings_obj, _ = SiteSettings.objects.get_or_create(pk=1)
        serializer = SiteSettingsSerializer(settings_obj)
        return Response(serializer.data)


class StatisticListView(generics.ListAPIView):
    """
    Public API returning published impact statistics.
    """
    permission_classes = [permissions.AllowAny]
    queryset = Statistic.objects.filter(is_published=True).order_by('display_order', 'id')
    serializer_class = StatisticSerializer


class TrustedClientListView(generics.ListAPIView):
    """
    Public read-only API returning published trusted client cards.
    Administrative mutations are restricted to /api/v1/panel/ routes.
    """
    permission_classes = [permissions.AllowAny]
    queryset = TrustedClient.objects.filter(is_published=True).order_by('display_order', 'id')
    serializer_class = TrustedClientSerializer
