#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成社交分享图 og-cover.png（1200x630）与 favicon 补齐"""

import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "icons")
os.makedirs(OUT, exist_ok=True)

FONT_BOLD = "C:/Windows/Fonts/msyhbd.ttc"
FONT_REG = "C:/Windows/Fonts/msyh.ttc"

W, H = 1200, 630
BG_TOP = (16, 22, 42)
BG_BOTTOM = (7, 11, 22)
RED = (255, 77, 94)
ORANGE = (255, 138, 74)
BLUE = (61, 139, 255)
GOLD = (255, 181, 71)
TEXT = (232, 237, 247)
DIM = (139, 152, 180)


def font(path, size):
    try:
        return ImageFont.truetype(path, size)
    except Exception:
        return ImageFont.load_default()


def make_cover():
    img = Image.new("RGB", (W, H), BG_BOTTOM)
    d = ImageDraw.Draw(img)

    # 背景渐变
    for y in range(H):
        t = y / (H - 1)
        c = tuple(int(BG_TOP[i] + (BG_BOTTOM[i] - BG_TOP[i]) * t) for i in range(3))
        d.line([(0, y), (W, y)], fill=c)

    # 左上红光 / 右上蓝光（先画再高斯模糊，避免出现硬边圆）
    from PIL import ImageFilter
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([-260, -300, 520, 300], fill=(255, 77, 94, 70))
    gd.ellipse([760, -280, 1460, 280], fill=(61, 139, 255, 70))
    gd.ellipse([360, 380, 840, 760], fill=(168, 108, 255, 46))
    glow = glow.filter(ImageFilter.GaussianBlur(90))
    img = Image.alpha_composite(img.convert("RGBA"), glow).convert("RGB")
    d = ImageDraw.Draw(img)

    # 顶部品牌行
    f_brand = font(FONT_BOLD, 30)
    f_brand_s = font(FONT_REG, 17)
    d.text((72, 64), "走势研习社", font=f_brand, fill=TEXT)
    d.text((236, 74), "LOTTERY LAB", font=f_brand_s, fill=DIM)

    # 主标题
    f_h1 = font(FONT_BOLD, 76)
    d.text((72, 150), "把每一期开奖", font=f_h1, fill=TEXT)
    d.text((72, 244), "拆成可验证的数字", font=f_h1, fill=TEXT)

    # 副标题
    f_sub = font(FONT_REG, 27)
    d.text((72, 366), "双色球 · 大乐透  历史走势 / 遗漏 / 和值 / 回测", font=f_sub, fill=DIM)

    # 号码球
    balls = [("04", RED), ("11", ORANGE), ("16", BLUE), ("23", RED), ("30", ORANGE), ("32", BLUE)]
    r = 44
    cy = 476
    x = 72
    f_ball = font(FONT_BOLD, 30)
    for num, col in balls:
        d.ellipse([x, cy - r, x + 2 * r, cy + r], fill=col)
        # 高光
        d.ellipse([x + 12, cy - r + 10, x + 34, cy - r + 32], fill=(255, 255, 255, 70))
        tw = d.textlength(num, font=f_ball)
        d.text((x + r - tw / 2, cy - 20), num, font=f_ball, fill=(255, 255, 255))
        x += 2 * r + 14

    # 右下角免责
    f_foot = font(FONT_REG, 20)
    d.text((72, 566), "纯统计工具 · 不承诺中奖 · 数据可复现", font=f_foot, fill=(130, 144, 173))

    # 边框
    d.rectangle([0, 0, W - 1, H - 1], outline=(38, 48, 74), width=2)

    out = os.path.join(OUT, "og-cover.png")
    img.save(out, "PNG", optimize=True)
    print("✔", out, os.path.getsize(out), "bytes")
    return out


if __name__ == "__main__":
    make_cover()
