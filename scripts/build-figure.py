"""Makes the body figure from the render of BodyParts3D: assets/body/*.webp and src/data/figure.js.

python3 scripts/build-figure.py <folder with front.f32, back.f32 and names.json>   (needs numpy, pillow, scipy, scikit-image)

The render isn't in the repo (130 MB). Each .f32 is 3300 rows of 1650 pixels, bottom row first: light, shine, and which part it is
(its place in names.json, from 1; 0 is nothing). Two pictures a side: the body in grey, and its muscles in red, each cut out and
packed beside the others. A path for every muscle is where it can be tapped. They are cut out here and not with a clip path in the
app: Android's web view can scramble the page around those. Units: 4 pixels of the render, so a side is 352.5 by 760.
"""
import json, re, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from skimage import measure

W, H, SCALE = 1650, 3300, 940 / 1410
X, Y, W2, H2 = 120, 220, 1410, 3040
SHOWS = 5500  # pixels: fewer than this on a side and the muscle isn't lit there
src = sys.argv[1]
names = json.load(open(f'{src}/names.json'))
app = re.findall(r"\{ id: '([^']+)'.*?side: '(\w+)'", open('src/data/muscles.js').read())
RED = np.array([224, 48, 30]) / 255
hexed = lambda s: np.array([int(s[i:i + 2], 16) for i in (0, 2, 4)]) / 255
LO, MID, HI = hexed('141416'), hexed('77777a'), hexed('e9e8e5')
# Under the traps, so the render can't show them: drawn where they lie, in half pixels of the picture.
RHOMBOIDS = [(350, 284), (350, 322), (349, 366), (325, 379), (300, 398), (287, 383), (276, 362), (270, 340), (296, 320), (325, 300)]


# The cut-out muscles in rows, tallest first. Returns the picture and, for each muscle, its pieces: [x, y in it, x, y on the body, width, height].
def pack(rgb, masks):
    size = (940, round(H2 * SCALE))
    small = np.asarray(Image.fromarray((np.clip(rgb, 0, 1) * 255).astype('uint8')).resize(size, Image.LANCZOS))
    cut = []
    for m, mask in masks.items():
        lab, n = nd.label(nd.binary_closing(np.pad(mask, 8), iterations=3)[8:-8, 8:-8])
        count = np.bincount(lab.ravel())
        for k in range(1, n + 1):
            if count[k] < 500: continue
            soft = nd.gaussian_filter(nd.binary_dilation(nd.binary_fill_holes(lab == k), iterations=2).astype('f4'), 2)
            a = np.asarray(Image.fromarray((np.clip(soft * 1.6 - .3, 0, 1) * 255).astype('uint8')).resize(size, Image.BOX))
            ys, xs = np.nonzero(a > 3)
            y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
            cut.append((m, x0, y0, np.dstack([small[y0:y1, x0:x1], a[y0:y1, x0:x1]])))
    cut.sort(key=lambda c: -c[3].shape[0])
    x = y = row = 0; at = []
    for *_, im in cut:
        h, w = im.shape[:2]
        if x + w > 940: x, y, row = 0, y + row + 3, 0
        at.append((x, y)); x += w + 3; row = max(row, h)
    sheet = np.zeros((y + row, 940, 4), 'uint8'); pieces = {}
    for (m, dx, dy, im), (x, y) in zip(cut, at):
        h, w = im.shape[:2]; sheet[y:y + h, x:x + w] = im
        pieces.setdefault(m, []).append([int(v) for v in (x, y, dx, dy, w, h)])
    return Image.fromarray(sheet, 'RGBA'), pieces


def path(mask):
    mask = nd.binary_closing(np.pad(mask, 8), iterations=3)
    lab, n = nd.label(mask)
    size = np.bincount(lab.ravel())
    d = ''
    for k in range(1, n + 1):
        if size[k] < 500: continue
        part = nd.gaussian_filter(nd.binary_dilation(nd.binary_fill_holes(lab == k)).astype(float), 2)
        for c in measure.find_contours(part, .5):
            c = (measure.approximate_polygon(c, 1.3)[:-1] - 8) / 4
            if len(c) > 2: d += 'M' + 'L'.join(f'{x:.1f} {y:.1f}'.replace('.0', '') for y, x in c) + 'Z'
    return d


# The model has no face: what is inside the outline of the head is filled in smoothly from around it.
def faceless(v):
    y, x = np.mgrid[0:H2, 0:W2]
    face = ((x - 704) / 104) ** 2 + ((y - 252) / 158) ** 2 < 1
    small, hole = v[:480, 460:950][::4, ::4].copy(), face[:480, 460:950][::4, ::4]
    small[hole] = np.median(small[hole])
    for _ in range(6000): small[hole] = ((np.roll(small, 1, 0) + np.roll(small, -1, 0) + np.roll(small, 1, 1) + np.roll(small, -1, 1)) / 4)[hole]
    fill = v.copy(); fill[:480, 460:948] = nd.zoom(small, 4, order=1)[:480, :488]
    soft = nd.gaussian_filter(face[:480].astype(float), 5)
    v = v.copy(); v[:480] = v[:480] * (1 - soft) + fill[:480] * soft
    return v


# Scraps of deeper tissue hang in the gap between the legs, front and back: it ends in a smooth arch instead.
def arch(alpha):
    y, x = np.mgrid[1524:1608, 669:741] + .5
    a = alpha.copy(); a[1524:1608, 669:741] = ((x - 705) / 27) ** 2 + ((y - 1608) / 67.5) ** 2 > 1
    return a


def picture(rgb, alpha, to):
    o = np.dstack([rgb * alpha[..., None], alpha])
    im = Image.fromarray((np.clip(o, 0, 1) * 255).astype('uint8'), 'RGBa')
    im.resize((940, round(H2 * SCALE)), Image.LANCZOS).convert('RGBA').save(to, quality=84, method=6)


out = {}; pieces = {}; tall = {}
for view in ('front', 'back'):
    a = np.fromfile(f'{src}/{view}.f32', 'f4').reshape(H, W, 3)[::-1][Y:Y + H2, X:X + W2]
    part = np.round(a[..., 2]).astype(int) - 1
    v = np.clip((np.clip(a[..., 0], 0, 2) * 1.25) ** 1.15 * .52 + a[..., 1] * .06, 0, 1) ** .62
    v = np.clip((v - .12) / .72, 0, 1)
    if view == 'front': v = faceless(v)
    v = v[..., None]
    empty = part < 0
    flood = Image.fromarray((np.pad(empty, 1, constant_values=True) * 255).astype('uint8')).copy()
    ImageDraw.floodfill(flood, (0, 0), 128)
    body = np.asarray(flood)[1:-1, 1:-1] != 128
    # The outer edge of the lats comes out of the render in small steps.
    lats = nd.binary_dilation(part == names.index('lats'), iterations=16)
    body = body & ((nd.gaussian_filter(body.astype(float), 7) > .5) | ~lats)
    grey = np.where(v < .55, LO + (MID - LO) * v / .55, MID + (HI - MID) * (v - .55) / .45)
    grey[empty] = LO
    red = RED * np.clip((v / .96) ** .85, .1, 1)
    masks = {}
    for m, side in app:
        mask = part == names.index(m)
        if m == 'rhomboids' and view == 'back':
            im = Image.new('1', (W2, H2)); draw = ImageDraw.Draw(im)
            for flip in (0, 1): draw.polygon([(2 * (705 - x if flip else x), 2 * y) for x, y in RHOMBOIDS], fill=1)
            mask = nd.gaussian_filter(np.asarray(im).astype(float), 9) > .5
        if side == view or mask.sum() > SHOWS: masks[m] = mask
    picture(grey, arch(body.astype(float)), f'assets/body/{view}.webp')
    sheet, pieces[view] = pack(red, masks)
    sheet.save(f'assets/body/{view}-red.webp', quality=86, method=6)
    tall[view] = sheet.height
    out[view] = {m: path(k) for m, k in masks.items()}

lines = ''.join(f"  {s}: {{\n" + ''.join(f"    '{m}': '{d}',\n" for m, d in p.items()) + '  },\n' for s, p in out.items())
cuts = ''.join(f"  {s}: {{ tall: {tall[s]}, {', '.join(repr(m) + ': ' + json.dumps(v, separators=(',', ':')) for m, v in p.items())} }},\n" for s, p in pieces.items())
open('src/data/figure.js', 'w').write(f"""// Made by scripts/build-figure.py. Don't edit by hand.
// Where each muscle is on the body's pictures (assets/body), front and back. A side is 352.5 by 760.
export const CREDIT = 'Body from BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International. Changed for Kaeji.';
export const SHAPES = {{
{lines}}};
// The same muscles in red, in pieces packed into one picture a side (940 wide, as tall as it says): x and y in it, x and y on the body, width and height.
// In pixels of the pictures: 940 to the width of the body.
export const PIECES = {{
{cuts}}};
""")
