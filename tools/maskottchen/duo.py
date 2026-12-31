# Xyno (Krake, Xyntal) und Lutz (Otter, Exchange). Blick nach -y, z oben. Aufruf: python3.13 duo.py POSE [Pixel] [Proben]
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import figur
from figur import *
AUS = os.environ.get('DUO_AUS', '/tmp/duo')
def rad(a): return math.radians(a)
def cr(P, n=14):
    P = [Vector(p) for p in P]; P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]; o = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1:i + 3]
        for k in range(n): t = k / n; o.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return o + [P[-2]]
def rohrform(p, P, r, m):
    Q = cr(P); n = len(Q); c = D.curves.new('c', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = 1; c.bevel_resolution = 8; c.use_fill_caps = True; s = c.splines.new('POLY'); s.points.add(n - 1); s.use_smooth = True
    for i, q in enumerate(Q): s.points[i].co = (*q, 1); s.points[i].radius = r(i / (n - 1))
    o = D.objects.new('c', c); bpy.context.scene.collection.objects.link(o); c.materials.append(m); o.parent = p
    ei(p, *Q[-1], r(1), m, fein=24); ei(p, *Q[0], r(0), m, fein=24); return Q
def auge(p, x, y, z, r, dz, blick=(0, 0), braue=None, bm=None, zu=False):
    a = gruppe(x, y, z); a.parent = p; a.rotation_euler = (0, 0, rad(dz)); W = stoff('augapfel', '#ffffff', .12, None, 0, None, 1); I = stoff('iris', '#2b1d14', .2, None, 0, None, 1); G = leucht('glanz', '#ffffff', {'n': 3, 'a': 3, 't': 3})
    if zu: schlauch(a, [(-r * .8, -r * .5, -.02), (0, -r * .68, r * .45), (r * .8, -r * .5, -.02)], [.03, .045, .03], I)
    else:
        bx, bz = blick; ei(a, 0, 0, 0, r, W, (.96, .55, 1.1)); ei(a, bx * r, -r * .40, bz * r, r * .66, I, (1, .4, 1.08)); ei(a, bx * r + r * .2, -r * .64, bz * r + r * .28, r * .17, G, (1, .4, 1)); ei(a, bx * r - r * .2, -r * .64, bz * r - r * .2, r * .08, G, (1, .4, 1))
    if braue is not None: schlauch(a, [(-r * .75, -r * .42, r * 1.32 + braue), (0, -r * .52, r * 1.56 + braue), (r * .75, -r * .42, r * 1.36 + braue)], [.03, .05, .03], bm)
def brille(p, x, y, z, r, dz, br):
    N = mat('gestell', '#17181d', .18, 0, 1); gl = mat('dunkel', '#141c22', .05, .3, 1)
    for s in (-1, 1): a = gruppe(s * x, y, z); a.parent = p; a.rotation_euler = (0, 0, rad(s * dz)); ei(a, 0, 0, 0, r, gl, (1.12, .20, .86)); ring(a, r, .045, N, (0, 0, 0), (90, 0, 0), (1.12, .86, 1)); schlauch(p, [(s * (x + r * .95), y + .16, z + .05), (s * br, -.25, z + .05), (s * br, .2, z)], .035, N)
    schlauch(p, [(-x + r * .95, y - .06, z + .05), (0, y - .12, z + .1), (x - r * .95, y - .06, z + .05)], .04, N)
# ---------- Dinge zum Halten
def birne(p, o):
    g = gruppe(*o); g.parent = p; m = leucht('birne', '#ffd66b', {'n': 1, 'a': 1, 't': 1}); LEUCHT_AN.append((m, .9)); drehform(g, [(.001, .62), (.16, .60), (.27, .48), (.31, .32), (.26, .16), (.15, .02), (.13, -.06)], m); drehform(g, [(.14, -.05), (.145, -.24), (.07, -.31), (.001, -.32)], mat('chrom', '#d8dbe2', .22, 1)); [ring(g, .145, .018, mat('chrom', '#d8dbe2', .22, 1), (0, 0, -.08 - i * .06)) for i in range(3)]
def schluessel(p, o, dreh=0):
    g = gruppe(*o); g.parent = p; g.rotation_euler = (0, rad(dreh), 0); C = mat('chrom2', '#dfe3e8', .25, .9); kasten(0, 0, 0, .16, .09, .95, C, .04, True, g); ring(g, .16, .07, C, (0, 0, -.55), (90, 0, 0)); 
    schlauch(g, [(-.17, 0, .84), (-.21, 0, .64), (0, 0, .50), (.21, 0, .64), (.17, 0, .84)], .075, C)
def handy(p, o, dreh=0, dz=0):
    g = gruppe(*o); g.parent = p; g.rotation_euler = (0, rad(dreh), rad(dz)); kasten(0, 0, 0, .40, .07, .78, mat('handy', '#1b1d22', .25, .2, 1), .06, True, g); m = leucht('schirm2', '#cfeee9', {'n': 1, 'a': 1, 't': 1}); LEUCHT_AN.append((m, .7)); kasten(0, -.04, 0, .34, .012, .70, m, .02, True, g); T = mat('tk', '#2f8f84', .4); [kasten(.04 * (-1) ** i, -.05, .2 - i * .17, .2, .012, .09, T if i % 2 else mat('tk2', '#ffffff', .4), .03, True, g) for i in range(3)]
def laptop(p, o, dreh=0, farbe='#d3d8dc'):
    g = gruppe(*o); g.parent = p; g.rotation_euler = (0, 0, rad(dreh)); C = mat('alu', farbe, .3, .6); kasten(0, 0, 0, 1.15, .75, .06, C, .03, True, g); k = gruppe(0, -.37, .03); k.parent = g; k.rotation_euler = (rad(18), 0, 0); kasten(0, 0, .39, 1.15, .05, .78, C, .03, True, k); [rohr((s * -.13, -.035, .29), (s * .13, -.035, .51), .035, mat('zeichen', '#2f8f84', .4), par=k) for s in (-1, 1)]
def tasse(p, o, farbe='#f4efe4'):
    g = gruppe(*o); g.parent = p; m = mat('tasse', farbe, .3, 0, 1); drehform(g, [(.001, -.2), (.19, -.2), (.22, -.15), (.23, .2)], m, dick=.035); drehform(g, [(.001, .14), (.21, .14)], mat('kaffee', '#3a2114', .2)); ring(g, .12, .035, m, (.28, 0, 0), (90, 0, 0))
LEUCHT_AN = []
def kopfputz(p, art):
    if art == 'bau':
        G = stoff('bauhelm', '#f2b632', .3, None, 0, None, .8); g = gruppe(0, .06, .40); g.parent = p; g.rotation_euler = (rad(-11), 0, 0)
        drehform(g, [(.001, .84)] + [(1.02 * math.sin(rad(a)), .84 * math.cos(rad(a))) for a in range(8, 91, 7)] + [(1.02, -.06)], G, dick=.05); drehform(g, [(1.0, -.04), (1.22, -.10), (1.40, -.16)], G, von=-70, bis=70, dick=.05); drehform(g, [(1.0, -.04), (1.12, -.07)], G, dick=.05)
        for x in (-.26, 0, .26): schlauch(g, [(x, -.92, .30 if x else .34), (x, -.55, .72 if x else .76), (x, 0, .85 if x else .90), (x, .55, .72 if x else .76), (x, .92, .30 if x else .34)], .06, G)
        kasten(-.0, -1.0, .22, .34, .05, .22, mat('schild', '#ffffff', .4), .02, True, g); [rohr((s * -.07, -1.04, .15), (s * .07, -1.04, .29), .025, mat('zeichen', '#2f8f84', .4), par=g) for s in (-1, 1)]
    else: hut(p, art)
def fliege(p, o):
    M = stoff('fliege', '#15161d', .4, None, .4); ei(p, *o, .09, M); [ei(p, o[0] + s * .20, o[1] + .02, o[2], .17, M, (1.1, .45, .85)) for s in (-1, 1)]
# ---------- Xyno
PROF = [(.001, 3.52), (.30, 3.48), (.58, 3.36), (.84, 3.14), (1.02, 2.84), (1.08, 2.50), (1.05, 2.18), (.96, 1.86), (.83, 1.55), (.72, 1.28), (.70, 1.02), (.74, .80), (.66, .60), (.42, .48), (.001, .45)]
def RX(z):
    for (r1, a), (r2, b) in zip(PROF, PROF[1:]):
        if b <= z <= a: t = (a - z) / (a - b); return r1 + (r2 - r1) * t
    return .5
def boden(a, lang=1.0, dreh=1):
    # Arm am Boden, Spitze rollt sich ein
    d = Vector((math.sin(rad(a)), -math.cos(rad(a)), 0)); q = Vector((d.y, -d.x, 0)) * dreh; P = [d * .38 + Vector((0, 0, .85)), d * .78 + Vector((0, 0, .52)), d * 1.18 * lang + Vector((0, 0, .20)), d * 1.62 * lang + q * .12 + Vector((0, 0, .17)), d * 1.92 * lang + q * .34 + Vector((0, 0, .24)), d * 1.90 * lang + q * .62 + Vector((0, 0, .34)), d * 1.68 * lang + q * .62 + Vector((0, 0, .40))]; return P
def xyno(p, arme, blick=(0, 0), mund='lachen', brille_=False, zu=False, kleid_=None):
    if kleid_: k = gruppe(0, .02, 2.55); k.parent = p; k.scale = (1.06, 1.06, 1.03); kopfputz(k, kleid_); kleid_ == 'silvester' and fliege(p, (0, -.80, 1.22))
    T = stoff('xhaut', '#5fb5ab', .42, ('noise', 7, .05, 'X'), .25, None, .25); H = stoff('xhell', '#c4e8e1', .5, None, .2); DK = stoff('xdunkel', '#2f8278', .5, None, .2); weich(drehform(p, PROF, T), 1)
    for x, z, r in ((.52, 3.05, .13), (.30, 3.22, .08), (.66, 2.82, .075), (-.62, 2.98, .09)): y = -math.sqrt(max(.01, RX(z) ** 2 - x * x)); n = Vector((x, y, z - 2.5)).normalized(); o = ei(p, x, y, z, r, DK, (1, 1, .22)); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = n.to_track_quat('Z', 'Y')
    for s in (-1, 1):
        x, z = .42, 2.20; y = -math.sqrt(RX(z) ** 2 - x * x); 
        if not brille_: auge(p, s * x, y + .06, z, .33, s * 22, (blick[0] - s * .10, blick[1]), .06 + (.03 if s > 0 else 0), DK, zu)
        x, z = .72, 1.84; o = ei(p, s * x, -math.sqrt(RX(z) ** 2 - x * x) + .0, z, .14, stoff('xwange', '#f0a08a', .9), (1, .35, .65), (0, 0, s * 48))
    if brille_: brille(p, .42, -1.10, 2.22, .37, 20, 1.09)
    f = lambda x, z, e=.0: (x, -math.sqrt(max(.01, RX(z) ** 2 - x * x)) - e, z); I = stoff('xmund', '#12302d', .5)
    if mund == 'lachen': schlauch(p, [f(-.27, 1.80), f(-.14, 1.70), f(0, 1.665), f(.14, 1.70), f(.27, 1.80)], [.028, .036, .04, .036, .028], I)
    elif mund == 'schief': schlauch(p, [f(-.20, 1.72), f(0, 1.69), f(.16, 1.74), f(.29, 1.86)], [.028, .036, .036, .028], I)
    else:
        def mf(w, z0, h, e, m, von=0):
            v = []; nx, nz = 24, 8
            for a in range(nx + 1):
                u = 2 * a / nx - 1; o_ = z0 + .30 * h * u * u - von * h * (1 - u * u * .4); un = z0 - h * math.sqrt(max(0, 1 - u * u)) + .30 * h * u * u
                for b in range(nz + 1): v.append(f(u * w, min(o_, un) + (max(o_, un) - min(o_, un)) * b / nz, e))
            o = netz(v, [(a * (nz + 1) + b, (a + 1) * (nz + 1) + b, (a + 1) * (nz + 1) + b + 1, a * (nz + 1) + b + 1) for a in range(nx) for b in range(nz)], m, glatt=True); o.parent = p; s = o.modifiers.new('d', 'SOLIDIFY'); s.thickness = .03; s.offset = 0
        mf(.31, 1.76, .29, .012, I); mf(.20, 1.60, .125, .032, stoff('zunge', '#e8786a', .6)); schlauch(p, [f(-.36, 1.86, .01), f(-.18, 1.765, .015), f(0, 1.75, .015), f(.18, 1.765, .015), f(.36, 1.86, .01)], [.022, .03, .03, .03, .022], DK)
    for A in arme:
        P, innen = A if isinstance(A, tuple) else (A, None); Q = rohrform(p, P, lambda t: .30 - .235 * t ** .85, T); n = len(Q)
        for k in range(int(n * .30), n - 3, 4):
            v = (Q[k + 1] - Q[k - 1]).normalized(); d = Vector(innen or (0, -.35, -1)); d = (d - v * d.dot(v)).normalized(); r = .30 - .235 * (k / (n - 1)) ** .85; quer = v.cross(d)
            for s in (-1, 1): c = Q[k] + (d * .86 + quer * s * .46) * r; o = ei(p, *c, r * .34, H, (1, 1, .45), fein=16); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = (c - Q[k]).to_track_quat('Z', 'Y')
def hoch(s, x, z, y=-.35, haken=.25, base=.45):
    # erhobener Arm: aus der Hüfte seitlich hoch, Spitze legt sich um etwas bei (x, z)
    return ([(s * base, -.12, .95), (s * .98, -.22, .78), (s * (x + .18), y * .8, (z + .8) * .5 - .05), (s * (x + .16), y, z - .28), (s * (x + .02), y - .16, z + .02), (s * (x - haken), y - .12, z + .06), (s * (x - haken - .04), y + .10, z - .02)], (-s, -.2, .2))
# ---------- Lutz
LP = [(.001, 2.32), (.36, 2.28), (.50, 2.05), (.57, 1.75), (.66, 1.35), (.73, .95), (.70, .55), (.54, .28), (.25, .17), (.001, .16)]
def lutz(p, arm_l, arm_r, mund='offen', blick=(0, 0), brille_=False, zu=False, beine=None, schwanz=None, kopfdreh=(0, 0, 0), kleid_=None):
    sf, sg = {'strasse': ('#4fa79c', '#2f7d73'), 'silvester': ('#d9a93f', '#a97a1f'), 'nord': ('#c8342f', '#f4ecdd'), 'bau': ('#e07b2e', '#b35a18')}.get(kleid_, ('#d2714c', '#a94f31'))
    F = stoff('lfell', '#8a5a3c', .8, ('noise', 26, .35, 'X'), .8, ('#79492e', 3)); FD = stoff('lfelld', '#5f3a26', .8, ('noise', 26, .35, 'X'), .8); H = stoff('lbauch', '#f0ddc2', .85, ('noise', 26, .3, 'X'), .8); S = stoff('schal', sf, .95, ('noise', 34, .6, 'X'), .9); I = stoff('lnase', '#1a1412', .25, None, 0, None, .8)
    weich(drehform(p, LP, F, sk=(1, .92, 1)), 1); ei(p, 0, -.20, 1.10, .60, H, (.86, .86, 1.45))
    for A in (arm_l, arm_r): Q = rohrform(p, A, lambda t: .215 - .05 * t, F); e = Q[-1]; v = (Q[-1] - Q[-4]).normalized(); ei(p, *(e + v * .06), .215, FD, (1, .85, 1)); [ei(p, *(e + v * .22 + Vector((q * .11 * (1 if abs(v.z) > .5 else .2), -.02, q * .11 * (0 if abs(v.z) > .5 else 1)))), .085, FD, fein=20) for q in (-1, 0, 1)]
    for s in (-1, 1):
        B = beine[(s + 1) // 2] if beine else (s * .36, -.24, .14); ei(p, *B, .30, FD, (.95, 1.35, .55), (0, 0, s * 12)); [ei(p, B[0] + q * .15 + s * .06, B[1] - .36, B[2] - .02, .10, FD, fein=20) for q in (-1, 0, 1)]
    rohrform(p, schwanz or [(.1, .45, .45), (.45, .85, .25), (.95, .95, .22), (1.4, .75, .5), (1.55, .6, .95)], lambda t: .30 - .20 * t, FD)
    k = gruppe(0, -.04, 2.86); k.parent = p; k.rotation_euler = [rad(a) for a in kopfdreh]
    if kleid_: u = gruppe(0, .02, .02); u.parent = k; u.scale = (1.0, .92, .84); kopfputz(u, kleid_)
    ei(k, 0, 0, 0, .88, F, (1.12, .96, .86)); ei(k, 0, -.12, -.20, .74, F, (1.24, .98, .78))
    for s in (-1, 1): ei(k, s * .86, .06, .36, .155, FD, (1, .7, 1)); ei(k, s * .87, -.03, .36, .09, H, (1, .6, 1)); ei(k, s * .22, -.72, -.24, .34, H, (1.12, .72, .84)); [schlauch(k, [(s * .40, -.86, -.20 - q * .07), (s * .78, -.90, -.16 - q * .12), (s * 1.12, -.80, -.20 - q * .19)], [.011, .009, .004], FD) for q in range(3)]
    ei(k, 0, -.55, -.42, .42, H, (1.0, .8, .72)); ei(k, 0, -.98, -.06, .17, I, (1.25, .75, .85)); 
    if mund == 'offen': ei(k, 0, -.86, -.43, .20, stoff('lmund', '#4d1713', .7), (1.12, .60, .86)); ei(k, 0, -.93, -.52, .115, stoff('zunge', '#e8786a', .6), (1.15, .50, .6))
    [schlauch(k, [(0, -.985, -.20), (s * .10, -.99, -.32), (s * .26, -.95, -.31), (s * .40, -.86, -.20)], [.024, .032, .028, .016], I) for s in (-1, 1)]
    for s in (-1, 1): brille_ or auge(k, s * .37, -.76, .16, .215, s * 24, (blick[0] - s * .17, blick[1]), None if zu else (.04 if s > 0 else 0), FD, zu)
    if brille_: brille(k, .35, -.93, .17, .29, 20, .95)
    # Schal mit gekreuzten Enden
    ring(p, .52, .19, S, (0, -.02, 2.10), (6, 0, 0), (1.08, 1.02, .85)); S2 = stoff('schal2', sg, .95, ('noise', 34, .6, 'X'), .9)
    for s, m, y in ((-1, S2, -.76), (1, S, -.86)): 
        a, b = Vector((-s * .16, y + .08, 2.04)), Vector((s * .30, y + .02, 1.28)); c = (a + b) / 2; q = kasten(*c, .30, .10, (b - a).length, m, .045, True, p); q.rotation_euler = (rad(4), math.atan2((b - a).x, (b - a).z), 0)
def arm(s, *P): return [(s * .42, -.08, 1.86)] + [tuple(q) for q in P]
def welle(p, x0, x1, z, farbe='#6fb7c9', ph=0):
    # runde Wasserscheibe mit weichem Rand
    m = stoff('wasser', farbe, .12, None, 0, None, 1); R = (x1 - x0) / 2; mx = (x0 + x1) / 2; v = []; na, nr = 120, 30
    for a in range(na):
        w_ = math.tau * a / na
        for b in range(nr + 1): q = b / nr; x = mx + R * q * math.cos(w_); y = 1.5 * q * math.sin(w_); v.append((x, y, z + .075 * math.sin(x * 3.2 + y * 1.5 - ph) * (1 - q ** 4) - .42 * max(0, (q - .72) / .28) ** 2.6))
    o = netz(v, [(a * (nr + 1) + b, a * (nr + 1) + b + 1, ((a + 1) % na) * (nr + 1) + b + 1, ((a + 1) % na) * (nr + 1) + b) for a in range(na) for b in range(nr)], m, glatt=True); o.parent = p
# ---------- Posen
B4 = [boden(a, l, d) for a, l, d in ((38, .92, -1), (-38, .92, 1), (100, 1, 1), (-100, 1, -1), (150, 1, 1), (-150, 1, -1))]
def pose(n):
    g = gruppe()
    if n == 'x-winken':
        wi = ([(.45, -.12, .95), (1.0, -.25, .80), (1.55, -.35, 1.30), (1.62, -.40, 2.05), (1.42, -.42, 2.65), (1.62, -.42, 3.02), (1.92, -.42, 3.02)], (-.6, -1, 0)); xyno(g, [wi, boden(-75, .95, -1)] + B4, mund='offen', blick=(.06, .05)); g.rotation_euler = (0, 0, rad(-6)); return (0, 0, 1.75), 4.9
    if n == 'x-jongliert':
        xyno(g, [hoch(1, 1.45, 1.75), hoch(-1, 1.45, 1.75)] + B4, mund='offen', blick=(0, .32))
        for i, f in enumerate(('#ece7dc', '#c2a987', '#aa775e', '#8e9ea7', '#2f8278', '#f1cf7a')): a = rad(8 + 164 * i / 5); ei(g, 1.75 * math.cos(a), -.55, 2.15 + 2.0 * math.sin(a), .21, mat('ball%d' % i, f, .3, 0, .7))
        return (0, 0, 2.2), 5.4
    if n == 'x-alles':
        o3 = ([(.40, -.25, .95), (1.1, -.6, .62), (1.62, -.8, .85), (1.62, -.9, 1.22), (1.34, -.98, 1.30), (1.24, -.8, 1.2)], (-1, -.2, .2)); o4 = ([(-q[0], q[1], q[2]) for q in o3[0]], (1, -.2, .2))
        oben = lambda s: ([(s * .42, .12, 1.0), (s * 1.2, .2, .95), (s * 1.95, .1, 1.5), (s * 1.95, 0, 2.35), (s * 1.66, -.12, 2.86), (s * 1.40, -.2, 2.80), (s * 1.44, 0, 2.70)], (-s, -.2, .2)); vorn = lambda s: ([(s * .22, -.42, .85), (s * .42, -.95, .72), (s * .50, -1.35, .72), (s * .32, -1.55, .80), (s * .12, -1.5, .86)], (0, 0, 1))
        xyno(g, [oben(1), oben(-1), o3, o4, vorn(1), vorn(-1), B4[4], B4[5]], blick=(-.08, .04), mund='schief'); birne(g, (-1.55, -.2, 3.18)); schluessel(g, (1.52, -.2, 3.12), 14); handy(g, (1.40, -1.02, 1.62), 8, -8); tasse(g, (-1.42, -1.02, 1.50)); laptop(g, (0, -1.35, .92)); return (0, -.2, 1.85), 5.3
    if n == 'x-rakete':
        f = gruppe(0, 0, .9); f.parent = g; f.rotation_euler = (rad(-6), rad(24), 0); A = []
        for i in range(7): a = rad(i * 51.4 + 12); d = Vector((math.sin(a), -math.cos(a), 0)); w_ = .10 * (-1) ** i; A.append(([d * .36 + Vector((0, 0, .85)), d * .46 + Vector((0, 0, .3)), d * .40 + Vector((w_, 0, -.35)), d * .52 + Vector((-w_, 0, -.95)), d * .66 + Vector((w_, 0, -1.4))], tuple(-d)))
        A.append(([(.42, -.14, 1.0), (1.05, -.35, 1.15), (1.35, -.4, 1.9), (1.28, -.4, 2.75), (1.18, -.4, 3.55)], (-1, -.3, 0))); xyno(f, A, mund='offen', blick=(.12, .2))
        import random; random.seed(3); T = stoff('tinte', '#1f2b4d', .7, ('noise', 5, .3, 'X'), .4)
        for i in range(34): t = i / 33; r = .16 + .42 * t; ei(g, -.55 - 1.0 * t + random.uniform(-.75, .75) * t, random.uniform(-.4, .4) * t, -.35 - 1.05 * t + random.uniform(-.28, .28), r * random.uniform(.6, 1), T, fein=24)
        return (.0, 0, 1.45), 6.6
    if n == 'x-chef':
        # zwei Arme vor der Brust gekreuzt: das X von Xyntal
        v = lambda s, y: ([(s * .60, -.20, 1.02), (s * .92, -.62, 1.05), (s * .45, y, 1.02), (-s * .30, y, 1.38), (-s * .62, y + .18, 1.62), (-s * .80, y + .28, 1.52)], (0, .3, -1)); xyno(g, [v(1, -1.10), v(-1, -.90)] + B4, brille_=True, mund='schief'); g.rotation_euler = (0, 0, rad(7)); return (0, 0, 1.7), 4.9
    if n == 'l-winken': lutz(g, arm(-1, (-.80, -.22, 1.52), (-.78, -.42, 1.12), (-.52, -.52, 1.0)), arm(1, (.85, -.18, 1.75), (1.18, -.25, 2.15), (1.26, -.3, 2.62))); g.rotation_euler = (0, 0, rad(7)); return (.15, 0, 1.9), 4.4
    if n == 'l-chef': lutz(g, arm(-1, (-.80, -.35, 1.45), (-.45, -.86, 1.30), (.28, -.90, 1.42)), arm(1, (.80, -.35, 1.42), (.45, -1.0, 1.24), (-.28, -1.02, 1.36)), brille_=True, mund='zu'); g.rotation_euler = (0, 0, rad(-7)); return (.15, 0, 1.9), 4.4
    if n == 'l-surft':
        f = gruppe(0, 0, .50); f.parent = g; f.rotation_euler = (0, rad(-9), rad(20)); lutz(f, arm(-1, (-.85, -.10, 1.95), (-1.25, -.15, 2.12)), arm(1, (.85, -.15, 1.70), (1.28, -.20, 1.62)), beine=[(-.55, -.2, .12), (.55, -.2, .12)], blick=(.05, 0), schwanz=[(0, .45, .5), (.2, .95, .55), (.55, 1.15, .95), (.75, 1.1, 1.5)])
        b = ei(f, 0, -.12, -.06, 1.0, mat('brett', '#ece7dc', .2, 0, 1), (1.95, .50, .085)); b = ei(f, 0, -.12, -.035, 1.0, mat('brett2', '#d2714c', .2, 0, 1), (1.88, .11, .085)); welle(g, -2.9, 2.9, .12)
        import random; random.seed(5); W = stoff('gischt', '#ffffff', .5, None, .3); [ei(g, x := random.uniform(-2.3, -1.2), random.uniform(-.9, .3), .15 + random.random() * .55 * (1 + (x + 1.2) * -.6), random.uniform(.05, .20), W, fein=16) for _ in range(38)]
        return (0, 0, 1.85), 6.2
    if n == 'l-treibt':
        # auf dem Rücken im Wasser, Laptop auf dem Bauch
        f = gruppe(1.30, 0, .30); f.parent = g; f.rotation_euler = (0, 0, 0); r_ = gruppe(); r_.parent = f; r_.rotation_mode = 'XYZ'; r_.rotation_euler = (rad(-62), 0, rad(62)); lutz(r_, arm(-1, (-.70, -.55, 1.55), (-.46, -1.02, 1.25)), arm(1, (.75, -.55, 1.55), (.46, -1.02, 1.25)), beine=[(-.36, -.5, .3), (.36, -.5, .3)], schwanz=[(0, .2, .4), (0, .3, -.2), (.1, .2, -.8), (.15, .0, -1.2)], kopfdreh=(24, 0, 0), zu=True); 
        l = gruppe(0, -1.02, 1.12); l.parent = r_; l.rotation_euler = (rad(74), 0, 0); laptop(l, (0, 0, 0), 180); welle(g, -3.0, 3.0, .28); return (0, 0, .9), 6.4
    if n == 'duo':
        a = gruppe(-1.55, 0, 0); a.parent = g; a.rotation_euler = (0, 0, rad(12)); wi = ([(.45, -.12, .95), (.95, -.3, .85), (1.35, -.35, 1.35), (1.36, -.35, 1.95), (1.28, -.35, 2.5)], (1, -.2, 0)); wi2 = ([(-.45, -.12, .95), (-1.0, -.25, .80), (-1.5, -.3, 1.3), (-1.55, -.3, 2.0), (-1.35, -.3, 2.5), (-1.6, -.3, 2.85)], (.6, -1, 0)); xyno(a, [wi, wi2] + B4, mund='offen', blick=(.16, 0))
        b = gruppe(1.62, 0, 0); b.parent = g; b.rotation_euler = (0, 0, rad(-14)); lutz(b, arm(-1, (-.82, -.25, 1.80), (-1.12, -.35, 2.05), (-1.20, -.42, 2.42)), arm(1, (.80, -.22, 1.52), (.78, -.42, 1.12), (.52, -.52, 1.0)), blick=(-.16, 0)); return (.0, 0, 1.75), 8.0
KLEID = None
def kopie(p, i, o, w_):
    # Dinge, mit denen Xyno jongliert
    g = gruppe(*o); g.parent = p; g.rotation_euler = (0, w_, 0); g.scale = (.72,) * 3 if i < 4 else (1,) * 3
    [lambda: birne(g, (0, 0, -.15)), lambda: tasse(g, (0, 0, 0)), lambda: handy(g, (0, 0, 0)), lambda: schluessel(g, (0, 0, -.1)), lambda: ei(g, 0, 0, 0, .24, mat('ballt', '#d2714c', .3, 0, .7)), lambda: kasten(0, 0, 0, .36, .36, .36, mat('wuerfel', '#ece7dc', .35, 0, .5), .06, True, g)][i]()
def tanz(n, t, kl):
    ph = math.tau * t; S = math.sin; C = math.cos; g = gruppe(); X = (0, 0, 2.05), 5.7; L = (.1, 0, 2.08), 5.5
    if n == 'x-welle':
        f = gruppe(0, 0, .05 + .05 * C(2 * ph)); f.parent = g; f.rotation_euler = (0, rad(7 * S(ph)), rad(9 * S(ph)))
        def w_(s, x, y, v): return ([(s * .45, y * .3 - .1, .95), (s * 1.0, y * .6 - .1, .85), (s * (x + .10 * S(ph + v)), y, 1.35), (s * x + .22 * S(ph + v - .9), y, 2.0), (s * x + .30 * S(ph + v - 1.8), y, 2.6), (s * x + .34 * S(ph + v - 2.7), y, 3.15)], (-s, -.4, 0))
        xyno(f, [w_(1, 1.35, -.35, 0), w_(-1, 1.35, -.35, .5), w_(1, 1.75, .35, 1.2), w_(-1, 1.75, .35, 1.7)] + B4[:2] + B4[4:], mund='offen', blick=(.12 * S(ph), .06), kleid_=kl); return X
    if n == 'x-twist':
        f = gruppe(0, 0, 0); f.parent = g; f.rotation_euler = (0, rad(5 * S(ph)), rad(38 * S(ph))); f.scale = (1 + .03 * C(2 * ph), 1 + .03 * C(2 * ph), 1 - .045 * C(2 * ph))
        pu = lambda s: ([(s * .45, -.14, .95), (s * 1.0, -.45, .9), (s * 1.38, -.6, 1.35 + .1 * s * S(ph)), (s * 1.30, -.7, 1.95 + .38 * s * S(ph)), (s * 1.02, -.75, 2.2 + .45 * s * S(ph)), (s * .98, -.6, 2.05 + .45 * s * S(ph))], (-s, 0, .2))
        xyno(f, [pu(1), pu(-1)] + [boden(a, 1 + .10 * S(ph * 2 + i), d) for i, (a, d) in enumerate(((38, -1), (-38, 1), (100, 1), (-100, -1), (150, 1), (-150, -1)))], mund='offen', zu=abs(S(ph)) > .92, kleid_=kl); return X
    if n == 'x-jonglage':
        h = lambda s: hoch(s, 1.45, 1.62 + .13 * S(6 * ph + (0 if s > 0 else math.pi)))
        xyno(g, [h(1), h(-1)] + B4, mund='offen', blick=(.22 * C(ph * 6), .30), kleid_=kl)
        for i in range(6):
            u = (t + i / 6) % 1
            if u < .68: a = math.pi * u / .68; o = (1.62 * C(a), -.62 - .25 * S(a), 1.95 + 2.05 * S(a))
            else: b = (u - .68) / .32; o = (-1.62 + 3.24 * b, -.62 - .85 * S(math.pi * b), 1.95 - .62 * S(math.pi * b))
            kopie(g, i, o, math.tau * u + i)
        return X
    if n == 'x-ruhe':
        # atmet, wiegt sich, blinzelt einmal
        f = gruppe(0, 0, 0); f.parent = g; a = 1 + .018 * S(ph); f.scale = (a, a, 2 - a); f.rotation_euler = (0, rad(2.5 * S(ph)), rad(-8 + 3 * S(ph)))
        sp = lambda s, v: ([(s * .45, -.14, .95), (s * 1.0, -.45, .74), (s * 1.42, -.62, .86 + .05 * S(ph + v)), (s * 1.62, -.62, 1.28 + .08 * S(ph + v)), (s * 1.50, -.60, 1.66 + .10 * S(ph + v - .5)), (s * 1.24, -.60, 1.62 + .10 * S(ph + v - .8))], (-s, 0, .2))
        xyno(f, [sp(1, 0), sp(-1, 1.4)] + [boden(a_, 1 + .03 * S(ph + i), d) for i, (a_, d) in enumerate(((38, -1), (-38, 1), (100, 1), (-100, -1), (150, 1), (-150, -1)))], blick=(.10 * S(ph), .04), zu=.70 < t < .80, kleid_=kl); return X
    if n == 'x-gruss':
        f = gruppe(0, 0, 0); f.parent = g; f.rotation_euler = (0, rad(4 * S(ph)), rad(-8)); w = .30 * S(2 * ph)
        wi = ([(.45, -.12, .95), (1.0, -.25, .80), (1.5, -.35, 1.30), (1.56 + .2 * w, -.40, 2.05), (1.46 + .7 * w, -.42, 2.65), (1.56 + 1.2 * w, -.42, 3.05), (1.78 + 1.5 * w, -.42, 3.22)], (-.6, -1, 0)); xyno(f, [wi, boden(-75, .95, -1)] + B4, mund='offen', blick=(.06, .05), kleid_=kl); return X
    if n == 'x-schwimmt':
        # Kopf voran nach links, die Arme ziehen sich zusammen und öffnen sich
        o = .5 + .5 * C(ph); f = gruppe(1.15 - .12 * S(ph), 0, 1.05 + .06 * S(ph)); f.parent = g; f.rotation_euler = (0, rad(-58), 0); k = gruppe(); k.parent = f; k.rotation_euler = (0, 0, rad(10)); k.scale = (1 + .04 * o, 1 + .04 * o, 1.03 - .06 * o); A = []
        for i in range(8):
            a = rad(i * 45 + 20); d = Vector((math.sin(a), -math.cos(a), 0)); r = .34 + .62 * o; u = .10 * S(ph + i)
            A.append(([d * .40 + Vector((0, 0, .85)), d * (.62 + .30 * o) + Vector((0, 0, .42)), d * (r + .22) + Vector((u, 0, -.02)), d * (r + .10) + Vector((-u, 0, -.52)), d * (r - .06) + Vector((u, 0, -.98)), d * (r + .06) + Vector((0, 0, -1.32))], tuple(-d)))
        xyno(k, A, mund='offen', blick=(-.10, .12), kleid_=kl); return (0, 0, 2.05), 6.2
    if n == 'x-zeigt':
        # zeigt nach links oben auf die Sprechblase oder die Seite
        f = gruppe(0, 0, 0); f.parent = g; f.rotation_euler = (0, rad(-4 + 1.5 * S(ph)), rad(12)); q = .10 * S(ph)
        ze = ([(-.45, -.14, .95), (-1.0, -.45, .95), (-1.42 - q, -.62, 1.45), (-1.80 - q, -.66, 1.95), (-2.20 - q, -.66, 2.35)], (0, 0, -1)); hu = ([(.45, -.14, .95), (1.15, -.40, .95), (1.55, -.50, 1.35), (1.30, -.70, 1.62), (.98, -.85, 1.46)], (-1, 0, 0))
        xyno(f, [ze, hu] + B4, mund='offen', blick=(-.14, .08), kleid_=kl); return X
    if n == 'l-floss':
        q = S(ph); v = C(ph); f = gruppe(.0, 0, 0); f.parent = g; f.location = (-.16 * q, 0, .03 * C(2 * ph)); f.rotation_euler = (0, rad(-7 * q), 0)
        ar = lambda s: arm(s, (s * .70 + .28 * q, -.55 * s * v - .05, 1.50), (.25 * s + 1.05 * q, -.92 * s * v, 1.05 + .15 * abs(q)))
        lutz(f, ar(-1), ar(1), beine=[(-.36 + .16 * q, -.24, .14), (.36 + .16 * q, -.24, .14)], schwanz=[(.1, .45, .45), (.45 + .1 * q, .85, .25), (.95, .95 , .30), (1.35, .75, .6 + .15 * q), (1.5 + .1 * q, .6, 1.05 + .2 * q)], kopfdreh=(0, 5 * q, 8 * q), kleid_=kl); return L
    if n == 'l-huepfen':
        q = S(ph); z = .22 * abs(q); f = gruppe(0, 0, z); f.parent = g; f.rotation_euler = (0, rad(6 * q), rad(14 * q))
        ar = lambda s: arm(s, (s * .86, -.2, 1.72 + .15 * s * q), (s * 1.10, -.35, 2.05 + .35 * s * q), (s * (1.08 - .1 * s * q), -.4, 2.35 + .55 * s * q))
        lutz(f, ar(-1), ar(1), beine=[(-.38, -.24 - .1 * max(0, -q), .14 + .22 * max(0, -q)), (.38, -.24 - .1 * max(0, q), .14 + .22 * max(0, q))], schwanz=[(.1, .45, .45), (.45, .85, .3), (.95, .95, .40 + .1 * q), (1.35, .75, .8), (1.45, .6, 1.25 - .15 * q)], kopfdreh=(0, -7 * q, -6 * q), kleid_=kl); return L
    if n == 'l-surf':
        f = gruppe(0, 0, .52 + .10 * S(ph)); f.parent = g; f.rotation_euler = (rad(2 * C(ph)), rad(-7 + 6 * C(ph)), rad(20))
        lutz(f, arm(-1, (-.85, -.10, 1.95 - .12 * C(ph)), (-1.25, -.15, 2.05 - .25 * C(ph))), arm(1, (.85, -.15, 1.70 + .1 * C(ph)), (1.28, -.20, 1.65 + .25 * C(ph))), beine=[(-.55, -.2, .12), (.55, -.2, .12)], blick=(.05, 0), kopfdreh=(0, -4 * C(ph), 0), schwanz=[(0, .45, .5), (.2, .95, .55), (.55, 1.15, .95), (.75 + .1 * S(ph), 1.1, 1.5)], kleid_=kl)
        ei(f, 0, -.12, -.06, 1.0, mat('brett', '#ece7dc', .2, 0, 1), (1.95, .50, .085)); ei(f, 0, -.12, -.035, 1.0, mat('brett2', '#d2714c', .2, 0, 1), (1.88, .11, .085)); welle(g, -2.9, 2.9, .12, ph=ph)
        import random; random.seed(5); W = stoff('gischt', '#ffffff', .5, None, .3)
        for _ in range(38): u = (random.random() + t) % 1; r_ = random.uniform(.06, .20) * S(math.pi * u); ei(g, -1.25 - 1.1 * u - random.random() * .3, random.uniform(-.7, .3), .15 + random.uniform(.6, 1.4) * 2.2 * u * (1 - u) + .1, max(.01, r_), W, fein=16)
        return (0, 0, 1.9), 6.2
FOLGE = {'x-jonglage': 24}
def folge(n, kl, pix=600, proben=12):
    N = FOLGE.get(n, 16); os.makedirs(AUS, exist_ok=True)
    for i in (range(N) if not os.environ.get('PROBE') else (0, N // 4, N // 2 + 1)):
        z = f'{AUS}/{n}_{kl}_{i:02d}.png'
        if os.path.exists(z) and not os.environ.get('PROBE'): continue
        leer(); lichtaufbau(); LEUCHT_AN.clear(); r = tanz(n, i / N, None if kl == 'pur' else kl); kamera(*r, pix, 7); s = bpy.context.scene
        for m, k in LEUCHT_AN: m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = k
        if 'glanz' in figur.w.MAT: figur.w.MAT['glanz'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 1
        s.cycles.samples = proben; s.render.threads_mode = 'FIXED'; s.render.threads = 1; s.render.filepath = z; bpy.ops.render.render(write_still=True)
def rechne(n, pix=700, proben=32):
    leer(); lichtaufbau(); LEUCHT_AN.clear(); r = pose(n); kamera(*r, pix, 7); s = bpy.context.scene
    for m, k in LEUCHT_AN: m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = k
    if 'glanz' in figur.w.MAT: figur.w.MAT['glanz'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 1
    s.cycles.samples = proben; s.render.filepath = f'{AUS}/{n}.png'; os.makedirs(AUS, exist_ok=True); bpy.ops.render.render(write_still=True)
if __name__ == '__main__':
    if sys.argv[1] == 'folge': folge(*sys.argv[2:4], *(int(x) for x in sys.argv[4:6])); sys.exit()
    p, q = (int(x) for x in (sys.argv[2:4] + ['700', '32'][len(sys.argv[2:4]):]))
    for n in sys.argv[1].split(','): rechne(n, p, q)
