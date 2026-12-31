# Vello, das Maskottchen: ein Zugvogel (Küstenseeschwalbe), der lieber selbst fliegt. Alles wird in Blender gerechnet.
# Achsen: Blick nach -y, z oben. Aufruf: python3.13 figur.py OUTFIT flug|stand|geh|leer|rad|zug|bett [Bildnummern]
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'zug3d'))
import w
from w import *
AUS = os.environ.get('VELLO_AUS', '/home/claude/vello3d')
def weich(o, n=2):
    m = o.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = n; return o
def stoff(name, farbe, rau=.85, bump=None, flaum=.35, mix=None, lack=0, metall=0):
    m = mat(name, farbe, rau, metall, lack, bump, mix); b = m.node_tree.nodes['Principled BSDF']; b.inputs['Sheen Weight'].default_value = flaum; b.inputs['Sheen Roughness'].default_value = .4; return m
def muster(name, bauen, rau=.85, flaum=.3):
    # Material aus eigener Knotenformel: bauen(n, l, koordinaten) gibt den Farbausgang zurück
    if name in MAT: return MAT[name]
    m = D.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links; b = n['Principled BSDF']; tc = n.new('ShaderNodeTexCoord'); l.new(bauen(n, l, tc.outputs['Object']), b.inputs['Base Color']); b.inputs['Roughness'].default_value = rau; b.inputs['Sheen Weight'].default_value = flaum; MAT[name] = m; return m
def rampe(n, l, wert, stufen, hart=True):
    r = n.new('ShaderNodeValToRGB'); r.color_ramp.interpolation = 'CONSTANT' if hart else 'LINEAR'; e = r.color_ramp.elements; e[0].position = stufen[0][0]; e[0].color = lin(stufen[0][1]); e[1].position = stufen[1][0]; e[1].color = lin(stufen[1][1])
    for p, f in stufen[2:]: x = e.new(p); x.color = lin(f)
    l.new(wert, r.inputs['Fac']); return r.outputs['Color']
def ei(p, x, y, z, r, m, sk=(1, 1, 1), dreh=(0, 0, 0), fein=48):
    me = D.meshes.new('e'); bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=fein, v_segments=fein // 2, radius=r); bm.to_mesh(me); bm.free(); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); o = ding('e', me, m); o.location = (x, y, z); o.scale = sk; o.rotation_euler = [math.radians(a) for a in dreh]; o.parent = p; return o
def drehform(p, profil, m, ort=(0, 0, 0), dreh=(0, 0, 0), sk=(1, 1, 1), seg=64, von=0, bis=360, dick=0):
    # Profil [(radius, z)] um die z-Achse drehen
    voll = bis - von >= 360; n = seg if voll else seg + 1; v = [(r * math.sin(math.radians(von + (bis - von) * i / seg)), -r * math.cos(math.radians(von + (bis - von) * i / seg)), z) for r, z in profil for i in range(n)]
    f = [(a * n + i, a * n + (i + 1) % n, (a + 1) * n + (i + 1) % n, (a + 1) * n + i) for a in range(len(profil) - 1) for i in range(n if voll else n - 1)]
    o = netz(v, f, m, glatt=True); o.location = ort; o.rotation_euler = [math.radians(a) for a in dreh]; o.scale = sk; o.parent = p
    if dick: s = o.modifiers.new('d', 'SOLIDIFY'); s.thickness = dick; s.offset = 0; b = o.modifiers.new('b', 'BEVEL'); b.width = dick * .4; b.segments = 3
    return o
def ring(p, r, dick, m, ort=(0, 0, 0), dreh=(0, 0, 0), sk=(1, 1, 1)):
    return drehform(p, [(r + dick * math.cos(a * math.pi / 8), dick * math.sin(a * math.pi / 8)) for a in range(17)], m, ort, dreh, sk)
def schlauch(p, punkte, r, m, enden=True):
    c = D.curves.new('c', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = 1; c.bevel_resolution = 8; c.resolution_u = 16; c.use_fill_caps = True; s = c.splines.new('BEZIER'); s.bezier_points.add(len(punkte) - 1)
    for i, q in enumerate(punkte):
        b = s.bezier_points[i]; b.co = q; b.handle_left_type = b.handle_right_type = 'AUTO'; b.radius = r[i] if isinstance(r, (list, tuple)) else r
    o = D.objects.new('c', c); bpy.context.scene.collection.objects.link(o); c.materials.append(m); o.parent = p; return o
# ---------- Kopf. Radius rund 1, Mitte im Ursprung der Gruppe
def kopf(p, art, lid=0, schnabel=0):
    WEISS = stoff('gefieder', '#f7f3ea', .8, ('noise', 14, .12, 'X'), .5); KAPPE = stoff('kappe', '#22242c', .6, ('noise', 14, .12, 'X'), .6); ROT = stoff('schnabel', '#f0502a', .32, None, 0, None, .6); ROT2 = stoff('schnabel2', '#c93a1c', .4, None, 0, None, .4)
    ei(p, 0, 0, 0, 1, WEISS, (1.04, .98, .96))
    # Schwarze Kappe: Schale, vorn hoch, hinten bis in den Nacken
    me = D.meshes.new('kappe'); bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=128, v_segments=96, radius=1.0); kante = lambda c: .02 - .50 * max(0, c.y) + (.05 * abs(c.x) - .10 + .30 * math.exp(-(c.x / .20) ** 2)) * min(1, max(0, -c.y * 4)); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < kante(v.co) - .035], context='VERTS')
    for v in bm.verts:
        if v.is_boundary: v.co.z = kante(v.co); v.co.normalize()
    bm.to_mesh(me); bm.free(); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); o = ding('kappe', me, KAPPE); o.scale = (1.056, .996, .976); o.parent = p; s = o.modifiers.new('d', 'SOLIDIFY'); s.thickness = .035; s.offset = 1
    if art not in ('nord', 'stadt', 'kapitaen', 'sommer', 'pilot', 'wueste', 'anden', 'west', 'afrika', 'lok', 'silvester', 'weihnacht', 'winter', 'regen', 'schlaf', 'jet'):
        for i, (x, h) in enumerate(((-.09, .3), (.02, .42), (.12, .28))): schlauch(p, [(x * .4, .1, .92), (x, .16, .92 + h * .6), (x * 1.9, .34, .92 + h)], [.07, .06, .01], KAPPE)
    # Augen
    W = stoff('augapfel', '#ffffff', .12, None, 0, None, 1); I = stoff('iris', '#5b3417', .25, None, 0, None, 1); S = stoff('pupille', '#0b0908', .08, None, 0, None, 1); G = leucht('glanz', '#ffffff', {'n': 3, 'a': 3, 't': 3})
    for s in (-1, 1):
        a = gruppe(s * .37, -.80, .13); a.parent = p; a.rotation_euler = (0, 0, math.radians(s * 21))
        if lid < 1:
            ei(a, 0, -.02, 0, .285, W, (.94, .55, 1.12)); ei(a, -s * .045, -.112, .035, .19, I, (1, .42, 1.12)); ei(a, -s * .045, -.155, .035, .135, S, (1, .35, 1.12)); lid or (ei(a, -s * .045 + .06, -.20, .115, .046, G, (1, .4, 1.1)), ei(a, -s * .045 - .055, -.196, -.035, .02, G, (1, .4, 1)))
            # Zuversichtlicher Blick: Brauen leicht geschwungen, eine etwas höher
            h = .06 if s > 0 else 0; art == 'schlaf' and schlauch(a, [(-s * .19, -.13, .44), (s * .02, -.13, .46), (s * .22, -.07, .37)], [.034, .05, .026], stoff('braue', '#f7f3ea', .8, None, .5)); art in ('nord', 'wueste', 'afrika', 'kapitaen', 'schlaf') or schlauch(a, [(-s * .19, -.13, .345 + h), (s * .02, -.15, .43 + h), (s * .23, -.07, .385 + h)], [.034, .05, .026], stoff('braue', '#f7f3ea', .8, None, .5))
            if lid > 0: drehform(a, [(.001 + .30 * math.sin(math.radians(x)), .30 * math.cos(math.radians(x))) for x in range(0, 92, 6)], stoff('lid', '#3b3e4b', .6, None, .5), (0, -.02, .0), (4, 0, 0), (.98, .68, 1.10)); schlauch(a, [(-.26, -.10, .03), (0, -.245, .0), (.26, -.10, .03)], [.022, .034, .022], WEISS)
        else:
            ei(a, 0, -.02, 0, .285, KAPPE, (.94, .5, 1.12)); schlauch(a, [(-.20, -.12, .0), (0, -.175, -.10), (.20, -.12, .0)], [.022, .032, .022], WEISS)
        ei(p, s * .60, -.70, -.34, .16, stoff('wange', '#f6a58c', .9), (1, .35, .72), (0, 0, s * 42))
    # Schnabel: kurz und rund, oben mit leichtem Schwung
    def schn(z, neig, lang, br, ho, m):
        o = drehform(p, [(.001, lang), (.035, lang * .97), (.10, lang * .80), (.165, lang * .55), (.21, lang * .28), (.225, 0), (.20, -.15)], m, (0, -.90, z), (90 + neig, 0, 0), (br, ho, 1)); weich(o, 1)
    if schnabel == 2: schn(-.12, -10, .80, 1.05, .74, ROT); schn(-.36, 40, .62, .95, .50, ROT2); ei(p, 0, -.95, -.25, .24, stoff('mund', '#5e1414', .7), (.85, 1.2, .95)); ei(p, 0, -1.16, -.36, .13, stoff('zunge', '#e8786a', .6), (1, 1.5, .5), (35, 0, 0))
    elif schnabel: schn(-.13, -9, .80, 1.05, .74, ROT); schn(-.27, 24, .58, .92, .50, ROT2); ei(p, 0, -.96, -.22, .17, stoff('mund', '#5e1414', .7), (.9, 1.3, .6))
    else: schn(-.15, 4, .80, 1.05, .80, ROT); schn(-.235, 6, .64, .95, .52, ROT2)
# ---------- Kopfbedeckungen
ZIPFEL = [(0, .11, .38), (0, .19, .70), (.05, .24, 1.0), (.24, .31, 1.28), (.66, .38, 1.40), (1.05, .38, 1.12), (1.26, .33, .55)], (1.06, .99, .78, .55, .36, .22, .11)
ZIPFEL_BETT = [(0, .11, .38), (0, .19, .70), (-.05, .20, 1.0), (-.24, .16, 1.26), (-.62, .04, 1.34), (-1.0, -.30, 1.14), (-1.22, -.72, .78)], (1.06, .99, .78, .55, .36, .22, .11)
def hut(p, art, seite=1):
    if art == 'pilot':
        L = stoff('leder', '#7a4526', .5, ('noise', 22, .25, 'X'), .1, ('#5c321a', 6), .15); F = stoff('fell', '#efdcb8', .95, ('noise', 30, 1, 'X'), .8); M = mat('messing', '#d9a94a', .25, 1)
        k = drehform(p, [(.001, 1.09)] + [(1.115 * math.sin(math.radians(a)), 1.09 * math.cos(math.radians(a))) for a in range(6, 73, 6)], L, (0, .06, 0), (-14, 0, 0), dick=.05)
        ring(p, 1.075, .065, F, (0, .10, .32), (-14, 0, 0), (1, .97, 1))
        for s in (-1, 1): ei(p, s * 1.02, .14, -.12, .33, L, (.34, .85, 1.25)); ei(p, s * 1.0, .14, -.18, .36, F, (.24, .92, 1.25)); ei(p, s * 1.12, .10, .02, .05, M, (.5, 1, 1))
        schlauch(p, [(0, .06 + 0, 1.17), (0, .6, .93), (0, .98, .38)], .025, stoff('naht', '#57301a', .6))
        # Fliegerbrille auf der Stirn
        gl = mat('glas', '#ffb340', .06, .0, 1); schlauch(p, [(-1.12, .02, .42), (-.8, -.72, .60), (0, -1.05, .68), (.8, -.72, .60), (1.12, .02, .42)], .055, stoff('gurt', '#2b211c', .7))
        for s in (-1, 1):
            g = gruppe(s * .33, -.93, .72); g.parent = p; g.rotation_euler = (math.radians(-34), 0, math.radians(s * 19)); ring(g, .255, .055, M, (0, 0, 0), (90, 0, 0), (1, .92, 1)); ei(g, 0, .01, 0, .245, gl, (1, .32, .92))
    if art == 'jet':
        # Jethelm: weiße Schale, Visier hochgeklappt
        WS = stoff('helm', '#f4f5f7', .22, None, 0, None, 1); O = stoff('helmorange', '#ff9d2e', .3, None, 0, None, .8); DK = stoff('helmdunkel', '#22252d', .5); V = mat('visier', '#ffa52e', .08, .15, 1)
        drehform(p, [(.001, 1.16)] + [(1.17 * math.sin(math.radians(a)), 1.16 * math.cos(math.radians(a))) for a in range(5, 81, 5)], WS, (0, .07, 0), (-15, 0, 0), dick=.07); ring(p, 1.145, .05, DK, (0, .115, .215), (-15, 0, 0), (1, .985, 1))
        for s in (-1, 1): ei(p, s * 1.02, .16, -.14, .40, WS, (.36, .92, 1.25)); ei(p, s * 1.15, .16, -.12, .20, DK, (.4, 1, 1.1)); ei(p, s * 1.21, .16, -.12, .10, O, (.4, 1, 1.1)); schlauch(p, [(s * 1.0, .0, -.52), (s * .84, -.30, -.78), (s * .5, -.52, -.92)], .035, DK)
        kugel = lambda q, a, b, st: [(q * math.sin(math.radians(x)), q * math.cos(math.radians(x))) for x in range(a, b, st)]
        drehform(p, kugel(1.245, 30, 67, 3), V, (0, .06, .02), (-17, 0, 0), von=-74, bis=74, dick=.03); drehform(p, kugel(1.255, 26, 33, 2), DK, (0, .06, .02), (-17, 0, 0), von=-78, bis=78, dick=.05)
        for s in (-1, 1): ei(p, s * 1.12, -.10, .46, .12, DK, (.6, 1, 1))
        schlauch(p, [(0, .30, 1.235), (0, .62, 1.06), (0, .95, .74), (0, 1.13, .36)], .085, O)
    if art == 'nord':
        def b(n, l, c):
            s = n.new('ShaderNodeSeparateXYZ'); l.new(c, s.inputs[0]); r = n.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = 0; r.inputs['From Max'].default_value = 1.2; l.new(s.outputs['Z'], r.inputs['Value']); return rampe(n, l, r.outputs[0], [(0, '#c8342f'), (.52, '#f4ecdd'), (.60, '#c8342f'), (.68, '#f4ecdd'), (.73, '#23406b')])
        R = muster('muetze', b, .95, .8); w0 = [(.001, 1.2)] + [(1.13 * math.sin(math.radians(a)), 1.2 * math.cos(math.radians(a))) for a in range(6, 70, 5)]
        k = drehform(p, w0, R, (0, .07, .04), (-13, 0, 0), dick=.06); C = stoff('buendchen', '#f4ecdd', .95, None, .8)
        g = gruppe(0, .09, .40); g.parent = p; g.rotation_euler = (math.radians(-13), 0, 0)
        for i in range(56): a = i * math.tau / 56; schlauch(g, [(1.09 * math.sin(a), -1.07 * math.cos(a), -.10), (1.14 * math.sin(a), -1.12 * math.cos(a), .02), (1.09 * math.sin(a), -1.07 * math.cos(a), .14)], .064, C)
        import random; random.seed(4)
        for i in range(210):
            z = 1 - 2 * (i + .5) / 210; a = i * 2.39996; r = math.sqrt(1 - z * z); d = Vector((r * math.cos(a), r * math.sin(a), z)); q = Vector((0, .36, 1.42)); schlauch(p, [q + d * .1, q + d * (.29 + random.random() * .05)], [.045, .028], C)
    if art == 'sommer':
        def b(n, l, c):
            w_ = n.new('ShaderNodeTexWave'); w_.wave_type = 'RINGS'; w_.rings_direction = 'Z'; w_.inputs['Scale'].default_value = 9; w_.inputs['Distortion'].default_value = 1.2; l.new(c, w_.inputs['Vector']); return rampe(n, l, w_.outputs[0], [(0, '#d9b36a'), (1, '#f3dca2')], False)
        S = muster('stroh', b, .8, .1); g = gruppe(0, .16, .62); g.parent = p; g.rotation_euler = (math.radians(-15), 0, 0)
        drehform(g, [(.001, .56), (.4, .555), (.62, .5), (.74, .36), (.8, .12), (.83, 0), (1.05, -.06), (1.32, -.07), (1.52, .0)], S, dick=.045); drehform(g, [(.845, .0), (.825, .12), (.79, .24)], stoff('band', '#e2543c', .8), dick=.05)
        # Sonnenbrille
        N = mat('gestell', '#17181d', .18, 0, 1); gl = mat('dunkel', '#1c2b3a', .05, .3, 1)
        for s in (-1, 1): a = gruppe(s * .385, -.985, .13); a.parent = p; a.rotation_euler = (0, 0, math.radians(s * 20)); ring(a, .285, .045, N, (0, 0, 0), (90, 0, 0), (1.08, .93, 1)); ei(a, 0, 0, 0, .28, gl, (1.08, .14, .93)); schlauch(p, [(s * .66, -.89, .2), (s * 1.02, -.45, .2), (s * 1.09, .1, .16)], .035, N)
        schlauch(p, [(-.12, -1.06, .2), (0, -1.09, .24), (.12, -1.06, .2)], .04, N)
    if art == 'stadt':
        B = stoff('barett', '#a32638', .95, ('noise', 40, .25, 'X'), .9); g = gruppe(.10, .12, .80); g.parent = p; g.rotation_euler = (math.radians(-10), math.radians(13), 0)
        drehform(g, [(.001, .34), (.5, .33), (.9, .22), (1.08, .06), (1.05, -.08), (.86, -.13)], B, dick=.05); ring(g, .85, .06, stoff('barettrand', '#7d1a29', .9), (0, 0, -.13)); schlauch(g, [(0, 0, .32), (.02, 0, .42), (.06, .02, .5)], .035, B)
    if art == 'kapitaen':
        N = stoff('marine', '#18264a', .75, None, .4); WS = stoff('mutzeweiss', '#fbfaf6', .8, None, .3); GO = mat('gold', '#e5b448', .22, 1); g = gruppe(0, .10, .70); g.parent = p; g.rotation_euler = (math.radians(-9), 0, 0)
        drehform(g, [(.86, -.14), (.88, .16)], N, dick=.05); drehform(g, [(.001, .47), (.6, .46), (1.02, .40), (1.10, .33), (1.02, .24), (.88, .15)], WS, dick=.03); ring(g, .895, .028, GO, (0, 0, -.06)); ring(g, .895, .028, GO, (0, 0, .06))
        drehform(g, [(.86, -.12), (1.08, -.19), (1.26, -.30)], mat('schirm', '#0c0d12', .12, 0, 1), von=-62, bis=62, dick=.045)
        ei(g, 0, -.97, .22, .11, GO, (1, .4, 1.1)); 
        for s in (-1, 1): schlauch(g, [(s * .08, -.99, .2), (s * .22, -.98, .23), (s * .36, -.93, .30)], [.05, .045, .012], GO)
    if art == 'lok':
        RO = stoff('lokrot', '#c4262e', .75, None, .4); DB = stoff('lokblau', '#16213f', .75, None, .4); GO = mat('gold', '#e5b448', .22, 1); g = gruppe(0, .10, .70); g.parent = p; g.rotation_euler = (math.radians(-9), 0, 0)
        drehform(g, [(.86, -.14), (.90, .22)], RO, dick=.05); drehform(g, [(.001, .52), (.55, .52), (.92, .48), (1.03, .40), (1.01, .30), (.90, .20)], RO, dick=.03); drehform(g, [(.905, -.06), (.915, .07)], GO, dick=.05); ring(g, 1.035, .03, DB, (0, 0, .385))
        drehform(g, [(.86, -.12), (1.08, -.19), (1.26, -.30)], mat('schirm', '#0c0d12', .12, 0, 1), von=-62, bis=62, dick=.045)
        # Flügelrad als Abzeichen
        ei(g, 0, -.985, .20, .10, GO, (1, .4, 1)); ei(g, 0, -1.02, .20, .055, DB, (1, .4, 1))
        for s in (-1, 1): schlauch(g, [(s * .09, -.99, .20), (s * .20, -.98, .23), (s * .31, -.94, .27)], [.045, .04, .012], GO)
    if art == 'strasse':
        K = stoff('hoererbuegel', '#f4f4f6', .35, None, 0, None, .5); O = stoff('hoererpolster', '#22242a', .8); A = stoff('hoererrand', '#ffb340', .35, None, 0, None, .6)
        schlauch(p, [(-1.12, .08, .1), (-.98, .08, .72), (0, .06, 1.16), (.98, .08, .72), (1.12, .08, .1)], .075, K)
        for s in (-1, 1): drehform(p, [(.001, .13), (.24, .12), (.31, .06), (.33, -.04), (.30, -.1)], K, (s * 1.15, .08, -.02), (0, s * 90, 0)); ring(p, .285, .085, O, (s * 1.06, .08, -.02), (0, 90, 0)); ring(p, .215, .025, A, (s * 1.28, .08, -.02), (0, 90, 0))
    if art == 'wueste':
        I = stoff('indigo', '#2c4f94', .9, ('noise', 9, .5, 'X'), .7); g = gruppe(0, .08, .34); g.parent = p; g.rotation_euler = (math.radians(-13), 0, 0)
        drehform(g, [(.001, .84), (.4, .80), (.8, .62), (1.02, .36), (1.08, .05)], I, dick=.05)
        for z, rr, k, w2, d in ((.06, 1.07, .15, 5, 3), (.25, 1.05, .16, -7, -4), (.44, .93, .16, 8, 5), (.60, .74, .15, -9, -5)): ring(g, rr, k, I, (0, 0, z), (d, w2, 0), (1, .99, 1.05))
        schlauch(g, [(.95, .45, .1), (1.12, .75, -.35), (1.02, .98, -.95), (1.15, 1.2, -1.45)], [.15, .17, .17, .12], I); ei(g, 0, -1.16, .30, .11, mat('messing', '#d9a94a', .25, 1), (1.25, .45, 1.25))
    if art in ('anden', 'west'):
        F = stoff('filz' + art, '#6a4128' if art == 'anden' else '#e9d9b8', .95, ('noise', 40, .2, 'X'), .6); g = gruppe(0, .14, .64); g.parent = p; g.rotation_euler = (math.radians(-13), 0, 0)
        if art == 'anden': drehform(g, [(.001, .74), (.45, .72), (.70, .60), (.82, .36), (.84, 0), (1.04, -.05), (1.24, -.02), (1.33, .08)], F, dick=.05); [drehform(g, [(.862, z), (.856, z + .075)], stoff('hb%d' % i, f, .85), dick=.05) for i, (z, f) in enumerate(((.03, '#d6336c'), (.105, '#ffd166'), (.18, '#2f9e8f')))]
        else:
            o = drehform(g, [(.001, .62), (.30, .66), (.58, .74), (.74, .56), (.83, .28), (.84, 0), (1.05, -.07), (1.35, -.06), (1.60, .04)], F, dick=.055)
            for v in o.data.vertices:
                q = math.hypot(v.co.x, v.co.y)
                if q > .9: v.co.z += .42 * (abs(v.co.x) / 1.6) ** 2.2 - .10 * (abs(v.co.y) / 1.6) ** 2
                elif v.co.z > .5: v.co.z -= .20 * math.exp(-(v.co.x / .22) ** 2)
            drehform(g, [(.865, .02), (.86, .16)], stoff('hutband', '#7a3b1e', .5), dick=.05); ei(g, 0, -.90, .09, .09, mat('chrom', '#d8dbe2', .18, 1), (1.2, .4, .9))
    if art == 'afrika':
        g = gruppe(0, .12, .60); g.parent = p; g.rotation_euler = (math.radians(-12), 0, 0); W_ = kleid('afrika')
        drehform(g, [(.001, .50), (.55, .49), (.76, .42), (.84, .28), (.90, .0), (1.06, -.14), (1.30, -.32)], W_, dick=.055); drehform(g, [(.90, .02), (.885, .10)], stoff('saum', '#143a5a', .8), dick=.05)
    if art == 'silvester':
        Z = stoff('zylinder', '#15161d', .28, None, .5, None, .5); g = gruppe(.06, .10, .66); g.parent = p; g.rotation_euler = (math.radians(-11), math.radians(8), 0)
        drehform(g, [(.001, .80), (.78, .80), (.85, .765), (.87, .71), (.82, .45), (.82, 0), (1.02, -.05), (1.20, -.04), (1.30, .04)], Z, dick=.05); drehform(g, [(.855, .01), (.85, .24)], pailletten('bandglitzer', '#ffe39a', '#d79a2c', 20), dick=.05); ring(g, 1.31, .035, Z, (0, 0, .05))
    if art == 'weihnacht':
        zipfel(p, [stoff('wichtelrot', '#c4262e', .9, ('noise', 40, .3, 'X'), .8)], *ZIPFEL); F = stoff('fell2', '#fbf7ee', .95, ('noise', 30, 1, 'X'), .8); ring(p, 1.075, .15, F, (0, .10, .36), (-14, 0, 0), (1, .97, 1)); ei(p, 1.27, .32, .42, .24, F)
    if art == 'schlaf':
        zipfel(p, [stoff('muetzenblau', '#5b8fc9', .9, None, .6), stoff('muetzenhell', '#fbf7ee', .9, None, .6)], *(ZIPFEL if seite > 0 else ZIPFEL_BETT), 4); ring(p, 1.075, .10, stoff('bund', '#fbf7ee', .95, None, .8), (0, .10, .36), (-14, 0, 0), (1, .97, 1)); ei(p, *((1.27, .32, .45) if seite > 0 else (-1.27, -.86, .62)), .19, stoff('bommel', '#ffd166', .95, ('noise', 30, 1, 'X'), .8))
    if art == 'winter':
        F = stoff('pelz', '#a98361', .95, ('noise', 26, 1, 'X'), .9, ('#c9a784', 9)); L = stoff('muetzenleder', '#1f3f63', .55, ('noise', 22, .2, 'X'), .2)
        drehform(p, [(.001, 1.16)] + [(1.13 * math.sin(math.radians(a)), 1.16 * math.cos(math.radians(a))) for a in range(6, 73, 6)], L, (0, .06, 0), (-14, 0, 0), dick=.05); ring(p, 1.05, .15, F, (0, .10, .36), (-14, 0, 0), (1, .97, 1.1)); ei(p, 0, -.86, .76, .42, F, (1.35, .36, .72), (-26, 0, 0)); ei(p, 0, -1.02, .80, .075, mat('messing', '#d9a94a', .25, 1), (1, .5, 1), (-26, 0, 0))
        for s in (-1, 1): ei(p, s * 1.02, .12, -.12, .40, F, (.36, .85, 1.35)); schlauch(p, [(s * 1.03, .02, -.55), (s * .96, -.14, -.78), (s * .98, -.16, -.98)], .035, L); ei(p, s * .98, -.16, -1.0, .075, F)
    if art == 'regen':
        # Südwester: vorn hochgeschlagen, hinten lang
        Y = kleid(art); N = stoff('regennaht', '#d99a08', .5); g = gruppe(0, .10, .50); g.parent = p; g.rotation_euler = (math.radians(-12), 0, 0)
        def krempe(o):
            for v in o.data.vertices:
                q = math.hypot(v.co.x, v.co.y)
                if q > .99: c = -v.co.y / q; f = q - .98; v.co.z += f * (.95 * max(0, c) ** 1.5 - .55 * max(0, -c)); v.co.y += f * (.7 * max(0, -c) + .25 * max(0, c))
        krempe(drehform(g, [(.001, .80), (.22, .785), (.48, .70), (.72, .53), (.88, .30), (.96, .06), (1.0, -.04), (1.20, -.18), (1.42, -.36), (1.62, -.52)], Y, dick=.055)); [krempe(ring(g, a, .014, N, (0, 0, 0))) for a in ()]
        for a, b in ((1.14, -.10), (1.32, -.245), (1.50, -.39)): krempe(drehform(g, [(a - .012, b), (a, b + .012), (a + .012, b)], N))
        schlauch(p, [(-1.03, -.02, .10), (-.93, -.30, -.52), (-.55, -.62, -.86), (0, -.74, -.96), (.55, -.62, -.86), (.93, -.30, -.52), (1.03, -.02, .10)], .035, N)
    if art == 'morgen':
        # Schlafbrille auf der Stirn
        S = stoff('schlafbrille', '#5a4a86', .7, None, .6); schlauch(p, [(-1.10, .10, .34), (-.8, -.70, .60), (0, -1.02, .72), (.8, -.70, .60), (1.10, .10, .34)], .035, stoff('brillenband', '#46386d', .8))
        for s in (-1, 1): g = gruppe(s * .33, -.94, .70); g.parent = p; g.rotation_euler = (math.radians(-36), 0, math.radians(s * 18)); ei(g, 0, 0, 0, .33, S, (1.12, .30, .80)); schlauch(g, [(-.15, -.10, .0), (0, -.115, -.07), (.15, -.10, .0)], .026, stoff('wimper', '#f4ecdd', .8))
def zipfel(p, mm, bahn, radien, breit=0):
    # Mütze aus einem Stück: Ringe entlang einer weichen Bahn, mm = Stoffe im Wechsel
    q = [Vector(x) for x in bahn]; q = [q[0] * 2 - q[1]] + q + [q[-1] * 2 - q[-2]]; ra = [radien[0]] + list(radien) + [radien[-1]]; m = []; R = []; T = 10
    for i in range(1, len(q) - 2):
        for k in range(T): u = k / T; f = lambda a, b, c, d: .5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3); m.append(f(*q[i - 1:i + 3])); R.append(f(*ra[i - 1:i + 3]))
    m.append(q[-2]); R.append(ra[-1]); v = []; x = Vector((1, 0, 0)); n = 48
    for i, c in enumerate(m):
        d = (m[min(i + 1, len(m) - 1)] - m[max(i - 1, 0)]).normalized(); x = (x - d * x.dot(d)).normalized(); y = d.cross(x); v += [c + (x * math.cos(a * math.tau / n) + y * math.sin(a * math.tau / n)) * max(.01, R[i]) for a in range(n)]
    f = [(a * n + b, a * n + (b + 1) % n, (a + 1) * n + (b + 1) % n, (a + 1) * n + b) for a in range(len(m) - 1) for b in range(n)]; o = netz(v, f, mm, glatt=True, mi=[(a // breit) % len(mm) if breit else 0 for a in range(len(m) - 1) for b in range(n)]); o.parent = p; return o
def pailletten(name, hell, dunkel, dichte=17):
    # Jede Paillette ist eine kleine Metallscheibe mit zufälliger Neigung, darum funkelt der Stoff
    if name in MAT: return MAT[name]
    m = mat(name, hell, .24, 1); n = m.node_tree.nodes; l = m.node_tree.links; b = n['Principled BSDF']; tc = n.new('ShaderNodeTexCoord'); v = n.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = dichte; l.new(tc.outputs['Object'], v.inputs['Vector']); s = n.new('ShaderNodeSeparateXYZ'); l.new(v.outputs['Color'], s.inputs[0]); l.new(rampe(n, l, s.outputs['X'], [(0, dunkel), (1, hell)], False), b.inputs['Base Color'])
    u = n.new('ShaderNodeBump'); u.inputs['Strength'].default_value = .5; u.inputs['Distance'].default_value = .03; u.invert = True; l.new(v.outputs['Distance'], u.inputs['Height']); a = n.new('ShaderNodeVectorMath'); a.operation = 'SUBTRACT'; a.inputs[1].default_value = (.5, .5, .5); l.new(v.outputs['Color'], a.inputs[0]); c = n.new('ShaderNodeVectorMath'); c.operation = 'SCALE'; c.inputs['Scale'].default_value = .55; l.new(a.outputs[0], c.inputs[0])
    d = n.new('ShaderNodeVectorMath'); l.new(c.outputs[0], d.inputs[0]); l.new(u.outputs[0], d.inputs[1]); e = n.new('ShaderNodeVectorMath'); e.operation = 'NORMALIZE'; l.new(d.outputs[0], e.inputs[0]); l.new(e.outputs[0], b.inputs['Normal']); return m
def winkel(n, l, c, mal):
    s = n.new('ShaderNodeSeparateXYZ'); l.new(c, s.inputs[0]); a = n.new('ShaderNodeMath'); a.operation = 'ARCTAN2'; l.new(s.outputs['X'], a.inputs[0]); l.new(s.outputs['Y'], a.inputs[1]); m = n.new('ShaderNodeMath'); m.operation = 'MULTIPLY'; m.inputs[1].default_value = mal / math.tau; l.new(a.outputs[0], m.inputs[0]); return m.outputs[0], s.outputs['Z']
def streifen(name, zahl, hell='#fbf7ee', dunkel='#5b8fc9'):
    def b(n, l, c): w_, _ = winkel(n, l, c, zahl * 2); q = n.new('ShaderNodeMath'); q.operation = 'PINGPONG'; q.inputs[1].default_value = 1; l.new(w_, q.inputs[0]); return rampe(n, l, q.outputs[0], [(0, hell), (.55, dunkel)])
    return muster(name, b, .9, .6)
def strickbild():
    # Zählmuster: zwei Rentiere sehen einen Schneestern an, darüber und darunter Bordüren
    ren = ['.#.#..#......', '.##.##.......', '..###........', '.####........', '#####........', '..###.....##.', '..##########.', '...#########.', '...########..', '...#.#...#.#.', '...#.#...#.#.', '...#.#...#.#.']; stern = ['....#....', '.#..#..#.', '..#.#.#..', '...###...', '#########', '...###...', '..#.#.#..', '.#..#..#.', '....#....']
    B, H = 36, 36; g = [[0] * B for _ in range(H)]
    def setz(bild, x0, y0, sp=False):
        for y, z in enumerate(bild):
            for x, c in enumerate(z[::-1] if sp else z):
                if c == '#': g[y0 + y][(x0 + x) % B] = 1
    setz(stern, -4, 13); setz(ren, 6, 11); setz(ren, 19, 11, True)
    for x in range(B):
        g[1][x] = g[7][x] = g[26][x] = g[32][x] = 1; g[3][x] = g[28][x] = x % 4 == 0; g[4][x] = g[29][x] = x % 4 in (1, 3); g[5][x] = g[30][x] = x % 4 == 2; g[9][x] = g[24][x] = x % 6 == 3
    im = D.images.new('strick', B * 4, H * 4); rot, weiss = (.74, .11, .13), (.98, .95, .90); px = []
    for y in range(H * 4 - 1, -1, -1):
        for x in range(B * 4): f = weiss if g[y // 4][x // 4] else rot; k = .86 if (x % 4 == 0 or y % 4 == 3) else 1; px += [f[0] * k, f[1] * k, f[2] * k, 1]
    im.pixels = px; im.pack(); return im
def strick(name):
    def b(n, l, c):
        w_, z = winkel(n, l, c, 3); r = n.new('ShaderNodeMapRange'); r.clamp = False; r.inputs['From Min'].default_value = -.98; r.inputs['From Max'].default_value = .98; l.new(z, r.inputs['Value']); k = n.new('ShaderNodeCombineXYZ'); a = n.new('ShaderNodeMath'); a.inputs[1].default_value = .5 / 36; l.new(w_, a.inputs[0]); l.new(a.outputs[0], k.inputs[0]); l.new(r.outputs[0], k.inputs[1]); t = n.new('ShaderNodeTexImage'); t.image = strickbild(); l.new(k.outputs[0], t.inputs['Vector']); return t.outputs[0]
    return muster(name, b, .95, .7)
# ---------- Kleidung: Farbe und Zubehör je Outfit. Der Rumpf ist eine Eiform mit Mitte im Ursprung der Gruppe
def kleid(art):
    if art == 'glitzer': art = 'silvester'   # Silvester bei Tag: gleiche Jacke, ohne Zylinder und Wunderkerze
    if art == 'pilot': return stoff('jacke', '#7a4526', .48, ('noise', 22, .25, 'X'), .1, ('#5c321a', 5), .15)
    if art == 'nord':
        def b(n, l, c):
            s = n.new('ShaderNodeSeparateXYZ'); l.new(c, s.inputs[0]); a = n.new('ShaderNodeMath'); a.operation = 'ARCTAN2'; l.new(s.outputs['X'], a.inputs[0]); l.new(s.outputs['Y'], a.inputs[1])
            m = n.new('ShaderNodeMath'); m.operation = 'MULTIPLY'; m.inputs[1].default_value = 18 / math.tau; l.new(a.outputs[0], m.inputs[0]); q = n.new('ShaderNodeMath'); q.operation = 'PINGPONG'; q.inputs[1].default_value = .5; l.new(m.outputs[0], q.inputs[0])
            t = n.new('ShaderNodeMath'); t.operation = 'MULTIPLY'; t.inputs[1].default_value = .30; l.new(q.outputs[0], t.inputs[0]); z = n.new('ShaderNodeMath'); z.operation = 'ADD'; l.new(s.outputs['Z'], z.inputs[0]); l.new(t.outputs[0], z.inputs[1]); r = n.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = -1; r.inputs['From Max'].default_value = 1.15; l.new(z.outputs[0], r.inputs['Value'])
            return rampe(n, l, r.outputs[0], [(0, '#23406b'), (.20, '#f4ecdd'), (.25, '#23406b'), (.52, '#f4ecdd'), (.57, '#c8342f'), (.64, '#f4ecdd'), (.69, '#23406b'), (.76, '#f4ecdd'), (.80, '#c8342f')])
        return muster('pulli', b, .95, .8)
    if art == 'sommer':
        def b(n, l, c):
            v = n.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = 2.7; l.new(c, v.inputs['Vector']); f = rampe(n, l, v.outputs['Distance'], [(0, '#ffd166'), (.10, '#ff7a5c'), (.27, '#fff4e4'), (.31, '#138a8f')]); return f
        return muster('hawaii', b, .8, .2)
    if art == 'wueste': return stoff('leinen', '#f0e4c9', .95, ('noise', 45, .3, 'X'), .5)
    if art == 'west': return stoff('jeans', '#3f6796', .85, ('noise', 90, .3, 'X'), .3, ('#557fb0', 7))
    if art == 'anden':
        def b(n, l, c):
            s = n.new('ShaderNodeSeparateXYZ'); l.new(c, s.inputs[0]); q = n.new('ShaderNodeMath'); q.operation = 'MULTIPLY_ADD'; q.inputs[1].default_value = 1.35; q.inputs[2].default_value = 4; l.new(s.outputs['Z'], q.inputs[0]); f = n.new('ShaderNodeMath'); f.operation = 'FRACT'; l.new(q.outputs[0], f.inputs[0])
            return rampe(n, l, f.outputs[0], [(0, '#c22f4e'), (.30, '#ffd166'), (.37, '#2f9e8f'), (.52, '#fbf1dc'), (.58, '#c22f4e'), (.76, '#f08a3c'), (.84, '#5b2a6e'), (.93, '#fbf1dc')])
        return muster('poncho', b, .95, .8)
    if art == 'afrika':
        def b(n, l, c):
            v = n.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = 2.3; v.inputs['Randomness'].default_value = .12; l.new(c, v.inputs['Vector']); return rampe(n, l, v.outputs['Distance'], [(0, '#143a5a'), (.09, '#ffd166'), (.17, '#d9482b'), (.27, '#fff0d4'), (.32, '#143a5a'), (.38, '#f29a2e'), (.52, '#1b7f6b')])
        return muster('waxprint', b, .8, .2)
    if art == 'stadt': return stoff('mantel', '#c9a676', .8, ('noise', 60, .12, 'X'), .4)
    if art == 'silvester': return pailletten('glitzer', '#fff0cc', '#d6a75c', 24)
    if art == 'weihnacht': return strick('rentierpulli')
    if art == 'winter': return stoff('daune', '#f0641e', .42, ('noise', 7, .5, 'X'), .2, None, .25)
    if art == 'regen': return stoff('oelzeug', '#ffc61a', .3, ('noise', 5, .15, 'X'), 0, None, .6)
    if art == 'jet': return stoff('fliegeranzug', '#5d6a48', .8, ('noise', 45, .2, 'X'), .3, ('#525e3f', 6))
    if art == 'morgen': return stoff('frottee', '#6fa3bd', .95, ('noise', 55, .9, 'X'), .9)
    if art == 'schlaf': return streifen('pyjama', 13)
    if art == 'lok': return stoff('lokuniform', '#1a2850', .75, ('noise', 60, .1, 'X'), .4)
    if art == 'kapitaen': return stoff('uniform', '#18264a', .75, ('noise', 60, .1, 'X'), .4)
    return stoff('hoodie', '#ffb340', .9, ('noise', 50, .15, 'X'), .7)
def fluegel(p, s, art, haltung):
    # Flügel als Arm: Ärmel in Kleidfarbe, Federspitzen hell und grau
    K = kleid(art); F = stoff('feder', '#dfe3ea', .8, None, .5); F2 = stoff('federgrau', '#8f9aad', .8, None, .5)
    P = {'haengt': [(s * .66, 0, .42), (s * .98, -.05, .02), (s * 1.02, -.14, -.42)], 'winkt': [(s * .66, 0, .42), (s * 1.12, -.12, .62), (s * 1.42, -.22, 1.12)], 'winkt2': [(s * .66, 0, .42), (s * 1.18, -.12, .52), (s * 1.62, -.22, .92)], 'huefte': [(s * .66, 0, .42), (s * 1.12, .02, .06), (s * .84, -.34, -.22)], 'steuer': [(s * .62, -.1, .40), (s * .80, -.55, .22), (s * .42, -.92, .30)], 'zeigt': [(s * .66, 0, .42), (s * 1.15, -.3, .40), (s * 1.58, -.55, .50)], 'tasse': [(s * .66, 0, .42), (s * 1.06, -.34, .0), (s * .74, -.86, .10)], 'gaehnt': [(s * .66, 0, .42), (s * 1.24, -.42, .30), (s * .92, -1.12, .82)]}[haltung] if isinstance(haltung, str) else [(s * .66, 0, .42), (s * .97, -.06 - .24 * haltung, .02), (s * .95, -.16 - .50 * haltung, -.34 + .16 * abs(haltung))]
    if art == 'weihnacht': K = stoff('strickrot', '#bd1f26', .95, ('noise', 40, .5, 'X'), .7)
    if art == 'schlaf': K = stoff('pyjamablau', '#5b8fc9', .9, None, .6)
    if art == 'winter':
        q = [Vector(P[0]) * (1 - t) ** 2 + (Vector(P[1]) * 2 - (Vector(P[0]) + Vector(P[2])) / 2) * 2 * t * (1 - t) + Vector(P[2]) * t * t for t in [i / 16 for i in range(17)]]; schlauch(p, q, [(.29 - .05 * i / 16) * (1 if i % 4 else .80) for i in range(17)], K)
    else: schlauch(p, P, [.25, .23, .20], K)
    a, b = Vector(P[1]), Vector(P[2]); d = (b - a).normalized(); quer = d.cross(Vector((0, -1, 0))).normalized()
    ring_ = schlauch(p, [b - d * .03, b + d * .07], .225, {'pilot': stoff('fell', '#efdcb8', .95, ('noise', 30, 1, 'X'), .8), 'nord': stoff('buendchen', '#f4ecdd', .95, None, .8), 'kapitaen': mat('gold', '#e5b448', .22, 1), 'west': stoff('fell', '#efdcb8', .95, ('noise', 30, 1, 'X'), .8), 'wueste': stoff('indigo', '#2c4f94', .9, ('noise', 9, .5, 'X'), .7), 'afrika': stoff('saum', '#143a5a', .8), 'lok': stoff('lokrot', '#c4262e', .75, None, .4), 'silvester': stoff('hemd', '#fbfaf6', .8, None, .3), 'glitzer': stoff('hemd', '#fbfaf6', .8, None, .3), 'weihnacht': stoff('buendchen', '#f4ecdd', .95, None, .8), 'winter': stoff('winterblau', '#1f3f63', .8, None, .4), 'morgen': stoff('frotteehell', '#f4ecdd', .95, ('noise', 55, .9, 'X'), .9), 'schlaf': stoff('pyjamarand', '#fbf7ee', .9, None, .5)}.get(art, K))
    if art == 'silvester' and haltung in ('winkt', 'winkt2', 'zeigt'): wunderkerze(p, b + d * .20 + Vector((0, -.12, 0)), Vector((s * (.42 if haltung == 'winkt' else .10), -.14, .74)))
    if haltung == 'tasse': tasse(p, b + d * .26 + Vector((0, -.10, .06)))
    for i, (w_, g, m) in enumerate(((-.42, .40, F), (0, .50, F), (.42, .40, F2))): e = b + (d * math.cos(w_) + quer * math.sin(w_)) * g + d * .02; schlauch(p, [b + d * .02 + quer * .09 * (i - 1), (b + e) / 2 + quer * .06 * (i - 1), e], [.13, .125, .055], m)
def wunderkerze(p, o, r):
    import random; z = random.Random(7); schlauch(p, [o - r * .25, o + r], .022, mat('draht', '#8d9099', .4, 1)); e = o + r; schlauch(p, [o + r * .45, e], .038, stoff('brennmasse', '#6b6660', .9))
    def g(name, farbe, st): m = leucht(name, farbe, {}); m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = st; return m
    W, G, O = g('funkeweiss', '#fff6d8', 3), g('funkegold', '#ffd25e', 1.6), g('funkeorange', '#ff9d3a', 1.4); H = g('schein', '#ffcf6a', 1.0); n = H.node_tree.nodes; l = H.node_tree.links; y = n.new('ShaderNodeLayerWeight'); y.inputs[0].default_value = .5; k = n.new('ShaderNodeMath'); k.operation = 'SUBTRACT'; k.inputs[0].default_value = 1; l.new(y.outputs['Facing'], k.inputs[1]); q = n.new('ShaderNodeMath'); q.operation = 'POWER'; q.inputs[1].default_value = 3.5; l.new(k.outputs[0], q.inputs[0]); f = n.new('ShaderNodeMath'); f.operation = 'MULTIPLY'; f.inputs[1].default_value = .55; l.new(q.outputs[0], f.inputs[0]); l.new(f.outputs[0], n['Principled BSDF'].inputs['Alpha'])
    ei(p, *e, .46, H); ei(p, *e, .085, W)
    for i in range(46):
        c = 1 - 2 * (i + .5) / 46; a = i * 2.39996; d = Vector((math.sqrt(1 - c * c) * math.cos(a), math.sqrt(1 - c * c) * math.sin(a), c)); L = z.uniform(.20, .46); schlauch(p, [e + d * .06, e + d * L], [.017, .007], (W, G, O)[i % 3])
        if i % 3 == 0: ei(p, *(e + d * (L + .05)), z.uniform(.018, .032), (G, W, O)[i % 3 - 1], fein=10)
    L_ = D.lights.new('F', 'POINT'); L_.energy = 26; L_.color = lin('#ffc060')[:3]; L_.shadow_soft_size = .15; o_ = D.objects.new('F', L_); bpy.context.scene.collection.objects.link(o_); o_.location = e; o_.parent = p
def tasse(p, o):
    T = stoff('tasse', '#e2543c', .2, None, 0, None, .9); drehform(p, [(.001, -.20), (.17, -.20), (.21, -.15), (.215, .20)], T, o, dick=.035); drehform(p, [(.001, .13), (.20, .13)], stoff('kaffee', '#3a1f10', .15, None, 0, None, .6), o); ring(p, .115, .03, T, o + Vector((.27, .02, .0)), (90, 0, 0)); ei(p, o.x, o.y - .215, o.z, .07, stoff('herz', '#fff4e4', .4), (1, .25, 1))
    D_ = mat('dampf', '#ffffff', 1, glas=.42)
    for x, h in ((-.07, .42), (.07, .34)): schlauch(p, [o + Vector((x, 0, .20)), o + Vector((x + .07, 0, .20 + h * .35)), o + Vector((x - .05, 0, .20 + h * .7)), o + Vector((x + .03, 0, .20 + h))], [.012, .034, .030, .004], D_)
def beine(p, art, phase, tief=0):
    # Ein Augenblick im Gehen: Standbein gleitet nach hinten, Schwungbein hebt den Fuß und kommt nach vorn (vorn ist -y)
    ROT = stoff('fuss', '#f0502a', .4, None, 0, None, .4)
    for s in (-1, 1):
        q = (phase + (0 if s > 0 else .5)) % 1; A = .46
        if q < .5: y, h, n = -A + 4 * A * q, 0, math.radians(-16 * max(0, 1 - q * 8) + 22 * max(0, q * 8 - 3))
        else: k = (q - .5) * 2; y, h, n = A * math.cos(math.pi * k), .40 * math.sin(math.pi * k) ** .8, math.radians(38 * math.cos(math.pi * k * .9) * (1 - k * .5))
        y += .02; h += tief; f = gruppe(s * .30, y, -1.30 + h); f.parent = p; f.rotation_euler = (n, 0, 0); hueft = Vector((s * .27, 0, -.72)); ende = Vector((s * .30, y, -1.24 + h)); knie = (hueft + ende) / 2 + Vector((0, -.10 - .28 * (h - tief) - .05 * (q > .5), .02))
        schlauch(p, [hueft, knie, ende], .095, ROT)
        T = schuhe(art)
        if T:
            ei(f, 0, -.16, 0, .24, T, (.92, 1.45, .72)); schlauch(f, [(0, 0, .02), (0, .02, .28)], .17, T); ei(f, 0, -.16, -.13, .25, sohle(art), (.95, 1.47, .22))
        else:
            for a in (-26, 0, 26): e = Vector((math.sin(math.radians(a)) * .44, -.04 - math.cos(math.radians(a)) * .44, -.14)); schlauch(f, [(0, -.02, -.06), (e.x * .5, e.y * .5, -.11), e], [.085, .085, .06], ROT)
            netz([(0, -.02, -.10)] + [(math.sin(math.radians(a)) * .38, -.04 - math.cos(math.radians(a)) * .38, -.13) for a in (-26, 0, 26)], [(0, 1, 2), (0, 2, 3)], ROT).parent = f
def sohle(art): return stoff('sohle', {'strasse': '#ffb340', 'lok': '#2b2c33', 'silvester': '#2b2c33', 'glitzer': '#2b2c33', 'regen': '#1f4a37', 'morgen': '#8a5a3c'}.get(art, '#e8e2d4'), .7)
def schuhe(art):
    S = {'jet': ('fliegerstiefel', '#1d1e22', .35, None, 0, None, .5), 'pilot': ('stiefel', '#3a2417', .45, None, 0, None, .3), 'strasse': ('sneaker', '#f6f6f8', .45, None, 0, None, .3), 'nord': ('gummi', '#2f6b4f', .3, None, 0, None, .7), 'west': ('cowboystiefel', '#8a4a22', .4, None, 0, None, .4), 'wueste': ('wuestenstiefel', '#b98d5a', .8), 'anden': ('andenschuh', '#4a2f1c', .6), 'lok': ('lackschuh', '#121318', .2, None, 0, None, .9), 'silvester': ('lackschuh', '#121318', .2, None, 0, None, .9), 'glitzer': ('lackschuh', '#121318', .2, None, 0, None, .9), 'weihnacht': ('wichtelstiefel', '#4a2f1c', .6), 'winter': ('schneestiefel', '#1f3f63', .5, None, .2), 'regen': ('gummigruen', '#2f8f5b', .22, None, 0, None, .9), 'morgen': ('pantoffel', '#f2dfc2', .95, ('noise', 30, 1, 'X'), .9)}.get(art); return S and stoff(*S)
def rumpf(p, art, arme, unten=True, gang=None):
    K = kleid(art); auf = lambda x, z: -.92 * math.sqrt(max(0, .86 ** 2 - x * x - (z / 1.12) ** 2))
    if art == 'winter': drehform(p, [(max(.001, (.84 * math.sqrt(max(0, 1 - (z / .97) ** 2)) + .02) * (.90 + .15 * abs(math.sin((z + .96) / .32 * math.pi)) ** .55)), z) for z in [.96 - i * .02 for i in range(97)]], K, sk=(1.04, .97, 1))
    else: ei(p, 0, 0, 0, .86, K, (1, .92, 1.12))
    for s, h in zip((-1, 1), arme): fluegel(p, s, art, h)
    ROT = stoff('fuss', '#f0502a', .4, None, 0, None, .4)
    if art == 'pilot':
        F = stoff('fell', '#efdcb8', .95, ('noise', 30, 1, 'X'), .8); ring(p, .60, .16, F, (0, -.03, .70), (8, 0, 0)); M = mat('messing', '#d9a94a', .25, 1); schlauch(p, [(0, -.74, .42), (0, -.80, 0), (0, -.70, -.55)], .028, M)
        W = stoff('schal', '#fbf7ee', .85, None, .6); ring(p, .56, .13, W, (0, -.06, .84), (6, 0, 0)); S = stoff('schal2', '#f3ecdc', .85, None, .6)
        o = schlauch(p, [(.32, .42, .86), (.62, .95, .92), (.72, 1.45, .72), (.95, 1.92, .92)], [.14, .15, .15, .11], W); o.scale = (1, 1, 1)
        for s in (-1, 1): kasten(s * .44, -.70, -.12, .3, .08, .05, stoff('naht', '#57301a', .6), .02, True, p).rotation_euler = (0, 0, s * .55)
        ei(p, -.42, -.70, .32, .1, M, (1.7, .3, .55), (0, 0, -30))
    if art == 'nord':
        C = stoff('buendchen', '#f4ecdd', .95, None, .8); ring(p, .56, .15, stoff('rollkragen', '#23406b', .95, None, .8), (0, -.02, .82))
        if unten: ring(p, .70, .10, C, (0, 0, -.60), (0, 0, 0), (1, .92, 1))
    if art == 'sommer':
        H = kleid(art); [ei(p, s * .27, -.60, .70, .24, H, (1, .35, .62), (24, s * -28, s * 20)) for s in (-1, 1)]; ei(p, 0, -.63, .66, .24, stoff('gefieder', '#f7f3ea', .8, ('noise', 14, .12, 'X'), .5), (.7, .5, .9), (20, 0, 0))
        for z in (.32, .04, -.26): ei(p, 0, -.80 + abs(z) * .1, z, .05, stoff('knopf', '#fff4e4', .3), (1, .5, 1))
        B = [stoff('bl%d' % i, f, .8, None, .4) for i, f in enumerate(('#ff6b8b', '#ffd166', '#fff4e4'))]
        for i in range(22):
            a = i * math.tau / 22; c = Vector((.64 * math.sin(a), -.03 - .62 * math.cos(a), .72 - .10 * math.cos(a))); ei(p, *c, .105, B[i % 3], (1, 1, .75), fein=20); ei(p, c.x * 1.13, c.y * 1.13, c.z, .04, B[1], fein=12)
    if art == 'stadt':
        S = muster('streifen', lambda n, l, c: (lambda w_: (l.new(c, w_.inputs['Vector']), setattr(w_, 'bands_direction', 'Z'), setattr(w_.inputs['Scale'], 'default_value', 1.9), rampe(n, l, w_.outputs[0], [(0, '#1f2c4d'), (.42, '#fbf7ee')]))[-1])(n.new('ShaderNodeTexWave')), .9)
        ei(p, 0, -.10, .10, .80, S, (.52, .97, 1.04)); K2 = stoff('mantelkragen', '#b48f5d', .8, None, .4)
        for s in (-1, 1): ei(p, s * .42, -.62, .48, .30, K2, (.55, .3, 1.2), (12, s * 24, s * 30)); [ei(p, s * .52, -.72 + abs(z) * .1, z, .055, stoff('hornknopf', '#4a2f1c', .3), (1, .5, 1)) for z in (.05, -.25)]
        ring(p, .54, .12, stoff('halstuch', '#a32638', .85, None, .6), (0, -.05, .84)); ei(p, .16, -.68, .72, .15, stoff('halstuch', '#a32638'), (1, .7, .9)); schlauch(p, [(.16, -.70, .7), (.30, -.82, .46), (.26, -.84, .22)], [.09, .11, .04], MAT['halstuch'])
        if unten: ring(p, .845, .055, K2, (0, 0, -.22), (0, 0, 0), (1, .92, 1))
    if art == 'kapitaen':
        GO = mat('gold', '#e5b448', .22, 1); H = stoff('hemd', '#fbfaf6', .8, None, .3); ei(p, 0, -.18, .34, .62, H, (.45, .97, .9)); schlauch(p, [(0, -.72, .66), (0, -.83, .40), (0, -.82, .08)], [.06, .085, .05], stoff('krawatte', '#0d1428', .6))
        for s in (-1, 1):
            ei(p, s * .30, -.64, .44, .30, stoff('revers', '#101b38', .7, None, .4), (.42, .3, 1.35), (14, s * 20, s * 22)); [ei(p, s * .25, -.80 + abs(z) * .12, z, .06, GO, (1, .5, 1)) for z in (-.02, -.26, -.50)]; o = kasten(s * .66, -.02, .56, .34, .42, .07, GO, .03, True, p); o.rotation_euler = (0, s * .62, 0)
        for i in range(3): kasten(-.50, -.71, .20 + i * 0, .001, .001, .001, GO, 0, True, p)
        ei(p, -.50, -.68, .28, .10, GO, (1.9, .3, .55), (0, 0, -32)); ring(p, .52, .09, H, (0, -.04, .84), (8, 0, 0))
    if art == 'wueste':
        I = stoff('indigo', '#2c4f94', .9, ('noise', 9, .5, 'X'), .7); ring(p, .56, .17, I, (0, -.03, .78), (8, 0, 0)); ring(p, .50, .14, I, (0, -.06, .92), (3, 4, 0)); schlauch(p, [(-.30, -.52, .72), (-.36, -.76, .36), (-.28, -.88, -.06), (-.36, -.84, -.42)], [.13, .16, .17, .13], I)
        B = stoff('ledergurt', '#7a4526', .5)
        if unten: ring(p, .845, .06, B, (0, 0, -.20), (0, 0, 0), (1, .92, 1)); ei(p, .1, -.80, -.20, .11, mat('messing', '#d9a94a', .25, 1), (1.1, .4, 1))
    if art == 'anden':
        o = drehform(p, [(.50, .86), (.72, .66), (.92, .34), (1.06, 0), (1.14, -.34)], K, dick=.05)
        for v in o.data.vertices: v.co.z -= .22 * max(0, -v.co.y) ** 2 * (v.co.z < .3)
        ring(p, .52, .11, stoff('ponchorand', '#5b2a6e', .9, None, .7), (0, -.03, .86)); H = stoff('hoseanden', '#3a3f55', .85); ei(p, 0, 0, -.28, .74, H, (1, .92, .9))
    if art == 'west':
        F = stoff('fell', '#efdcb8', .95, ('noise', 30, 1, 'X'), .8); ring(p, .60, .16, F, (0, -.01, .70), (8, 0, 0)); T = stoff('halstuchrot', '#c8342f', .85, None, .5); ring(p, .54, .12, T, (0, -.06, .84), (6, 0, 0)); netz([(-.34, -.62, .74), (.34, -.62, .74), (0, -.90, .22), (0, -.80, .62)], [(0, 3, 2), (3, 1, 2)], T, glatt=True).parent = p
        M = mat('kupfer', '#c98a4b', .25, 1)
        for z in (.12, -.14, -.40): ei(p, 0, -.80 + abs(z + .1) * .12, z, .055, M, (1, .5, 1))
        for s in (-1, 1): o = kasten(s * .42, -.70, .22, .30, .06, .26, stoff('jeansdunkel', '#30507a', .85), .03, True, p); o.rotation_euler = (-.18, 0, s * .52); ei(p, s * .43, -.755, .29, .035, M, (1, .5, 1), fein=16)
    if art == 'afrika':
        S = stoff('saum', '#143a5a', .8); G_ = stoff('stickerei', '#ffd166', .7); ring(p, .56, .10, S, (0, -.04, .82), (5, 0, 0)); schlauch(p, [(0, -.62, .74), (0, -.80, .40), (0, -.83, .06)], [.10, .13, .10], S); schlauch(p, [(0, -.72, .74), (0, -.93, .40), (0, -.935, .04)], .028, G_)
        if unten: ring(p, .70, .07, S, (0, 0, -.60), (0, 0, 0), (1, .92, 1))
    if art == 'lok':
        RO = stoff('lokrot', '#c4262e', .75, None, .4); GO = mat('gold', '#e5b448', .22, 1); H = stoff('hemd', '#fbfaf6', .8, None, .3); ei(p, 0, -.18, .34, .62, H, (.40, .97, .9)); schlauch(p, [(0, -.72, .66), (0, -.83, .42), (0, -.83, .14)], [.055, .08, .045], RO); ring(p, .52, .09, H, (0, -.04, .84), (8, 0, 0))
        auf = lambda x, z: -.93 * math.sqrt(max(0, .86 ** 2 - x * x - (z / 1.12) ** 2))
        schlauch(p, [(0, auf(0, z), z) for z in (.02, -.25, -.52, -.74)], .024, RO)
        for s in (-1, 1):
            R = stoff('lokrevers', '#101a38', .7, None, .4); ei(p, s * .27, -.65, .44, .30, R, (.42, .3, 1.35), (14, s * 20, s * 20)); [ei(p, s * .21, auf(.21, z) - .01, z, .058, GO, (1, .5, 1)) for z in (-.04, -.27, -.50)]
            schlauch(p, [(s * .44, auf(.44, .40) - .03, .40), (s * .30, auf(.30, .16) - .03, .16), (s * .10, auf(.10, -.02) - .02, -.02)], .022, RO); schlauch(p, [(s * .52, auf(.52, -.30) - .01, -.30), (s * .36, auf(.36, -.34) - .02, -.34)], .026, RO); o = kasten(s * .66, -.02, .56, .34, .42, .07, RO, .03, True, p); o.rotation_euler = (0, s * .62, 0)
        # Uhrkette und Trillerpfeife
        schlauch(p, [(.21, auf(.21, -.04) - .05, -.05), (.36, auf(.36, -.16) - .07, -.19), (.50, auf(.50, -.05) - .03, -.04)], .017, GO); ei(p, -.38, auf(.38, .16) - .07, .10, .085, GO, (1, .75, 1)); kasten(-.31, auf(.31, .16) - .08, .155, .17, .07, .06, GO, .02, True, p); schlauch(p, [(-.42, -.42, .82), (-.47, auf(.47, .45) - .03, .45), (-.39, auf(.39, .2) - .07, .17)], .015, RO)
    if art in ('silvester', 'glitzer'):
        S = stoff('satin', '#15161d', .25, None, .3, None, .4); H = stoff('hemd', '#fbfaf6', .8, None, .3); GO = mat('gold', '#e5b448', .22, 1); ei(p, 0, -.18, .34, .62, H, (.44, .97, .95)); ring(p, .52, .09, H, (0, -.04, .84), (8, 0, 0))
        for s in (-1, 1): ei(p, s * .31, -.64, .40, .30, S, (.42, .3, 1.55), (14, s * 20, s * 22)); ei(p, s * .19, -.80, .66, .19, S, (1, .45, .72), (0, s * -12, s * 10)); ei(p, s * .52, auf(.52, .20) - .03, .26, .10, S, (1.5, .3, .4), (0, 0, s * 34))
        ei(p, 0, -.86, .66, .075, S, (1, .7, 1.2)); [ei(p, 0, auf(0, z) - .05, z, .04, GO, (1, .6, 1)) for z in (.42, .22)]; [ei(p, .03, auf(0, z) - .015, z, .062, S, (1, .5, 1)) for z in (-.12, -.36)]
    if art == 'weihnacht':
        G = stoff('schalgruen', '#1f7a48', .95, ('noise', 30, .6, 'X'), .8); ring(p, .57, .17, G, (0, -.04, .80), (8, 0, 0)); schlauch(p, [(.36, -.52, .74), (.50, -.80, .42), (.52, -.86, .04)], [.13, .15, .15], G); Fr = stoff('fransen', '#f4ecdd', .95, None, .7); ei(p, .40, -.66, .72, .17, G, (1, .8, .9))
        for i in range(5): schlauch(p, [(.42 + i * .05, -.88, .02), (.41 + i * .055, -.90, -.13)], .024, Fr)
        if unten: ring(p, .70, .10, stoff('buendchen', '#f4ecdd', .95, None, .8), (0, 0, -.60), (0, 0, 0), (1, .92, 1))
    if art == 'winter':
        S = muster('winterschal', lambda n, l, c: (lambda w_: (l.new(c, w_.inputs['Vector']), setattr(w_, 'bands_direction', 'DIAGONAL'), setattr(w_.inputs['Scale'], 'default_value', 1.1), rampe(n, l, w_.outputs[0], [(0, '#1f3f63'), (.42, '#e8f4fb')]))[-1])(n.new('ShaderNodeTexWave')), .95, .8); ring(p, .60, .18, S, (0, -.04, .80), (8, 0, 0)); ei(p, -.34, -.68, .72, .18, S, (1, .8, .9)); schlauch(p, [(-.34, -.68, .70), (-.42, -.90, .36), (-.40, -.94, .0)], [.12, .15, .15], S)
        schlauch(p, [(0, -.80, .50), (0, -.89, .22), (0, -.92, 0), (0, -.88, -.30), (0, -.74, -.60)], .030, mat('chrom', '#d8dbe2', .18, 1)); ei(p, .02, -.945, .16, .045, mat('chrom', '#d8dbe2', .18, 1), (.8, .6, 1.8))
    if art == 'regen':
        N = stoff('regennaht', '#d99a08', .5); K_ = stoff('knebel', '#2b6cb0', .3, None, 0, None, .6); ring(p, .58, .13, K, (0, -.03, .76), (8, 0, 0)); schlauch(p, [(.02, auf(.02, z) - .012, z) for z in (.62, .3, 0, -.3, -.55)], .022, N)
        if unten: drehform(p, [(.835, .05), (.87, -.20), (.92, -.50), (.97, -.78)], K, sk=(1, .94, 1), dick=.05); ring(p, .97, .035, N, (0, 0, -.78), sk=(1, .94, 1))
        for z in (.36, .06, -.24): ei(p, .13, auf(.13, z) - (.05 if z > -.1 else .10), z, .06, K_, (1, .55, 1))
        for s in (-1, 1): schlauch(p, [(s * .36, auf(.36, -.36) - .13, -.34), (s * .52, auf(.52, -.36) - .11, -.36), (s * .66, auf(.66, -.36) - .10, -.38)], .04, N)
    if art == 'morgen':
        C = stoff('frotteehell', '#f4ecdd', .95, ('noise', 55, .9, 'X'), .9); ei(p, 0, -.16, .40, .60, stoff('schlafshirt', '#fff4e4', .85, None, .4), (.50, .97, .85)); ring(p, .56, .13, C, (0, .02, .80), (12, 0, 0))
        for s in (-1, 1): schlauch(p, [(s * .42, -.44, .80), (s * .38, auf(.38, .45) - .03, .45), (s * .12, auf(.12, .02) - .03, .04)], [.13, .13, .08], C)
        schlauch(p, [(-.10, auf(.1, 0) - .03, .04), (.0, auf(0, -.3) - .02, -.32), (.05, auf(.05, -.62) - .02, -.62)], .035, C)
        ring(p, .845, .065, C, (0, 0, -.12), (0, 0, 0), (1.01, .93, 1)); ei(p, .06, -.84, -.12, .10, C); [schlauch(p, [(.06, -.86, -.12), (.06 + x, -.93, -.26), (.05 + x * 1.3, -.88, -.50)], .045, C) for x in (-.08, .12)]; ei(p, -.46, auf(.46, .22) - .02, .22, .17, K, (1, .3, .85), (0, 0, -30))
    if art == 'jet':
        G = stoff('gurtzeug', '#2c3026', .7, None, .2); M = mat('chrom', '#d8dbe2', .18, 1); O = stoff('orange', '#ff9d2e', .8, None, .3); H_ = stoff('gefieder', '#f7f3ea', .8, ('noise', 14, .12, 'X'), .5)
        ring(p, .57, .12, K, (0, -.02, .78), (8, 0, 0)); ring(p, .50, .09, O, (0, -.05, .88), (8, 0, 0)); schlauch(p, [(0, auf(0, z) - .015, z) for z in (.62, .3, 0, -.3, -.62)], .026, M)
        for s in (-1, 1): schlauch(p, [(s * .40, -.38, .84), (s * .42, auf(.42, .5) - .04, .5), (s * .34, auf(.34, .1) - .05, .1), (s * .12, auf(.12, -.18) - .04, -.18)], .062, G); schlauch(p, [(s * .12, auf(.12, -.2) - .04, -.2), (s * .45, auf(.45, -.25) - .04, -.27), (s * .80, -.18, -.24)], .062, G); ei(p, s * .39, auf(.39, .34) - .10, .34, .06, M, (1.3, .5, 1))
        kasten(0, auf(0, -.19) - .07, -.19, .24, .08, .20, M, .03, True, p)
        # Aufnäher mit den zwei Farwello-Ringen
        a = gruppe(-.60, auf(.60, .26) - .05, .30); a.parent = p; a.rotation_euler = (math.radians(-8), 0, math.radians(-42)); drehform(a, [(.001, .03), (.17, .03), (.185, .0)], stoff('aufnaeher', '#1d2433', .8), (0, 0, 0), (90, 0, 0)); [ring(a, .062, .013, m, (x, -.04, 0), (90, 0, 0)) for x, m in ((-.035, H_), (.035, O))]
    if art == 'schlaf':
        C = stoff('pyjamarand', '#fbf7ee', .9, None, .5); [ei(p, s * .25, -.64, .68, .24, C, (1, .35, .62), (24, s * -28, s * 20)) for s in (-1, 1)]; schlauch(p, [(0, auf(0, z) - .005, z) for z in (.55, .25, 0, -.3, -.6)], .025, C); [ei(p, 0, auf(0, z) - .03, z, .055, stoff('mondknopf', '#ffd166', .4), (1, .5, 1)) for z in (.36, .06, -.24)]
        ring(p, .50, .07, C, (0, -.02, .82), (6, 0, 0)); ring(p, .845 * .72, .05, C, (0, 0, -.64), (0, 0, 0), (1, .92, 1)) if unten else 0
    if art == 'strasse':
        K2 = stoff('kapuze', '#f0a02c', .9, None, .7); ring(p, .62, .20, K, (0, .10, .74), (-12, 0, 0)); ei(p, 0, .52, .58, .46, K, (1.15, .7, .7)); C = stoff('kordel', '#fbf7ee', .8)
        for s in (-1, 1): schlauch(p, [(s * .2, -.70, .62), (s * .22, -.84, .36), (s * .19, -.85, .10)], .032, C); ei(p, s * .19, -.85, .07, .045, C)
        ei(p, 0, -.60, -.30, .50, K2, (1.05, .45, .62)); ring(p, .56, .075, stoff('tshirt', '#f4f4f6', .8), (0, -.05, .86))
    if unten:
        # Beine, Füße, Schwanz
        if gang is not None: beine(p, art, *gang)
        for s in (-1, 1) if gang is None else ():
            schlauch(p, [(s * .30, 0, -.80), (s * .31, -.02, -1.08), (s * .32, -.04, -1.30)], .085, ROT)
            T = schuhe(art)
            if T:
                ei(p, s * .34, -.16, -1.30, .24, T, (.92, 1.45, .72)); schlauch(p, [(s * .32, 0, -1.28), (s * .31, 0, -1.02)], .17, T); ei(p, s * .34, -.16, -1.43, .25, sohle(art), (.95, 1.47, .22))
            else:
                for a in (-26, 0, 26): e = Vector((s * .34 + math.sin(math.radians(a)) * .44, -.04 - math.cos(math.radians(a)) * .44, -1.44)); schlauch(p, [(s * .33, -.02, -1.36), (s * .33 + (e.x - s * .33) * .5, e.y * .5, -1.41), e], [.085, .085, .06], ROT)
                netz([(s * .33, -.02, -1.40)] + [(s * .34 + math.sin(math.radians(a)) * .38, -.04 - math.cos(math.radians(a)) * .38, -1.43) for a in (-26, 0, 26)], [(0, 1, 2), (0, 2, 3)], ROT).parent = p
        F = stoff('federgrau', '#8f9aad', .8, None, .5)
        for s in (-1, 1): schlauch(p, [(s * .10, .62, -.52), (s * .24, 1.12, -.66), (s * .42, 1.62, -.60)], [.20, .13, .02], F)
# ---------- Flugzeug, Nase nach -y. Je Region eigene Farben, Streifen und ein eigenes Fahrwerk
FLIEGER = {
    'pilot': ('#e8452f', '#fbf1dc', '#ffb340', [], 'rad', 0), 'nord': ('#2f66a8', '#f7f9fc', '#e2483d', ['#f7f9fc', '#e2483d', '#f7f9fc'], 'ski', 0), 'stadt': ('#24325a', '#fbf1dc', '#c23b4e', ['#fbf1dc', '#c23b4e'], 'rad', 1),
    'sommer': ('#17a5a3', '#fff4e4', '#ff7a5c', ['#ffd166', '#ff7a5c'], 'schwimmer', 0), 'kapitaen': ('#f3f4f7', '#1c2c56', '#e5b448', ['#1c2c56', '#e5b448', '#1c2c56'], 'schuh', 0), 'strasse': ('#2a2c34', '#f6f6f8', '#ff5a4a', ['#ff5a4a', '#f6f6f8'], 'schuh', 0),
    'wueste': ('#dba862', '#f8ead0', '#2c4f94', ['#a8492a', '#f8ead0', '#a8492a'], 'dick', 0), 'anden': ('#2c8f62', '#ffd166', '#d6336c', ['#d6336c', '#ffd166', '#f08a3c', '#5b2a6e'], 'rad', 1), 'west': ('#f3c22f', '#3f6796', '#c8342f', ['#3f6796', '#f6f6f8'], 'rad', 1), 'afrika': ('#d9582b', '#ffe0a3', '#1b7f6b', ['#143a5a', '#ffd166', '#1b7f6b', '#143a5a'], 'dick', 0),
    'silvester': ('#14162a', '#e0b252', '#f6d788', ['#e0b252', '#14162a', '#e0b252'], 'schuh', 0), 'weihnacht': ('#1f6040', '#f7f3ea', '#c8262e', ['#c8262e', '#f7f3ea', '#c8262e'], 'ski', 0), 'winter': ('#a4d6ee', '#f7fbff', '#2f7fb8', ['#f7fbff', '#2f7fb8', '#f7fbff'], 'ski', 1), 'regen': ('#f8c51c', '#2b6cb0', '#f7fbff', ['#2b6cb0', '#f7fbff', '#2b6cb0'], 'schwimmer', 0), 'morgen': ('#f3e4c8', '#6b4028', '#c98a4b', ['#6b4028', '#c98a4b', '#6b4028'], 'schuh', 0) }
FLIEGER['glitzer'] = FLIEGER['silvester']
def schmuck(p, art, rad):
    # Festtagsschmuck am Flugzeug
    import random; z = random.Random(3)
    if art in ('silvester', 'glitzer'):
        F = [stoff('konf%d' % i, f, .35, None, 0, None, .6) for i, f in enumerate(('#ffd25e', '#ff5a6e', '#4fc3d9', '#fbf7ee'))]; orte = []
        while len(orte) < 46:
            y, a = z.uniform(-1.05, .75), z.uniform(28, 332)
            if y > -.1 and a in range(0) or any(abs(y - q) < .19 and abs(a - w_) < 17 for q, w_ in orte): continue
            orte.append((y, a)); r = .96 if y >= .1 else rad(y); i = len(orte); ei(p, r * math.sin(math.radians(a)), -y, r * math.cos(math.radians(a)), z.uniform(.045, .07), F[i % 4], (1, 1, .3), (0, a, 0), 16)
        seil = [Vector((0, .95 + 1.72 * t, 1.02 + .20 * t - .30 * math.sin(math.pi * t))) for t in [i / 12 for i in range(13)]]; schlauch(p, seil, .016, F[3])
        for i in range(1, 12, 2):
            a, b = seil[i] - Vector((0, .115, 0)), seil[i] + Vector((0, .115, 0)); o = netz([a, b, seil[i] - Vector((0, 0, .27))], [(0, 1, 2)], F[(i // 2) % 4]); o.parent = p; s = o.modifiers.new('d', 'SOLIDIFY'); s.thickness = .025; s.offset = 0
    if art == 'weihnacht':
        for i in range(15):
            x = -2.45 + 4.9 * i / 14; m = leucht('birne%d' % (i % 4), ('#ff5a4a', '#ffd25e', '#5ecb8a', '#6fc3ff')[i % 4], {}); m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = .55
            if abs(x) > .85: ei(p, x, -1.04 + .10 * abs(x / 2.45) ** 4, -.47, .075, m, (1, 1, 1.25), fein=16)
        for s in (-1, 1): schlauch(p, [(s * x, -1.01 + .10 * abs(x / 2.45) ** 4, -.40 - .03 * (i % 2)) for i, x in enumerate([.9 + .1937 * j for j in range(9)])], .018, stoff('kabel', '#123626', .6))
def koerper(p, schnitte, m, n=48):
    # Rumpf aus Querschnitten: (y, halbe Breite, oben, unten, Eckigkeit)
    v = []
    for y, b, o, u, e in schnitte:
        for i in range(n): a = i * math.tau / n; c, s = math.cos(a), math.sin(a); v.append((math.copysign(abs(c) ** e, c) * b, y, (o + u) / 2 + math.copysign(abs(s) ** e, s) * (o - u) / 2))
    o = netz(v, [(a * n + i, a * n + (i + 1) % n, (a + 1) * n + (i + 1) % n, (a + 1) * n + i) for a in range(len(schnitte) - 1) for i in range(n)], m, glatt=True); o.parent = p; return o
def glatt_schnitte(q, T=6):
    # Weiche Zwischenschnitte
    q = [q[0]] + q + [q[-1]]; a = []
    for i in range(1, len(q) - 2):
        for k in range(T): u = k / T; a.append(tuple(.5 * (2 * b + (c - z) * u + (2 * z - 5 * b + 4 * c - d) * u * u + (3 * b - z - 3 * c + d) * u ** 3) for z, b, c, d in zip(*q[i - 1:i + 3])))
    return a + [q[-2]]
def platte(p, punkte, dick, m, fase=.035):
    f = netz(punkte, [tuple(range(len(punkte)))], m); f.parent = p; s = f.modifiers.new('d', 'SOLIDIFY'); s.thickness = dick; s.offset = 0; b = f.modifiers.new('b', 'BEVEL'); b.width = fase; b.segments = 3; return f
DUESE = (2.80, .40)   # Ende der Düse auf y, Radius
def jet(p, raeder=False):
    # Jet im Stil einer F-16, unbewaffnet: spitze Nase, Einlass unter dem Bauch, Deltaflügel, ein hohes Leitwerk
    O1 = stoff('jetoben', '#7f8a9b', .34, None, 0, ('#76818f', 3), .6); U1 = stoff('jetunten', '#c3cad4', .34, None, 0, None, .6); N = stoff('jetnase', '#4a5262', .3, None, 0, None, .7); A = stoff('jetorange', '#ff9420', .3, None, 0, None, .9); W_ = stoff('jetweiss', '#f4f5f7', .3, None, 0, None, .8); DK = mat('jetdunkel', '#15171c', .6); M = mat('duese', '#6d6a68', .3, .95); CH = mat('chrom', '#d8dbe2', .18, 1); GL = mat('jetglas', '#cfeaff', .03, 0, 1, glas=.24)
    S = glatt_schnitte([(-3.02, .012, .085, .06, 1), (-2.60, .20, .27, -.12, 1), (-2.05, .39, .46, -.28, 1), (-1.35, .60, .66, -.44, .95), (-.60, .78, .82, -.55, .9), (.20, .84, .86, -.58, .88), (1.05, .78, .76, -.56, .88), (1.85, .60, .60, -.50, .92), (2.42, .46, .48, -.44, 1)])
    koerper(p, [x for x in S if x[0] >= -2.12], O1); koerper(p, [x for x in S if x[0] <= -2.02], N); ring(p, .012, .022, CH, (0, -3.0, .07), (90, 0, 0)); schlauch(p, [(0, -2.98, .072), (0, -3.20, .072)], [.018, .008], CH)
    # Heller Bauch als leicht größere untere Schale
    b = koerper(p, [(y, w_ * 1.008, (o + u) / 2 - .10, u - .012, e) for y, w_, o, u, e in S if -2.02 <= y <= 2.3], U1)
    # Lufteinlass
    E = glatt_schnitte([(-1.30, .50, -.44, -1.02, .72), (-.4, .52, -.40, -1.02, .74), (.6, .50, -.40, -.92, .8), (1.5, .40, -.38, -.68, .9), (2.1, .3, -.34, -.48, 1)]); koerper(p, E, U1); koerper(p, [(-1.32, .50, -.44, -1.02, .72), (-1.36, .47, -.47, -.99, .72), (-1.32, .43, -.51, -.95, .72), (-1.0, .40, -.54, -.92, .75)], A); koerper(p, [(-1.02, .42, -.52, -.94, .75), (-1.0, .001, -.72, -.74, 1)], DK)
    # Tragflächen mit Vorflügelkante, dazu Höhenruder und Kielflossen
    for s in (-1, 1):
        platte(p, [(s * .44, -1.55, .06), (s * .80, -.62, .04), (s * 2.62, .55, -.02), (s * 2.62, 1.12, -.02), (s * .55, 1.40, .04)], .11, O1); platte(p, [(s * .82, -.66, .04), (s * 2.64, .51, -.02), (s * 2.64, .68, -.02), (s * .82, -.44, .04)], .125, A, .05); platte(p, [(s * 1.0, 1.10, .04), (s * 2.1, .97, .0), (s * 2.1, 1.17, .0), (s * 1.0, 1.32, .04)], .118, N, .02)
        ei(p, s * 2.65, .62, -.02, .095, leucht('fluegellicht', '#ffb340', {'n': 1, 'a': 1, 't': 1}), (1, 1.4, 1))
        platte(p, [(s * .40, 1.80, -.02), (s * 1.62, 2.38, -.16), (s * 1.62, 2.78, -.16), (s * .40, 2.66, -.02)], .09, O1); platte(p, [(s * 1.40, 2.27, -.135), (s * 1.64, 2.385, -.163), (s * 1.64, 2.79, -.163), (s * 1.40, 2.76, -.135)], .10, A)
        platte(p, [(s * .40, 1.55, -.42), (s * .40, 2.20, -.40), (s * .58, 2.18, -.80), (s * .58, 1.85, -.80)], .06, O1, .02)
        # Schriftzug aus Streifen an der Nase
        schlauch(p, [(s * .615, -1.42, .20), (s * .745, -.86, .24), (s * .835, -.10, .26)], .028, A)
    # Seitenleitwerk mit den zwei Farwello-Ringen
    platte(p, [(0, .82, .74), (0, 1.75, 2.24), (0, 2.40, 2.24), (0, 2.46, .46), (0, 1.5, .5)], .13, O1); platte(p, [(0, 1.60, 2.0), (0, 1.75, 2.26), (0, 2.42, 2.26), (0, 2.43, 2.0)], .145, A); platte(p, [(0, 2.16, .62), (0, 2.12, 1.94), (0, 2.45, 1.94), (0, 2.49, .62)], .10, N, .02)
    for s in (-1, 1): [ring(p, .17, .034, m, (s * .072, y, 1.38), (0, 90, 0)) for y, m in ((1.62, W_), (1.84, A))]
    # Düse mit Lamellen
    y1, r1 = DUESE; drehform(p, [(.47, -2.38), (.48, -2.46), (r1 + .015, -y1), (r1 - .03, -y1 - .01), (r1 - .05, -y1 + .05), (.34, -2.40)], M, (0, 0, .02), (90, 0, 0)); ei(p, 0, 2.44, .02, .34, leucht('glut', '#ff7a1a', {'n': 2.2, 'a': 2.2, 't': 2.2}), (1, .2, 1))
    for i in range(16): a = i * math.tau / 16; schlauch(p, [(.485 * math.cos(a), 2.44, .02 + .485 * math.sin(a)), ((r1 + .02) * math.cos(a), y1, .02 + (r1 + .02) * math.sin(a))], .017, DK)
    # Cockpit: Rand, Windschutzscheibe
    ring(p, .66, .09, DK, (0, .08, .82), (-3, 0, 0), (.94, 1.08, 1)); ei(p, 0, .08, .70, .62, DK, (.94, 1.08, .28))
    drehform(p, [(.76, -.06), (.76, .12), (.73, .30), (.67, .46), (.58, .60)], GL, (0, .04, .84), (4, 0, 0), (.95, 1.14, 1), von=-72, bis=72, dick=.03); drehform(p, [(.585, .59), (.565, .62)], CH, (0, .04, .84), (4, 0, 0), (.95, 1.14, 1), von=-72, bis=72, dick=.045)
    if raeder:
        T_ = mat('gummi2', '#1b1c20', .7)
        for x, y, q in ((-.72, .55, .21), (.72, .55, .21), (0, -1.05, .17)): schlauch(p, [(x * .6, y, -.55), (x, y, -1.49 + q + .1)], .055, CH); ring(p, q, .10, T_, (x, y, -1.49 + q + .10), (0, 90, 0)); ei(p, x, y, -1.49 + q + .10, q * .85, W_, (.35, 1, 1))
def flugzeug(p, art='pilot', raeder=False):
    if art == 'jet': return jet(p, raeder)
    fr, fn, fa, streifen, werk, doppel = FLIEGER[art]; R = stoff('lack1', fr, .28, None, 0, None, 1); C = stoff('lack2', fn, .32, None, 0, None, 1); A = stoff('lack3', fa, .3, None, 0, None, 1); H = mat('holz', '#8a5a30', .5, 0, .4, None, ('#6b4322', 5)); DK = mat('gummi2', '#1b1c20', .7); M = mat('chrom', '#d8dbe2', .18, 1)
    def rumpfform(prof, m): return drehform(p, prof, m, (0, 0, 0), (90, 0, 0), (1, 1, 1))
    # Drehachse liegt auf y: z im Profil wird nach dem Drehen um 90 Grad zu -y
    rumpfform([(.001, 1.92), (.30, 1.90), (.60, 1.78), (.80, 1.52), (.90, 1.15), (.93, .95)], C); rumpfform([(.935, .95), (.96, .55), (.96, .1), (.90, -.6), (.72, -1.4), (.46, -2.2), (.22, -2.8), (.001, -2.95)], R)
    RP = [(.96, .1), (.90, -.6), (.72, -1.4), (.46, -2.2), (.22, -2.8)]
    def rad(z): return next(a + (b - a) * (z - z0) / (z1 - z0) for (a, z0), (b, z1) in zip(RP, RP[1:]) if z1 <= z <= z0)
    for i, f in enumerate(streifen): z = -1.12 - i * .17; rumpfform([(rad(z) + .012, z), (rad(z - .17) + .012, z - .17)], stoff('band%d' % i, f, .3, None, 0, None, 1))
    ring(p, .945, .035, A, (0, -.95, 0), (90, 0, 0)); drehform(p, [(.62, 1.80), (.50, 1.86), (.40, 1.83)], DK, (0, 0, 0), (90, 0, 0))
    # Nase
    drehform(p, [(.27, 1.88), (.26, 2.06), (.18, 2.24), (.001, 2.33)], A, (0, 0, 0), (90, 0, 0))
    # Cockpitrand und Scheibe
    ring(p, .66, .10, stoff('cockpitleder', '#7a4526', .5), (0, .08, .84), (-3, 0, 0), (.92, 1.08, 1)); ei(p, 0, .08, .72, .62, DK, (.92, 1.08, .28))
    # Tragflächen
    def flaeche(z, y, spann, tief, m, rand):
        for s in (1,):
            me = D.meshes.new('t'); bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=64, v_segments=24, radius=1); bm.to_mesh(me); bm.free()
            for v in me.vertices:
                x, yy, zz = v.co; k = 5; r = (abs(x) ** k + abs(yy) ** 2.6) ** (1 / 3.6) if abs(x) + abs(yy) > 1e-6 else 1; v.co = (math.copysign(abs(x) ** .55, x) * spann, math.copysign(abs(yy) ** .8, yy) * tief, zz * .085 + .05 * (abs(x) ** 2))
            me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); o = ding('t', me, m); o.location = (0, y, z); o.parent = p
    flaeche(-.42, -.50, 2.75, .52, R, A)
    if doppel:
        flaeche(1.02 - 1.92, -.62, 2.35, .44, C, A)
        for s in (-1, 1):
            for y in (-.8, -.35): schlauch(p, [(s * 1.75, y, -.42), (s * 1.62, y - .06, -.88)], .035, M)
    for s in (-1, 1):
        o = drehform(p, [(.001, .0), (.30, .0)], C, (s * 1.95, -.50, -.30), (0, s * -3, 0)); o.scale = (1, 1, 1); drehform(p, [(.001, .004), (.17, .004)], A, (s * 1.95, -.50, -.30), (0, s * -3, 0))
        ei(p, s * 2.72, -.5, -.36, .10, A, (1, 1.6, 1))
    if art in ('silvester', 'glitzer', 'weihnacht'): schmuck(p, art, rad)
    # Leitwerk
    flaeche_h = drehform(p, [(.001, .0), (1, 0)], R, (0, 2.45, .12), sk=(1.05, .42, 1), dick=.09); f = netz([(0, 1.85, .30), (0, 2.75, .20), (0, 3.02, 1.02), (0, 2.72, 1.24), (0, 2.40, 1.08)], [(0, 1, 2, 3, 4)], C); f.parent = p; s = f.modifiers.new('d', 'SOLIDIFY'); s.thickness = .12; s.offset = 0; b = f.modifiers.new('b', 'BEVEL'); b.width = .055; b.segments = 4
    f2 = netz([(0, 2.62, .52), (0, 2.86, .48), (0, 3.03, 1.0), (0, 2.78, 1.18)], [(0, 1, 2, 3)], A); f2.parent = p; s = f2.modifiers.new('d', 'SOLIDIFY'); s.thickness = .15; s.offset = 0
    # Fahrwerk
    tief = -1.18 if not doppel else -1.30
    if werk == 'schwimmer':
        for s in (-1, 1):
            schlauch(p, [(s * .42, -.85, -.62), (s * .80, -.95, -1.10)], .055, M); schlauch(p, [(s * .42, .15, -.75), (s * .80, .25, -1.10)], .055, M)
            drehform(p, [(.001, 1.95), (.10, 1.88), (.22, 1.62), (.28, 1.1), (.28, .2), (.20, -.6), (.06, -1.05), (.001, -1.1)], C, (s * .84, 0, -1.20), (94, 0, 0), (1, .82, 1)); drehform(p, [(.283, 1.0), (.284, .80)], A, (s * .84, 0, -1.20), (94, 0, 0), (1.01, .83, 1))
    elif werk == 'ski':
        for s in (-1, 1): schlauch(p, [(s * .42, -.75, -.62), (s * .80, -.80, -1.12)], .055, M); schlauch(p, [(s * .42, -.25, -.68), (s * .80, -.70, -1.12)], .045, M); k = schlauch(p, [(s * .82, .35, -1.18), (s * .82, -.7, -1.20), (s * .82, -1.55, -1.19), (s * .82, -1.92, -.98)], [.13, .15, .15, .09], A); k.scale = (1, 1, 1); ei(p, s * .82, -.76, -1.13, .13, C, (1.1, 1.6, .7))
    else:
        g_ = 1.28 if werk == 'dick' else 1
        for s in (-1, 1):
            schlauch(p, [(s * .42, -.75, -.62), (s * .78, -.80, tief + .06)], .055, M); schlauch(p, [(s * .42, -.25, -.68), (s * .78, -.78, tief + .06)], .045, M); ring(p, .20 * g_, .11 * g_, DK, (s * .86, -.8, tief), (0, 90, 0)); ei(p, s * .90, -.8, tief, .17 * g_, A, (.5, 1, 1))
            if werk == 'schuh': ei(p, s * .86, -.74, tief + .10, .36, R if art == 'strasse' else C, (.52, 1.35, .80))
def lichtaufbau():
    s = bpy.context.scene; wd = D.worlds.new('W'); s.world = wd; wd.use_nodes = True; b = wd.node_tree.nodes['Background']; b.inputs['Color'].default_value = lin('#cfd9f2'); b.inputs['Strength'].default_value = .55
    def fl(ort, ziel, st, gr, farbe):
        L = D.lights.new('L', 'AREA'); L.energy = st; L.size = gr; L.color = lin(farbe)[:3]; o = D.objects.new('L', L); s.collection.objects.link(o); o.location = ort; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = (Vector(ziel) - Vector(ort)).to_track_quat('-Z', 'Y')
    fl((-5, -7, 7), (0, 0, .5), 900, 4, '#fff1dc'); fl((7, -4, 2.5), (0, 0, .3), 260, 5, '#dfe8ff'); fl((3, 7, 6), (0, 0, .5), 900, 3, '#ffd9a0'); fl((-6, 5, 3), (0, 0, .5), 420, 3, '#bcd0ff')
    s.view_settings.view_transform = 'Standard'; s.view_settings.look = 'None'; s.view_settings.exposure = -.42
def kamera(ziel, breite, pix, neig, hoch=None):
    s = bpy.context.scene; c = D.cameras.new('K'); c.lens = 85; o = D.objects.new('K', c); s.collection.objects.link(o); s.camera = o; e = math.radians(neig); hoch = hoch or pix; g = max(breite, breite * hoch / pix); ab = g / 36 * 85; r = Vector((0, -math.cos(e), math.sin(e))); o.location = Vector(ziel) + r * ab; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = (-r).to_track_quat('-Z', 'Y'); s.render.resolution_x = pix; s.render.resolution_y = hoch; s.render.resolution_percentage = 100; return o
# ---------- Bilder. Flug: 13 Drehungen von links (-84) über vorn nach rechts (+84), dazu Blinzeln, Sprechen und Winken
WINKEL = [-84 + 14 * i for i in range(13)]; RUHE = (3, 6, 9)
FLUG = [(w_, 0, 0, 0) for w_ in WINKEL] + [(WINKEL[i], *z) for z in ((1, 0, 0), (0, 1, 0), (0, 0, 1), (0, 0, 2)) for i in RUHE]
MUEDE = [(.5, 0, 'winkt'), (.5, 0, 'winkt2'), (.5, 0, 'huefte'), (1, 0, 'huefte'), (.5, 1, 'huefte'), (1, 2, 'gaehnt')]
STAND = [(0, 0, 'winkt'), (0, 0, 'winkt2'), (0, 0, 'huefte'), (1, 0, 'huefte'), (0, 1, 'huefte'), (0, 1, 'zeigt')]
def flug(art, i, pix=360, proben=48, raeder=False):
    dreh, lid, mund, wink = FLUG[i]; leer(); lichtaufbau(); g = gruppe(); flugzeug(g, art, raeder); f = gruppe(0, .10, 1.02, 0, .82); f.parent = g; rumpf(f, art, ({0: 'steuer', 1: 'winkt', 2: 'winkt2'}[wink], 'steuer'), False); k = gruppe(0, -.06, 1.62, 0, 1.0); k.parent = f; kopf(k, art, lid, mund); hut(k, art)
    g.rotation_euler = (0, 0, math.radians(dreh)); 
    # Der Kopf bleibt etwas zum Betrachter gewandt
    k.rotation_euler = (0, 0, math.radians(-dreh * .42)); kamera((0, 0, .78), 6.5, pix, 9); s = bpy.context.scene; s.cycles.samples = proben; s.render.filepath = f'{AUS}/{art}-r{i}.png' if raeder else f'{AUS}/{art}-f{i:02d}.png'; bpy.ops.render.render(write_still=True)
    if i < 13:
        from bpy_extras.object_utils import world_to_camera_view as wc; bpy.context.view_layer.update(); q = lambda v: (lambda c: (round(c.x, 4), round(1 - c.y, 4)))(wc(s, s.camera, g.matrix_world @ Vector(v))); 
        if art == 'jet': y, d = DUESE; return [q((0, y, .02)), q((0, y + 1, .02)), q((d, y, .02)), q((0, y, .02 + d)), q((-2.68, 1.2, 0)), q((2.68, 1.2, 0))]
        return [q((0, -2.12, 0)), q((1.15, -2.12, 0)), q((0, -2.12, 1.15))]
def geh(art, i, pix=360, proben=48):
    # Gehen nach rechts, sechs Bilder. Kamera und Größe wie im Flug, Sohle auf der Höhe der Räder
    ph = i / 6; leer(); lichtaufbau(); g = gruppe(); heb = .045 * math.sin(ph * 4 * math.pi - .6); f = gruppe(0, 0, -1.50 + 1.485 * .82 + heb, 0, .82); f.parent = g; sw = math.cos(ph * 2 * math.pi)
    rumpf(f, art, (sw, -sw), True, (ph, -heb / .82)); k = gruppe(0, -.06, 1.60); k.parent = f; kopf(k, art, 0, 0); hut(k, art)
    f.rotation_euler = (math.radians(3), math.radians(2.6 * math.sin(ph * 2 * math.pi)), 0); g.rotation_euler = (0, 0, math.radians(60)); k.rotation_euler = (0, 0, math.radians(-24)); kamera((0, 0, .78), 6.5, pix, 9); s = bpy.context.scene; s.cycles.samples = proben; s.render.filepath = f'{AUS}/{art}-g{i}.png'; bpy.ops.render.render(write_still=True)
def leeres(art, i, pix=360, proben=48):
    leer(); lichtaufbau(); g = gruppe(); flugzeug(g, art, True); g.rotation_euler = (0, 0, math.radians(WINKEL[i])); kamera((0, 0, .78), 6.5, pix, 9); s = bpy.context.scene; s.cycles.samples = proben; s.render.filepath = f'{AUS}/{art}-l{i}.png'; bpy.ops.render.render(write_still=True)
def zug(art, i, pix=560, proben=80):
    # Brustbild für den Führerstand, Blick nach rechts
    leer(); lichtaufbau(); g = gruppe(); f = gruppe(); f.parent = g; rumpf(f, art, ('haengt', 'haengt'), False); k = gruppe(0, -.06, 1.60); k.parent = f; kopf(k, art, 0, 0); hut(k, art); g.rotation_euler = (0, 0, math.radians(65)); k.rotation_euler = (0, 0, math.radians(-14)); kamera((0, 0, 1.45), 3.7, pix, 5); s = bpy.context.scene; s.cycles.samples = proben; s.render.filepath = f'{AUS}/{art}-zug.png'; bpy.ops.render.render(write_still=True)
def stand(art, i, pix=520, proben=64):
    lid, mund, arm = (MUEDE if art == 'schlaf' else STAND)[i]; leer(); lichtaufbau(); g = gruppe(); f = gruppe(0, 0, 1.5); f.parent = g; rumpf(f, art, ('tasse' if art == 'morgen' else 'huefte' if arm != 'huefte' else 'haengt', arm)); k = gruppe(0, -.06, 1.60); k.parent = f; kopf(k, art, lid, mund); hut(k, art); k.rotation_euler = (0, math.radians(4), math.radians(4)); g.rotation_euler = (0, 0, math.radians(-14))
    kamera((0, 0, 2.30), 4.7, pix, 7, round(pix * 1.16)); s = bpy.context.scene; s.cycles.samples = proben; s.render.filepath = f'{AUS}/{art}-s{i}.png'; bpy.ops.render.render(write_still=True)
def bett(art, i, pix=480, proben=80):
    # Vello schläft im Holzbett, Kopfende links. Bild 1: Decke leicht gehoben
    leer(); lichtaufbau(); g = gruppe(); H = mat('bettholz', '#b0713c', .5, 0, .35, ('noise', 6, .1, 'X'), ('#a36532', 3)); L = stoff('laken', '#fbf7ee', .9, ('noise', 5, .3, 'X'), .5)
    def brett(x, ho, dick=.20):
        n = 40; pr = [(-1.42, .25)] + [(-1.42 + 2.84 * k / n, ho + .42 * math.sin(math.pi * k / n) ** .8) for k in range(n + 1)] + [(1.42, .25)]; o = netz([(x, y, z) for y, z in pr], [tuple(range(len(pr)))], H); o.parent = g; s = o.modifiers.new('d', 'SOLIDIFY'); s.thickness = dick; s.offset = 0; b = o.modifiers.new('b', 'BEVEL'); b.width = .06; b.segments = 4
        for s_ in (-1, 1): rohr((x, s_ * 1.46, 0), (x, s_ * 1.46, ho + .16), .14, H, 32, g); ei(g, x, s_ * 1.46, ho + .28, .19, H)
    brett(-2.85, 1.75); brett(2.45, .95); [kasten(-.2, s * 1.40, .52, 5.2, .14, .42, H, .05, True, g) for s in (-1, 1)]; kasten(-.2, 0, .86, 5.1, 2.66, .46, L, .18, True, g)
    ki = weich(kasten(-1.80, 0, 1.24, 1.45, 2.25, .42, stoff('kissen', '#dfeaf6', .9, ('noise', 4, .5, 'X'), .6), .20, True, g), 2); ki.rotation_euler = (0, math.radians(14), 0)
    # Kopf: Scheitel zum Kopfende, Gesicht nach vorn oben
    k = gruppe(-1.28, -.16, 1.98); k.parent = g; auf = Vector((-1, .06, .46)).normalized(); vor = Vector((.30, -.95, .24)); vor = (vor - auf * vor.dot(auf)).normalized(); rechts = auf.cross(vor); k.rotation_mode = 'QUATERNION'; k.rotation_quaternion = Matrix((rechts, -vor, auf)).transposed().to_quaternion(); kopf(k, art, 1, 0); hut(k, art, -1)
    ei(g, -.25, 0, 1.45, .74, kleid(art), (1.1, 1, .8))
    # Decke als dicker, gesteppter Bogen über dem Körper
    def b(n, l, c): v = n.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = 2.4; v.inputs['Randomness'].default_value = .55; l.new(c, v.inputs['Vector']); return rampe(n, l, v.outputs['Distance'], [(0, '#ffd166'), (.13, '#2f4a86')])
    DE = muster('sternendecke', b, .92, .7); at = 1.075 if i else 1; X0, X1 = -.52, 2.22; nx, ny = 90, 90; v = []
    def hoehe(u): return (.62 * math.exp(-((u - .16) / .30) ** 2) + .26 * math.exp(-((u - .82) / .12) ** 2) + .30) * at
    for a in range(nx + 1):
        u = a / nx; e = min(1, (min(u * 9, (1 - u) * 7)) ** .5) if 0 < u < 1 else .02
        for c in range(ny + 1):
            w_ = math.pi * c / ny; co, si = math.cos(w_), math.sin(w_); st = .055 * abs(math.sin(u * 6 * math.pi)) ** .6 * abs(math.sin(w_ * 6)) ** .6; y = 1.60 * math.copysign(abs(co) ** .55, co) * (.93 + .07 * e); mitte = math.exp(-(y / .85) ** 2); v.append((X0 + (X1 - X0) * u, y * (1 + st * .6), .74 + (.52 * si ** .45 + (hoehe(u) * mitte + .06 + st) * si ** .6) * (.55 + .45 * e)))
    o = netz(v, [(a * (ny + 1) + c, a * (ny + 1) + c + 1, (a + 1) * (ny + 1) + c + 1, (a + 1) * (ny + 1) + c) for a in range(nx) for c in range(ny)], DE, glatt=True); o.parent = g; s = o.modifiers.new('d', 'SOLIDIFY'); s.thickness = .08; weich(o, 1)
    # Umgeschlagenes Laken am Hals
    kante = [Vector(v[8 * (ny + 1) + c]) + Vector((-.10, 0, .05)) for c in range(0, ny + 1, 5)]; schlauch(g, kante, .15, L)
    for x, p_ in ((-1, .0),): 
        F = stoff('feder', '#dfe3ea', .8, None, .5); A = Vector((-.20, -.62, 1.98 + .06 * i)); schlauch(g, [A + Vector((-.25, .10, .02)), A + Vector((.05, -.08, .06)), A + Vector((.30, -.10, .02))], [.19, .20, .18], kleid(art)); ring_ = schlauch(g, [A + Vector((.27, -.10, .03)), A + Vector((.36, -.10, .0))], .20, stoff('pyjamarand', '#fbf7ee', .9, None, .5))
        for q in (-1, 0, 1): schlauch(g, [A + Vector((.34, -.10 + q * .09, .0)), A + Vector((.55, -.10 + q * .15, .0)), A + Vector((.76 - .06 * abs(q), -.10 + q * .22, -.06))], [.12, .115, .05], F)
    g.rotation_euler = (0, 0, math.radians(-24)); kamera((-.2, 0, 1.45), 6.6, pix, 20); s = bpy.context.scene; s.cycles.samples = proben; s.render.filepath = f'{AUS}/{art}-b{i}.png'; bpy.ops.render.render(write_still=True)
if __name__ == '__main__':
    art, was = sys.argv[1:3]; os.makedirs(AUS, exist_ok=True); fn, alle = {'flug': (flug, range(len(FLUG))), 'stand': (stand, range(len(STAND))), 'geh': (geh, range(6)), 'leer': (leeres, (3, 9)), 'rad': (lambda a, i, **k: flug(a, i, raeder=True, **k), (3, 9)), 'zug': (zug, (0,)), 'bett': (bett, (0, 1))}[was]; n = [int(x) for x in sys.argv[3:]] or alle; pix = int(os.environ.get('PIX', 0)); extra = dict(pix=pix, proben=16) if pix else {}
    naben = [x for i in n if (x := fn(art, i, **extra))]
    if len(naben) == 13: import json; json.dump(naben, open(f"{AUS}/{'duese' if art == 'jet' else 'nabe'}.json", 'w'))
