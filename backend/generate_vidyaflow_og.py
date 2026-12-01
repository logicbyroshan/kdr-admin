"""
Generate dedicated 1200x630 OpenGraph social image for VidyaFlow.
"""
from PIL import Image, ImageDraw, ImageFont
import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
OUTPUT_PATH = os.path.join(BASE_DIR, "..", "frontend", "public", "og-vidyaflow.png")
LOGO_PATH = os.path.join(BASE_DIR, "..", "frontend", "public", "logo-512.png")

W, H = 1200, 630
img = Image.new("RGBA", (W, H), (7, 13, 26, 255))
draw = ImageDraw.Draw(img)

for y in range(H):
    ratio = y / H
    r = int(7 + ratio * (10 - 7))
    g = int(13 + ratio * (37 - 13))
    b = int(26 + ratio * (88 - 26))
    draw.line([(0, y), (W, y)], fill=(r, g, b, 255))

draw.rectangle([(0, 0), (W, 6)], fill=(0, 98, 227, 255))

if os.path.exists(LOGO_PATH):
    logo = Image.open(LOGO_PATH).convert("RGBA")
    logo = logo.resize((260, 260), Image.Resampling.LANCZOS)
    img.paste(logo, (850, 185), logo)

draw.rounded_rectangle([(80, 80), (510, 125)], radius=12, fill=(0, 98, 227, 40), outline=(0, 132, 255, 180), width=2)

try:
    font_badge = ImageFont.truetype("arial.ttf", 18)
    font_title = ImageFont.truetype("arialbd.ttf", 64)
    font_subtitle = ImageFont.truetype("arial.ttf", 26)
    font_tag = ImageFont.truetype("arialbd.ttf", 20)
    font_footer = ImageFont.truetype("arial.ttf", 18)
except Exception:
    font_badge = font_title = font_subtitle = font_tag = font_footer = ImageFont.load_default()

draw.text((105, 93), "ACTIVE SCHOOL MANAGEMENT SYSTEM", font=font_badge, fill=(56, 189, 248, 255))
draw.text((80, 160), "VidyaFlow", font=font_title, fill=(255, 255, 255, 255))
draw.text((80, 255), "Smart School & Campus Administration Platform", font=font_subtitle, fill=(0, 132, 255, 255))
draw.text((80, 315), "Unifies student admissions, attendance SMS alerts,", font=font_subtitle, fill=(203, 213, 225, 255))
draw.text((80, 355), "dynamic fee receipts, grading, and parent notices.", font=font_subtitle, fill=(203, 213, 225, 255))

draw.rounded_rectangle([(80, 430), (310, 475)], radius=8, fill=(15, 23, 42, 220), outline=(51, 65, 85, 255), width=1)
draw.text((100, 442), "Fee Receipts", font=font_tag, fill=(16, 185, 129, 255))

draw.rounded_rectangle([(330, 430), (570, 475)], radius=8, fill=(15, 23, 42, 220), outline=(51, 65, 85, 255), width=1)
draw.text((350, 442), "Attendance Alerts", font=font_tag, fill=(16, 185, 129, 255))

draw.rounded_rectangle([(590, 430), (820, 475)], radius=8, fill=(15, 23, 42, 220), outline=(51, 65, 85, 255), width=1)
draw.text((610, 442), "Report Cards", font=font_tag, fill=(16, 185, 129, 255))

draw.line([(80, 550), (1120, 550)], fill=(30, 41, 59, 255))
draw.text((80, 570), "KDR Softwares • Navlakha, Indore, MP, India • https://kdrsoftwares.in", font=font_footer, fill=(148, 163, 184, 255))

img = img.convert("RGB")
img.save(OUTPUT_PATH, "PNG", optimize=True)
print(f"Generated {OUTPUT_PATH} ({os.path.getsize(OUTPUT_PATH)} bytes)")

