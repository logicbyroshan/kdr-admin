from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    KMAIConfigView,
    KMAnswerTemplateViewSet,
    KMArticleViewSet,
    KMCollectionViewSet,
    KMConflictRecordViewSet,
    KMConversationViewSet,
    KMCustomerFAQViewSet,
    KMDashboardView,
    KMDocumentViewSet,
    KMEvaluateView,
    KMMessageFeedbackView,
    KMPredefinedQAViewSet,
    KMPricingPlanViewSet,
    KMProductFeatureViewSet,
    KMReindexView,
    KMRelationshipViewSet,
    KMSalesPlaybookViewSet,
    KMSearchView,
    KMSuggestionsView,
    KMUnansweredQueryViewSet,
    KMUseCaseViewSet,
)

router = DefaultRouter()
router.register(r'collections', KMCollectionViewSet, basename='km-collections')
router.register(r'articles', KMArticleViewSet, basename='km-articles')
router.register(r'relationships', KMRelationshipViewSet, basename='km-relationships')
router.register(r'documents', KMDocumentViewSet, basename='km-documents')
router.register(r'features', KMProductFeatureViewSet, basename='km-features')
router.register(r'pricing-plans', KMPricingPlanViewSet, basename='km-pricing-plans')
router.register(r'faqs', KMCustomerFAQViewSet, basename='km-faqs')
router.register(r'playbooks', KMSalesPlaybookViewSet, basename='km-playbooks')
router.register(r'use-cases', KMUseCaseViewSet, basename='km-use-cases')
router.register(r'conversations', KMConversationViewSet, basename='km-conversations')
router.register(r'gaps', KMUnansweredQueryViewSet, basename='km-gaps')
router.register(r'answer-templates', KMAnswerTemplateViewSet, basename='km-answer-templates')
router.register(r'qa-bank', KMPredefinedQAViewSet, basename='km-qa-bank')
router.register(r'conflicts', KMConflictRecordViewSet, basename='km-conflicts')

urlpatterns = [
    path('dashboard/', KMDashboardView.as_view(), name='km-dashboard'),
    path('search/', KMSearchView.as_view(), name='km-search'),
    path('suggestions/', KMSuggestionsView.as_view(), name='km-suggestions'),
    path('ai-config/', KMAIConfigView.as_view(), name='km-ai-config'),
    path('reindex/', KMReindexView.as_view(), name='km-reindex'),
    path('evaluate/', KMEvaluateView.as_view(), name='km-evaluate'),
    path('messages/<int:pk>/feedback/', KMMessageFeedbackView.as_view(), name='km-message-feedback'),
    path('', include(router.urls)),
]
