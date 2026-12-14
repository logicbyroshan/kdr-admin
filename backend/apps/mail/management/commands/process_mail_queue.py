"""
Processes due scheduled emails, deferred SMTP retries, and IMAP inbox syncing.
Designed to run via cron or systemd worker (`--loop --interval 30`) so background jobs survive restarts.
"""

import signal
import time
from django.core.management.base import BaseCommand

from apps.mail.models import MailboxAccount
from apps.mail.services import cleanup_expired_mail_retention, process_due_mail_queue, sync_mailbox_via_imap


class Command(BaseCommand):
    help = 'Processes scheduled emails, retries deferred deliveries, and optionally syncs IMAP mailboxes.'

    def add_arguments(self, parser):
        parser.add_argument('--loop', action='store_true', help='Run continuously as a background worker.')
        parser.add_argument('--interval', type=int, default=30, help='Polling interval seconds in loop mode.')
        parser.add_argument('--sync-imap', action='store_true', help='Also pull inbound mail via configured IMAP mailboxes.')

    def handle(self, *args, **options):
        loop = options['loop']
        interval = max(5, options['interval'])
        do_imap = options['sync_imap']

        running = True

        def _stop(*_):
            nonlocal running
            running = False

        signal.signal(signal.SIGINT, _stop)
        signal.signal(signal.SIGTERM, _stop)

        while True:
            res = process_due_mail_queue()
            ret = cleanup_expired_mail_retention()
            imap_synced = 0
            if do_imap:
                for mb in MailboxAccount.objects.filter(is_active=True, imap_sync_enabled=True):
                    if mb.get_mailbox_secret():
                        sync_res = sync_mailbox_via_imap(mb)
                        imap_synced += sync_res.get('synced', 0)

            self.stdout.write(
                f'Queue tick: scheduled={res["scheduled_dispatched"]}, retries={res["retries_attempted"]}, '
                f'imap_synced={imap_synced}, purged_trash={ret["trash_deleted"]}, purged_spam={ret["spam_deleted"]}'
            )
            if not loop or not running:
                break
            time.sleep(interval)
