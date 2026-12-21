# -*- coding: utf-8 -*-
"""把 v7 截图同步到发布副本 huiwu-mp/tests/screenshots，并对涉及签到码/手机号的图片做遮挡。
只写 huiwu-mp 副本，不改 conference-mp-tests 里的本地原图。"""
import shutil
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
SRC = HERE
DST = HERE.parent / "huiwu-mp" / "tests" / "screenshots"
FONT = "C:/Windows/Fonts/msyh.ttc"

# 要发布的 v7 截图（含对照图与长内容图）
NAMES = [
    "v7-overview.png", "v7-content-overview.png",
    "v7-index.png", "v7-home.png", "v7-agenda.png", "v7-material.png", "v7-checkin.png", "v7-pass.png", "v7-signup.png",
    "v7-admin.png", "v7-admin-signups.png", "v7-admin-board.png", "v7-admin-agenda.png", "v7-admin-material.png", "v7-admin-members.png", "v7-admin-conf.png",
    "v7-index-create-sheet.png", "v7-index-join-sheet.png", "v7-checkin-wait.png", "v7-checkin-wait-scan.png", "v7-signup-form.png",
    "v7-content-index-long.png", "v7-content-home-long.png", "v7-content-home-long-intro.png", "v7-content-agenda.png", "v7-content-agenda-bottom.png", "v7-content-material.png",
    "v7-check-checkin-busy.png", "v7-check-signup-filled.png", "v7-check-signup-submitting.png", "v7-check-join-hit.png", "v7-check-join-none.png", "v7-check-admin-agenda-form.png",
    # v8：发布副本里的副本会先被 v7-publish 脚本处理，这里 v8 从本地原图复制
    "v8-index.png", "v8-home.png", "v8-agenda.png", "v8-material.png", "v8-checkin.png", "v8-pass.png", "v8-signup.png",
    "v8-admin.png", "v8-admin-signups.png", "v8-admin-board.png", "v8-admin-agenda.png", "v8-admin-material.png", "v8-admin-members.png", "v8-admin-conf.png",
    "v8-index-create-sheet.png", "v8-index-join-sheet.png", "v8-checkin-wait.png", "v8-checkin-wait-scan.png", "v8-signup-form.png",
    "v8-check-index-pending-badge.png", "v8-check-index-share-enter.png", "v8-check-admin-badge.png", "v8-check-home-bottom-dedup.png",
]
# 需要遮挡的图（含二维码或手机号），以及对应区域
MASK_QR = {
    # 只盖二维码模块本身（实测深色模块边界 + 1px 余量），不碰卡片标题与提示文字
    "v7-admin.png": (42, 197, 187, 342),
    "v7-admin-board.png": (45, 168, 184, 307),
    "v7-pass.png": (115, 137, 205, 226),
    "v8-admin.png": (22, 196, 188, 371),
    "v8-admin-board.png": (44, 168, 184, 308),
    "v8-pass.png": (115, 137, 205, 227),
    "v7-overview.png": None,   # 对照图里 v6/v7 各有一张码，逐块处理
}
# v8 截图为 231x497；名单截图里「单位 · 手机号」整行
PHONE = {
    "v7-admin-signups.png": ((60, 423, 112, 437), "138****8341"),
    "v8-admin-signups.png": ((40, 454, 108, 462), "138****8341"),
}


def font(size):
    return ImageFont.truetype(FONT, size)


def mask_rect(im, box, text="二维码已遮挡", size=11):
    d = ImageDraw.Draw(im)
    d.rectangle(box, fill=(255, 255, 255))
    f = ImageFont.truetype(FONT, size)
    tw = d.textlength(text, font=f)
    x0, y0, x1, y1 = box
    d.text(((x0 + x1 - tw) / 2, (y0 + y1) / 2 - size * 0.65), text, font=f, fill=(150, 160, 175))


def main():
    DST.mkdir(parents=True, exist_ok=True)
    for n in NAMES:
        shutil.copyfile(SRC / n, DST / n)
    # 单图遮挡：按 231x495 的坐标
    for n, box in MASK_QR.items():
        if not box:
            continue
        p = DST / n
        im = Image.open(p).convert("RGB")
        if im.size not in ((231, 495), (231, 497)):
            print("skip size", n, im.size)
            continue
        mask_rect(im, box)
        im.save(p)
        print("masked", n)
    for n, (box, text) in PHONE.items():
        p = DST / n
        im = Image.open(p).convert("RGB")
        if im.size not in ((231, 495), (231, 497)):
            print("skip size", n, im.size)
            continue
        d = ImageDraw.Draw(im)
        d.rectangle(box, fill=(255, 255, 255))
        f = ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 8)
        d.text((box[0], box[1] + 1), text, font=f, fill=(124, 134, 152))
        im.save(p)
        print("masked phone", n)
    # 对照总览图：四块里的二维码区域（v6/v7 的管理端码、v6/v7 的参会证码）按总览图中的实际像素位置遮挡
    p = DST / "v7-overview.png"
    im = Image.open(p).convert("RGB")
    d = ImageDraw.Draw(im)
    # 位置见 v7-sheet.py 布局：pad=36, gap=24, top=124, label_h=44, row_gap=30, colgap=20
    # 每格 450x940；管理端是第 4 格（r=1,c=1），其二维码在原图 (38..190, 196..347) → 放大 2x 后偏移
    def tile_origin(r, c, j):
        cw, ch = 450, 940
        pad, gap, top, label_h, row_gap, colgap = 36, 24, 124, 44, 30, 20
        pairw = cw * 2 + colgap
        px = pad + c * (pairw + gap)
        x = px + j * (cw + colgap) + (cw - 462) // 2
        y = top + r * (label_h + ch + row_gap) + label_h
        return x, y
    def map_box(r, c, j, box):
        x0, y0 = tile_origin(r, c, j)
        # 截图裁剪自 (3,14)，放大 2 倍
        return (x0 + (box[0] - 3) * 2, y0 + (box[1] - 14) * 2, x0 + (box[2] - 3) * 2, y0 + (box[3] - 14) * 2)
    # 直接按总览图实测的二维码模块像素范围遮挡（标题行在模块上方，保持可见）
    mask_rect(im, (1054, 1546, 1352, 1841), "二维码已遮挡", 22)   # v6 列
    mask_rect(im, (1524, 1544, 1824, 1841), "二维码已遮挡", 22)   # v7 列
    # 参会证码在总览图里没有放（总览只有 4 个页面：index/home/checkin-wait/admin），无需处理
    im.save(p)
    print("masked overview")
    # 内容对照图里有口令提交中（无二维码）与资料/议程，不含签到码；无需遮挡


if __name__ == "__main__":
    main()
