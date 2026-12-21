from PIL import Image
d = r"C:\Users\114514\Documents\deepseek-harness\default-workspace\conference-mp-tests"
def bbox(name, region, thr=70, minrun=18):
    im = Image.open(d + "\\" + name).convert("RGB"); px = im.load(); w, h = im.size
    xs = []; ys = []
    for y in range(region[1], min(region[3], h)):
        row = [x for x in range(region[0], min(region[2], w)) if max(px[x, y]) < thr]
        if len(row) >= minrun:
            xs += row; ys.append(y)
    return (min(xs), min(ys), max(xs), max(ys), len(ys)) if xs else None
for n in ('v8-admin.png', 'v8-admin-board.png', 'v8-pass.png'):
    im = Image.open(d + "\\" + n); print(n, im.size)
print('admin dense', bbox('v8-admin.png', (10, 180, 220, 360)))
print('board dense', bbox('v8-admin-board.png', (10, 150, 220, 340)))
print('pass dense', bbox('v8-pass.png', (90, 120, 225, 250)))
# phone row in v8-admin-signups
im = Image.open(d + "\\v8-admin-signups.png").convert("RGB"); px = im.load(); w, h = im.size
rows = []
for y in range(360, h):
    xs = [x for x in range(40, 115) if sum(px[x, y]) < 560]
    if xs: rows.append((y, min(xs), max(xs)))
print('phone rows', rows[:3], rows[-3:] if rows else None)
# print contiguous bands of rows
bands = []
for y, a, b in rows:
    if bands and y - bands[-1][1] <= 2:
        bands[-1][1] = y; bands[-1][2] = min(bands[-1][2], a); bands[-1][3] = max(bands[-1][3], b)
    else:
        bands.append([y, y, a, b])
print('bands', bands)
