from rest_framework import serializers
from .models import Tool


class ToolSerializer(serializers.ModelSerializer):
    license = serializers.SerializerMethodField()

    class Meta:
        model = Tool
        fields = [
            'id',
            'name',
            'slug',
            'role',
            'tagline',
            'badge',
            'status',
            'accent_color',
            'logo',
            'logo_url',
            'starting_price',
            'platform',
            'audience',
            'short_description',
            'long_description',
            'license',
            'stats',
            'workflow_headline',
            'workflow_subheadline',
            'workflow_steps',
            'key_highlights',
            'features',
            'system_requirements',
            'faqs',
            'display_order',
            'created_at',
            'updated_at',
        ]

    def get_license(self, obj):
        return {
            'name': obj.license_name or f'{obj.name} Lifetime License',
            'price': obj.license_price,
            'price_display': obj.license_price_display or obj.starting_price,
            'billing_period': obj.license_billing_period or 'Lifetime',
            'tagline': obj.license_tagline,
            'features': obj.license_features or [],
        }
