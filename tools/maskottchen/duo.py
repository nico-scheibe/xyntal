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
def auge(p, x, y, z, r, dz, blick=(0, 0), braue=None, bm=None, zu=False, lid=0, neig=0):
    zu = zu or lid > .72; a = gruppe(x, y, z); a.parent = p; a.scale = (1, 1, 1 if zu else 1 - .8 * lid); a.rotation_euler = (0, 0, rad(dz)); W = stoff('augapfel', '#ffffff', .12, None, 0, None, 1); I = stoff('iris', '#2b1d14', .2, None, 0, None, 1); G = leucht('glanz', '#ffffff', {'n': 3, 'a': 3, 't': 3})
    if zu: schlauch(a, [(-r * .8, -r * .5, -.02), (0, -r * .68, r * .45), (r * .8, -r * .5, -.02)], [.03, .045, .03], I)
    else:
        bx, bz = blick; ei(a, 0, 0, 0, r, W, (.96, .55, 1.1)); ei(a, bx * r, -r * .40, bz * r, r * .66, I, (1, .4, 1.08)); ei(a, bx * r + r * .2, -r * .64, bz * r + r * .28, r * .17, G, (1, .4, 1)); ei(a, bx * r - r * .2, -r * .64, bz * r - r * .2, r * .08, G, (1, .4, 1))
    if braue is not None: q = gruppe(x, y, z); q.parent = p; q.rotation_euler = (0, 0, rad(dz)); schlauch(q, [(-r * .78, -r * .42, r * 1.30 + braue + neig), (0, -r * .52, r * 1.54 + braue), (r * .78, -r * .42, r * 1.34 + braue - neig)], [.035, .062, .035], bm)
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
def xyno(p, arme, blick=(0, 0), mund='lachen', brille_=False, zu=False, kleid_=None, auf=None, lid=0, braue=0):
    if auf is not None: mund = 'offen' if auf > .06 else 'lachen'
    auf = 1 if auf is None else auf
    if kleid_: k = gruppe(0, .02, 2.55); k.parent = p; k.scale = (1.06, 1.06, 1.03); kopfputz(k, kleid_); kleid_ == 'silvester' and fliege(p, (0, -.80, 1.22))
    T = stoff('xhaut', '#5fb5ab', .42, ('noise', 7, .05, 'X'), .25, None, .25); H = stoff('xhell', '#c4e8e1', .5, None, .2); DK = stoff('xdunkel', '#2f8278', .5, None, .2); weich(drehform(p, PROF, T), 1)
    for x, z, r in ((.52, 3.05, .13), (.30, 3.22, .08), (.66, 2.82, .075), (-.62, 2.98, .09)): y = -math.sqrt(max(.01, RX(z) ** 2 - x * x)); n = Vector((x, y, z - 2.5)).normalized(); o = ei(p, x, y, z, r, DK, (1, 1, .22)); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = n.to_track_quat('Z', 'Y')
    for s in (-1, 1):
        x, z = .42, 2.20; y = -math.sqrt(RX(z) ** 2 - x * x); 
        if not brille_: auge(p, s * x, y + .06, z, .33, s * 22, (blick[0] - s * .10, blick[1]), .06 + braue + (.03 if s > 0 else 0), DK, zu, lid, -.016 * s)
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
        mf(.31, 1.76, .29 * auf, .012, I); auf > .35 and mf(.20, 1.76 - .16 * auf, .125 * auf, .032, stoff('zunge', '#e8786a', .6)); schlauch(p, [f(-.36, 1.86, .01), f(-.18, 1.765, .015), f(0, 1.75, .015), f(.18, 1.765, .015), f(.36, 1.86, .01)], [.022, .03, .03, .03, .022], DK)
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
# Fell: echte Haare. Starre Formen nach Fläche verteilt, biegsame je Fläche gleich viele, damit beim Bewegen nichts wandert.
def haar(name, farbe):
    if name in figur.w.MAT: return figur.w.MAT[name]
    m = D.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; n.clear(); a = n.new('ShaderNodeOutputMaterial'); b = n.new('ShaderNodeBsdfHairPrincipled'); b.model = 'CHIANG'; b.parametrization = 'COLOR'; b.inputs['Color'].default_value = lin(farbe); b.inputs['Roughness'].default_value = .5; b.inputs['Radial Roughness'].default_value = .6; m.node_tree.links.new(b.outputs[0], a.inputs[0]); figur.w.MAT[name] = m; return m
def fell(o, m, zahl, lang=.06, kind=10, gleich=False, richtung=(0, 0, -.018), dick=.011):
    bpy.context.view_layer.objects.active = o; o.modifiers.new('h', 'PARTICLE_SYSTEM'); s = o.particle_systems[0].settings; o.particle_systems[0].seed = 7; s.type = 'HAIR'; s.count = zahl; s.hair_length = lang; s.hair_step = 3; s.render_step = 3; s.child_type = 'INTERPOLATED'; s.rendered_child_count = kind; s.child_percent = 0; s.root_radius = .4; s.tip_radius = 0; s.radius_scale = dick; s.roughness_2 = .015; s.object_align_factor = richtung; s.use_even_distribution = not gleich; o.data.materials.append(m); s.material = len(o.data.materials); return o
def schlauchnetz(p, Q, r, m, na=18):
    # Rohr als Netz mit gleichbleibender Aufteilung: runde Enden, keine Verdrehung
    Q = [Vector(q) for q in Q]; n = len(Q); T = [(Q[min(n - 1, i + 1)] - Q[max(0, i - 1)]).normalized() for i in range(n)]; u = T[0].orthogonal().normalized(); v = []
    def kranz(c, u, t, ra):
        w_ = t.cross(u); v.extend(c + (u * math.cos(math.tau * a / na) + w_ * math.sin(math.tau * a / na)) * ra for a in range(na))
    for k in (70, 45, 20): kranz(Q[0] - T[0] * r(0) * math.sin(rad(k)), u, T[0], r(0) * math.cos(rad(k)))
    for i in range(n): u = (u - T[i] * u.dot(T[i])).normalized(); kranz(Q[i], u, T[i], r(i / (n - 1)))
    for k in (20, 45, 70): kranz(Q[-1] + T[-1] * r(1) * math.sin(rad(k)), u, T[-1], r(1) * math.cos(rad(k)))
    k_ = n + 6; f = [(i * na + a, i * na + (a + 1) % na, (i + 1) * na + (a + 1) % na, (i + 1) * na + a) for i in range(k_ - 1) for a in range(na)] + [tuple(range(na))[::-1], tuple(range((k_ - 1) * na, k_ * na))]
    o = netz(v, f, m, glatt=True); o.parent = p; return o
def LR(z):
    for (r1, a), (r2, b) in zip(LP, LP[1:]):
        if b <= z <= a: t = (a - z) / (a - b); return r1 + (r2 - r1) * t
    return 0
def raus(Q, ra=.25, kopf_=(0, 0, 0)):
    # Kein Arm geht durch den Körper: Punkte im Bauch, im Schal oder im Kopf werden nach außen geschoben
    n = len(Q); O = []; E = Matrix.Rotation(rad(kopf_[1]), 3, 'Y')
    for i, q in enumerate(Q):
        q = Vector(q); g = min(1, max(0, (i / (n - 1) - .10) / .22)); R = ra * g
        for _ in range(3):
            if .05 < q.z < 2.3:
                a = LR(max(.16, min(2.32, q.z))); b = .92 * a; h = 1 - ((q.z - 1.1) / .87) ** 2
                if q.y < 0: b = max(b, .20 + .52 * math.sqrt(max(0, h))); b = max(b, .93 * max(0, 1 - max(0, abs(q.x) - .30) / .35)) if 1.15 < q.z < 2.2 else b
                e = math.hypot(q.x / (a + R), q.y / (b + R))
                if e < 1: d = Vector((q.x / (a + R), q.y / (b + R))); d = d.normalized() if d.length > .02 else Vector((0, -1)); w_ = 1 if g >= 1 else g; z_ = Vector((d.x * (a + R), d.y * (b + R), q.z)); q = q.lerp(z_, w_)
            c = Vector((0, -.06, 2.84)); k = E.inverted() @ (q - c); A = Vector((1.02 + R, .92 + R, .80 + R)); e = Vector((k.x / A.x, k.y / A.y, k.z / A.z)).length
            if e < 1: q = q.lerp(c + E @ (k / max(e, .05)), g)
        O.append(q)
    for _ in range(2): O = [O[0]] + [(O[i - 1] + O[i] * 2 + O[i + 1]) / 4 for i in range(1, n - 1)] + [O[-1]]
    return O
def schalende(p, P, breit, m, m2):
    # weiches Schalende: Stoffbahn mit Fransen
    Q = cr(P, 8); n = len(Q); v = []; nb = 8
    for i, q in enumerate(Q):
        t = (Q[min(n - 1, i + 1)] - Q[max(0, i - 1)]).normalized(); s_ = t.cross(Vector((0, -1, 0))).normalized(); w_ = breit * (.72 + .28 * min(1, i / n * 2))
        for b in range(nb + 1): u = b / nb * 2 - 1; v.append(q + s_ * u * w_ + Vector((0, -.035 * (1 - u * u) + .012 * math.sin(i * .5 + u * 4), 0)))
    o = netz(v, [(i * (nb + 1) + b, i * (nb + 1) + b + 1, (i + 1) * (nb + 1) + b + 1, (i + 1) * (nb + 1) + b) for i in range(n - 1) for b in range(nb)], m, glatt=True); o.parent = p; d = o.modifiers.new('d', 'SOLIDIFY'); d.thickness = .085; d.offset = 0; d = o.modifiers.new('b', 'BEVEL'); d.width = .035; d.segments = 3; weich(o, 1)
    t = (Q[-1] - Q[-3]).normalized(); s_ = t.cross(Vector((0, -1, 0))).normalized()
    for b in range(6): u = b / 5 * 2 - 1; a = Q[-1] + s_ * u * breit * .9 - t * .03; schlauch(p, [a, a + t * .08 + s_ * .01, a + t * (.15 + .015 * (b % 2)) + s_ * u * .02], [.028, .03, .016], m2)
def lutz(p, arm_l, arm_r, mund='offen', blick=(0, 0), brille_=False, zu=False, beine=None, schwanz=None, kopfdreh=(0, 0, 0), kleid_=None, auf=None, lid=0, braue=0, flatter=0):
    if auf is None: auf = 1 if mund == 'offen' else 0
    sf, sg = {'strasse': ('#4fa79c', '#2f7d73'), 'silvester': ('#d9a93f', '#a97a1f'), 'nord': ('#c8342f', '#f4ecdd'), 'bau': ('#e07b2e', '#b35a18')}.get(kleid_, ('#d2714c', '#a94f31'))
    F = stoff('lfell', '#6f452c', .9, None, .6); FD = stoff('lfelld', '#4a2c1c', .9, None, .6); H = stoff('lbauch', '#ecd6b8', .9, None, .6); I = stoff('lnase', '#1a1412', .25, None, 0, None, .8); S = stoff('schal', sf, .95, ('wellen', 22, .35, 'X'), .9); S2 = stoff('schal2', sg, .95, ('wellen', 22, .35, 'X'), .9)
    hF, hD, hH = haar('hf', '#94603c'), haar('hd', '#64402a'), haar('hh', '#f3e2c8')
    o = drehform(p, [(max(.001, q.x), q.z) for q in cr([(r_, 0, z_) for r_, z_ in LP], 6)], F, sk=(1, .92, 1)); fell(o, hF, 3000, .065, 10); fell(ei(p, 0, -.20, 1.10, .60, H, (.86, .86, 1.45)), hH, 1300, .06, 10)
    for A in (arm_l, arm_r):
        Q = raus(cr(A, 9), .255, kopfdreh); n = len(Q); Q = [Q[round(i * (n - 1) / 21)] for i in range(22)]; fell(schlauchnetz(p, Q, lambda t: .215 - .05 * t, F), hF, 900, .05, 8, True, dick=.010)
        e = Q[-1]; v = (Q[-1] - Q[-3]).normalized(); vorn = Vector((0, -1, 0)); vorn = (vorn - v * vorn.dot(v)); vorn = vorn.normalized() if vorn.length > .15 else Vector((0, 0, 1)); quer = v.cross(vorn)
        h = ei(p, *(e + v * .10), .205, FD, (1.05, .78, 1.15)); h.rotation_mode = 'QUATERNION'; h.rotation_quaternion = Matrix((quer, vorn, v)).transposed().to_quaternion(); fell(h, hD, 420, .035, 8, dick=.010)
        for q in (-1, 0, 1): ei(p, *(e + v * (.29 - .03 * abs(q)) + quer * q * .11), .083, FD, fein=20)
        d = e + v * .12 + quer * (.19 if e.x < 0 else -.19); ei(p, *d, .075, FD, fein=20)
    for s in (-1, 1):
        B = beine[(s + 1) // 2] if beine else (s * .36, -.24, .14); fell(ei(p, *B, .30, FD, (.95, 1.35, .55), (0, 0, s * 12)), hD, 500, .035, 8, dick=.010); [ei(p, B[0] + q * .15 + s * .06, B[1] - .37, B[2] - .02, .105, FD, fein=20) for q in (-1, 0, 1)]
    Q = cr(schwanz or [(.1, .45, .45), (.45, .85, .25), (.95, .95, .22), (1.4, .75, .5), (1.55, .6, .95)], 7); fell(schlauchnetz(p, Q, lambda t: .31 - .20 * t, FD), hD, 1100, .055, 8, True)
    k = gruppe(0, -.04, 2.86); k.parent = p; k.rotation_euler = [rad(a) for a in kopfdreh]
    if kleid_: u = gruppe(0, .04, {'nord': .17, 'bau': .2}.get(kleid_, .09)); u.parent = k; u.scale = (1.04, .96, .86); kopfputz(u, kleid_)
    bd = .03 if kleid_ else .065
    fell(ei(k, 0, 0, 0, .88, F, (1.12, .96, .86)), hF, 2400, bd, 10); fell(ei(k, 0, -.12, -.20, .74, F, (1.24, .98, .78)), hF, 1700, .06, 10)
    for s in (-1, 1):
        fell(ei(k, s * .88, .06, .38, .17, FD, (1, .7, 1)), hD, 300, .04, 8, dick=.010); ei(k, s * .89, -.045, .38, .10, H, (1, .6, 1)); fell(ei(k, s * .22, -.72, -.24, .35, H, (1.14, .74, .84)), hH, 700, .032, 8, dick=.009)
        [schlauch(k, [(s * .42, -.93, -.19 - q * .07), (s * .80, -1.0, -.14 - q * .12), (s * 1.16, -.88, -.18 - q * .19)], [.012, .009, .003], stoff('bart', '#e9dcc8', .5)) for q in range(3)]
    fell(ei(k, 0, -.55, -.42, .42, H, (1.0, .8, .72)), hH, 500, .035, 8, dick=.009); ei(k, 0, -1.0, -.05, .175, I, (1.28, .75, .85))
    if auf > .06: ei(k, 0, -.885, -.36 - .08 * auf, .20, stoff('lmund', '#4d1713', .7), (1.15, .60, .25 + .65 * auf)); auf > .35 and ei(k, 0, -.955, -.40 - .13 * auf, .115, stoff('zunge', '#e8786a', .6), (1.15, .50, .6 * auf))
    [schlauch(k, [(0, -1.02, -.20), (s * .10, -1.035, -.32), (s * .27, -.995, -.31), (s * .43, -.88, -.19)], [.024, .032, .028, .016], I) for s in (-1, 1)]
    for s in (-1, 1): brille_ or auge(k, s * .37, -.78, .17, .245, s * 24, (blick[0] - s * .15, blick[1]), .045 + braue + (.03 if s > 0 else 0), stoff('lbraue', '#3a2216', .8), zu, lid, -.014 * s)
    if brille_: brille(k, .35, -.93, .17, .29, 20, .95)
    fell(ring(p, .53, .20, S, (0, -.02, 2.10), (6, 0, 0), (1.10, 1.04, .85)), haar('hs', sf), 900, .03, 6, dick=.010)
    f = flatter; schalende(p, [(.10, -.70, 2.06), (-.06, -.88, 1.88), (-.22 - .04 * f, -.90, 1.62), (-.30 - .10 * f, -.86 - .03 * abs(f), 1.34)], .15, S2, S); schalende(p, [(-.12, -.74, 2.04), (.08, -.96, 1.86), (.25 - .04 * f, -1.0, 1.55), (.33 - .12 * f, -.95 - .04 * abs(f), 1.18)], .16, S, S2)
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
# ---------- Bewegungen. Jede beginnt und endet in derselben Ruhehaltung, damit alles ohne Sprung aneinanderpasst.
def ss(t, a=0., b=1.): u = max(0, min(1, (t - a) / (b - a))); return u * u * u * (u * (6 * u - 15) + 10)
def halt(t, a, b, c, d): return ss(t, a, b) * (1 - ss(t, c, d))
def schwung(t, a, b, k=1.4): u = max(0, min(1, (t - a) / (b - a))) - 1; return 1 + (k + 1) * u ** 3 + k * u * u
def zug_(P, n=10):
    Q = cr(P); L_ = [0]
    for a, b in zip(Q, Q[1:]): L_.append(L_[-1] + (b - a).length)
    o = []; j = 0
    for i in range(n):
        z = L_[-1] * i / (n - 1)
        while j < len(Q) - 2 and L_[j + 1] < z: j += 1
        o.append(Q[j].lerp(Q[j + 1], min(1, (z - L_[j]) / max(1e-6, L_[j + 1] - L_[j]))))
    return o
def misch(A, B, w_):
    pa, ia = A if isinstance(A, tuple) else (A, None); pb, ib = B if isinstance(B, tuple) else (B, None); ia = Vector(ia or (0, -.35, -1)); ib = Vector(ib or (0, -.35, -1))
    return ([a.lerp(b, w_) for a, b in zip(zug_(pa), zug_(pb))], tuple(ia.lerp(ib, max(0, min(1, w_)))))
# DAUER in Sekunden; x-ruhe, l-ruhe, x-schwimmt und l-surf laufen im Kreis
DAUER = {'x-ruhe': 4.8, 'x-gruss': 2.6, 'x-zeigt': 1.8, 'x-schwimmt': 1.9, 'x-jonglage': 4.2, 'x-welle': 3.6, 'x-twist': 2.6, 'l-ruhe': 4.8, 'l-gruss': 2.6, 'l-zeigt': 1.8, 'l-floss': 4.0, 'l-huepfen': 2.6, 'l-surf': 3.6}
RUHIG = {'x-ruhe', 'l-ruhe'}  # 10 Bilder je Sekunde genügen, packen.py rechnet weiche Übergänge dazu
def xruhe(ph):
    S = math.sin; sp = lambda s, v: ([(s * .45, -.14, .95), (s * 1.0, -.45, .74), (s * 1.42, -.62, .86 + .04 * (S(ph + v) - S(v))), (s * 1.62, -.62, 1.28 + .07 * (S(ph + v) - S(v))), (s * 1.50, -.60, 1.66 + .09 * (S(ph + v - .5) - S(v - .5))), (s * 1.24, -.60, 1.62 + .09 * (S(ph + v - .8) - S(v - .8)))], (-s, 0, .2))
    return [sp(1, 0), sp(-1, 1.4)] + [boden(a_, 1 + .02 * (S(ph + i) - S(i)), d) for i, (a_, d) in enumerate(((38, -1), (-38, 1), (100, 1), (-100, -1), (150, 1), (-150, -1)))]
def lruhe(q=0): return arm(-1, (-.84, -.12, 1.50), (-.94 - .02 * q, -.28, 1.12), (-.80 - .02 * q, -.46, .84)), arm(1, (.84, -.12, 1.50), (.94 + .02 * q, -.28, 1.12), (.80 + .02 * q, -.46, .84))
def lschwanz(a=0, b=0): return [(.1, .45, .45), (.45, .85, .25), (.95 + .05 * a, .95, .24), (1.38 + .12 * a, .75, .52 + .05 * b), (1.52 + .22 * a, .6, .97 + .10 * b)]
def tanz(n, t, kl):
    ph = math.tau * t; S = math.sin; C = math.cos; g = gruppe(); X = (0, 0, 2.05), 5.7; L = (.1, 0, 2.08), 5.5; f = gruppe(); f.parent = g
    if n[0] == 'x':
        A = xruhe(ph if n == 'x-ruhe' else 0); dz = -8
        if n == 'x-ruhe':
            a = .014 * (1 - C(ph)) / 2; f.scale = (1 + a, 1 + a, 1 - a); f.rotation_euler = (0, rad(1.6 * S(ph)), rad(dz + 2 * S(ph))); lid = max(0, 1 - abs(t - .55) / .030)
            xyno(f, A, blick=(.05 * S(ph), .04), lid=lid, auf=0, kleid_=kl); return X
        if n == 'x-gruss':
            w = halt(t, .04, .24, .78, .98); v = S(math.tau * 2.5 * (t - .24) / .54) * halt(t, .2, .3, .7, .82); st = halt(t, 0, .08, .08, .18)
            hi = ([(.45, -.12, .95), (1.0, -.25, .80), (1.62, -.35, 1.30), (1.80 + .08 * v, -.42, 2.00), (1.80 + .22 * v, -.46, 2.55), (1.94 + .36 * v, -.46, 2.92), (2.16 + .44 * v, -.46, 3.05)], (-.6, -1, 0)); A[0] = misch(A[0], hi, w)
            f.scale = (1 + .04 * st, 1 + .04 * st, 1 - .06 * st + .02 * w); f.rotation_euler = (0, rad(-4 * w + 1.2 * v), rad(dz)); xyno(f, A, auf=w, blick=(.06 * w, .04), braue=.05 * w, lid=max(0, 1 - abs(t - .1) / .05), kleid_=kl); return X
        if n == 'x-zeigt':
            # Mitte der Bewegung ist die gehaltene Zeigehaltung
            w = halt(t, .04, .42, .58, .96); ze = ([(-.45, -.14, .95), (-1.0, -.45, .95), (-1.46, -.62, 1.45), (-1.84, -.66, 1.95), (-2.24, -.66, 2.35)], (0, 0, -1)); hu = ([(.45, -.14, .95), (1.15, -.40, .95), (1.55, -.50, 1.35), (1.30, -.70, 1.62), (.98, -.85, 1.46)], (-1, 0, 0))
            A[1] = misch(A[1], ze, w); A[0] = misch(A[0], hu, w); f.rotation_euler = (0, rad(-4 * w), rad(dz + 20 * w)); xyno(f, A, auf=w, blick=(-.12 * w, .04 + .04 * w), braue=.05 * w, kleid_=kl); return X
        if n == 'x-jonglage':
            T = t * DAUER[n]; w = halt(t, .02, .16, .84, .98); da = halt(t, .10, .20, .80, .90); u0 = (T - .5) / 2.9
            h = lambda s: hoch(s, 1.45, 1.66 + .09 * S(math.tau * 6 * u0 + (0 if s > 0 else math.pi)))
            A[0] = misch(A[0], h(1), w); A[1] = misch(A[1], h(-1), w); f.rotation_euler = (0, 0, rad(dz * (1 - w))); xyno(f, A, auf=w, blick=(.16 * C(math.tau * 6 * u0 + .6) * w, .04 + .24 * w), braue=.06 * w, kleid_=kl)
            for i in range(6):
                u = (u0 + i / 6) % 1
                if u < .68: a = math.pi * u / .68; o = Vector((1.62 * C(a), -.62 - .25 * S(a), 1.95 + 2.0 * S(a)))
                else: b = (u - .68) / .32; o = Vector((-1.62 + 3.24 * b, -.95 - .85 * S(math.pi * b), 1.95 - .62 * S(math.pi * b)))
                if da > .02: kopie(g, i, Vector((0, -.9, 1.3)).lerp(o, min(1, da * 1.02)), math.tau * u + i); g.children[-1].scale = tuple(c * da for c in g.children[-1].scale)
            return X
        if n == 'x-welle':
            w = halt(t, .03, .20, .80, .97); k = math.tau * 2 * t
            def w_(s, x, y, v): return ([(s * .45, y * .3 - .1, .95), (s * 1.0, y * .6 - .1, .85), (s * (x + .08 * S(k + v)), y, 1.35), (s * x + .18 * S(k + v - .8), y, 2.0), (s * x + .25 * S(k + v - 1.6), y, 2.6), (s * x + .28 * S(k + v - 2.4), y, 3.10)], (-s, -.4, 0))
            for i, a in ((0, w_(1, 1.35, -.35, 0)), (1, w_(-1, 1.35, -.35, 0)), (4, w_(1, 1.78, .35, .7)), (5, w_(-1, 1.78, .35, .7))): A[i] = misch(A[i], a, w)
            f.location = (0, 0, .04 * w * (1 - C(2 * k)) / 2); f.rotation_euler = (0, rad(5 * S(k) * w), rad(dz * (1 - w))); xyno(f, A, auf=w, blick=(.08 * S(k) * w, .04), zu=False, lid=.0, braue=.05 * w, kleid_=kl); return X
        if n == 'x-twist':
            # Pirouette: holt Schwung, dreht sich zweimal, die Arme fliegen nach außen
            aus = ss(t, .14, .86); d = -22 * halt(t, 0, .16, .16, .30) + 720 * aus + 10 * halt(t, .84, .90, .90, 1); w = halt(t, .16, .42, .62, .90); z = .32 * S(math.pi * ss(t, .20, .80)); st = halt(t, .04, .14, .14, .24) + .8 * halt(t, .80, .86, .86, .98)
            for i, a_ in enumerate((62, -62, 20, -20, 108, -108, 155, -155)):
                q = Vector((S(rad(a_)), -C(rad(a_)), 0)); r_ = Vector((q.y, -q.x, 0)); hoch_ = .25 * (i % 2)
                A[i] = misch(A[i], ([q * .38 + Vector((0, 0, .9)), q * .85 + Vector((0, 0, .85)), q * 1.4 + r_ * .10 + Vector((0, 0, 1.0 + hoch_)), q * 1.85 + r_ * .35 + Vector((0, 0, 1.12 + hoch_)), q * 2.05 + r_ * .70 + Vector((0, 0, 1.25 + hoch_))], (0, 0, -1)), w)
            f.location = (0, 0, z); f.scale = (1 + .07 * st - .03 * w, 1 + .07 * st - .03 * w, 1 - .10 * st + .04 * w); f.rotation_euler = (0, 0, rad(dz + d)); xyno(f, A, auf=halt(t, .1, .3, .8, 1), blick=(0, .04), lid=halt(t, .02, .1, .12, .2), braue=.05 * w, kleid_=kl); return X
        if n == 'x-schwimmt':
            o = .5 + .5 * C(ph); f.location = (1.15 - .10 * S(ph), 0, 1.05 + .05 * S(ph)); f.rotation_euler = (0, rad(-58), 0); k = gruppe(); k.parent = f; k.rotation_euler = (0, 0, rad(10)); k.scale = (1 + .03 * o, 1 + .03 * o, 1.03 - .05 * o); A = []
            for i in range(8):
                a = rad(i * 45 + 20); d = Vector((S(a), -C(a), 0)); r = .34 + .58 * o; u = .08 * S(ph + i); o2 = .5 + .5 * C(ph - .7); r2 = .30 + .58 * o2
                A.append(([d * .40 + Vector((0, 0, .85)), d * (.62 + .30 * o) + Vector((0, 0, .42)), d * (r + .22) + Vector((u, 0, -.02)), d * (r * .5 + r2 * .5 + .10) + Vector((-u, 0, -.52)), d * (r2 - .04) + Vector((u, 0, -.98)), d * (r2 + .04) + Vector((0, 0, -1.32))], tuple(-d)))
            xyno(k, A, auf=.7, blick=(-.10, .12), braue=.04, kleid_=kl); return (0, 0, 2.05), 6.2
    dz = 6; l_, r_ = lruhe()
    if n == 'l-ruhe':
        q = (1 - C(ph)) / 2; f.scale = (1 + .010 * q, 1 + .014 * q, 1 - .006 * q); f.rotation_euler = (0, 0, rad(dz)); l_, r_ = lruhe(q); lutz(f, l_, r_, auf=0, kopfdreh=(0, 2.2 * S(ph), 3 * S(ph)), blick=(.05 * S(ph), 0), lid=max(0, 1 - abs(t - .55) / .030), schwanz=lschwanz(S(ph) , S(ph)), kleid_=kl); return L
    if n == 'l-gruss':
        w = halt(t, .04, .24, .78, .98); v = S(math.tau * 2.5 * (t - .24) / .54) * halt(t, .2, .3, .7, .82); st = halt(t, 0, .08, .08, .18)
        hi = arm(1, (.95, -.20, 1.72), (1.34 + .04 * v, -.34, 2.10), (1.50 + .24 * v, -.42, 2.62)); r_ = misch(r_, hi, w)[0]; f.scale = (1 + .03 * st, 1 + .03 * st, 1 - .05 * st); f.rotation_euler = (0, rad(-3 * w), rad(dz))
        lutz(f, l_, r_, auf=w, kopfdreh=(0, 6 * w + 1.5 * v, -3 * w), blick=(.03 * w, 0), braue=.05 * w, lid=max(0, 1 - abs(t - .1) / .05), schwanz=lschwanz(.8 * v, w), flatter=.3 * v, kleid_=kl); return L
    if n == 'l-zeigt':
        # Mitte der Bewegung ist die gehaltene Zeigehaltung, wie bei x-zeigt
        w = halt(t, .04, .42, .58, .96); ze = arm(-1, (-.96, -.24, 1.74), (-1.38, -.42, 1.98), (-1.74, -.52, 2.36)); l_ = misch(l_, ze, w)[0]; f.rotation_euler = (0, rad(-3 * w), rad(dz + 12 * w))
        lutz(f, l_, r_, auf=w, kopfdreh=(0, -5 * w, 8 * w), blick=(-.05 * w, .03 * w), braue=.05 * w, schwanz=lschwanz(.4 * w, .8 * w), flatter=.2 * w, kleid_=kl); return L
    if n == 'l-floss':
        # Hände auf einer Bahn um den Körper: eine vorn, eine hinten, nie hindurch
        w = halt(t, .03, .14, .86, .97); k = math.tau * 3 * (t - .14) / .72; q = S(k) * w; vorn = C(k); H_ = []
        for s in (-1, 1):
            # beide Hände schwingen zur selben Seite; die Hand der Gegenseite geht im Wechsel vor oder hinter dem Bauch
            tief = -1 if s * C(k / 2 if False else k) * 1 > 0 else -1
            x = 1.12 * S(k); hin = -s * S(k); y = (-1.06 if s > 0 else -1.0) * math.sqrt(max(0, 1 - (x / 1.25) ** 2)); hinten = 1 if (C(k) > 0) == (s > 0) else -1
            y = y if hinten < 0 else -y * .95; H_.append(Vector((x + .10 * s, y * (1 if y < 0 else .9), 1.02 + .10 * abs(S(k)))))
        def ar(s, h):
            sch = Vector((s * .42, -.08, 1.86)); P = [sch, Vector((s * .78, -.05 + .25 * h.y, 1.58))]
            # Unterarm folgt dem Umfang des Körpers bis zur Hand
            a0 = math.atan2(P[1].y, P[1].x); a1 = math.atan2(h.y, h.x); da_ = a1 - a0
            while da_ > math.pi: da_ -= math.tau
            while da_ < -math.pi: da_ += math.tau
            if h.y < 0 and s * da_ > 0 and abs(da_) > .6 and h.x * s < 0: da_ -= s * math.tau * (1 if s * da_ > math.pi * .9 else 0)
            r0 = math.hypot(P[1].x, P[1].y); r1 = math.hypot(h.x, h.y)
            for u in (.5, 1): P.append(Vector((C(a0 + da_ * u) * (r0 + (r1 - r0) * u), S(a0 + da_ * u) * (r0 + (r1 - r0) * u), 1.58 + (h.z - 1.58) * u)))
            return P
        l2, r2 = misch(l_, ar(-1, H_[0]), w)[0], misch(r_, ar(1, H_[1]), w)[0]; f.location = (-.20 * q, 0, .03 * abs(C(k)) * w); f.rotation_euler = (0, rad(-6 * q), rad(dz * (1 - w)))
        lutz(f, l2, r2, auf=w, beine=[(-.36 + .18 * q, -.24, .14), (.36 + .18 * q, -.24, .14)], schwanz=lschwanz(-q, abs(q)), kopfdreh=(0, 6 * q, 4 * q), braue=.05 * w, flatter=-q, kleid_=kl); return L
    if n == 'l-huepfen':
        # zwei Freudensprünge mit Anlauf und weicher Landung
        w = halt(t, .06, .22, .80, .97); z = 0; st = 0
        for a in (.14, .48): u = (t - a) / .30; z += .62 * 4 * u * (1 - u) if 0 < u < 1 else 0; st += halt(t, a - .12, a - .02, a, a + .06) + .9 * halt(t, a + .29, a + .33, a + .34, a + .46)
        q = min(1, z / .5); hi = lambda s: arm(s, (s * .98, -.22, 1.76 + .1 * q), (s * 1.34, -.34, 2.08 + .18 * q), (s * 1.46, -.40, 2.50 + .32 * q)); st = min(1.2, st)
        f.location = (0, 0, z); f.scale = (1 + .06 * st - .025 * q, 1 + .06 * st - .025 * q, 1 - .10 * st + .04 * q); f.rotation_euler = (0, 0, rad(dz)); lutz(f, misch(l_, hi(-1), w)[0], misch(r_, hi(1), w)[0], auf=w, beine=[(-.38 - .06 * q, -.24, .14 - .06 * q), (.38 + .06 * q, -.24, .14 - .06 * q)], schwanz=lschwanz(.3 * q, 2.2 * q - st), kopfdreh=(-4 * q, 0, 0), braue=.07 * w, lid=.0, flatter=.5 * q, kleid_=kl); return (.1, 0, 2.35), 6.0
    if n == 'l-surf':
        f.location = (0, 0, .52 + .08 * S(ph)); f.rotation_euler = (rad(2 * C(ph)), rad(-7 + 5 * C(ph)), rad(20))
        lutz(f, arm(-1, (-.92, -.12, 1.92 - .10 * C(ph)), (-1.36, -.18, 2.05 - .20 * C(ph))), arm(1, (.92, -.17, 1.72 + .08 * C(ph)), (1.38, -.22, 1.68 + .20 * C(ph))), auf=1, beine=[(-.55, -.2, .12), (.55, -.2, .12)], blick=(.05, 0), kopfdreh=(0, -4 * C(ph), 0), schwanz=[(0, .45, .5), (.2, .95, .55), (.55, 1.15, .95), (.75 + .1 * S(ph), 1.1, 1.5)], flatter=-.8 - .3 * S(ph), lid=max(0, 1 - abs(t - .6) / .03), braue=.04, kleid_=kl)
        ei(f, 0, -.12, -.06, 1.0, mat('brett', '#ece7dc', .2, 0, 1), (1.95, .50, .085)); ei(f, 0, -.12, -.035, 1.0, mat('brett2', '#d2714c', .2, 0, 1), (1.88, .11, .085)); welle(g, -2.9, 2.9, .12, ph=ph)
        import random; random.seed(5); W = stoff('gischt', '#ffffff', .5, None, .3)
        for _ in range(38): u = (random.random() + t) % 1; r_ = random.uniform(.06, .20) * S(math.pi * u); ei(g, -1.25 - 1.1 * u - random.random() * .3, random.uniform(-.7, .3), .15 + random.uniform(.6, 1.4) * 2.2 * u * (1 - u) + .1, max(.01, r_), W, fein=16)
        return (0, 0, 2.05), 6.6
def bilder(n): return round(DAUER[n] * (10 if n in RUHIG else 20))
def folge(n, kl, pix=600, proben=12):
    N = bilder(n); os.makedirs(AUS, exist_ok=True); pr = os.environ.get('PROBE'); teil, von = (int(x) for x in os.environ.get('TEIL', '0/1').split('/'))
    for i in ([int(N * float(x)) for x in pr.split(',')] if pr else range(teil, N, von)):
        z = f'{AUS}/{n}_{kl}_{i:03d}.png'
        if os.path.exists(z) and not pr: continue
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
