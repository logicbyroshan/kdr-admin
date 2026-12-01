"""
Process the 4 official product logos from workspace root into crisp, trimmed WebP/PNG
brand assets under frontend/public/logos/, and update product 1200x630 OpenGraph cards.
"""
import os
from PIL import Image, ImageDraw, ImageFont

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.abspath(os.path.join(BASE_DIR, ".."))
PUBLIC_DIR = os.path.join(ROOT_DIR, "frontend", "public")
LOGOS_DIR = os.path.join(PUBLIC_DIR, "logos")
os.makedirs(LOGOS_DIR, exist_ok=True)


def clear_white_bg_if_opaque(im: Image.Image) -> Image.Image:
    im = im.convert("RGBA")
    px = im.load()
    w, h = im.size
    corner = px[2, 2]
    # Only strip near-white solid background if the corner is opaque white
    if corner[3] > 240 and corner[0] > 245 and corner[1] > 245 and corner[2] > 245:
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if r > 242 and g > 242 and b > 242:
                    px[x, y] = (r, g, b, 0)
    return im


def trim_and_pad_square(im: Image.Image, target_size: int) -> Image.Image:
    bbox = im.getbbox()
    if bbox:
        im = im.crop(bbox)
    w, h = im.size
    inner = int(target_size * 0.86)
    scale = min(inner / max(w, 1), inner / max(h, 1))
    nw, nh = max(1, round(w * scale)), max(1, round(h * scale))
    resized = im.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
    canvas.paste(resized, ((target_size - nw) // 2, (target_size - nh) // 2), resized)
    return canvas


def export_logos() -> dict[str, str]:
    mapping = {
        "cardflow": "CardFlow Logo New.png",
        "printflow": "PirntFlow.png",
        "vidyaflow": "VidyaMax Logo.png",
        "eazeflow": "EazeFlow.png",
    }
    exported = {}
    for slug, src_name in mapping.items():
        src_path = os.path.join(ROOT_DIR, src_name)
        if not os.path.exists(src_path):
            print(f"[SKIP] {src_name} not found")
            continue
        with Image.open(src_path) as raw:
            cleaned = raw.convert("RGBA")
            sq_256 = trim_and_pad_square(cleaned, 256)
            sq_128 = trim_and_pad_square(cleaned, 128)

            webp_128 = os.path.join(LOGOS_DIR, f"{slug}.webp")
            webp_256 = os.path.join(LOGOS_DIR, f"{slug}-256.webp")
            png_256 = os.path.join(LOGOS_DIR, f"{slug}.png")

            sq_128.save(webp_128, "WEBP", quality=92, method=6)
            sq_256.save(webp_256, "WEBP", quality=90, method=6)
            sq_256.save(png_256, "PNG", optimize=True)
            exported[slug] = png_256
            print(
                f"Processed {slug}: {webp_128} ({os.path.getsize(webp_128)}B), "
                f"{webp_256} ({os.path.getsize(webp_256)}B)"
            )
    return exported


def load_fonts():
    try:
        return (
            ImageFont.truetype("arial.ttf", 18),
            ImageFont.truetype("arialbd.ttf", 62),
            ImageFont.truetype("arial.ttf", 26),
            ImageFont.truetype("arialbd.ttf", 20),
            ImageFont.truetype("arial.ttf", 18),
        )
    except Exception:
        d = ImageFont.load_default()
        return d, d, d, d, d


def render_branded_og(slug: str, logo_path: str, accent: tuple[int, int, int], badge: str, title: str, subtitle: str, l1: str, l2: str, pills: list[str]):
    W, H = 1200, 630
    img = Image.new("RGBA", (W, H), (7, 11, 20, 255))
    draw = ImageDraw.Draw(img)

    for y in range(H):
        ratio = y / H
        r = int(7 + ratio * (accent[0] * 0.08))
        g = int(11 + ratio * (accent[1] * 0.08))
        b = int(20 + ratio * (accent[2] * 0.14))
        draw.line([(0, y), (W, y)], fill=(r, g, b, 255))

    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    odraw = ImageDraw.Draw(overlay)

    odraw.rectangle([(0, 0), (W, 6)], fill=(*accent, 255))

    fb, ft, fs, ftag, ff = load_fonts()
    bw = min(680, max(320, int(len(badge) * 11.8 + 56)))
    odraw.rounded_rectangle([(80, 78), (80 + bw, 123)], radius=12, fill=(*accent, 36), outline=(*accent, 200), width=2)
    odraw.rounded_rectangle([(845, 165), (1135, 455)], radius=24, fill=(255, 255, 255, 22), outline=(*accent, 110), width=2)

    img = Image.alpha_composite(img, overlay)
    if os.path.exists(logo_path):
        with Image.open(logo_path) as l_im:
            l_sq = l_im.convert("RGBA").resize((240, 240), Image.Resampling.LANCZOS)
            img.paste(l_sq, (870, 190), l_sq)

    draw = ImageDraw.Draw(img)
    light_accent = (min(255, accent[0] + 60), min(255, accent[1] + 60), min(255, accent[2] + 60))
    draw.text((104, 92), badge, font=fb, fill=(*light_accent, 255))
    draw.text((80, 158), title, font=ft, fill=(255, 255, 255, 255))
    draw.text((80, 248), subtitle, font=fs, fill=(*light_accent, 255))
    draw.text((80, 312), l1, font=fs, fill=(203, 213, 225, 255))
    draw.text((80, 352), l2, font=fs, fill=(203, 213, 225, 255))

    cx = 80
    for pill in pills:
        pw = max(175, int(len(pill) * 12.5 + 48))
        draw.rounded_rectangle([(cx, 430), (cx + pw, 475)], radius=8, fill=(15, 23, 42, 235), outline=(*accent, 140), width=1)
        draw.text((cx + 22, 442), pill, font=ftag, fill=(*light_accent, 255))
        cx += pw + 18

    draw.line([(80, 550), (1120, 550)], fill=(30, 41, 59, 255))
    draw.text((80, 570), "KDR Softwares • Navlakha, Indore, MP, India • https://kdrsoftwares.in", font=ff, fill=(148, 163, 184, 255))

    out = os.path.join(PUBLIC_DIR, f"og-{slug}.png")
    img.convert("RGB").save(out, "PNG", optimize=True)
    print(f"Updated og-{slug}.png ({os.path.getsize(out)}B)")


if __name__ == "__main__":
    logos = export_logos()
    specs = [
        ("cardflow", (0, 102, 255), "ACTIVE WORKFLOW PLATFORM • 100K+ RECORDS", "CardFlow", "Bulk ID Card Data Management & Photo Extraction", "Automate school rosters, Word/Excel image matching,", "duplicate verification, and CorelDRAW-ready exports.", ["Starter", "Professional", "Business"]),
        ("vidyaflow", (249, 115, 22), "SCHOOL & CAMPUS ADMINISTRATION", "VidyaFlow", "Smart Admissions, Fee Receipts & Attendance ERP", "Unifies student records, daily SMS alerts, dynamic", "fee receipting, report cards, and parent portals.", ["Starter", "Professional", "Enterprise"]),
        ("printflow", (16, 185, 129), "PRINT DESIGN & IMPOSITION AUTOMATION", "PrintFlow", "Coordinate Card Mapping & Multi-Up Sheet Imposition", "Bridge structured student records onto templates with", "dynamic 1D/2D barcodes, QR codes, and batch output.", ["Silver", "Gold", "Platinum"]),
        ("eazeflow", (139, 92, 246), "LOCAL-FIRST PRODUCTIVITY SUITE", "EazeFlow", "Batch Spreadsheet Normalization & File Utilities", "Sanitize messy Excel sheets, strip invalid characters,", "and process batch documents locally with zero cloud upload.", ["Basic", "Plus", "Premium"]),
    ]
    for slug, accent, badge, title, sub, l1, l2, pills in specs:
        if slug in logos:
            render_branded_og(slug, logos[slug], accent, badge, title, sub, l1, l2, pills)
