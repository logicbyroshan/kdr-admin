from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    InboundWebhookIngestView,
    KMToMailSnippetsView,
    MailAttachmentDownloadView,
    MailCampaignViewSet,
    MailContactViewSet,
    MailDashboardView,
    MailDeliveryLogViewSet,
    MailDomainConfigView,
    MailFolderViewSet,
    MailMessageViewSet,
    MailSuppressionViewSet,
    MailTemplateTestSendView,
    MailTestConnectionView,
    MailVerifyDnsView,
    MailboxAccessViewSet,
    MailboxAccountViewSet,
    PricingDriftCheckView,
)

router = DefaultRouter()
router.register(r'mailboxes', MailboxAccountViewSet, basename='mail-mailboxes')
router.register(r'mailbox-access', MailboxAccessViewSet, basename='mail-mailbox-access')
router.register(r'folders', MailFolderViewSet, basename='mail-folders')
router.register(r'messages', MailMessageViewSet, basename='mail-messages')
router.register(r'contacts', MailContactViewSet, basename='mail-contacts')
router.register(r'campaigns', MailCampaignViewSet, basename='mail-campaigns')
router.register(r'logs', MailDeliveryLogViewSet, basename='mail-logs')
router.register(r'suppressions', MailSuppressionViewSet, basename='mail-suppressions')

urlpatterns = [
    path('dashboard/', MailDashboardView.as_view(), name='mail-dashboard'),
    path('domain-config/', MailDomainConfigView.as_view(), name='mail-domain-config'),
    path('verify-dns/', MailVerifyDnsView.as_view(), name='mail-verify-dns'),
    path('test-connection/', MailTestConnectionView.as_view(), name='mail-test-connection'),
    path('template-test-send/', MailTemplateTestSendView.as_view(), name='mail-template-test-send'),
    path('km-snippets/', KMToMailSnippetsView.as_view(), name='mail-km-snippets'),
    path('pricing-drift-check/', PricingDriftCheckView.as_view(), name='mail-pricing-drift-check'),
    path('attachments/<int:pk>/download/', MailAttachmentDownloadView.as_view(), name='mail-attachment-download'),
    path('inbound/ingest/', InboundWebhookIngestView.as_view(), name='mail-inbound-ingest'),
    path('', include(router.urls)),
]
