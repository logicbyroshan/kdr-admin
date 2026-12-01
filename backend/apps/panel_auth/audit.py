from typing import Any
from .models import AuditLog
from .permissions import get_user_profile

REDACTED_KEYS = {
    'password',
    'new_password',
    'current_password',
    'secret',
    'mfa_secret',
    'otp_code',
    'token',
    'csrfmiddlewaretoken',
    'session_key',
}


def sanitize_snapshot(data: Any) -> Any:
    if data is None:
        return None
    if isinstance(data, dict):
        cleaned = {}
        for k, v in data.items():
            if str(k).lower() in REDACTED_KEYS:
                cleaned[k] = '[REDACTED]'
            else:
                cleaned[k] = sanitize_snapshot(v)
        return cleaned
    if isinstance(data, list):
        return [sanitize_snapshot(item) for item in data[:50]]
    if isinstance(data, (str, int, float, bool)):
        return data
    return str(data)


def get_client_ip(request) -> str | None:
    if not request:
        return None
    xff = request.META.get('HTTP_X_FORWARDED_FOR')
    if xff:
        return xff.split(',')[0].strip()
    return request.META.get('REMOTE_ADDR')


def record_audit_log(
    *,
    request=None,
    actor=None,
    actor_username: str = '',
    action: str,
    resource_type: str,
    resource_id: Any = '',
    summary: str,
    before_data: Any = None,
    after_data: Any = None,
) -> AuditLog:
    user = actor or (request.user if request and getattr(request, 'user', None) and request.user.is_authenticated else None)
    profile = get_user_profile(user) if user else None
    username = actor_username or (user.username if user else 'anonymous')
    role = profile.role if profile else ''
    ua = (request.META.get('HTTP_USER_AGENT', '')[:250]) if request else ''

    return AuditLog.objects.create(
        actor=user,
        actor_username=username,
        actor_role=role,
        action=action,
        resource_type=resource_type,
        resource_id=str(resource_id) if resource_id not in (None, '') else '',
        summary=summary[:255],
        before_data=sanitize_snapshot(before_data),
        after_data=sanitize_snapshot(after_data),
        ip_address=get_client_ip(request),
        user_agent=ua,
    )

