# Film für den Einstieg der Startseite: Zwei Streben aus Metall und Glas fügen sich zum X von Xyntal.
# Aufruf: python3.13 kreuz.py quer|hoch PROBEN [Bildnummern,…]; TEIL=0/4 verteilt auf mehrere Prozesse, AUS=Ordner
import bpy, math, os, sys
from mathutils import Vector, Quaternion, Euler
ART = sys.argv[1]; PROBEN = int(sys.argv[2]); AUS = os.environ.get('AUS', '/tmp/kreuz'); N = 56 if ART == 'quer' else 40
BREIT, HOCH = (1600, 900) if ART == 'quer' else (720, 1200)
bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; D = bpy.data
def lin(h): return tuple((lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4)(int(h[i:i + 2], 16) / 255) for i in (1, 3, 5)) + (1,)
def stoff(n, f, rau, metall, **k):
    m = D.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = lin(f); b.inputs['Roughness'].default_value = rau; b.inputs['Metallic'].default_value = metall
    for a, v in k.items(): b.inputs[a].default_value = v
    return m, b
def gebuerstet(m, b, rau):
    # Feiner Längsschliff
    n, l = m.node_tree.nodes, m.node_tree.links; t = n.new('ShaderNodeTexCoord'); p = n.new('ShaderNodeMapping'); p.inputs['Scale'].default_value = (1.2, 90, 90); z = n.new('ShaderNodeTexNoise'); z.inputs['Scale'].default_value = 3; z.inputs['Detail'].default_value = 4
    r = n.new('ShaderNodeMapRange'); r.inputs['To Min'].default_value = rau * .8; r.inputs['To Max'].default_value = rau * 1.35; l.new(t.outputs['Generated'], p.inputs['Vector']); l.new(p.outputs['Vector'], z.inputs['Vector']); l.new(z.outputs['Fac'], r.inputs['Value']); l.new(r.outputs['Result'], b.inputs['Roughness'])
tuerkis, tb = stoff('tuerkis', '#6cc0b5', .26, 1, **{'Coat Weight': .6, 'Coat Roughness': .06}); gebuerstet(tuerkis, tb, .24)
stahl, sb = stoff('stahl', '#d9d4ca', .22, 1, **{'Coat Weight': .3, 'Coat Roughness': .08}); gebuerstet(stahl, sb, .22)
# ---------- Streben: das X des Logos (100er Raster), Mitte im Ursprung
def strebe(name, P, m, breit=.50, tief=.30, rund=.055):
    # Rechteck mit gefasten Kanten an der Kurve entlang, Enden schräg wie im Logo
    import bmesh
    me = D.meshes.new(name); bm = bmesh.new(); K = 96; ringe = []
    for i in range(K + 1):
        t = i / K; q = lambda a, b, c: (1 - t) ** 2 * a + 2 * (1 - t) * t * b + t * t * c; d = lambda a, b, c: 2 * (1 - t) * (b - a) + 2 * t * (c - b)
        x, z = [(q(*[p[k] for p in P]) - 50) / 20 for k in (0, 1)]; dx, dz = [d(*[p[k] for p in P]) for k in (0, 1)]; z, dz = -z, -dz; g = math.hypot(dx, dz); nx, nz = -dz / g, dx / g; h, e = breit / 2, tief / 2
        ringe.append([bm.verts.new((x + nx * a, y, z + nz * a)) for a, y in ((-h, -e), (h, -e), (h, e), (-h, e))])
    for a, b in zip(ringe, ringe[1:]):
        for j in range(4): bm.faces.new((a[j], a[(j + 1) % 4], b[(j + 1) % 4], b[j]))
    bm.faces.new(ringe[0][::-1]); bm.faces.new(ringe[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); me.materials.append(m)
    o = D.objects.new(name, me); s.collection.objects.link(o); f = o.modifiers.new('f', 'BEVEL'); f.width = rund; f.segments = 6; f.limit_method = 'ANGLE'; f.angle_limit = math.radians(40)
    for p in me.polygons: p.use_smooth = True
    g = o.modifiers.new('g', 'WEIGHTED_NORMAL'); g.keep_sharp = False; return o
T = strebe('t', ((18, 82), (38, 38), (82, 18)), tuerkis); H = strebe('h', ((18, 18), (62, 38), (82, 82)), stahl)
# ---------- Licht: lange Softboxen, deren Kanten über das Metall laufen
def flaeche(ort, ziel, st, gx, gy, farbe='#ffffff'):
    L = D.lights.new('L', 'AREA'); L.shape = 'RECTANGLE'; L.size = gx; L.size_y = gy; L.energy = st; L.color = lin(farbe)[:3]; o = D.objects.new('L', L); s.collection.objects.link(o); o.location = ort; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = (Vector(ziel) - Vector(ort)).to_track_quat('-Z', 'Y'); return o
flaeche((-5, -5, 5), (0, 0, 0), 420, 1.2, 7, '#fff4e6'); flaeche((6, -2, 1), (0, 0, 0), 260, .8, 7, '#e8f1ff'); flaeche((0, 5, 5), (0, 0, 0), 520, 7, .8); flaeche((-4, 4, -3), (0, 0, 0), 160, 5, .8, '#bfe6df'); LICHT = flaeche((0, -6, 0), (0, 0, 0), 200, 1.1, 8)
w = D.worlds.new('W'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs['Color'].default_value = (0, 0, 0, 1)
c = D.cameras.new('K'); K = D.objects.new('K', c); s.collection.objects.link(K); s.camera = K; c.dof.use_dof = True
def weich(a, b, u): t = max(0, min(1, (u - a) / (b - a))); return t * t * (3 - 2 * t)
def misch(a, b, t): return a + (b - a) * t
def szene(u):
    z = weich(-.12, .8, u); e = weich(.5, 1, u)
    # Die Streben kommen aus verschiedenen Tiefen, drehen sich ein und greifen ineinander
    T.location = (misch(.5, 0, z), misch(-.9, -.151, z), misch(.1, 0, z)); T.rotation_euler = [math.radians(a * (1 - z)) for a in (-26, 30, -34)]
    H.location = (misch(1.9, 0, z), misch(3.2, .151, z), misch(1.3, 0, z)); H.rotation_euler = [math.radians(a * (1 - z)) for a in (38, -64, 52)]
    # Kamera: erst dicht an der Kante, dann zurück bis das X frei steht
    az, ho, ab = math.radians(misch(-46, 0, weich(-.05, 1, u))), math.radians(misch(16, 0, weich(.1, 1, u))), misch(6.2, 16.5 if ART == 'quer' else 14.5, weich(-.05, .95, u))
    r = Vector((math.sin(az) * math.cos(ho), -math.cos(az) * math.cos(ho), math.sin(ho))); K.location = r * ab; K.rotation_mode = 'QUATERNION'; K.rotation_quaternion = (-r).to_track_quat('-Z', 'Y')
    c.lens = 60; c.dof.focus_distance = max(.5, (K.location - T.location).length - .2); c.dof.aperture_fstop = misch(.35, 4, weich(.2, .8, u))
    if ART == 'quer': c.shift_x = misch(-.27, 0, e); c.shift_y = misch(0, -.045, e)
    else: c.shift_x = 0; c.shift_y = misch(.32, -.04, e)
    LICHT.location = (misch(-7, -.6, u), -6, 1.5); LICHT.rotation_quaternion = (-LICHT.location).to_track_quat('-Z', 'Y')
s.render.engine = 'CYCLES'; s.cycles.samples = PROBEN; s.cycles.use_denoising = True; s.cycles.max_bounces = 5; s.cycles.use_adaptive_sampling = True; s.render.use_persistent_data = True
k = float(os.environ.get('KLEIN', 1)); s.render.resolution_x = int(BREIT * k); s.render.resolution_y = int(HOCH * k); s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'
if 'TEIL' in os.environ: s.render.threads_mode = 'FIXED'; s.render.threads = 1
a, b = map(int, os.environ.get('TEIL', '0/1').split('/')); os.makedirs(AUS, exist_ok=True)
for i in ([int(x) for x in sys.argv[3].split(',')] if len(sys.argv) > 3 else range(a, N, b)):
    z = f'{AUS}/{ART}_{i:02d}.png'
    if os.path.exists(z) and len(sys.argv) < 4: continue
    szene(i / (N - 1)); s.render.filepath = z; bpy.ops.render.render(write_still=True)
