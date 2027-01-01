"""Where the finer muscles really are on the figure: scripts/figure-muscles.npz, which build-figure.py reads.

python3 scripts/project-muscles.py <folder with the downloads>   (needs numpy, scipy)

Only needed to change them. The figure's render knows 30 muscles; the others are one grey part in it, or lie under something else.
This puts BodyParts3D's own pieces for them on the same picture, so their edges come from the model and aren't drawn by hand.
The downloads, from https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/ : isa_BP3D_4.0_obj_99.zip and partof_BP3D_4.0_obj_99.zip.
Pixels are those of the cropped render (1410 by 3040), left half only: the body is the same on both sides.
"""
import re, sys, zipfile
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from scipy import ndimage as nd

W, H, K = 1410, 3040, 1650 / 960
src = sys.argv[1]
ZIPS = [f'{src}/{f}_BP3D_4.0_obj_99.zip' for f in ('isa', 'partof')]
# Piece numbers in BodyParts3D (FJ1487 is the right brachioradialis).
ARM = {1: [1487],  # brachioradialis
       2: [1490, 1489, 1472, 1517, 1491, 1492, 1493, 1494, 1495, 1484, 1505],  # extensors, the long thumb muscles and the supinator
       3: [1473, 1518, 1474, 1516, 1475, 1499, 1496, 1497, 1498, 1502, 1503]}  # flexors and pronators
LEG = {1: [1439], 2: [1406, 1408, 1409, 1410, 1411, 1414, 1415, 1440]}  # tibialis anterior, and what else is on the shin
ALONE = {'sartorius': 1434, 'serratus': 1459, 'rhomboid_major': 1536, 'rhomboid_minor': 1537, 'sternomastoid': 1595, 'splenius': 1545, 'semispinalis': 1538,
         'supraspinatus': 1506, 'infraspinatus': 1500, 'teres_minor': 1508,
         'soleus': 1437, 'glute_med': 1419}

BEHIND = ('rhomboid_major', 'rhomboid_minor', 'splenius', 'semispinalis', 'supraspinatus', 'infraspinatus', 'teres_minor', 'soleus', 'glute_med')  # seen from the back


def load(n):
    for path in ZIPS:
        with zipfile.ZipFile(path) as z:
            hit = [x for x in z.namelist() if re.search(rf'/FJ{n}\.obj$', x)]
            if not hit: continue
            V, F = [], []
            for l in z.read(hit[0]).decode('latin1').splitlines():
                if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
                elif l.startswith('f '):
                    q = [int(x.split('/')[0]) - 1 for x in l.split()[1:]]
                    F += [(q[0], q[k], q[k + 1]) for k in range(1, len(q) - 1)]
            return np.array(V), np.array(F)
    raise SystemExit(f'FJ{n} is in neither download')


# The render has wider shoulders than the model.
def widen(V):
    ss = lambda t: (lambda u: u * u * (3 - 2 * u))(np.clip(t, 0, 1))
    V = V.copy(); x, z = V[:, 0], V[:, 2]; ax = np.abs(x)
    w = np.maximum(ss((z - 950) / 170) * (1 - ss((z - 1350) / 80)), ss((ax - 158) / 22) * (z < 1150))
    V[:, 0] = x + np.sign(x) * 17 * ss(ax / 165) * w
    return V


# How near a piece is to the viewer at each pixel, from the front and from the back. Infinite where it isn't.
def depth(n):
    V, F = load(n); V = widen(V); V[:, 0] = -np.abs(V[:, 0]); T = V[F]
    size = np.linalg.norm(T - np.roll(T, 1, 1), axis=2).max(1) * K
    front = np.full((H, W), np.inf, 'f4'); back = front.copy()
    for lo, hi in ((0, 1.5), (1.5, 3), (3, 6), (6, 12), (12, 24), (24, 80)):
        q = T[(size >= lo) & (size < hi)]
        if not len(q): continue
        k = int(np.ceil(hi * 1.4)) + 1; a, b = np.meshgrid(np.arange(k + 1), np.arange(k + 1)); m = a + b <= k; a, b = a[m] / k, b[m] / k
        for c in np.array_split(q, max(1, len(q) * len(a) // 4_000_000)):
            P = (c[:, 0][:, None] * (1 - a - b)[:, None] + c[:, 1][:, None] * a[:, None] + c[:, 2][:, None] * b[:, None]).reshape(-1, 3)
            x = ((P[:, 0] + 480) * K - 120).astype(int); y = ((1795 - P[:, 2]) * K - 220).astype(int)
            ok = (x >= 0) & (x < W) & (y >= 0) & (y < H)
            np.minimum.at(front, (y[ok], x[ok]), P[ok, 1]); np.minimum.at(back, (y[ok], x[ok]), -P[ok, 1])
    return n, front[:, :705], back[:, :705]


if __name__ == '__main__':
    need = [n for g in (ARM, LEG) for v in g.values() for n in v] + list(ALONE.values())
    with ProcessPoolExecutor(5) as pool: D = {n: d for n, *d in pool.map(depth, need)}
    out = {}
    def nearest(groups, side):
        best = np.stack([np.min([D[n][side] for n in v], 0) for v in groups.values()])
        return np.where(np.isfinite(best.min(0)), best.argmin(0) + 1, 0).astype('uint8')
    out['arm_front'], out['arm_back'], out['leg_front'] = nearest(ARM, 0), nearest(ARM, 1), nearest(LEG, 0)
    for name, n in ALONE.items(): out[name] = nd.binary_closing(np.isfinite(D[n][1 if name in BEHIND else 0]), iterations=2)
    d = D[ALONE['sternomastoid']][0]; out['sternomastoid_depth'] = np.where(np.isfinite(d), np.round(d * 50), 32767).astype('int16')[250:650]
    np.savez_compressed('scripts/figure-muscles.npz', **out)
    print({k: int((v > 0).sum()) for k, v in out.items()})
