#!/usr/bin/env python3
"""
Postfix / Procmail Inbound Email Pipe -> KDR Django Mail API.
Reads a raw RFC 5322 email from stdin and posts it securely to Django's
/api/v1/panel/mail/inbound/ingest/ endpoint using X-KDR-Mail-Secret.

Usage in /etc/postfix/master.cf:
  kdrpipe unix - n n - 10 pipe
    flags=FR user=www-data argv=/usr/bin/python3 /var/www/kdr/deploy/mailserver/postfix_inbound_pipe.py ${recipient}
"""

import os
import sys
import urllib.error
import urllib.request


def main() -> int:
    endpoint = os.environ.get(
        'KDR_MAIL_INGEST_URL',
        'http://127.0.0.1:8000/api/v1/panel/mail/inbound/ingest/',
    )
    secret = os.environ.get('KDR_MAIL_WEBHOOK_SECRET', '').strip()
    if not secret:
        sys.stderr.write('KDR_MAIL_WEBHOOK_SECRET is not set.\n')
        return 75  # EX_TEMPFAIL so Postfix queues instead of bouncing

    raw_bytes = sys.stdin.buffer.read()
    if not raw_bytes:
        return 0

    req = urllib.request.Request(
        endpoint,
        data=raw_bytes,
        method='POST',
        headers={
            'Content-Type': 'message/rfc822',
            'X-KDR-Mail-Secret': secret,
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            if 200 <= resp.status < 300:
                return 0
            sys.stderr.write(f'Unexpected status from Django ingest: {resp.status}\n')
            return 75
    except urllib.error.HTTPError as exc:
        sys.stderr.write(f'HTTP error {exc.code}: {exc.read().decode("utf-8", "replace")}\n')
        return 75 if exc.code >= 500 else 65
    except Exception as exc:
        sys.stderr.write(f'Failed delivering to KDR Django ingest: {exc}\n')
        return 75  # EX_TEMPFAIL


if __name__ == '__main__':
    sys.exit(main())
