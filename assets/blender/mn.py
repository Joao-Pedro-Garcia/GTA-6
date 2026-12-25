"""Biblioteca comum dos modelos de MARÉ NEON (Blender 5.x, headless).
Unidades em metros, Z para cima, FRENTE para -Y (vira +Z no jogo). Cada asset é um objeto de malha
com origem no chão; materiais têm o nome das chaves usadas pelo jogo; a cor final (cor × oclusão) fica no atributo Col."""
import bpy, bmesh, math, random, os, sys
from mathutils import Vector, Matrix, Euler
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
PREVIEW = {'glassy': (0.35, 0.55, 0.62), 'lampGlow': (1, .85, .6), 'glass': (0.06, 0.09, 0.11), 'head': (.9, .95, 1), 'tail': (.6, .03, .03)}

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
def srgb(h):  # 0xRRGGBB → linear
    f = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    return tuple(f(((h >> s) & 255) / 255) for s in (16, 8, 0))
def material(name):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    v = nt.nodes.new('ShaderNodeVertexColor'); v.layer_name = 'Col'; nt.links.new(v.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = {'steel': .35, 'chrome': .15, 'glassy': .05, 'glass': .05, 'body': .25, 'paint': .5}.get(name, .8)
    b.inputs['Metallic'].default_value = {'steel': .9, 'chrome': 1, 'body': .4}.get(name, 0)
    return m

class Part:
    """Acumula geometria num bmesh; cor por face e material por nome."""
    def __init__(s):
        s.bm = bmesh.new(); s.col = s.bm.loops.layers.float_color.new('Col'); s.uv = s.bm.loops.layers.uv.new('UVMap'); s.mats = []; s.M = Matrix()
    def _mi(s, mat):
        if mat not in s.mats: s.mats.append(mat)
        return s.mats.index(mat)
    def paint(s, faces, mat, color, uvs=None, smooth=False):
        i = s._mi(mat); c = (*(srgb(color) if isinstance(color, int) else color), 1)
        for f in faces:
            f.material_index = i; f.smooth = smooth; n = f.normal; a = max(range(3), key=lambda k: abs(n[k]))
            for l in f.loops:
                l[s.col] = c; p = l.vert.co; k = uvs or 1.0
                l[s.uv].uv = ((p.y, p.z) if a == 0 else (p.x, p.z) if a == 1 else (p.x, p.y)); l[s.uv].uv *= 1 / k
    def add(s, fn, mat, color, m=None, uvs=None, smooth=False):
        """fn(bm_temporario) constrói; o resultado é transformado e juntado."""
        t = bmesh.new(); fn(t); t.transform(s.M @ (m or Matrix())); t.normal_update(); me = bpy.data.meshes.new('t'); t.to_mesh(me); t.free()
        n0 = len(s.bm.faces); s.bm.from_mesh(me); bpy.data.meshes.remove(me); s.bm.faces.ensure_lookup_table(); fs = s.bm.faces[n0:]
        for f in fs: f.normal_update()
        s.paint(fs, mat, color, uvs, smooth); return fs
    def box(s, mat, x, y, z, w, d, h, color=0xffffff, bevel=0, rot=None, seg=2, uvs=None, taper=1):
        """z = base. taper escala o topo."""
        def f(t):
            bmesh.ops.create_cube(t, size=1, matrix=Matrix.Diagonal((w, d, h, 1)))
            if taper != 1:
                for v in t.verts:
                    if v.co.z > 0: v.co.x *= taper; v.co.y *= taper
            if bevel: bmesh.ops.bevel(t, geom=t.edges[:], offset=min(bevel, w * .45, d * .45, h * .45), segments=seg, affect='EDGES', profile=.5)
        return s.add(f, mat, color, Matrix.Translation((x, y, z + h / 2)) @ (rot.to_matrix().to_4x4() if rot else Matrix()), uvs, False)
    def cyl(s, mat, x, y, z, r0, r1, h, seg=16, color=0xffffff, bevel=0, rot=None, cap=True, uvs=None):
        def f(t):
            bmesh.ops.create_cone(t, cap_ends=cap, cap_tris=False, segments=seg, radius1=r0, radius2=max(r1, 1e-4), depth=h)
            if bevel and cap:
                e = [e for e in t.edges if len(e.link_faces) == 2 and any(len(f.verts) > 4 for f in e.link_faces)]; bmesh.ops.bevel(t, geom=e, offset=bevel, segments=2, affect='EDGES', profile=.5)
        fs = s.add(f, mat, color, Matrix.Translation((x, y, z + h / 2)) @ (rot.to_matrix().to_4x4() if rot else Matrix()), uvs, True); return fs
    def lathe(s, mat, prof, seg=20, color=0xffffff, m=None, uvs=None):
        """prof: [(raio, z)] de baixo para cima."""
        def f(t):
            rings = [[t.verts.new((r * math.cos(a), r * math.sin(a), z)) for a in [k / seg * 2 * math.pi for k in range(seg)]] if r > 1e-4 else [t.verts.new((0, 0, z))] for r, z in prof]
            for A, B in zip(rings, rings[1:]):
                for k in range(seg):
                    j = (k + 1) % seg
                    if len(A) == 1 and len(B) == 1: continue
                    if len(A) == 1: t.faces.new((A[0], B[j], B[k]))
                    elif len(B) == 1: t.faces.new((A[k], A[j], B[0]))
                    else: t.faces.new((A[k], A[j], B[j], B[k]))
        return s.add(f, mat, color, m, uvs, True)
    def tube(s, mat, pts, radii, seg=8, color=0xffffff, cap=True, uvs=None):
        """tubo suave por pontos 3D (raio único ou lista)."""
        P = [Vector(p) for p in pts]; R = radii if isinstance(radii, (list, tuple)) else [radii] * len(P)
        def f(t):
            up = Vector((0, 0, 1)); rings = []; prev = None
            for i, p in enumerate(P):
                d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); a = prev if prev is not None else (d.cross(up) if abs(d.z) < .95 else d.cross(Vector((0, 1, 0)))); a = (a - d * a.dot(d)).normalized(); prev = a; b = d.cross(a)
                rings.append([t.verts.new(p + (a * math.cos(k / seg * 2 * math.pi) + b * math.sin(k / seg * 2 * math.pi)) * R[i]) for k in range(seg)])
            for A, B in zip(rings, rings[1:]):
                for k in range(seg): t.faces.new((A[k], A[(k + 1) % seg], B[(k + 1) % seg], B[k]))
            if cap: t.faces.new(rings[0][::-1]); t.faces.new(rings[-1])
            bmesh.ops.recalc_face_normals(t, faces=t.faces[:])
        return s.add(f, mat, color, None, uvs, True)
    def poly(s, mat, verts, faces, color=0xffffff, uvs=None, smooth=False, uv=None):
        """malha livre; uv opcional: lista de (u,v) por vértice."""
        def f(t):
            V = [t.verts.new(v) for v in verts]
            for q in faces: t.faces.new([V[i] for i in q])
        fs = s.add(f, mat, color, None, uvs, smooth)
        if uv:
            for q, g in zip(faces, fs):
                for i, l in zip(q, g.loops): l[s.uv].uv = uv[i]
        return fs
    def prism(s, mat, outline, depth, color=0xffffff, m=None, bevel=0, uvs=None):
        """contorno 2D (x,z) extrudado em y, centrado."""
        def f(t):
            a = t.faces.new([t.verts.new((x, -depth / 2, z)) for x, z in outline]); e = bmesh.ops.extrude_face_region(t, geom=[a]); bmesh.ops.translate(t, verts=[v for v in e['geom'] if isinstance(v, bmesh.types.BMVert)], vec=(0, depth, 0)); bmesh.ops.recalc_face_normals(t, faces=t.faces[:])
            if bevel: bmesh.ops.bevel(t, geom=t.edges[:], offset=bevel, segments=2, affect='EDGES', profile=.5)
        return s.add(f, mat, color, m, uvs, False)
    def object(s, name, smooth_angle=35):
        me = bpy.data.meshes.new(name); s.bm.to_mesh(me); s.bm.free(); ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
        for m in s.mats: me.materials.append(material(m))
        me.color_attributes.active_color_name = 'Col'; me.color_attributes.render_color_index = 0
        if smooth_angle:
            select(ob); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(smooth_angle))
        return ob

def select(*obs):
    bpy.context.view_layer.update()
    for o in list(bpy.context.view_layer.objects):
        if o: o.select_set(False)
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
def tris(ob):
    ob.data.calc_loop_triangles(); return len(ob.data.loop_triangles)

def bake_ao(ob, strength=.75, distance=1.5, samples=24, ground=True, skip=('palm', 'leaves')):
    """Oclusão ambiente por raios (BVH) multiplicada no atributo Col, por canto de face."""
    from mathutils.bvhtree import BVHTree
    me = ob.data; me.calc_loop_triangles(); vs = [v.co.copy() for v in me.vertices]; tr = [tuple(t.vertices) for t in me.loop_triangles]
    if ground:
        n = len(vs); vs += [Vector(p) for p in ((-60, -60, -.004), (60, -60, -.004), (60, 60, -.004), (-60, 60, -.004))]; tr += [(n, n + 1, n + 2), (n, n + 2, n + 3)]
    bvh = BVHTree.FromPolygons(vs, tr); rnd = random.Random(1); dirs = []
    for i in range(samples):
        u = (i + .5) / samples; a = i * 2.399963; r = math.sqrt(u); dirs.append(Vector((r * math.cos(a), r * math.sin(a), math.sqrt(1 - u))))
    cache = {}; attr = me.color_attributes['Col'].data; names = [m.name for m in me.materials]
    for p in me.polygons:
        if names and names[p.material_index] in skip: continue
        for li in p.loop_indices:
            nrm = me.corner_normals[li].vector; vi = me.loops[li].vertex_index; k = (vi, round(nrm.x, 1), round(nrm.y, 1), round(nrm.z, 1))
            if k not in cache:
                q = nrm.to_track_quat('Z', 'Y'); o = me.vertices[vi].co.lerp(p.center, .06) + nrm * .004; occ = 0
                for d in dirs:
                    h = bvh.ray_cast(o, q @ d, distance)
                    if h[0] is not None: occ += 1 - .6 * h[3] / distance
                cache[k] = 1 - strength * occ / samples
            c = attr[li].color; f = cache[k]; attr[li].color = (c[0] * f, c[1] * f, c[2] * f, 1)

def export(objs, name, blend=True):
    """GLB só com geometria (as texturas ficam em assets/tex) + .blend de trabalho."""
    if blend: bpy.ops.wm.save_as_mainfile(filepath=f'{ROOT}/blend/{name}.blend', compress=True)
    select(*objs)
    bpy.ops.export_scene.gltf(filepath=f'{ROOT}/glb/{name}.glb', export_format='GLB', use_selection=True, export_yup=True, export_apply=True, export_attributes=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True, export_tangents=False, export_animations=False, export_skins=any(o.type == 'ARMATURE' or o.parent for o in objs), export_image_format='NONE')
    for o in objs:
        if o.type == 'MESH': print('ASSET', name, o.name, 'tris', tris(o), 'mats', [m.name for m in o.data.materials])

def render(path, objs=None, cam=(6, -8, 4), look=(0, 0, 1), lens=50, size=(960, 640), samples=24, sun=(-.6, .5, -1), strength=3.2, sky=(.55, .7, .9), ground=True):
    """Render de conferência em Cycles (CPU)."""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.cycles.device = 'CPU'; sc.render.resolution_x, sc.render.resolution_y = size; sc.view_settings.view_transform = 'AgX'
    keep = set(objs) if objs else None; hid = []
    if keep:
        for o in sc.objects:
            if o.type == 'MESH' and o not in keep and not o.hide_render: o.hide_render = True; hid.append(o)
    w = bpy.data.worlds.get('W') or bpy.data.worlds.new('W'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (*sky, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .8; sc.world = w; tmp = []
    c = bpy.data.objects.new('_cam', bpy.data.cameras.new('_cam')); c.data.lens = lens; c.location = cam; c.rotation_euler = (Vector(look) - Vector(cam)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(c); sc.camera = c; tmp.append(c)
    l = bpy.data.objects.new('_sun', bpy.data.lights.new('_sun', 'SUN')); l.data.energy = strength; l.data.angle = .02; l.rotation_euler = Vector(sun).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(l); tmp.append(l)
    if ground:
        me = bpy.data.meshes.new('_g'); me.from_pydata([(-90, -90, -.005), (90, -90, -.005), (90, 90, -.005), (-90, 90, -.005)], [], [(0, 1, 2, 3)]); g = bpy.data.objects.new('_g', me); m = bpy.data.materials.get('_gm') or bpy.data.materials.new('_gm'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.32, .31, .3, 1); me.materials.append(m); sc.collection.objects.link(g); tmp.append(g)
    sc.render.filepath = path; bpy.ops.render.render(write_still=True)
    for o in tmp: bpy.data.objects.remove(o, do_unlink=True)
    for o in hid: o.hide_render = False
