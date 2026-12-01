"""
Generate lightweight subtle ambient poster WebP for HeroSection video fallback & instant first paint.
"""
from PIL import Image, ImageDraw
import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
OUTPUT_PATH = os.path.join(BASE_DIR, "..", "frontend", "public", "hero-poster.webp")

W, H = 1280, 720
img = Image.new("RGB", (W, H), (7, 11, 20))
draw = ImageDraw.Draw(img)

# Subtle cobalt ambient radial highlight on the right side matching video composition
cx, cy = int(W * 0.72), int(H * 0.45)
max_r = 460
for r in range(max_r, 0, -4):
    intensity = (1 - (r / max_r)) ** 2
    col_r = int(7 + intensity * 12)
    col_g = int(11 + intensity * 45)
    col_b = int(20 + intensity * 115)
    draw.ellipse([(cx - r, cy - r), (cx + r, cy + r)], fill=(col_r, col_g, col_b))

img.save(OUTPUT_PATH, "WEBP", quality=82, method=6)
print(f"Generated {OUTPUT_PATH} ({os.path.getsize(OUTPUT_PATH)} bytes)")

