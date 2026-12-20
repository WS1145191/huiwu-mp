# -*- coding: utf-8 -*-
"""v5 配色对比拼图：左列「浅蓝加深一档」、右列「青色」；上排主页第一屏、下排会议首页。
只裁 DevTools 窗口里的手机屏区域并等比放大，不改动截图内容。"""
from PIL import Image, ImageDraw, ImageFont
from pathlib import Path

here = Path(__file__).resolve().parent
BG = (244, 246, 250)
INK = (28, 38, 52)
SUB = (100, 112, 128)

def font(size, bold=False):
    for name in (("msyhbd.ttc" if bold else "msyh.ttc"), "simhei.ttf", "arial.ttf"):
        try:
            return ImageFont.truetype("C:/Windows/Fonts/" + name, size)
        except OSError:
            continue
    return ImageFont.load_default()

# 四张 CUA 截图里手机模拟器屏幕（含状态栏与刘海）的裁剪框
CROPS = {
    "v5b-cua-index-blue.png": (90, 218, 315, 700),
    "v5c-cua-index-cyan.png": (90, 219, 316, 701),
    "v5b-cua-home-blue.png": (90, 218, 315, 700),
    "v5c-cua-home-cyan.png": (90, 219, 316, 701),
}
SCALE = 2

def tile(path):
    im = Image.open(here / path).convert("RGB").crop(CROPS[path])
    return im.resize((im.width * SCALE, im.height * SCALE), Image.LANCZOS)

rows = [
    ("我的会议 · 主页第一屏", ["v5b-cua-index-blue.png", "v5c-cua-index-cyan.png"]),
    ("会议首页 · 进入会议后", ["v5b-cua-home-blue.png", "v5c-cua-home-cyan.png"]),
]
cols = [("浅蓝 · 加深一档", (174, 207, 248)), ("青色", (154, 227, 218))]

pad, gap, top, col_h, row_h, footer = 36, 28, 104, 56, 44, 30
tw, th = 450, 962
W = pad * 2 + tw * 2 + gap
H = top + col_h + len(rows) * (row_h + th) + 24 + footer
canvas = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(canvas)
d.text((pad, 22), "主页配色对比：浅蓝加深 vs 青色", font=font(36, True), fill=INK)
d.text((pad, 70), "只改了顶部主视觉卡片与导航栏；按钮、卡片、底部栏保持原样", font=font(20), fill=SUB)

x0 = pad
for ci, (label, swatch) in enumerate(cols):
    x = x0 + ci * (tw + gap)
    d.rounded_rectangle((x, top + 8, x + 44, top + 44), radius=10, fill=swatch)
    d.text((x + 58, top + 2), label, font=font(30, True), fill=INK)
y = top + col_h
for ri, (row_label, paths) in enumerate(rows):
    d.text((pad + 2, y + 4), row_label, font=font(24, True), fill=SUB)
    for ci, p in enumerate(paths):
        x = pad + ci * (tw + gap)
        canvas.paste(tile(p), (x, y + row_h))
        d.rectangle((x - 1, y + row_h - 1, x + tw, y + row_h + th), outline=(214, 220, 230), width=1)
    y += row_h + th + 24
out = "v5-compare-blue-vs-cyan.png"
canvas.save(here / out, optimize=True)
print(out, canvas.size)
