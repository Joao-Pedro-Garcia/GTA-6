"""Arte principal: Nara e Téo com o Veleiro S na orla, ao pôr do sol. Cycles, céu físico, profundidade de campo e brilho no compositor.
Saída: assets/tex/keyart.png (tela de carregamento)."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from mn import *; import characters_const as K
bpy.ops.wm.open_mainfile(filepath=f'{ROOT}/blend/anim.blend'); sc = bpy.context.scene; rig = bpy.data.objects['rig']; sc.frame_set(81); keep = []
for o in list(sc.objects):
    if o.type == 'EMPTY': bpy.data.objects.remove(o, do_unlink=True)
def solid(name, col, rough=.5, metal=0, **kw):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*(srgb(col) if isinstance(col, int) else col), 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    for k, v in kw.items(): b.inputs[k.replace('_', ' ')].default_value = v
    return m
human = bpy.data.materials.new('pele'); human.use_nodes = True; nt = human.node_tree; b = nt.nodes['Principled BSDF']; v = nt.nodes.new('ShaderNodeVertexColor'); v.layer_name = 'Col'; nt.links.new(v.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .55; b.inputs['Subsurface Weight'].default_value = .06; b.inputs['Subsurface Scale'].default_value = .02
def person(parts, pal, loc, yaw, pose=None, scale=(1, 1, 1)):
    if pose: pose()
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); C = {**K.BASE, **pal}
    for n in parts:
        e = bpy.data.objects[n].evaluated_get(dg); me = bpy.data.meshes.new_from_object(e); o = bpy.data.objects.new('p_' + n, me); sc.collection.objects.link(o); me.materials.clear(); me.materials.append(human); a = me.color_attributes['Col'].data
        for q in a: r = round(q.color[0] * 20); s = q.color[1]; nm = next((k for k, w in K.RG.items() if w == r), 'skin'); c = srgb(C[nm]); q.color = (c[0] * s, c[1] * s, c[2] * s, 1)
        o.matrix_world = Matrix.Translation(loc) @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Diagonal((*scale, 1)); keep.append(o)
def turn(b, rx=0, ry=0, rz=0):  # gira no espaço do personagem
    pb = rig.pose.bones[b]; m = pb.matrix.copy(); p = m.to_translation(); R = Euler((rx, ry, rz)).to_matrix().to_4x4() @ m.to_3x3().to_4x4(); R.translation = p; pb.matrix = R; bpy.context.view_layer.update()
def pose_n(): sc.frame_set(81); turn('head', 0, 0, .35); turn('foreL', -1.15, 0, .5); turn('handL', -.9, 0, .7); turn('armR', .12, 0, 0); turn('foreR', -.25)
def pose_t(): sc.frame_set(84); turn('head', .03, 0, -.3); turn('armL', -.35); turn('foreL', -1.0, 0, .55); turn('handL', -.9, 0, .7); turn('armR', -.35); turn('foreR', -1.1, 0, -.6); turn('handR', -1.0, 0, -.7)
f = ['head_f', 'eyes', 'brow_f', 'lid_f', 'lidp', 'lash', 'shoes', 'arms_full_f', 'torso_tank_f', 'legs_long_f', 'belt_f', 'hair_pony']; m_ = ['head_m', 'eyes', 'brow_m', 'lid_m', 'lidp', 'shoes', 'arms_m', 'torso_tee_m', 'legs_short_m', 'shin_m', 'hair_curly', 'beard']
person(f, {'skin': 0xa86c46, 'lip': 0x8c4a3c, 'hair': 0x1b1312, 'shirt': 0x1f7d78, 'pants': 0x2b3140, 'shoes': 0x8c3a2a, 'belt': 0x8a5a2a}, (-.62, -1.75, 0), .12, pose_n, (.93, .93, .965))
person(m_, {'skin': 0xd4a076, 'lip': 0xa8604c, 'hair': 0x4a2d1c, 'shirt': 0xe0a03c, 'pants': 0x5a5348, 'shoes': 0xf0ece4}, (.55, -1.55, 0), -.22, pose_t)
for o in list(sc.objects):
    if o not in keep and o.type in ('MESH', 'ARMATURE'): o.hide_render = True
# carro
with bpy.data.libraries.load(f'{ROOT}/blend/veh_a.blend') as (s, d): d.objects = ['veleiro', 'veleiro_wheel']
car, wh = d.objects; sc.collection.objects.link(car); M = {'body': solid('tinta', 0xe85a44, .28, .35, Coat_Weight=1), 'glass': solid('vd', 0x0c1214, .03, 0, Alpha=.55), 'chrome': solid('cr', 0xd0d6da, .12, 1), 'head': solid('fa', 0xffffff, .1, 0, Emission_Color=(1, .85, .6, 1), Emission_Strength=9), 'tail': solid('la', 0xa01414, .1, 0, Emission_Color=(1, .05, .03, 1), Emission_Strength=2)}; M['paint'] = M['body']
for i, q in enumerate(car.data.materials): car.data.materials[i] = M.get(q.name.split('.')[0], q)
A = Matrix.Translation((.35, .9, 0)) @ Matrix.Rotation(-1.02, 4, 'Z'); car.matrix_world = A
for x in (1, -1):
    for y in (1, -1): w = wh.copy(); sc.collection.objects.link(w); w.matrix_world = A @ Matrix.Translation((x * .76, -y * 1.25, .34)); 
# palmeiras e chão
def tex_mat(name, png, alpha=True, scale=None, nrm=None, rough=.8):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f'{ROOT}/tex/{png}'); nt.links.new(t.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough
    if alpha: nt.links.new(t.outputs[1], b.inputs['Alpha'])
    if scale:
        c = nt.nodes.new('ShaderNodeTexCoord'); p = nt.nodes.new('ShaderNodeMapping'); p.inputs['Scale'].default_value = (scale,) * 3; nt.links.new(c.outputs['Object'], p.inputs[0]); nt.links.new(p.outputs[0], t.inputs[0]); n = nt.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(f'{ROOT}/tex/{nrm}'); n.image.colorspace_settings.name = 'Non-Color'; k = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(p.outputs[0], n.inputs[0]); nt.links.new(n.outputs[0], k.inputs[1]); nt.links.new(k.outputs[0], b.inputs['Normal'])
    return m
before = set(sc.objects); bpy.ops.import_scene.gltf(filepath=f'{ROOT}/glb/flora.glb'); new = [o for o in sc.objects if o not in before]; pm = tex_mat('fpalma', 'palm.png'); r = random.Random(3)
for o in new:
    for i, q in enumerate(o.data.materials if o.type == 'MESH' else []):
        if q.name.startswith('palm'): o.data.materials[i] = pm
        elif q.name.startswith('bark'): o.data.materials[i] = bpy.data.materials.get('trc') or solid('trc', 0x6a5038, .9)
    o.hide_render = True
for i, (x, y) in enumerate(((-6.2, 9), (-9.5, 17), (6.8, 12), (-13, 27), (10.5, 21), (15, 33), (-4.2, 38), (3.8, 46))): s = bpy.data.objects[('palmA', 'palmC', 'palmB')[i % 3]]; o = s.copy(); o.hide_render = False; o.location = (x, y, 0); o.rotation_mode = 'XYZ'; o.rotation_euler = (0, 0, r.random() * 6); sc.collection.objects.link(o)
def plane(n, x0, x1, y0, y1, z, m): me = bpy.data.meshes.new(n); me.from_pydata([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [], [(0, 1, 2, 3)]); o = bpy.data.objects.new(n, me); me.materials.append(m); sc.collection.objects.link(o); return o
plane('calcada', -60, 60, -30, 14, 0, tex_mat('calc', 'sur_walk_c.png', False, .25, 'sur_walk_n.png')); plane('areia', -90, 90, 14, 44, -.12, solid('ar', 0xc8ae84, .95)); sea = solid('mar', 0x0e4a58, .12, .1); nt = sea.node_tree; nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 1.6; nz.inputs['Detail'].default_value = 6; bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .5; bp.inputs['Distance'].default_value = .4; tc = nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(tc.outputs['Object'], nz.inputs[0]); nt.links.new(nz.outputs[0], bp.inputs['Height']); nt.links.new(bp.outputs[0], nt.nodes['Principled BSDF'].inputs['Normal']); plane('mar', -1500, 1500, 44, 3000, -.4, sea)
# céu em degradê, sol baixo e luz de preenchimento
w = bpy.data.worlds.new('ceu'); sc.world = w; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes['Background']; tc = nt.nodes.new('ShaderNodeTexCoord'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); cr = nt.nodes.new('ShaderNodeValToRGB'); nt.links.new(tc.outputs['Generated'], sp.inputs[0]); nt.links.new(sp.outputs['Z'], cr.inputs[0]); nt.links.new(cr.outputs[0], bg.inputs[0]); e = cr.color_ramp.elements; e[0].position = 0; e[0].color = (*srgb(0xffb070), 1); e[1].position = .7; e[1].color = (*srgb(0x22386e), 1)
for p, c in ((.05, 0xff8a5c), (.14, 0xd8688a), (.3, 0x7a4f96)): q = e.new(p); q.color = (*srgb(c), 1)
bg.inputs[1].default_value = .9; sun = bpy.data.objects.new('sol', bpy.data.lights.new('sol', 'SUN')); sun.data.energy = 4.2; sun.data.color = (1, .62, .36); sun.data.angle = .02; sun.rotation_euler = Vector((.75, -.62, -.3)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(sun); fl = bpy.data.objects.new('rebat', bpy.data.lights.new('rebat', 'AREA')); fl.data.energy = 190; fl.data.size = 5; fl.data.color = (.8, .78, 1); fl.location = (2.5, -6, 3.2); fl.rotation_euler = (Vector((0, 0, 1.2)) - fl.location).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(fl)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.location = (-.55, -6.7, 1.25); tgt = Vector((-.55, 0, 1.18)); cam.rotation_euler = (tgt - cam.location).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = 40; cam.data.dof.use_dof = True; cam.data.dof.focus_distance = 5.0; cam.data.dof.aperture_fstop = 2.2; sc.collection.objects.link(cam); sc.camera = cam
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = int(os.environ.get('SPP', 40)); sc.cycles.use_denoising = True; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.render.resolution_x, sc.render.resolution_y = (1600, 900); sc.render.resolution_percentage = int(os.environ.get('PCT', 100)); sc.render.filepath = f'{ROOT}/tex/keyart.png'; sc.render.image_settings.file_format = 'PNG'; bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=f'{ROOT}/blend/keyart.blend', compress=True); print('KEYART ok')
