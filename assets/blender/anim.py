"""Animações com IK no Blender: caminhada, corrida e repouso em ciclo, com pés plantados.
Usa o esqueleto de people.blend; grava rotações locais (quaternion) por osso em assets/pack/clips.json."""
import sys, os, json; sys.path.insert(0, os.path.dirname(__file__)); from mn import *
from mathutils import Quaternion
bpy.ops.wm.open_mainfile(filepath=f'{ROOT}/blend/people.blend'); sc = bpy.context.scene; rig = bpy.data.objects['rig']; ANG = math.radians(24)
JO = ['hips', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR']; PAR = {b: (rig.data.bones[b].parent.name if rig.data.bones[b].parent else None) for b in JO}
def empty(n): o = bpy.data.objects.new(n, None); sc.collection.objects.link(o); return o
FT = {s: empty('pe' + s) for s in 'LR'}; KN = {s: empty('joelho' + s) for s in 'LR'}
for s in 'LR':
    c = rig.pose.bones['shin' + s].constraints.new('IK'); c.target = FT[s]; c.chain_count = 2; c.use_stretch = False; c.pole_target = KN[s]; c.pole_angle = 0
R3 = lambda b: rig.data.bones[b].matrix_local.to_3x3()
def set_world(b, R):
    """gira o osso para que sua rotação em relação ao repouso, no espaço do personagem, seja R (matriz 3x3)"""
    pb = rig.pose.bones[b]; par = PAR[b]; base = R @ R3(b); m = pb.matrix.copy(); loc = m.to_translation(); M = base.to_4x4(); M.translation = loc; pb.matrix = M; bpy.context.view_layer.update()
Rx = lambda a: Matrix.Rotation(a, 3, 'X'); Ry = lambda a: Matrix.Rotation(a, 3, 'Y'); Rz = lambda a: Matrix.Rotation(a, 3, 'Z')
for b in rig.pose.bones: b.rotation_mode = 'QUATERNION'
def solve_pole():
    # escolhe o ângulo do polo que põe o joelho para a frente (-Y)
    for s in 'LR':
        c = rig.pose.bones['shin' + s].constraints[0]; best = None; x = .1 if s == 'L' else -.1; FT[s].location = (x, 0, .2); KN[s].location = (x, -1.5, .6)
        for a in range(-180, 180, 15):
            c.pole_angle = math.radians(a); bpy.context.view_layer.update(); y = rig.pose.bones['shin' + s].head.y - 0
            if best is None or y < best[0]: best = (y, a)
        c.pole_angle = math.radians(best[1]); print('polo', s, best)
def key(rows): pass
S, C, PI = math.sin, math.cos, math.pi
def smooth(a, b, x): t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t)
def foot(ph, L, stance, lift, toe, heel):
    """trajetória do tornozelo (f, altura, arfagem): apoio recua em linha reta; balanço em arco"""
    ph %= 1; h0 = .09
    if ph < stance: k = ph / stance; f = L * (.5 - k); e = smooth(.62, 1, k); st = 1 - smooth(0, .16, k); return f + e * .03, h0 + e * toe * .095 + st * heel * .02, e * toe - st * heel
    k = (ph - stance) / (1 - stance); f = -L * .5 + L * smooth(0, 1, k) * 1 + .03 * (1 - k); z = h0 + toe * .095 * (1 - smooth(0, .4, k)) + lift * S(k * PI) ** 1.2 + smooth(.7, 1, k) * heel * .02; return f, z, toe * (1 - smooth(0, .55, k)) - heel * smooth(.6, 1, k)
CL = {'walk': dict(n=28, L=.68, st=.6, lift=.055, toe=.75, heel=.32, bob=.016, drop=.026, lean=.03, arm=.42, fore=.28, sway=.022, yaw=.12, roll=.05),
      'run': dict(n=24, L=.8, st=.32, lift=.24, toe=1.05, heel=.08, bob=.04, drop=.066, lean=.17, arm=.85, fore=1.45, sway=.012, yaw=.2, roll=.05),
      'idle': dict(n=48)}
solve_pole(); out = {}; act = bpy.data.actions.new('ciclos')
for name, q in CL.items():
    fr = []
    for i in range(q['n']):
        t = i / q['n']; w = t * 2 * PI
        for b in rig.pose.bones: b.matrix_basis.identity()
        bpy.context.view_layer.update()
        if name == 'idle':
            br = S(w); dz = -.006 + .002 * br; hx = .012 * S(w); hip = Rz(.02 * S(w)) @ Ry(.018 * S(w)); FP = {'L': (.112, -.02, .09, 0, .12), 'R': (-.112, .03, .09, 0, -.2)}
            ups = [('hips', hip), ('spine', Rx(.012 * br)), ('chest', Rz(-.02 * S(w)) @ Rx(.02 * br)), ('neck', Rx(.03)), ('head', Rz(.1 * S(w + .6)) @ Rx(-.02))]; arms = {'L': (Ry(ANG - .1 - .008 * br) @ Rx(.0), .2), 'R': (Ry(-ANG + .1 + .008 * br), .24)}
        else:
            dz = -q['drop'] + q['bob'] * C(2 * w - (1.1 if name == 'walk' else 2.35)) * (1 if name == 'walk' else -1); hx = q['sway'] * C(w - .6); FP = {}
            for s, o in (('L', 0), ('R', .5)): f, z, p = foot(t + o, q['L'], q['st'], q['lift'], q['toe'], q['heel']); FP[s] = (.085 * (1 if s == 'L' else -1) * (1 if name == 'walk' else .7), -f, z, p, 0)
            ya = q['yaw'] * C(w); hip = Rz(-ya) @ Ry(q['roll'] * C(w - .5)); ln = q['lean']; ups = [('hips', hip @ Rx(ln * .4)), ('spine', Rz(ya * .1) @ Rx(ln * .8)), ('chest', Rz(ya * 1.1) @ Rx(ln)), ('neck', Rz(ya * .4) @ Rx(ln * .5)), ('head', Rx(-.02))]
            arms = {}
            for s, sg in (('L', 1), ('R', -1)): sw = -C(w) * sg; arms[s] = (Rz(ya * 1.1) @ Rx(-sw * q['arm'] + ln * .3) @ Ry(sg * (ANG - (.1 if name == 'walk' else .16))), q['fore'] + max(0, sw) * .3)
        pb = rig.pose.bones['hips']; pb.location = rig.data.bones['hips'].matrix_local.to_3x3().inverted() @ Vector((hx, 0, dz)); bpy.context.view_layer.update()
        for b, R in ups: set_world(b, R)
        for s, (R, fo) in arms.items(): set_world('arm' + s, R); set_world('fore' + s, R @ (Ry((-1 if s == 'L' else 1) * ANG) @ Rx(-fo) @ Ry((1 if s == 'L' else -1) * ANG))); set_world('hand' + s, R @ (Ry((-1 if s == 'L' else 1) * ANG) @ Rx(-fo - .08) @ Ry((1 if s == 'L' else -1) * ANG)))
        for s, (x, y, z, p, tw) in FP.items(): FT[s].location = (x, y, z); KN[s].location = (x * 1.3, -1.6, .55)
        bpy.context.view_layer.update()
        for s, (x, y, z, p, tw) in FP.items(): set_world('foot' + s, Rz(tw) @ Rx(p))
        W = {b: rig.pose.bones[b].matrix.to_3x3() @ R3(b).inverted() for b in JO}; row = []
        for b in JO:  # base do jogo: braço para baixo = rotação zero
            G_ = lambda k: W[k] @ (Ry(-ANG) if k in ('armL', 'foreL', 'handL') else Ry(ANG) if k in ('armR', 'foreR', 'handR') else Matrix.Identity(3))
            l = (G_(PAR[b]).inverted() if PAR[b] else Matrix.Identity(3)) @ G_(b); qn = l.to_quaternion(); row += [round(v, 4) for v in (qn.x, qn.z, -qn.y, qn.w)]
        an = {s: rig.pose.bones['foot' + s].head.copy() for s in 'LR'}; row += [round(hx, 4), round(dz, 4)]; fr.append(row); err = max((an[s] - Vector(FP[s][:3])).length for s in 'LR')
        if i % 8 == 0: print(name, i, 'erro do pé (m)', round(err, 4), 'joelhos y', round(rig.pose.bones['shinL'].head.y, 3))
        for b in rig.pose.bones: b.keyframe_insert('rotation_quaternion', frame=i + 1 + {'walk': 0, 'run': 40, 'idle': 80}[name])
    out[name] = {'n': q['n'], 'len': q.get('L', 0) / q['st'] if 'st' in q else 0, 'f': fr}
    if '--render' in sys.argv:
        pass
os.makedirs(f'{ROOT}/pack', exist_ok=True); json.dump(out, open(f'{ROOT}/pack/clips.json', 'w'), separators=(',', ':')); bpy.ops.wm.save_as_mainfile(filepath=f'{ROOT}/blend/anim.blend', compress=True); print('CLIPS', {k: v['len'] for k, v in out.items()})
