from django.contrib import admin

from .models import (
    MailAttachment,
    MailContact,
    MailDeliveryLog,
    MailDomainConfig,
    MailFolder,
    MailMessage,
    MailSuppression,
    MailboxAccess,
    MailboxAccount,
)


@admin.register(MailDomainConfig)
class MailDomainConfigAdmin(admin.ModelAdmin):
    list_display = ('domain', 'mail_host', 'smtp_mode', 'last_dns_checked_at')


@admin.register(MailboxAccount)
class MailboxAccountAdmin(admin.ModelAdmin):
    list_display = ('email', 'display_name', 'mailbox_type', 'is_active', 'is_default_sender', 'quota_mb')
    search_fields = ('email', 'display_name')


admin.site.register(MailboxAccess)
admin.site.register(MailFolder)
admin.site.register(MailMessage)
admin.site.register(MailAttachment)
admin.site.register(MailContact)
admin.site.register(MailDeliveryLog)
admin.site.register(MailSuppression)
