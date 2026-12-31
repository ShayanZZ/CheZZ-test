"""Ray-marches the 3D piece set and writes packages/pieces/src/sets/sculpted-art.ts (needs numpy, pillow, opencv)."""
import base64, io
import numpy as np, cv2
from PIL import Image

N, SS, TILT, GROUND = 192, 2, np.radians(33), 79.0
FIT = .92
M = N * SS

def poly2(x, y, pts):
    d = np.full(x.shape, 1e9); inside = np.zeros(x.shape, bool)
    for (ax, ay), (bx, by) in zip(pts, pts[1:] + pts[:1]):
        ex, ey = bx - ax, by - ay
        h = np.clip(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey + 1e-9), 0, 1)
        d = np.minimum(d, np.hypot(x - ax - ex * h, y - ay - ey * h))
        if ey: inside ^= ((ay > y) != (by > y)) & (x < ax + ex * (y - ay) / ey)
    return np.where(inside, -d, d)

def turned(p, profile):
    return poly2(np.hypot(p[0], p[2]), p[1], [(0, profile[0][1])] + profile + [(0, profile[-1][1])])

def box(p, c, h, r=1.0):
    q = [np.abs(p[i] - c[i]) - h[i] + r for i in range(3)]
    return np.sqrt(sum(np.maximum(v, 0) ** 2 for v in q)) + np.minimum(np.maximum.reduce(q), 0) - r

def ball(p, c, r):
    return np.sqrt(sum((p[i] - c[i]) ** 2 for i in range(3))) - r

def base(r):
    return [(r - 2, 0), (r, 2), (r, 7), (r - 4, 9), (r - 3, 12), (r - 8, 15)]

def king(p):
    d = turned(p, base(28) + [(13, 22), (10, 45), (17, 49), (17, 52), (11, 55), (16, 71), (14, 74), (5, 77)])
    return np.minimum.reduce([d, box(p, (0, 85, 0), (3.8, 10, 3.5)), box(p, (0, 87, 0), (13, 4.2, 3.5))])

def queen(p):
    d = turned(p, base(27) + [(12, 22), (9, 45), (17, 49), (17, 52), (10, 55), (22, 73), (18, 75), (8, 68)])
    for k in range(8):
        a = k * np.pi / 4
        d = np.maximum(d, -ball(p, (21 * np.sin(a), 77, 21 * np.cos(a)), 6.5))
    return np.minimum.reduce([d, turned(p, [(9, 66), (7, 73), (2, 76)]), ball(p, (0, 79, 0), 4.5)])

def rook(p):
    d = turned(p, base(27) + [(17, 20), (14, 40), (20, 43), (21, 56), (19, 57)])
    d = np.maximum(d, -turned(p, [(13, 49), (13, 70)]))
    d = np.minimum(d, np.hypot(np.hypot(p[0], p[2]) - 18, p[1] - 56) - 3.8)
    for a in (0.4, 0.4 + np.pi / 3, 0.4 + 2 * np.pi / 3):
        u = p[0] * np.cos(a) - p[2] * np.sin(a); v = p[0] * np.sin(a) + p[2] * np.cos(a)
        d = np.maximum(d, -box((u, p[1], v), (0, 58, 0), (3.6, 7, 30), .5))
    return d

def bishop(p):
    d = turned(p, base(25) + [(9, 24), (7, 40), (12, 43), (8, 46), (15, 55), (16, 62), (11, 72), (4, 79), (2, 80)])
    cut = np.maximum(np.abs((p[0] - 4) * .77 - (p[1] - 65) * .64) - 2.6, 56 - p[1])
    d = np.maximum(d, -np.maximum(cut, -p[2]))
    return np.minimum(d, ball(p, (0, 82, 0), 3.8))

HEAD = [(-11, 13), (14, 13), (19, 27), (21, 39), (17, 43), (22, 49), (18, 53), (21, 59), (15, 62), (17, 67), (9, 68), (8, 74),
        (2, 70), (0, 80), (-5, 71), (-10, 67), (-16, 61), (-26, 49), (-27, 42), (-22, 38), (-16, 39), (-8, 46), (-2, 45), (-5, 33), (-13, 22)]

# Thickness of the head over its side view, blurred so the surface has no creases.
GX, GY = np.meshgrid(np.arange(-40, 40.5, .5), np.arange(0, 90.5, .5))
THICK = 3 + 6.5 * np.clip(-poly2(GX, GY, HEAD) / 9, 0, 1) ** .5 - 2.5 * np.clip((-GX - 8) / 16, 0, 1)
THICK = cv2.GaussianBlur(THICK, (0, 0), 4)

def knight(p):
    flat = poly2(p[0], p[1], HEAD)
    ix = np.clip(((p[0] + 40) * 2).astype(int), 0, GX.shape[1] - 1)
    iy = np.clip((p[1] * 2).astype(int), 0, GX.shape[0] - 1)
    half = THICK[iy, ix]
    # carved jaw line and mane strands
    half = half - .9 * (poly2(p[0], p[1], [(-12, 42), (0, 48), (3, 58), (0, 48)]) < 1.1)
    half = half - .9 * (poly2(p[0], p[1], [(5, 63), (13, 50), (13, 26), (13, 50)]) < 1.1)
    q, w = flat + 2.5, np.abs(p[2]) - half + 2.5
    head = np.minimum(np.maximum(q, w), 0) + np.hypot(np.maximum(q, 0), np.maximum(w, 0)) - 2.5
    head = np.maximum(head, -ball(p, (-7, 57, 10), 2.6))
    return np.minimum(turned(p, base(27)), head * .85)

def pawn(p):
    d = turned(p, base(23) + [(12, 20), (5, 42)])
    return np.minimum(d, ball(p, (0, 49, 0), 13))

def unit(v):
    return np.array(v) / np.linalg.norm(v)

def stretched(f, k):
    """Makes a piece taller above its base."""
    return lambda p: f([p[0], np.where(p[1] > 15, 15 + (p[1] - 15) / k, p[1]), p[2]])

def render(f):
    g = (np.arange(M) + .5) * 100 / M
    u, v = np.meshgrid(g, g)
    s, c = np.sin(TILT), np.cos(TILT)
    ray = np.array([0, -s, -c]); up = np.array([0, c, -s])
    o = [(u - 50) / FIT, (GROUND - v) / FIT * up[1] - ray[1] * 200, (GROUND - v) / FIT * up[2] - ray[2] * 200]
    t = np.full(u.shape, 100.0); hit = np.zeros(u.shape, bool); idx = np.arange(u.size)
    of = [a.ravel() for a in o]; tf = t.ravel(); hf = hit.ravel()
    for _ in range(220):
        d = f([of[i][idx] + ray[i] * tf[idx] for i in range(3)])
        hf[idx[d < .05]] = True
        tf[idx] += np.maximum(d, .03) * .8
        idx = idx[(d >= .05) & (tf[idx] < 320)]
        if not idx.size: break
    k = np.flatnonzero(hf)
    p = [of[i][k] + ray[i] * tf[k] for i in range(3)]
    e = .25
    n = np.array([f([p[j] + (e if j == i else 0) for j in range(3)]) - f([p[j] - (e if j == i else 0) for j in range(3)]) for i in range(3)])
    n /= np.linalg.norm(n, axis=0) + 1e-9
    light = unit([-.55, .65, .55])
    dif = np.maximum(light @ n, 0)
    occ = sum(np.maximum(h - f([p[i] + n[i] * h for i in range(3)]), 0) / h for h in (2, 5, 10)) / 3
    spec = np.maximum(unit(light - ray) @ n, 0) ** 30
    tone = .3 + .95 * dif - .65 * occ
    dark = np.clip((.95 - tone) * .72, 0, .72)
    lite = np.clip(np.maximum(tone - .95, 0) * .6 + spec * .65, 0, .85)
    # a key streak from the left on every surface, and brighter tops for the king and queen
    lite = np.clip(lite + .5 * np.maximum(unit([-.85, .15, .5]) @ n, 0) ** 14, 0, .9)
    rgba = np.zeros((u.size, 4))
    # soft contact shadow on the board, behind and to the right of the piece
    rgba[:, 3] = (.3 * np.exp(-(((u - 52) / 25) ** 8 + ((v - GROUND - 5) / 9) ** 8))).ravel()
    w = lite > dark
    rgba[k, :3] = np.where(w, 1.0, 0.0)[:, None]
    rgba[k, 3] = np.abs(lite - dark)
    img = rgba.reshape(M, M, 4)
    pre = np.dstack([img[..., :3] * img[..., 3:], img[..., 3]])
    small = pre.reshape(N, SS, N, SS, 4).mean((1, 3))
    small[..., :3] /= np.maximum(small[..., 3:], 1e-6)
    buf = io.BytesIO()
    Image.fromarray((np.clip(small, 0, 1) * 255).astype(np.uint8), 'RGBA').convert('LA').save(buf, 'PNG', optimize=True)
    mask = (hf.reshape(M, M) * 255).astype(np.uint8)
    path = ''
    for cn in cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)[0]:
        pts = cv2.approxPolyDP(cn, .9, True)[:, 0] * 100 / M
        if len(pts) > 2: path += 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in pts) + 'Z'
    return path, base64.b64encode(buf.getvalue()).decode()

out = ["// Generated by tools/pieces/render3d.py. Do not edit.", "import type { PieceSet } from '../types';", '',
       "export const art: PieceSet['pieces'] = {"]
for fn in (king, queen, rook, bishop, knight, pawn):
    shape = stretched(fn, 1.28) if fn is rook else stretched(fn, 1.17) if fn is knight else fn
    path, data = render(shape)
    out.append(f"  {fn.__name__}: {{\n    body: ['{path}'],\n    image: 'data:image/png;base64,{data}',\n  }},")
open('packages/pieces/src/sets/sculpted-art.ts', 'w').write('\n'.join(out + ['};', '']))
