from rest_framework import generics, permissions
from .models import Testimonial
from .serializers import TestimonialSerializer


class TestimonialListView(generics.ListAPIView):
    """
    Public API returning approved and published customer testimonials only.
    """
    permission_classes = [permissions.AllowAny]
    queryset = Testimonial.objects.filter(is_published=True).select_related('related_product').order_by('display_order', '-created_at')
    serializer_class = TestimonialSerializer
