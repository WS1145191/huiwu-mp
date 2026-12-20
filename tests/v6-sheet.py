# -*- coding: utf-8 -*-
"""v6 统一「浅蓝加深」效果拼图：左列「我的会议」「会议首页」，右列「现场签到（等待状态）」「电子参会证」。
只裁模拟器屏幕区域并等比放大，不改动截图内容。"""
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

# (文件, 裁剪框, 放大倍数)：CUA 窗口截图约 402x892；automator 小图约 231x497
TILES = [
    ("我的会议", "v6-cua-index.png", (90, 219, 314, 712), 2),
    ("会议首页", "v6-cua-home.png", (90, 219, 314, 712), 2),
    ("现场签到 · 等待状态", "v6-checkin-wait.png", (3, 14, 228, 484), 2),
    ("电子参会证", "v6-pass.png", (3, 14, 222, 470), 2),
]

pad, gap, top, label_h, row_gap, footer = 36, 28, 104, 46, 26, 28
cells = []
for label, name, box, scale in TILES:
    im = Image.open(here / name).convert("RGB").crop(box)
    cells.append((label, im.resize((im.width * scale, im.height * scale), Image.LANCZOS)))

col_w = max(cells[0][1].width, cells[2][1].width), max(cells[1][1].width, cells[3][1].width)
row_h = max(c[1].height for c in cells)
W = pad * 2 + sum(col_w) + gap
H = top + 2 * (label_h + row_h) + row_gap + footer
canvas = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(canvas)
d.text((pad, 22), "v6 全站统一「浅蓝加深」实拍", font=font(36, True), fill=INK)
d.text((pad, 70), "旧深蓝按钮 → 中亮蓝；页头 / 签到 / 参会证 → 浅蓝渐变深蓝字；绿签到成功、金色按钮等状态色保留", font=font(19), fill=SUB)

for i, (label, im) in enumerate(cells):
    r, c = divmod(i, 2)
    x = pad + sum(col_w[:c]) + gap * c + (col_w[c] - im.width) // 2
    y = top + r * (label_h + row_h + row_gap)
    tw = d.textlength(label, font=font(24, True))
    d.text((x + (im.width - tw) / 2, y + 6), label, font=font(24, True), fill=INK)
    canvas.paste(im, (x, y + label_h))
    d.rectangle((x - 1, y + label_h - 1, x + im.width, y + label_h + im.height), outline=(214, 220, 230), width=1)

out = "v6-overview.png"
canvas.save(here / out, optimize=True)
print(out, canvas.size)
