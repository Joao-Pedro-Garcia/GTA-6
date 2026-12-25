"""Fachadas: modela cada módulo em 3D (4 vãos × 4 andares, 12,8 m) e renderiza cor, normal, rugosidade/metal e emissão em projeção ortográfica.
Saída: assets/tex/fac_<nome>_{c,n,o,e}.png"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from mn import *; import numpy as np
SIZE = int(os.environ.get('SIZE', 1024))
def mat(name, col, rough=.8, metal=0, emit=None):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True; m['c'] = col if not isinstance(col, int) else srgb(col); m['r'] = rough; m['m'] = metal; m['e'] = emit or (0, 0, 0); return m
class Fac:
    def __init__(s, W, H, seed, smooth=0): s.W, s.H, s.r, s.n = W, H, random.Random(seed), smooth; reset(); s.bms = {}; s.holes = []
    def box(s, m, x, y, z, w, d, h, bevel=.012):  # y: profundidade do centro (negativo = para fora)
        # repete nas bordas para ladrilhar
        for ox in (-s.W, 0, s.W):
            for oz in (-s.H, 0, s.H):
                X, Z = x + ox, z + oz
                if X + w / 2 < -.6 or X - w / 2 > s.W + .6 or Z + h < -.6 or Z > s.H + .6: continue
                b = s.bms.setdefault(m.name, bmesh.new()); t = bmesh.new(); bmesh.ops.create_cube(t, size=1, matrix=Matrix.Diagonal((w, d, h, 1)))
                if bevel: bmesh.ops.bevel(t, geom=t.edges[:], offset=min(bevel, w * .4, d * .4, h * .4), segments=2, affect='EDGES', profile=.5)
                bmesh.ops.translate(t, verts=t.verts[:], vec=(X, y, Z + h / 2)); me = bpy.data.meshes.new('x'); t.to_mesh(me); t.free(); b.from_mesh(me); bpy.data.meshes.remove(me)
    def add(s, m, fn, copies=True):
        """malha livre repetida nas bordas"""
        t = bmesh.new(); fn(t); me = bpy.data.meshes.new('x'); t.to_mesh(me); t.free(); b = s.bms.setdefault(m.name, bmesh.new())
        for ox in ((-s.W, 0, s.W) if copies else (0,)):
            for oz in ((-s.H, 0, s.H) if copies else (0,)): n = len(b.verts); b.from_mesh(me); b.verts.ensure_lookup_table(); bmesh.ops.translate(b, verts=b.verts[n:], vec=(ox, 0, oz))
        bpy.data.meshes.remove(me)
    def ell(s, m, x, y, z, a, b, c, rot=0): s.add(m, lambda t: bmesh.ops.create_uvsphere(t, u_segments=20, v_segments=14, radius=1, matrix=Matrix.Translation((x, y, z)) @ Matrix.Rotation(rot, 4, 'Y') @ Matrix.Diagonal((a, b, c, 1))), False)
    def wall(s, m, y0, th=.5):
        """parede com vãos: grade de células sem as aberturas registradas"""
        X = sorted({0, s.W, *[q for a, b, w, h in s.holes for q in (a, a + w)]}); Z = sorted({0, s.H, *[q for a, b, w, h in s.holes for q in (b, b + h)]})
        for x0, x1 in zip(X, X[1:]):
            for z0, z1 in zip(Z, Z[1:]):
                cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
                if x1 - x0 > .001 and z1 - z0 > .001 and not any(a < cx < a + w and b < cz < b + h for a, b, w, h in s.holes): s.box(m, cx, y0 + th / 2, z0, x1 - x0, th, z1 - z0, 0)
    def window(s, x, z, w, h, depth=.16, lit=.3, glass=0x35505c, curtain=True):
        s.holes.append((x, z, w, h)); r = s.r; k = r.random(); on = k < lit; g = mat(f'g{glass}{r.randint(0, 5)}', tuple(c * r.uniform(.86, 1.14) for c in srgb(glass)), .07, .55); s.box(g, x + w / 2, depth, z, w, .02, h, 0)
        if on:
            warm = r.choice([0xffd9a0, 0xffc98a, 0xfff0cf, 0xcfe6ff, 0xffb870]); s.box(mat(f'lit{warm}', glass, .07, .4, tuple(c * .85 for c in srgb(warm))), x + w / 2, depth - .012, z + h * .05, w * .98, .01, h * .9, 0)
            if r.random() < .6: s.box(mat(f'sil{glass}', tuple(c * .6 for c in srgb(glass)), .2), x + w * r.uniform(.2, .8), depth - .02, z, w * .16, .008, h * r.uniform(.3, .55), 0)
        if curtain and r.random() < .55:
            c = mat(f'cur{r.randint(0, 4)}', r.choice([0xd8cfc0, 0xc8b8a8, 0xe0dcd4, 0xb0a8a0]), .9, 0, (.16, .11, .06) if on else None)
            if r.random() < .5: s.box(c, x + w / 2, depth - .025, z + h * (1 - r.uniform(.2, .7)), w, .01, h * .7, 0)
            else:
                for sd in (.12, .88): s.box(c, x + w * sd, depth - .025, z, w * .24, .012, h, 0)
    def frame(s, x, z, w, h, m, t=.06, y=.1, d=.1, bars=(1, 1)):
        for zz in (z - t / 2, z + h - t / 2): s.box(m, x + w / 2, y, zz, w + t, d, t)
        for xx in (x, x + w): s.box(m, xx, y, z, t, d, h)
        for i in range(1, bars[0]): s.box(m, x + w * i / bars[0], y + .02, z, t * .7, d * .7, h)
        for i in range(1, bars[1]): s.box(m, x + w / 2, y + .02, z + h * i / bars[1], w, d * .7, t * .7)
    def out(s, name, pre='fac', tint=None):
        for n, b in s.bms.items():
            me = bpy.data.meshes.new(n); b.to_mesh(me); b.free(); me.materials.append(bpy.data.materials[n]); bpy.context.scene.collection.objects.link(bpy.data.objects.new(n, me))
        sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = False
        for o_ in bpy.data.meshes: o_.polygons.foreach_set('use_smooth', [s.n == 1] * len(o_.polygons))
        sc.render.resolution_x = SIZE; sc.render.resolution_y = int(SIZE * s.H / s.W); sc.view_settings.view_transform = 'Raw'; sc.display_settings.display_device = 'sRGB'; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_depth = '32'; sc.cycles.pixel_filter_type = 'BLACKMAN_HARRIS'
        c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = max(s.W, s.H); co = bpy.data.objects.new('c', c); co.location = (s.W / 2, -20, s.H / 2); co.rotation_euler = (math.pi / 2, 0, 0); sc.collection.objects.link(co); sc.camera = co; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0, 0, 0, 1)
        P = {}
        for mode in ('c', 'n', 'o', 'e', 'ao'):
            for m in bpy.data.materials:
                nt = m.node_tree; nt.nodes.clear(); o = nt.nodes.new('ShaderNodeOutputMaterial'); e = nt.nodes.new('ShaderNodeEmission'); nt.links.new(e.outputs[0], o.inputs[0])
                if mode == 'n': g = nt.nodes.new('ShaderNodeNewGeometry'); nt.links.new(g.outputs['Normal'], e.inputs[0])
                elif mode == 'ao': a = nt.nodes.new('ShaderNodeAmbientOcclusion'); a.samples = 16; a.inputs['Distance'].default_value = .8; nt.links.new(a.outputs['AO'], e.inputs[0])
                else: v = {'c': m['c'], 'o': (1, m['r'], m['m']), 'e': m['e']}[mode]; e.inputs[0].default_value = (*v, 1)
            sc.cycles.samples = 12 if mode == 'ao' else 6 if pre == 'sur' else 12; f = f'/tmp/{pre}_{name}_{mode}.exr'; sc.render.filepath = f; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(f); im.colorspace_settings.name = 'Non-Color'; a = np.empty(len(im.pixels), np.float32); im.pixels.foreach_get(a); P[mode] = a.reshape(im.size[1], im.size[0], 4)[..., :3].copy(); bpy.data.images.remove(im); os.remove(f)
        h, wd = P['c'].shape[:2]; rng = np.random.default_rng(3); ao = P['ao'].mean(2, keepdims=True)
        def noise(f):  # ruído periódico suave
            q = rng.random((f, f)); yy = np.linspace(0, f, h, endpoint=False); xx = np.linspace(0, f, wd, endpoint=False); y0 = yy.astype(int); x0 = xx.astype(int); ty = (yy - y0)[:, None]; tx = (xx - x0)[None]; ty = ty * ty * (3 - 2 * ty); tx = tx * tx * (3 - 2 * tx); A = q[np.ix_(y0, x0)]; B = q[np.ix_(y0, (x0 + 1) % f)]; C = q[np.ix_((y0 + 1) % f, x0)]; D = q[np.ix_((y0 + 1) % f, (x0 + 1) % f)]; return (A * (1 - tx) + B * tx) * (1 - ty) + (C * (1 - tx) + D * tx) * ty
        rough = P['o'][..., 1:2]; dirt = (noise(6) * .5 + noise(17) * .3 + noise(61) * .2)[..., None]; fine = rng.random((h, wd, 1)); wall = np.clip((rough - .3) * 3, 0, 1); lin = P['c'] * (.42 + .58 * ao) * (1 + wall * ((dirt - .5) * .34 + (fine - .5) * .09))
        sr = np.where(lin <= .0031308, lin * 12.92, 1.055 * np.clip(lin, 0, 1) ** (1 / 2.4) - .055); n = P['n']; N = np.stack([n[..., 0], n[..., 2], -n[..., 1]], -1); N[..., :2] += wall * (rng.random((h, wd, 2)) - .5) * .1; N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-6
        E = np.clip(P['e'], 0, 1) * (.6 + .4 * ao); E = np.where(E <= .0031308, E * 12.92, 1.055 * E ** (1 / 2.4) - .055); O = np.concatenate([ao, np.clip(rough + wall * (dirt - .5) * .2, .04, 1), P['o'][..., 2:3]], 2)
        if tint: sr = tint(sr, noise, rng); 
        for k, v in (('c', sr), ('n', N * .5 + .5), ('o', O), ('e', E)):
            im = bpy.data.images.new(k, wd, h); im.colorspace_settings.name = 'Non-Color'; px = np.ones((h, wd, 4), np.float32); px[..., :3] = np.clip(v, 0, 1); im.pixels.foreach_set(px.ravel()); im.filepath_raw = f'{ROOT}/tex/{pre}_{name}_{k}.png'; im.file_format = 'PNG'; im.save()
        bpy.ops.wm.save_as_mainfile(filepath=f'{ROOT}/blend/{pre}_{name}.blend', compress=True); print('FAC', name, wd, h)
B = 3.2
def office():
    f = Fac(12.8, 12.8, 1); w = mat('wall', 0xe4ded2, .88); w2 = mat('w2', 0xcfc6b6, .85); fr = mat('fr', 0x4a5055, .4, .6)
    for j in range(4):
        z = j * B; f.box(w2, 6.4, .02, z + 2.86, 12.8, .5, .3, .03); f.box(w, 6.4, -.1, z + 3.02, 12.8, .3, .08)
        for i in range(4):
            x = i * B; f.box(w, x, -.12, z, .42, .62, B, .04); f.box(w2, x + 1.6, .1, z, 2.8, .22, .72, .03); f.box(w, x + 1.6, -.06, z + .7, 2.86, .34, .1, .03)
            for k in (0, 1): f.window(x + .24 + k * 1.38, z + .82, 1.34, 2.02, .19, .32); f.frame(x + .24 + k * 1.38, z + .82, 1.34, 2.02, fr, .05, .13, .08, (1, 2) if (i + j) % 3 else (2, 1))
            if f.r.random() < .28: f.box(mat('ac', 0xd8dad8, .6), x + 1.5, -.24, z + .16, .86, .42, .5, .03); [f.box(mat('acg', 0x4a4e50, .5), x + 1.5, -.46, z + .22 + q * .07, .7, .02, .03, 0) for q in range(6)]
    f.wall(w, .05); f.out('office')
def glass():
    f = Fac(12.8, 12.8, 2); fr = mat('fr', 0xb8c2c8, .3, .85); sp = mat('sp', 0x5a6a73, .18, .75); f.box(sp, 6.4, .5, 0, 12.8, .6, 12.8, 0)
    for j in range(4):
        z = j * B; f.box(sp, 6.4, .14, z, 12.8, .06, .7, 0); f.box(fr, 6.4, .04, z + .68, 12.8, .2, .07); f.box(fr, 6.4, .04, z - .035, 12.8, .2, .07); f.box(fr, 6.4, -.1, z + .7, 12.8, .32, .05, .01)
        for i in range(8): f.window(i * 1.6 + .04, z + .74, 1.52, 2.42, .13, .3, 0x4b6670, False); f.box(fr, i * 1.6, -.02, z, .075, .34 if i % 2 == 0 else .2, B, .012)
        for i in range(8):
            if f.r.random() < .16: f.box(fr, i * 1.6 + .8, .06, z + 2.2, 1.5, .06, .05)
    f.out('glass')
def deco():
    f = Fac(12.8, 12.8, 3); w = mat('wall', 0xf5efe6, .9); w2 = mat('w2', 0xffffff, .82); fr = mat('fr', 0xf4f4ef, .5)
    for j in range(4):
        z = j * B; [f.box(w2, 6.4, .14 - q * .02, z + 2.72 + q * .13, 12.8, .16 + q * .04, .075, .03) for q in range(3)]
        for i in range(4):
            x = i * B
            if i % 2 == 0: f.window(x + .3, z + .95, 2.6, 1.5, .33, .36, 0x3f7a7e); f.frame(x + .3, z + .95, 2.6, 1.5, fr, .06, .26, .1, (3, 1)); f.box(w2, x + 1.6, -.02, z + 2.5, 3.0, .56, .1, .045); f.box(w2, x + 1.6, .1, z + .84, 2.8, .3, .09, .03); [f.box(w2, x + 1.6, .16, z + .3 + q * .18, 2.6, .12, .05, .02) for q in range(3)]
            else: f.window(x + .75, z + .12, 1.7, 2.35, .33, .36, 0x3f7a7e); f.frame(x + .75, z + .12, 1.7, 2.35, fr, .07, .26, .1, (2, 1)); f.box(w2, x + 1.6, -.02, z + 2.5, 2.1, .5, .1, .045); [f.box(w2, x + q, .08, z, .16, .3, 2.62, .05) for q in (.42, 2.78)]
            f.box(w, x, .14, z, .22, .2, 2.7, .06)
    f.wall(w, .17); f.out('deco')
def brick():
    f = Fac(12.8, 12.8, 4); mo = mat('mortar', 0xb8aa9a, .95); st = mat('stone', 0xe4dacb, .85); fr = mat('fr', 0xf0ece4, .55); bs = [mat(f'b{i}', c, .92) for i, c in enumerate((0xb9785c, 0xa8664c, 0xc48a6c, 0x9c5f49, 0xb06e58, 0xcf9a7c))]
    op = [(i * B + .85, j * B + .85, 1.5, 1.75) for i in range(4) for j in range(4)]; bh, bw = .1, .32
    for r_ in range(128):
        for c in range(40):
            x = c * bw + (r_ % 2) * bw / 2; z = r_ * bh; X = x % 12.8
            if any(a - .1 < X + bw / 2 and X + bw / 2 < a + w + .1 and b - .1 < z + bh and z < b + h + .16 for a, b, w, h in op): continue
            f.box(f.r.choice(bs), x + bw / 2, .2 + f.r.uniform(-.008, .008), z + .008, bw - .018, .06, bh - .016, 0)
    for a, b, w, h in op:
        f.window(a, b, w, h, .3, .4); f.frame(a, b, w, h, fr, .08, .24, .1, (2, 2)); f.box(st, a + w / 2, .1, b - .14, w + .4, .34, .14, .03); f.box(st, a + w / 2, .14, b + h, w + .3, .2, .24, .03); f.box(st, a + w / 2, .1, b + h, .22, .26, .3, .02)
        if f.r.random() < .25: f.box(mat('ac', 0xd0d2d0, .6), a + w / 2, -.04, b, .8, .5, .46, .03)
    for j in (0, 2): f.box(st, 6.4, .14, j * B, 12.8, .22, .16, .04)
    f.wall(mo, .215); f.out('brick')
def house():
    f = Fac(12.8, 12.8, 5); w = mat('wall', 0xf1ece4, .86); t = mat('trim', 0xffffff, .7); f.box(w, 6.4, .5, 0, 12.8, .56, 12.8, 0)
    for k in range(64):
        for ox in (0,): 
            bm = f.bms.setdefault('wall', bmesh.new()); z = k * .2; v = [bm.verts.new(p) for p in ((-.5, .17, z), (13.3, .17, z), (13.3, .205, z + .2), (-.5, .205, z + .2), (-.5, .215, z), (13.3, .215, z))]; bm.faces.new(v[:4]); bm.faces.new((v[4], v[5], v[1], v[0]))
    sh = mat('shut', 0x5f8a8a, .75)
    for j in range(4):
        for i in (0, 2):
            x = i * B + .9; z = j * B + .85; f.window(x + .5, z, 1.8, 1.5, .155, .5); f.frame(x + .5, z, 1.8, 1.5, t, .1, .1, .12, (2, 2)); f.box(t, x + 1.4, .06, z - .12, 2.1, .24, .09, .02); f.box(t, x + 1.4, .08, z + 1.55, 2.1, .2, .14, .02)
            for q in (x + .14, x + 2.66): f.box(sh, q, .14, z, .5, .06, 1.5, .015); [f.box(sh, q, .1, z + .1 + s * .115, .4, .035, .06, .01) for s in range(12)]
    f.out('house')
def metal():
    f = Fac(12.8, 12.8, 6); a = [mat(f'm{i}', c, .5, .45) for i, c in enumerate((0xd0d6d8, 0xc4cacc, 0xdadfe0))]; ru = mat('rust', 0x9a5c38, .9)
    for i in range(64):
        for pz in range(4): f.box(a[(i // 5 + pz) % 3], i * .2 + .1, .2, pz * B, .2, .04, B, 0); f.box(a[(i // 5 + pz) % 3], i * .2 + .1, .15, pz * B, .11, .08, B, .035)
    for pz in range(4): f.box(mat('gir', 0x8c9498, .5, .5), 6.4, .11, pz * B, 12.8, .06, .1, .01); [f.box(ru, x * .4 + .1, .085, pz * B + .035, .035, .03, .035, .008) for x in range(32)]
    f.out('metal')
def store():
    f = Fac(16, 4, 7, 0); w = mat('wall', 0x8a8178, .7); fr = mat('fr', 0x2f3336, .4, .6); al = mat('al', 0xc9cdcf, .25, .85); f.box(mat('back', 0x2c2824, .9), 8, 1.1, 0, 16, .1, 4, 0); f.box(w, 8, .06, 3.45, 16, .5, .6, .02); f.box(w, 8, .1, 0, 16, .4, .35, .02); inside = mat('ins', 0x5a4c3e, .8, 0, (.62, .42, .24)); f.box(inside, 8, 1.0, .4, 16, .04, 3.0, 0); r = f.r; goods = [mat(f'go{i}', c, .7, 0, tuple(v * .5 for v in srgb(c))) for i, c in enumerate((0xd8574a, 0xe0a63a, 0x4a9d8e, 0x5b7bb0, 0xd9cfc0, 0xb0507e, 0x7fa05a))]
    for i in range(4):
        x = i * 4; f.box(w, x, .0, 0, .42, .62, 3.6, .03); f.box(mat('lamp', 0xffffff, .4, 0, (1, .85, .6)), x + 2.1, .55, 3.24, 2.6, .12, .05, 0)
        for sh in range(3): f.box(mat('shelf', 0x8a6a48, .7, 0, (.22, .14, .07)), x + 1.15, .72, .75 + sh * .75, 1.6, .3, .05, .01); [f.box(r.choice(goods), x + .45 + q * .15, .7, .8 + sh * .75, r.uniform(.07, .13), .16, r.uniform(.16, .5), .012) for q in range(10)]
        if i % 2 == 0:
            for q_, mx in enumerate((2.62, 3.32)):  # manequins com corpo de verdade
                sk = mat('man', 0xe8dccc, .5, 0, (.4, .32, .22)); X = x + mx; tp = r.choice(goods); bt = mat(f'pant{q_}', (0x2c3444, 0xb8a888)[q_], .8, 0, (.08, .08, .1)); f.ell(sk, X, .7, 2.12, .075, .09, .11); f.ell(sk, X, .7, 1.98, .042, .04, .07); f.ell(tp, X, .7, 1.78, .165, .11, .15); f.ell(tp, X, .7, 1.6, .125, .1, .19); f.ell(tp, X, .7, 1.45, .145, .11, .1); f.ell(bt, X, .7, 1.36, .145, .11, .1)
                for sd in (-1, 1): f.ell(tp, X + sd * .175, .7, 1.76, .05, .055, .13, sd * -.22); f.ell(sk, X + sd * .215, .7, 1.53, .034, .038, .17, sd * -.1); f.ell(sk, X + sd * .225, .68, 1.31, .026, .03, .075); f.ell(bt, X + sd * .072, .7, 1.12, .072, .08, .28, sd * -.03); f.ell(bt if q_ == 0 else sk, X + sd * .08, .7, .74, .05, .055, .28); f.ell(mat('sho', 0x2a2420, .5), X + sd * .085, .66, .47, .05, .09, .045)
                f.box(mat('base', 0x9aa0a4, .3, .6), X, .7, .4, .4, .34, .035, .01)
            f.frame(x + .24, .42, 3.52, 2.98, fr, .08, .14, .14, (2, 1)); f.box(fr, x + 2, .14, 2.66, 3.5, .1, .06)
        else:
            f.frame(x + .24, .42, 1.7, 2.98, fr, .08, .14, .14); f.box(fr, x + 2, .14, 2.66, 3.5, .1, .06); f.frame(x + 2.1, .06, 1.6, 2.6, al, .09, .1, .1, (2, 1)); [f.box(al, x + 2.9 + q, .0, 1.0, .04, .08, .7, .015) for q in (-.12, .12)]; f.box(mat('mat', 0x3a3530, .95), x + 2.9, .1, 0, 1.6, .5, .08, .01)
    # reflexo suave do vidro: placa fina com rugosidade baixa é aplicada no ORM pelo jogo
    f.out('store')
if __name__ == '__main__':
  for n in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['office', 'glass', 'deco', 'brick', 'house', 'metal', 'store']): globals()[n]()
