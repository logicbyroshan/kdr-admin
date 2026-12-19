from django.db import IntegrityError, transaction
from django.test import TestCase

from apps.cms.serializers import PanelPricingPlanSerializer
from apps.products.models import Product
from apps.tools.models import Tool
from .models import PricingPlan


class PricingTargetTests(TestCase):
    def test_partial_update_and_database_reject_dual_target(self):
        product = Product.objects.create(name='Product', slug='qa-product')
        tool = Tool.objects.create(name='Tool', slug='qa-tool')
        plan = PricingPlan.objects.create(name='Starter', product=product, price='100')
        serializer = PanelPricingPlanSerializer(plan, data={'tool': tool.pk}, partial=True)
        self.assertFalse(serializer.is_valid())
        self.assertIn('tool', serializer.errors)
        with self.assertRaises(IntegrityError), transaction.atomic():
            PricingPlan.objects.filter(pk=plan.pk).update(tool=tool)
