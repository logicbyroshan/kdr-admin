"""
RFC 6238 Time-based One-Time Password (TOTP) utilities using Python stdlib only.
"""
import base64
import hashlib
import hmac
import secrets
import struct
import time
from urllib.parse import quote


def generate_totp_secret() -> str:
    raw = secrets.token_bytes(20)
    return base64.b32encode(raw).decode('ascii').rstrip('=')


def _totp_at(secret: str, counter: int, digits: int = 6) -> str:
    padded = secret.strip().upper()
    rem = len(padded) % 8
    if rem:
        padded += '=' * (8 - rem)
    key = base64.b32decode(padded, casefold=True)
    msg = struct.pack('>Q', counter)
    digest = hmac.new(key, msg, hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    code_int = struct.unpack('>I', digest[offset : offset + 4])[0] & 0x7FFFFFFF
    return str(code_int % (10**digits)).zfill(digits)


def verify_totp_code(secret: str, code: str, step_seconds: int = 30, window: int = 1) -> bool:
    if not secret or not code:
        return False
    normalized = ''.join(ch for ch in str(code) if ch.isdigit())
    if len(normalized) != 6:
        return False
    now_step = int(time.time()) // step_seconds
    for delta in range(-window, window + 1):
        expected = _totp_at(secret, now_step + delta)
        if hmac.compare_digest(expected, normalized):
            return True
    return False


def build_provisioning_uri(secret: str, account_name: str, issuer: str = 'KDR Softwares Panel') -> str:
    label = quote(f'{issuer}:{account_name}')
    return f'otpauth://totp/{label}?secret={secret}&issuer={quote(issuer)}&algorithm=SHA1&digits=6&period=30'

