"""Superfícies PBR que se repetem: modeladas em 3D e renderizadas em projeção ortográfica (cor, normal, ORM).
Saída: assets/tex/sur_<nome>_{c,n,o}.png. Eixo Y negativo = para fora da superfície."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); os.environ.setdefault('SIZE', '1024'); from facades import *; import numpy as np
def walk():  # 4 m: placas de 1 m com cantos gastos
    f = Fac(4, 4, 11); f.box(mat('junta', 0x5c574f, .95), 2, .3, 0, 5, .5, 4, 0); T = [mat(f'p{i}', c, .86) for i, c in enumerate((0xb4ada1, 0xaca598, 0xbbb4a8, 0xa9a295, 0xb6ae9f))]
    for i in range(4):
        for j in range(4): f.box(f.r.choice(T), i + .5, .06 + f.r.uniform(-.006, .006), j + .008, .984, .1, .984, .014)
    f.box(mat('chiclete', 0x4a4640, .9), 1.32, .008, 2.7, .03, .01, .03, .004); f.out('walk', 'sur')
def wood():  # 3 m: dez tábuas com veios e pregos
    f = Fac(3, 3, 12); f.box(mat('vao', 0x1c130c, .95), 1.5, .3, 0, 4, .4, 3, 0); T = [mat(f'w{i}', c, .82) for i, c in enumerate((0xa8805a, 0x9a7450, 0xb48c66, 0x8f6b4a, 0xad8862))]; ng = mat('prego', 0x55504a, .4, .8)
    for j in range(10):
        z = j * .3; c = f.r.uniform(.6, 2.4)
        for a, b in ((c - 3, c), (c, c + 3)):
            if a < 0: a = 0
            if b > 3: b = 3
            f.box(f.r.choice(T), (a + b) / 2, .05 + f.r.uniform(-.006, .006), z + .006, b - a - .008, .09, .288, .012); [f.box(ng, x, .003, z + dz, .014, .012, .014, .004) for x in (a + .05, b - .05) for dz in (.07, .22)]
        for k in range(16): f.box(mat('veio', 0x6e5038, .9), f.r.uniform(0, 3), .0045, z + f.r.uniform(.03, .27), f.r.uniform(.2, .9), .004, f.r.uniform(.002, .005), 0)
    f.out('wood', 'sur')
def tile():  # 2,4 m: telha colonial, 8 colunas x 6 fiadas
    f = Fac(2.4, 2.4, 13, 1); T = [mat(f't{i}', c, .84) for i, c in enumerate((0xc8704a, 0xb8603e, 0xd48058, 0xa85636, 0xc06a48))]; f.box(mat('fundo', 0x3a1c12, .95), 1.2, .3, 0, 3.4, .2, 2.4, 0); w = .3; h = .4
    def half(x, z, conv, m):
        def b(t):
            R = []
            for k in range(6):
                v = k / 5; zz = z + v * (h + .07) - .05; rr = (.098 if conv else .1) * (1 - .12 * v); y0 = (.07 if conv else .16) + v * .055
                R.append([t.verts.new((x + math.cos(a) * rr, y0 - (math.sin(a) * rr if conv else -math.sin(a) * rr * .8), zz)) for a in [math.pi * i / 9 for i in range(10)]] + [t.verts.new((x + math.cos(a) * rr * .85, y0 - (math.sin(a) * rr * .85 if conv else -math.sin(a) * rr * .65) , zz)) for a in [math.pi * i / 9 for i in range(9, -1, -1)]])
            for A, B_ in zip(R, R[1:]): [t.faces.new((A[i], A[(i + 1) % 20], B_[(i + 1) % 20], B_[i])) for i in range(20)]
            t.faces.new(R[0]); bmesh.ops.recalc_face_normals(t, faces=t.faces[:])
        f.add(m, b)
    for i in range(8):
        for j in range(6): half(i * w + .075, j * h, True, f.r.choice(T)); half(i * w + .225, j * h, False, f.r.choice(T))
    f.out('tile', 'sur')
def grass():  # 3 m vistos de cima: 11 mil lâminas espalhadas; cor em tons neutros (o terreno tinge)
    f = Fac(3, 3, 14); f.box(mat('terra', 0x4c4c4c, .97), 1.5, .5, 0, 4, .1, 3, 0); r = f.r; M = [mat(f'g{i}', c, .85) for i, c in enumerate((0x9c9c9c, 0xb0b0b0, 0x868686, 0xc6c6c6, 0x727272))]
    for m in M:
        def b(t):
            for _ in range(2300):
                x, z = r.uniform(0, 3), r.uniform(0, 3); a = r.random() * 6.283; L = r.uniform(.05, .13); w = r.uniform(.003, .006); d = Vector((math.cos(a), 0, math.sin(a))); n = Vector((-d.z, 0, d.x)); p = Vector((x, .4, z)); up = r.uniform(.05, .2); q = [p - n * w, p + n * w, p + d * L * .55 + n * w * .8 + Vector((0, -up * .8, 0)), p + d * L * .55 - n * w * .8 + Vector((0, -up * .8, 0)), p + d * L + Vector((0, -up, 0))]; v = [t.verts.new(k) for k in q]; t.faces.new(v[:4]); t.faces.new((v[3], v[2], v[4]))
            bmesh.ops.recalc_face_normals(t, faces=t.faces[:])
            for fc in t.faces:
                fc.normal_update()
                if fc.normal.y > 0: fc.normal_flip()
        f.add(m, b)
    def norm(c, noise, rng): g = c.mean(2, keepdims=True); g = .5 + (g - g.mean()) * .75; return np.repeat(np.clip(g, .08, .95), 3, 2)
    f.out('grass', 'sur', norm)
def asphalt():  # 4 m: brita aparente
    f = Fac(4, 4, 15, 1); f.box(mat('piche', 0x3c3d40, .93), 2, .3, 0, 5, .56, 4, 0); r = f.r; M = [mat(f'a{i}', c, .9) for i, c in enumerate((0x4c4d50, 0x5c5d60, 0x46474a, 0x6e6e70, 0x545559))]
    for m in M:
        def b(t):
            for _ in range(2600): s = r.uniform(.007, .02); bmesh.ops.create_icosphere(t, subdivisions=1, radius=s, matrix=Matrix.Translation((r.uniform(0, 4), .022, r.uniform(0, 4))) @ Euler((r.random() * 6, r.random() * 6, 0)).to_matrix().to_4x4() @ Matrix.Diagonal((1, .7, .75, 1)))
        f.add(m, b)
    f.out('asphalt', 'sur')
def fabric():  # 4 cm: trama sarja (só o relevo é usado)
    f = Fac(4, 4, 16, 1); m = mat('fio', 0xc8c8c8, .9); f.box(mat('fd', 0x707070, .95), 2, .4, 0, 5, .2, 4, 0); n = 8; st = 4 / n
    for i in range(n):
        for j in range(n):
            for dz in range(2): x = (i + .5) * st + dz * st * .5; z = (j + (i % 4) * .5 + dz * .5) * st; f.add(m, lambda t: bmesh.ops.create_uvsphere(t, u_segments=12, v_segments=8, radius=1, matrix=Matrix.Translation((x % 4, .12 + dz * .05, z % 4)) @ Matrix.Rotation(.6, 4, 'Y') @ Matrix.Diagonal((st * .2, .12, st * .46, 1))))
    f.out('fabric', 'sur')
def rock():  # 2 m: estratos e fissuras em blocos irregulares
    f = Fac(2, 2, 17); f.box(mat('fresta', 0x4a4640, .95), 1, .3, 0, 3, .3, 2, 0); r = f.r; M = [mat(f'r{i}', c, .92) for i, c in enumerate((0x9a948a, 0x8c867c, 0xa8a298, 0x7e786f, 0x948c7e))]
    for _ in range(420):
        s = r.uniform(.05, .22); x, z = r.uniform(0, 2), r.uniform(0, 2); q = Euler((r.uniform(-.4, .4), r.uniform(-.5, .5), r.uniform(-.4, .4))).to_matrix().to_4x4(); w = r.uniform(.6, 1.6)
        def b(t): bmesh.ops.create_cube(t, size=1, matrix=Matrix.Translation((x, .16 - s * .2, z)) @ q @ Matrix.Diagonal((s * w, s * .7, s, 1))); bmesh.ops.bevel(t, geom=t.edges[:], offset=s * .08, segments=2, affect='EDGES', profile=.5)
        f.add(r.choice(M), b)
    f.out('rock', 'sur')
if __name__ == '__main__':
    for n in sys.argv[sys.argv.index('--') + 1:]: globals()[n]()
