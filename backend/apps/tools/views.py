from rest_framework import generics, permissions
from .models import Tool
from .serializers import ToolSerializer


class ToolListView(generics.ListAPIView):
    """Returns list of published desktop & productivity tools ordered by display_order."""

    permission_classes = [permissions.AllowAny]
    queryset = Tool.objects.filter(is_published=True).order_by('display_order', 'id')
    serializer_class = ToolSerializer


class ToolDetailView(generics.RetrieveAPIView):
    """Returns full specification, workflow steps, license info, and FAQs for a tool by slug."""

    permission_classes = [permissions.AllowAny]
    queryset = Tool.objects.filter(is_published=True)
    serializer_class = ToolSerializer
    lookup_field = 'slug'
