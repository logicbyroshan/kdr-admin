from django.utils import timezone
from rest_framework import serializers
from .models import (
    KMAIConfig,
    KMAnswerTemplate,
    KMArticle,
    KMCollection,
    KMConflictRecord,
    KMConversation,
    KMConversationMessage,
    KMCustomerFAQ,
    KMDocument,
    KMFavorite,
    KMKnowledgeChunk,
    KMMessageFeedback,
    KMPredefinedQA,
    KMPricingPlan,
    KMProductFeature,
    KMReadingHistory,
    KMRelationship,
    KMRevision,
    KMSalesPlaybook,
    KMUnansweredQuery,
    KMUseCase,
)


class KMCollectionSerializer(serializers.ModelSerializer):
    articles_count = serializers.SerializerMethodField()
    children_count = serializers.SerializerMethodField()
    parent_name = serializers.ReadOnlyField(source='parent.name')

    class Meta:
        model = KMCollection
        fields = [
            'id',
            'name',
            'slug',
            'description',
            'icon',
            'parent',
            'parent_name',
            'display_order',
            'is_system',
            'visibility',
            'articles_count',
            'children_count',
            'created_at',
            'updated_at',
        ]

    def get_articles_count(self, obj) -> int:
        return obj.articles.filter(is_deleted=False).count()

    def get_children_count(self, obj) -> int:
        return obj.children.count()


class KMRevisionSerializer(serializers.ModelSerializer):
    created_by_username = serializers.ReadOnlyField(source='created_by.username')

    class Meta:
        model = KMRevision
        fields = [
            'id',
            'article',
            'version',
            'title',
            'summary',
            'content',
            'metadata',
            'created_by',
            'created_by_username',
            'change_summary',
            'created_at',
        ]
        read_only_fields = ['id', 'created_at']


class KMRelationshipSerializer(serializers.ModelSerializer):
    source_article_title = serializers.ReadOnlyField(source='source_article.title')
    source_slug = serializers.ReadOnlyField(source='source_article.slug')
    target_article_title = serializers.ReadOnlyField(source='target_article.title')
    target_record_type = serializers.ReadOnlyField(source='target_article.record_type')
    target_product_slug = serializers.ReadOnlyField(source='target_article.product_slug')
    target_slug = serializers.ReadOnlyField(source='target_article.slug')
    target_status = serializers.ReadOnlyField(source='target_article.status')

    class Meta:
        model = KMRelationship
        fields = [
            'id',
            'source_article',
            'target_article',
            'source_article_title',
            'source_slug',
            'target_article_title',
            'target_record_type',
            'target_product_slug',
            'target_slug',
            'target_status',
            'relationship_type',
            'notes',
            'created_at',
        ]
        read_only_fields = ['id', 'created_at']


class KMDocumentSerializer(serializers.ModelSerializer):
    uploaded_by_username = serializers.ReadOnlyField(source='uploaded_by.username')
    article_title = serializers.ReadOnlyField(source='article.title')
    collection_name = serializers.ReadOnlyField(source='collection.name')
    asset_type_display = serializers.CharField(source='get_asset_type_display', read_only=True)

    class Meta:
        model = KMDocument
        fields = [
            'id',
            'title',
            'file',
            'file_type',
            'asset_type',
            'asset_type_display',
            'product_slug',
            'version_label',
            'approval_status',
            'is_marketing_asset',
            'mime_type',
            'file_size',
            'article',
            'article_title',
            'collection',
            'collection_name',
            'uploaded_by',
            'uploaded_by_username',
            'visibility',
            'extracted_text',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'file_size', 'created_at', 'updated_at']


class KMArticleListSerializer(serializers.ModelSerializer):
    record_type_display = serializers.CharField(source='get_record_type_display', read_only=True)
    product_slug_display = serializers.CharField(source='get_product_slug_display', read_only=True)
    collection_name = serializers.ReadOnlyField(source='collection.name')
    owner_username = serializers.ReadOnlyField(source='owner.username')
    author_username = serializers.ReadOnlyField(source='author.username')
    approved_by_username = serializers.ReadOnlyField(source='approved_by.username')
    is_favorited = serializers.SerializerMethodField()
    is_stale = serializers.SerializerMethodField()

    class Meta:
        model = KMArticle
        fields = [
            'id',
            'title',
            'slug',
            'summary',
            'collection',
            'collection_name',
            'record_type',
            'record_type_display',
            'product_slug',
            'product_slug_display',
            'status',
            'approval_status',
            'approved_at',
            'approved_by_username',
            'visibility',
            'version',
            'word_count',
            'is_verified',
            'is_stale',
            'is_pinned',
            'view_count',
            'owner',
            'owner_username',
            'author',
            'author_username',
            'tags',
            'synonyms',
            'customer_audience',
            'language',
            'source_name',
            'source_type',
            'source_hierarchy_rank',
            'effective_date',
            'expiry_date',
            'metadata',
            'last_reviewed_at',
            'next_review_at',
            'is_favorited',
            'created_at',
            'updated_at',
        ]

    def get_is_favorited(self, obj) -> bool:
        request = self.context.get('request')
        if not request or not request.user.is_authenticated:
            return False
        return KMFavorite.objects.filter(user=request.user, article=obj).exists()

    def get_is_stale(self, obj) -> bool:
        return bool(obj.next_review_at and obj.next_review_at < timezone.now())


class KMArticleDetailSerializer(KMArticleListSerializer):
    revisions = KMRevisionSerializer(many=True, read_only=True)
    outgoing_relationships = KMRelationshipSerializer(many=True, read_only=True)
    incoming_relationships = KMRelationshipSerializer(many=True, read_only=True)
    attachments = KMDocumentSerializer(many=True, read_only=True)
    reviewer_username = serializers.ReadOnlyField(source='reviewer.username')
    verified_by_username = serializers.ReadOnlyField(source='verified_by.username')

    class Meta(KMArticleListSerializer.Meta):
        fields = KMArticleListSerializer.Meta.fields + [
            'draft_content',
            'published_content',
            'revisions',
            'outgoing_relationships',
            'incoming_relationships',
            'attachments',
            'reviewer',
            'reviewer_username',
            'verified_at',
            'verified_by',
            'verified_by_username',
        ]


class KMArticleWriteSerializer(serializers.ModelSerializer):
    change_summary = serializers.CharField(write_only=True, required=False, allow_blank=True, default='')

    class Meta:
        model = KMArticle
        fields = [
            'id',
            'title',
            'slug',
            'summary',
            'collection',
            'record_type',
            'product_slug',
            'status',
            'approval_status',
            'visibility',
            'owner',
            'reviewer',
            'tags',
            'synonyms',
            'customer_audience',
            'language',
            'source_name',
            'source_type',
            'source_hierarchy_rank',
            'effective_date',
            'expiry_date',
            'draft_content',
            'published_content',
            'metadata',
            'is_pinned',
            'version',
            'word_count',
            'next_review_at',
            'change_summary',
        ]
        read_only_fields = ['id', 'version', 'word_count']

    def validate_slug(self, value):
        qs = KMArticle.objects.filter(slug=value)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError('A KM article with this slug already exists.')
        return value

    def create(self, validated_data):
        change_summary = validated_data.pop('change_summary', 'Initial creation')
        user = self.context['request'].user
        validated_data['author'] = user
        if not validated_data.get('owner'):
            validated_data['owner'] = user

        article = super().create(validated_data)
        article.update_word_count()
        article.save(update_fields=['word_count'])

        # Create initial revision
        KMRevision.objects.create(
            article=article,
            version=article.version,
            title=article.title,
            summary=article.summary,
            content=article.draft_content or article.published_content,
            metadata=article.metadata,
            created_by=user,
            change_summary=change_summary or 'Initial draft created',
        )
        return article

    def update(self, instance, validated_data):
        change_summary = validated_data.pop('change_summary', 'Article update')
        user = self.context['request'].user

        article = super().update(instance, validated_data)
        article.update_word_count()
        article.save(update_fields=['word_count'])

        # Store revision if content or title changed
        latest_rev = instance.revisions.order_by('-version').first()
        content = article.draft_content or article.published_content
        if not latest_rev or latest_rev.content != content or latest_rev.title != article.title:
            next_version = (latest_rev.version + 1) if latest_rev else 1
            article.version = next_version
            article.save(update_fields=['version'])

            KMRevision.objects.create(
                article=article,
                version=next_version,
                title=article.title,
                summary=article.summary,
                content=content,
                metadata=article.metadata,
                created_by=user,
                change_summary=change_summary or 'Content updated',
            )
        return article


class KMProductFeatureSerializer(serializers.ModelSerializer):
    availability_display = serializers.CharField(source='get_availability_status_display', read_only=True)
    product_display = serializers.CharField(source='get_product_slug_display', read_only=True)
    verified_by_username = serializers.ReadOnlyField(source='verified_by.username')
    is_stale = serializers.SerializerMethodField()

    class Meta:
        model = KMProductFeature
        fields = [
            'id',
            'product_slug',
            'product_display',
            'name',
            'category',
            'description',
            'customer_benefit',
            'availability_status',
            'availability_display',
            'limitations',
            'applicable_plans',
            'supporting_media_url',
            'approval_status',
            'owner',
            'verified_at',
            'verified_by',
            'verified_by_username',
            'next_review_at',
            'is_stale',
            'created_at',
            'updated_at',
        ]

    def get_is_stale(self, obj) -> bool:
        return bool(obj.next_review_at and obj.next_review_at < timezone.now())


class KMPricingPlanSerializer(serializers.ModelSerializer):
    product_display = serializers.CharField(source='get_product_slug_display', read_only=True)
    verified_by_username = serializers.ReadOnlyField(source='verified_by.username')
    is_expired = serializers.SerializerMethodField()
    is_stale = serializers.SerializerMethodField()

    class Meta:
        model = KMPricingPlan
        fields = [
            'id',
            'product_slug',
            'product_display',
            'plan_name',
            'badge',
            'price_display',
            'numeric_price',
            'currency',
            'billing_period',
            'setup_fee_display',
            'included_features',
            'feature_limits',
            'user_limit',
            'capacity_limit',
            'addons',
            'additional_usage_charges',
            'discount_notes',
            'eligibility',
            'promotional_terms',
            'renewal_conditions',
            'effective_date',
            'expiry_date',
            'is_active',
            'is_current',
            'approval_status',
            'previous_version',
            'verified_at',
            'verified_by',
            'verified_by_username',
            'next_review_at',
            'is_expired',
            'is_stale',
            'created_at',
            'updated_at',
        ]

    def get_is_expired(self, obj) -> bool:
        return bool(obj.expiry_date and obj.expiry_date < timezone.now())

    def get_is_stale(self, obj) -> bool:
        return bool(obj.next_review_at and obj.next_review_at < timezone.now())


class KMCustomerFAQSerializer(serializers.ModelSerializer):
    product_display = serializers.CharField(source='get_product_slug_display', read_only=True)

    class Meta:
        model = KMCustomerFAQ
        fields = [
            'id',
            'product_slug',
            'product_display',
            'category',
            'question',
            'answer',
            'tags',
            'related_plan_name',
            'visibility',
            'approval_status',
            'verified_at',
            'next_review_at',
            'created_at',
            'updated_at',
        ]


class KMSalesPlaybookSerializer(serializers.ModelSerializer):
    entry_type_display = serializers.CharField(source='get_entry_type_display', read_only=True)
    product_display = serializers.CharField(source='get_product_slug_display', read_only=True)
    updated_by_username = serializers.ReadOnlyField(source='updated_by.username')

    class Meta:
        model = KMSalesPlaybook
        fields = [
            'id',
            'entry_type',
            'entry_type_display',
            'product_slug',
            'product_display',
            'title',
            'objection_category',
            'customer_statement',
            'recommended_response',
            'supporting_facts',
            'relevant_limitations',
            'followup_question',
            'version',
            'approval_status',
            'last_verified_at',
            'next_review_at',
            'updated_by',
            'updated_by_username',
            'created_at',
            'updated_at',
        ]


class KMUseCaseSerializer(serializers.ModelSerializer):
    product_display = serializers.CharField(source='get_product_slug_display', read_only=True)
    case_type_display = serializers.CharField(source='get_case_type_display', read_only=True)

    class Meta:
        model = KMUseCase
        fields = [
            'id',
            'title',
            'product_slug',
            'product_display',
            'customer_type',
            'problem_statement',
            'recommended_features',
            'expected_benefits',
            'implementation_approach',
            'case_study_type',
            'case_type_display',
            'approval_status',
            'verified_at',
            'created_at',
            'updated_at',
        ]


class KMAIConfigSerializer(serializers.ModelSerializer):
    api_key = serializers.CharField(write_only=True, required=False, allow_blank=True)
    has_api_key = serializers.SerializerMethodField()

    class Meta:
        model = KMAIConfig
        fields = [
            'id',
            'provider',
            'model_name',
            'api_endpoint',
            'api_key',
            'has_api_key',
            'temperature',
            'max_tokens',
            'timeout_seconds',
            'enable_streaming',
            'confidence_threshold',
            'enable_hinglish',
            'default_language',
            'system_instructions',
            'last_indexed_at',
            'total_chunks_indexed',
            'total_requests',
            'total_tokens_used',
            'last_error',
            'updated_at',
        ]
        read_only_fields = [
            'last_indexed_at',
            'total_chunks_indexed',
            'total_requests',
            'total_tokens_used',
            'last_error',
            'updated_at',
        ]

    def get_has_api_key(self, obj) -> bool:
        return bool(obj.api_key_encrypted)

    def validate(self, attrs):
        from .rag_engine import validate_ai_endpoint_url

        endpoint = attrs.get('api_endpoint')
        provider = attrs.get('provider') or getattr(self.instance, 'provider', '')
        if endpoint:
            try:
                attrs['api_endpoint'] = validate_ai_endpoint_url(endpoint, provider=provider)
            except ValueError as exc:
                raise serializers.ValidationError({'api_endpoint': str(exc)})
        return attrs

    def update(self, instance, validated_data):
        raw_key = validated_data.pop('api_key', None)
        obj = super().update(instance, validated_data)
        if raw_key is not None and raw_key.strip() != '':
            obj.set_api_key(raw_key)
            obj.save(update_fields=['api_key_encrypted', 'updated_at'])
        return obj


class KMMessageFeedbackSerializer(serializers.ModelSerializer):
    username = serializers.ReadOnlyField(source='user.username')

    class Meta:
        model = KMMessageFeedback
        fields = [
            'id',
            'message',
            'user',
            'username',
            'rating',
            'comment',
            'product_context',
            'model_used',
            'is_resolved',
            'created_at',
        ]
        read_only_fields = ['id', 'user', 'created_at']


class KMConversationMessageSerializer(serializers.ModelSerializer):
    user_feedback = serializers.SerializerMethodField()

    class Meta:
        model = KMConversationMessage
        fields = [
            'id',
            'conversation',
            'role',
            'content',
            'product_context',
            'resolved_product',
            'sources',
            'suggested_followups',
            'model_used',
            'token_usage',
            'confidence_status',
            'intent',
            'confidence_score',
            'template_used',
            'escalated',
            'user_feedback',
            'created_at',
        ]

    def get_user_feedback(self, obj):
        request = self.context.get('request')
        if not request or not request.user.is_authenticated:
            return None
        fb = obj.feedbacks.filter(user=request.user).first()
        if not fb:
            return None
        return {'rating': fb.rating, 'comment': fb.comment}


class KMConversationListSerializer(serializers.ModelSerializer):
    message_count = serializers.SerializerMethodField()
    last_message_preview = serializers.SerializerMethodField()
    product_display = serializers.CharField(source='get_product_context_display', read_only=True)

    class Meta:
        model = KMConversation
        fields = [
            'id',
            'title',
            'product_context',
            'product_display',
            'active_topic_product',
            'language',
            'is_pinned',
            'is_archived',
            'message_count',
            'last_message_preview',
            'created_at',
            'updated_at',
        ]

    def get_message_count(self, obj) -> int:
        return obj.messages.count()

    def get_last_message_preview(self, obj) -> str:
        last = obj.messages.order_by('-created_at', '-id').first()
        return (last.content[:110] if last else '') or ''


class KMConversationDetailSerializer(KMConversationListSerializer):
    messages = KMConversationMessageSerializer(many=True, read_only=True)

    class Meta(KMConversationListSerializer.Meta):
        fields = KMConversationListSerializer.Meta.fields + [
            'conversation_summary',
            'messages',
        ]


class KMUnansweredQuerySerializer(serializers.ModelSerializer):
    username = serializers.ReadOnlyField(source='user.username')

    class Meta:
        model = KMUnansweredQuery
        fields = [
            'id',
            'question',
            'product_context',
            'user',
            'username',
            'reason',
            'occurrence_count',
            'status',
            'notes',
            'created_at',
            'updated_at',
        ]


class KMAnswerTemplateSerializer(serializers.ModelSerializer):
    intent_display = serializers.CharField(source='get_intent_display', read_only=True)

    class Meta:
        model = KMAnswerTemplate
        fields = [
            'id',
            'slug',
            'name',
            'intent',
            'intent_display',
            'description',
            'structure_markdown',
            'required_sections',
            'forbidden_claims',
            'is_active',
            'is_verified',
            'approval_status',
            'created_at',
            'updated_at',
        ]


class KMPredefinedQASerializer(serializers.ModelSerializer):
    product_display = serializers.CharField(source='get_product_slug_display', read_only=True)
    intent_display = serializers.CharField(source='get_intent_display', read_only=True)
    template_name = serializers.ReadOnlyField(source='template.name')
    approved_by_username = serializers.ReadOnlyField(source='approved_by.username')

    class Meta:
        model = KMPredefinedQA
        fields = [
            'id',
            'product_slug',
            'product_display',
            'intent',
            'intent_display',
            'canonical_question',
            'alternative_phrasings',
            'synonyms',
            'language',
            'short_answer',
            'detailed_answer',
            'template',
            'template_name',
            'confidence_requirement',
            'fact_status',
            'approval_status',
            'is_verified',
            'is_active',
            'is_restricted',
            'hit_count',
            'approved_by',
            'approved_by_username',
            'approved_at',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['hit_count', 'approved_by', 'approved_at', 'created_at', 'updated_at']


class KMConflictRecordSerializer(serializers.ModelSerializer):
    product_display = serializers.CharField(source='get_product_slug_display', read_only=True)
    conflict_type_display = serializers.CharField(source='get_conflict_type_display', read_only=True)
    resolved_by_username = serializers.ReadOnlyField(source='resolved_by.username')

    class Meta:
        model = KMConflictRecord
        fields = [
            'id',
            'title',
            'product_slug',
            'product_display',
            'conflict_type',
            'conflict_type_display',
            'field_or_topic',
            'source_a_label',
            'source_a_value',
            'source_a_rank',
            'source_b_label',
            'source_b_value',
            'source_b_rank',
            'severity',
            'status',
            'recommended_truth',
            'resolution_summary',
            'detected_by',
            'resolved_by',
            'resolved_by_username',
            'resolved_at',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['resolved_by', 'resolved_at', 'created_at', 'updated_at']


