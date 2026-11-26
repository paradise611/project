"""生成 PWA 图标（Pillow）。"""
from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "web" / "public" / "icons"
OUT.mkdir(parents=True, exist_ok=True)
M = 1024


def lerp(a: int, b: int, t: float) -> int:
    return round(a + (b - a) * t)


def gradient() -> Image.Image:
    img = Image.new("RGB", (M, M))
    draw = ImageDraw.Draw(img)
    for y in range(M):
        t = y / (M - 1)
        color = (lerp(15, 14, t), lerp(118, 116, t), lerp(110, 144, t))
        draw.line([(0, y), (M, y)], fill=color)
    overlay = Image.new("RGBA", (M, M), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    od.ellipse((-320, -380, 720, 460), fill=(255, 255, 255, 30))
    od.ellipse((560, 580, 1280, 1300), fill=(255, 196, 92, 22))
    return Image.alpha_composite(img.convert("RGBA"), overlay)


def make_master(maskable: bool) -> Image.Image:
    base = gradient()
    if maskable:
        canvas = base
        scale = 0.72
    else:
        radius = 200
        mask = Image.new("L", (M, M), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, M - 1, M - 1), radius=radius, fill=255)
        canvas = Image.new("RGBA", (M, M), (0, 0, 0, 0))
        canvas.paste(base, (0, 0), mask)
        scale = 0.9

    def sx(x: float) -> float:
        return 512 + (x - 512) * scale

    def sy(y: float) -> float:
        return 512 + (y - 512) * scale

    # 柔和投影
    shadow = Image.new("RGBA", (M, M), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle(
        (sx(276), sy(300), sx(746), sy(625)),
        radius=96 * scale,
        fill=(6, 52, 48, 90),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(26))
    canvas = Image.alpha_composite(canvas, shadow)

    layer = Image.new("RGBA", (M, M), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    white = (255, 255, 255, 255)
    # 气泡
    d.rounded_rectangle(
        (sx(276), sy(292), sx(746), sy(612)),
        radius=96 * scale,
        fill=white,
    )
    # 尾巴
    d.polygon(
        [(sx(352), sy(548)), (sx(352), sy(724)), (sx(506), sy(596))],
        fill=white,
    )
    # 三个点
    r = 30 * scale
    for x in (404, 512, 620):
        d.ellipse((sx(x) - r, sy(455) - r, sx(x) + r, sy(455) + r), fill=(15, 118, 110, 255))
    # 四角星
    cx, cy = sx(760), sy(266)
    outer, inner = 74 * scale, 26 * scale
    pts = []
    for i in range(8):
        ang = math.pi / 4 * i - math.pi / 2
        rad = outer if i % 2 == 0 else inner
        pts.append((cx + math.cos(ang) * rad, cy + math.sin(ang) * rad))
    d.polygon(pts, fill=(245, 158, 11, 255))
    d.ellipse((cx - 9 * scale, cy - 9 * scale, cx + 9 * scale, cy + 9 * scale), fill=(255, 255, 255, 235))

    return Image.alpha_composite(canvas, layer)


def save(img: Image.Image, size: int, name: str) -> None:
    resized = img.resize((size, size), Image.LANCZOS)
    resized.save(OUT / name, "PNG", optimize=True)


normal = make_master(False)
for size, name in [
    (512, "icon-512.png"),
    (192, "icon-192.png"),
    (180, "apple-touch-icon.png"),
    (32, "favicon-32.png"),
]:
    save(normal, size, name)

save(make_master(True), 512, "maskable-512.png")
print("icons ->", OUT)
for p in sorted(OUT.glob("*.png")):
    print(p.name, p.stat().st_size)
