from rest_framework import serializers
from .models import Enquiry


class EnquiryCreateSerializer(serializers.ModelSerializer):
    # Honeypot field for automated bot spam detection
    website_url_hp = serializers.CharField(required=False, allow_blank=True, write_only=True)

    class Meta:
        model = Enquiry
        fields = [
            'full_name',
            'company_name',
            'email',
            'phone',
            'enquiry_type',
            'subject',
            'message',
            'preferred_contact_method',
            'requirement_context',
            'source_page',
            'utm_source',
            'utm_medium',
            'utm_campaign',
            'engagement_score',
            'website_url_hp',
        ]
        extra_kwargs = {
            'company_name': {'required': False, 'allow_blank': True},
            'preferred_contact_method': {'required': False, 'allow_blank': True},
            'requirement_context': {'required': False, 'allow_blank': True},
            'source_page': {'required': False, 'allow_blank': True},
            'utm_source': {'required': False, 'allow_blank': True},
            'utm_medium': {'required': False, 'allow_blank': True},
            'utm_campaign': {'required': False, 'allow_blank': True},
            'engagement_score': {'required': False},
        }

    def validate(self, attrs):
        hp = attrs.pop('website_url_hp', '')
        if hp:
            raise serializers.ValidationError("Bot submission detected.")

        full_name = (attrs.get('full_name') or '').strip()
        if len(full_name) < 2:
            raise serializers.ValidationError({"full_name": "Please enter your valid name."})

        phone = (attrs.get('phone') or '').strip()
        email = (attrs.get('email') or '').strip()
        if not phone and not email:
            raise serializers.ValidationError({"phone": "Please provide a phone number or email address."})

        message = (attrs.get('message') or '').strip()
        if len(message) < 6:
            raise serializers.ValidationError({"message": "Please share a brief description of your requirement."})

        return attrs


class EnquiryDetailSerializer(serializers.ModelSerializer):
    class Meta:
        model = Enquiry
        fields = [
            'id',
            'full_name',
            'company_name',
            'email',
            'phone',
            'enquiry_type',
            'subject',
            'message',
            'preferred_contact_method',
            'requirement_context',
            'source_page',
            'utm_source',
            'utm_medium',
            'utm_campaign',
            'engagement_score',
            'status',
            'created_at',
        ]
        read_only_fields = fields
