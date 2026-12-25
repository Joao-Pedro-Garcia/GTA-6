"""Capim, cana, flores do campo e rochas de verdade. Textura assets/tex/grass.png renderizada de lâminas modeladas.
As rochas usam Geometry Nodes (ruído + suavização) e o material PBR sur_rock."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from mn import *; import numpy as np
def texture():
    reset(); r = random.Random(5); p = Part(); G = (0x6f8f3a, 0x84a648, 0x5c7a30, 0x9ab85a, 0xa8a860, 0x4e6a2a)
    for i in range(95):  # tufo com lâminas curvas
        x = r.gauss(0, .3); h = r.uniform(.45, 1.0) * (1 - abs(x) * .45); b = max(-.62, min(.62, x * .8 + r.uniform(-.3, .3))); w = r.uniform(.013, .026); y = -i * .002; c = Vector(srgb(r.choice(G))) * r.uniform(.75, 1.15); n = 7; V = []
        for k in range(n + 1): t = k / n; cx = x * .55 + b * t * t * .75; z = h * (t - .16 * t * t * abs(b)); ww = w * (1 - t ** 2.2) + .001; V += [(cx - ww, y, z), (cx + ww, y, z)]
        p.poly('g', V, [(k * 2, k * 2 + 1, k * 2 + 3, k * 2 + 2) for k in range(n)], tuple(c * .62), None, True)
        for k in range(0): pass
    o = p.object('t', 0); m = o.data.materials[0]; nt = m.node_tree; b_ = nt.nodes['Principled BSDF']; e = nt.nodes.new('ShaderNodeEmission'); v = nt.nodes.new('ShaderNodeVertexColor'); v.layer_name = 'Col'; g = nt.nodes.new('ShaderNodeTexCoord'); s = nt.nodes.new('ShaderNodeSeparateXYZ'); mp = nt.nodes.new('ShaderNodeMapRange'); mp.inputs[2].default_value = .9; mp.inputs[3].default_value = .45; mp.inputs[4].default_value = 1.25; mx = nt.nodes.new('ShaderNodeVectorMath'); mx.operation = 'SCALE'; nt.links.new(g.outputs['Object'], s.inputs[0]); nt.links.new(s.outputs['Z'], mp.inputs[0]); nt.links.new(v.outputs[0], mx.inputs[0]); nt.links.new(mp.outputs[0], mx.inputs['Scale']); nt.links.new(mx.outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], nt.nodes['Material Output'].inputs[0])
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = False; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Standard'; sc.render.resolution_x = sc.render.resolution_y = 512; sc.render.image_settings.color_mode = 'RGBA'; c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = 1.04; co = bpy.data.objects.new('c', c); co.location = (0, -5, .5); co.rotation_euler = (math.pi / 2, 0, 0); sc.collection.objects.link(co); sc.camera = co; sc.render.filepath = f'{ROOT}/tex/grass.png'; bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(f'{ROOT}/tex/grass.png'); a = np.empty(512 * 512 * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(512, 512, 4); A = a[..., 3:]; m_ = A[..., 0] > .6; mean = a[m_][:, :3].mean(0); C = np.where(m_[..., None], a[..., :3], 0); W = m_.astype(np.float32)[..., None]  # dilata a cor sob a transparência
    for _ in range(24): C2 = sum(np.roll(C, s, ax) for s in (1, -1) for ax in (0, 1)); W2 = sum(np.roll(W, s, ax) for s in (1, -1) for ax in (0, 1)); fill = (W[..., 0] == 0) & (W2[..., 0] > 0); C[fill] = (C2 / np.maximum(W2, 1e-6))[fill]; W[fill] = 1
    C[W[..., 0] == 0] = mean; a[..., :3] = C; im.pixels.foreach_set(a.ravel()); im.filepath_raw = f'{ROOT}/tex/grass.png'; im.file_format = 'PNG'; im.save()
def cards(p, rnd, n, R, h, w, lean=.25, mat='grass', col=(1, 1, 1)):
    for i in range(n):
        a = i / n * math.pi + rnd.uniform(-.3, .3); x, y = rnd.uniform(-R, R), rnd.uniform(-R, R); c, s = math.cos(a) * w / 2, math.sin(a) * w / 2; H = h * rnd.uniform(.75, 1.2); lx, ly = rnd.uniform(-lean, lean) * H, rnd.uniform(-lean, lean) * H; k = rnd.uniform(.78, 1); V = [(x - c, y - s, -.03), (x + c, y + s, -.03), (x + c + lx, y + s + ly, H), (x - c + lx, y - s + ly, H)]; p.poly(mat, V, [(0, 1, 2, 3)], tuple(k * q for q in col), None, False, [(0, 0), (1, 0), (1, 1), (0, 1)])
def flora():
    out = []; r = random.Random(2)
    p = Part(); cards(p, r, 5, .12, .42, .62); out.append(p.object('grassTuft', 0))
    p = Part(); cards(p, r, 7, .25, .85, .95, .3, col=(1, .95, .8)); out.append(p.object('tallGrass', 0))
    p = Part()  # touceira de cana: colmos com nós e folhas longas
    for i in range(9):
        x = (i - 4) * .5 + r.uniform(-.12, .12); y = r.uniform(-.16, .16); h = r.uniform(1.7, 2.3); lx, ly = r.uniform(-.2, .2), r.uniform(-.2, .2); P = [(x + lx * t * t, y + ly * t * t, h * t) for t in (0, .33, .66, 1)]; p.tube('bark', P, [.03, .028, .026, .015], 4, 0xb8b060 if i % 3 else 0x9a8a50, False)
        for k in range(2): a = r.random() * 6.28; w = .75; c, s = math.cos(a) * w / 2, math.sin(a) * w / 2; tx, ty, z = P[-1]; z -= .55 + k * .45; p.poly('grass', [(tx - c * .12, ty - s * .12, z), (tx + c * .12, ty + s * .12, z), (tx + c * 1.5, ty + s * 1.5, z + 1.0), (tx - c * 1.5, ty - s * 1.5, z + 1.0)], [(0, 1, 2, 3)], (.86, 1, .7), None, False, [(0, 0), (1, 0), (1, 1), (0, 1)])
    out.append(p.object('crop', 0))
    for o in out:  # normais para cima: iluminação macia de vegetação
        n = [Vector((v.co.x * .5, v.co.y * .5, 1)).normalized() for v in o.data.vertices]; o.data.normals_split_custom_set_from_vertices(n)
    return out
def rocks():
    out = []
    ng = bpy.data.node_groups.new('GN_Rocha', 'GeometryNodeTree'); ng.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry'); ng.interface.new_socket('Semente', in_out='INPUT', socket_type='NodeSocketFloat'); ng.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry'); N = ng.nodes; L = ng.links; gi, go = N.new('NodeGroupInput'), N.new('NodeGroupOutput'); prev = gi.outputs[0]
    for sc_, am, det in ((1.1, .75, 1), (2.8, .22, 3)):  # duas oitavas de deslocamento
        nz = N.new('ShaderNodeTexNoise'); nz.noise_dimensions = '4D'; nz.inputs['Scale'].default_value = sc_; nz.inputs['Detail'].default_value = det; L.new(gi.outputs[1], nz.inputs['W']); sb = N.new('ShaderNodeMath'); sb.operation = 'SUBTRACT'; sb.inputs[1].default_value = .5; L.new(nz.outputs[0], sb.inputs[0]); ml = N.new('ShaderNodeMath'); ml.operation = 'MULTIPLY'; ml.inputs[1].default_value = am; L.new(sb.outputs[0], ml.inputs[0]); nr = N.new('GeometryNodeInputNormal'); vm = N.new('ShaderNodeVectorMath'); vm.operation = 'SCALE'; L.new(nr.outputs[0], vm.inputs[0]); L.new(ml.outputs[0], vm.inputs['Scale']); sp = N.new('GeometryNodeSetPosition'); L.new(prev, sp.inputs['Geometry']); L.new(vm.outputs[0], sp.inputs['Offset']); prev = sp.outputs[0]
    L.new(prev, go.inputs[0])
    for name, seed, S, t in (('rock', 3.1, (1.05, .85, .62), 380), ('rockB', 8.7, (.75, .95, .95), 380)):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1); [setattr(v, 'co', Vector((round(v.co.x * 1.4) * .22 + v.co.x * .78, round(v.co.y * 1.4) * .22 + v.co.y * .78, round(v.co.z * 1.4) * .22 + v.co.z * .78))) for v in bm.verts]; me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); m = o.modifiers.new('GN', 'NODES'); m.node_group = ng; sk = [i for i in ng.interface.items_tree if i.name == 'Semente'][0].identifier
        try: getattr(m.properties.inputs, sk).value = seed
        except Exception: m[sk] = seed
        select(o); bpy.ops.object.modifier_apply(modifier='GN'); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = t / tris(o); bpy.ops.object.modifier_apply(modifier='d'); me = o.data
        for v in me.vertices: v.co = Vector((v.co.x * S[0], v.co.y * S[1], (v.co.z + .45) * S[2]))
        me.materials.append(material('rock')); a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); me.color_attributes.active_color = a; uv = me.uv_layers.new(name='UVMap').data; me.update()
        for p in me.polygons:
            n = p.normal; k = max(range(3), key=lambda q: abs(n[q]))
            for li in p.loop_indices: c = me.vertices[me.loops[li].vertex_index].co; a.data[li].color = (.95, .93, .9, 1) if n.z < .75 else (.8, .86, .7, 1); uv[li].uv = Vector((c.y, c.z) if k == 0 else (c.x, c.z) if k == 1 else (c.x, c.y)) * .5
        select(o); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(42)); bake_ao(o, .7, .8, 20); out.append(o)
    return out
texture(); reset(); obs = flora() + rocks(); export(obs, 'zz_flora2')
m = bpy.data.materials['grass']; nt = m.node_tree; b = nt.nodes['Principled BSDF']; t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f'{ROOT}/tex/grass.png'); nt.links.new(t.outputs[0], b.inputs['Base Color']); nt.links.new(t.outputs[1], b.inputs['Alpha'])
for i, o in enumerate(obs): o.location = ((i - 2) * 2.6, 0, 0)
render(f'{ROOT}/renders/flora2.png', obs, (0, -9.5, 2.6), (.0, 0, .75), 42, (1500, 520), 24)
