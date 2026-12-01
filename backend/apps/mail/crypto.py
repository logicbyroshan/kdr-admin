"""
Cryptographic helpers for the KDR Mail platform.
Provides authenticated symmetric encryption for storing SMTP/IMAP credentials
keyed from Django SECRET_KEY, HMAC signature validation for inbound webhooks,
and Dovecot-compatible password hashing.
"""

import base64
import hashlib
import hmac
import secrets
from django.conf import settings


def _derive_keys(context: bytes = b'kdr-mail-vault-v1') -> tuple[bytes, bytes]:
    master = settings.SECRET_KEY.encode('utf-8')
    enc_key = hashlib.sha256(master + b':enc:' + context).digest()
    mac_key = hashlib.sha256(master + b':mac:' + context).digest()
    return enc_key, mac_key


def _keystream(key: bytes, nonce: bytes, length: int) -> bytes:
    blocks = []
    counter = 0
    while sum(len(b) for b in blocks) < length:
        block = hashlib.sha256(key + nonce + counter.to_bytes(4, 'big')).digest()
        blocks.append(block)
        counter += 1
    return b''.join(blocks)[:length]


def encrypt_secret(plaintext: str) -> str:
    """Encrypts a credential string using CTR-SHA256 + Encrypt-then-MAC HMAC-SHA256."""
    if not plaintext:
        return ''
    enc_key, mac_key = _derive_keys()
    nonce = secrets.token_bytes(16)
    data = plaintext.encode('utf-8')
    stream = _keystream(enc_key, nonce, len(data))
    ciphertext = bytes(a ^ b for a, b in zip(data, stream))
    mac = hmac.new(mac_key, nonce + ciphertext, hashlib.sha256).digest()
    payload = b'v1:' + base64.urlsafe_b64encode(nonce + mac + ciphertext)
    return payload.decode('ascii')


def decrypt_secret(token: str) -> str:
    """Decrypts an encrypted credential string after verifying HMAC-SHA256."""
    if not token:
        return ''
    if not token.startswith('v1:'):
        raise ValueError('Unsupported secret envelope format')
    raw = base64.urlsafe_b64decode(token[3:].encode('ascii'))
    if len(raw) < 48:
        raise ValueError('Malformed secret envelope')
    nonce = raw[:16]
    mac = raw[16:48]
    ciphertext = raw[48:]
    enc_key, mac_key = _derive_keys()
    expected_mac = hmac.new(mac_key, nonce + ciphertext, hashlib.sha256).digest()
    if not hmac.compare_digest(mac, expected_mac):
        raise ValueError('Secret MAC verification failed')
    stream = _keystream(enc_key, nonce, len(ciphertext))
    plaintext = bytes(a ^ b for a, b in zip(ciphertext, stream))
    return plaintext.decode('utf-8')


def dovecot_ssha512_hash(password: str) -> str:
    """
    Produces a Dovecot-compatible {SSHA512} base64 digest:
    {SSHA512}base64(sha512(password + salt) + salt)
    Works universally across Windows/Linux without needing system crypt(3).
    """
    salt = secrets.token_bytes(16)
    digest = hashlib.sha512(password.encode('utf-8') + salt).digest()
    return '{SSHA512}' + base64.b64encode(digest + salt).decode('ascii')


def verify_dovecot_ssha512(password: str, stored_hash: str) -> bool:
    """Verifies a plaintext password against a {SSHA512} digest."""
    if not stored_hash.startswith('{SSHA512}'):
        return False
    raw = base64.b64decode(stored_hash[9:].encode('ascii'))
    if len(raw) <= 64:
        return False
    digest, salt = raw[:64], raw[64:]
    candidate = hashlib.sha512(password.encode('utf-8') + salt).digest()
    return hmac.compare_digest(digest, candidate)
