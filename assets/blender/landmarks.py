"""Marcos de MARÉ NEON (aviões, guindaste, farol, fazenda, aeroporto, barcos...) -> assets/glb/landmarks.glb + assets/renders/landmarks.png.
Uso: blender -b -t 2 --python-exit-code 1 -P assets/blender/landmarks.py [-- --no-render --only=a,b]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.dont_write_bytecode = True
from props import *

WHITE, TEAL, CORAL, DARK, NAVY, ORANGE = 0xf4f4ef, 0x2a9d9a, 0xe8574a, 0x2b3136, 0x1c2c4a, 0xe07a2a
V3 = Vector

def loft(p, rings, mat, color, style=None, caps=True, smooth=True):
    """liga anéis fechados; style(i, k) -> (material, cor) ou None por face."""
    n = len(rings[0]); tags = []
    def f(t):
        R = [[t.verts.new(v) for v in r] for r in rings]
        for i, (A, B) in enumerate(zip(R, R[1:])):
            for k in range(n): t.faces.new((A[k], A[(k + 1) % n], B[(k + 1) % n], B[k])); tags.append((i, k))
        if caps: t.faces.new(R[0][::-1]); t.faces.new(R[-1]); tags.extend([(-1, -1), (len(rings), -1)])
        bmesh.ops.recalc_face_normals(t, faces=t.faces[:])
    fs = p.add(f, mat, color, None, None, smooth)
    if style:
        for face, tag in zip(fs, tags):
            s = style(*tag)
            if s: p.paint([face], s[0], s[1], None, smooth)
    return fs

def oval(y, rx, rz, zc, n, power=1., x0=0.):
    """anel no plano xz; k=0 em +x, k=n/4 no topo. power<1 deixa mais quadrado."""
    sp = lambda v: math.copysign(abs(v) ** power, v)
    return [V3((x0 + sp(math.cos(k * TAU / n)) * rx, y, zc + sp(math.sin(k * TAU / n)) * rz)) for k in range(n)]

FOIL = ((0, 0), (.03, .55), (.12, .9), (.3, 1), (.6, .72), (1, .04), (.6, -.28), (.3, -.42), (.1, -.36), (.02, -.22))
def wing(p, secs, color, mat='paint', style=None, vertical=False):
    """secs: [(vão, y_bordo_ataque, corda, z_ou_x, espessura)]."""
    rings = []
    for s, y, c, z, t in secs:
        rings.append([V3((z + b * t / 2, y + a * c, s)) if vertical else V3((s, y + a * c, z + b * t / 2)) for a, b in FOIL])
    return loft(p, rings, mat, color, style, True, True)

def lathe_y(p, mat, prof, seg, color, x=0, z=0):
    """torno em torno do eixo y; prof: [(raio, y)]."""
    return p.lathe(mat, prof, seg, color, Matrix.Translation((x, 0, z)) @ Matrix.Rotation(-PI / 2, 4, 'X'))

def wheel(p, x, y, z, r, w, seg=12, hub=0xb8c0c4):
    m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(PI / 2, 4, 'Y')
    p.lathe('paint', [(r * .5, -w / 2), (r * .85, -w / 2), (r, -w * .28), (r, w * .28), (r * .85, w / 2), (r * .5, w / 2)], seg, 0x202226, m)
    p.lathe('steel', [(0, -w * .56), (r * .52, -w * .42)], seg, hub, m); p.lathe('steel', [(r * .52, w * .42), (0, w * .56)], seg, hub, m)

def quad(p, mat, pts, color):
    return ngon(p, mat, pts, color)

def both(p, mat, pts, color):
    quad(p, mat, pts, color); quad(p, mat, pts[::-1], color)

def prism_y(p, mat, outline, y0, y1, color, bevel=0):
    return p.prism(mat, outline, y1 - y0, color, Matrix.Translation((0, (y0 + y1) / 2, 0)), bevel)

# ---------- avião de linha ----------
def airliner():
    p = Part(); n = 24
    S = [(-15, .08, .08, 2.95), (-14.7, .55, .5, 3.0), (-14, 1.0, .95, 3.1), (-13, 1.42, 1.4, 3.22), (-11.6, 1.74, 1.78, 3.34), (-10, 1.88, 1.9, 3.4),
         (-4, 1.9, 1.9, 3.4), (2, 1.9, 1.9, 3.4), (6, 1.88, 1.88, 3.42), (8.5, 1.66, 1.68, 3.6), (11, 1.22, 1.28, 3.92), (13.4, .68, .74, 4.25), (14.7, .34, .38, 4.38), (15, .14, .16, 4.4)]
    def st(i, k):
        a = (k + .5) * 360 / n
        if 210 < a < 330: return ('paint', TEAL)                      # barriga
        if i == 2 and 30 < a < 150 and not 82 < a < 98: return ('glassy', 0x35525e)  # cabine
        if i >= 11: return ('paint', 0xc9cfd2)
        return None
    loft(p, [oval(y, rx, rz, z, n) for y, rx, rz, z in S], 'paint', WHITE, st)
    def side_x(z, rx=1.9, rz=1.9, zc=3.4): return rx * math.sqrt(max(0, 1 - ((z - zc) / rz) ** 2))
    for s in (-1, 1):
        def patch(y0, y1, z0, z1, mat, col, off):
            pts = [(s * (side_x(z0) + off), y0, z0), (s * (side_x(z0) + off), y1, z0), (s * (side_x(z1) + off), y1, z1), (s * (side_x(z1) + off), y0, z1)]
            quad(p, mat, pts if s > 0 else pts[::-1], col)
        for i in range(27):
            y = -9 + i * .57
            if i in (12, 13): continue
            a, b, c, d = y, y + .3, 3.72, 4.14
            pts = [(a + .08, c), (b - .08, c), (b, (c + d) / 2), (b - .08, d), (a + .08, d), (a, (c + d) / 2)]
            P = [(s * (side_x(z) + .035), yy, z) for yy, z in pts]; quad(p, 'glassy', P if s > 0 else P[::-1], 0x2c4450)
        patch(-10.4, 6.2, 3.3, 3.44, 'paint', TEAL, .03); patch(-10.4, 6.2, 3.16, 3.23, 'paint', CORAL, .03)
        for y in (-10.1, 6.6):   # portas
            for ya, yb, za, zb in ((y, y + .06, 2.7, 4.35), (y + .9, y + .96, 2.7, 4.35), (y, y + .96, 4.35, 4.41), (y, y + .96, 2.64, 2.7)): patch(ya, yb, za, zb, 'paint', 0x8a949a, .04)
        # asas, motores, trem
        wing(p, [(s * 1.5, -3.6, 6.4, 2.45, .78), (s * 5.6, -1.5, 3.9, 2.72, .48), (s * 14.6, 3.6, 1.5, 3.3, .2)], 0xd6dbde)
        wing(p, [(s * 14.55, 3.6, 1.5, 3.3, .18), (s * 14.95, 4.2, 1.1, 3.75, .14), (s * 15.25, 5.0, .55, 4.75, .07)], TEAL)
        for x, yy in ((4.0, .3), (7.8, 2.0), (11.2, 3.9)):
            lathe_y(p, 'paint', [(0, yy), (.16, yy + .5), (.14, yy + 1.8), (0, yy + 3.0)], 6, 0xb8c0c4, s * x, 2.5 + (x - 4) * .075 - .16)
        ex, ez = s * 5.4, 1.72
        lathe_y(p, 'paint', [(.7, -4.0), (.86, -3.82), (.98, -3.1), (.96, -2.0), (.78, -1.1), (.62, -.85)], 16, WHITE, ex, ez)
        lathe_y(p, 'steel', [(.66, -3.55), (.7, -4.0), (.79, -4.04), (.86, -3.82)], 16, 0xc4ccd0, ex, ez)
        lathe_y(p, 'paint', [(.98, -3.0), (.985, -2.55)], 16, TEAL, ex, ez)
        lathe_y(p, 'paint', [(0, -3.5), (.66, -3.55)], 16, 0x16181b, ex, ez)
        lathe_y(p, 'steel', [(0, -4.0), (.2, -3.75), (.24, -3.5)], 10, 0x8d949a, ex, ez)
        for k in range(9):
            a = k * TAU / 9; beam(p, 'steel', (ex + .2 * math.cos(a), -3.53, ez + .2 * math.sin(a)), (ex + .63 * math.cos(a + .25), -3.53, ez + .63 * math.sin(a + .25)), .1, .015, 0x6f767c)
        lathe_y(p, 'steel', [(.62, -.85), (.45, -.3), (.2, -.2), (0, .35)], 12, 0x6f767c, ex, ez)
        prism_side = [(-2.9, 2.55), (-.7, 2.72), (.8, 2.55), (-1.4, 2.3), (-2.6, 2.5)]
        p.prism('paint', [(y, z) for y, z in prism_side], .2, 0xc4ccd0, Matrix.Translation((ex, 0, 0)) @ Matrix.Rotation(PI / 2, 4, 'Z'))
        wing(p, [(s * .7, 10.4, 3.2, 4.15, .34), (s * 6.0, 13.6, 1.25, 4.6, .14)], 0xd6dbde)
        x = s * 2.3
        rod(p, 'steel', (x, .9, 2.4), (x, .9, .55), .14, 0x9aa2a8, 8, False); beam(p, 'steel', (x, .9, 1.4), (s * 1.3, .9, 2.0), .08, .08, 0x8d949a)
        rod(p, 'steel', (x - .42, .9, .55), (x + .42, .9, .55), .07, 0x6f767c, 6)
        for dx in (-.36, .36): wheel(p, x + dx, .9, .55, .55, .36, 10)
        p.box('paint', s * 2.75, .9, .9, .06, 1.15, 1.3, WHITE)
    wing(p, [(4.7, 8.4, 5.4, 0, .34), (6.0, 10.4, 3.9, 0, .34), (10.6, 13.6, 1.9, 0, .16)], TEAL, vertical=True)
    wing(p, [(7.7, 11.9, .95, 0, .34), (8.6, 12.5, .9, 0, .31)], CORAL, vertical=True)
    rod(p, 'steel', (0, -10.6, 2.0), (0, -10.6, .4), .1, 0x9aa2a8, 8); rod(p, 'steel', (-.3, -10.6, .4), (.3, -10.6, .4), .05, 0x6f767c, 6)
    for x in (-.24, .24): wheel(p, x, -10.6, .4, .4, .22, 10)
    for x in (-.45, .45): p.box('paint', x, -10.6, .85, .05, .9, .8, WHITE)
    ico(p, 'neon', (0, -1, 5.34), (.12, .18, .1), 0xff3b30)
    return finish(p, 'airliner', sa=40, ao=.4, dist=1.2)

def ico(p, mat, c, s, color, sub=1):
    return p.add(lambda t: bmesh.ops.create_icosphere(t, subdivisions=sub, radius=1), mat, color, Matrix.Translation(c) @ Matrix.Diagonal((*s, 1)), None, True)

# ---------- monomotor ----------
def propPlane():
    p = Part(); n = 16
    S = [(-5.0, .48, .46, 1.62), (-4.55, .62, .62, 1.65), (-3.5, .66, .70, 1.68), (-2.55, .68, .72, 1.72), (-1.7, .70, .98, 1.98), (-.4, .70, 1.0, 2.0), (.8, .66, .95, 1.97),
         (2.0, .46, .66, 1.86), (3.4, .26, .42, 1.86), (5.0, .1, .2, 1.95), (5.5, .03, .07, 1.98)]
    def st(i, k):
        a = (k + .5) * 360 / n
        if i in (3,) and 25 < a < 155: return ('glassy', 0x35525e)
        if i in (4, 5) and (8 < a < 68 or 112 < a < 172): return ('glassy', 0x35525e)
        if 225 < a < 315: return ('paint', CORAL)
        if i == 0: return ('paint', CORAL)
        return None
    loft(p, [oval(y, rx, rz, z, n, .82) for y, rx, rz, z in S], 'paint', WHITE, st)
    for s in (-1, 1):
        for y0, y1 in ((-1.72, -1.66), (-.45, -.37), (.74, .82)): beam(p, 'paint', (s * .7, y0, 2.2), (s * .55, y1, 2.85), .06, .05, WHITE)
        for a, b, c in ((2.04, 2.12, CORAL), (1.9, 1.95, NAVY)):
            P = [(s * .712, -2.4, a - .2), (s * .712, .9, a - .2), (s * .69, .9, b - .2), (s * .712, -2.4, b - .2)]; both(p, 'paint', P, c)
        wing(p, [(s * .35, -1.75, 1.75, 2.98, .24), (s * 4.6, -1.7, 1.65, 3.12, .2)], WHITE)
        wing(p, [(s * 4.6, -1.7, 1.65, 3.12, .2), (s * 6.3, -1.55, 1.35, 3.18, .14), (s * 6.55, -1.3, .9, 3.19, .06)], CORAL)
        beam(p, 'paint', (s * .62, -1.1, 1.3), (s * 3.3, -1.15, 3.0), .07, .14, 0xc4ccd0, .02)
        beam(p, 'paint', (s * .55, -1.6, 1.25), (s * 1.45, -1.75, .42), .1, .18, 0xc4ccd0, .03)
        wheel(p, s * 1.5, -1.75, .34, .34, .2, 12)
        lathe_y(p, 'paint', [(0, -2.3), (.16, -2.15), (.24, -1.85), (.22, -1.45), (0, -.95)], 10, CORAL, s * 1.5, .46)
        wing(p, [(s * .2, 3.9, 1.3, 2.0, .14), (s * 2.3, 4.35, .8, 2.05, .08)], WHITE)
    wing(p, [(2.05, 3.55, 1.85, 0, .14), (3.75, 4.75, .85, 0, .07)], TEAL, vertical=True)
    wheel(p, 0, 4.55, .9, .17, .12, 8); beam(p, 'steel', (0, 4.2, 1.7), (0, 4.55, .9), .05, .08, 0x8d949a)
    lathe_y(p, 'paint', [(0, -5.55), (.14, -5.43), (.24, -5.15), (.25, -5.0)], 12, CORAL, 0, 1.62)
    for a in (.5, .5 + PI):
        d = V3((math.cos(a), 0, math.sin(a))); o = V3((0, -5.12, 1.62)); s_ = V3((-d.z, 0, d.x))
        V = [o + d * .15 - s_ * .06, o + d * .7 - s_ * .13, o + d * 1.22 - s_ * .07, o + d * 1.22 + s_ * .07, o + d * .7 + s_ * .12, o + d * .15 + s_ * .06]
        both(p, 'paint', V[:6], DARK)
        both(p, 'paint', [o + d * 1.22 - s_ * .07, o + d * 1.33, o + d * 1.22 + s_ * .07], 0xf2c14e)
    for x in (-.3, .3): lathe_y(p, 'paint', [(0, -5.02), (.13, -5.01)], 8, 0x16181b, x, 1.6)
    for s in (-1, 1): rod(p, 'steel', (s * .35, -3.6, 1.1), (s * .42, -3.2, .95), .06, 0x55606a, 6, True)
    ico(p, 'neon', (6.5, -1.0, 3.19), (.08, .12, .06), 0x39e07a); ico(p, 'neon', (-6.5, -1.0, 3.19), (.08, .12, .06), 0xff3b30)
    return finish(p, 'propPlane', sa=40, ao=.4, dist=.8)

# ---------- guindaste portuário ----------
def truss(p, y0, y1, hw, z0, z1, bays, col, chord=.3, web=.09):
    for x in (-hw, hw):
        for z in (z0, z1): beam(p, 'paint', (x, y0, z), (x, y1, z), chord, chord, col)
    ys = [y0 + (y1 - y0) * i / bays for i in range(bays + 1)]
    for i, (a, b) in enumerate(zip(ys, ys[1:])):
        for x in (-hw, hw):
            rod(p, 'paint', (x, a, z0), (x, a, z1), web, col, 3); rod(p, 'paint', (x, a, z0 if i % 2 else z1), (x, b, z1 if i % 2 else z0), web, col, 3)
        rod(p, 'paint', (-hw, a, z1), (hw, a, z1), web, col, 3); rod(p, 'paint', (-hw if i % 2 else hw, a, z1), (hw if i % 2 else -hw, b, z1), web, col, 3)
        rod(p, 'paint', (-hw, a, z0), (hw, a, z0), web, col, 3)

def crane():
    p = Part(); col = ORANGE; dk = 0xb85f1c
    for x in (-8, 8):
        for y in (-11, 11):
            cbox(p, 'paint', x, y, 1.1, 1.1, 1.1, 26.6, col, .1)
            cbox(p, 'paint', x, y, .72, 1.5, 3.2, .55, DARK, .08)
            for dy in (-.95, .95): wheel(p, x, y + dy, .42, .42, .5, 8, 0x6f767c)
            p.box('paint', x, y, 1.5, 1.14, 1.14, .4, 0xf2c14e)
        for z, h in ((14, .8), (26.8, 1.3)):
            cbox(p, 'paint', x, 0, z, .8, 22, h, col, .08)
        for a, b in (((x, -10.6, 2), (x, 0, 14)), ((x, 10.6, 2), (x, 0, 14)), ((x, -10.6, 14.8), (x, 0, 26.8)), ((x, 10.6, 14.8), (x, 0, 26.8))): beam(p, 'paint', a, b, .4, .4, dk)
    for y in (-11, 11):
        cbox(p, 'paint', 0, y, 26.8, 17.1, 1.0, 1.3, col, .1)
        for s in (-1, 1): beam(p, 'paint', (s * 7.6, y, 22), (s * 2.6, y, 26.9), .4, .4, dk)
    truss(p, -50, 20, 1.5, 28.45, 30.6, 20, col)
    for y in (-11, 11): cbox(p, 'paint', 0, y, 27.9, 4.4, 1.4, .55, DARK, .08)
    # casa de máquinas
    cbox(p, 'paint', 0, 11.5, 30.8, 6.6, 8.6, 3.8, 0xf2efe8, .25)
    cbox(p, 'paint', 0, 11.5, 34.55, 6.9, 8.9, .3, DARK, .08)
    for s in (-1, 1):
        for i in range(4): p.box('glassy', s * 3.31, 8.6 + i * 1.7, 32.5, .04, 1.1, 1.0, 0x5f8a96)
    for i in range(4): p.box('paint', 0, 15.82, 31.4 + i * .42, 4.4, .05, .18, 0x8a8f94)
    p.box('paint', 0, 11.5, 31.2, 6.64, 8.64, .3, CORAL)
    # torre em A e tirantes
    for s in (-1, 1):
        beam(p, 'paint', (s * 1.6, -3.5, 30.6), (s * .5, 1, 40), .5, .5, col)
        beam(p, 'paint', (s * 1.6, 6.5, 30.6), (s * .5, 1, 40), .5, .5, col)
        rod(p, 'steel', (s * .5, 1, 40), (s * 1.5, -46, 30.6), .09, 0x3a4046, 4); rod(p, 'steel', (s * .5, 1, 40), (s * 1.5, -26, 30.6), .09, 0x3a4046, 4)
        rod(p, 'steel', (s * .5, 1, 40), (s * 1.5, 19.5, 30.6), .09, 0x3a4046, 4)
    cbox(p, 'paint', 0, 1, 39.7, 1.7, .9, .6, col, .08); ico(p, 'neon', (0, 1, 40.6), (.22, .22, .22), 0xff3b30)
    # carrinho, cabine, cabos e spreader
    ty = -32
    cbox(p, 'paint', 0, ty, 27.6, 3.8, 3.4, .7, DARK, .1)
    cbox(p, 'paint', 1.9, ty - 1.2, 25.4, 2.0, 2.2, 2.2, 0xf2efe8, .2)
    p.box('glassy', 1.9, ty - 2.32, 25.65, 1.7, .06, 1.5, 0x5f8a96); p.box('glassy', 2.92, ty - 1.2, 25.9, .06, 1.8, 1.2, 0x5f8a96)
    for x in (-1.2, 1.2):
        for y in (ty - .9, ty + .9): rod(p, 'steel', (x, y, 27.6), (x * 2, y, 16.4), .045, 0x2b2f33, 3)
    cbox(p, 'paint', 0, ty, 15.6, 6.2, 2.4, .8, 0xf2c14e, .12)
    for x in (-2.9, 2.9):
        for y in (-1.05, 1.05): p.box('paint', x, ty + y, 15.2, .3, .3, .45, DARK)
    # escada numa perna e guarda-corpo da lança
    for dx in (-.3, .3): rod(p, 'steel', (8 + dx, -11.75, 2.2), (8 + dx, -11.75, 27), .05, 0x3a4046, 3)
    for i in range(20): z = 2.5 + i * 1.23; quad(p, 'steel', [(7.7, -11.75, z), (8.3, -11.75, z), (8.3, -11.75, z + .09), (7.7, -11.75, z + .09)], 0x3a4046)
    for x in (-2.1, 2.1):
        rod(p, 'steel', (x, -50, 29.6), (x, 6, 29.6), .045, 0xf2c14e, 3)
        quad_pts = [(x - .35, -50, 28.5), (x + .35, -50, 28.5), (x + .35, 6, 28.5), (x - .35, 6, 28.5)]; both(p, 'steel', quad_pts, 0x55606a)
        for i in range(9): rod(p, 'steel', (x, -49.8 + i * 7, 28.5), (x, -49.8 + i * 7, 29.6), .04, 0xf2c14e, 3)
    for y in (-50, 20): cbox(p, 'paint', 0, y, 28.3, 3.4, .5, 2.5, DARK, .08)
    return finish(p, 'crane', sa=40, ao=.45, dist=1.2)

# ---------- farol ----------
def lighthouse():
    p = Part(); n = 14
    p.lathe('concrete', [(3.0, 0), (3.0, .45), (2.75, .6), (2.62, .62)], n, 0x9c968c)
    R = lambda z: 2.6 - (z - .6) / 12.4 * .9
    zs = [.6, 3.0, 4.8, 6.8, 8.6, 10.6, 12.4, 12.75]
    for i, (a, b) in enumerate(zip(zs, zs[1:])):
        p.lathe('plaster', [(R(a), a), (R(b), b)], n, CORAL if i in (1, 3, 5) else 0xf7f5ee)
    for z in (3.0, 6.8, 10.6): p.lathe('plaster', [(R(z) + .002, z - .1), (R(z) + .1, z), (R(z) + .002, z + .1)], n, 0xf7f5ee)
    # porta e janelas
    door = [(-.6, .6), (.6, .6), (.6, 2.25), (.42, 2.55), (0, 2.7), (-.42, 2.55), (-.6, 2.25)]
    p.prism('plaster', [(x * 1.25, .6 + (z - .6) * 1.08) for x, z in door], .35, 0xd8d2c4, Matrix.Translation((0, -2.48, 0)))
    p.prism('wood', door, .35, 0x2a7d7a, Matrix.Translation((0, -2.54, 0)))
    ico(p, 'steel', (.33, -2.74, 1.55), (.07, .07, .07), 0xd8b32a)
    for z, a in ((4.0, -PI / 2), (7.7, -PI / 2 + 1.9), (9.6, -PI / 2), (5.6, -PI / 2 - 1.9)):
        m = Matrix.Rotation(a + PI / 2, 4, 'Z') @ Matrix.Translation((0, -R(z) + .02, z))
        p.prism('plaster', [(-.34, -.06), (.34, -.06), (.34, .72), (0, .98), (-.34, .72)], .16, 0xd8d2c4, m)
        p.prism('glassy', [(-.23, .05), (.23, .05), (.23, .66), (0, .84), (-.23, .66)], .2, 0x4a6a78, m)
        p.add(lambda t: bmesh.ops.create_cube(t, size=1, matrix=Matrix.Diagonal((.8, .24, .1, 1))), 'plaster', 0xbdb6a8, m @ Matrix.Translation((0, -.02, -.1)))
    # sacada
    p.lathe('concrete', [(1.72, 12.6), (2.0, 12.75), (2.4, 12.95), (2.4, 13.12), (1.4, 13.14)], n, 0xe4dfd4)
    for k in range(12):
        a = k * TAU / 12; c, s = math.cos(a), math.sin(a)
        rod(p, 'steel', (2.28 * c, 2.28 * s, 13.1), (2.28 * c, 2.28 * s, 14.05), .035, DARK, 4)
    for z in (13.6, 14.05): p.tube('steel', [(2.28 * math.cos(k * TAU / 12), 2.28 * math.sin(k * TAU / 12), z) for k in range(13)], .032 if z < 14 else .05, 3, DARK, False)
    # lanterna
    p.lathe('paint', [(1.45, 13.12), (1.45, 13.45), (1.36, 13.5)], 12, DARK)
    p.lathe('glassy', [(1.32, 13.5), (1.32, 15.0)], 12, 0xbfe6ee)
    for k in range(8):
        a = k * TAU / 8; rod(p, 'paint', (1.34 * math.cos(a), 1.34 * math.sin(a), 13.45), (1.34 * math.cos(a), 1.34 * math.sin(a), 15.05), .04, DARK, 4)
    p.lathe('lampGlow', [(0, 13.65), (.3, 13.75), (.5, 14.1), (.5, 14.45), (.3, 14.8), (0, 14.9)], 8, 0xfff0cf)
    p.cyl('steel', 0, 0, 13.14, .25, .18, .52, 8, 0x8d949a)
    p.lathe('paint', [(1.4, 14.98), (1.7, 15.08), (1.66, 15.18), (1.25, 15.55), (.7, 15.85), (.22, 15.98), (.18, 16.1)], 12, CORAL)
    ico(p, 'paint', (0, 0, 16.2), (.24, .24, .2), DARK); rod(p, 'steel', (0, 0, 16.3), (0, 0, 16.65), .03, DARK, 4, True, .008)
    return finish(p, 'lighthouse', sa=40, ao=.45, dist=1.0)

# ---------- celeiro, silo ----------
def plate(p, mat, x, y, z, w, h, color):
    quad(p, mat, [(x - w / 2, y, z), (x + w / 2, y, z), (x + w / 2, y, z + h), (x - w / 2, y, z + h)], color)

def window(p, x, y, z, w, h, frame=0xf2ead8, t=.14, glass=0x3a5562, mat='wood'):
    """janela numa parede voltada para -y."""
    p.box('glassy', x, y - .02, z, w, .06, h, glass)
    for zz in (z - t, z + h): plate(p, mat, x, y - .09, zz, w + 2 * t, t, frame)
    for xx in (x - w / 2 - t / 2, x + w / 2 + t / 2): plate(p, mat, xx, y - .09, z, t, h, frame)
    plate(p, mat, x, y - .09, z, t * .5, h, frame)

def barn():
    p = Part(); red = 0xc4574a; trim = 0xf2ead8
    prof = [(-8, 7), (-5.5, 9.9), (0, 11.35), (5.5, 9.9), (8, 7)]
    prism_y(p, 'wood', [(-7.9, .35), (7.9, .35), (7.9, 6.9), (5.45, 9.75), (0, 11.2), (-5.45, 9.75), (-7.9, 6.9)], -5.8, 5.8, red)
    p.box('concrete', 0, 0, 0, 16.05, 11.85, .4, 0x9c968c)
    # telhado gambrel
    for (x0, z0), (x1, z1) in zip(prof, prof[1:]):
        d = V3((x1 - x0, 0, z1 - z0)).normalized(); o = V3((-d.z, 0, d.x)) * .16
        out = .45 if abs(x0) == 8 else 0
        a = V3((x0, 0, z0)) - (d * out if x0 < 0 else V3()); b = V3((x1, 0, z1)) + (d * .45 if x1 == 8 else V3())
        V = [a + V3((0, -6.4, 0)), b + V3((0, -6.4, 0)), b + V3((0, 6.4, 0)), a + V3((0, 6.4, 0))]
        loft(p, [V, [v + o for v in V]], 'metal', 0xd4dade, smooth=False)
        m = (a + b) / 2
        for k in range(1, 9):  # costuras das chapas
            y = -6.4 + k * 12.8 / 9; up = o * 1.12; quad(p, 'metal', [a + up + V3((0, y - .05, 0)), b + up + V3((0, y - .05, 0)), b + up + V3((0, y + .05, 0)), a + up + V3((0, y + .05, 0))], 0x9aa4aa)
        for y in (-6.36, 6.36): beam(p, 'wood', a + o * .4 + V3((0, y, 0)), b + o * .4 + V3((0, y, 0)), .14, .3, trim)
    beam(p, 'metal', (0, -6.45, 11.46), (0, 6.45, 11.46), .5, .14, 0x8a979e, .03)
    for x in (-7.9, 7.9):
        for y in (-5.8, 5.8): p.box('wood', x, y, .4, .26, .26, 6.55, trim)
    for i in range(19):   # mata-juntas
        x = -7.2 + i * .8
        if abs(x) > 2.7:
            top = 6.9 + (7.9 - abs(x)) * 1.16 if abs(x) > 5.45 else 9.75 + (5.45 - abs(x)) * .266
            plate(p, 'wood', x, -5.82, .4, .09, top - .55, shade(red, .82))
    # portão principal
    p.box('wood', 0, -5.86, .35, 4.7, .1, 4.6, 0x9c3f36)
    for x in (-2.36, 0, 2.36): plate(p, 'wood', x, -5.98, .35, .2, 4.6, trim)
    for z in (.38, 2.55, 4.75): plate(p, 'wood', 0, -5.99, z, 4.9, .2, trim)
    for s in (-1, 1):
        for z0, z1 in ((.55, 2.55), (2.75, 4.75)):
            beam(p, 'wood', (s * .14, -5.93, z0), (s * 2.25, -5.93, z1), .14, .07, trim); beam(p, 'wood', (s * 2.25, -5.93, z0), (s * .14, -5.93, z1), .14, .07, trim)
        p.box('steel', s * .3, -6.02, 2.1, .09, .09, .5, DARK)
    beam(p, 'steel', (-4.8, -5.97, 5.12), (4.8, -5.97, 5.12), .08, .14, DARK)
    # porta do palheiro, roldana, janelas
    p.box('wood', 0, -5.86, 6.2, 2.0, .1, 2.2, 0x7a3028)
    for z in (6.14, 8.4): plate(p, 'wood', 0, -5.95, z, 2.25, .14, trim)
    for x in (-1.06, 0, 1.06): plate(p, 'wood', x, -5.94, 6.2, .12, 2.2, trim)
    beam(p, 'wood', (0, -5.8, 9.9), (0, -7.0, 9.9), .2, .22, 0x6a4a34); rod(p, 'steel', (0, -6.85, 9.8), (0, -6.85, 8.8), .02, DARK, 3)
    for x in (-5.2, 5.2): window(p, x, -5.82, 2.2, 1.3, 1.4)
    for y in (-2.8, 2.8):
        for s in (-1, 1):
            p.box('glassy', s * 7.92, y, 2.4, .05, 1.4, 1.3, 0x3a5562)
            p.box('wood', s * 7.95, y, 2.26, .1, 1.7, .14, trim); p.box('wood', s * 7.95, y, 3.7, .1, 1.7, .14, trim)
    cbox(p, 'wood', 0, 0, 11.15, 1.3, 1.3, .3, trim, .04)
    return finish(p, 'barn', sa=30, ao=.45, dist=1.0, weighted=False)

def silo():
    p = Part(); n = 13
    p.lathe('concrete', [(2.85, 0), (2.85, .35), (2.6, .45)], n, 0x9c968c)
    p.lathe('metal', [(2.6, .45), (2.6, 11.0)], n, 0xdfe6ea)
    for z in (2.6, 5.5, 8.4): p.lathe('steel', [(2.6, z), (2.7, z + .08), (2.6, z + .16)], n, 0x9aa4aa)
    p.lathe('steel', [(2.6, 10.9), (2.76, 10.98), (2.74, 11.12), (2.5, 11.22)], n, 0x9aa4aa)
    p.lathe('steel', [(2.55, 11.2), (2.0, 11.95), (1.2, 12.45), (.45, 12.7), (.4, 12.95), (0, 13.0)], n, 0xc8d0d4)
    for x in (-.28, .28): rod(p, 'steel', (x, -2.82, .4), (x, -2.82, 11.3), .035, 0x6f767c, 4)
    for i in range(20): z = .7 + i * .53; quad(p, 'steel', [(-.28, -2.82, z), (.28, -2.82, z), (.28, -2.82, z + .05), (-.28, -2.82, z + .05)], 0x6f767c)
    for z in (4.2, 8.6): p.tube('steel', [(.42 * math.cos(PI + k * PI / 4), -2.82 + .55 * math.sin(PI + k * PI / 4), z) for k in range(5)], .028, 3, 0x6f767c, False)
    p.tube('steel', [(2.55, 0, 11.0), (2.95, 0, 10.4), (2.95, 0, 1.6), (3.4, 0, 1.0)], .17, 6, 0x8d949a)
    p.box('paint', 0, -2.56, .5, 1.0, .2, 1.3, CORAL)
    return finish(p, 'silo', sa=40, ao=.45, dist=1.0)

# ---------- hangar e torre ----------
def hangar():
    p = Part(); W, D = 17, 15
    arc = [(-17, 0), (-17, 5)] + [(-17 * math.cos(i * PI / 10), 5 + 10 * math.sin(i * PI / 10)) for i in range(1, 10)] + [(17, 5), (17, 0)]
    def shell(y0, y1, sc, col, mat):
        V, F = [], []
        for x, z in arc: V += [(x * sc, y0, z * sc), (x * sc, y1, z * sc)]
        F = [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(len(arc) - 1)]
        p.poly(mat, V, F, col)
    shell(-D, D, 1, 0xcdd8de, 'metal'); 
    fs = shell(D, -D, .975, 0x5f6a72, 'metal')
    for y in (-10, -2.5, 5, 12):  # nervuras
        a = [(x * 1.014, z * 1.014) for x, z in arc[1:-1]]
        for (x0, z0), (x1, z1) in zip(a, a[1:]): quad(p, 'paint', [(x0, y, z0), (x1, y, z1), (x1, y + .4, z1), (x0, y + .4, z0)], 0x8a979e)
    for i, ((x0, z0), (x1, z1)) in enumerate(zip(arc, arc[1:])):  # arco da fachada
        beam(p, 'paint', (x0 * .995, -D, z0 * .995 + .02), (x1 * .995, -D, z1 * .995 + .02), .7, .7, TEAL)
    prism_y(p, 'metal', [(x * .997, z * .997) for x, z in arc], D - .4, D - .15, 0xb8c4cc)
    prism_y(p, 'metal', [(-16.6, 9.0)] + [(x * .975, z * .975) for x, z in arc[2:-2] if z * .975 > 9.0] + [(16.6, 9.0)], -D + .15, -D + .4, 0xb8c4cc)
    for s in (-1, 1): p.box('metal', s * 14.6, -D + .3, 0, 4.2, .25, 9.0, 0xb8c4cc)
    for i in range(4):  # portões de correr
        x = -9.45 + i * 6.3; y = -D + (.05 if i in (1, 2) else .3)
        p.box('metal', x, y, .1, 6.25, .22, 8.7, 0x6f8a96 if i in (1, 2) else 0x7f9aa6)
        for dx in (-2.95, 0, 2.95): plate(p, 'paint', x + dx, y - .13, .1, .18, 8.7, 0x4a5a64)
        for z in (.1, 2.9, 8.6): plate(p, 'paint', x, y - .14, z, 6.1, .2, 0x4a5a64)
        for dx in (-1.5, 1.5): plate(p, 'glassy', x + dx, y - .15, 6.3, 2.4, 1.1, 0x5f8a96)
    p.box('steel', 0, -D + .05, 8.85, 26, .55, .35, DARK)
    for x in (-5, 0, 5): p.box('glassy', x, -D + .12, 10.5, 3.6, .08, 1.5, 0x5f8a96); plate(p, 'paint', x, -D + .06, 10.35, 3.9, .15, 0x4a5a64)
    p.box('paint', 14.6, -D + .1, 0, 1.3, .12, 2.4, CORAL)
    for s in (-1, 1):
        for y in (-9, -3, 3, 9):
            P = [(s * 17.03, y + .2, 2.2), (s * 17.03, y + 2.8, 2.2), (s * 17.03, y + 2.8, 3.5), (s * 17.03, y + .2, 3.5)]; quad(p, 'glassy', P if s > 0 else P[::-1], 0x5f8a96)
        p.box('concrete', s * 17, 0, 0, .5, 30.2, .45, 0x9c968c)
    ico(p, 'lampGlow', (0, -D - .25, 9.6), (.45, .2, .18), 0xfff0cf)
    for y in (-6, 6): p.lathe('steel', [(.7, 14.9), (.65, 15.35), (.9, 15.45), (0, 15.75)], 6, 0x9aa4aa, Matrix.Translation((0, y, 0)))
    return finish(p, 'hangar', sa=30, ao=.45, dist=1.5, weighted=False)

def controlTower():
    p = Part(); n = 12
    cbox(p, 'concrete', 0, 1.2, 0, 9.5, 8.0, 3.8, 0xe8e4da, .15); p.box('paint', 0, 1.2, 3.75, 9.9, 8.4, .4, TEAL)
    for x in (-3, 3): p.box('paint', x, -2.82, 1.18, 2.04, .08, 1.64, DARK); p.box('glassy', x, -2.86, 1.3, 1.8, .06, 1.4, 0x5f8a96)
    p.lathe('concrete', [(3.1, 0), (2.7, 6), (2.35, 16), (2.3, 24.2), (2.7, 25.2)], n, 0xf2efe8)
    p.box('paint', 0, -2.98, 0, 1.6, .4, 2.7, DARK); p.box('glassy', 0, -3.2, .2, 1.2, .05, 2.1, 0x5f8a96); p.box('paint', 0, -3.3, 2.75, 2.4, 1.0, .18, CORAL)
    for z in (6, 10, 14, 18, 22):
        r = 2.7 - (z - 6) / 10 * .35 if z < 16 else 2.34
        p.box('glassy', 0, -r, z, .55, .2, 1.4, 0x4a6a78)
    for z in (20.0, 20.5): p.lathe('paint', [(2.34, z), (2.34, z + .3)], n, CORAL if z == 20 else TEAL)
    p.lathe('concrete', [(2.7, 25.2), (4.9, 25.7), (5.0, 26.05), (4.3, 26.1)], 12, 0xe4dfd4)
    p.lathe('paint', [(4.25, 26.1), (4.3, 26.6)], 12, 0xf2efe8)
    p.lathe('glassy', [(4.3, 26.6), (5.0, 29.0)], 12, 0x8fc8d4)
    for k in range(12):
        a = k * TAU / 12; c, s = math.cos(a), math.sin(a); rod(p, 'paint', (4.31 * c, 4.31 * s, 26.55), (5.02 * c, 5.02 * s, 29.05), .08, DARK, 4)
    p.lathe('paint', [(2.0, 26.2), (1.6, 27.1), (0, 27.15)], 8, 0x55606a)
    p.lathe('paint', [(5.0, 28.95), (5.55, 29.1), (5.55, 29.5), (4.6, 29.75), (1.6, 30.15), (0, 30.2)], 12, CORAL)
    p.lathe('concrete', [(0, 29.0), (5.0, 29.0)], 8, 0x8a8f94)
    for k in range(10):
        a = k * TAU / 10; rod(p, 'steel', (4.85 * math.cos(a), 4.85 * math.sin(a), 26.05), (4.85 * math.cos(a), 4.85 * math.sin(a), 26.9), .03, DARK, 3)
    p.tube('steel', [(4.85 * math.cos(k * TAU / 12), 4.85 * math.sin(k * TAU / 12), 26.9) for k in range(13)], .045, 3, DARK, False)
    rod(p, 'steel', (0, 0, 30.1), (0, 0, 31.6), .09, 0xc4ccd0, 6, True, .03); ico(p, 'neon', (0, 0, 31.65), (.18, .18, .18), 0xff3b30)
    rod(p, 'steel', (1.6, .8, 29.9), (1.6, .8, 30.9), .05, 0x9aa2a8, 4); p.box('paint', 1.6, .8, 30.9, 1.6, .18, .22, 0xf4f4ef)
    return finish(p, 'controlTower', sa=35, ao=.45, dist=1.2)

# ---------- helicóptero (sem pás) ----------
def helicopter():
    p = Part(); n = 18
    S = [(-3.7, .12, .1, -.55), (-3.5, .55, .42, -.45), (-2.95, .85, .66, -.3), (-2.2, 1.02, .84, -.17), (-1.3, 1.08, .9, -.12), (-.2, 1.08, .9, -.12), (.8, 1.02, .86, -.11), (1.6, .72, .66, .02), (2.3, .4, .42, .2), (3.0, .27, .29, .28)]
    def st(i, k):
        a = (k + .5) * 360 / n
        if i < 3 and (a < 165 or a > 375) and not 80 < a < 100: return ('glassy', 0x1f3440)
        if i < 3 and a > 340: return ('glassy', 0x1f3440)
        if i in (3, 4) and (12 < a < 58 or 122 < a < 168): return ('glassy', 0x1f3440)
        if 190 < a < 350: return ('paint', NAVY)
        return None
    loft(p, [oval(y, rx, rz, z, n, .85) for y, rx, rz, z in S], 'paint', WHITE, st)
    loft(p, [oval(y, r, r, z, 10) for y, r, z in ((2.95, .28, .28), (5.0, .2, .36), (7.0, .13, .45))], 'paint', NAVY)
    for s in (-1, 1):
        for a, b, col, off in ((-.3, -.19, CORAL, 1.09), (-.38, -.34, NAVY, 1.092)):
            both(p, 'paint', [(s * off * .985, -2.2, a), (s * off, 1.0, a), (s * off, 1.0, b), (s * off * .985, -2.2, b)], col)
        for y in (-2.15, -1.05, .2):
            p.tube('paint', [(s * 1.09 * math.cos(q) ** .85, y, -.12 + .91 * math.sin(q) ** .85) for q in (0, .35, .7, 1.05)], .022, 4, WHITE, False)
        cbox(p, 'steel', s * 1.1, -1.25, -.2, .06, .22, .05, DARK, .012)
        # esquis
        p.tube('paint', [(s * 1.15, -2.75, -1.14), (s * 1.15, -2.3, -1.4), (s * 1.15, -1.9, -1.45), (s * 1.15, 1.6, -1.45), (s * 1.15, 2.0, -1.4)], .055, 8, DARK)
        for y in (-1.6, .9): p.tube('paint', [(s * 1.15, y, -1.45), (s * 1.0, y, -1.15), (s * .55, y, -.85)], .05, 6, DARK, False)
        wing(p, [(s * .15, 5.25, .7, .38, .1), (s * 1.35, 5.55, .42, .4, .05)], WHITE)
        p.box('paint', s * 1.38, 5.78, .15, .06, .5, .55, CORAL)
    # capota do motor, mastro
    loft(p, [oval(y, rx, rz, z, 10, .7) for y, rx, rz, z in ((-1.5, .3, .1, .76), (-1.0, .62, .3, .82), (.6, .66, .34, .82), (1.6, .46, .28, .66), (2.4, .2, .14, .5))], 'paint', WHITE)
    for s in (-1, 1): lathe_y(p, 'steel', [(.17, 1.0), (.18, 1.75), (.13, 1.75), (0, 1.6)], 10, 0x55606a, s * .42, .84)
    p.cyl('steel', 0, -.2, 1.05, .2, .14, .12, 10, 0x55606a); p.cyl('steel', 0, -.2, 1.15, .07, .07, .2, 8, 0x9aa2a8)
    p.cyl('steel', 0, -.2, 1.27, .15, .15, .08, 8, DARK)
    wing(p, [(.45, 6.35, 1.05, 0, .14), (1.95, 7.1, .5, 0, .07)], NAVY, vertical=True)
    wing(p, [(-.35, 6.75, .5, 0, .07), (.45, 6.45, .75, 0, .1)], NAVY, vertical=True)
    rod(p, 'steel', (.06, 6.95, .5), (.34, 6.95, .5), .09, 0x6f767c, 8, True); ico(p, 'paint', (.4, 6.95, .5), (.07, .1, .1), CORAL)
    # holofote, giroflex, FLIR
    ico(p, 'paint', (0, -2.9, -1.02), (.2, .24, .2), DARK); ico(p, 'lampGlow', (0, -3.12, -1.04), (.11, .05, .11), 0xfff6e0)
    p.box('paint', 0, -2.85, -.95, .1, .1, .12, DARK)
    for x, c in ((-.16, 0xff2d2d), (.16, 0x2d6bff)): cbox(p, 'neon', x, 1.75, .9, .24, .28, .13, c, .05)
    ico(p, 'neon', (0, 7.05, 1.98), (.06, .08, .06), 0xff3b30)
    rod(p, 'steel', (0, 4.2, .2), (0, 4.45, -.2), .02, DARK, 3)
    ob = finish(p, 'helicopter', sa=40, ao=.5, dist=.7, ground=False)
    return ob

# ---------- barcos ----------
def hull_loft(p, L, W, deck, col, boot, stripe, bottom=-.4, N=10, full=.45, deckcol=0xd8b98a):
    """casco com proa em -y; devolve função (t) -> (y, meia-boca, altura do convés), t=0 popa."""
    def at(t):
        w = W / 2 * (.9 + .1 * min(1, t / .3) if t < full else max(.02, math.cos((t - full) / (1 - full) * PI / 2) ** .75))
        return L / 2 - t * L, w, deck + .45 * t * t * deck / 1.15
    rings = []
    for i in range(N + 1):
        t = i / N; y, w, h = at(t); kb = bottom * (1 - .55 * max(0, (t - .7) / .3))
        side = [(w * .08, kb), (w * .62, kb * .72), (w * .88, -.02), (w * .93, .12), (w * .99, h * .62), (w * 1.02, h - .1), (w * 1.0, h)]
        rings.append([V3((x, y, z)) for x, z in side] + [V3((-x, y, z)) for x, z in side[::-1]])
    def st(i, k):
        if k in (2, 10): return ('paint', boot)
        if k in (0, 1, 11, 12, 13): return ('paint', shade(boot, .6))
        if k in (5, 7): return ('paint', stripe)
        if k == 6: return ('wood', deckcol)
        return None
    loft(p, rings, 'paint', col, st, True, True)
    for s in (-1, 1):  # verdugo
        for i in range(N):
            (y0, w0, h0), (y1, w1, h1) = at(i / N), at((i + 1) / N)
            P = [(s * (w0 + .04), y0, h0 - .08), (s * (w1 + .04), y1, h1 - .08), (s * (w1 + .02), y1, h1 + .05), (s * (w0 + .02), y0, h0 + .05)]
            quad(p, 'paint', P[::-1] if s > 0 else P, 0xd8d4c8)
    return at

def yacht():
    p = Part(); at = hull_loft(p, 8.6, 2.8, 1.15, 0xfbfbf8, NAVY, TEAL)
    def sec(y, w, z0, z1, taper=.8):
        return [V3((w, y, z0)), V3((w * taper, y, z1 - .08)), V3((w * taper * .7, y, z1)), V3((-w * taper * .7, y, z1)), V3((-w * taper, y, z1 - .08)), V3((-w, y, z0))]
    # cabine com para-brisa inclinado
    loft(p, [sec(-2.35, .72, 1.18, 1.32, .9), sec(-1.35, .9, 1.16, 1.55, .9)], 'paint', 0xf7f7f4, smooth=False)
    loft(p, [sec(-1.35, .9, 1.55, 1.57, .95), sec(-.55, .86, 1.5, 2.25, .82)], 'glassy', 0x3f6a7a, smooth=False)
    loft(p, [sec(-1.35, .92, 1.15, 1.55, .97), sec(1.0, .94, 1.15, 1.55, .97)], 'paint', 0xf7f7f4, smooth=False)
    loft(p, [sec(-.55, .86, 1.55, 2.25, .82), sec(.75, .86, 1.55, 2.25, .82)], 'glassy', 0x3f6a7a, smooth=False)
    cbox(p, 'paint', 0, .2, 2.22, 1.66, 1.85, .14, 0xf7f7f4, .06)
    for s in (-1, 1):
        for y in (-.55, .2, .95): beam(p, 'paint', (s * .86, y, 1.52), (s * .72, y, 2.24), .06, .06, 0xf7f7f4)
        beam(p, 'paint', (s * .78, .8, 2.3), (s * .5, 1.2, 2.95), .08, .16, 0xf7f7f4, .02)
        # guarda-corpo da proa
        pts = [(s * at(t)[1] * .9, at(t)[0], at(t)[2] + .55) for t in (.5, .65, .8, .92, .985)]
        p.tube('steel', pts, .025, 5, 0xd8dde0, False)
        for t in (.5, .65, .8, .92): rod(p, 'steel', (s * at(t)[1] * .9, at(t)[0], at(t)[2]), (s * at(t)[1] * .9, at(t)[0], at(t)[2] + .55), .02, 0xd8dde0, 4)
        p.box('paint', s * .62, 2.55, 1.1, .55, .55, .3, 0xf4efe2); p.box('paint', s * .62, 2.87, 1.3, .55, .14, .45, TEAL)
    cbox(p, 'paint', 0, 3.6, 1.12, 2.1, .55, .34, 0xf4efe2, .09)
    cbox(p, 'paint', 0, 1.2, 2.9, 1.15, .22, .12, 0xf7f7f4, .04); p.lathe('paint', [(.22, 3.0), (.2, 3.1), (0, 3.14)], 10, 0xe8e8e4, Matrix.Translation((0, 1.2, 0)))
    rod(p, 'steel', (0, 1.25, 3.05), (0, 1.35, 4.0), .022, 0xd8dde0, 4, True, .008)
    p.box('wood', 0, 4.45, .12, 2.2, .45, .09, 0xc9955c)
    cbox(p, 'paint', 0, 4.55, .3, .42, .5, .62, DARK, .14); beam(p, 'paint', (0, 4.5, .3), (0, 4.6, -.3), .12, .2, DARK, .03)
    ico(p, 'neon', (.5, -3.3, 1.55), (.05, .07, .05), 0x39e07a); ico(p, 'neon', (-.5, -3.3, 1.55), (.05, .07, .05), 0xff3b30)
    return finish(p, 'yacht', sa=40, ao=.45, dist=.6, ground=False)

def sailboat():
    p = Part(); at = hull_loft(p, 9.0, 2.7, .85, 0xfbfbf8, 0x8a2f28, NAVY, -.45, 12, .42)
    def sec(y, w, z0, z1): return [V3((w, y, z0)), V3((w * .82, y, z1 - .05)), V3((w * .5, y, z1)), V3((-w * .5, y, z1)), V3((-w * .82, y, z1 - .05)), V3((-w, y, z0))]
    loft(p, [sec(-2.0, .45, .9, 1.05), sec(-1.3, .72, .86, 1.35), sec(1.2, .82, .84, 1.4)], 'paint', 0xf7f7f4, smooth=False)
    for s in (-1, 1):
        for y in (-.8, 0, .8): P = [(s * .815, y - .25, 1.0), (s * .815, y + .25, 1.0), (s * .755, y + .25, 1.18), (s * .755, y - .25, 1.18)]; quad(p, 'glassy', P if s > 0 else P[::-1], 0x2c4450)
    cbox(p, 'wood', 0, .35, 1.38, .6, .7, .06, 0xc9955c, .02)
    # mastro, retranca, vela ferrada, estais
    rod(p, 'steel', (0, -.9, 1.1), (0, -.9, 11.0), .085, 0xd8dde0, 8, True, .05)
    rod(p, 'steel', (0, -.85, 2.35), (0, 2.6, 2.2), .06, 0xd8dde0, 6, True)
    pts = [(0, -.7 + i * .41, 2.46 - .018 * i + (.035 if i % 2 else 0)) for i in range(9)]
    p.tube('paint', pts, [.09, .2, .15, .19, .14, .18, .13, .14, .06], 6, 0xf2ead8)
    for i in (1, 4, 7): p.tube('paint', [(.21 * math.cos(q), pts[i][1], pts[i][2] - .02 + .21 * math.sin(q)) for q in [k * TAU / 8 for k in range(9)]], .022, 3, TEAL, False)
    bow = at(.985)
    for a, b in (((0, -.9, 10.9), (0, bow[0], bow[2] + .05)), ((0, -.9, 10.9), (0, 4.4, .9)), ((0, -.9, 7.5), (1.2, -.6, .95)), ((0, -.9, 7.5), (-1.2, -.6, .95)), ((0, 2.55, 2.2), (0, 3.6, .95))):
        rod(p, 'steel', a, b, .012, 0x8d949a, 3)
    rod(p, 'paint', (0, bow[0] + .1, bow[2] + .15), (0, -1.55, 8.7), .075, 0xf2ead8, 6, True, .03)
    for z in (5.2, 8.0): rod(p, 'steel', (-.55, -.9, z), (.55, -.9, z), .022, 0xd8dde0, 4)
    ico(p, 'neon', (0, -.9, 11.1), (.06, .06, .08), 0xfff0cf)
    ngon(p, 'paint', [(0, -.9, 10.95), (0, -.35, 10.82), (0, -.9, 10.65)], CORAL); ngon(p, 'paint', [(0, -.9, 10.65), (0, -.35, 10.82), (0, -.9, 10.95)], CORAL)
    # quilha, leme, cana, balaustradas
    wing(p, [(-1.6, -.45, .85, 0, .1), (-.38, -.9, 1.7, 0, .18)], 0x8a2f28, vertical=True)
    wing(p, [(-.9, 3.95, .4, 0, .05), (-.2, 3.85, .5, 0, .08)], 0x8a2f28, vertical=True)
    beam(p, 'wood', (0, 4.2, 1.15), (0, 3.15, 1.3), .06, .08, 0xc9955c)
    for s in (-1, 1):
        P = [(s * at(t)[1] * .93, at(t)[0], at(t)[2] + .55) for t in (.05, .28, .5, .72, .93)]
        p.tube('steel', P, .014, 3, 0xd8dde0, False)
        for t in (.05, .28, .5, .72, .93): rod(p, 'steel', (s * at(t)[1] * .93, at(t)[0], at(t)[2]), (s * at(t)[1] * .93, at(t)[0], at(t)[2] + .57), .02, 0xd8dde0, 3)
    return finish(p, 'sailboat', sa=40, ao=.45, dist=.6, ground=False)

# ---------- quiosque e cobertura do posto ----------
def kiosk():
    p = Part(); rnd = random.Random(17); wood = 0xc9955c; straw = 0xc8a050
    cbox(p, 'wood', 0, 0, 0, 5.0, 7.0, .16, 0xa87c52, .03)
    for x in (-2.0, 2.0):
        for y in (-3.0, 0, 3.0): p.cyl('bark', x, y, .15, .13, .11, 2.85, 5, 0xd8c8a8, cap=False)
    for i in range(14):  # fundo (+x) e laterais em tábuas
        y = -2.8 + i * .43; c = shade(wood, rnd.uniform(.82, 1.05))
        for x, o in ((1.955, -1), (2.045, 1)):
            P = [(x, y - .216, .16), (x, y + .216, .16), (x, y + .216, 2.46), (x, y - .216, 2.46)]; quad(p, 'wood', P if o > 0 else P[::-1], c)
    for y in (-3.0, 3.0):
        for i in range(7):
            x, h, c = -1.3 + i * .505, 1.05 if i < 4 else 2.3, shade(wood, rnd.uniform(.82, 1.05))
            for dy in (-.045, .045):
                P = [(x - .253, y + dy, .16), (x + .253, y + dy, .16), (x + .253, y + dy, .16 + h), (x - .253, y + dy, .16 + h)]; quad(p, 'wood', P if dy < 0 else P[::-1], c)
    p.box('wood', -1.75, 0, .16, .09, 5.9, .92, 0xf2ead8)  # balcão em -x
    for i in range(7):
        y = -2.55 + i * .85; quad(p, 'wood', [(-1.8, y + .21, .16), (-1.8, y - .21, .16), (-1.8, y - .21, 1.08), (-1.8, y + .21, 1.08)], shade(0x2a9d9a, rnd.uniform(.9, 1.05)))
    cbox(p, 'wood', -1.95, 0, 1.08, .7, 5.95, .09, 0x8a5c3a, .03)
    for y in (-1.3, 1.3):
        p.cyl('steel', -2.4, y, .16, .035, .035, .7, 5, 0x9aa2a8, cap=False); p.lathe('wood', [(.0, .82), (.2, .84), (.22, .9), (0, .93)], 6, CORAL, Matrix.Translation((-2.4, y, 0)))
    p.box('wood', 1.75, 0, 1.3, .3, 5.0, .06, 0x8a5c3a)
    for i in range(6): p.cyl('paint', 1.73, -2.1 + i * .84 + rnd.uniform(-.06, .06), 1.36, .07, .045, rnd.uniform(.22, .38), 4, (CORAL, TEAL, 0xf2c14e, 0x6fae4a)[i % 4], cap=False)
    for y in (-3.0, 3.0): p.box('wood', 0, y, 2.82, 4.4, .14, .16, 0x8a5c3a)
    for x in (-2.0, 2.0): p.box('wood', x, 0, 2.82, .14, 6.2, .16, 0x8a5c3a)
    def tier(hx, hy, z0, tx, ty, z1, col, m):
        base = [V3((-hx, -hy, z0)), V3((hx, -hy, z0)), V3((hx, hy, z0)), V3((-hx, hy, z0))]; top = [V3((-tx, -ty, z1)), V3((tx, -ty, z1)), V3((tx, ty, z1)), V3((-tx, ty, z1))]
        for i in range(4):
            a, b, c, d = base[i], base[(i + 1) % 4], top[(i + 1) % 4], top[i]
            quad(p, 'wood', [a, b, c, d], shade(col, (1.0, .88, 1.06, .94)[i]))
            k = max(3, int((b - a).length / .55))
            for j in range(k):  # franja de palha
                q0, q1 = a.lerp(b, j / k), a.lerp(b, (j + 1) / k)
                tip = q0.lerp(q1, rnd.uniform(.3, .7)) + V3((0, 0, -rnd.uniform(.2, .42)))
                both(p, 'wood', [q0, q1, tip], shade(col, rnd.uniform(.72, 1.0))) if m else quad(p, 'wood', [q0, tip, q1], shade(col, rnd.uniform(.72, 1.0)))
        quad(p, 'wood', base[::-1], 0x6a5030)
    tier(3.05, 4.05, 2.95, 1.45, 2.4, 3.75, straw, False)
    tier(1.9, 2.85, 3.6, .12, 1.3, 4.6, 0xd4ae5c, False)
    rod(p, 'wood', (0, -1.45, 4.62), (0, 1.45, 4.62), .12, 0x8a6a3a, 6, True)
    cbox(p, 'wood', -2.7, 0, 2.5, .1, 2.2, .42, 0x8a5c3a, .03); p.box('neon', -2.76, 0, 2.6, .02, 1.7, .07, 0xff5a8a); p.box('neon', -2.76, 0, 2.76, .02, 1.3, .07, 0x2ac4c0)
    ico(p, 'lampGlow', (-1.6, -1.5, 2.65), (.14, .14, .17), 0xffd9a0); ico(p, 'lampGlow', (-1.6, 1.5, 2.65), (.14, .14, .17), 0xffd9a0)
    return finish(p, 'kiosk', sa=35, ao=.55, dist=.8, weighted=False)

def gasCanopy():
    p = Part(); white = 0xf7f7f2
    def rrect(hx, hy, z, r=1.2):
        pts = []
        for cx, cy, a0 in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)):
            for k in range(3):
                a = (a0 + k / 2) * PI / 2; pts.append(V3((cx * (hx - r) + r * math.cos(a), cy * (hy - r) + r * math.sin(a), z)))
        return pts
    loft(p, [rrect(11.75, 6.75, 5.2), rrect(12, 7, 5.3), rrect(12, 7, 6.2), rrect(11.8, 6.8, 6.3)], 'paint', white, smooth=True)
    def band(mat, z0, z1, col, off, top=False):
        a, b, c, d = rrect(12 + off * .3, 7 + off * .3, z0, 1.2), rrect(12 + off, 7 + off, z0, 1.2), rrect(12 + off, 7 + off, z1, 1.2), rrect(11.8, 6.8, z1, 1.2)
        loft(p, [b, c, d] if top else [a, b, c], mat, col, caps=False, smooth=False)
    band('neon', 5.36, 5.6, 0xff7a3d, .09); band('neon', 5.76, 5.92, 0x2ac4c0, .09); band('paint', 6.16, 6.3, TEAL, .12, True)
    for x in (-8, 8):
        for y in (-3.6, 3.6):
            p.box('concrete', x, y, 0, .85, .85, .35, 0xd8d4cc)
            cbox(p, 'paint', x, y, .35, .48, .48, 4.87, 0xf2f2ee, .08)
            p.box('paint', x, y, .9, .52, .52, .35, CORAL)
            p.box('paint', x, y, 4.95, .75, .75, .25, 0xd8dcda)
    for x in (-8, 0, 8):
        p.box('steel', x, 0, 5.14, 2.7, 1.5, .08, 0xc4ccd0); p.box('lampGlow', x, 0, 5.11, 2.4, 1.2, .04, 0xfff4dc)
    for x in (-11, -4, 4, 11): p.box('paint', x, 0, 5.16, .12, 12.6, .05, 0xc4ccd0)
    for y in (-5.2, 5.2): p.box('paint', 0, y, 5.17, 22.4, .12, .04, 0xc4ccd0)
    return finish(p, 'gasCanopy', sa=40, ao=.45, dist=1.0, weighted=False)

BUDGET = dict(airliner=3500, propPlane=1800, crane=3500, lighthouse=1500, barn=900, silo=600, hangar=700, controlTower=900, helicopter=2200, yacht=1200, sailboat=1100, kiosk=700, gasCanopy=700)

def main():
    reset()
    fns = [airliner, propPlane, helicopter, crane, lighthouse, controlTower, barn, silo, hangar, yacht, sailboat, kiosk, gasCanopy]
    only = [a[7:].split(',') for a in sys.argv if a.startswith('--only=')]
    objs = [f() for f in fns]
    export(objs, 'landmarks', blend=False); check(objs, BUDGET)
    for o in objs:
        lo, hi = bounds(o); print('SIZE', o.name, [round(v, 2) for v in lo], [round(v, 2) for v in hi])
    if '--no-render' in sys.argv: return
    views = dict(airliner=(.9, -1, .45), propPlane=(.8, -1, .4), helicopter=(1, -.8, .3), crane=(1, -.45, .25), barn=(.6, -1, .3), hangar=(.6, -1, .35), yacht=(1, -.8, .45), sailboat=(1, -.6, .25), kiosk=(-1, -.8, .35), gasCanopy=(.6, -1, .12), lighthouse=(.4, -1, .2), controlTower=(.5, -1, .2))
    if only: sheet(f'{tempfile.gettempdir()}/lm_only.png', [o for o in objs if o.name in only[0]], min(3, len(only[0])), (800, 640), views); return
    sheet(f'{ROOT}/renders/landmarks.png', objs, 4, (640, 520), views)

if __name__ == '__main__': main()
