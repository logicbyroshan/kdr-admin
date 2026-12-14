import logging
from datetime import timedelta
from django.conf import settings
from django.core.mail import send_mail
from django.utils import timezone
from rest_framework import status, permissions
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.throttling import AnonRateThrottle
from .models import Enquiry
from .serializers import EnquiryCreateSerializer

logger = logging.getLogger(__name__)


class EnquiryRateThrottle(AnonRateThrottle):
    scope = "enquiries"
    rate = "10/hour"


class EnquiryCreateView(APIView):
    """
    Public API to submit a contact/project enquiry.
    Includes spam protection, duplicate prevention, rate limiting, attribution tracking,
    and internal email notifications.
    """
    permission_classes = [permissions.AllowAny]
    throttle_classes = [EnquiryRateThrottle]

    def post(self, request, *args, **kwargs):
        serializer = EnquiryCreateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {
                    "errors": serializer.errors,
                    "message": "Validation failed. Please check the form fields.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        validated = serializer.validated_data
        phone = (validated.get("phone") or "").strip()
        subject = (validated.get("subject") or "").strip()

        # Duplicate submission guard within 2 minutes for same phone + subject
        if phone:
            recent_cutoff = timezone.now() - timedelta(minutes=2)
            duplicate = Enquiry.objects.filter(
                phone=phone, subject=subject, created_at__gte=recent_cutoff
            ).first()
            if duplicate:
                return Response(
                    {
                        "success": True,
                        "message": "Your enquiry has already been received. Our team will contact you shortly.",
                        "id": duplicate.id,
                        "duplicate_prevented": True,
                    },
                    status=status.HTTP_200_OK,
                )

        # Extract client IP
        x_forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR")
        if x_forwarded_for:
            ip = x_forwarded_for.split(",")[0].strip()
        else:
            ip = request.META.get("REMOTE_ADDR")

        enquiry = serializer.save(ip_address=ip)

        # Trigger notification email safely
        self._send_notifications(enquiry)

        return Response(
            {
                "success": True,
                "message": "Thank you for reaching out to KDR Softwares. Your enquiry has been received and our team will respond promptly.",
                "id": enquiry.id,
            },
            status=status.HTTP_201_CREATED,
        )

    def _send_notifications(self, enquiry):
        try:
            from apps.mail.models import MailboxAccount
            from apps.mail.services import handle_enquiry_notifications

            if MailboxAccount.objects.filter(is_active=True).exists():
                handle_enquiry_notifications(enquiry)
                return

            subject = f"[New KDR Lead #{enquiry.id}] {enquiry.get_enquiry_type_display()} - {enquiry.company_name or enquiry.full_name}"
            body = (
                f"New enquiry received on KDR Softwares:\n\n"
                f"Lead ID: #{enquiry.id}\n"
                f"Full Name: {enquiry.full_name}\n"
                f"Organization / City: {enquiry.company_name or 'Not specified'}\n"
                f"Phone / WhatsApp: {enquiry.phone or 'Not provided'}\n"
                f"Email: {enquiry.email}\n"
                f"Preferred Contact: {enquiry.preferred_contact_method}\n"
                f"Interest: {enquiry.get_enquiry_type_display()}\n"
                f"Context: {enquiry.requirement_context or 'Standard'}\n"
                f"Subject: {enquiry.subject}\n\n"
                f"Message:\n{enquiry.message}\n\n"
                f"--- Attribution ---\n"
                f"Source Page: {enquiry.source_page}\n"
                f"UTM: source={enquiry.utm_source or '-'} | medium={enquiry.utm_medium or '-'} | campaign={enquiry.utm_campaign or '-'}\n"
                f"Engagement Score: {enquiry.engagement_score}\n"
                f"Submitted At: {enquiry.created_at}\n"
            )
            recipient = getattr(
                settings, "COMPANY_NOTIFICATION_EMAIL", "contact@kdrsoftwares.in"
            )
            from_email = getattr(
                settings, "DEFAULT_FROM_EMAIL", "contact@kdrsoftwares.in"
            )

            send_mail(
                subject=subject,
                message=body,
                from_email=from_email,
                recipient_list=[recipient],
                fail_silently=True,
            )
        except Exception:
            logger.warning(
                "Enquiry notification email dispatch skipped or unavailable."
            )
