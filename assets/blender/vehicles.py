"""Veículos originais de MARÉ NEON. Cada um vira <id> (carroceria, por material), <id>_wheel (roda) e <id>_lod.
Eixo longitudinal f = frente positiva (y = -f). Desenhos próprios, sem marca real."""
import sys, os, json; sys.path.insert(0, os.path.dirname(__file__)); from mn import *
SP = json.load(open(os.path.join(os.path.dirname(__file__), 'specs.json')))
def tab(T, t):
    if t <= T[0][0]: return T[0][1]
    for a, b in zip(T, T[1:]):
        if t <= b[0]: k = (t - a[0]) / (b[0] - a[0]); k = k * k * (3 - 2 * k); return a[1] + (b[1] - a[1]) * k
    return T[-1][1]
lerp = lambda a, b, t: a + (b - a) * t
cl = lambda v, a=0, b=1: max(a, min(b, v))
# deck: altura do capô/porta-malas; wid: largura; cab: base traseira, teto traseiro, teto dianteiro, base dianteira
ST = {
 'sport': dict(deck=[(0,.84),(.12,.9),(.3,.86),(.5,.76),(.68,.74),(.88,.63),(1,.52)], wid=[(0,.93),(.2,1),(.45,.95),(.8,.99),(1,.88)], cab=(.12,.36,.5,.7), low=.15, crease=.055, seats=1, spoiler=1, hump=.13, head=(.05,.55,.8), bp=.47),
 'cabrio': dict(deck=[(0,.82),(.12,.87),(.35,.85),(.62,.82),(.88,.7),(1,.58)], wid=[(0,.92),(.2,.99),(.5,.97),(.85,.98),(1,.88)], cab=None, low=.17, crease=.045, seats=1, head=(.06,.5,.8), wind=.61, bp=.4, hump=.07),
 'sedan': dict(deck=[(0,.98),(.1,1.02),(.27,1.0),(.68,.95),(.9,.84),(1,.7)], wid=[(0,.93),(.15,.99),(.5,1),(.88,.98),(1,.9)], cab=(.12,.27,.52,.71), low=.19, crease=.04, seats=2, head=(.05,.5,.82), bp=.42),
 'hatch': dict(deck=[(0,.9),(.08,.98),(.3,.98),(.72,.96),(.9,.86),(1,.7)], wid=[(0,.95),(.12,1),(.5,1),(.88,.98),(1,.89)], cab=(.02,.1,.54,.76), low=.19, crease=.03, seats=2, head=(.06,.55,.86), bp=.4),
 'suv': dict(deck=[(0,1.1),(.1,1.15),(.3,1.15),(.72,1.13),(.92,1.05),(1,.92)], wid=[(0,.96),(.1,1),(.5,1),(.9,.99),(1,.93)], cab=(.015,.07,.55,.72), low=.29, crease=.03, seats=2, rails=1, head=(.05,.58,.85), bp=.38, clad=1),
 'pickup': dict(deck=[(0,1.12),(.35,1.12),(.72,1.14),(.93,1.08),(1,.94)], wid=[(0,.97),(.1,1),(.5,1),(.9,.99),(1,.93)], cab=(.36,.4,.6,.73), low=.34, crease=.025, seats=2, bed=1, head=(.05,.58,.86), bp=.49, clad=1),
 'van': dict(deck=[(0,1.18),(.6,1.18),(.8,1.16),(.93,1.06),(1,.86)], wid=[(0,.98),(.08,1),(.5,1),(.92,.98),(1,.9)], cab=(.005,.02,.7,.89), low=.22, crease=.02, seats=1, panel=1, head=(.05,.55,.86), bp=.63),
}
class Car:
    def __init__(c, id):
        c.id, c.sp, c.S = id, SP[id], ST[SP[id]['body']]; s = c.sp; c.L, c.W, c.H, c.r, c.wb = s['L'], s['W'], s['H'], s['r'], s['wb']; c.p = Part(); c.gaps = []
    def f(c, t): return (t - .5) * c.L
    def surf(c, t, u, off=0):
        """ponto da lataria: t ao longo, u 0 (soleira) → 1 (centro do capô), lado +x"""
        S = c.S; e = lambda t: max(0, 1 - ((abs(t - .5) * 2 - .9) / .1) ** 2) ** .5 if abs(t - .5) > .45 else 1
        k = e(cl(t, .0001, .9999)); k2 = .62 + .38 * k; hw = c.W / 2 * tab(S['wid'], t) * (.8 + .2 * k); dk = tab(S['deck'], t); lo = S['low'] + (.1 * (1 - k) if t > .5 else .14 * (1 - k)); dk = lerp(lo + (dk - lo) * .55, dk, k2 if t > .5 else .75 + .25 * k)
        f = c.f(t); fl = sum(max(0, 1 - abs(f - q) / (c.r * 1.75)) ** 1.2 for q in (c.wb / 2, -c.wb / 2)) * .045
        hm = S.get('hump', .015) * max([math.exp(-((f - q) / (c.r * 1.25)) ** 2) for q in (c.wb / 2, -c.wb / 2)]); dk += hm
        if u < .1: a = u / .1; x = hw * lerp(.9, .965, a); z = lerp(lo, lo + .035, a)
        elif u < .62: a = (u - .1) / .52; z = lerp(lo + .035, dk - .1, a); x = hw * (.965 + .035 * math.sin(a * 2.6)) - S['crease'] * max(0, a - .72) / .28 * .8 - .018 * math.exp(-((a - .35) / .13) ** 2) + fl * math.sin(cl(a * 1.15) * math.pi) ; 
        elif u < .78: a = (u - .62) / .16; q = a * math.pi / 2; x0 = hw * (.965 + .035 * math.sin(2.6)) - S['crease'] * .8 + fl * .4; x = x0 - .085 * (1 - math.cos(q)); z = dk - .1 + .1 * math.sin(q)
        else: a = (u - .78) / .22; x0 = hw * (.965 + .035 * math.sin(2.6)) - S['crease'] * .8 + fl * .4 - .085; x = x0 * (1 - a); z = dk + .03 * math.sin(a * math.pi / 2) + fl * .35 * (1 - a) ** 2 - hm * (1 - (1 - a) ** 2)
        if off:
            n = c.normal(t, u); x += n.x * off; f -= n.y * off; z += n.z * off
        return Vector((x, -f, z))
    def normal(c, t, u):
        d = .004; t0, t1 = max(.001, t - d), min(.999, t + d); u0, u1 = max(0, u - d * 3), min(1, u + d * 3); a = c.surf(t1, u) - c.surf(t0, u); b = c.surf(t, u1) - c.surf(t, u0); n = b.cross(a); 
        if n.dot(Vector((1, 0, .6))) < 0 and abs(t - .5) < .45: n = -n
        n = n.normalized() if n.length else Vector((1, 0, 0)); return n if n.x > -.05 or abs(t - .5) < .45 else -n
    def patch(c, mat, t0, t1, u0, u1, off, color=0xffffff, nt=6, nu=4, both=True, thick=.012, mapf=None):
        """retalho que acompanha a lataria (faróis, grades, frisos)"""
        for sd in ((1, -1) if both else (1,)):
            V = []; F = []; G = lambda i, j, o: ((lambda t, u: c.surf(t, u, o))(*(mapf(i / nt, j / nu) if mapf else (lerp(t0, t1, i / nt), lerp(u0, u1, j / nu)))))
            for i in range(nt + 1):
                for j in range(nu + 1): v = G(i, j, off); V.append((v.x * sd, v.y, v.z))
            n = len(V); ring = [(i, 0) for i in range(nt)] + [(nt, j) for j in range(nu)] + [(i, nu) for i in range(nt, 0, -1)] + [(0, j) for j in range(nu, 0, -1)]
            for i, j in ring: v = G(i, j, off - thick); V.append((v.x * sd, v.y, v.z))
            id_ = lambda i, j: i * (nu + 1) + j
            for i in range(nt):
                for j in range(nu): F.append((id_(i, j), id_(i, j + 1), id_(i + 1, j + 1), id_(i + 1, j)))
            m = len(ring)
            for k in range(m): a, b = ring[k], ring[(k + 1) % m]; F.append((id_(*a), id_(*b), n + (k + 1) % m, n + k))
            def b(t):
                q = [t.verts.new(v) for v in V]; [t.faces.new([q[i] for i in f]) for f in F]; bmesh.ops.recalc_face_normals(t, faces=t.faces[:]); f0 = t.faces[len(F) // 3] if 0 else max(t.faces, key=lambda f: f.calc_area()); 
                if f0.normal.dot(f0.calc_center_median() - Vector((0, f0.calc_center_median().y * .6, .5))) < 0: bmesh.ops.reverse_faces(t, faces=t.faces[:])
            c.p.add(b, mat, color, None, None, True)
    def body(c):
        S = c.S; g = .0016; ts = sorted(set([0, .003, .01, .022, .04, .06, .08, .1] + [.1 + .8 * i / 26 for i in range(27)] + [.92, .94, .96, .978, .99, .997, 1])); us = [0, .05, .1, .17, .25, .33, .4, .47, .54, .62, .66, .7, .74, .78, .84, .92, 1]
        doors = [c.cabt(.93), S['bp']] + ([c.wb * -.5 / c.L + .5 + c.r / c.L * 1.25] if S['seats'] > 1 else []) if S['cab'] else [.64, S['bp']]; hood = (S['cab'][3] + .012) if S['cab'] else .665; trunk = S['cab'][0] - .008 if S['cab'] and not S.get('bed') and S['cab'][0] > .08 else None
        vert = [(d, .09, .66) for d in doors] + [(hood, .72, 1)] + ([(trunk, .72, 1)] if trunk else []) + [(.945, .1, 1), (.052, .1, .78)]; horiz = [(.735, hood, .945)] + [(.1, min(doors), max(doors))] + ([(.735, .052, trunk)] if trunk else [])
        for t, a, b in vert: ts += [t - g * 2, t - g, t + g, t + g * 2]
        for u, a, b in horiz: us += [u - .008, u - .003, u + .003, u + .008]
        ts = sorted(ts); us = sorted(us); d_ = .011
        def gd(t, u):
            for q, a, b in vert:
                if abs(t - q) < g * 1.2 and a <= u <= b: return d_
            for q, a, b in horiz:
                if abs(u - q) < .004 and a <= t <= b: return d_
            return 0
        def b(m):
            nu = len(us); rows = []
            for t in ts:
                R = []
                for u in us: v = c.surf(t, u, -gd(t, u)); R.append(v)
                rows.append([m.verts.new(v) for v in R] + [m.verts.new((-v.x, v.y, v.z)) for v in R[-2::-1]])
            n = len(rows[0])
            for A, B in zip(rows, rows[1:]):
                for k in range(n - 1): m.faces.new((A[k], A[k + 1], B[k + 1], B[k]))
                m.faces.new((A[n - 1], A[0], B[0], B[n - 1]))
            m.faces.new(rows[0]); m.faces.new(rows[-1][::-1]); bmesh.ops.recalc_face_normals(m, faces=m.faces[:])
        t = Part(); t.add(b, 'body', 0xffffff, None, None, True); ob = t.object('b', 0); cut = []
        def cutter(fn): q = Part(); fn(q); o = q.object('cut', 0); cut.append(o)
        ar = c.r + .045
        for f in (c.wb / 2, -c.wb / 2):
            for sd in (1, -1): cutter(lambda q: q.add(lambda m: bmesh.ops.create_cone(m, cap_ends=True, segments=36, radius1=ar, radius2=ar, depth=.42), 'trim', 0x0b0c0d, Matrix.Translation((sd * (c.W / 2 - .13), -f, c.r + .01)) @ Matrix.Rotation(math.pi / 2, 4, 'Y'), None, True))
        if S.get('bed'): a, b_ = c.f(.03), c.f(S['cab'][0] - .012); cutter(lambda q: q.box('trim', 0, -(a + b_) / 2, .62, c.W * .8, b_ - a, .8, 0x202326))
        if not S['cab']: a, b_ = c.f(.3), c.f(S['wind']); cutter(lambda q: q.box('trim', 0, -(a + b_) / 2, S['low'] + .1, c.W * .74, b_ - a, 1, 0x2c2521, .06))
        for o in cut:
            m = ob.modifiers.new('x', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.solver = 'EXACT'; m.object = o; m.material_mode = 'TRANSFER'; select(ob); bpy.ops.object.modifier_apply(modifier='x'); bpy.data.objects.remove(o, do_unlink=True)
        nb = len(ob.data.materials); inside = None
        c.p.bm.from_mesh(ob.data); names = [m.name for m in ob.data.materials]; bpy.data.objects.remove(ob, do_unlink=True); ix = [c.p._mi(n) for n in names]
        for f in c.p.bm.faces:
            f.material_index = ix[f.material_index]
            if S['cab'] and names[0] == 'body':
                q = f.calc_center_median(); 
                if f.normal.z > .8 and c.f(S['cab'][0]) + .16 < -q.y < c.f(S['cab'][3]) - .22 and abs(q.x) < c.W * .37 and not S.get('panel'):
                    f.material_index = c.p._mi('trim')
                    for l in f.loops: l[c.p.col] = (*srgb(0x1a1b1d), 1)
        # saias, para-choques, grade
        if S.get('clad'):
            for f in (c.wb / 2, -c.wb / 2):
                for sd in (1, -1): c.p.tube('trim', [(sd * (c.W / 2 * tab(S['wid'], .5 + f / c.L) + .03), -(f + math.cos(a) * (ar + .012)), c.r + .01 + math.sin(a) * (ar + .012)) for a in [math.pi * (i / 14 * 1.12 - .06) for i in range(15)]], .026, 6, 0x1b1d1f)
        c.patch('trim', min(doors) + .02, max(doors) - .01, .0, .085, .012, 0x141517, 8, 2)
    def cabt(c, k): a, b, d, e = c.S['cab']; return lerp(a, e, k) - .02
    def cabin(c):
        S = c.S; t0, t1, t2, t3 = S['cab']; hb = c.W / 2 - .115; hr = c.W / 2 * (.72 if S.get('panel') is None else .84); f = c.f; H = c.H; zb = lambda q: tab(S['deck'], q / c.L + .5) - .015
        # perímetro (lado +x), do centro do para-brisa ao centro do vidro traseiro: (x_base, f_base, x_teto, f_teto, tipo)
        P = []; bu, bur = .13, .06
        for i in range(5): a = i / 4 * .86; P.append((hb * a, f(t3) + bu * (1 - a * a) - .03, hr * a, f(t2) + .07 * (1 - a * a), 'g'))
        P.append((hb * .95, f(t3) - .1, hr * .955, f(t2) - .03, 'p')); P.append((hb, f(t3) - .22, hr, f(t2) - .1, 'p'))
        bp = f(S['bp']); rb = lerp(f(t1), f(t2), cl((S['bp'] - t0) / (t3 - t0))); sd = [(f(t3) - .22, f(t2) - .1)]; solid = S.get('panel')
        for k in (.33, .66, 1): P.append((hb, lerp(f(t3) - .22, bp + .05, k), hr, lerp(f(t2) - .1, rb + .04, k), 'g'))
        P.append((hb, bp - .05, hr, rb - .04, 'p')); rear = (f(t0) + .3, f(t1) + .14)
        if S['seats'] > 1 or solid:
            for k in (.33, .66, 1): P.append((hb, lerp(bp - .05, rear[0], k), hr, lerp(rb - .04, rear[1], k), 'p' if solid else 'g'))
        else: P.append((hb, lerp(bp - .05, rear[0], .55), hr, lerp(rb - .04, rear[1], .6), 'g'))
        P.append((hb * .97, f(t0) + .12, hr * .97, f(t1) + .05, 'p'))
        for i in range(4, -1, -1): a = i / 4 * .84; P.append((hb * a, f(t0) - bur * (1 - a * a) + .06, hr * a, f(t1) - .04 * (1 - a * a), 'p' if solid and 0 else 'g' if i < 4 else 'p'))
        nP = len(P); vs = [0, .05, .09, .3, .55, .78, .915, .95, 1]
        def pt(k, v, sd, off=0):
            x0, f0, x1, f1, _ = P[k]; z0 = zb(f0); z1 = H - .055; bow = math.sin(v * math.pi) * .035; x = lerp(x0, x1, v) + bow * (x0 / hb if hb else 0); F = lerp(f0, f1, v) + (bow * (1 if k < 5 else -1 if k > nP - 6 else 0)); z = lerp(z0, z1, v)
            if off: x -= off * (x0 / hb); F -= off * (1 if k < 5 else -1 if k > nP - 6 else 0)
            return (sd * x, -F, z)
        for sd in (1, -1):
            for mat, col, sel in (('paint', 0xffffff, 'p'), ('glass', 0xffffff, 'g'), ('trim', 0x0d0e0f, 't')):
                def b(m):
                    for k in range(nP - 1):
                        typ = P[k + 1][4] if P[k + 1][4] == P[k][4] or P[k][4] == 'p' and P[k + 1][4] == 'p' else 'p' if 'p' == P[k + 1][4] and k in (4,) else 'g' if P[k + 1][4] == 'g' else 'p'
                        for a in range(len(vs) - 1):
                            v0, v1 = vs[a], vs[a + 1]; band = 'p' if a == 0 or a == len(vs) - 2 else 't' if a in (1, len(vs) - 3) and typ == 'g' else typ
                            if band != sel: continue
                            o = .0 if band == 'p' else .014 if band == 'g' else .007; q = [m.verts.new(pt(kk, vv, sd, o)) for kk, vv in ((k, v0), (k + 1, v0), (k + 1, v1), (k, v1))]; m.faces.new(q if sd > 0 else q[::-1])
                    bmesh.ops.remove_doubles(m, verts=m.verts[:], dist=.0004)
                    for f_ in m.faces: f_.normal_update()
                    if sum((f_.normal.x * f_.calc_center_median().x) for f_ in m.faces) < 0: bmesh.ops.reverse_faces(m, faces=m.faces[:])
                if any(q[4] == sel for q in P) or sel == 't': c.p.add(b, mat, col, None, None, True)
        # teto com caimento
        ring = [pt(k, 1, 1) for k in range(nP)] + [pt(k, 1, -1) for k in range(nP - 2, 0, -1)]; cy = sum(p[1] for p in ring) / len(ring)
        def roof(m):
            R = []; 
            for s, h in ((1, 0), (.975, .022), (.9, .042), (.6, .056), (.3, .06)): R.append([m.verts.new((p[0] * s, cy + (p[1] - cy) * s, p[2] + h)) for p in ring])
            top = m.verts.new((0, cy, H + .006)); n = len(ring)
            for A, B in zip(R, R[1:]): [m.faces.new((A[k], A[(k + 1) % n], B[(k + 1) % n], B[k])) for k in range(n)]
            [m.faces.new((R[-1][k], R[-1][(k + 1) % n], top)) for k in range(n)]; bmesh.ops.recalc_face_normals(m, faces=m.faces[:])
            if m.faces[-1].normal.z < 0: bmesh.ops.reverse_faces(m, faces=m.faces[:])
        c.p.add(roof, 'paint', 0xffffff, None, None, True)
        if S.get('rails'):
            for sd in (1, -1): c.p.tube('chrome', [(sd * hr * .9, -lerp(f(t1) + .1, f(t2) - .15, k), H + .0 + .055 * math.sin(cl(k * 8, 0, 1) * 1.57) * math.sin(cl((1 - k) * 8, 0, 1) * 1.57)) for k in [i / 12 for i in range(13)]], .018, 6, 0xc0c8cc)
        # limpadores
        for x in (-.32, .3): z = zb(f(t3)); c.p.tube('trim', [(x, -(f(t3) + .1), z + .03), (x + .3, -(f(t3) - .02), z + .12)], .008, 4, 0x0a0a0a)
    def interior(c):
        S = c.S; cab = S['cab'] or (.2, .3, .45, .62); f = c.f; y = tab(S['deck'], .5); p = c.p; fz = f(cab[2]) - .45; col = {'sport': 0x5a2a20, 'cabrio': 0xb08a62}.get(c.sp['body'], 0x35302c)
        if not S['cab']: y -= .0
        for x in (-.38, .38):
            for q in ([fz, max(fz - .95, f(cab[1]) + .34)] if S['seats'] > 1 else [fz]):
                b = y - .5 if S['cab'] else y - .48; hh = min(.62, (c.H if S['cab'] else 9) - .14 - b - .12 - .13); p.box('trim', x, -q, b, .5, .52, .17, col, .05); p.box('trim', x, -(q - .29), b + .12, .48, .15, hh, col, .055, Euler((.16, 0, 0))); p.box('trim', x, -(q - .35), b + .1 + hh, .25, .11, .15, col, .045)
                for s in (-.2, .2): p.box('trim', x + s, -(q - .24), b + .14, .07, .12, .5, col, .03, Euler((.16, 0, 0)))
        d = f(cab[3]) - .42; yd = min(y, tab(S['deck'], cab[3] + .02)) - .28; p.box('trim', 0, -d, yd, c.W * .7, .34, .22, 0x17181a, .05); p.box('trim', .38, -(d - .12), yd + .18, .36, .2, .08, 0x0f1011, .03); p.box('neon', .38, -(d - .175), yd + .11, .22, .02, .06, 0x2ac4c0); p.box('neon', 0, -(d - .175), yd + .08, .2, .02, .1, 0x9ad8e8)
        m = Matrix.Translation((.38, -(d - .3), yd + .14)) @ Matrix.Rotation(-1.15, 4, 'X'); p.tube('trim', [m @ Vector((math.cos(a) * .175, math.sin(a) * .175, 0)) for a in [i / 16 * 2 * math.pi for i in range(17)]], .016, 6, 0x0b0c0d); p.tube('trim', [m @ Vector((-.16, 0, 0)), m @ Vector((.16, 0, 0))], .018, 5, 0x0b0c0d)
    def lights(c):
        S = c.S; p = c.p; w, a, b = S['head']; b = min(b, .74); sport = S is ST['sport'] or S is ST['cabrio']; h0 = (.44, .6) if sport else (.42, .62)
        # farol: máscara escura + lente que contorna a frente até a lateral
        c.patch('trim', .925, .9965, h0[0] - .02, h0[1] + .015, .006, 0x0d0e10, 9, 3); c.patch('head', .934, .992, h0[0] + .015, h0[1] - .015, .014, 0xffffff, 8, 3)
        c.patch('trim', .004, .06, .43, .63, .006, 0x120808, 7, 3); c.patch('tail', .005, .052, .455, .61, .015, 0xffffff, 7, 3)
        F = c.surf(.9999, .3); zz = c.surf(.9999, .02).z; zt = c.surf(.9999, .6).z; fw = c.L / 2; xw = c.surf(.9995, .4).x
        # grade e entradas de ar na face dianteira
        gz = lerp(zz, zt, .5); gh = (zt - zz) * (.3 if sport else .42); p.box('trim', 0, -fw - .004, gz, xw * 1.35, .03, gh, 0x0c0d0e, .012); n = 4 if sport else 5
        for i in range(n): p.box('chrome', 0, -fw - .02, gz + gh * (i + .5) / n - .008, xw * 1.28, .018, .012 if not S.get('clad') else .024, 0x9aa4aa, .004)
        p.tube('chrome', [(math.cos(q) * .055, -fw - .032, gz + gh * .5 + math.sin(q) * .055) for q in [i / 12 * 2 * math.pi for i in range(13)]], .009, 5, 0xd8dde0) # emblema próprio: anel com onda
        p.box('chrome', 0, -fw - .03, gz + gh * .5 - .006, .07, .012, .012, 0xd8dde0)
        p.box('trim', 0, -fw - .006, zz + .02, xw * 1.5, .03, (zt - zz) * .28, 0x0e0f10, .012); p.box('plaster', 0, -fw - .028, zz + .05, .4, .012, .12, 0xe8e6dc, .004)
        r = -c.L / 2; z1 = c.surf(.0001, .5).z; p.box('plaster', 0, -r + .012, z1 - .16, .4, .012, .12, 0xe8e6dc, .004); p.box('trim', 0, -r + .006, z1 - .18, .52, .012, .16, 0x111214, .004)
        for s in (-1, 1): p.cyl('chrome', s * c.W * .29, -r - .04, S['low'] + .1, .045, .045, .14, 12, 0x9aa0a4, 0, Euler((math.pi / 2, 0, 0)))
        # retrovisores, maçanetas
        mt = (S['cab'][3] - .06) if S['cab'] else .585; q = c.surf(mt, .7)
        for s in (-1, 1):
            p.box('paint', s * (q.x + .13), q.y, q.z + .05, .22, .12, .15, 0xffffff, .045); p.box('chrome', s * (q.x + .13), q.y + .058, q.z + .068, .17, .012, .11, 0xc8d4da, .01); p.tube('trim', [(s * (q.x - .03), q.y, q.z), (s * (q.x + .08), q.y, q.z + .07)], .02, 6, 0x111214)
        for t in [S['bp'] + .035] + ([S['bp'] - .19] if S['seats'] > 1 and S['cab'] else []): c.patch('chrome', t - .018, t + .018, .5, .53, .02, 0xc8ced2, 3, 1, True, .034)
    def extras(c):
        S = c.S; p = c.p; f = c.f
        if S.get('spoiler'):
            z = c.surf(.04, 1).z; p.prism('paint', [(-.2, 0), (.12, .02), (.12, .045), (-.2, .03)], c.W * .86, 0xffffff, Matrix.Translation((0, -f(.045), z + .2)) @ Matrix.Rotation(math.pi / 2, 4, 'Z'), .006)
            for x in (-.55, .55): p.box('trim', x, -f(.05), z - .02, .035, .16, .24, 0x141618, .01, Euler((-.2, 0, 0)))
            c.patch('trim', .3, .345, .3, .56, .008, 0x0c0d0e, 4, 3)
        if S.get('wind'):
            y0 = tab(S['deck'], S['wind']) + .01; F = f(S['wind']); n = 8; hw = c.W * .41
            G = lambda a, v: ((a * lerp(hw, hw * .84, v)), -(F + .16 * (1 - a * a) - .46 * v - .02), lerp(y0, c.H, v)); V = [G(i / n * 2 - 1, v) for v in (0, .33, .66, 1) for i in range(n + 1)]; p.poly('glass', V, [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(3) for i in range(n)], 0xffffff, None, True)
            p.tube('chrome', [G(-1, v) for v in (0, .33, .66, 1)] + [G(i / n * 2 - 1, 1) for i in range(1, n)] + [G(1, v) for v in (1, .66, .33, 0)], .019, 6, 0xc8d0d4)
            for x in (-.38, .38): p.tube('chrome', [(x - .2, -f(.33), y0 - .1), (x - .19, -f(.33), y0 + .16), (x - .1, -f(.33), y0 + .24), (x + .1, -f(.33), y0 + .24), (x + .19, -f(.33), y0 + .16), (x + .2, -f(.33), y0 - .1)], .022, 6, 0xc8d0d4)
        if S.get('bed'):
            y = tab(S['deck'], .2); a, b = f(.03), f(S['cab'][0] - .015)
            for s in (-1, 1): p.tube('trim', [(s * c.W * .425, -a, y + .03), (s * c.W * .425, -b, y + .03)], .03, 6, 0x141517)
            for s in (-.7, .7): p.tube('chrome', [(s, -(b - .32), y - .1), (s * .97, -(b - .1), y + .56)], .032, 8, 0xc8ced2)
            p.tube('chrome', [(-.68, -(b - .1), y + .56), (.68, -(b - .1), y + .56)], .032, 8, 0xc8ced2)
            for x in (-.4, 0, .4): p.cyl('head', x, -(b - .06), y + .6, .075, .075, .06, 12, 0xffffff, .01, Euler((math.pi / 2, 0, 0)))
            p.tube('trim', [(-c.W * .36, -c.L / 2 - .1, .52), (c.W * .36, -c.L / 2 - .1, .52)], .04, 8, 0x16181a)
        lv = c.sp.get('livery'); H = c.H
        if lv == 'taxi':
            p.box('neon', 0, .15, H + .05, .62, .2, .17, 0xffd98a, .03); 
            for i in range(14): c.patch('trim', .32 + i * .026, .346 + i * .026, .4 + (i % 2) * .025, .425 + (i % 2) * .025, .004, 0x101112, 1, 1, True, .004)
        elif lv:
            p.box('trim', 0, .1, H + .045, 1.18, .3, .045, 0x14161a, .015); p.box('sirR', -.33, .1, H + .09, .5, .25, .11, 0xffffff, .035); p.box('sirB', .33, .1, H + .09, .5, .25, .11, 0xffffff, .035); c.patch('trim', .27, .73, .3, .42, .004, 0xf2f4f6 if lv == 'police' else 0x3a444c, 14, 2, True, .004); c.patch('trim', .27, .73, .26, .285, .004, 0x2ac4c0, 14, 1, True, .004)
            for x in (-.36, .36): p.tube('trim', [(x, -c.L / 2 - .02, .3), (x, -c.L / 2 - .1, .36), (x, -c.L / 2 - .1, .78), (x, -c.L / 2 + .02, .84)], .028, 6, 0x111315)
            for z in (.42, .58, .74): p.tube('trim', [(-c.W * .34, -c.L / 2 - .06, z), (-c.W * .3, -c.L / 2 - .1, z), (c.W * .3, -c.L / 2 - .1, z), (c.W * .34, -c.L / 2 - .06, z)], .02, 6, 0x111315)
            p.tube('trim', [(.5, .9, H - .02), (.5, .96, H + .55)], .006, 4, 0x111111)
        p.box('trim', 0, 0, S['low'] - .02, c.W * .7, c.L * .86, .06, 0x0b0c0d)
    def build(c):
        c.body(); 
        if c.S['cab']: c.cabin()
        c.interior(); c.lights(); c.extras(); return c.p
def wheel(r, w, style='car'):
    p = Part(); R = Matrix.Rotation(math.pi / 2, 4, 'Y'); h = w / 2; rr = r * (.72 if style == 'moto' else .67); tyre = [(rr, -h * .8), (rr * 1.05, -h * .96), (r * .93, -h), (r * .985, -h * .84), (r, -h * .7)]
    for g in (-.32, .32): tyre += [(r, h * (g - .06)), (r - .012, h * (g - .04)), (r - .012, h * (g + .04)), (r, h * (g + .06))]
    tyre += [(r, h * .7), (r * .985, h * .84), (r * .93, h), (rr * 1.05, h * .96), (rr, h * .8)]; p.lathe('wheel', tyre, 26, 0x17181a, R)
    sil = 0xc4ccd0 if style != 'truck' else 0xd8dcde
    for s in (1, -1): p.lathe('wheel', [(rr, s * h * .84), (rr * .97, s * h * .9), (rr * .93, s * h * .8), (rr * .9, s * h * .3)][:: s], 26, sil, R)
    p.cyl('wheel', 0, 0, -h * .1, rr * .62, rr * .62, h * .2, 20, 0x6a7074, 0, Euler((0, math.pi / 2, 0))) if style != 'truck' else p.lathe('wheel', [(rr * .9, h * .3), (rr * .6, h * .35), (rr * .5, h * .75), (.02, h * .8)], 20, sil, R)
    n = {'car': 5, 'sport': 10, 'moto': 6, 'suv': 6, 'truck': 0}[style]
    for s in ((1, -1) if style == 'moto' else (1, -1)):
        for i in range(n): 
            m = Matrix.Rotation(i / n * 2 * math.pi, 4, 'X') @ Matrix.Translation((s * h * .62, 0, 0)); wd = rr * {5: .3, 6: .2, 10: .11}[n]; V = [(-.018, -wd * .5, rr * .12), (-.018, wd * .5, rr * .12), (-.012, wd * .36, rr * .95), (-.012, -wd * .36, rr * .95), (.016, -wd * .36, rr * .14), (.016, wd * .36, rr * .14), (.02, wd * .2, rr * .94), (.02, -wd * .2, rr * .94)]
            V = [m @ Vector((x * s, y, z)) for x, y, z in V]; F = [(4, 5, 6, 7), (0, 3, 2, 1), (0, 1, 5, 4), (1, 2, 6, 5), (3, 0, 4, 7)]
            def b(t): q = [t.verts.new(v) for v in V]; [t.faces.new([q[k] for k in f]) for f in F]; bmesh.ops.recalc_face_normals(t, faces=t.faces[:])
            p.add(b, 'wheel', sil)
        p.cyl('wheel', s * h * .62, 0, -.03, rr * .17, rr * .14, .06, 12, 0x3a4044, 0, Euler((0, s * math.pi / 2, 0)))
    return p
def moto():
    s = SP['colibri']; r = s['r']; z = s['wb'] / 2; p = Part(); V = lambda x, f, h: (x, -f, h)
    def pod(mat, secs, col=0xffffff, seg=14):  # loft de seções (f, altura, meia-larg, meia-alt)
        def b(t):
            R = [[t.verts.new((math.cos(a) * w * (1 - .25 * max(0, -math.sin(a))), -f, h + math.sin(a) * k)) for a in [i / seg * 2 * math.pi for i in range(seg)]] for f, h, w, k in secs]
            for A, B in zip(R, R[1:]): [t.faces.new((A[i], A[(i + 1) % seg], B[(i + 1) % seg], B[i])) for i in range(seg)]
            t.faces.new(R[0]); t.faces.new(R[-1]); bmesh.ops.recalc_face_normals(t, faces=t.faces[:])
        p.add(b, mat, col, None, None, True)
    pod('paint', [(-.08, .86, .07, .05), (0, .88, .13, .1), (.14, .92, .17, .13), (.28, .92, .17, .13), (.38, .88, .12, .1), (.44, .85, .06, .05)])
    pod('paint', [(.36, .8, .1, .12), (.5, .82, .17, .17), (.62, .83, .16, .15), (.72, .82, .11, .1), (.79, .8, .04, .04)]); pod('paint', [(.52, .58, .15, .2), (.36, .46, .17, .19), (.1, .4, .16, .15), (-.12, .4, .12, .1), (-.2, .4, .05, .05)])
    pod('trim', [(-.04, .83, .1, .035), (-.2, .82, .13, .05), (-.38, .85, .12, .05), (-.48, .88, .08, .035)], 0x16171a); pod('paint', [(-.36, .84, .11, .06), (-.55, .9, .1, .055), (-.75, .97, .06, .04), (-.86, 1.0, .02, .02)])
    pod('trim', [(-.5, .93, .08, .03), (-.68, .97, .07, .035), (-.76, .99, .03, .02)], 0x1a1b1e); p.box('steel', 0, -.02, .26, .3, .42, .3, 0x4a5055, .05); p.cyl('steel', 0, -.12, .5, .12, .11, .2, 14, 0x8a9298, .015, Euler((-.4, 0, 0)))
    for i in range(5): p.box('steel', 0, -.12 - i * .004, .52 + i * .032, .27, .25, .012, 0x9aa2a8, .004)
    for q in (-1, 1):
        p.tube('steel', [V(q * .095, z + .0, r), V(q * .095, z - .2, .74)], .032, 10, 0xb8a04a); p.tube('chrome', [V(q * .095, z - .15, .62), V(q * .095, z - .28, .98)], .024, 10, 0xd0d6da); p.tube('trim', [V(q * .1, -z, r), V(q * .1, -.36, r + .1), V(q * .09, -.1, r + .14)], [.028, .036, .04], 8, 0x2a2e32)
        p.tube('chrome', [V(q * .12, z - .27, .97), V(q * .24, z - .31, .985), V(q * .34, z - .37, .97)], .015, 8, 0x22262a); p.tube('trim', [V(q * .25, z - .32, .985), V(q * .36, z - .385, .965)], .022, 8, 0x0c0d0e); p.tube('steel', [V(q * .26, z - .28, .98), V(q * .37, z - .3, .96)], .008, 5, 0xc0c8cc); p.tube('trim', [V(q * .12, .58, .92), V(q * .3, .5, 1.02)], .009, 5, 0x111111); p.box('trim', q * .33, -.48, 1.0, .13, .03, .075, 0x141516, .02); p.tube('steel', [V(q * .1, -.1, .36), V(q * .26, -.12, .34)], .013, 6, 0x9aa2a8); p.cyl('steel', q * .135, -z, r - .02, .1, .1, .008, 18, 0xa8b0b4, 0, Euler((0, math.pi / 2, 0)))
        c = Matrix.Translation((q * .07, -.79 if 0 else -.765, .8))
    p.tube('chrome', [V(.12, .2, .32), V(.15, .05, .24), V(.16, -.2, .26), V(.17, -.4, .38)], .024, 8, 0xc8a878); p.tube('steel', [V(.17, -.4, .38), V(.17, -.72, .56)], [.05, .062], 12, 0x3a3f44); p.tube('trim', [V(-.07, .0, r + .02), V(-.07, -z, r + .06)], .012, 4, 0x111111); p.tube('trim', [V(-.07, .0, r + .1), V(-.07, -z, r + .11)], .012, 4, 0x111111); p.tube('steel', [V(0, -.3, .42), V(0, -.42, .76)], .035, 10, 0xc8302c)
    pod('head', [(.735, .845, .1, .04), (.77, .835, .085, .032), (.785, .83, .05, .02)]); p.box('tail', 0, .85, .97, .13, .04, .04, 0xffffff, .012); p.box('trim', 0, .9, .78, .16, .02, .14, 0x101112, .01); p.tube('trim', [V(0, -.8, .96), V(0, -.9, .8)], .012, 5, 0x101112)
    n = 6; G = lambda a, v: (a * lerp(.15, .1, v), -(lerp(.66, .44, v) + .05 * (1 - a * a)), lerp(.92, 1.13, v)); W = [G(i / n * 2 - 1, v) for v in (0, .5, 1) for i in range(n + 1)]; p.poly('glass', W, [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(2) for i in range(n)], 0xffffff, None, True)
    for a0, F in ((.35, z), (-.2, -z)):
        A = [a0 + i / 8 * 1.7 for i in range(9)]; X = (-.07, 0, .07); W = [(x, -(F + math.cos(math.pi / 2 + (a - 1.2)) * (r + .035)), r + math.sin(math.pi / 2 + (a - 1.2)) * (r + .035 + (.012 if x == 0 else 0))) for a in A for x in X]; p.poly('paint', W, [(i * 3 + j, i * 3 + j + 1, i * 3 + j + 4, i * 3 + j + 3) for i in range(8) for j in range(2)], 0xffffff, None, True)
    p.box('neon', 0, -.5, .99, .13, .015, .06, 0x2ac4c0); return p
def truck():
    s = SP['jamanta']; L, W, r, wb = s['L'], s['W'], s['r'], s['wb']; p = Part(); zf = L / 2; Y = lambda f: -f
    p.box('trim', -.42, Y(-.2), .62, .16, L * .94, .24, 0x1c1f22, .02); p.box('trim', .42, Y(-.2), .62, .16, L * .94, .24, 0x1c1f22, .02)
    for f in (-3.4, -2.2, -1, .4, 1.6): p.box('trim', 0, Y(f), .66, .8, .12, .16, 0x1c1f22)
    prof = [(0, .72), (1.86, .72), (1.86, 1.86), (1.62, 2.86), (1.5, 2.98), (.1, 2.98), (0, 2.88)]; p.prism('paint', [(-(a), b) for a, b in prof], W * .96, 0xffffff, Matrix.Translation((0, Y(zf - 1.92), 0)) @ Matrix.Rotation(math.pi / 2, 4, 'Z'), .05)
    F = lambda h: zf - 1.92 + (1.86 if h < 1.86 else lerp(1.86, 1.62, (h - 1.86))); g = .02
    p.poly('glass', [(-W * .44, Y(F(1.9) + g), 1.9), (W * .44, Y(F(1.9) + g), 1.9), (W * .42, Y(F(2.74) + g), 2.74), (-W * .42, Y(F(2.74) + g), 2.74)], [(0, 1, 2, 3)]); p.tube('trim', [(-W * .45, Y(F(1.88) + g), 1.88), (W * .45, Y(F(1.88) + g), 1.88), (W * .43, Y(F(2.76) + g), 2.76), (-W * .43, Y(F(2.76) + g), 2.76), (-W * .45, Y(F(1.88) + g), 1.88)], .02, 5, 0x101112)
    for q in (-1, 1):
        x = q * (W * .48 + .006); V = [(x, Y(zf - .3), 1.9), (x, Y(zf - 1.35), 1.9), (x, Y(zf - 1.35), 2.74), (x, Y(zf - .52), 2.74)]; p.poly('glass', V if q < 0 else V[::-1], [(0, 1, 2, 3)]); p.tube('trim', V + [V[0]], .018, 5, 0x101112); p.box('trim', x, Y(zf - .82), 1.2, .012, 1.18, .015, 0x0b0b0c); 
        for f in (zf - .2, zf - 1.42): p.box('trim', x, Y(f), .95, .012, .014, 1.8, 0x0b0b0c)
        p.box('chrome', x + q * .02, Y(zf - 1.25), 1.62, .03, .2, .035, 0xc8ced2, .01); p.box('trim', q * (W / 2 + .2), Y(zf - .12), 1.75, .1, .22, .62, 0x141618, .04); p.box('chrome', q * (W / 2 + .2), Y(zf - .24), 1.8, .08, .012, .5, 0xc0ccd2); p.tube('trim', [(q * W * .47, Y(zf - .25), 2.3), (q * (W / 2 + .18), Y(zf - .14), 2.3)], .02, 6, 0x141618); p.tube('trim', [(q * W * .47, Y(zf - .25), 1.85), (q * (W / 2 + .18), Y(zf - .14), 1.85)], .02, 6, 0x141618)
        p.box('trim', q * W * .37, Y(zf + .0), .92, .5, .08, .3, 0x111315, .03); p.box('head', q * W * .37, Y(zf + .035), .96, .42, .05, .22, 0xffffff, .03); p.box('tail', q * W * .4, Y(-zf - .01), .74, .34, .05, .15, 0xffffff, .015); p.cyl('steel', q * W * .4, Y(.95), .42, .27, .27, 1.05, 20, 0xc0c8cc, .03, Euler((math.pi / 2, 0, 0))); 
        for k in range(3): p.box('steel', q * W * .47, Y(zf - 1.0), .5 + k * .3, .22, .5, .03, 0x8a9298, .008)
        p.box('trim', q * W * .4, Y(-zf + .5), .22, .42, .03, .42, 0x0e0f10); p.tube('steel', [(q * W * .47, Y(-.1), .5), (q * W * .47, Y(-1.35), .5)], .03, 6, 0x9aa2a8); p.tube('steel', [(q * W * .47, Y(-.1), .78), (q * W * .47, Y(-1.35), .78)], .03, 6, 0x9aa2a8)
        for f in (wb / 2, -wb / 2): p.tube('trim', [(q * (W / 2 - .06), Y(f + math.cos(a) * (r + .1)), r + math.sin(a) * (r + .1)) for a in [math.pi * i / 10 for i in range(11)]], .05, 6, 0x141618)
    p.box('trim', 0, Y(zf + .02), .42, W * .98, .24, .36, 0x25282b, .05); p.box('trim', 0, Y(zf - .02), 1.12, W * .62, .06, .62, 0x0d0e0f, .02)
    for i in range(5): p.box('chrome', 0, Y(zf + .02), 1.17 + i * .11, W * .58, .03, .04, 0xa8b0b4, .01)
    for x in (-.8, -.4, 0, .4, .8): p.box('lampGlow', x, Y(zf - .42), 2.98, .13, .08, .06, 0xffffff, .02)
    bz, bl, bw = -.98, L - 2.1, W; p.box('metal', 0, Y(bz), .92, bw, bl, 2.42, 0xf4f2ec, .0)
    for f in (bz - bl / 2, bz + bl / 2):
        for q in (-1, 1): p.box('steel', q * bw / 2, Y(f), .9, .1, .1, 2.48, 0xb8c0c4, .015)
        for z in (.88, 3.3): p.box('steel', 0, Y(f), z, bw + .06, .1, .09, 0xb8c0c4, .015)
    for q in (-1, 1):
        for z in (.88, 3.3): p.box('steel', q * bw / 2, Y(bz), z, .1, bl, .09, 0xb8c0c4, .015)
        p.box('paint', q * (bw / 2 + .035), Y(bz), 1.75, .01, bl * .84, .62, 0x2a9d9a); p.box('paint', q * (bw / 2 + .037), Y(bz), 1.6, .01, bl * .84, .1, 0xe8573a); p.box('steel', q * .3, Y(-zf + .015), 1.0, .025, .04, 2.2, 0x8a9298, .008); p.box('steel', q * .6, Y(-zf + .0), 1.0, bw * .46, .03, 2.25, 0xe4e6e4, .01)
    p.box('trim', 0, Y(zf - 1.1), 1.0, W * .84, .5, .55, 0x17181a, .05)
    for q in (-.55, .55): p.box('trim', q, Y(zf - 1.35), 1.35, .52, .5, .16, 0x2a2622, .05); p.box('trim', q, Y(zf - 1.62), 1.45, .5, .15, .95, 0x2a2622, .05)
    p.tube('trim', [(.55 + math.cos(a) * .22, Y(zf - .85 + math.sin(a) * .06), 1.72 + math.sin(a) * .2) for a in [i / 16 * 2 * math.pi for i in range(17)]], .018, 6, 0x0b0c0d); p.tube('steel', [(-W * .4, Y(zf - 2.0), .8), (-W * .4, Y(zf - 2.0), 3.35), (-W * .4, Y(zf - 2.12), 3.5)], .07, 10, 0xc0c8cc); return p
def hull(p, L, W, H, sheer, mat, col, deckc, n=22, stripe=None):
    prof = lambda t: (W / 2) * (1 if t < .5 else max(.012, math.cos((t - .5) / .5 * 1.55) ** .72)); S = []
    for i in range(n + 1): t = i / n; w = prof(t); k = sheer * t * t; f = (t - .5) * L + max(0, t - .7) * .0; S.append((f, w, k))
    sec = [(0, -.45), (.45, -.36), (.8, -.2), (.86, -.17), (.93, .3), (1, 1), (1.02, 1.02)]
    def b(t):
        R = [[t.verts.new((x * w * q, -(f + (max(0, z) * .35 * (i / n) ** 4)), z * H if z > 0 else z * (1 - (i / n) ** 5 * .9) + k * .55)) if z <= 0 else t.verts.new((x * w * q, -(f + z * .5 * (i / n) ** 4), z * H + k)) for q in (1,) for x, z in sec] + [t.verts.new((-x * w, -(f + (max(0, z) * .5 * (i / n) ** 4)), z * H + k if z > 0 else z * (1 - (i / n) ** 5 * .9) + k * .55)) for x, z in sec[:0:-1]] for i, (f, w, k) in enumerate(S)]; m = len(R[0])
        for A, B in zip(R, R[1:]): [t.faces.new((A[j], A[(j + 1) % m], B[(j + 1) % m], B[j])) for j in range(m) if j != len(sec) - 1]
        t.faces.new(R[0]); t.faces.new(R[-1]); bmesh.ops.recalc_face_normals(t, faces=t.faces[:])
    p.add(b, mat, col, None, None, True); V = [(sd * w * .97, -(f + .45 * (i / n) ** 4), H + k - .06) for i, (f, w, k) in enumerate(S) for sd in (-1, 1)]; p.poly('wood', V, [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)[::1] for i in range(n)], deckc)
    for sd in (-1, 1): p.tube('trim', [(sd * w * 1.02, -(f + .5 * (i / n) ** 4), H + k + .0) for i, (f, w, k) in enumerate(S)], .04, 6, stripe or 0x2a9d9a)
    return S
def speedboat():
    s = SP['tainha']; L, W = s['L'], s['W']; p = Part(); Y = lambda f: -f; hull(p, L, W, .92, .34, 'paint', 0xffffff, 0xd8b890); p.box('trim', 0, Y(-1.35), .84, W * .8, 3.5, .06, 0x3a3f44, .02)
    p.prism('paint', [(-1.9, 0), (0, 0), (0, .3), (-.35, .42), (-1.5, .22), (-1.9, .06)], W * .78, 0xffffff, Matrix.Translation((0, Y(2.45), .98)) @ Matrix.Rotation(-math.pi / 2, 4, 'Z'), .05); n = 10; G = lambda a, v: (a * lerp(.92, .74, v), Y(.92 + .5 * (1 - a * a) - .42 * v), lerp(1.3, 1.78, v)); Q = [G(i / n * 2 - 1, v) for v in (0, .5, 1) for i in range(n + 1)]; p.poly('glass', Q, [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(2) for i in range(n)], 0xffffff, None, True); p.tube('chrome', [G(i / n * 2 - 1, 1) for i in range(n + 1)], .018, 6, 0xd0d6da)
    for x in (-.5, .5): p.box('trim', x, Y(-.25), .9, .56, .55, .24, 0xf2ead8, .07); p.box('trim', x, Y(-.56), 1.05, .56, .16, .6, 0xf2ead8, .07); p.box('trim', x, Y(-.64), 1.12, .4, .03, .4, 0x2a9d9a, .02)
    p.box('trim', 0, Y(-2.3), .9, 1.8, .72, .24, 0xf2ead8, .08); p.box('trim', 0, Y(-2.66), 1.05, 1.8, .18, .5, 0xf2ead8, .08); p.box('trim', 0, Y(.58), .95, 1.75, .35, .42, 0x25292d, .06); m = Matrix.Translation((.5, Y(.34), 1.28)) @ Matrix.Rotation(-1.0, 4, 'X'); p.tube('chrome', [m @ Vector((math.cos(a) * .18, math.sin(a) * .18, 0)) for a in [i / 16 * 2 * math.pi for i in range(17)]], .016, 6, 0x1a1c1e)
    for x in (-.42, .42): p.box('trim', x, Y(-3.72), .62, .46, .62, .62, 0x1c2024, .12); p.box('paint', x, Y(-3.72), 1.0, .47, .5, .08, 0xffffff, .03); p.box('steel', x, Y(-3.72), -.35, .13, .28, 1.0, 0x9aa2a8, .04); p.cyl('steel', x, Y(-3.86), -.34, .15, .15, .05, 10, 0x6a7276, 0, Euler((math.pi / 2, 0, 0)))
    for q in (-1, 1): p.tube('chrome', [(q * 1.0, Y(1.0), 1.0), (q * 1.0, Y(1.1), 1.32), (q * .72, Y(2.7), 1.5), (q * .1, Y(3.72), 1.62)], .018, 6, 0xd4dadd); [p.tube('chrome', [(q * x, Y(f), .95 + h * .1), (q * x, Y(f), 1.32 + h)], .014, 5, 0xd4dadd) for x, f, h in ((.88, 1.9, .09), (.55, 3.0, .2))]
    p.tube('chrome', [(-1.0, Y(-1.1), .95), (-.95, Y(-1.35), 2.3), (.95, Y(-1.35), 2.3), (1.0, Y(-1.1), .95)], .035, 8, 0xd4dadd); p.box('paint', 0, Y(-1.05), 2.32, 1.9, 1.5, .06, 0xffffff, .025); p.box('head', 0, Y(3.66), 1.18, .16, .08, .06, 0xffffff, .02); p.box('tail', 0, Y(-3.55), 1.0, .2, .05, .05, 0xffffff, .015); return p
def trawler():
    s = SP['saveiro']; L, W = s['L'], s['W']; p = Part(); Y = lambda f: -f; hull(p, L, W, 1.3, .7, 'paint', 0xffffff, 0xb89870, stripe=0xf2ead8); p.box('trim', 0, Y(.6), 1.22, 2.05, 2.6, 1.05, 0xf4f0e4, .05); p.box('trim', 0, Y(.6), 2.95, 2.05, 2.6, .2, 0xf4f0e4, .04)
    for x in (-.98, .98):
        for f in (-.65, .6, 1.85): p.box('trim', x, Y(f), 2.2, .1, .12, .8, 0xf4f0e4, .02)
    p.box('glass', 0, Y(1.86), 2.25, 1.86, .03, .72); [p.box('glass', x, Y(.6), 2.25, .03, 2.4, .72) for x in (-.99, .99)]; p.box('paint', 0, Y(.55), 3.14, 2.5, 3.2, .1, 0xffffff, .04); p.box('trim', 0, Y(-.72), 1.25, .75, .04, 1.65, 0x7a5236, .02)
    p.tube('wood', [(0, Y(-.4), 3.2), (0, Y(-.5), 5.9)], [.07, .045], 8, 0xd8a84a); p.tube('wood', [(0, Y(-.5), 3.6), (0, Y(-3.8), 4.9)], [.055, .035], 8, 0xd8a84a); [p.tube('trim', [(0, Y(-.5), 5.8), q], .01, 4, 0x222222) for q in ((0, Y(4.6), 2.15), (-1.4, Y(-3.9), 1.4), (1.4, Y(-3.9), 1.4), (0, Y(-3.8), 4.9))]
    p.cyl('steel', 0, Y(-1.5), 1.3, .3, .3, .5, 16, 0x5a6266, .03); p.box('trim', -.5, Y(-3), 1.25, .9, .7, .5, 0xe07a2a, .05); p.box('trim', .55, Y(-2.9), 1.25, .8, .8, .42, 0x3f7a8a, .05); r = random.Random(4)
    for i in range(14): a = r.random() * 6.28; p.tube('trim', [(.1 + math.cos(a + q * .5) * (.25 + .04 * q), Y(-3.8 + math.sin(a + q * .5) * .28), 1.28 + .025 * i) for q in range(6)], .022, 4, 0x3f8f7a)
    for q in (-1, 1):
        for f in (-2.6, -.6, 1.4): p.lathe('trim', [(.09, -.12), (.2, -.09), (.24, 0), (.2, .09), (.09, .12)], 14, 0x1a1b1c, Matrix.Translation((q * W * .53, Y(f), 1.0)) @ Matrix.Rotation(math.pi / 2, 4, 'Y'))
        p.tube('chrome', [(q * 1.3, Y(2.0), 1.6), (q * 1.25, Y(2.1), 2.2), (q * .75, Y(3.7), 2.5), (0, Y(4.75), 2.75)], .022, 6, 0xd4dadd)
    p.lathe('trim', [(.17, -.05), (.27, -.05), (.3, 0), (.27, .05), (.17, .05)], 18, 0xe8573a, Matrix.Translation((1.05, Y(-.2), 2.0)) @ Matrix.Rotation(math.pi / 2, 4, 'Y')); p.box('head', 0, Y(1.5), 3.26, .26, .12, .14, 0xffffff, .03); p.box('tail', 0, Y(-4.6), 1.35, .3, .06, .07, 0xffffff, .02); return p
def make(ids):
    out = []
    for id in ids:
        s = SP[id]; p = moto() if s['body'] == 'moto' else truck() if s['body'] == 'truck' else speedboat() if s['body'] == 'speedboat' else trawler() if s['body'] == 'trawler' else Car(id).build(); o = p.object(id, 38); bake_ao(o, .7, .9, 14, s['kind'] != 'boat'); out.append(o)
        if 'r' in s: w = wheel(s['r'], .15 if s['kind'] == 'moto' else .34 if s['body'] == 'truck' else s['r'] * .68, 'moto' if s['kind'] == 'moto' else 'truck' if s['body'] == 'truck' else 'sport' if s['body'] in ('sport', 'cabrio') else 'suv' if s['body'] in ('suv', 'pickup') else 'car').object(id + '_wheel', 40); bake_ao(w, .6, .2, 10, False); out.append(w)
        l = o.copy(); l.data = o.data.copy(); l.name = id + '_lod'; bpy.context.scene.collection.objects.link(l); m = l.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, 2600 / tris(o)); select(l); bpy.ops.object.modifier_apply(modifier='d'); out.append(l)
    return out
if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; reset(); ids = [q for q in a if q in SP] or list(SP); obs = make(ids); tag = os.environ.get('TAG', 'test'); export(obs, 'veh_' + tag)
    PC = [0xe07a1f, 0x0f7f7a, 0xd8dde0, 0xe9c33b, 0x1d4e89, 0xa81f24, 0xf2ead8, 0xa81f24, 0x1f8f88, 0xf2b632, 0x1c3f66, 0x20262c, 0xe58fb0, 0x2a6b7a]
    vis = []
    for i, id in enumerate(ids):  # cena de conferência: pintura e rodas no lugar
        o = bpy.data.objects[id]; s = SP[id]; col, row = i % 5, i // 5; X, Yy = (col - 2) * 4.6, row * 9.5; o.location = (X, Yy, 0); vis.append(o); pm = bpy.data.materials.new('pt' + id); pm.use_nodes = True; b = pm.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*srgb(PC[list(SP).index(id)]), 1); b.inputs['Metallic'].default_value = .45; b.inputs['Roughness'].default_value = .3; b.inputs['Coat Weight'].default_value = 1
        for k, m in enumerate(o.data.materials):
            if m.name in ('body', 'paint'): o.data.materials[k] = pm
            if m.name in ('glass', 'tail'):
                bb = m.node_tree.nodes['Principled BSDF']; [m.node_tree.links.remove(q) for q in list(bb.inputs['Base Color'].links)]; bb.inputs['Base Color'].default_value = (.02, .03, .035, 1) if m.name == 'glass' else (.5, .01, .01, 1); bb.inputs['Alpha'].default_value = .72 if m.name == 'glass' else 1; bb.inputs['Roughness'].default_value = .05
        if 'r' in s:
            w = bpy.data.objects[id + '_wheel']; tx = s['W'] / 2 - .17
            for f in (1, -1):
                for q in ((0,) if s['kind'] == 'moto' else (1, -1)): v = w.copy(); v.location = (X + q * tx, Yy - f * s['wb'] / 2, s['r']); bpy.context.scene.collection.objects.link(v); vis.append(v)
        o.rotation_euler = (0, 0, 0)
    if '--norender' not in a:
        n = len(ids); render(f'{ROOT}/renders/' + 'veh_' + tag + '.png', vis, (9, -11, 6) if n < 5 else (15, -17, 14), ((min(n, 5) - 1) / 2 * 4.6 - 9.2 + (0 if n > 4 else 0), (n - 1) // 5 * 4.75, .4), 40 if n < 5 else 36, (1500, 850), 32)
        if os.environ.get('BACK'): render(f'{ROOT}/renders/veh_{tag}_b.png', vis, (vis[0].location.x - 5, 7.5, 3), (vis[0].location.x + 2, 0, .5), 40, (1500, 850), 32)
