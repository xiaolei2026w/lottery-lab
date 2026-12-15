#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成 PWA 图标（走势研习社）"""

import os
from PIL import Image, ImageDraw, ImageFont

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "icons")
os.makedirs(OUT, exist_ok=True)

FONT_BOLD = "C:/Windows/Fonts/msyhbd.ttc"
FONT_NUM = "C:/Windows/Fonts/arialbd.ttf"

BG_TOP = (16, 22, 42)
BG_BOTTOM = (7, 11, 22)
RED = (255, 77, 94)
BLUE = (61, 139, 255)
GOLD = (255, 215, 106)


def gradient_bg(size):
    img = Image.new("RGB", (size, size), BG_BOTTOM)
    d = ImageDraw.Draw(img)
    for y in range(size):
        t = y / max(1, size - 1)
        c = tuple(int(BG_TOP[i] + (BG_BOTTOM[i] - BG_TOP[i]) * t) for i in range(3))
        d.line([(0, y), (size, y)], fill=c)
    return img


def draw_mark(size, padding_ratio, with_bg=True):
    """画主体：两个叠放的号码球 + 顶部趋势折线"""
    S = size
    img = gradient_bg(S) if with_bg else Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    p = int(S * padding_ratio)
    # 折线（走势）
    pts = [
        (p, int(S * 0.34)),
        (int(S * 0.30), int(S * 0.25)),
        (int(S * 0.47), int(S * 0.31)),
        (int(S * 0.66), int(S * 0.17)),
        (S - p, int(S * 0.22)),
    ]
    lw = max(2, int(S * 0.028))
    d.line(pts, fill=(255, 107, 122), width=lw, joint="curve")
    r = max(2, int(S * 0.022))
    for x, y in pts:
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 107, 122))

    # 两个号码球
    br = int(S * 0.165)
    cy = int(S * 0.63)
    c1x = int(S * 0.345)
    c2x = int(S * 0.655)
    for cx, col in ((c1x, RED), (c2x, BLUE)):
        d.ellipse([cx - br, cy - br, cx + br, cy + br], fill=col)
        # 高光
        hl = int(br * 0.55)
        d.ellipse([cx - hl, cy - br + int(br * 0.22), cx - hl + int(br * 0.5), cy - br + int(br * 0.22) + int(br * 0.5)],
                  fill=tuple(min(255, int(c * 1.25)) for c in col))

    # 球内数字
    fs = int(br * 1.05)
    try:
        f = ImageFont.truetype(FONT_NUM, fs)
    except Exception:
        f = ImageFont.load_default()
    for cx, txt in ((c1x, "6"), (c2x, "1")):
        bb = d.textbbox((0, 0), txt, font=f)
        tw, th = bb[2] - bb[0], bb[3] - bb[1]
        d.text((cx - tw / 2 - bb[0], cy - th / 2 - bb[1]), txt, font=f, fill=(255, 255, 255))

    return img


def rounded(img, radius_ratio=0.22):
    S = img.size[0]
    mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * radius_ratio), fill=255)
    out = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    out.paste(img.convert("RGBA"), (0, 0), mask)
    return out


def main():
    # 1) 标准图标（圆角透明底）
    for s in (192, 512):
        img = rounded(draw_mark(s, 0.13))
        img.save(os.path.join(OUT, f"icon-{s}.png"))

    # 2) maskable（满铺，安全区内收，供安卓自适应图标裁切）
    for s in (192, 512):
        img = draw_mark(s, 0.24)
        img.save(os.path.join(OUT, f"maskable-{s}.png"))

    # 3) apple-touch-icon（iOS 不做圆角透明，直接满铺）
    draw_mark(180, 0.16).save(os.path.join(OUT, "apple-touch-icon.png"))

    # 4) favicon
    rounded(draw_mark(64, 0.12)).save(os.path.join(OUT, "favicon.png"))

    # 5) 启动画面
    W, H = 1170, 2532
    sp = Image.new("RGB", (W, H), BG_BOTTOM)
    d = ImageDraw.Draw(sp)
    for y in range(H):
        t = y / (H - 1)
        c = tuple(int(BG_TOP[i] + (BG_BOTTOM[i] - BG_TOP[i]) * t) for i in range(3))
        d.line([(0, y), (W, y)], fill=c)
    mark = rounded(draw_mark(360, 0.13))
    sp.paste(mark, ((W - 360) // 2, int(H * 0.36)), mark)
    try:
        ft = ImageFont.truetype(FONT_BOLD, 76)
        fs = ImageFont.truetype(FONT_BOLD, 34)
    except Exception:
        ft = fs = ImageFont.load_default()
    title = "走势研习社"
    bb = d.textbbox((0, 0), title, font=ft)
    d.text(((W - (bb[2] - bb[0])) / 2 - bb[0], int(H * 0.36) + 400), title, font=ft, fill=(255, 255, 255))
    sub = "LOTTERY LAB · 统计工具"
    bb = d.textbbox((0, 0), sub, font=fs)
    d.text(((W - (bb[2] - bb[0])) / 2 - bb[0], int(H * 0.36) + 510), sub, font=fs, fill=(139, 152, 180))
    sp.save(os.path.join(OUT, "splash.png"))

    print("✔ 图标已生成到", OUT)
    for f in sorted(os.listdir(OUT)):
        p = os.path.join(OUT, f)
        print(f"  {f:<26} {os.path.getsize(p)/1024:7.1f} KB")


if __name__ == "__main__":
    main()
