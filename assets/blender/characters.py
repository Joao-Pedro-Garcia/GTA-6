"""Personagens originais modulares: cabeças, braços, roupas, cabelos e acessórios com o esqueleto do jogo.
Pose de modelagem: braços a 24° (perto do repouso, para o ombro deformar pouco). Col = (região/20, sombra, 0): o jogo pinta cada região conforme o visual."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from mn import *; from mathutils import noise; from mathutils.bvhtree import BVHTree
RG = dict(skin=1, lip=2, hair=3, eyew=4, iris=5, shirt=6, inner=7, pants=8, belt=9, shoes=10, sole=11, vest=12, cap=13, dark=14, bag=15, metal=16)
ANG = math.radians(24); SA, CA = math.sin(ANG), math.cos(ANG)
def arm(d, s=1, y=0): return Vector((s * (.2 + d * SA), y, 1.44 - d * CA))   # ponto ao longo do braço
BONES = dict(hips=((0, 0, .96), None), spine=((0, 0, 1.1), 'hips'), chest=((0, 0, 1.3), 'spine'), neck=((0, 0, 1.5), 'chest'), head=((0, -.01, 1.58), 'neck'), armL=(arm(0), 'chest'), foreL=(arm(.28), 'armL'), handL=(arm(.53), 'foreL'), armR=(arm(0, -1), 'chest'), foreR=(arm(.28, -1), 'armR'), handR=(arm(.53, -1), 'foreR'),
  legL=((.098, 0, .93), 'hips'), shinL=((.105, -.005, .5), 'legL'), footL=((.108, .01, .09), 'shinL'), legR=((-.098, 0, .93), 'hips'), shinR=((-.105, -.005, .5), 'legR'), footR=((-.108, .01, .09), 'shinR'))
TIP = dict(head=(0, -.01, 1.82), handL=arm(.7), handR=arm(.7, -1), footL=(.108, -.15, .03), footR=(-.108, -.15, .03))
NEXT = dict(hips='spine', spine='chest', chest='neck', neck='head', armL='foreL', foreL='handL', armR='foreR', foreR='handR', legL='shinL', shinL='footL', legR='shinR', shinR='footR')
SEG = {b: (Vector(p), Vector(BONES[NEXT[b]][0]) if b in NEXT else Vector(TIP[b])) for b, (p, _) in BONES.items()}
class Blob:
    """união suave de primitivas → voxel remesh"""
    def __init__(s): s.bm = bmesh.new()
    def ell(s, x, f, z, rx, ry, rz, rot=None, seg=20): bmesh.ops.create_uvsphere(s.bm, u_segments=seg, v_segments=seg // 2 + 2, radius=1, matrix=Matrix.Translation((x, -f, z)) @ (Euler(rot).to_matrix().to_4x4() if rot else Matrix()) @ Matrix.Diagonal((rx, ry, rz, 1))); return s
    def cap(s, pts, rad, seg=14, flat=1):
        """tubo com pontas esféricas; pts em (x, f, z) ou Vector já em Blender"""
        P = [p if isinstance(p, Vector) else Vector((p[0], -p[1], p[2])) for p in pts]
        for a, b, r0, r1 in zip(P, P[1:], rad, rad[1:]):
            d = b - a; M = Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Diagonal((1, flat, 1, 1)); bmesh.ops.create_cone(s.bm, cap_ends=True, segments=seg, radius1=r0, radius2=r1, depth=d.length, matrix=M)
        for p, r in zip(P, rad): bmesh.ops.create_uvsphere(s.bm, u_segments=seg, v_segments=8, radius=r, matrix=Matrix.Translation(p) @ Matrix.Diagonal((1, flat if len(P) < 3 else 1, 1, 1)))
        return s
    def mirror(s):
        g = bmesh.ops.duplicate(s.bm, geom=s.bm.verts[:] + s.bm.edges[:] + s.bm.faces[:])['geom']; v = [q for q in g if isinstance(q, bmesh.types.BMVert)]
        for q in v: q.co.x *= -1
        bmesh.ops.reverse_faces(s.bm, faces=[q for q in g if isinstance(q, bmesh.types.BMFace)]); return s
    def done(s, name, voxel=.007, smooth=5, tris_=1200, region='skin', disp=None, color=None, post=None):
        me = bpy.data.meshes.new(name); s.bm.to_mesh(me); s.bm.free(); ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); select(ob)
        m = ob.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel; bpy.ops.object.modifier_apply(modifier='r')
        m = ob.modifiers.new('s', 'SMOOTH'); m.factor = .5; m.iterations = smooth; bpy.ops.object.modifier_apply(modifier='s'); me = ob.data
        if disp:
            nr = [v.normal.copy() for v in me.vertices]
            for v, n in zip(me.vertices, nr): v.co = disp(v.co, n)
        me.update()
        if post: post(ob)
        t = tris(ob)
        if t > tris_: m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = tris_ / t; m.use_symmetry = name in ('head_m', 'head_f'); m.symmetry_axis = 'X'; bpy.ops.object.modifier_apply(modifier='d'); me = ob.data
        finish(ob, region, color); return ob
OUT = []
lerp_ = lambda a, b, t: a + (b - a) * t
def morph(ob, name, fn):
    """deslocamento facial como atributo de vértice (equivale a uma shape key; sobrevive ao GLB)"""
    a = ob.data.attributes.new('_MORPH', 'FLOAT_VECTOR', 'POINT')
    for v in ob.data.vertices: a.data[v.index].vector = fn(v.co)
    ob['morph'] = name
def jaw(c):  # abre a boca: lábio inferior, queixo e mandíbula descem e recuam
    f = -c.y; low = max(0, min(1, (1.6335 - c.z) / .004)); m = low * G(c.x, .055) * max(0, min(1, (f + .01) / .06)) * max(0, min(1, (c.z - 1.555) / .03)); return Vector((0, .004 * m, -.0125 * m))
def finish(ob, region, color=None):
    me = ob.data; bm = bmesh.new(); bm.from_mesh(me); ob.name.startswith('head_') and bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bmesh.ops.triangulate(bm, faces=bm.faces[:]) if ob.name != 'cap_brim' else None; bm.to_mesh(me); bm.free()
    # UV em metros (projeção em cubo) só no tecido; pele, cabelo e metal ficam sem trama
    uv = (me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap')).data; cloth = region in ('shirt', 'inner', 'pants', 'vest', 'cap', 'bag')
    for p in me.polygons:
        n = p.normal; a = max(range(3), key=lambda k: abs(n[k]))
        for li in p.loop_indices: c = me.vertices[me.loops[li].vertex_index].co; uv[li].uv = ((c.y, c.z) if a == 0 else (c.x, c.z) if a == 1 else (c.x, c.y)) if cloth else (0, 0)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.materials.clear(); me.materials.append(material('human')); a = me.color_attributes.get('Col') or me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); me.color_attributes.active_color = a
    for p in me.polygons:
        r = RG[color(p.center) if color else region]
        for li in p.loop_indices: a.data[li].color = (r / 20, 1, 0, 1)
    OUT.append(ob)
G = lambda x, s: math.exp(-(x / s) ** 2)
fold = lambda p, f, a: a * (noise.noise(Vector((p.x * f[0], p.y * f[1], p.z * f[2]))) + .5 * noise.noise(Vector((p.x * f[0] * 2.1 + 5, p.y * f[1] * 2.1, p.z * f[2] * 2.3))))
def head(fem):
    b = Blob(); w = .95 if fem else 1; j = .84 if fem else 1; b.ell(0, -.014, 1.728, .0765 * w, .098, .097, None, 28); b.ell(0, .02, 1.662, .06 * w, .074, .092, None, 24); b.ell(0, .058, 1.603, .03 * j, .03, .024 + (.004 if not fem else 0))
    for s in (1, -1):
        b.ell(s * .037 * j, .014, 1.626, .021, .046, .032); b.ell(s * .036 * w, .044, 1.668, .025, .034, .024); b.ell(s * .0765 * w, -.016, 1.69, .0075, .017, .027, (.15, 0, s * -.3)); b.ell(s * .0105, .0935, 1.662, .0082 * (.88 if fem else 1), .0095, .0072)
    b.cap([(-.042 * w, .066, 1.722), (0, .081, 1.721), (.042 * w, .066, 1.722)], [.013, .014 if not fem else .012, .013]); b.cap([(0, .085, 1.712), (0, .0945, 1.69), (0, .1015, 1.668)], [.0078, .0083, .0105 if not fem else .009]); b.ell(0, .08, 1.634, .028, .013, .016); b.ell(0, .0865, 1.6372, .0195, .0085, .0042); b.ell(0, .0855, 1.6285, .017, .009, .0052 if not fem else .0058)
    b.cap([(0, -.022, 1.44), (0, -.014, 1.53), (0, -.004, 1.61)], [.06 * (.8 if fem else 1), .05 * (.82 if fem else 1), .047 * (.86 if fem else 1)])
    if not fem: b.ell(0, .032, 1.535, .011, .012, .014)
    def disp(p, n):
        f = -p.y; ax = abs(p.x)
        if f > .03:
            f -= .0125 * G(ax - .031, .0145) * G(p.z - 1.7025, .0088); f -= .0045 * G(p.x, .02) * G(p.z - 1.6332, .0016); f -= .003 * G(p.x, .005) * G(p.z - 1.649, .006); f -= .0035 * G(ax - .028, .006) * G(p.z - 1.632, .006); f -= .003 * G(p.x, .022) * G(p.z - 1.614, .006); f -= .0025 * G(ax - .028, .007) * G(p.z - 1.652, .013)
        q = p.copy(); q.y = -f
        if f > .05: q.z += .0062 * G(ax - .02, .009) * G(p.z - 1.633, .009)
        if ax > .073: q.x -= math.copysign(.004 * G(p.z - 1.695, .014) * G(f + .008, .01), p.x)
        return q
    col = lambda c: 'lip' if -c.y > .08 and (c.x / .0205) ** 2 + ((c.z - 1.6328 - 8 * c.x * c.x) / .0088) ** 2 < 1 else 'skin'
    o = b.done('head_f' if fem else 'head_m', .003, 7, 3200, 'skin', disp, col); morph(o, 'talk', jaw)
def eyes():
    p = bmesh.new()
    for s in (1, -1): bmesh.ops.create_uvsphere(p, u_segments=16, v_segments=12, radius=.0122, matrix=Matrix.Translation((s * .031, -.0668, 1.7025)) @ Matrix.Rotation(math.pi / 2, 4, 'X'))
    me = bpy.data.meshes.new('eyes'); p.to_mesh(me); p.free(); ob = bpy.data.objects.new('eyes', me); bpy.context.scene.collection.objects.link(ob)
    def c(q): r = math.hypot(abs(q.x) - .031, q.z - 1.7025); return 'dark' if r < .0027 and q.y < -.07 else 'iris' if r < .0061 and q.y < -.07 else 'eyew'
    finish(ob, 'eyew', c)
    # pálpebra que fecha: casca sobre o globo; _DX/_DY/_DZ guardam o deslocamento da piscada
    p = Part(); V, D, F = [], [], []; nu, nv = 10, 5
    for s in (1, -1):
        b0 = len(V); P = lambda u, el: Vector((s * .031 + math.sin(u) * math.cos(el) * .0131, -.0668 - math.cos(u) * math.cos(el) * .0131, 1.7025 + math.sin(el) * .0131))
        for i in range(nu + 1):
            u = (i / nu - .5) * 2.7
            for j in range(nv + 1): hi = 1.35; a = lerp_(.52 - .12 * abs(u), hi, j / nv); b = lerp_(-.5, hi, j / nv); V.append(P(u, a)); D.append(P(u, b) - P(u, a))
        for i in range(nu):
            for j in range(nv): q = (b0 + i * (nv + 1) + j, b0 + (i + 1) * (nv + 1) + j, b0 + (i + 1) * (nv + 1) + j + 1, b0 + i * (nv + 1) + j + 1); F.append(q if s > 0 else q)
    p.poly('human', V, F, 0xffffff, None, True); o = p.object('lidp', 0); finish(o, 'skin'); morph(o, 'blink', lambda c: D[min(range(len(V)), key=lambda k: (V[k] - c).length_squared)])
    # pálpebras + sobrancelhas
    for nm, h, th in (('brow_m', 0, .0034), ('brow_f', .002, .0022)):
        b = Blob()
        for s in (1, -1): b.cap([(s * .0125, .0895, 1.7205 + h), (s * .029, .0868, 1.7235 + h), (s * .044, .075, 1.7195 + h)], [th, th * 1.05, th * .55], 8)
        b.done(nm, .0018, 1, 260, 'hair')
    for nm, th in (('lid_m', .0022), ('lid_f', .002)):
        b = Blob()
        for s in (1, -1): b.cap([(s * (.031 + math.cos(a) * .0142), .0725 + .0058 * max(0, math.sin(a)) ** .5, 1.7025 + math.sin(a) * .0068) for a in [math.pi * i / 6 for i in range(7)]], [th] * 7, 7)
        b.done(nm, .0015, 1, 420, 'skin' if nm == 'lid_m' else 'skin')
    b = Blob()
    for s in (1, -1): b.cap([(s * (.031 + math.cos(a) * .0145), .0755 + .0052 * math.sin(a), 1.7018 + math.sin(a) * .0062) for a in [math.pi * (i / 6) for i in range(7)]], [.001] * 7, 5)
    b.done('lash', .0011, 0, 240, 'dark')
def arms():
    for full, nm in ((0, 'arms'), (1, 'arms_full')):
        for fem in (0, 1):
            k = .84 if fem else 1; b = Blob(); a0 = 0 if full else .1
            b.cap([arm(d) for d in ((a0, .12, .22, .28, .34, .44, .525))] if not full else [arm(d) for d in (-.012, .07, .15, .22, .28, .34, .44, .525)], [r * k for r in ((.047, .049, .043, .039, .042, .036, .027) if not full else (.046, .054, .049, .043, .039, .042, .036, .027))])
            if not fem: q = arm(.14, 1, -.012); b.ell(q.x, -q.y, q.z, .046, .042, .075, (0, -ANG, 0))
            H = lambda d, y, n=0: arm(d) + Vector((n * CA, -y, n * SA))   # n: para fora; y: frente
            b.ell(*[(q := H(.592, .006)).x, -q.y, q.z], .017, .039 * (.92 if fem else 1), .052, (0, -ANG, 0))
            for i, (y, l) in enumerate(((.031, .066), (.011, .076), (-.009, .07), (-.027, .054))): b.cap([H(.628, y * .9), H(.628 + l * .5, y * 1.02, -.004), H(.628 + l, y * 1.02, -.014)], [.0088 * k ** .5, .0082 * k ** .5, .0068 * k ** .5], 8)
            b.cap([H(.55, .022), H(.588, .052, -.006), H(.622, .064, -.012)], [.013, .0105, .0085], 8); b.mirror(); b.done(nm + ('_f' if fem else '_m'), .0048, 2, 1700, 'skin')
def torso(kind, fem):
    k = 1; b = Blob(); th = {'tee': 0, 'tank': -.004, 'jacket': .012}[kind]; e = lambda x, f, z, a, c, d, *r: b.ell(x, f, z, a + th, c + th, d, *r)
    if fem:
        e(0, -.002, 1.32, .138, .1, .165); e(0, 0, 1.13, .121, .091, .15); e(0, -.003, 1.0, .148, .108, .085); e(0, .002, 1.22, .124, .094, .12); e(0, .002, 1.075, .13, .097, .09); e(0, .055, 1.335, .108, .052, .055); [e(s * .058, .062, 1.335, .058, .05, .055) for s in (1, -1)]; sh, sr, sx = 1.428, .042, .16 if kind != 'tank' else .15
    else: e(0, -.004, 1.33, .163, .112, .165); e(0, 0, 1.13, .147, .104, .16); e(0, 0, 1.0, .152, .112, .08); e(0, .002, 1.21, .15, .108, .13); e(0, .002, 1.07, .147, .108, .1); [e(s * .074, .058, 1.365, .08, .046, .056) for s in (1, -1)]; [e(s * .09, -.06, 1.36, .075, .05, .1) for s in (1, -1)]; sh, sr, sx = 1.432, .05, .178 if kind != 'tank' else .165
    b.cap([(-sx + .008, -.004, sh - .012), (-.075, -.008, sh + .02), (.075, -.008, sh + .02), (sx - .008, -.004, sh - .012)], [sr + th, sr + th * .5, sr + th * .5, sr + th]); [b.cap([(s * .035, -.022, 1.485 if kind != 'tank' else 1.47), (s * .14, -.012, 1.436)], [.03, .03]) for s in (1, -1)]; b.ell(0, -.012, 1.462, .066, .062, .04)
    if kind != 'tank':
        L = .165 if kind == 'tee' else .5; R = (.047, .049, .053) if fem else (.055, .058, .061)
        for s in (1, -1): b.cap([arm(d, s) for d in ((-.01, .08, L) if kind == 'tee' else (-.01, .1, .26, .3, .4, L))], [R[0] - .013 + th, R[1] + th * .8, R[2]] if kind == 'tee' else [R[0] + th * .7, R[1] + th * .4, .05, .05, .045, .04 - (.004 if fem else 0)])
    if kind == 'jacket': b.cap([(-.052, .02, 1.485), (-.04, -.055, 1.51), (.04, -.055, 1.51), (.052, .02, 1.485)], [.02] * 4); [b.cap([(s * .05, .04, 1.475), (s * .038, .105, 1.38), (s * .03, .118, 1.24)], [.016, .014, .008], 8) for s in (1, -1)]
    amp = {'tee': .0036, 'tank': .0018, 'jacket': .0045}[kind]
    def disp(p, n):
        d = fold(p, (9, 9, 22), amp) * (1 if p.z < 1.3 else .5); d += amp * .55 * math.sin((abs(p.x) * 38 + p.z * 62)) * G(p.z - 1.09, .07); a = (Vector((abs(p.x), 0, p.z)) - Vector((.2, 0, 1.44))).length
        if abs(p.x) > .2: d += amp * .8 * math.sin(a * 85 + p.y * 30) * (.7 if kind == 'jacket' else .4)
        if kind == 'tank' and p.z > 1.40: pass
        return p + n * d
    def post(ob):  # cortes: gola, barra e punhos retos
        me = ob.data; bm = bmesh.new(); bm.from_mesh(me); hem = .985 if kind != 'jacket' else .97; bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, hem), plane_no=(0, 0, -1), clear_outer=True)
        if kind == 'tank':
            pass
        bmesh.ops.holes_fill(bm, edges=[q for q in bm.edges if q.is_boundary], sides=0) if 0 else None
        # espessura visível na barra
        ed = [q for q in bm.edges if q.is_boundary]; r = bmesh.ops.extrude_edge_only(bm, edges=ed); 
        for v in [q for q in r['geom'] if isinstance(q, bmesh.types.BMVert)]: v.co.x *= .93; v.co.y *= .93; v.co.z += .006
        bm.to_mesh(me); bm.free()
    def col(c):
        if kind != 'jacket' and c.z > 1.478 - abs(c.x) * .1 and 0: return 'skin'
        return 'shirt'
    b.done(f'torso_{kind}_{"f" if fem else "m"}', .0068, 3, 2400 if kind == 'jacket' else 1700, 'shirt', disp, col, post)
    if kind == 'jacket':  # camisa por baixo, em V, projetada sobre o tronco
        o = bpy.data.objects[f'torso_jacket_{"f" if fem else "m"}']; bv = BVHTree.FromPolygons([v.co for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons]); V = []; nz, nx = 16, 6
        for i in range(nz + 1):
            z = 1.0 + i / nz * .47; w = .008 + (z - 1.0) * .1
            for j in range(nx + 1):
                x = (j / nx * 2 - 1) * w; h = bv.ray_cast(Vector((x, -.5, z)), Vector((0, 1, 0))); V.append((x, (h[0].y if h[0] else -.05) - .003, z))
        p = Part(); p.poly('human', V, [(i * (nx + 1) + j, i * (nx + 1) + j + 1, (i + 1) * (nx + 1) + j + 1, (i + 1) * (nx + 1) + j) for i in range(nz) for j in range(nx)], 0xffffff, None, True); q = p.object(f'inner_{"f" if fem else "m"}', 0); finish(q, 'inner')
def legs(kind, fem):
    b = Blob(); hw = .163 if fem else .156; b.ell(0, -.004, .955, hw, .113, .075); b.ell(0, -.03, .9, hw * .96, .1, .08); sk = kind == 'long'
    for s in (1, -1):
        if sk: b.cap([(s * .088, -.002, .9), (s * .096, .004, .75), (s * .102, .008, .55), (s * .104, .004, .47), (s * .107, -.012, .33), (s * .108, -.012, .13)], [.09 if fem else .087, .079, .062, .058, .058, .052 if not fem else .046])
        else: b.cap([(s * .088, -.002, .9), (s * .098, .004, .75), (s * .106, .006, .6)], [.09, .085, .083])
    def disp(p, n):
        d = fold(p, (14, 14, 9), .004); 
        if sk: d += .0055 * math.sin(p.z * 120 + p.x * 20 + p.y * 34) * (G(p.z - .15, .06) + .6 * G(p.z - .5, .05)) + .004 * math.sin(p.z * 90 + abs(p.x) * 60) * G(p.z - .87, .05)
        return p + n * d
    def post(ob):
        me = ob.data; bm = bmesh.new(); bm.from_mesh(me); z = .085 if sk else .575; bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, z), plane_no=(0, 0, -1), clear_outer=True); bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 1.012), plane_no=(0, 0, 1), clear_outer=True); ed = [q for q in bm.edges if q.is_boundary]; r = bmesh.ops.extrude_edge_only(bm, edges=ed)
        for v in [q for q in r['geom'] if isinstance(q, bmesh.types.BMVert)]:
            if v.co.z < .9: c = .107 if v.co.x > 0 else -.107; v.co.x = c + (v.co.x - c) * .88; v.co.y *= .88; v.co.z += .006
            else: v.co.x *= .93; v.co.y *= .93
        bm.to_mesh(me); bm.free()
    b.done(f'legs_{kind}_{"f" if fem else "m"}', .0068, 3, 1700 if sk else 1000, 'pants', disp, None, post)
    if kind == 'long':
        q = [((.158 if fem else .16) * s + e, z) for s, e, z in ((.97, 0, .975), (1, .004, .979), (1, .004, 1.009), (.97, 0, 1.013))]; p = Part(); p.lathe('human', q, 28, 0xffffff, Matrix.Translation((0, .003, 0)) @ Matrix.Diagonal((1, .73, 1, 1))); p.box('human', 0, -.1155, .978, .042, .012, .034, 0xffffff, .004); o = p.object(f'belt_{"f" if fem else "m"}', 0); finish(o, 'belt', lambda c: 'metal' if c.y < -.1125 and abs(c.x) < .022 else 'belt')
def lower():
    for fem in (0, 1):
        b = Blob(); k = .88 if fem else 1
        b.cap([(.1, .004, .66), (.104, .008, .5), (.106, -.006, .37), (.108, -.01, .2), (.108, -.01, .09)], [.066 * k, .05 * k, .05 * k, .036 * k, .035 * k]); b.ell(.107, -.032, .36, .043 * k, .04 * k, .095); b.ell(.105, .045, .497, .03 * k, .018, .032); b.mirror(); b.done('shin_f' if fem else 'shin_m', .0065, 3, 900, 'skin')
    b = Blob(); X = .108; b.cap([(X, -.045, .045), (X + .003, .06, .042), (X + .004, .13, .036)], [.046, .047, .036], 14); b.ell(X, -.02, .078, .043, .06, .045); b.ell(X, .035, .068, .036, .06, .032); b.cap([(X, -.02, .1), (X, -.03, .125)], [.042, .042])
    def disp(p, n):
        q = p.copy(); q.z = max(q.z, .0 if q.z < .012 else q.z)
        if q.z < .03: q.x = X + (q.x - X) * 1.05; q.y = -.03 + (q.y + .03) * 1.03
        if .05 < q.z and -.09 < q.y < -.02: q.z += .003 * math.sin(q.y * 260) * G(q.x - X, .018)
        return q
    m = lambda ob: None; b.mirror(); 
    def dd(p, n): s = 1 if p.x > 0 else -1; q = disp(Vector((abs(p.x), p.y, p.z)), n); q.x *= s; return q
    b.done('shoes', .0052, 2, 1100, 'shoes', dd, lambda c: 'sole' if c.z < .026 else 'shoes')
def hair():
    line = lambda ax, f: 1.782 - .006 * math.cos(ax * 60) - max(0, ax - .03) * .75
    def cut(p, soft=.012, low=1.655):  # rosto livre: recua para dentro do crânio
        f = -p.y; ax = abs(p.x); q = p.copy(); face = f > (.012 if p.z > 1.70 else -.022) and p.z < line(ax, f) and p.z > 1.45
        if face: q.x *= .8; q.y = -(f * .72)
        return q
    flow = lambda p, a, k=1: a * math.sin(math.atan2(p.x, -p.y + .02) * 46 * k + 6 * noise.noise(p * 24)) + a * noise.noise(p * 60)
    def shell(b, g=0, back=1.655): b.ell(0, -.016, 1.738, .081 + g, .103 + g, .096 + g, None, 28); b.ell(0, -.05, 1.69, .073 + g, .062 + g, .06 + g); return b
    b = shell(Blob()); b.done('hair_short', .0045, 2, 1500, 'hair', lambda p, n: cut(p + n * flow(p, .0022)))
    b = shell(Blob(), .012); b.ell(0, .03, 1.79, .06, .05, .034)
    def curl(p, n): c = noise.cell(p * 62) * .25 + noise.noise(p * 48) * 1.1 + noise.noise(p * 95) * .6; return cut(p + n * (.009 * c + .003))
    b.done('hair_curly', .0045, 1, 2200, 'hair', curl)
    b = shell(Blob(), .004); b.cap([(0, -.075, 1.72), (0, -.09, 1.6), (0, -.09, 1.48), (0, -.085, 1.4)], [.066, .07, .062, .035]); [b.cap([(s * .066, -.02, 1.72), (s * .078, -.018, 1.6), (s * .083, -.02, 1.48), (s * .07, -.03, 1.41)], [.026, .029, .026, .012]) for s in (1, -1)]; b.done('hair_long', .0052, 2, 2200, 'hair', lambda p, n: cut(p + n * flow(p, .0032)))
    b = shell(Blob(), -.001); b.ell(0, -.122, 1.762, .026, .024, .026); b.cap([(0, -.128, 1.765), (0, -.168, 1.72), (.004, -.172, 1.62), (.006, -.15, 1.5), (.004, -.14, 1.43)], [.02, .031, .033, .024, .008]); b.done('hair_pony', .0045, 2, 1900, 'hair', lambda p, n: cut(p + n * flow(p, .0026)))
    b = shell(Blob(), .001); b.ell(0, -.1, 1.81, .042, .04, .038); b.done('hair_bun', .0045, 2, 1700, 'hair', lambda p, n: cut(p + n * flow(p, .0026)))
    b = Blob(); b.cap([(-.066, .008, 1.665), (-.06, .02, 1.628), (-.036, .066, 1.601), (0, .083, 1.594), (.036, .066, 1.601), (.06, .02, 1.628), (.066, .008, 1.665)], [.008, .013, .0145, .0155, .0145, .013, .008]); b.cap([(-.027, .081, 1.6405), (-.012, .0905, 1.6455), (.012, .0905, 1.6455), (.027, .081, 1.6405)], [.0042, .0046, .0046, .0042]); o = b.done('beard', .0036, 1, 1000, 'hair', lambda p, n: p + n * (.0015 * noise.noise(p * 170))); morph(o, 'talk', jaw)
def gear():
    b = Blob(); b.ell(0, -.012, 1.768, .088, .108, .08, None, 28)
    def post(ob): bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 1.762), plane_no=(0, -.12, -1), clear_outer=True); r = bmesh.ops.extrude_edge_only(bm, edges=[e for e in bm.edges if e.is_boundary]); [setattr(v, 'co', Vector((v.co.x * .93, v.co.y * .93, v.co.z + .004))) for v in r['geom'] if isinstance(v, bmesh.types.BMVert)]; bm.to_mesh(ob.data); bm.free()
    b.done('cap_top', .005, 2, 700, 'cap', None, None, post)
    p = Part(); n = 12; top = []
    for lay in (0, -.004):
        for i in range(n + 1): a = (i / n - .5) * 2.3; top.append((math.sin(a) * .085, -(math.cos(a) * .088 + .004), 1.772 + lay - .004 * a * a))
        for i in range(n + 1): a = (i / n - .5) * 2.3; top.append((math.sin(a) * .083, -(math.cos(a) * .088 + .072 * math.cos(a * .62)), 1.757 + lay - .012 * a * a))
    m = n + 1; F = [(i, i + 1, m + i + 1, m + i) for i in range(n)] + [(2 * m + i + 1, 2 * m + i, 3 * m + i, 3 * m + i + 1) for i in range(n)] + [(m + i, m + i + 1, 3 * m + i + 1, 3 * m + i) for i in range(n)]; p.poly('human', top, F, 0xffffff, None, True); o = p.object('cap_brim', 0); finish(o, 'cap')
    p = Part()
    for s in (1, -1): p.lathe('human', [(.001, .0), (.0205, .001), (.021, .003), (.001, .0045)], 14, 0xffffff, Matrix.Translation((s * .0315, -.0865, 1.7005)) @ Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Diagonal((1.05, .84, 1, 1))); p.tube('human', [(s * .052, -.081, 1.7055), (s * .0755, -.045, 1.7065), (s * .08, .004, 1.7)], .0018, 5)
    p.tube('human', [(-.012, -.094, 1.705), (0, -.098, 1.708), (.012, -.094, 1.705)], .0018, 5); finish(p.object('glasses', 0), 'dark')
    b = Blob(); b.ell(0, 0, 1.32, .178, .131, .13); b.ell(0, 0, 1.18, .165, .122, .12); b.cap([(-.1, 0, 1.43), (.1, 0, 1.43)], [.062, .062]); [b.ell(s * .075, .122, 1.2, .034, .02, .04) for s in (1, -1)]; b.ell(-.075, .125, 1.33, .03, .018, .024)
    def pv(ob):
        bm = bmesh.new(); bm.from_mesh(ob.data)
        for co, no in (((0, 0, 1.08), (0, 0, -1)), ((0, 0, 1.468), (0, 0, 1)), ((.163, 0, 1.4), (1, 0, .25)), ((-.163, 0, 1.4), (-1, 0, .25))): bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, clear_outer=True)
        bm.to_mesh(ob.data); bm.free()
    b.done('vest', .0068, 2, 1200, 'vest', None, None, pv)
    b = Blob(); b.ell(0, -.165, 1.29, .125, .07, .175); b.ell(0, -.225, 1.22, .09, .03, .085); [b.cap([(s * .085, -.11, 1.43), (s * .09, .02, 1.475), (s * .098, .105, 1.38), (s * .11, .06, 1.2), (s * .1, -.1, 1.16)], [.014] * 5, 8) for s in (1, -1)]; b.done('bag', .0072, 2, 1100, 'bag', lambda p, n: p + n * fold(p, (18, 18, 14), .004))
ALLOW = lambda n: ['neck', 'head', 'chest'] if n.startswith(('head_', 'hair_long', 'hair_pony')) else ['head'] if n.startswith(('hair', 'eyes', 'brow', 'lid', 'lash', 'beard', 'cap', 'glasses')) else ['armL', 'foreL', 'handL', 'armR', 'foreR', 'handR'] if n.startswith('arms') else ['hips', 'spine', 'chest', 'neck'] if n.startswith('torso_tank') else ['hips', 'spine', 'chest', 'neck', 'armL', 'armR', 'foreL', 'foreR'] if n.startswith(('torso', 'inner')) else ['hips', 'legL', 'shinL', 'legR', 'shinR'] if n.startswith('legs') else ['hips'] if n.startswith('belt') else ['legL', 'shinL', 'footL', 'legR', 'shinR', 'footR'] if n.startswith('shin') else ['footL', 'footR'] if n == 'shoes' else ['spine', 'chest']
def dist(p, b): a, c = SEG[b]; d = c - a; t = cl((p - a).dot(d) / d.length_squared); return (p - a - d * t).length
cl = lambda v: max(0, min(1, v))
def skin(ob, arm_ob):
    al = ALLOW(ob.name.replace('_lod', '')); vg = {b: ob.vertex_groups.new(name=b) for b in al}
    for v in ob.data.vertices:
        w = {}
        for b in al:
            if len(al) > 1 and (b.endswith('L') and v.co.x < -.0 or b.endswith('R') and v.co.x > .0): continue
            d = dist(v.co, b) - {'chest': .07, 'hips': .06, 'spine': .06, 'head': .04}.get(b, .0); w[b] = 1 / (max(d, 0) + .025) ** 5
        if ob.name.startswith(('torso', 'inner')) and v.co.z < 1.33 and abs(v.co.x) < .2 + (1.44 - v.co.z) * SA / CA - .066: w = {k: (q if k[:3] not in ('arm', 'for') else 0) for k, q in w.items()}
        if ob.name.startswith('head_') and v.co.z > 1.6: w = {'head': 1}
        s = sorted(w.items(), key=lambda q: -q[1])[:4]; t = sum(q for _, q in s); s = [(b, q) for b, q in s if q / t > .01]; t = sum(q for _, q in s)
        for b, q in s: vg[b].add([v.index], q / t, 'REPLACE')
    ob.parent = arm_ob; m = ob.modifiers.new('arm', 'ARMATURE'); m.object = arm_ob
def shade(obs):  # oclusão com o corpo montado (roupa de referência)
    ref = [o for o in obs if o.name in ('head_m', 'arms_m', 'torso_tee_m', 'legs_long_m', 'shoes')]; dirs = []
    for i in range(20): u = (i + .5) / 20; a = i * 2.399963; r = math.sqrt(u); dirs.append(Vector((r * math.cos(a), r * math.sin(a), math.sqrt(1 - u))))
    def tree(os_):
        V, T = [], []
        for o in os_: n = len(V); V += [v.co.copy() for v in o.data.vertices]; T += [tuple(n + i for i in p.vertices) for p in o.data.polygons]
        return BVHTree.FromPolygons(V, T)
    for o in obs:
        same = lambda r: r.name.split('_')[0] == o.name.split('_')[0]; bv = tree([o] + [r for r in ref if not same(r) and not (o.name in ('vest', 'inner_m', 'inner_f') and 'torso' in r.name) and not ('shin' in o.name and 'legs' in r.name) and not ('arms' in o.name and 'torso' in r.name)]); me = o.data; val = []
        for v in me.vertices:
            q = v.normal.to_track_quat('Z', 'Y'); p = v.co + v.normal * .004; occ = 0
            for d in dirs:
                h = bv.ray_cast(p, q @ d, .22)
                if h[0] is not None: occ += 1 - .5 * h[3] / .22
            val.append(1 - .72 * occ / 20)
        a = me.color_attributes['Col'].data
        for l in me.loops: c = a[l.index].color; a[l.index].color = (c[0], val[l.vertex_index], 0, 1)
if __name__ == '__main__':
    reset()
    for f in (0, 1): head(f)
    eyes(); arms()
    for f in (0, 1):
        for k in ('tee', 'tank', 'jacket'): torso(k, f)
        for k in ('long', 'short'): legs(k, f)
    lower(); hair(); gear(); shade(OUT)
    arm_d = bpy.data.armatures.new('rig'); rig = bpy.data.objects.new('rig', arm_d); bpy.context.scene.collection.objects.link(rig); select(rig); bpy.ops.object.mode_set(mode='EDIT')
    for b, (p, par) in BONES.items(): e = arm_d.edit_bones.new(b); e.head = p; e.tail = SEG[b][1]; e.parent = arm_d.edit_bones[par] if par else None
    bpy.ops.object.mode_set(mode='OBJECT'); lods = []
    for o in OUT:
        l = o.copy(); l.data = o.data.copy(); l.name = o.name + '_lod'; bpy.context.scene.collection.objects.link(l); t = tris(l); m = l.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, max(.18, 60 / max(t, 1))); select(l); bpy.ops.object.modifier_apply(modifier='d'); lods.append(l)
    for o in OUT + lods: skin(o, rig)
    export([rig] + OUT + lods, 'people')
    # conferência: seis visuais montados
    C = {'skin': 0xb87c54, 'lip': 0xa0604c, 'hair': 0x241812, 'eyew': 0xf0ece6, 'iris': 0x3a2412, 'shirt': 0x1f7d78, 'inner': 0xff6f91, 'pants': 0x2b3850, 'belt': 0x4a3020, 'shoes': 0xe8e2d8, 'sole': 0xf4f0e8, 'vest': 0x1c2530, 'cap': 0x1c2f48, 'dark': 0x0c0c0e, 'bag': 0xc8553c, 'metal': 0xaaaaaa}
    base = lambda g: [f'head_{g}', 'eyes', f'brow_{g}', f'lid_{g}', 'lidp'] + (['lash'] if g == 'f' else []) + ['shoes']
    LK = [(base('f') + ['arms_full_f', 'torso_tank_f', 'legs_long_f', 'hair_pony'], {}), (base('m') + ['arms_m', 'torso_tee_m', 'legs_short_m', 'shin_m', 'hair_curly', 'beard'], {'shirt': 0xe0a03c, 'pants': 0x5a5348, 'skin': 0xd4a076, 'hair': 0x4a2d1c}), (base('f') + ['arms_f', 'torso_jacket_f', 'inner_f', 'legs_long_f', 'hair_long'], {'shirt': 0x2a2c34, 'skin': 0x7a4a30}), (base('m') + ['arms_m', 'torso_tee_m', 'vest', 'legs_long_m', 'hair_short', 'cap_top', 'cap_brim'], {'shirt': 0x24405c, 'pants': 0x1a2430, 'shoes': 0x101112, 'sole': 0x101112}), (base('f') + ['arms_f', 'torso_tee_f', 'legs_short_f', 'shin_f', 'hair_bun', 'glasses', 'bag'], {'shirt': 0xf2c14e, 'pants': 0x7a8a9a, 'skin': 0xe8bc98, 'hair': 0x6a4024}), (base('m') + ['arms_m', 'torso_jacket_m', 'inner_m', 'legs_long_m', 'hair_short', 'glasses'], {'shirt': 0x8a5a3a, 'inner': 0xf0ece4, 'pants': 0x33383c, 'skin': 0x5a3826})]
    vis = []
    for i, (parts, ov) in enumerate(LK):
        for n in parts:
            o = bpy.data.objects[n]; l = o.copy(); l.data = o.data.copy(); l.parent = None; l.modifiers.clear(); l.location = ((i - 2.5) * 1.25, 0, 0); bpy.context.scene.collection.objects.link(l); vis.append(l); a = l.data.color_attributes['Col'].data
            for q in a: r = round(q.color[0] * 20); s = q.color[1]; nm = next(k for k, v in RG.items() if v == r); c = srgb({**C, **ov}[nm]); q.color = (c[0] * s, c[1] * s, c[2] * s, 1)
    render(f'{ROOT}/renders/people.png', vis, (0, -10.4, 1.5), (0, 0, .93), 50, (1500, 520), 24); render(f'{ROOT}/renders/faces.png', vis, (-.1, -2.6, 1.68), (0, 0, 1.66), 50, (10, 10), 1) if 0 else None
    for k, x in enumerate((-3.125, -1.875, 3.125)): render(f'{ROOT}/renders/face{k}.png', vis, (x + .22, -.85, 1.72), (x, 0, 1.67), 70, (500, 560), 24)
