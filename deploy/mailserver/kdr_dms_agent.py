#!/usr/bin/env python3
"""
KDR Softwares — Restricted Host-Side Docker Mailserver 17.0.0 Management Daemon
================================================================================
Listens strictly on 127.0.0.1:8025 (localhost only) and exposes an authenticated,
narrowly scoped JSON RPC interface for Django to manage mailboxes in Docker Mailserver
(`kdr-mailserver`) without ever exposing the Docker socket to web workers or
executing arbitrary shell commands.

Security Guarantees:
- Bound exclusively to 127.0.0.1 (never publicly routable).
- Constant-time HMAC / token verification via `X-KDR-DMS-Secret`.
- Strict regex validation on email addresses, domains, quotas, and container names.
- All subprocess calls use argument arrays with `shell=False`.
- Passwords are never written to stdout, logs, or error messages.
"""

from http.server import BaseHTTPRequestHandler, HTTPServer
import hmac
import json
import logging
import os
import re
import subprocess
import sys

logging.basicConfig(
    level=logging.INFO,
    format='[%(asctime)s] %(levelname)s kdr-dms-agent: %(message)s',
)
logger = logging.getLogger('kdr-dms-agent')

BIND_HOST = os.environ.get('KDR_DMS_BIND_HOST', '127.0.0.1')
BIND_PORT = int(os.environ.get('KDR_DMS_BIND_PORT', '8025'))
AGENT_SECRET = os.environ.get('KDR_DMS_AGENT_SECRET', '').strip()
DMS_CONTAINER = os.environ.get('KDR_DMS_CONTAINER', 'kdr-mailserver').strip()
ALLOWED_DOMAIN = os.environ.get('KDR_MAIL_DOMAIN', 'kdrsoftwares.in').strip().lower()

EMAIL_RE = re.compile(r'^[a-z0-9](?:[a-z0-9._-]{0,61}[a-z0-9])?@[a-z0-9.-]+\.[a-z]{2,}$')
CONTAINER_RE = re.compile(r'^[a-zA-Z0-9_.-]{1,64}$')


def validate_email(email_addr: str) -> str:
    clean = (email_addr or '').strip().lower()
    if not clean or '..' in clean or not EMAIL_RE.match(clean):
        raise ValueError('Invalid email address format.')
    _, domain = clean.split('@', 1)
    if ALLOWED_DOMAIN and domain != ALLOWED_DOMAIN:
        raise ValueError(f'Email domain must be @{ALLOWED_DOMAIN}.')
    return clean


def validate_password(password: str) -> str:
    if not isinstance(password, str) or len(password) < 10 or len(password) > 128:
        raise ValueError('Password must be between 10 and 128 characters.')
    if any(ch in password for ch in ('\n', '\r', '\x00')):
        raise ValueError('Password contains disallowed control characters.')
    return password


def validate_quota_mb(quota_mb) -> int:
    try:
        val = int(quota_mb)
    except (TypeError, ValueError) as exc:
        raise ValueError('Quota must be an integer in MB.') from exc
    if val < 50 or val > 102400:
        raise ValueError('Quota must be between 50 MB and 102400 MB.')
    return val


def run_dms_cmd(args: list[str], timeout: int = 25) -> tuple[int, str, str]:
    if not CONTAINER_RE.match(DMS_CONTAINER):
        raise RuntimeError('Invalid DMS container name configuration.')
    full_cmd = ['docker', 'exec', DMS_CONTAINER] + args
    proc = subprocess.run(
        full_cmd,
        shell=False,
        capture_output=True,
        text=True,
        timeout=timeout,
        check=False,
    )
    return proc.returncode, (proc.stdout or '').strip(), (proc.stderr or '').strip()


def handle_action(payload: dict) -> tuple[int, dict]:
    action = (payload.get('action') or '').strip()

    if action == 'ping':
        code, out, err = run_dms_cmd(['setup', 'email', 'list'])
        return (200 if code == 0 else 502), {
            'ok': code == 0,
            'container': DMS_CONTAINER,
            'error': err if code != 0 else '',
        }

    if action == 'list_mailboxes':
        code, out, err = run_dms_cmd(['setup', 'email', 'list'])
        if code != 0:
            return 502, {'ok': False, 'error': err or out or 'Failed to list mailboxes from DMS.'}
        emails = []
        for line in out.splitlines():
            m = re.search(r'([a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})', line)
            if m:
                emails.append(m.group(1).lower())
        return 200, {'ok': True, 'mailboxes': sorted(set(emails)), 'raw': out}

    if action == 'create_mailbox':
        email_addr = validate_email(payload.get('email', ''))
        password = validate_password(payload.get('password', ''))
        quota_mb = validate_quota_mb(payload.get('quota_mb', 2048))

        code, out, err = run_dms_cmd(['setup', 'email', 'add', email_addr, password])
        if code != 0:
            return 400, {'ok': False, 'error': err or out or f'DMS failed to create {email_addr}.'}

        q_code, q_out, q_err = run_dms_cmd(['setup', 'quota', 'set', email_addr, f'{quota_mb}M'])
        logger.info('Provisioned mailbox %s (quota=%sM, quota_rc=%s)', email_addr, quota_mb, q_code)
        return 200, {
            'ok': True,
            'email': email_addr,
            'quota_mb': quota_mb,
            'quota_applied': q_code == 0,
            'quota_warning': q_err if q_code != 0 else '',
        }

    if action == 'change_password':
        email_addr = validate_email(payload.get('email', ''))
        password = validate_password(payload.get('password', ''))

        code, out, err = run_dms_cmd(['setup', 'email', 'update', email_addr, password])
        if code != 0:
            return 400, {'ok': False, 'error': err or out or f'DMS failed to update password for {email_addr}.'}
        logger.info('Updated password for mailbox %s', email_addr)
        return 200, {'ok': True, 'email': email_addr}

    if action == 'set_quota':
        email_addr = validate_email(payload.get('email', ''))
        quota_mb = validate_quota_mb(payload.get('quota_mb', 2048))

        code, out, err = run_dms_cmd(['setup', 'quota', 'set', email_addr, f'{quota_mb}M'])
        if code != 0:
            return 400, {'ok': False, 'error': err or out or f'DMS failed to set quota for {email_addr}.'}
        logger.info('Updated quota for mailbox %s to %sM', email_addr, quota_mb)
        return 200, {'ok': True, 'email': email_addr, 'quota_mb': quota_mb}

    if action in ('suspend_mailbox', 'unsuspend_mailbox'):
        email_addr = validate_email(payload.get('email', ''))
        op = 'add' if action == 'suspend_mailbox' else 'del'
        c1, o1, e1 = run_dms_cmd(['setup', 'email', 'restrict', op, 'send', email_addr])
        c2, o2, e2 = run_dms_cmd(['setup', 'email', 'restrict', op, 'receive', email_addr])
        ok = (c1 == 0 and c2 == 0)
        logger.info('%s for %s (rc=%s,%s)', action, email_addr, c1, c2)
        return (200 if ok else 400), {
            'ok': ok,
            'email': email_addr,
            'suspended': action == 'suspend_mailbox',
            'error': (e1 or e2 or o1 or o2) if not ok else '',
        }

    if action == 'delete_mailbox':
        email_addr = validate_email(payload.get('email', ''))
        code, out, err = run_dms_cmd(['setup', 'email', 'del', '-y', email_addr])
        if code != 0:
            return 400, {'ok': False, 'error': err or out or f'DMS failed to delete {email_addr}.'}
        logger.info('Deleted mailbox %s from DMS', email_addr)
        return 200, {'ok': True, 'email': email_addr}

    if action == 'mailbox_usage':
        email_addr = validate_email(payload.get('email', ''))
        code, out, err = run_dms_cmd(['doveadm', '-f', 'json', 'quota', 'get', '-u', email_addr])
        used_bytes = None
        quota_mb = None
        message_count = None
        if code == 0 and out:
            try:
                rows = json.loads(out)
                for row in rows:
                    r_type = str(row.get('type') or '').upper()
                    if r_type == 'STORAGE':
                        # Dovecot storage quota value is in KiB
                        val_kb = int(row.get('value') or 0)
                        used_bytes = val_kb * 1024
                        limit_kb = int(row.get('limit') or 0)
                        if limit_kb > 0:
                            quota_mb = max(1, round(limit_kb / 1024))
                    elif r_type == 'MESSAGE':
                        message_count = int(row.get('value') or 0)
            except Exception as exc:
                logger.warning('Failed to parse doveadm quota JSON for %s: %s', email_addr, exc)

        # Fallback message count query via doveadm mailbox status
        if message_count is None:
            sc, sout, _ = run_dms_cmd(['doveadm', '-f', 'json', 'mailbox', 'status', '-u', email_addr, 'messages', 'unseen', '*'])
            if sc == 0 and sout:
                try:
                    mrows = json.loads(sout)
                    message_count = sum(int(r.get('messages') or 0) for r in mrows)
                except Exception:
                    pass

        return 200, {
            'ok': code == 0,
            'email': email_addr,
            'used_bytes': used_bytes,
            'quota_mb': quota_mb,
            'message_count': message_count,
            'error': err if code != 0 else '',
        }

    return 400, {'ok': False, 'error': f'Unsupported action: {action}'}


class DMSAgentHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        return

    def _send_json(self, status_code: int, data: dict):
        raw = json.dumps(data).encode('utf-8')
        self.send_response(status_code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_POST(self):
        if self.path != '/v1/dms':
            self._send_json(404, {'ok': False, 'error': 'Not found'})
            return

        provided_secret = (self.headers.get('X-KDR-DMS-Secret') or '').strip()
        if not AGENT_SECRET or not hmac.compare_digest(provided_secret, AGENT_SECRET):
            self._send_json(403, {'ok': False, 'error': 'Unauthorized DMS agent secret.'})
            return

        try:
            content_len = int(self.headers.get('Content-Length') or '0')
            if content_len <= 0 or content_len > 65536:
                self._send_json(400, {'ok': False, 'error': 'Invalid request body size.'})
                return
            payload = json.loads(self.rfile.read(content_len).decode('utf-8'))
            status_code, response_data = handle_action(payload)
            self._send_json(status_code, response_data)
        except ValueError as exc:
            self._send_json(400, {'ok': False, 'error': str(exc)})
        except subprocess.TimeoutExpired:
            self._send_json(504, {'ok': False, 'error': 'Docker Mailserver command timed out.'})
        except Exception as exc:
            logger.exception('Unexpected error in DMS agent handler')
            self._send_json(500, {'ok': False, 'error': str(exc)})


def main():
    if BIND_HOST != '127.0.0.1':
        logger.error('Refusing to bind kdr_dms_agent to non-loopback address %s', BIND_HOST)
        sys.exit(1)
    if not AGENT_SECRET:
        logger.error('KDR_DMS_AGENT_SECRET environment variable must be set.')
        sys.exit(1)

    server = HTTPServer((BIND_HOST, BIND_PORT), DMSAgentHandler)
    logger.info('KDR DMS Agent listening on http://%s:%s/v1/dms (container=%s)', BIND_HOST, BIND_PORT, DMS_CONTAINER)
    server.serve_forever()


if __name__ == '__main__':
    main()
