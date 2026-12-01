"""
Real live DNS, PTR, SMTP, and IMAP connectivity diagnostics for KDR Mail.
Queries public DNS-over-HTTPS (Cloudflare 1.1.1.1) and sockets rather than returning cached/mock values.
"""

import imaplib
import json
import smtplib
import socket
import ssl
import urllib.error
import urllib.parse
import urllib.request
from django.utils import timezone


def _doh_query(name: str, record_type: str, timeout: float = 4.0) -> dict:
    endpoints = [
        f'https://dns.google/resolve?name={urllib.parse.quote(name)}&type={urllib.parse.quote(record_type)}',
        f'https://cloudflare-dns.com/dns-query?name={urllib.parse.quote(name)}&type={urllib.parse.quote(record_type)}',
    ]
    last_err = 'DNS query failed'
    for url in endpoints:
        req = urllib.request.Request(
            url,
            headers={'Accept': 'application/dns-json', 'User-Agent': 'KDR-Mail-Diagnostics/1.0'},
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                data = json.loads(resp.read().decode('utf-8'))
                answers = data.get('Answer') or []
                return {
                    'reachable': True,
                    'status': data.get('Status'),
                    'records': [str(a.get('data', '')).strip('"') for a in answers],
                }
        except (urllib.error.URLError, TimeoutError, ValueError, OSError) as exc:
            last_err = str(exc)
            continue
    return {
        'reachable': False,
        'error': last_err,
        'records': [],
    }


def _reverse_ip_arpa(ip_address: str) -> str:
    parts = ip_address.strip().split('.')
    if len(parts) == 4:
        return '.'.join(reversed(parts)) + '.in-addr.arpa'
    return ''


def verify_domain_dns(domain_config) -> dict:
    """Performs live DNS inspection for A, MX, SPF, DKIM, DMARC, and PTR records."""
    domain = domain_config.domain.strip()
    mail_host = domain_config.mail_host.strip()
    selector = (domain_config.dkim_selector or 'mail').strip()
    vps_ip = (domain_config.vps_ip or '').strip()

    a_res = _doh_query(mail_host, 'A')
    mx_res = _doh_query(domain, 'MX')
    txt_res = _doh_query(domain, 'TXT')
    dkim_res = _doh_query(f'{selector}._domainkey.{domain}', 'TXT')
    wildcard_dkim_res = _doh_query(f'*._domainkey.{domain}', 'TXT')
    dmarc_res = _doh_query(f'_dmarc.{domain}', 'TXT')
    arpa = _reverse_ip_arpa(vps_ip)
    ptr_res = _doh_query(arpa, 'PTR') if arpa else {'reachable': False, 'records': [], 'error': 'Invalid IPv4'}

    spf_records = [r for r in txt_res['records'] if r.lower().startswith('v=spf1')]
    spf_value = spf_records[0] if spf_records else ''
    spf_blocks_all = spf_value.strip().lower() == 'v=spf1 -all'

    dkim_values = [r for r in dkim_res['records'] if 'v=dkim1' in r.lower()]
    dkim_has_pubkey = any('p=' in v and not v.rstrip('; ').endswith('p=') for v in dkim_values)

    dmarc_values = [r for r in dmarc_res['records'] if 'v=dmarc1' in r.lower()]
    dmarc_value = dmarc_values[0] if dmarc_values else ''

    mx_points_to_mail = any(mail_host.lower() in r.lower() for r in mx_res['records'])
    a_points_to_vps = (vps_ip in a_res['records']) if vps_ip else bool(a_res['records'])
    ptr_matches_mail = any(mail_host.lower() in r.lower() for r in ptr_res['records'])

    checks = [
        {
            'key': 'a_mail',
            'label': f'A Record ({mail_host})',
            'expected': f'{vps_ip} (Cloudflare DNS Only / Unproxied)',
            'actual': a_res['records'],
            'passed': a_points_to_vps,
            'status': 'pass' if a_points_to_vps else ('fail' if a_res['reachable'] else 'unreachable'),
            'recommendation': (
                'Verified'
                if a_points_to_vps
                else f'Add A record: {mail_host} -> {vps_ip} with Cloudflare Proxy OFF (DNS Only).'
            ),
        },
        {
            'key': 'mx',
            'label': f'MX Record ({domain})',
            'expected': f'10 {mail_host}',
            'actual': mx_res['records'],
            'passed': mx_points_to_mail,
            'status': 'pass' if mx_points_to_mail else ('fail' if mx_res['reachable'] else 'unreachable'),
            'recommendation': (
                'Verified'
                if mx_points_to_mail
                else f'Add MX record on @ ({domain}) pointing to {mail_host} (Priority 10, DNS Only).'
            ),
        },
        {
            'key': 'spf',
            'label': f'SPF Record ({domain})',
            'expected': domain_config.spf_expected,
            'actual': spf_records,
            'passed': bool(spf_value) and not spf_blocks_all,
            'status': 'pass' if (spf_value and not spf_blocks_all) else ('fail' if txt_res['reachable'] else 'unreachable'),
            'recommendation': (
                'Verified'
                if (spf_value and not spf_blocks_all)
                else 'Current SPF is missing or "v=spf1 -all" (blocks all outbound mail). Update to allow mail.kdrsoftwares.in / 144.79.166.17.'
            ),
        },
        {
            'key': 'dkim',
            'label': f'DKIM Record ({selector}._domainkey.{domain})',
            'expected': f'v=DKIM1; k=rsa; p=<RSA_PUBLIC_KEY>',
            'actual': dkim_values or wildcard_dkim_res['records'],
            'passed': dkim_has_pubkey,
            'status': 'pass' if dkim_has_pubkey else ('fail' if dkim_res['reachable'] else 'unreachable'),
            'recommendation': (
                'Verified'
                if dkim_has_pubkey
                else f'Publish non-empty RSA public key at {selector}._domainkey.{domain} (remove or replace empty *._domainkey placeholder).'
            ),
        },
        {
            'key': 'dmarc',
            'label': f'DMARC Record (_dmarc.{domain})',
            'expected': domain_config.dmarc_expected,
            'actual': dmarc_values,
            'passed': bool(dmarc_value),
            'status': 'pass' if dmarc_value else ('fail' if dmarc_res['reachable'] else 'unreachable'),
            'recommendation': (
                'DMARC present (Note: avoid p=reject until SPF + DKIM keys are verified active)'
                if 'p=reject' in dmarc_value.lower() and (not dkim_has_pubkey or spf_blocks_all)
                else ('Verified' if dmarc_value else f'Add TXT record at _dmarc.{domain}')
            ),
        },
        {
            'key': 'ptr',
            'label': f'PTR / Reverse DNS ({vps_ip})',
            'expected': mail_host,
            'actual': ptr_res['records'],
            'passed': ptr_matches_mail,
            'status': 'pass' if ptr_matches_mail else ('warning' if ptr_res['reachable'] else 'unreachable'),
            'recommendation': (
                'Verified'
                if ptr_matches_mail
                else f'Set Reverse DNS (PTR) for {vps_ip} -> {mail_host} in your VPS provider control panel (cannot be set in Cloudflare).'
            ),
        },
    ]

    result = {
        'checked_at': timezone.now().isoformat(),
        'domain': domain,
        'mail_host': mail_host,
        'vps_ip': vps_ip,
        'all_passed': all(c['passed'] for c in checks),
        'checks': checks,
    }
    domain_config.dns_verification_cache = result
    domain_config.last_dns_checked_at = timezone.now()
    domain_config.save(update_fields=['dns_verification_cache', 'last_dns_checked_at', 'updated_at'])
    return result


def test_smtp_connection(host: str, port: int, use_tls: bool, use_ssl: bool, username: str = '', password: str = '') -> dict:
    """Attempts a real SMTP socket + EHLO + STARTTLS/SSL + optional AUTH handshake."""
    if not host:
        return {'ok': False, 'error': 'SMTP host is empty.'}
    try:
        context = ssl.create_default_context()
        if use_ssl:
            server = smtplib.SMTP_SSL(host, port, timeout=6, context=context)
        else:
            server = smtplib.SMTP(host, port, timeout=6)
        code, banner = server.ehlo()
        tls_active = bool(use_ssl)
        if use_tls and not use_ssl:
            server.starttls(context=context)
            code, banner = server.ehlo()
            tls_active = True
        authenticated = False
        if username and password:
            server.login(username, password)
            authenticated = True
        server.quit()
        return {
            'ok': True,
            'host': host,
            'port': port,
            'tls': tls_active,
            'authenticated': authenticated,
            'ehlo_code': code,
            'banner': banner.decode('utf-8', errors='replace') if isinstance(banner, bytes) else str(banner),
        }
    except Exception as exc:
        return {
            'ok': False,
            'host': host,
            'port': port,
            'error': str(exc),
        }


def test_imap_connection(host: str, port: int, use_ssl: bool, username: str = '', password: str = '') -> dict:
    """Attempts a real IMAP connection + capability + optional login."""
    if not host:
        return {'ok': False, 'error': 'IMAP host is empty.'}
    try:
        context = ssl.create_default_context()
        if use_ssl:
            conn = imaplib.IMAP4_SSL(host, port, ssl_context=context, timeout=6)
        else:
            conn = imaplib.IMAP4(host, port, timeout=6)
        authenticated = False
        if username and password:
            conn.login(username, password)
            authenticated = True
        caps = conn.capabilities
        conn.logout()
        return {
            'ok': True,
            'host': host,
            'port': port,
            'ssl': use_ssl,
            'authenticated': authenticated,
            'capabilities': [c.decode('utf-8', errors='replace') if isinstance(c, bytes) else str(c) for c in caps],
        }
    except Exception as exc:
        return {
            'ok': False,
            'host': host,
            'port': port,
            'error': str(exc),
        }
