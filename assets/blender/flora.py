"""Vegetação de MARÉ NEON -> assets/tex/{palm,leaves}.png, assets/glb/flora.glb, assets/renders/flora.png.
Uso: blender -b -t 2 --python-exit-code 1 -P assets/blender/flora.py [-- --no-render --only=a,b]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.dont_write_bytecode = True
from props import *

# ---------- texturas ----------
def mixc(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))

class Flat:
    """malha plana (x,y) com cor por vértice, para render emissivo."""
    def __init__(s): s.v, s.f, s.c = [], [], []
    def poly(s, pts, z, cols):
        n = len(s.v); s.v += [(x, y, z) for x, y in pts]; s.c += cols; s.f.append(list(range(n, n + len(pts))))
    def blade(s, base, ang, L, W, z, col, bend=0., n=9, tip=1.7, stem=0.):
        """folha lanceolada com nervura, duas metades em tons diferentes."""
        x, y = base; a = ang; pts = []
        for i in range(n + 1):
            t = i / n; w = W * .5 * (math.sin(math.pi * min(1, t ** .75)) ** (1 / tip) if 0 < t < 1 else 0) + (stem if i == 0 else 0)
            nx, ny = -math.sin(a), math.cos(a); pts.append((x, y, nx * w, ny * w, t, nx, ny))
            x += math.cos(a) * L / n; y += math.sin(a) * L / n; a += bend / n
        vein = mixc(col, (.75, .85, .35), .35)
        for A, B in zip(pts, pts[1:]):
            for sd, k in ((1, 1.1), (-1, .86)):
                q = [(A[0], A[1]), (B[0], B[1]), (B[0] + B[2] * sd, B[1] + B[3] * sd), (A[0] + A[2] * sd, A[1] + A[3] * sd)]
                sh = [tuple(c * k * (.82 + .3 * P[4]) for c in col) for P in (A, B, B, A)]
                s.poly(q if sd > 0 else q[::-1], z, sh if sd > 0 else sh[::-1])
            h = W * .035
            s.poly([(A[0] - A[5] * h, A[1] - A[6] * h), (B[0] - B[5] * h * (1 - B[4]), B[1] - B[6] * h * (1 - B[4])), (B[0] + B[5] * h * (1 - B[4]), B[1] + B[6] * h * (1 - B[4])), (A[0] + A[5] * h, A[1] + A[6] * h)], z + .0004, [vein] * 4)
        return pts
    def render(s, path, w, h, sx, sy):
        reset(); me = bpy.data.meshes.new('f'); me.from_pydata(s.v, [], s.f); me.update()
        at = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        for i, c in enumerate(s.c): at.data[i].color = (*[srgb_f(v) for v in c], 1)
        m = bpy.data.materials.new('e'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
        o = nt.nodes.new('ShaderNodeOutputMaterial'); e = nt.nodes.new('ShaderNodeEmission'); v = nt.nodes.new('ShaderNodeVertexColor'); v.layer_name = 'Col'
        nt.links.new(v.outputs['Color'], e.inputs['Color']); nt.links.new(e.outputs[0], o.inputs[0]); me.materials.append(m)
        sc = bpy.context.scene; sc.collection.objects.link(bpy.data.objects.new('f', me))
        c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = sx; co = bpy.data.objects.new('c', c); co.location = (0, 0, 5); sc.collection.objects.link(co); sc.camera = co
        sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 24; sc.cycles.use_denoising = False; sc.cycles.transparent_max_bounces = 16
        sc.render.film_transparent = True; sc.view_settings.view_transform = 'Standard'; sc.render.dither_intensity = 0
        sc.render.resolution_x, sc.render.resolution_y = w, h; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
        tmp = tempfile.mkdtemp() + '/t.png'; sc.render.filepath = tmp; bpy.ops.render.render(write_still=True)
        a = read_png(tmp); os.remove(tmp); write_png(path, dilate(a)); print('TEX', path, a.shape, 'coverage %.2f' % (a[..., 3] > .5).mean())

def srgb_f(c): return c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4

def dilate(a):
    """remove pixels quase invisíveis e espalha a cor sob a área transparente."""
    a = a.copy(); a[..., 3][a[..., 3] < .05] = 0
    rgb = a[..., :3].copy(); known = a[..., 3] > .3; mean = rgb[known].mean(0)
    for _ in range(96):
        if known.all(): break
        acc = np.zeros_like(rgb); n = np.zeros(known.shape, np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)):
            k = np.roll(known, (dy, dx), (0, 1)); acc += np.roll(rgb * known[..., None], (dy, dx), (0, 1)); n += k
        new = ~known & (n > 0); rgb[new] = acc[new] / n[new][:, None]; known |= new
    rgb[~known] = mean; a[..., :3] = rgb
    return a

def tex_palm():
    F = Flat(); r = random.Random(7)
    X0, X1 = -.975, .97
    dark, mid, yel = (.17, .36, .10), (.30, .52, .13), (.56, .66, .18)
    N = 46
    for layer in (0, 1):
        for i in range(N):
            t = (i + .5 * layer) / N
            x = X0 + .13 + t * (X1 - X0 - .2)
            prof = min(1, .45 + t * 2.0) * min(1, (1 - t) * 1.9 + .16)
            for sd in (1, -1):
                ang = sd * (1.12 - .62 * t ** 1.4) + r.uniform(-.06, .06)
                L = min(.50, .60 * prof) * r.uniform(.86, 1.08)
                L = min(L, (.482 - .01) / max(.2, abs(math.sin(ang))))
                L = min(L, (X1 + .015 - x) / max(.25, math.cos(ang)))
                col = mixc(dark, mid, r.random()) if layer else mixc(mid, yel, r.random() * (.35 + .6 * t))
                if r.random() < .05: col = mixc(col, (.62, .55, .22), .6)
                F.blade((x + r.uniform(-.008, .008), 0), ang, L, .048 * r.uniform(.85, 1.15) * (1 - .25 * t), .002 * (1 - layer) + r.random() * .001 + i * 1e-5, col, -sd * r.uniform(.05, .28), 8, 2.2)
    F.blade((X1 - .12, 0), 0, .14, .035, .004, mid)
    pts = [(X0 + (X1 - .03 - X0) * i / 24, .022 * (1 - i / 24) ** .7 + .003) for i in range(25)]
    for (xa, wa), (xb, wb) in zip(pts, pts[1:]):
        c0, c1 = (.50, .55, .20), (.66, .68, .30)
        F.poly([(xa, -wa), (xb, -wb), (xb, 0), (xa, 0)], .01, [c0, c0, c1, c1]); F.poly([(xa, 0), (xb, 0), (xb, wb), (xa, wa)], .01, [c1, c1, c0, c0])
    F.render(f'{ROOT}/tex/palm.png', 512, 256, 2, 1)

def tex_leaves():
    F = Flat(); r = random.Random(11)
    greens = [(.19, .38, .12), (.28, .50, .14), (.38, .59, .15), (.50, .66, .18), (.24, .45, .20)]
    def leaf(px, py, ang, L, z, col):
        base = (px - math.cos(ang) * L * .5, py - math.sin(ang) * L * .5)
        # pecíolo até um raminho central
        hub = (base[0] * .45, base[1] * .45)
        dx, dy = base[0] - hub[0], base[1] - hub[1]; d = math.hypot(dx, dy) or 1; nx, ny = -dy / d * .007, dx / d * .007
        c = (.30, .28, .13)
        F.poly([(hub[0] - nx, hub[1] - ny), (base[0] - nx * .6, base[1] - ny * .6), (base[0] + nx * .6, base[1] + ny * .6), (hub[0] + nx, hub[1] + ny)], z - .003, [c] * 4)
        F.blade(base, ang, L, L * r.uniform(.42, .54), z, col, r.uniform(-.35, .35), 10, 1.5)
    def grid(n, span, L, zb, pool):
        for j in range(n):
            for i in range(n):
                if (i in (0, n - 1)) and (j in (0, n - 1)) and r.random() < .5: continue
                px = -span + 2 * span * i / (n - 1) + r.uniform(-.07, .07); py = -span + 2 * span * j / (n - 1) + r.uniform(-.07, .07)
                ang = math.atan2(py, px) + r.uniform(-.9, .9)
                l = L * r.uniform(.8, 1.15)
                # mantém a folha inteira dentro do quadrado
                ex, ey = abs(math.cos(ang)) * l * .5 + abs(math.sin(ang)) * l * .27, abs(math.sin(ang)) * l * .5 + abs(math.cos(ang)) * l * .27
                px = max(-.975 + ex, min(.975 - ex, px)); py = max(-.975 + ey, min(.975 - ey, py))
                col = r.choice(pool); col = tuple(v * r.uniform(.9, 1.1) for v in col)
                leaf(px, py, ang, l, zb + r.random() * .1, col)
    grid(5, .62, .56, 0, [(.13, .28, .10), (.18, .36, .12), (.16, .32, .15)])
    grid(6, .76, .44, .2, greens)
    for k in range(4):
        leaf(r.uniform(-.3, .3), r.uniform(-.3, .3), r.uniform(0, 6.28), .46, .4 + k * .01, greens[3])
    F.render(f'{ROOT}/tex/leaves.png', 512, 512, 2, 2)

# ---------- palmeiras ----------
def frond(C, origin, az, e0, drop, L, W, n, col, rnd, centre, dead=False):
    d0 = Vector((math.cos(az), math.sin(az), 0)); side = Vector((-math.sin(az), math.cos(az), 0))
    pts = [Vector(origin)]; dirs = []
    for i in range(n):
        t = (i + .5) / n; e = e0 - drop * t ** 1.25
        d = d0 * math.cos(e) + Vector((0, 0, math.sin(e))); dirs.append(d); pts.append(pts[-1] + d * (L / n))
    roll = rnd.uniform(-.3, .3)
    V, UV, COL, N = [], [], [], []
    for i, p in enumerate(pts):
        t = i / n; d = dirs[min(i, n - 1)]; s = Matrix.Rotation(roll * t, 3, d) @ side; up = s.cross(d).normalized()
        if up.z < 0 and e0 - drop * t ** 1.25 > -1.45: up = -up
        hw = W / 2 * (1 if i < n else .7); fold = .28 + .35 * t
        for k, v in ((-1, 0), (0, .5), (1, 1)):
            q = p + s * (k * hw * math.cos(fold)) - up * (abs(k) * hw * math.sin(fold))
            V.append(q); UV.append((t, v))
            g = (.62 + .5 * t) * (1.08 if k else .9)
            COL.append(tuple(c * g for c in col))
            N.append((q - Vector(centre)).normalized() * .7 + Vector((0, 0, .75)) + s * k * .25)
    F = []
    for i in range(n):
        a = i * 3; F += [(a, a + 3, a + 4, a + 1), (a + 1, a + 4, a + 5, a + 2)]
    C.add('palm', V, F, UV, COL, N)

def ico(p, mat, c, s, color, sub=1, rot=None):
    fs = p.add(lambda t: bmesh.ops.create_icosphere(t, subdivisions=sub, radius=1), mat, color, Matrix.Translation(c) @ (rot or Matrix()) @ Matrix.Diagonal((*s, 1)), None, True)
    return fs

def palm(name, H, bend, seed, nfr, flen, r0):
    p = Part(); rnd = random.Random(seed); C = Cards(p)
    th = H - flen * .73
    path = lambda t: Vector((bend * t ** 1.9, bend * .12 * math.sin(t * math.pi), th * t))
    n = 13; pts, rad = [], []
    for i in range(n):
        t0, t1 = i / n, (i + .86) / n
        base = r0 * (1 - .36 * t0) + (r0 * .75 * max(0, 1 - t0 * 9))
        pts += [path(t0), path(t1)]; rad += [base * .9, base * 1.13]
    pts.append(path(1)); rad.append(r0 * .62)
    fs = p.tube('bark', pts, rad, 7, 0xcbb89c, False)
    for f in fs:
        z = f.calc_center_median().z; k = (.82 + .3 * ((int(z / th * n * 2) % 2))) * (.85 + rnd.random() * .25)
        for l in f.loops: c = l[p.col]; l[p.col] = (c[0] * k, c[1] * k, c[2] * k, 1)
    top = path(1); tang = (path(1) - path(.93)).normalized()
    m = Matrix.Translation(top - tang * .1) @ tang.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    g = r0 / .24
    p.lathe('paint', [(.14 * g, 0), (.27 * g, .18), (.22 * g, .55), (.13 * g, 1.0), (.04, 1.25)], 8, 0x7f9a45, m)
    crown = top + tang * .85
    centre = crown - Vector((0, 0, .9))
    for i in range(nfr):
        q = i / (nfr - 1)  # 0 = folha nova (em pé), 1 = velha (caída)
        az = i * 2.39996 + rnd.uniform(-.15, .15)
        e0 = 1.30 - 1.25 * q + rnd.uniform(-.1, .1); drop = 1.45 + .35 * math.sin(q * 3) + rnd.uniform(-.15, .15)
        col = mixc((.95, .98, .72), (.74, .82, .66), q); col = tuple(v * rnd.uniform(.9, 1.1) for v in col)
        o = crown + Vector((math.cos(az), math.sin(az), 0)) * .1 * g - tang * (.35 * q)
        frond(C, o, az, e0, drop, flen * (.72 + .28 * math.sin(math.pi * min(.95, q * .8 + .15))) * rnd.uniform(.92, 1.08), flen * .44, 6, col, rnd, centre)
    for i in range(3):
        az = i * 2.2 + seed
        frond(C, crown - tang * .75, az, -.75 - rnd.random() * .25, .75, flen * .72, flen * .26, 4, (1, .46, .22), rnd, centre, True)
    for i in range(6):
        a = i * 1.13 + seed; rr = (.24 + .05 * (i % 2)) * g
        c = top + Vector((math.cos(a) * rr, math.sin(a) * rr, .02 - .2 * (i % 3) * .5))
        ico(p, 'paint', c, (.14, .14, .17), (0x7a8a2c, 0x8a6a2a, 0x6f8430)[i % 3])
    return finish(p, name, sa=40, ao=.6, dist=.8, cards=C)

# ---------- árvores ----------
def branch(p, a, b, r0, r1, seg, lift, color, rnd, cap=False):
    a, b = Vector(a), Vector(b); m = a.lerp(b, .5) + Vector((rnd.uniform(-.1, .1), rnd.uniform(-.1, .1), lift)) * (b - a).length
    p.tube('bark', [a, m, b], [r0, (r0 + r1) * .52, r1], seg, color, cap)
    return m

def tree(name, seed, H, rad, csize, ncards, pink=0., tall=False):
    p = Part(); rnd = random.Random(seed); C = Cards(p); bark = 0xb29c84
    if tall: cz, rz, fork = H * .66, H * .31, H * .30
    else: cz, rz, fork = H * .71, H * .25, H * .34
    centre = Vector((0, 0, cz - rz * .35))
    r0 = .045 * H * (.85 if tall else 1)
    lean = Vector((rnd.uniform(-.18, .18), rnd.uniform(-.18, .18), 0))
    top = lean + Vector((0, 0, fork))
    p.tube('bark', [(0, 0, 0), (0, 0, .25), top * .62, top], [r0 * 1.6, r0 * 1.02, r0 * .86, r0 * .76], 7, bark, False)
    tips = []
    def limb(start, az, el, reach, r):
        d = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)))
        end = start + d * reach
        branch(p, start, end, r, r * .5, 5, .12, bark, rnd)
        for j in range(3):
            aj = az + (j - 1) * .95 + rnd.uniform(-.25, .25); ej = min(1.3, el + rnd.uniform(-.25, .45) + (.35 if j == 1 else 0))
            dj = Vector((math.cos(aj) * math.cos(ej), math.sin(aj) * math.cos(ej), math.sin(ej)))
            e2 = end + dj * reach * rnd.uniform(.55, .75)
            s = start.lerp(end, .72 if j != 1 else 1.0)
            branch(p, s, e2, r * .42, r * .2, 4, .08, bark, rnd)
            for k in (-1, 1):
                ak = aj + k * .8; e3 = e2 + Vector((math.cos(ak) * .5, math.sin(ak) * .5, rnd.uniform(.15, .55))) * reach * .42
                rod(p, 'bark', s.lerp(e2, .7), e3, r * .15, bark, 3, False, r * .06)
                tips.append(e3)
    if tall:
        lead = Vector((lean.x * 1.3, lean.y * 1.3, H * .74))
        branch(p, top, lead, r0 * .72, r0 * .25, 6, .0, bark, rnd)
        for i in range(5):
            t = i / 4; s = top.lerp(lead, t * .8)
            limb(s, i * 2.39996 + seed, .25 + .45 * t, rad * (.62 - .22 * t), r0 * (.42 - .18 * t))
        tips += [lead + Vector((0, 0, .5))]
    else:
        for i in range(4):
            az = i * TAU / 4 + rnd.uniform(-.35, .35) + seed
            limb(top - Vector((0, 0, rnd.random() * fork * .12)), az, .42 + rnd.random() * .3 + (.35 if i == 3 else 0), rad * .6, r0 * .5)
        crest = Vector((lean.x, lean.y, cz + rz * .55))
        branch(p, top, crest, r0 * .55, r0 * .18, 5, .0, bark, rnd)
        tips += [crest]
    spots = []
    def card(c, size):
        rel = Vector(((c.x) / rad, (c.y) / rad, (c.z - cz) / rz)); q = min(1, rel.length); up = max(-1, min(1, rel.z))
        k = .52 + .42 * q + .2 * up + rnd.uniform(-.08, .08)
        col = (k * rnd.uniform(.92, 1.1), k, k * rnd.uniform(.8, 1.0))
        if pink and q > .55 and up > -.35 and rnd.random() < pink: col = (min(1, k), .5 * k, .8 * k)
        nrm = (c - centre).normalized() + Vector((rnd.uniform(-.8, .8), rnd.uniform(-.8, .8), rnd.uniform(-.35, .6)))
        C.cluster(c, nrm, size, col, centre, rnd, up=.6); spots.append(c)
    per = max(1, (ncards - 28) // len(tips)); made = 0
    for t in tips:
        for j in range(per):
            o = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-.8, .8))) * csize * .45
            card(t + (o if j else Vector((0, 0, .1))), csize * rnd.uniform(.82, 1.18)); made += 1
    while made < ncards:  # preenchimento do miolo
        a = rnd.uniform(0, TAU); u = rnd.uniform(.05, .97); s = math.sqrt(1 - u * u) * rnd.uniform(.35, .8)
        card(Vector((math.cos(a) * s * rad, math.sin(a) * s * rad, cz + u * rz * .8)), csize * 1.15); made += 1
    if pink:  # cachos de flores (geometria): o rosa vivo não sai só tingindo a textura verde
        outer = sorted(spots, key=lambda c: -((c.x / rad) ** 2 + (c.y / rad) ** 2 + (c.z - cz) / rz))[:60]
        for i in range(18):
            c0 = outer[(i * 7) % len(outer)]; n = (c0 - centre).normalized(); c = c0 + n * csize * .32; e = n.orthogonal().normalized(); f_ = n.cross(e)
            for j in range(4):
                o = c + e * rnd.uniform(-.24, .24) + f_ * rnd.uniform(-.24, .24) + n * rnd.uniform(0, .14); r_ = rnd.uniform(.085, .125); q = rnd.random() * TAU
                ngon(p, 'paint', [o + (e * math.cos(q + k * TAU / 5) + f_ * math.sin(q + k * TAU / 5)) * r_ for k in range(5)], (0xf0589a, 0xff85b8, 0xd93d86)[(i + j) % 3])
    return finish(p, name, sa=50, ao=.55, dist=.8, cards=C)

# ---------- plantas baixas ----------
def bush():
    p = Part(); rnd = random.Random(21); C = Cards(p); centre = Vector((0, 0, .2))
    for i in range(36):
        u = (i + .5) / 36; a = i * 2.39996; rr = math.sqrt(1 - (u * .9) ** 2) * rnd.uniform(.75, 1)
        c = Vector((math.cos(a) * rr * .52, math.sin(a) * rr * .52, .2 + u * .5 + rnd.uniform(-.05, .05)))
        k = .55 + .6 * u + rnd.uniform(-.08, .08)
        C.cluster(c, c - centre + Vector((0, 0, .2)), rnd.uniform(.4, .52), (k, k, k * .85), centre, rnd)
    return finish(p, 'bush', cards=C)

def flower():
    p = Part(); rnd = random.Random(9); C = Cards(p); centre = Vector((0, 0, -.1))
    for i in range(12):
        a = i * 2.39996; rr = .42 * math.sqrt((i + .5) / 12)
        c = Vector((math.cos(a) * rr, math.sin(a) * rr, .14 + (.42 - rr) * .25))
        k = .7 + rnd.random() * .35
        C.cluster(c, c - centre, rnd.uniform(.3, .4), (k, k, k * .8), centre, rnd)
    cols = (0xf0468c, 0xffb12e, 0xf7f0f4, 0xe8473c)
    for i in range(14):
        a = i * 2.39996 + .7; rr = .47 * math.sqrt((i + .5) / 14)
        c = Vector((math.cos(a) * rr, math.sin(a) * rr, .27 + (.45 - rr) * .22 + rnd.uniform(-.02, .04)))
        col = cols[(i * 7 // 3) % 4]
        V = [c - Vector((0, 0, .012))]
        for k in range(5):
            q = k * TAU / 5 + i; V.append(c + Vector((math.cos(q) * .062, math.sin(q) * .062, .022)))
        fs = p.poly('paint', V, [(0, 1 + k, 1 + (k + 1) % 5) for k in range(5)], col)
        for f in fs:
            for l in f.loops:
                if (l.vert.co - (V[0])).length < .01: l[p.col] = (*srgb(0xf2c830), 1)
    return finish(p, 'flower', ao=.35, dist=.3, cards=C)

def strip(C, pts, side, widths, col, mat='palm', u=None, base=.6):
    """fita texturizada (dupla face) ao longo de pts."""
    n = len(pts) - 1; V, UV, COL, N = [], [], [], []
    for i, (pt, w) in enumerate(zip(pts, widths)):
        t = i / n
        for k, v in ((-1, 0), (1, 1)):
            q = Vector(pt) + Vector(side) * k * w / 2; V.append(q); UV.append((t if u is None else u[i], v))
            COL.append(tuple(c * (base + (1.15 - base) * t) for c in col)); N.append(Vector((q.x * .15, q.y * .6, 1)))
    C.add(mat, V, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(n)], UV, COL, N)

def crop():
    p = Part(); rnd = random.Random(14); C = Cards(p)
    for i in range(8):
        x = -1.97 + i * .563 + rnd.uniform(-.08, .08)
        for j in range(5):
            a = j * 2.39996 + i + rnd.uniform(-.3, .3); d = Vector((math.cos(a), math.sin(a), 0))
            L = rnd.uniform(.35, .6); h = rnd.uniform(1.2, 1.75) if j < 4 else 1.85
            o = Vector((x, rnd.uniform(-.08, .08), 0))
            pts = [o, o + d * L * .45 + Vector((0, 0, h)), o + d * L * 1.3 + Vector((0, 0, h * (.82 if j < 4 else 1.05)))]
            side = Vector((-d.y, d.x, .1))
            col = mixc((1.35, 1.2, .55), (1.0, 1.15, .6), rnd.random())
            strip(C, pts, side, [.07, .44, .16], col, base=.65)
    return finish(p, 'crop', cards=C, ao=0.001)

def agave():
    p = Part(); rnd = random.Random(31)
    green = (0x6f9a80, 0x7faa88, 0x5f8a6e)
    for i in range(20):
        q = i / 19; a = i * 2.39996; el = .18 + 1.15 * q + rnd.uniform(-.08, .08)
        d = Vector((math.cos(a) * math.cos(el), math.sin(a) * math.cos(el), math.sin(el)))
        s = Vector((-math.sin(a), math.cos(a), 0)); up = s.cross(d).normalized()
        if up.z < 0: up = -up
        L = (.82 - .3 * q) * rnd.uniform(.88, 1.1); W = .19 - .06 * q
        o = Vector((math.cos(a), math.sin(a), 0)) * .08 + Vector((0, 0, .08 + .08 * q))
        m = o + d * L * .5 + Vector((0, 0, -.02)); tip = o + d * L + Vector((0, 0, L * .12))
        V = [o - s * W * .32 + up * .03, o + s * W * .32 + up * .03, o - up * .05, m - s * W * .5 + up * .035, m + s * W * .5 + up * .035, m - up * .035, tip]
        F = [(0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5), (3, 4, 6), (4, 5, 6), (5, 3, 6)]
        fs = p.poly('paint', V, F, green[i % 3], smooth=True)
        for f in fs:
            for l in f.loops:
                z = (l.vert.co - tip).length
                if z < .02: l[p.col] = (*srgb(0x4a3020), 1)
                elif (l.vert.co - o).length < .15: l[p.col] = (*shade(green[i % 3], .55), 1)
    return finish(p, 'agave', sa=40, ao=.6, dist=.3, weighted=False)

def grassTuft():
    p = Part(); rnd = random.Random(41); C = Cards(p)
    for j in range(6):
        a = j * 2.39996; d = Vector((math.cos(a), math.sin(a), 0)); h = rnd.uniform(.28, .46); L = rnd.uniform(.24, .4)
        o = d * .03
        strip(C, [o, o + d * L * .4 + Vector((0, 0, h)), o + d * L + Vector((0, 0, h * .7))], (-d.y, d.x, 0), [.06, .13, .05], (1.2, 1.15, .65), base=.55)
    return finish(p, 'grassTuft', cards=C, ao=0.001)

BUDGET = dict(palmA=1100, palmB=1100, palmC=1100, treeA=1300, treeB=1300, treeC=1300, bush=160, flower=120, crop=160, agave=200, grassTuft=24)

def main():
    only = [a[7:].split(',') for a in sys.argv if a.startswith('--only=')]
    if '--no-tex' not in sys.argv: tex_palm(); tex_leaves()
    reset()
    objs = [palm('palmA', 8.5, 1.1, 1, 18, 3.7, .24), palm('palmB', 6.2, -.7, 2, 17, 3.0, .22), palm('palmC', 11.5, 2.4, 3, 19, 4.0, .27),
            tree('treeA', 4, 7.5, 3.1, 1.35, 156), tree('treeB', 5, 5.6, 2.35, 1.05, 150, pink=.55), tree('treeC', 6, 10, 3.5, 1.5, 150, tall=True),
            bush(), flower(), crop(), agave(), grassTuft()]
    export(objs, 'flora', blend=False); check(objs, BUDGET)
    if '--no-render' in sys.argv: return
    for n in ('palm', 'leaves'):
        m = bpy.data.materials[n]; textured(m, f'{ROOT}/tex/{n}.png'); m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .7
    bpy.context.scene.cycles.transparent_max_bounces = 32
    for o in objs:
        lo, hi = bounds(o); print('SIZE', o.name, [round(v, 2) for v in lo], [round(v, 2) for v in hi])
    views = {o.name: (.15, -1, .22) for o in objs[:6]}
    for n in ('bush', 'flower', 'agave', 'grassTuft'): views[n] = (.5, -1, .7)
    views['crop'] = (.35, -1, .35)
    kw = dict(views=views, samples=24)
    if only: sheet(f'{tempfile.gettempdir()}/flora_only.png', [o for o in objs if o.name in only[0]], len(only[0]), (640, 700), **kw); return
    sheet(f'{ROOT}/renders/flora.png', objs, 4, (600, 640), **kw)

if __name__ == '__main__': main()
