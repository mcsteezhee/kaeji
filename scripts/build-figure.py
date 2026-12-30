"""Makes the body figure from the render of BodyParts3D: assets/body/*.webp and src/data/figure.js.

python3 scripts/build-figure.py <folder with front.f32, back.f32 and names.json>   (needs numpy, pillow, scipy, scikit-image)

The render isn't in the repo (130 MB). Each .f32 is 3300 rows of 1650 pixels, bottom row first: light, shine, and which part it is
(its place in names.json, from 1; 0 is nothing). Two pictures a side: the body in grey, and its muscles in red, each cut out and
packed beside the others. A path for every muscle is where it can be tapped. They are cut out here and not with a clip path in the
app: Android's web view can scramble the page around those. Units: 4 pixels of the render, so a side is 352.5 by 760.
"""
import json, re, sys
from multiprocessing import get_context
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve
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


# ---- Loose ends of the model that look like mistakes on a smooth body. All in pixels of the cropped render, left half; the right is its mirror.
# Fills a hole smoothly from what is around it. Only pixels of ok count as around it, so edges and other parts don't bleed in.
def fill(v, hole, ok):
    ys, xs = np.nonzero(hole)
    if not len(ys): return v
    at = -np.ones(v.shape, int); at[ys, xs] = np.arange(len(ys))
    rows, cols, vals, b, n = [], [], [], np.zeros(len(ys)), np.zeros(len(ys))
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        y, x = ys + dy, xs + dx; inside, edge = hole[y, x], ok[y, x] & ~hole[y, x]
        i = np.nonzero(inside)[0]; rows.append(i); cols.append(at[y[i], x[i]]); vals.append(-np.ones(len(i)))
        b[edge] += v[y[edge], x[edge]]; n += inside | edge
    i = np.arange(len(ys)); rows.append(i); cols.append(i); vals.append(n + 1e-6)
    out = v.copy(); out[ys, xs] = spsolve(coo_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols)))).tocsr(), b + 1e-6 * .6)
    return out


def tidy(v, part, body, view):
    for _ in range(2): v, part, body = (a[:, ::-1].copy() for a in half(v, part, body, view))
    return v, part, body


# Fine lines along a muscle, for what was filled in: without them it looks blurred beside the rest.
FIBRES = nd.gaussian_filter(np.random.default_rng(1).normal(size=(H2, W2)), (9, 1.1)); FIBRES /= FIBRES.std()


def half(v, part, body, view):
    y, x = np.mgrid[0:H2, 0:W2]
    v, part, body = v.copy(), part.copy(), body.copy()
    P = names.index
    near = lambda m, n: nd.binary_dilation(m, iterations=n)
    box = lambda x0, y0, x1, y1: (x >= x0) & (x < x1) & (y >= y0) & (y < y1)
    edge = lambda pts: nd.gaussian_filter1d(np.interp(y[:, 0], *zip(*pts)), 5)[:, None]
    fibres = lambda hole, n=.022: v + FIBRES * n * nd.gaussian_filter(hole.astype(float), 1.5)
    lightish = lambda m, a=v: a > .65 * np.median(a[m])  # not a dark gap; one side of the body is in shadow
    # The wrist: the forearm ends in one gentle curve, and all below it is hand.
    arm = box(100, 1380, 330, 1600)
    thumb = edge([(1440, 193), (1455, 190), (1475, 186), (1490, 180), (1505, 172), (1520, 163), (1540, 154), (1555, 146), (1565, 135), (1577, 123)]); side = box(100, 1455, 200, 1572)
    was = body; body = np.where(side, x >= thumb, body)
    wrist = 1476 + (x - 185) * .2 + 5 * np.sin(np.clip((x - 185) / 100, 0, 1) * np.pi)
    hand = arm & body & (y > wrist)
    seam = hand & ((part != P('skin')) | (y < 1502) | ~was)
    v = fill(v, near(seam, 5) & hand, hand)
    part[hand] = P('skin')
    # Above it, the gaps between the tendons are closed, and a knot in one of them is gone.
    fore = arm & body & ~hand
    gap = fore & (part != P('forearms')); knot = fore & (((x - 197) / 17) ** 2 + ((y - 1464) / 18) ** 2 < 1) & (view == 'front')
    hole = (near(gap, 4) | knot) & fore
    v = fill(v, hole, fore & lightish(fore)); v = fibres(hole, .035)
    part[fore] = P('forearms')
    part[~body & side] = -1
    # The side of the hip: a muscle ends there in a loose tip. The outline runs on to the thigh.
    line = edge([(1400, 429), (1450, 427), (1500, 426), (1560, 427), (1600, 428), (1650, 427), (1700, 422)])
    hip = box(400, 1440, 520, 1700); new = hip & (x >= line) & (x < 470) & ~body
    body = body | new
    around = nd.distance_transform_edt(part[1300:1800, 380:560] < 0, return_distances=False, return_indices=True)
    part[1300:1800, 380:560] = np.where(new[1300:1800, 380:560], part[1300:1800, 380:560][tuple(around)], part[1300:1800, 380:560])
    calm = v.copy(); calm[1300:1800, 380:560] = nd.median_filter(np.where(body, v, .7)[1300:1800, 380:560], 9)
    if view == 'front':
        hole = near(new, 4) & body & hip
        v = fill(v, hole, body & hip & lightish(body & hip & (x < 480))); v = fibres(hole)
    else:
        band = box(400, 1330, 480, 1720) & body & (part != P('glute-max'))
        specks = band & (y > 1380) & (y < 1580) & (np.abs(v - calm) > .05)
        hole = band & (near(np.isin(part, [P('muscle'), P('bone')]) | new, 3) | near(specks, 2))
        v = np.where(hole, fill(calm, hole, band & lightish(band, calm)), v); v = fibres(hole)
        part[hole & np.isin(part, [P('muscle'), P('bone')])] = P('tendon')
        # The spine shows through in the middle of the lower back, and the tailbone at its end.
        bone = part == P('bone')
        lab, n = nd.label(near(bone & box(690, 900, 720, 1300), 3))
        for spur in nd.find_objects(lab):
            r0, r1 = spur[0].start - 2, spur[0].stop + 2; t = np.linspace(0, 1, r1 - r0)[:, None]; cols = slice(spur[1].start, spur[1].stop)
            v[r0:r1, cols] = v[r0 - 4:r0, cols].mean(0) * (1 - t) + v[r1:r1 + 4, cols].mean(0) * t
        # There the two sides run together in a V between the glutes.
        tail = box(640, 1310, 770, 1500) & (near(bone, 3) | (y > 1385) & (near(bone, 7) | (((x - 705) / 32) ** 2 + ((y - 1436) / 36) ** 2 < 1)))
        out, low = np.abs(x - 704.5), box(640, 1385, 770, 1470); vee = np.interp(y, [1385, 1398, 1422, 1438, 1464], [57, 50, 37, 25, 0])
        full = fibres(tail) - v + fill(v, tail, lightish(near(tail, 12)))
        full = full * (1 - .4 * np.exp(-((out - vee) / 2.5) ** 2) * low) * (1 - .45 * np.exp(-(out / 3) ** 2))
        soft = nd.gaussian_filter(tail.astype(float), 2.5)
        v = v * (1 - soft) + full * soft
        part[bone & box(640, 900, 770, 1500)] = P('lower-back')
        part[tail & low] = np.where(out < vee, P('lower-back'), P('glute-max'))[tail & low]
        # The lower back also shows through a small gap beside the shoulder blade. Lit up there, away from the rest, it looks like a stain.
        lab, n = nd.label(part == P('lower-back')); size = np.bincount(lab.ravel()); size[0] = 0
        part[(size[lab] < size.max() * .1) & (lab > 0)] = P('muscle')
    return np.clip(v, 0, 1), part, body


def picture(rgb, alpha, to):
    o = np.dstack([rgb * alpha[..., None], alpha])
    im = Image.fromarray((np.clip(o, 0, 1) * 255).astype('uint8'), 'RGBa')
    im.resize((940, round(H2 * SCALE)), Image.LANCZOS).convert('RGBA').save(to, quality=84, method=6)


def build(view):
    a = np.fromfile(f'{src}/{view}.f32', 'f4').reshape(H, W, 3)[::-1][Y:Y + H2, X:X + W2]
    part = np.round(a[..., 2]).astype(int) - 1
    v = np.clip((np.clip(a[..., 0], 0, 2) * 1.25) ** 1.15 * .52 + a[..., 1] * .06, 0, 1) ** .62
    v = np.clip((v - .12) / .72, 0, 1)
    if view == 'front': v = faceless(v)
    flood = Image.fromarray((np.pad(part < 0, 1, constant_values=True) * 255).astype('uint8')).copy()
    ImageDraw.floodfill(flood, (0, 0), 128)
    body = np.asarray(flood)[1:-1, 1:-1] != 128
    # The outer edge of the lats comes out of the render in small steps.
    lats = nd.binary_dilation(part == names.index('lats'), iterations=16)
    body = body & ((nd.gaussian_filter(body.astype(float), 7) > .5) | ~lats)
    v, part, body = tidy(v, part, body, view)
    v, empty = v[..., None], part < 0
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
    sheet, pieces = pack(red, masks)
    sheet.save(f'assets/body/{view}-red.webp', quality=86, method=6)
    return {m: path(k) for m, k in masks.items()}, pieces, sheet.height


with get_context('fork').Pool(2) as pool: done = dict(zip(('front', 'back'), pool.map(build, ('front', 'back'))))
out, pieces, tall = ({s: d[i] for s, d in done.items()} for i in range(3))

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
