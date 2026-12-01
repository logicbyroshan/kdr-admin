"""
Server-side input validation, HTML sanitization, media file inspection, and SVG scrubbing.
"""
import html
import io
import os
import re
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from PIL import Image
from rest_framework.exceptions import ValidationError

ALLOWED_HTML_TAGS = {
    'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's',
    'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'li',
    'blockquote', 'code', 'pre', 'hr',
    'a', 'img', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
}

VOID_HTML_TAGS = {'br', 'hr', 'img'}

ALLOWED_HTML_ATTRS = {
    'a': {'href', 'title', 'target', 'rel'},
    'img': {'src', 'alt', 'width', 'height', 'title'},
    'th': {'colspan', 'rowspan'},
    'td': {'colspan', 'rowspan'},
}

SAFE_URL_RE = re.compile(r'^(https?://|/|mailto:|tel:|#)', re.IGNORECASE)
FORBIDDEN_IMAGE_EXTS = {'.php', '.exe', '.sh', '.bat', '.js', '.html', '.htm'}
ALLOWED_RASTER_EXTS = {'.webp', '.png', '.jpg', '.jpeg', '.avif'}
MAX_MEDIA_BYTES = 10 * 1024 * 1024  # 10 MB


def is_safe_url(value: str, allow_relative: bool = True) -> bool:
    if not value:
        return True
    cleaned = value.strip()
    if any(cleaned.lower().startswith(bad) for bad in ('javascript:', 'data:', 'vbscript:')):
        return False
    if not allow_relative and cleaned.startswith('/'):
        return False
    return bool(SAFE_URL_RE.match(cleaned))


def validate_safe_url(value: str) -> str:
    if not is_safe_url(value):
        raise ValidationError('URL contains an unsupported or unsafe protocol.')
    return value.strip()


class _AllowlistHTMLSanitizer(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.chunks: list[str] = []
        self.skip_depth = 0
        self.skip_tags = {'script', 'style', 'iframe', 'object', 'embed', 'svg', 'form'}

    def handle_starttag(self, tag, attrs):
        tag_l = tag.lower()
        if tag_l in self.skip_tags:
            self.skip_depth += 1
            return
        if self.skip_depth > 0 or tag_l not in ALLOWED_HTML_TAGS:
            return

        allowed_attrs = ALLOWED_HTML_ATTRS.get(tag_l, set())
        clean_attrs = []
        has_blank_target = False
        for attr_name, attr_val in attrs:
            name_l = attr_name.lower()
            if name_l.startswith('on') or name_l not in allowed_attrs:
                continue
            val = (attr_val or '').strip()
            if name_l in ('href', 'src') and not is_safe_url(val):
                continue
            if name_l == 'target' and val == '_blank':
                has_blank_target = True
            clean_attrs.append(f'{name_l}="{html.escape(val, quote=True)}"')

        if tag_l == 'a' and has_blank_target:
            clean_attrs = [a for a in clean_attrs if not a.startswith('rel=')]
            clean_attrs.append('rel="noopener noreferrer"')

        attr_str = (' ' + ' '.join(clean_attrs)) if clean_attrs else ''
        self.chunks.append(f'<{tag_l}{attr_str}>')

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)

    def handle_endtag(self, tag):
        tag_l = tag.lower()
        if tag_l in self.skip_tags:
            if self.skip_depth > 0:
                self.skip_depth -= 1
            return
        if self.skip_depth > 0 or tag_l not in ALLOWED_HTML_TAGS or tag_l in VOID_HTML_TAGS:
            return
        self.chunks.append(f'</{tag_l}>')

    def handle_data(self, data):
        if self.skip_depth == 0:
            self.chunks.append(html.escape(data, quote=False))

    def handle_entityref(self, name):
        if self.skip_depth == 0:
            self.chunks.append(f'&{name};')

    def handle_charref(self, name):
        if self.skip_depth == 0:
            self.chunks.append(f'&#{name};')


def sanitize_html(raw_html: str) -> str:
    if not raw_html:
        return ''
    parser = _AllowlistHTMLSanitizer()
    parser.feed(raw_html)
    parser.close()
    return ''.join(parser.chunks).strip()


def sanitize_svg_bytes(svg_bytes: bytes) -> bytes:
    if b'<!DOCTYPE' in svg_bytes.upper() or b'<!ENTITY' in svg_bytes.upper():
        raise ValidationError('SVG files with DOCTYPE or ENTITY declarations are not permitted.')

    try:
        root = ET.fromstring(svg_bytes)
    except ET.ParseError as exc:
        raise ValidationError(f'Invalid SVG XML: {exc}')

    if not root.tag.lower().endswith('svg'):
        raise ValidationError('Root element must be <svg>.')

    forbidden_tags = {'script', 'foreignobject', 'iframe', 'object', 'embed'}

    def clean_elem(elem):
        to_remove = []
        for child in list(elem):
            local_name = child.tag.split('}')[-1].lower()
            if local_name in forbidden_tags:
                to_remove.append(child)
            else:
                clean_elem(child)
        for rem in to_remove:
            elem.remove(rem)

        for k in list(elem.attrib.keys()):
            k_lower = k.split('}')[-1].lower()
            v_val = (elem.attrib[k] or '').strip().lower()
            if k_lower.startswith('on') or v_val.startswith('javascript:') or v_val.startswith('data:text/html'):
                del elem.attrib[k]

    clean_elem(root)
    return ET.tostring(root, encoding='utf-8', xml_declaration=False)


def inspect_and_sanitize_media(uploaded_file) -> dict:
    name = getattr(uploaded_file, 'name', '') or ''
    ext = os.path.splitext(name)[1].lower()
    if ext in FORBIDDEN_IMAGE_EXTS:
        raise ValidationError('Executable or script files cannot be uploaded.')

    size = getattr(uploaded_file, 'size', 0)
    if size > MAX_MEDIA_BYTES:
        raise ValidationError('File exceeds the 10 MB media upload limit.')

    raw_bytes = uploaded_file.read()
    uploaded_file.seek(0)

    if ext == '.svg':
        clean_svg = sanitize_svg_bytes(raw_bytes)
        from django.core.files.base import ContentFile
        sanitized_file = ContentFile(clean_svg, name=name)
        return {
            'sanitized_file': sanitized_file,
            'media_type': 'svg',
            'mime_type': 'image/svg+xml',
            'width': None,
            'height': None,
            'file_size': len(clean_svg),
        }

    if ext in ALLOWED_RASTER_EXTS:
        try:
            with Image.open(io.BytesIO(raw_bytes)) as im:
                im.verify()
            with Image.open(io.BytesIO(raw_bytes)) as im2:
                width, height = im2.size
                fmt = (im2.format or '').upper()
        except Exception:
            raise ValidationError('Uploaded file is not a valid image.')

        mime_map = {
            'WEBP': 'image/webp',
            'PNG': 'image/png',
            'JPEG': 'image/jpeg',
            'AVIF': 'image/avif',
        }
        return {
            'sanitized_file': None,
            'media_type': 'image',
            'mime_type': mime_map.get(fmt, f'image/{ext.lstrip(".")}'),
            'width': width,
            'height': height,
            'file_size': len(raw_bytes),
        }

    raise ValidationError(
        'Unsupported media format. Permitted formats: WebP, AVIF, PNG, JPEG, or sanitized SVG.'
    )


def validate_schema_markup(schema_obj) -> None:
    if schema_obj in (None, {}, []):
        return
    if not isinstance(schema_obj, (dict, list)):
        raise ValidationError('Schema JSON must be an object or array of Schema.org objects.')
    items = schema_obj if isinstance(schema_obj, list) else [schema_obj]
    for item in items:
        if not isinstance(item, dict):
            raise ValidationError('Each schema entry must be a JSON object.')
        if '@type' not in item:
            raise ValidationError('Schema.org object must define "@type".')
        serialized = str(item).lower()
        if '<script' in serialized or 'javascript:' in serialized:
            raise ValidationError('Unsafe script payload detected inside schema markup.')

