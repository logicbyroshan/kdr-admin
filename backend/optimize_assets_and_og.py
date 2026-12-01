"""
Optimize public WebP/PNG brand images and generate remaining 1200x630 OpenGraph previews.
"""
import os
from PIL import Image, ImageDraw, ImageFont

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PUBLIC_DIR = os.path.join(BASE_DIR, "..", "frontend", "public")
LOGO_512 = os.path.join(PUBLIC_DIR, "logo-512.png")
LOGO_RAW = os.path.join(PUBLIC_DIR, "logo.png")


def optimize_images() -> None:
    philosophy_src = os.path.join(PUBLIC_DIR, "philosophy.png")
    if os.path.exists(philosophy_src):
        with Image.open(philosophy_src) as im:
            im_rgba = im.convert("RGBA")
            w, h = im_rgba.size

            w900 = 900
            h900 = round(h * (w900 / w))
            resized_900 = im_rgba.resize((w900, h900), Image.Resampling.LANCZOS)
            webp_900 = os.path.join(PUBLIC_DIR, "philosophy.webp")
            resized_900.save(webp_900, "WEBP", quality=76, method=6)

            w640 = 640
            h640 = round(h * (w640 / w))
            resized_640 = im_rgba.resize((w640, h640), Image.Resampling.LANCZOS)
            webp_640 = os.path.join(PUBLIC_DIR, "philosophy-640.webp")
            resized_640.save(webp_640, "WEBP", quality=76, method=6)

            w448 = 448
            h448 = round(h * (w448 / w))
            resized_448 = im_rgba.resize((w448, h448), Image.Resampling.LANCZOS)
            webp_448 = os.path.join(PUBLIC_DIR, "philosophy-448.webp")
            resized_448.save(webp_448, "WEBP", quality=76, method=6)

            # Quantized optimized PNG fallback at 900w instead of 1.37 MB raw 1376x768
            fallback_png = resized_900.quantize(colors=256, method=Image.Quantize.FASTOCTREE)
            fallback_png.save(philosophy_src, "PNG", optimize=True)

            print(
                f"philosophy optimized -> philosophy.png: {os.path.getsize(philosophy_src)}B, "
                f"philosophy.webp: {os.path.getsize(webp_900)}B, "
                f"philosophy-640.webp: {os.path.getsize(webp_640)}B, "
                f"philosophy-448.webp: {os.path.getsize(webp_448)}B"
            )

    if os.path.exists(LOGO_512):
        import base64
        from io import BytesIO
        with Image.open(LOGO_512) as im:
            im_96 = im.convert("RGBA").resize((96, 96), Image.Resampling.LANCZOS).quantize(
                colors=256, method=Image.Quantize.FASTOCTREE
            )
            buf = BytesIO()
            im_96.save(buf, format="PNG", optimize=True)
            b64 = base64.b64encode(buf.getvalue()).decode("ascii")
            svg_path = os.path.join(PUBLIC_DIR, "favicon.svg")
            svg_content = (
                '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="100%" height="100%">\n'
                f'  <image width="96" height="96" href="data:image/png;base64,{b64}" />\n'
                '</svg>\n'
            )
            with open(svg_path, "w", encoding="utf-8") as f:
                f.write(svg_content)
            print(f"favicon.svg optimized -> {os.path.getsize(svg_path)}B")

    logo_src = LOGO_512 if os.path.exists(LOGO_512) else LOGO_RAW
    if os.path.exists(logo_src):
        with Image.open(logo_src) as im:
            im_rgba = im.convert("RGBA")
            logo_sm = im_rgba.resize((96, 96), Image.Resampling.LANCZOS)
            logo_sm_path = os.path.join(PUBLIC_DIR, "logo-sm.webp")
            logo_sm.save(logo_sm_path, "WEBP", quality=92, method=6)

            logo_256 = im_rgba.resize((256, 256), Image.Resampling.LANCZOS)
            logo_webp_path = os.path.join(PUBLIC_DIR, "logo.webp")
            logo_256.save(logo_webp_path, "WEBP", quality=90, method=6)
            print(
                f"logo optimized -> logo-sm.webp: {os.path.getsize(logo_sm_path)}B, "
                f"logo.webp: {os.path.getsize(logo_webp_path)}B"
            )

    og_default = os.path.join(PUBLIC_DIR, "og-image.png")
    if os.path.exists(og_default):
        with Image.open(og_default) as im:
            print(f"og-image.png -> {im.size}, {os.path.getsize(og_default)}B")


def load_fonts():
    try:
        return (
            ImageFont.truetype("arial.ttf", 18),
            ImageFont.truetype("arialbd.ttf", 60),
            ImageFont.truetype("arial.ttf", 26),
            ImageFont.truetype("arialbd.ttf", 20),
            ImageFont.truetype("arial.ttf", 18),
        )
    except Exception:
        default_font = ImageFont.load_default()
        return default_font, default_font, default_font, default_font, default_font


def render_og_card(
    filename: str,
    badge: str,
    title: str,
    subtitle: str,
    line1: str,
    line2: str,
    pills: list[str],
    badge_accent: tuple[int, int, int] = (56, 189, 248),
) -> None:
    W, H = 1200, 630
    img = Image.new("RGBA", (W, H), (7, 13, 26, 255))
    draw = ImageDraw.Draw(img)

    for y in range(H):
        ratio = y / H
        r = int(7 + ratio * 4)
        g = int(13 + ratio * 24)
        b = int(26 + ratio * 62)
        draw.line([(0, y), (W, y)], fill=(r, g, b, 255))

    # Top cobalt brand bar
    draw.rectangle([(0, 0), (W, 6)], fill=(0, 98, 227, 255))

    if os.path.exists(LOGO_512):
        with Image.open(LOGO_512) as logo_im:
            logo = logo_im.convert("RGBA").resize((250, 250), Image.Resampling.LANCZOS)
            img.paste(logo, (870, 190), logo)

    font_badge, font_title, font_subtitle, font_tag, font_footer = load_fonts()

    badge_w = min(680, max(360, int(len(badge) * 12.2 + 56)))
    draw.rounded_rectangle(
        [(80, 78), (80 + badge_w, 123)],
        radius=12,
        fill=(0, 98, 227, 45),
        outline=(badge_accent[0], badge_accent[1], badge_accent[2], 190),
        width=2,
    )
    draw.text((104, 92), badge, font=font_badge, fill=(*badge_accent, 255))

    draw.text((80, 158), title, font=font_title, fill=(255, 255, 255, 255))
    draw.text((80, 248), subtitle, font=font_subtitle, fill=(56, 189, 248, 255))
    draw.text((80, 312), line1, font=font_subtitle, fill=(203, 213, 225, 255))
    draw.text((80, 352), line2, font=font_subtitle, fill=(203, 213, 225, 255))

    cursor_x = 80
    for pill in pills:
        pill_w = max(195, int(len(pill) * 12.5 + 48))
        draw.rounded_rectangle(
            [(cursor_x, 430), (cursor_x + pill_w, 475)],
            radius=8,
            fill=(15, 23, 42, 220),
            outline=(51, 65, 85, 255),
            width=1,
        )
        draw.text((cursor_x + 22, 442), pill, font=font_tag, fill=(16, 185, 129, 255))
        cursor_x += pill_w + 18

    draw.line([(80, 550), (1120, 550)], fill=(30, 41, 59, 255))
    draw.text(
        (80, 570),
        "KDR Softwares • Navlakha, Indore, MP, India • https://kdrsoftwares.in",
        font=font_footer,
        fill=(148, 163, 184, 255),
    )

    out_path = os.path.join(PUBLIC_DIR, filename)
    img.convert("RGB").save(out_path, "PNG", optimize=True)
    print(f"Generated {filename} ({os.path.getsize(out_path)}B)")


def generate_missing_og() -> None:
    specs = [
        (
            "og-printflow.png",
            "B2B PRINT WORKFLOW PLATFORM",
            "PrintFlow",
            "B2B Print Order & Production Workflow Software",
            "Track commercial print jobs, dealer approvals, batch queues,",
            "and billing milestones across printing houses in India.",
            ["Dealer Portals", "Job Queues", "Billing Sync"],
        ),
        (
            "og-eazeflow.png",
            "ENTERPRISE RETAIL & ERP SUITE",
            "EazeFlow",
            "GST Inventory, Billing & POS Automation Suite",
            "Unified stock reconciliation, barcode GST invoicing, and",
            "multi-branch accounting built for growing Indian SMEs.",
            ["GST Billing", "Stock Sync", "Multi-Branch"],
        ),
        (
            "og-services.png",
            "CUSTOM ENGINEERING STUDIO • INDORE",
            "KDR Software Services",
            "Full-Stack Web, Custom ERP & Maintenance Retainers",
            "Production React, TypeScript & Python/Django systems built",
            "for measurable revenue, security, and operational clarity.",
            ["Web Apps", "Custom ERP", "99.9% SLA"],
        ),
        (
            "og-web-development.png",
            "CORE SERVICE • WEB ENGINEERING",
            "Website Development",
            "High-Converting Corporate Sites & SEO-Ready Portals",
            "Fast React + Vite frontends engineered for mobile speed,",
            "clean technical SEO, and lead conversion.",
            ["Core Web Vitals", "Technical SEO", "Mobile First"],
        ),
        (
            "og-custom-software.png",
            "CORE SERVICE • BESPOKE SYSTEMS",
            "Custom Software & ERP",
            "Tailored Internal Portals, Billing & SaaS Architectures",
            "Role-based Python/Django & SQL workflows engineered around",
            "your exact business approvals, reports, and APIs.",
            ["Django + React", "RBAC Auth", "API Integrations"],
        ),
        (
            "og-business-solutions.png",
            "CORE SERVICE • DIGITAL TRANSFORMATION",
            "Business Tech Solutions",
            "Workflow Automation, CRM Sync & Cloud Migration",
            "Eliminate disconnected spreadsheets with automated GST,",
            "notification, and multi-office reporting pipelines.",
            ["Automation", "Zero Paperwork", "Cloud Ops"],
        ),
        (
            "og-website-maintenance.png",
            "CORE SERVICE • MANAGED CARE",
            "Website Maintenance",
            "Ongoing Security Patches, Backups & Speed Tuning",
            "Proactive server health checks, SSL renewals, dependency",
            "updates, and urgent SLA engineering support.",
            ["24/7 Monitoring", "Security Fixes", "Fast SLA"],
        ),
    ]
    for args in specs:
        render_og_card(*args)


if __name__ == "__main__":
    optimize_images()
    generate_missing_og()

