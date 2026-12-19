from rest_framework import generics, permissions
from .models import PricingPlan
from .serializers import PricingPlanSerializer


class PricingPlanListView(generics.ListAPIView):
    """
    Returns published pricing plans.
    Can be filtered by product slug: ?product_slug=officeflow
    """
    permission_classes = [permissions.AllowAny]
    serializer_class = PricingPlanSerializer

    def get_queryset(self):
        qs = PricingPlan.objects.filter(is_published=True).select_related('product', 'tool').order_by('display_order', 'id')
        product_slug = self.request.query_params.get('product_slug')
        tool_slug = self.request.query_params.get('tool_slug')
        scope = self.request.query_params.get('scope')
        if product_slug:
            qs = qs.filter(product__slug=product_slug)
        if tool_slug:
            qs = qs.filter(tool__slug=tool_slug)
        if scope:
            qs = qs.filter(scope=scope)
        return qs
