# -*- coding: utf-8 -*-
"""v7 实拍总览：v6（左）vs v7（右）逐屏对照，只裁模拟器屏幕区域等比放大。
数据来自 conference-mp-tests 下的 v6-*.png / v7-*.png。"""
from PIL import Image, ImageDraw, ImageFont
from pathlib import Path

here = Path(__file__).resolve().parent
BG = (244, 246, 250)
INK = (28, 38, 52)
SUB = (100, 112, 128)
LINE = (208, 216, 228)


def font(size, bold=False):
    for name in (("msyhbd.ttc" if bold else "msyh.ttc"), "simhei.ttf", "arial.ttf"):
        try:
            return ImageFont.truetype("C:/Windows/Fonts/" + name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def load(name):
    return Image.open(here / name).convert("RGB")


def cell(im, box, scale):
    c = im.crop(box)
    return c.resize((c.width * scale, c.height * scale), Image.LANCZOS)


# ---------- 1) 总览：v6 / v7 并排（我的会议、会议首页、签到等待、管理端）----------
PAIRS = [
    ("我的会议", "v6-index.png", "v7-index.png"),
    ("会议首页", "v6-home.png", "v7-home.png"),
    ("现场签到 · 等待状态", "v6-checkin-wait.png", "v7-checkin-wait.png"),
    ("会务控制台 · 签到码与大屏", "v6-admin.png", "v7-admin.png"),
]
box_small = (3, 14, 228, 484)
SCALE = 2
pad, gap, top, label_h, row_gap, footer, colgap = 36, 24, 124, 44, 30, 30, 20
cells = []
for label, a, b in PAIRS:
    ia = cell(load(a), box_small, SCALE)
    ib = cell(load(b), box_small, SCALE)
    cells.append((label, ia, ib))
cw = max(max(c[1].width, c[2].width) for c in cells)
ch = max(max(c[1].height, c[2].height) for c in cells)
pairw = cw * 2 + colgap
W = pad * 2 + pairw * 2 + gap
H = top + 2 * (label_h + ch) + row_gap + footer
canvas = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(canvas)
d.text((pad, 22), "智会 · 会务通 v7 改版实拍（v6 原版 ｜ v7 改后）", font=font(38, True), fill=INK)
d.text((pad, 76), "同屏对照：保留 v6 浅蓝主题与全部功能，只收紧层级、圆角、间距与主次", font=font(21), fill=SUB)
for i, (label, ia, ib) in enumerate(cells):
    r, c = divmod(i, 2)
    y = top + r * (label_h + ch + row_gap)
    px = pad + c * (pairw + gap)
    tw = d.textlength(label, font=font(25, True))
    d.text((px + (pairw - tw) / 2, y + 4), label, font=font(25, True), fill=INK)
    for j, (tag, im) in enumerate((("v6 原版", ia), ("v7 改后", ib))):
        x = px + j * (cw + colgap) + (cw - im.width) // 2
        canvas.paste(im, (x, y + label_h))
        d.rectangle((x - 1, y + label_h - 1, x + im.width, y + label_h + im.height), outline=LINE, width=1)
        d.rounded_rectangle((x + 8, y + label_h + 8, x + 104, y + label_h + 38), radius=15, fill=(255, 255, 255))
        d.text((x + 20, y + label_h + 12), tag, font=font(17, True), fill=(70, 84, 104))
canvas.save(here / "v7-overview.png", optimize=True)
print("v7-overview.png", canvas.size)

# ---------- 2) 长内容实拍：39 字会议名 / 135 字简介 / 5 个议程环节 / 3 份资料 ----------
CONTENT = [
    ("我的会议 · 39 字长会议名", "v7-content-index-long.png"),
    ("会议首页 · 39 字长会议名", "v7-content-home-long.png"),
    ("会议首页 · 135 字简介与长主办单位", "v7-content-home-long-intro.png"),
    ("会议议程 · 真实排布 5 个环节", "v7-content-agenda.png"),
    ("会议资料 · 长文件名与多格式", "v7-content-material.png"),
    ("签到口令 · 提交中反馈", "v7-check-checkin-busy.png"),
]
cells2 = [cell(load(n), (3, 14, 228, 484) if load(n).width > 228 else (0, 10, 225, 480), SCALE) for _, n in CONTENT]
cw2 = max(c.width for c in cells2)
ch2 = max(c.height for c in cells2)
cols = 3
rows = (len(cells2) + cols - 1) // cols
W2 = pad * 2 + cols * cw2 + (cols - 1) * gap
H2 = top + rows * (label_h + ch2 + row_gap) + footer
canvas2 = Image.new("RGB", (W2, H2), BG)
d2 = ImageDraw.Draw(canvas2)
d2.text((pad, 22), "v7 真实内容压力测试（模拟器内存态，未写入云端）", font=font(38, True), fill=INK)
d2.text((pad, 76), "长会议名自动换行、不挤走角色标签与按钮；长简介/长文件名正常折行；口令提交有禁用与文案反馈", font=font(21), fill=SUB)
for i, (label, im) in enumerate(zip([c[0] for c in CONTENT], cells2)):
    r, c = divmod(i, cols)
    x = pad + c * (cw2 + gap) + (cw2 - im.width) // 2
    y = top + r * (label_h + ch2 + row_gap)
    tw = d2.textlength(label, font=font(24, True))
    d2.text((pad + c * (cw2 + gap) + (cw2 - tw) / 2, y + 6), label, font=font(24, True), fill=INK)
    canvas2.paste(im, (x, y + label_h))
    d2.rectangle((x - 1, y + label_h - 1, x + im.width, y + label_h + im.height), outline=LINE, width=1)
canvas2.save(here / "v7-content-overview.png", optimize=True)
print("v7-content-overview.png", canvas2.size)
