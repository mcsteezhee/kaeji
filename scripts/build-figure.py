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
from scipy.interpolate import splev, splprep
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve
from skimage import measure

W, H, SCALE = 1650, 3300, 940 / 1410
X, Y, W2, H2 = 120, 220, 1410, 3040
SHOWS = 5500  # pixels: fewer than this on a side and the muscle isn't lit there
src = sys.argv[1]
names = json.load(open(f'{src}/names.json')) + ['hip-flexors', 'tibialis', 'serratus', 'brachioradialis', 'forearm-extensors', 'neck-front', 'neck-back']
app = re.findall(r"\{ id: '([^']+)'.*?side: '(\w+)'", open('src/data/muscles.js').read())
RED, BLUE = np.array([224, 48, 30]) / 255, np.array([38, 104, 224]) / 255
hexed = lambda s: np.array([int(s[i:i + 2], 16) for i in (0, 2, 4)]) / 255
LO, MID, HI = hexed('141416'), hexed('77777a'), hexed('e9e8e5')
# Where the finer muscles are, from the model itself (scripts/project-muscles.py). Left half; both() makes it the whole body.
FINER = dict(np.load('scripts/figure-muscles.npz'))  # read now: the two sides are made at once and can't share an open file
both = lambda half: np.concatenate([half, half[:, ::-1]], 1)


# The cut-out muscles in rows, tallest first. Returns the picture and, for each muscle, its pieces: [x, y in it, x, y on the body, width, height].
# fades: where a muscle thins out into its tendon. own: what lies under another muscle has its own colours and edges, { muscle: (rgb, alpha) }.
def pack(rgb, masks, fades, own):
    size = (940, round(H2 * SCALE))
    shrink = lambda c: np.asarray(Image.fromarray((np.clip(c, 0, 1) * 255).astype('uint8')).resize(size, Image.LANCZOS))
    small = shrink(rgb)
    cut = []
    for m, mask in masks.items():
        color = shrink(own[m][0]) if m in own else small
        lab, n = nd.label(nd.binary_closing(np.pad(mask, 8), iterations=3)[8:-8, 8:-8])
        count = np.bincount(lab.ravel())
        for k in range(1, n + 1):
            if count[k] < 500: continue
            soft = nd.gaussian_filter(nd.binary_dilation(nd.binary_fill_holes(lab == k), iterations=2).astype('f4'), 2)
            soft = np.clip(soft * 1.6 - .3, 0, 1)
            if m in fades: soft = soft * fades[m]
            if m in own: soft = own[m][1] * (nd.binary_dilation(lab == k, iterations=14))
            a = np.asarray(Image.fromarray((soft * 255).astype('uint8')).resize(size, Image.BOX))
            ys, xs = np.nonzero(a > 3)
            y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
            cut.append((m, x0, y0, np.dstack([color[y0:y1, x0:x1], a[y0:y1, x0:x1]])))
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


# ---- The finer muscles. Cuts them out of the render's grey parts along the model's own edges, and shapes what it hides.
# Returns the light, the parts, and for pack(): fades, and how the ones that lie under others are lit.
def finer(v, part, body, view):
    y, x = np.mgrid[0:H2, 0:W2]; P = names.index; g = nd.gaussian_filter
    ramp = lambda full, gone: np.clip((gone - y) / (gone - full), 0, 1)
    fades, own = {}, {}
    # The forearm is three: what bends the wrist, what lifts it, and the long one on the thumb's side. Each pixel goes to the nearest piece.
    fore = part == P('forearms'); kind = both(FINER[f'arm_{view}'])
    near = nd.distance_transform_edt(kind == 0, return_distances=False, return_indices=True); kind = nd.median_filter(kind[tuple(near)], 5)
    part = np.where(fore & (kind == 1), P('brachioradialis'), np.where(fore & (kind == 2), P('forearm-extensors'), part))
    fades['brachioradialis'] = ramp(1300, 1440)
    if view == 'back':
        own['rhomboids'] = beneath(v, [(FINER['rhomboid_minor'], 0, 2), (FINER['rhomboid_major'], 0, 4)], part == P('rhomboids'))
        # The rotator cuff on the back of the shoulder blade, most of it under the traps and the delts. Its fibres fan out from the top of the arm bone.
        own['rotator-cuff'] = beneath(v, [(FINER['teres_minor'], (596, 330), 2), (FINER['infraspinatus'], (588, 322), 5), (FINER['supraspinatus'], 0, 2)], part == P('rotator-cuff'), join=15, beside=both(FINER['rhomboid_major'] | FINER['rhomboid_minor']))
        # The soleus under the two heads of the upper calf, and the glute med under the glute max.
        own['lower-calf'] = beneath(v, [(FINER['soleus'] & (y[:, :705] < 2812), 1, 4)], part == P('lower-calf'))
        own['glute-med'] = beneath(v, [(FINER['glute_med'], (1480, 440), 5)], part == P('glute-med'))
        skull = g((part != P('skin')).astype(float), 2)
        own['neck-back'] = beneath(v, [(FINER['semispinalis'] & (y[:, :705] > 330), 1, 2), (FINER['splenius'] & (y[:, :705] > 330), 1, 3)], np.zeros(v.shape), skull)
        return v, part, fades, own
    calf = g((part == P('lower-calf')).astype(float), 1.6); own['lower-calf'] = BLUE * np.clip((v / .96) ** .85, .1, 1)[..., None], calf
    grey = part == P('muscle')
    shin = both(FINER['leg_front']); near = nd.distance_transform_edt(shin == 0, return_distances=False, return_indices=True)
    part = np.where(grey & (y > 2235) & (y < 2860) & (nd.median_filter(shin[tuple(near)], 5) == 1) & nd.binary_dilation(shin > 0, iterations=3), P('tibialis'), part)
    fades['tibialis'] = ramp(2620, 2780)
    strap = g(both(FINER['sartorius']).astype(float), 2) > .5
    part = np.where(grey & strap & (y > 1310), P('hip-flexors'), part); fades['hip-flexors'] = ramp(2310, 2390)
    v, part = serratus(v, part, body); v, part = neck(v, part, body)
    return v, part, fades, own


# ---- Where the model's pieces aren't what people mean by a muscle, or hide what a real body shows. Left half in pixels; m mirrors it.
# Heights of the vertebrae and the shoulder blade are the model's own: C7 511, T3 621, T4 661, T7 823, T12 1044; the blade's spine ends at (594, 640).
def regroup(v, part, view):
    y, x = np.mgrid[0:H2, 0:W2]; m = np.where(x < 705, x, 1409 - x); P = names.index; g = nd.gaussian_filter; near = lambda a, n: nd.binary_dilation(a, iterations=n)
    at = lambda pts: nd.gaussian_filter1d(np.interp(np.arange(H2), *zip(*pts)), 6)[:, None]
    # Goes over a seam or a gap as if the muscle ran on: the light from around it, and fibres that lean (across, down).
    def over(v, hole, ok, lean, much=.03):
        a, b = lean; lit = fill(g(np.where(ok & ~hole, v, 0), 4) / np.maximum(g((ok & ~hole).astype(float), 4), .02), hole, ok & ~hole)
        lit = lit + nd.map_coordinates(FIBRES, [m * a + y * b + 400, m * b - y * a + 1500], order=1, mode='wrap') * much
        soft = np.where(ok | hole, g(hole.astype(float), 2.5), 0); return v * (1 - soft) + lit * soft
    if view == 'back':
        # The middle traps come from C7 to T3 and end on the blade's spine and the tip of the shoulder; what comes from T4 to T12 is the lower part.
        traps = np.isin(part, [P('mid-traps'), P('lower-traps')]); low = nd.gaussian_filter1d(np.interp(np.arange(W2), [380, 450, 507, 550, 594, 640, 705], [600, 606, 619, 630, 639, 647, 654]), 9)[m]
        part = np.where(traps, np.where(y > low, P('lower-traps'), P('mid-traps')), part)
        # The lats run down to the hip bone, over the edge of the lower back; the obliques lie outside them.
        line = at([(900, 642), (960, 632), (1008, 612), (1050, 596), (1110, 586), (1230, 581)]); loin = (y > 930) & (y < 1222) & (m > np.interp(y, [1140, 1222], [504, 532])) & (m < 660)
        old = part; new = loin & (m < line) & ~np.isin(part, [P('lower-traps'), P('glute-med'), P('glute-max')]); back = loin & (m >= line) & (part == P('lats'))
        part = np.where(new, P('lats'), np.where(back, P('lower-back'), part))
        v = over(v, near(new & (old != P('lats')), 13) & (part == P('lats')), part == P('lats'), (.5, .86)); v = over(v, near(back, 6) & (part == P('lower-back')), part == P('lower-back'), (.1, .99))
        v = v * (1 - .3 * np.exp(-((m - line) / 3.5) ** 2) * np.clip((y - 940) / 60, 0, 1) * (y < 1222) * np.isin(part, [P('lats'), P('lower-back')]))
        part = np.where((part == P('glute-med') ) & (y > 1440), P('tendon'), part)  # a scrap beside the glute
        # The soleus shows on both sides of the Achilles tendon, which narrows on its way down. In the model it lies half over it.
        left, right, mid = at([(2560, 524), (2600, 526), (2700, 551), (2760, 571), (2812, 592)]), at([(2560, 634), (2600, 632), (2700, 622), (2800, 617), (2812, 616)]), at([(2560, 588), (2700, 594), (2812, 604)])
        calf = (y > 2540) & (y < 2812) & (m > left) & (m < right + 8) & (part >= 0) & (part != P('upper-calf')); half_ = at([(2560, 20), (2700, 14), (2750, 15), (2812, 27)]); cord = np.abs(m - mid) < half_
        all_ = (y > 2540) & (y < 2860) & (m > left - 2) & (part >= 0) & (part != P('upper-calf')) & np.isin(part, [P('tendon'), P('lower-calf')]) | calf
        v = over(v, near(calf, 8) & all_, all_, (0, 1), .02); d = np.abs(m - mid) - half_
        v = np.where(calf, v + .05 * (d < 0) - .16 * np.exp(-(d / 2.6) ** 2), v)
        part = np.where(calf, np.where(cord, P('tendon'), P('lower-calf')), part)
        return np.clip(v, 0, 1), part
    # The outer quad starts up at the thigh bone's knob and is the widest of the four; the model lets the middle one cover it.
    quad = np.isin(part, [P('rectus-femoris'), P('outer-quad')]); line = at([(1400, 440), (1470, 452), (1540, 464), (1620, 470), (1700, 473), (1800, 479), (1900, 489), (1990, 501), (2060, 508)]); high = quad & (y > 1400) & (y < 2040)
    seam = near(part == P('outer-quad'), 7) & near(part == P('rectus-femoris'), 7) & high & (y < 1985)
    v = over(v, seam, quad, (-.22, .97)); part = np.where(high & (y < 1990), np.where(m < line, P('outer-quad'), P('rectus-femoris')), part)
    v = np.where(high, v * (1 - .2 * np.exp(-((m - line) / 4) ** 2) * np.clip((y - 1420) / 60, 0, 1) * np.clip((2040 - y) / 60, 0, 1)), v)
    part = np.where(np.isin(part, [P('rectus-femoris'), P('outer-quad')]) & (y > 2212), P('tendon'), part)  # below the kneecap is tendon
    part = np.where(part == P('outer-hamstring'), P('tendon'), part)  # only its tendon shows from the front
    return np.clip(v, 0, 1), part


# The chest is one fan: everything from the collarbone to the breastbone's end runs together at the arm. The model cuts it in three, but not where
# people mean it: its lowest piece is only the thin slip beside the abs, and its top one is hidden at the arm, where really it lies in front.
# So the fan is cut along its fibres: the upper part starts on the collarbone, the lower one at the lower end of the breastbone.
UPPER = [(375, 728), (400, 716), (440, 694), (480, 673), (530, 648), (580, 624), (630, 604), (664, 595), (705, 590)]
LOWER = [(375, 732), (400, 733), (440, 752), (480, 767), (530, 778), (580, 782), (630, 778), (705, 766)]


def slip(v, part):  # before finer(): the slip beside the abs isn't chest, and the seam between the model's two upper pieces goes
    y, x = np.mgrid[0:H2, 0:W2]; P = names.index; g = nd.gaussian_filter; m = np.where(x < 705, x, 1409 - x)
    low = (part == P('lower-chest')) & (y >= 750); part = np.where(low, P('obliques'), np.where(part == P('lower-chest'), P('mid-chest'), part))
    # It leaves a bump: the obliques run on over it, with their own slanting fibres.
    side = part == P('obliques'); hole = nd.binary_dilation(low, iterations=9) & side; calm = g(np.where(side & ~hole, v, 0), 9) / np.maximum(g((side & ~hole).astype(float), 9), .02)
    flat = fill(calm, hole, side & ~hole); along, over = m * .64 + y * .77, m * .77 - y * .64
    flat = flat + nd.map_coordinates(FIBRES, [along + 300, over + 900], order=1, mode='wrap') * .03
    soft = np.where(side, g(hole.astype(float), 2), 0); v = v * (1 - soft) + flat * soft
    top, mid = part == P('upper-chest'), part == P('mid-chest'); both_ = top | mid
    seam = nd.binary_dilation(top, iterations=9) & nd.binary_dilation(mid, iterations=9) & both_ & (m > 400) & (m < 640)
    wide = g(np.where(both_, fill(v, seam, both_ & ~seam), 0), 7) / np.maximum(g(both_.astype(float), 7), .02); flat = wide + nd.map_coordinates(FIBRES, [m * .88 - y * .47 + 900, m * .47 + y * .88], order=1, mode='wrap') * .01; soft = np.where(both_, g(seam.astype(float), 3), 0)
    return v * (1 - soft) + flat * soft, part


def chest(part):
    y, x = np.mgrid[0:H2, 0:W2]; m = np.where(x < 705, x, 1409 - x); P = names.index
    line = lambda pts: nd.gaussian_filter1d(np.interp(np.arange(W2), *zip(*pts)), 12)[m]
    fan = np.isin(part, [P('upper-chest'), P('mid-chest')])
    return np.where(fan, np.where((y < line(UPPER)) | (part == P('upper-chest')), P('upper-chest'), np.where(y > line(LOWER), P('lower-chest'), P('mid-chest'))), part)


# A muscle that lies under others, in blue: solid where it shows, and see-through where it is covered. There the light is that of the muscle
# on top, with its edges and fibres, so it doesn't look laid over it. A little of its own fibres and a firmer rim keep its shape clear.
# join: closes gaps up to this wide, such as the blade's ridge in the rotator cuff; what is lit on top would shine through. beside: a neighbour it runs up to.
def beneath(v, slabs, bare, over=1, join=0, beside=None):
    own, alpha = lying(v, slabs); g = nd.gaussian_filter; shape = alpha > .5
    if join:
        beside = np.zeros(shape.shape, bool) if beside is None else beside; disc = np.hypot(*np.mgrid[-join:join + 1, -join:join + 1]) <= join
        shape = nd.binary_closing(shape | beside, disc) & ~beside; shape = nd.binary_opening(shape, iterations=7)
    shape = nd.binary_fill_holes(shape); inside = nd.distance_transform_edt(shape)
    fibre = own[..., 0] / RED[0]; fibre = np.where(nd.distance_transform_edt(alpha > .5) > 8, fibre - g(fibre, 7), 0); bare = g(bare.astype(float), 1.6)
    lit = np.clip((np.clip(v + fibre * .35 * (1 - bare), 0, 1) / .96) ** .85, .1, 1)
    see = .5 + .28 * np.exp(-(inside / 3.5) ** 2)
    return BLUE * lit[..., None], np.maximum(g(shape.astype(float), 1.5) * see, bare) * over


# A muscle under another, as if seen through it: lit by the light and shade of the back above it, with rounded edges and fibres of its own.
# slabs: (where, 0 when its fibres follow its upper and lower edge or 1 its left and right one, or the point they fan out from, bundles). Later ones lie on top.
def lying(v, slabs, over=1):
    low = nd.gaussian_filter(v, 11)[:, :705]; h, w = low.shape; y, x = np.mgrid[0:h, 0:w]
    tone, alpha = low.copy(), np.zeros(low.shape)
    fine, rough = (nd.gaussian_filter(np.random.default_rng(k).normal(size=(900, 900)), s) for k, s in ((1, (18, 1.1)), (2, (44, 3.2)))); fine, rough = fine / fine.std(), rough / rough.std()
    for mask, way, bundles in slabs:
        mask = nd.gaussian_filter(nd.binary_fill_holes(mask).astype(float), 2.5) > .5; fan, way = (way, 0) if isinstance(way, tuple) else (None, way); on = mask.any(way); span = np.arange(mask.shape[1 - way])
        first, last = (nd.gaussian_filter1d(np.interp(span, span[on], k[on]), 4) for k in (mask.argmax(way), mask.shape[way] - 1 - mask[::-1].argmax(0) if way == 0 else mask.shape[1] - 1 - mask[:, ::-1].argmax(1)))
        a, b, across, along = (first[None], last[None], y, x) if way == 0 else (first[:, None], last[:, None], x, y)
        t = np.clip((across - a) / np.maximum(b - a, 1), 0, 1); wide = np.median((last - first)[on])
        if fan:
            turn, along = np.arctan2(y - fan[0], x - fan[1]), np.hypot(y - fan[0], x - fan[1]); lo, hi = np.percentile(turn[mask & (along > 60)], (1, 99)); t = np.clip((turn - lo) / (hi - lo), 0, 1)
        look = lambda n: nd.map_coordinates(n, [(along * 1.3 + 60) % 899, (t * wide + 97 * bundles) % 899], order=1)
        ridge = np.sqrt(np.clip(1 - (2 * ((t * bundles + .03 * look(rough)) % 1) - 1) ** 2, 0, 1)); deep = np.minimum(nd.distance_transform_edt(mask), 14)
        rise = np.sqrt(np.clip(1 - (1 - deep / 14) ** 2, 0, 1)) * 5 + ridge * 3.4
        down, _ = np.gradient(nd.gaussian_filter(rise, 1.1)); edge = np.clip(nd.gaussian_filter(mask.astype(float), 1.3), 0, 1)
        mine = (.22 * .72 + .78 * low) * .96 + down * .17 + look(fine) * .038 + look(rough) * .03 - .17 * np.exp(-deep / 3.5)
        shade = np.clip(nd.gaussian_filter(mask.astype(float), 4) * (1 - edge), 0, 1) * (alpha > .5)
        tone = tone * (1 - .5 * shade) * (1 - edge) + mine * edge; alpha = np.maximum(alpha, edge)
    tone *= 1 - .30 * np.exp(-((704.5 - x) / 9) ** 2)
    rim = np.clip(nd.gaussian_filter(alpha, 5) - alpha, 0, 1) * .6; full = np.maximum(alpha, rim)
    red = RED * np.clip((np.clip(tone, 0, 1)[..., None] / .96) ** .85, .1, 1) * (alpha / np.maximum(full, 1e-6))[..., None]
    return np.dstack([both(red[..., k]) for k in range(3)]), both(full) * over


# Slips that fan out from under the arm onto the ribs, to where the model's own muscle ends. In the render the one over it hides them.
SLIPS = [([(430, 756), (462, 820), (500, 861), (535, 884)], [10, 18, 15, 2]), ([(430, 790), (453, 848), (487, 893), (523, 921)], [11, 19, 16, 2]),
         ([(431, 830), (449, 883), (477, 926), (508, 952)], [11, 18, 15, 2]), ([(433, 868), (448, 917), (471, 957), (494, 981)], [10, 17, 14, 2]), ([(438, 910), (449, 952), (463, 988), (476, 1012)], [8, 14, 11, 2])]


def serratus(v, part, body):
    P = names.index; x0, y0, x1, y1 = 415, 735, 560, 1030; y, x = np.mgrid[y0:y1, x0:x1].astype(float); g = nd.gaussian_filter
    ok = body & np.isin(part, [P('obliques'), P('muscle'), P('lower-chest')]); out = v.copy(); done = np.zeros(v.shape, bool)
    for flip in (0, 1):
        va, oa = (a[:, ::-1] if flip else a for a in (v, ok)); oa = oa & (np.arange(W2) < 600)
        calm = g(np.where(oa, va, 0), 13) / np.maximum(g(oa.astype(float), 13), .02); calm = np.clip(calm * 1.04, 0, 1)[y0:y1, x0:x1]
        tone, union = calm.copy(), np.zeros(calm.shape, bool); ok1 = oa[y0:y1, x0:x1]
        for pts, wide in SLIPS[::-1]:
            u = np.linspace(0, 1, 160); C = np.array(splev(u, splprep(np.array(pts, float).T, s=0)[0])).T; T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
            k = ((x[..., None] - C[:, 0]) ** 2 + (y[..., None] - C[:, 1]) ** 2).argmin(-1); dx, dy = x - C[k, 0], y - C[k, 1]
            t, r = dy * T[k, 0] - dx * T[k, 1], np.interp(u[k], np.linspace(0, 1, 4), wide); q = np.clip(t / np.maximum(r, 1), -1, 1)
            m = (np.abs(t) < r) & (np.abs(dx * T[k, 0] + dy * T[k, 1]) < 2)
            up, left = np.gradient(g(np.where(m, np.sqrt(1 - q * q * .96) * np.minimum(r, 18) * .55, 0), 1.2))
            fib = nd.map_coordinates(FIBRES, [u[k] * 150 * .9 + 200, t * 1.3 + 450], order=1)
            mine = calm * (1 - .30 * np.abs(q) ** 4) + .16 * (-.25 * left - .75 * up) * -1 + fib * .022 + .03 * (1 - q * q)
            tone = tone * (1 - g(m.astype(float), 4) * .20 * ~m); a = g(m.astype(float), .9); tone = np.where(nd.binary_dilation(m, iterations=2), tone * (1 - a) + mine * a, tone); union |= m
        union = nd.binary_opening(union & ok1, iterations=2); near = nd.binary_dilation(union, iterations=8) & ok1
        side, hit = (a[:, ::-1] if flip else a for a in (out, done)); side[y0:y1, x0:x1] = np.where(near, np.clip(tone, 0, 1), side[y0:y1, x0:x1]); hit[y0:y1, x0:x1] |= union
    return out, np.where(done, P('serratus'), part)


# The two-headed strap from behind the ear to the breastbone and the collarbone. In the render a thin sheet of muscle covers it.
def neck(v, part, body):
    P = names.index; g = nd.gaussian_filter; y, x = np.mgrid[0:H2, 0:W2]; m = np.where(x < 705, x, 1409 - x)
    skin = body & (part == P('muscle')) & (y > 395) & (y < 612) & (m > 555)
    calm = g(np.where(skin, v, 0), 9) / np.maximum(g(skin.astype(float), 9), .02); calm = (calm + calm[:, ::-1]) / 2 * .93 + (v - g(v, 4)) * .2
    e = g(skin.astype(float), 2); v = np.where(skin, calm * e + v * (1 - e), v)
    strap = both(FINER['sternomastoid']); strap = (g(strap.astype(float), 2) > .5) & skin; strap = (g(strap.astype(float), 4) > .5) & nd.binary_dilation(strap, iterations=2)
    # Its own roundness, from the model; the dip between its two heads starts at the notch over the collarbone and runs out upwards.
    d = np.full((H2, 705), np.nan); d[250:650] = np.where(FINER['sternomastoid_depth'] < 32767, FINER['sternomastoid_depth'] / 50, np.nan)
    at = nd.distance_transform_edt(np.isnan(d), return_distances=False, return_indices=True); down, side = np.gradient(g(d[tuple(at)], 2.2)); lit = both(np.clip(-side * .10 + down * .10, -.1, .1))
    dip = np.interp(y, [455, 500, 540, 570], [640, 643, 650, 660]); gap = np.exp(-((m - dip) / 3.2) ** 2) * np.clip((y - 455) / 80, 0, 1) * (y < 585)
    deep = np.minimum(nd.distance_transform_edt(strap), 8)
    lines = nd.map_coordinates(FIBRES, [y * .9, (m + (y - 400) * -.22) * 1.1 + 300], order=1)
    mine = calm * (1 - .36 * gap) + lit + .05 * np.sqrt(deep / 8) - .10 * np.exp(-deep / 2.2) + lines * .018
    a = g(strap.astype(float), 1.1); shade = np.clip(g(strap.astype(float), 4) - a, 0, 1) * .5
    v = np.where(skin, np.clip(v * (1 - shade) * (1 - a) + mine * a, 0, 1), v)
    return v, np.where(strap, P('neck-front'), part)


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
    v, part = regroup(v, part, view)
    if view == 'front': v, part = slip(v, part)
    v, part, fades, own = finer(v, part, body, view)
    if view == 'front':
        part = chest(part)
        # The strongest hip flexor, the iliopsoas, comes out from under the obliques inside the strap.
        y, x = np.mgrid[0:H2, 0:W2]; m = np.where(x < 705, x, 1409 - x)
        part = np.where((part == names.index('muscle')) & (y > 1290) & (y < 1560) & (m > np.interp(y, [1290, 1560], [492, 545])) & (m < 620), names.index('hip-flexors'), part)
    v, empty = v[..., None], part < 0
    grey = np.where(v < .55, LO + (MID - LO) * v / .55, MID + (HI - MID) * (v - .55) / .45)
    grey[empty] = LO
    red = RED * np.clip((v / .96) ** .85, .1, 1)
    masks, taps = {}, {}
    for m, side in app:
        mask = part == names.index(m)
        if m in ('rotator-cuff', 'lower-calf', 'glute-med'): taps[m] = mask  # tapped only where it shows, or the rear delts and the traps couldn't be
        if m in own: mask = nd.gaussian_filter((own[m][1] > .3).astype(float), 1) > .5
        if side == view or mask.sum() > SHOWS: masks[m] = mask
    picture(grey, arch(body.astype(float)), f'assets/body/{view}.webp')
    sheet, pieces = pack(red, masks, fades, own)
    sheet.save(f'assets/body/{view}-red.webp', quality=86, method=6)
    return {m: path(taps.get(m, k)) for m, k in masks.items()}, pieces, sheet.height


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
