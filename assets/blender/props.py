"""Mobiliário urbano de MARÉ NEON -> assets/glb/props.glb + assets/renders/props.png.
Também guarda os auxiliares usados por flora.py e landmarks.py.
Uso: blender -b -t 2 --python-exit-code 1 -P assets/blender/props.py [-- --no-render]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.dont_write_bytecode = True
from mn import *
import numpy as np, tempfile
PI, TAU = math.pi, math.tau
X_AXIS, Y_AXIS = Euler((0, PI / 2, 0)), Euler((PI / 2, 0, 0))  # cilindro deitado em x / em y

# ---------- auxiliares ----------
def shade(c, k):
    return tuple(v * k for v in (srgb(c) if isinstance(c, int) else c))

def cbox(p, mat, x, y, z, w, d, h, color=0xffffff, b=.015, rot=None, taper=1):
    return p.box(mat, x, y, z, w, d, h, color, b, rot, 1, None, taper)

def beam(p, mat, a, b, w, h=None, color=0xffffff, bevel=0):
    """barra retangular de a até b."""
    a, b = Vector(a), Vector(b); d = b - a; L = d.length
    def f(t):
        bmesh.ops.create_cube(t, size=1, matrix=Matrix.Diagonal((w, h or w, L, 1)))
        if bevel: bmesh.ops.bevel(t, geom=t.edges[:], offset=bevel, segments=1, affect='EDGES', profile=.5)
    return p.add(f, mat, color, Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4())

def rod(p, mat, a, b, r, color=0xffffff, seg=4, cap=False, r1=None):
    return p.tube(mat, [a, b], [r, r if r1 is None else r1], seg, color, cap)

def ngon(p, mat, pts, color=0xffffff):
    return p.poly(mat, pts, [list(range(len(pts)))], color)

class Cards:
    """cartões de folhagem com normais esféricas e cor por vértice."""
    def __init__(s, p): s.p, s.n = p, []
    def add(s, mat, verts, faces, uv, cols, norms, smooth=True):
        p = s.p; fs = p.poly(mat, verts, faces, 0xffffff, smooth=smooth, uv=uv)
        p.bm.faces.index_update()
        for q, f in zip(faces, fs):
            for i, l in zip(q, f.loops): l[p.col] = (*(min(1, v) for v in cols[i]), 1)  # o GLB grava cor normalizada: nada acima de 1
            s.n.append((f.index, [Vector(norms[i]).normalized() for i in q]))
    def cluster(s, c, n, size, col, centre, rnd, mat='leaves', cup=.16, up=.35):
        """cartão levemente abaulado (4 triângulos), UV 0..1."""
        c, n = Vector(c), Vector(n).normalized(); a = n.orthogonal().normalized(); a = Matrix.Rotation(rnd.uniform(0, TAU), 3, n) @ a; b = n.cross(a)
        h = size / 2; V = [c - a * h - b * h, c + a * h - b * h, c + a * h + b * h, c - a * h + b * h, c + n * size * cup]
        uv = [(0, 0), (1, 0), (1, 1), (0, 1), (.5, .5)]
        N = [(v - Vector(centre)).normalized() + Vector((0, 0, up)) for v in V]
        s.add(mat, V, [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], uv, [col] * 5, N)
    def apply(s, ob):
        me = ob.data; nrm = [Vector(c.vector) for c in me.corner_normals]
        for fi, ns in s.n:
            for li, n in zip(me.polygons[fi].loop_indices, ns): nrm[li] = n
        me.normals_split_custom_set(nrm)

def finish(p, name, sa=50, ao=.65, dist=1.2, ground=True, cards=None, weighted=True):
    ob = p.object(name, sa); bake_ao(ob, ao, dist, 24, ground)
    if weighted and not (cards and cards.n):
        select(ob); m = ob.modifiers.new('wn', 'WEIGHTED_NORMAL'); m.keep_sharp = True; bpy.ops.object.modifier_apply(modifier=m.name)
    if cards and cards.n: cards.apply(ob)
    return ob

def check(objs, budget):
    bad = []
    for o in objs:
        n = tris(o); ok = n <= budget[o.name]; print(f'BUDGET {o.name:14s} {n:5d} / {budget[o.name]:5d} {"OK" if ok else "OVER"}')
        if not ok: bad.append(o.name)
    print('OVER:', bad)

def bounds(o):
    v = [o.matrix_world @ x.co for x in o.data.vertices]
    return Vector([min(p[i] for p in v) for i in range(3)]), Vector([max(p[i] for p in v) for i in range(3)])

def read_png(path):
    im = bpy.data.images.load(path); w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im); return a.reshape(h, w, 4)

def write_png(path, a):
    """a: (h, w, 4) float 0..1, linha 0 = base. Grava RGB mesmo sob alfa zero."""
    import zlib, struct
    q = (np.clip(a[::-1], 0, 1) * 255 + .5).astype(np.uint8); h, w = q.shape[:2]
    raw = b''.join(b'\0' + q[y].tobytes() for y in range(h))
    ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)) + ch(b'IDAT', zlib.compress(raw, 9)) + ch(b'IEND', b''))

def sheet(path, objs, cols, tile=(480, 440), views=None, samples=24, labels=True):
    """folha de contato: um mn.render por asset, colados numa grade."""
    views = views or {}; tmp = tempfile.mkdtemp(); rows = math.ceil(len(objs) / cols)
    W, H = tile; out = np.ones((rows * H, cols * W, 4), np.float32)
    for i, o in enumerate(objs):
        lo, hi = bounds(o); c = (lo + hi) / 2; r = (hi - lo).length / 2
        d = Vector(views.get(o.name, (.75, -1, .45))).normalized(); lens = 60
        dist = r / math.sin(math.atan(18 * min(1, H / W) / lens)) * .98
        f = f'{tmp}/{o.name}.png'
        render(f, [o], cam=tuple(c + d * dist), look=tuple(c), lens=lens, size=tile, samples=samples, ground=lo.z > -.6)
        a = read_png(f); r_, c_ = divmod(i, cols); y0 = (rows - 1 - r_) * H; out[y0:y0 + H, c_ * W:(c_ + 1) * W] = a
        out[y0:y0 + 2, c_ * W:(c_ + 1) * W, :3] = .1; out[y0:y0 + H, c_ * W:c_ * W + 2, :3] = .1
    write_png(path, out); print('SHEET', path, [o.name for o in objs])

# ---------- props ----------
DARK = 0x2b3136

def lamp():
    p = Part()
    p.lathe('paint', [(.21, 0), (.21, .06), (.16, .1), (.15, .55), (.12, .66), (.095, .72)], 10, DARK)
    for a in range(4):
        q = a * PI / 2 + PI / 4; p.cyl('steel', .175 * math.cos(q), .175 * math.sin(q), .06, .022, .022, .035, 5, 0x8d949a)
    cbox(p, 'paint', 0, -.15, .2, .1, .025, .24, 0x3b434a, .006)
    p.cyl('paint', 0, 0, .7, .09, .06, 5.9, 8, DARK, cap=False)
    for z in (.72, 2.9, 6.5): p.lathe('paint', [(.07, z - .02), (.098, z), (.098, z + .05), (.062, z + .08)], 8, 0x3b434a)
    pts = [(0, 0, 6.55), (0, -.03, 6.95), (0, -.22, 7.27), (0, -.6, 7.45), (0, -1.15, 7.49), (0, -1.8, 7.42)]
    p.tube('paint', pts, [.06, .055, .05, .045, .042, .04], 6, DARK)
    p.tube('paint', [(0, -.03, 6.3), (0, -.3, 6.9), (0, -.72, 7.43)], .018, 4, DARK, False)
    p.lathe('paint', [(.66, 7.345), (.9, 7.35), (1, 7.39), (.75, 7.45), (.45, 7.49), (0, 7.5)], 12, DARK,
            Matrix.Translation((0, -2.15, 0)) @ Matrix.Diagonal((.2, .42, 1, 1)))
    p.lathe('lampGlow', [(0, 7.29), (.45, 7.3), (.66, 7.346)], 12, 0xfff0cf, Matrix.Translation((0, -2.2, 0)) @ Matrix.Diagonal((.2, .42, 1, 1)))
    p.lathe('paint', [(.06, 7.49), (.035, 7.54), (0, 7.56)], 6, 0x8d949a, Matrix.Translation((0, -2.05, -.03)))
    rod(p, 'paint', (0, 0, 6.6), (0, 0, 6.82), .065, DARK, 6, True, .012)
    return finish(p, 'lamp', ao=.5, dist=.8)

def bench():
    p = Part(); wood = 0xc9955c
    for i, y in enumerate((-.19, 0, .19)): cbox(p, 'wood', 0, y - .02, .44, 1.72, .165, .045, shade(wood, 1 - .06 * (i % 2)), .012)
    for z, y in ((.6, .27), (.78, .31)): cbox(p, 'wood', 0, y, z, 1.72, .04, .145, wood, .012, Euler((-.2, 0, 0)))
    side = [(-.31, 0), (-.23, 0), (-.19, .36), (.17, .36), (.23, 0), (.31, 0), (.28, .44), (-.3, .44)]
    for x in (-.74, .74):
        m = Matrix.Translation((x, 0, 0)) @ Matrix.Rotation(PI / 2, 4, 'Z')
        p.prism('paint', side, .055, DARK, m)
        p.tube('paint', [(x, .21, .4), (x, .27, .62), (x, .345, .93)], .024, 4, DARK)
        p.tube('paint', [(x, -.24, .42), (x, -.27, .64), (x, -.14, .675), (x, .25, .66)], .026, 4, DARK)
        for y in (-.19, .19): p.cyl('steel', x, y - .02, .485, .014, .01, .01, 5, 0x9aa0a6)
    rod(p, 'paint', (-.74, .02, .22), (.74, .02, .22), .016, DARK, 4)
    return finish(p, 'bench', ao=.6, dist=.5)

def bin_():
    p = Part(); g = 0x2f6b5a
    p.lathe('paint', [(.2, 0), (.22, .05), (.245, .08), (.29, .82), (.315, .84), (.315, .89), (.27, .9)], 12, g)
    for k in range(8):
        a = k * TAU / 8; c, s = math.cos(a), math.sin(a)
        beam(p, 'paint', (.262 * c, .262 * s, .14), (.296 * c, .296 * s, .77), .045, .02, shade(g, 1.35))
    for x in (-.25, .25): beam(p, 'paint', (x, 0, .88), (x, 0, 1.02), .035, .09, DARK)
    p.lathe('paint', [(.31, 1.0), (.3, 1.04), (.2, 1.1), (0, 1.125)], 12, DARK)
    p.lathe('paint', [(0, .99), (.31, 1.0)], 12, DARK)
    p.lathe('paint', [(.27, .89), (0, .875)], 12, 0x101214)
    return finish(p, 'bin', ao=.7, dist=.5)

def hydrant():
    p = Part(); Y, R = 0xe2a81f, 0xb8322a
    p.lathe('paint', [(.2, 0), (.2, .055), (.15, .075), (.14, .12), (.135, .46), (.17, .48), (.17, .53), (.14, .545)], 8, Y)
    p.lathe('paint', [(.14, .545), (.135, .6), (.155, .61), (.155, .64), (.125, .65), (.11, .71), (.065, .755), (0, .765)], 8, R)
    p.cyl('paint', 0, 0, .755, .038, .032, .06, 5, Y)
    for x in (-1, 1):
        p.cyl('paint', x * .15, 0, .315, .075, .075, .09, 6, Y, rot=X_AXIS); p.cyl('paint', x * .21, 0, .33, .062, .056, .05, 6, R, rot=X_AXIS)
    p.cyl('paint', 0, -.15, .27, .095, .095, .1, 6, Y, rot=Y_AXIS); p.cyl('paint', 0, -.21, .29, .078, .072, .05, 6, R, rot=Y_AXIS)
    cbox(p, 'steel', 0, -.245, .34, .035, .03, .035, 0x9aa0a6, .006)
    for k in range(4):
        a = k * TAU / 4 + .5; p.box('steel', .175 * math.cos(a), .175 * math.sin(a), .05, .03, .03, .025, 0x9aa0a6)
    return finish(p, 'hydrant', ao=.65, dist=.3)

def sign():
    p = Part(); st = 0xb0b6bc
    p.cyl('steel', 0, 0, 0, .06, .055, .05, 6, 0x6f767c); p.cyl('steel', 0, 0, .05, .035, .035, 2.5, 6, st)
    cbox(p, 'paint', 0, -.045, 2.3, .96, .022, .25, 0x1f6b48, .007)
    ngon(p, 'paint', [(-.43, -.058, 2.33), (.43, -.058, 2.33), (.43, -.058, 2.344), (-.43, -.058, 2.344)], 0xf2f2ea)
    o = [(-.25, .08), (-.17, 0), (.17, 0), (.25, .08), (.25, .42), (.17, .5), (-.17, .5), (-.25, .42)]
    p.prism('paint', o, .022, 0xe8e6df, Matrix.Translation((0, -.045, 1.7)))
    ngon(p, 'paint', [(-.17, -.058, 1.77), (.17, -.058, 1.77), (.17, -.058, 1.79), (-.17, -.058, 1.79)], 0x2a9d9a)
    for z in (1.78, 2.08, 2.38): p.box('steel', 0, -.012, z, .11, .05, .045, 0x8d949a)
    p.cyl('steel', 0, 0, 2.55, .042, .0, .04, 6, st, cap=False)
    return finish(p, 'sign', ao=.4, dist=.3)

def lounger(p, x):
    w = 0xd9b98a
    for sx in (-.29, .29):
        beam(p, 'wood', (x + sx, -1.0, .29), (x + sx, .42, .29), .055, .09, w)
        for y in (-.86, .28): beam(p, 'wood', (x + sx, y, 0), (x + sx, y, .27), .06, .06, shade(w, .8))
        beam(p, 'wood', (x + sx, .42, .29), (x + sx, .93, .73), .06, .055, w)
    p.box('wood', x, -.29, .315, .62, 1.42, .03, w)
    cbox(p, 'paint', x, -.33, .345, .56, 1.26, .075, 0xf4efe2, .028)
    cbox(p, 'paint', x, .63, .515, .56, .7, .075, 0xf4efe2, .028, Euler((.72, 0, 0)))
    p.box('paint', x, .83, .72, .46, .2, .1, 0x2a9d9a, 0, Euler((.72, 0, 0)))

def umbrella():
    p = Part(); n = 10; cs = (0xe8574a, 0xf7f0e0)
    p.cyl('wood', 0, 0, 0, .033, .028, 2.42, 6, 0xc8a878)
    apex = Vector((0, 0, 2.42))
    ring = lambda a, r, z: Vector((r * math.cos(a), r * math.sin(a), z))
    for i in range(n):
        a, b = i * TAU / n, (i + 1) * TAU / n; m = (a + b) / 2; c = cs[i % 2]
        A, B = ring(a, .7, 2.27), ring(b, .7, 2.27); M = ring(m, .665, 2.245)
        C, D, E = ring(a, 1.22, 1.99), ring(b, 1.22, 1.99), ring(m, 1.15, 1.96)
        faces = [[apex, A, M], [apex, M, B], [A, C, E], [A, E, M], [M, E, D], [M, D, B]]
        val = [[C, ring(a, 1.235, 1.88), ring((a + m) / 2, 1.2, 1.80), E], [E, ring((a + m) / 2, 1.2, 1.80), ring((b + m) / 2, 1.2, 1.80), D], [D, ring((b + m) / 2, 1.2, 1.80), ring(b, 1.235, 1.88)]]
        for f in faces:
            ngon(p, 'paint', f, c); ngon(p, 'paint', [v - Vector((0, 0, .008)) for v in f][::-1], shade(c, .72))
        for f in val: ngon(p, 'paint', f, shade(c, .95)); ngon(p, 'paint', f[::-1], shade(c, .6))
    p.lathe('wood', [(.05, 2.4), (.05, 2.44), (.02, 2.48), (0, 2.5)], 5, 0xc8a878)
    for x in (-.95, .95): lounger(p, x)
    return finish(p, 'umbrella', sa=30, ao=.55, dist=.8)

def cone():
    p = Part(); o = 0xf06a1c
    cbox(p, 'paint', 0, 0, 0, .42, .42, .045, 0x25272a, .014)
    r = lambda z: .155 - (z - .045) * .2
    for z0, z1, c in ((.045, .28, o), (.28, .43, 0xf4f4ee), (.43, .67, o)):
        p.lathe('paint', [(r(z0), z0), (r(z1), z1)], 10, c)
    p.lathe('paint', [(r(.67), .67), (0, .685)], 10, o)
    return finish(p, 'cone', ao=.5, dist=.3)

def fence():
    p = Part(); rnd = random.Random(5); w = 0xb89a72
    for x in (-1.5, 0, 1.5):
        h = 1.2 + rnd.uniform(-.05, .05); lean = rnd.uniform(-.025, .025)
        p.tube('wood', [(x, 0, 0), (x + lean, lean, h), (x + lean, lean, h + .055)], [.084, .068, .02], 6, shade(w, rnd.uniform(.8, 1.05)))
    for z in (.46, .93):
        for x0, x1 in ((-1.55, 1.55),):
            y = -.075 - rnd.uniform(0, .02)
            p.tube('wood', [(x0, y, z + rnd.uniform(-.04, .04)), ((x0 + x1) / 2, y - .01, z + rnd.uniform(-.05, .03)), (x1, y, z + rnd.uniform(-.04, .04))], [.048, .042, .045], 4, shade(w, rnd.uniform(.85, 1.15)))
    return finish(p, 'fence', sa=45, ao=.6, dist=.35)

def rock():
    p = Part(); rnd = random.Random(12)
    def stone(c, s, sub, col, seed):
        r = random.Random(seed)
        def f(t):
            bmesh.ops.create_icosphere(t, subdivisions=sub, radius=1)
            cuts = [(Vector((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-.2, 1))).normalized(), r.uniform(.66, .86)) for _ in range(7)]
            for v in t.verts:
                v.co *= 1 + r.uniform(-.13, .16)
                for n, d in cuts:
                    k = v.co.dot(n)
                    if k > d: v.co -= n * (k - d)
                v.co.z = max(v.co.z, -.3)
        fs = p.add(f, 'concrete', col, Matrix.Translation(c) @ Matrix.Diagonal((*s, 1)))
        for face in fs:
            k = .86 + r.random() * .24
            for l in face.loops:
                cc = l[p.col]; l[p.col] = (cc[0] * k, cc[1] * k, cc[2] * k, 1)
    stone((0, 0, .24), (1.0, .85, .82), 2, 0xa8a196, 4)
    stone((.82, -.42, .08), (.36, .34, .3), 1, 0x9c968c, 8)
    stone((-.78, -.55, .05), (.24, .27, .2), 1, 0xb0aa9e, 15)
    return finish(p, 'rock', sa=28, ao=.7, dist=.9, weighted=False)

def signalPole():
    p = Part(); c = 0x2b3136; blk = 0x17191c
    p.lathe('concrete', [(.3, 0), (.28, .1), (.19, .12)], 8, 0xb8b4ac)
    p.lathe('paint', [(.19, .12), (.19, .17), (.14, .2), (.13, .75), (.105, .82)], 8, c)
    for k in range(4):
        a = k * PI / 2 + PI / 4; p.cyl('steel', .16 * math.cos(a), .16 * math.sin(a), .16, .02, .02, .04, 5, 0x8d949a)
    p.cyl('paint', 0, 0, .8, .108, .085, 5.4, 8, c)
    p.lathe('paint', [(.09, 6.18), (.1, 6.2), (.06, 6.27), (0, 6.29)], 8, c)
    beam(p, 'paint', (0, 0, 6.06), (-5.2, 0, 6.1), .11, .13, c, .02)
    p.box('paint', -5.21, 0, 6.02, .03, .14, .16, 0x4a525a)
    p.tube('paint', [(0, 0, 5.1), (-.5, 0, 5.62), (-1.9, 0, 6.05)], .032, 5, c, False)
    for z in (5.04, 6.0): p.cyl('paint', 0, 0, z, .125, .125, .12, 8, 0x3b434a)
    hx = -4.8
    cbox(p, 'paint', hx, .005, 5.255, .42, .37, 1.245, blk, .045)
    p.box('paint', hx, .21, 5.19, .66, .025, 1.37, 0x101214)
    for dx in (-.315, .315): ngon(p, 'paint', [(hx + dx - .012, .196, 5.2), (hx + dx + .012, .196, 5.2), (hx + dx + .012, .196, 6.55), (hx + dx - .012, .196, 6.55)], 0xd8b32a)
    for z in (6.25, 5.88, 5.51):
        R = .152; n = 5; V = []
        for k in range(n + 1):
            a = -.25 + (PI + .5) * k / n; L = .09 + .1 * max(0, math.sin(a))
            V += [(hx + R * math.cos(a), -.18, z + R * math.sin(a)), (hx + R * math.cos(a), -.18 - L, z + R * math.sin(a) - .012)]
        F = [(2 * k, 2 * k + 2, 2 * k + 3, 2 * k + 1) for k in range(n)]
        p.poly('paint', V, F, blk, smooth=True); p.poly('paint', [(x, y, zz - .006) for x, y, zz in V], [f[::-1] for f in F], 0x0c0d0e, smooth=True)
    for x in (hx - .12, hx + .12): p.box('steel', x, 0, 6.48, .03, .08, .06, 0x8d949a)
    cbox(p, 'paint', 0, -.125, 1.05, .14, .08, .24, 0x8d949a, .012); p.cyl('paint', 0, -.17, 1.12, .03, .03, .012, 6, 0xd8b32a, rot=Y_AXIS)
    return finish(p, 'signalPole', ao=.45, dist=.5)

def gasPump():
    p = Part(); red = 0xe8573a; white = 0xf4f2ea; grey = 0x3a4046
    cbox(p, 'steel', 0, 0, 0, .72, .9, .1, 0x8d949a, .025)
    cbox(p, 'paint', 0, 0, .1, .6, .74, 1.22, red, .045)
    cbox(p, 'paint', 0, 0, 1.32, .66, .82, .52, white, .05)
    cbox(p, 'paint', 0, 0, 1.84, .7, .88, .16, red, .06)
    for s in (-1, 1):
        y = s * .412
        p.box('paint', 0, y, 1.38, .46, .018, .4, grey)
        p.box('glassy', 0, y + s * .012, 1.53, .36, .008, .19, 0x9fd8e0)
        for i in range(3): p.box('paint', -.11 + i * .11, y + s * .012, 1.42, .07, .012, .055, (0x2ac4c0, 0xf2c14e, 0xf4f2ea)[i])
        p.box('paint', 0, s * .375, .34, .4, .012, .05, white); p.box('paint', 0, s * .375, .27, .4, .012, .035, 0x2a9d9a)
    for s in (-1, 1):
        x = s * .31
        p.box('paint', x, 0, .88, .05, .3, .34, grey)
        p.box('paint', s * .355, -.05, 1.0, .055, .09, .17, 0x1c1e20)
        rod(p, 'steel', (s * .355, -.06, 1.13), (s * .355, -.2, 1.2), .018, 0xc4ccd0, 6, True)
        p.tube('paint', [(s * .34, .24, 1.28), (s * .395, .27, .8), (s * .385, .12, .42), (s * .37, -.07, .55), (s * .357, -.05, 1.01)], .019, 5, 0x16181a, False)
    return finish(p, 'gasPump', ao=.6, dist=.4)

def container():
    p = Part(); W = (1, 1, 1); L, D, H = 12.2, 2.5, 2.55
    def wall(x0, x1, y, inner, n, axis='x'):
        pts = []; P = (x1 - x0) / n
        for i in range(n):
            a = x0 + i * P; pts += [(a, y), (a + P * .32, y), (a + P * .5, inner), (a + P * .82, inner)]
        pts.append((x1, y))
        V = []
        for u, v in pts:
            q = (u, v) if axis == 'x' else (v, u); V += [(q[0], q[1], .16), (q[0], q[1], H - .1)]
        F = [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(len(pts) - 1)]
        flip = (axis == 'x' and y > 0) or (axis == 'y' and y < 0)
        p.poly('metal', V, [f[::-1] for f in F] if flip else F, shade(W, .97))
    wall(-6.0, 6.0, -1.23, -1.17, 20); wall(-6.0, 6.0, 1.23, 1.17, 20)
    wall(-1.12, 1.12, -6.05, -5.99, 5, 'y')
    ngon(p, 'metal', [(-6.0, -1.2, H - .05), (6.0, -1.2, H - .05), (6.0, 1.2, H - .05), (-6.0, 1.2, H - .05)], W)
    ngon(p, 'metal', [(-6.0, 1.2, .14), (6.0, 1.2, .14), (6.0, -1.2, .14), (-6.0, -1.2, .14)], shade(W, .4))
    for x in (-6.03, 6.03):
        for y in (-1.18, 1.18):
            p.box('paint', x, y, 0, .14, .14, H, shade(W, .82))
        p.box('paint', x, 0, 0, .13, 2.24, .16, shade(W, .78)); p.box('paint', x, 0, H - .13, .13, 2.24, .13, shade(W, .78))
    for y in (-1.21, 1.21):
        p.box('paint', 0, y, 0, 11.94, .08, .17, shade(W, .72)); p.box('paint', 0, y, H - .11, 11.94, .08, .11, shade(W, .8))
    for s in (-1, 1):  # portas na ponta +x
        p.box('metal', 6.03, s * .555, .16, .05, 1.07, H - .29, W)
        for dy in (.28, .8):
            p.box('steel', 6.075, s * dy, .12, .035, .035, H - .2, (.42, .44, .46))
            p.box('steel', 6.085, s * dy - s * .09, 1.05 + (dy > .5) * .14, .025, .2, .045, (.35, .37, .39))
        for z in (.4, 1.25, 2.1): p.box('steel', 6.07, s * 1.075, z, .03, .09, .12, (.4, .42, .44))
    return finish(p, 'container', sa=30, ao=.45, dist=.5, weighted=False)

def acUnit():
    p = Part(); body = 0xc4ccd0
    for x in (-.8, .8): p.box('steel', x, 0, 0, .14, 1.78, .12, 0x55606a)
    cbox(p, 'paint', 0, 0, .12, 2.2, 1.7, 1.12, body, .05)
    p.lathe('paint', [(.62, 1.24), (.6, 1.4), (.54, 1.4), (.52, 1.245)], 12, shade(body, .85), Matrix.Translation((-.35, 0, 0)))
    ngon(p, 'paint', [(-.35 + .53 * math.cos(k * TAU / 12), .53 * math.sin(k * TAU / 12), 1.246) for k in range(12)], 0x15181a)
    for a in (0, PI / 3, 2 * PI / 3):
        c, s = .56 * math.cos(a), .56 * math.sin(a); beam(p, 'steel', (-.35 - c, -s, 1.385), (-.35 + c, s, 1.385), .025, .015, 0x8d949a)
    p.cyl('steel', -.35, 0, 1.385, .09, .07, .035, 8, 0x8d949a)
    for i in range(4): p.box('paint', 0, -.855, .36 + i * .19, 1.85, .03, .06, shade(body, .55))
    p.box('paint', .68, .05, 1.24, .6, 1.2, .07, shade(body, .9))
    p.tube('steel', [(1.1, .35, .9), (1.22, .35, .85), (1.22, .35, .05)], .035, 5, 0x9a6a48, False)
    return finish(p, 'acUnit', ao=.65, dist=.6)

def waterTank():
    p = Part(); st = 0x4a4038; w = 0xb08a62
    corners = [(-.95, -.95), (.95, -.95), (.95, .95), (-.95, .95)]
    for x, y in corners: beam(p, 'steel', (x, y, 0), (x * .85, y * .85, 1.55), .11, .11, st)
    for i in range(4):
        (x0, y0), (x1, y1) = corners[i], corners[(i + 1) % 4]
        rod(p, 'steel', (x0 * .99, y0 * .99, .15), (x1 * .86, y1 * .86, 1.45), .025, st, 3)
        rod(p, 'steel', (x1 * .99, y1 * .99, .15), (x0 * .86, y0 * .86, 1.45), .025, st, 3)
    for k in range(12):  # aduelas
        a0, a1 = k * TAU / 12, (k + 1) * TAU / 12
        ngon(p, 'wood', [(r * math.cos(a), r * math.sin(a), z) for r, a, z in ((1.12, a0, 1.56), (1.12, a1, 1.56), (1.09, a1, 3.3), (1.09, a0, 3.3))], shade(w, (.86, 1.05, .95)[k % 3]))
    p.lathe('wood', [(0, 1.56), (1.12, 1.56)], 12, shade(w, .6))
    for z in (1.82, 2.98): p.lathe('steel', [(1.135, z), (1.135, z + .07)], 12, st)
    p.lathe('metal', [(1.22, 3.26), (1.2, 3.34), (0, 3.92)], 12, 0x7a6a5c)
    p.cyl('metal', 0, 0, 3.86, .09, .0, .16, 6, 0x55483c)
    p.lathe('wood', [(1.09, 3.3), (1.22, 3.27)], 12, shade(w, .5))
    for x in (-.2, .2): beam(p, 'steel', (x, -1.2, .1), (x, -1.14, 3.2), .04, .04, st)
    for i in range(7): y, z = -1.2 + i * .008, .45 + i * .42; ngon(p, 'steel', [(-.2, y, z), (.2, y, z), (.2, y, z + .035), (-.2, y, z + .035)], st)
    ob = finish(p, 'waterTank', sa=35, ao=.6, dist=.8, weighted=False); return ob

def busStop():
    p = Part(); fr = 0x2b5b66
    p.box('concrete', 0, .05, 0, 4.2, 1.6, .06, 0xd8d4cc)
    for x in (-1.95, 1.95):
        p.box('paint', x, .62, 0, .09, .09, 2.5, fr); p.box('paint', x, -.55, 0, .07, .07, 2.42, fr)
        beam(p, 'paint', (x, -.82, 2.42), (x, .76, 2.55), .08, .09, fr)
        p.box('glassy', x, .1, .35, .025, 1.0, 1.85, 0xcfeef2); p.box('paint', x, .03, .3, .06, 1.1, .05, fr); p.box('paint', x, .03, 2.2, .06, 1.1, .05, fr)
    for x in (-.65, .65): p.box('paint', x, .62, 0, .06, .06, 2.45, fr)
    for x in (-1.3, 0, 1.3): p.box('glassy', x, .62, .35, 1.22 if x == 0 else 1.2, .025, 1.85, 0xcfeef2)
    for z in (.3, 2.2): p.box('paint', 0, .62, z, 3.85, .07, .06, fr)
    V = [(x, y, z) for x in (-2.15, 2.15) for y, z in ((-.92, 2.44), (-.35, 2.57), (.3, 2.62), (.84, 2.56))]
    F = [(i, i + 4, i + 5, i + 1) for i in range(3)]
    p.poly('paint', V, F, 0xf2efe6, smooth=True)
    p.poly('paint', [(x, y, z - .07) for x, y, z in V], [f[::-1] for f in F], 0xbfc4c4, smooth=True)
    for i in (0, 3): beam(p, 'paint', (-2.17, V[i][1], V[i][2] - .035), (2.17, V[i][1], V[i][2] - .035), .06, .1, 0xe8574a)
    for x in (-2.15, 2.15): p.poly('paint', [(x, y, z) for _, y, z in V[:4]] + [(x, y, z - .07) for _, y, z in V[:4]], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6)] if x < 0 else [(4, 5, 1, 0), (5, 6, 2, 1), (6, 7, 3, 2)], 0xe8574a)
    for i, y in enumerate((.18, .34)): cbox(p, 'wood', 0, y, .46, 2.6, .13, .045, 0xc9955c, .012)
    cbox(p, 'wood', 0, .5, .66, 2.6, .035, .16, 0xc9955c, .01)
    for x in (-1.1, 1.1):
        p.box('steel', x, .3, 0, .06, .06, .46, 0x8d949a); p.box('steel', x, .27, .42, .06, .4, .04, 0x8d949a); p.box('steel', x, .53, .44, .05, .05, .38, 0x8d949a)
    rod(p, 'steel', (2.35, -.6, 0), (2.35, -.6, 2.35), .03, 0xb0b6bc, 6, True)
    cbox(p, 'paint', 2.35, -.62, 1.95, .4, .03, .46, 0xf2c14e, .008)
    p.box('paint', 2.35, -.64, 2.08, .26, .008, .09, 0x2b5b66)
    return finish(p, 'busStop', sa=40, ao=.55, dist=.6)

def planter():
    p = Part(); rnd = random.Random(3); C = Cards(p)
    p.box('concrete', 0, 0, 0, 1.08, .5, .08, 0x8a857c)
    cbox(p, 'concrete', 0, 0, .07, 1.16, .58, .4, 0xc9c3b6, .035)
    cbox(p, 'concrete', 0, 0, .47, 1.26, .68, .09, 0xddd7ca, .025)
    ngon(p, 'wood', [(-.55, -.27, .562), (.55, -.27, .562), (.55, .27, .562), (-.55, .27, .562)], 0x3a2c20)
    for i in range(30):
        x = (i % 10) / 9 * .9 - .45 + rnd.uniform(-.07, .07); y = (i // 10 - 1) * .15 + rnd.uniform(-.06, .06); z = .68 + rnd.uniform(-.04, .14) + (i // 10 == 1) * .08
        k = .75 + (z - .6) * 1.1; pink = i % 7 == 3
        C.cluster((x, y, z), (x * .9 + rnd.uniform(-.4, .4), y * 2 + rnd.uniform(-.4, .4), .8), rnd.uniform(.3, .4), (1, .5 * k, .8 * k) if pink else (k, k, k * .9), (0, 0, .4), rnd)
    return finish(p, 'planter', ao=.6, dist=.4, cards=C)

def tireStack():
    p = Part(); rnd = random.Random(2)
    for i in range(3):
        m = Matrix.Translation((rnd.uniform(-.04, .04), rnd.uniform(-.04, .04), i * .235)) @ Matrix.Rotation(i * .35, 4, 'Z')
        c = 0x2a2b2e if i != 1 else 0x34343a
        p.lathe('paint', [(.22, .03), (.33, 0), (.42, .045), (.43, .175), (.34, .23), (.22, .19), (.22, .03)], 10, c, m)
    p.lathe('paint', [(0, .02), (.22, .03)], 10, 0x0c0c0e)
    return finish(p, 'tireStack', sa=45, ao=.75, dist=.4)

def vent():
    p = Part(); st = 0xb8c0c4
    cbox(p, 'metal', 0, 0, 0, .8, .8, .12, 0x8d949a, .025)
    p.lathe('steel', [(.28, .12), (.22, .2), (.21, .55), (.25, .57), (.25, .6), (.2, .62)], 8, st)
    for k in range(4):
        a = k * TAU / 4; rod(p, 'steel', (.17 * math.cos(a), .17 * math.sin(a), .6), (.2 * math.cos(a), .2 * math.sin(a), .74), .018, 0x6f767c, 3)
    p.lathe('steel', [(.38, .72), (.37, .76), (.18, .87), (0, .9)], 8, st)
    p.lathe('steel', [(0, .71), (.38, .72)], 8, 0x6f767c)
    ngon(p, 'steel', [(.2 * math.cos(k * TAU / 6), .2 * math.sin(k * TAU / 6), .618) for k in range(6)], 0x1c2024)
    return finish(p, 'vent', ao=.6, dist=.35)

def antenna():
    p = Part(); st = 0x9aa2a8
    p.box('steel', 0, 0, 0, .45, .45, .05, 0x55606a)
    rod(p, 'steel', (0, 0, .05), (0, 0, 3.2), .032, st, 5, True, .018)
    for a in range(3):
        q = a * TAU / 3 + .4; rod(p, 'steel', (.5 * math.cos(q), .5 * math.sin(q), .03), (0, 0, 1.5), .007, 0x55606a, 3)
    for z, w in ((2.55, .95), (2.8, .75), (3.05, .55)):
        p.box('steel', 0, 0, z, w, .022, .022, st)
        for x in (-w / 2, w / 2) if z > 3 else (): p.box('paint', x, 0, z - .015, .03, .045, .052, 0xc4574a if z > 3 else 0xe8e6df)
    p.lathe('paint', [(0, -.02), (.16, -.005), (.27, .058), (.285, .075), (.16, .025), (0, .012)], 10, 0xe4e6e4, Matrix.Translation((0, -.09, 1.85)) @ Matrix.Rotation(PI / 2 - .25, 4, 'X'))
    rod(p, 'steel', (0, -.03, 1.72), (0, -.36, 1.92), .01, st, 3)
    cbox(p, 'paint', 0, -.37, 1.89, .05, .05, .06, 0x2b3136, .008)
    return finish(p, 'antenna', ao=.35, dist=.4)

BUDGET = dict(lamp=700, bench=500, bin=350, hydrant=450, sign=200, umbrella=700, cone=150, fence=150, rock=200, signalPole=600,
              gasPump=600, container=700, acUnit=300, waterTank=350, busStop=600, planter=250, tireStack=400, vent=200, antenna=250)

def main():
    reset()
    fns = [lamp, bench, bin_, hydrant, sign, umbrella, cone, fence, rock, signalPole, gasPump, container, acUnit, waterTank, busStop, planter, tireStack, vent, antenna]
    objs = [f() for f in fns]
    export(objs, 'props', blend=False); check(objs, BUDGET)
    if '--no-render' in sys.argv: return
    # textura de folhas (se já gerada por flora.py) só para a conferência
    tex = f'{ROOT}/tex/leaves.png'; m = bpy.data.materials.get('leaves')
    if m and os.path.exists(tex): textured(m, tex)
    only = [a[7:].split(',') for a in sys.argv if a.startswith('--only=')]
    if only: sheet(f'{tempfile.gettempdir()}/props_only.png', [o for o in objs if o.name in only[0]], 3, (640, 600)); return
    sheet(f'{ROOT}/renders/props.png', objs, 5, views={'lamp': (1, -.45, .15), 'signalPole': (.25, -1, .1), 'container': (.8, -1, .5), 'busStop': (.5, -1, .35), 'fence': (.3, -1, .4)})

def textured(m, path):
    """liga textura × cor de vértice, com alfa (só para os renders)."""
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(path)
    v = next(n for n in nt.nodes if n.type == 'VERTEX_COLOR'); x = nt.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs['Factor'].default_value = 1
    x.clamp_result = False
    nt.links.new(t.outputs['Color'], x.inputs[6]); nt.links.new(v.outputs['Color'], x.inputs[7]); nt.links.new(x.outputs[2], b.inputs['Base Color'])
    nt.links.new(t.outputs['Alpha'], b.inputs['Alpha'])

if __name__ == '__main__': main()
