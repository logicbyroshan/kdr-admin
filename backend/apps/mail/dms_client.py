"""
Django client & validator for Docker Mailserver 17.0.0 mailbox lifecycle management.
Talks to the restricted localhost daemon (`deploy/mailserver/kdr_dms_agent.py` on 127.0.0.1:8025)
using constant-time HMAC secret header `X-KDR-DMS-Secret`.

Guarantees:
- Never executes shell commands from Django web workers.
- Never logs or leaks plaintext passwords in exceptions or audit logs.
- Fails closed (`DMSProvisioningError`) whenever the mail server rejects or fails an operation,
  preventing Django from creating inconsistent database records.
"""

import json
import logging
import os
import re
from urllib import error as urllib_error
from urllib import request as urllib_request

from django.conf import settings

logger = logging.getLogger(__name__)

MAILBOX_EMAIL_RE = re.compile(r'^[a-z0-9](?:[a-z0-9._-]{0,61}[a-z0-9])?@[a-z0-9.-]+\.[a-z]{2,}$')
LOCAL_PART_RE = re.compile(r'^[a-z0-9](?:[a-z0-9._-]{0,61}[a-z0-9])?$')


class DMSProvisioningError(Exception):
    """Raised when Docker Mailserver rejects or fails a mailbox provisioning command."""


def validate_mailbox_address(email_or_local: str, allowed_domain: str = 'kdrsoftwares.in') -> str:
    """
    Validates and normalizes a mailbox address (`username@kdrsoftwares.in` or `username`).
    Rejects uppercase injection, spaces, shell metacharacters, consecutive dots, or external domains.
    """
    raw = (email_or_local or '').strip().lower()
    domain_clean = (allowed_domain or 'kdrsoftwares.in').strip().lower()
    if not raw:
        raise ValueError('Mailbox username or email address is required.')

    if '@' not in raw:
        local_part = raw
        domain = domain_clean
        full_email = f'{local_part}@{domain}'
    else:
        parts = raw.split('@')
        if len(parts) != 2:
            raise ValueError('Invalid email address format.')
        local_part, domain = parts[0].strip(), parts[1].strip()
        full_email = f'{local_part}@{domain}'

    if not local_part or '..' in local_part or not LOCAL_PART_RE.match(local_part):
        raise ValueError(
            'Mailbox username may only contain lowercase letters, numbers, dots, hyphens, and underscores, and must start/end with a letter or number.'
        )
    if domain != domain_clean:
        raise ValueError(f'Mailbox domain must be @{domain_clean}.')
    if not MAILBOX_EMAIL_RE.match(full_email):
        raise ValueError('Invalid mailbox email address.')
    return full_email


def validate_strong_mailbox_password(password: str, email_addr: str = '') -> str:
    """
    Enforces corporate mailbox password security rules:
    - 10 to 128 characters
    - At least 1 uppercase letter
    - At least 1 lowercase letter
    - At least 1 number
    - At least 1 special symbol
    - Cannot contain the mailbox local-part or email address
    - No newline or null characters
    """
    if not isinstance(password, str) or len(password) < 10:
        raise ValueError('Mailbox password must be at least 10 characters long.')
    if len(password) > 128:
        raise ValueError('Mailbox password cannot exceed 128 characters.')
    if any(c in password for c in ('\n', '\r', '\x00')):
        raise ValueError('Mailbox password contains invalid control characters.')
    if not re.search(r'[A-Z]', password):
        raise ValueError('Mailbox password must include at least one uppercase letter.')
    if not re.search(r'[a-z]', password):
        raise ValueError('Mailbox password must include at least one lowercase letter.')
    if not re.search(r'[0-9]', password):
        raise ValueError('Mailbox password must include at least one number.')
    if not re.search(r'[^A-Za-z0-9]', password):
        raise ValueError('Mailbox password must include at least one special character (e.g. !@#$%^&*).')

    if email_addr:
        local = email_addr.split('@')[0].lower()
        if len(local) >= 3 and local in password.lower():
            raise ValueError('Mailbox password cannot contain the mailbox username.')
    return password


def _get_dms_config() -> dict:
    url = getattr(settings, 'KDR_DMS_AGENT_URL', None) or os.environ.get('KDR_DMS_AGENT_URL', 'http://127.0.0.1:8025/v1/dms')
    secret = getattr(settings, 'KDR_DMS_AGENT_SECRET', None) or os.environ.get('KDR_DMS_AGENT_SECRET', '')
    mode = getattr(settings, 'KDR_DMS_AGENT_MODE', None) or os.environ.get('KDR_DMS_AGENT_MODE', 'auto')
    require_server = getattr(settings, 'KDR_DMS_REQUIRE_SERVER', None)
    if require_server is None:
        require_server = os.environ.get('KDR_DMS_REQUIRE_SERVER', '').lower() in ('1', 'true', 'yes')
    return {
        'url': url.strip(),
        'secret': secret.strip(),
        'mode': mode.strip().lower(),
        'require_server': bool(require_server),
    }


def _call_dms_agent(payload: dict, timeout: int = 20) -> dict:
    cfg = _get_dms_config()
    mode = cfg['mode']

    if mode == 'fail_simulation':
        raise DMSProvisioningError('Simulated Docker Mailserver provisioning failure.')

    if mode == 'local' or (mode == 'auto' and not cfg['secret'] and not cfg['require_server']):
        # Local development / test runner mode when host DMS daemon is not configured
        action = payload.get('action')
        if action == 'mailbox_usage':
            return {
                'ok': True,
                'mode': 'local',
                'used_bytes': None,
                'quota_mb': None,
                'message_count': None,
                'telemetry_status': 'cached_db',
            }
        return {'ok': True, 'mode': 'local', 'provisioned': False}

    if not cfg['secret']:
        raise DMSProvisioningError(
            'Docker Mailserver management daemon secret (KDR_DMS_AGENT_SECRET) is not configured on the backend.'
        )

    body_bytes = json.dumps(payload).encode('utf-8')
    req = urllib_request.Request(
        cfg['url'],
        data=body_bytes,
        headers={
            'Content-Type': 'application/json',
            'X-KDR-DMS-Secret': cfg['secret'],
        },
        method='POST',
    )
    try:
        with urllib_request.urlopen(req, timeout=timeout) as resp:
            resp_body = resp.read().decode('utf-8', errors='replace')
            data = json.loads(resp_body) if resp_body else {}
            if not data.get('ok'):
                raise DMSProvisioningError(data.get('error') or 'Docker Mailserver rejected the operation.')
            data['mode'] = 'dms_agent'
            data['provisioned'] = True
            return data
    except urllib_error.HTTPError as exc:
        err_body = exc.read().decode('utf-8', errors='replace')
        try:
            err_json = json.loads(err_body)
            err_msg = err_json.get('error') or f'HTTP {exc.code} from DMS Agent'
        except Exception:
            err_msg = f'HTTP {exc.code} from DMS Agent'
        raise DMSProvisioningError(err_msg) from exc
    except (urllib_error.URLError, TimeoutError, OSError) as exc:
        raise DMSProvisioningError(
            f'Unable to reach Docker Mailserver management daemon on localhost: {exc}'
        ) from exc


def dms_create_mailbox(email_addr: str, password: str, quota_mb: int = 2048) -> dict:
    clean_email = validate_mailbox_address(email_addr)
    validate_strong_mailbox_password(password, clean_email)
    return _call_dms_agent({
        'action': 'create_mailbox',
        'email': clean_email,
        'password': password,
        'quota_mb': int(quota_mb or 2048),
    })


def dms_change_password(email_addr: str, new_password: str) -> dict:
    clean_email = validate_mailbox_address(email_addr)
    validate_strong_mailbox_password(new_password, clean_email)
    return _call_dms_agent({
        'action': 'change_password',
        'email': clean_email,
        'password': new_password,
    })


def dms_set_quota(email_addr: str, quota_mb: int) -> dict:
    clean_email = validate_mailbox_address(email_addr)
    return _call_dms_agent({
        'action': 'set_quota',
        'email': clean_email,
        'quota_mb': int(quota_mb),
    })


def dms_set_restriction(email_addr: str, suspend: bool) -> dict:
    clean_email = validate_mailbox_address(email_addr)
    return _call_dms_agent({
        'action': 'suspend_mailbox' if suspend else 'unsuspend_mailbox',
        'email': clean_email,
    })


def dms_delete_mailbox(email_addr: str) -> dict:
    clean_email = validate_mailbox_address(email_addr)
    return _call_dms_agent({
        'action': 'delete_mailbox',
        'email': clean_email,
    })


def dms_get_mailbox_usage(email_addr: str) -> dict:
    clean_email = validate_mailbox_address(email_addr)
    try:
        return _call_dms_agent({
            'action': 'mailbox_usage',
            'email': clean_email,
        })
    except DMSProvisioningError as exc:
        return {
            'ok': False,
            'used_bytes': None,
            'quota_mb': None,
            'message_count': None,
            'telemetry_status': 'unavailable',
            'error': str(exc),
        }
