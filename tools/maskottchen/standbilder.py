# Große, scharfe Standbilder für die Startseite (public/index.html). Aufruf: python3.13 standbilder.py [Name] [Pixel] [Proben]
# Schreibt freigestellte, zugeschnittene WebP nach public/assets/img/start/. "-zu" ist nur der Ausschnitt mit geschlossenen Augen (Blinzeln).
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import duo, figur
from duo import *
from PIL import Image, ImageChops, ImageFilter
def birne_rund(p, o):
    # Glas der Glühbirne mit feinerem Profil, sonst sieht man groß die Ecken
    alt = duo.drehform; duo.drehform = lambda q, prof, m, **k: weich(alt(q, prof, m, **k), 2) if len(prof) == 7 else alt(q, prof, m, **k)
    try: birne(p, o)
    finally: duo.drehform = alt
duo.birne = birne_rund
ZIEL = os.environ.get('STAND_AUS') or os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/assets/img/start')
# Name: (Aufruf, Pixel vor dem Zuschnitt)
BILDER = {'xyno-alles': (lambda: pose('x-alles'), 2000), 'xyno-schwimmt': (lambda: tanz('x-schwimmt', .12, None), 1300), 'xyno-baut': (lambda: tanz('x-zeigt', .1, 'bau'), 1300),
          'xyno-strasse': (lambda: tanz('x-ruhe', .2, 'strasse'), 1100), 'lutz-winkt': (lambda: pose('l-winken'), 1100), 'xyno-und-lutz': (lambda: pose('duo'), 1900)}
def rechne_(tun, pix, proben, z):
    leer(); lichtaufbau(); duo.LEUCHT_AN.clear(); r = tun(); kamera(*r, pix, 7); s = bpy.context.scene
    for m, k in duo.LEUCHT_AN: m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = k
    if 'glanz' in figur.w.MAT: figur.w.MAT['glanz'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 1
    s.cycles.samples = proben; s.render.filepath = z; bpy.ops.render.render(write_still=True); return Image.open(z).convert('RGBA')
def sichern(g, n):
    # -s ist die halbe Größe für kleine Bildschirme
    g.save(f'{ZIEL}/{n}.webp', quality=86, alpha_quality=95, method=6); g.resize((g.width // 2, g.height // 2), Image.LANCZOS).save(f'{ZIEL}/{n}-s.webp', quality=86, alpha_quality=95, method=6)
def augen_zu(tun):
    alt = duo.auge
    def auge_(p, x, y, z, r, dz, blick=(0, 0), braue=None, bm=None, zu=False, *rest): alt(p, x, y, z, r, dz, blick, braue, bm, True)
    duo.auge = auge_
    try: return tun()
    finally: duo.auge = alt
if __name__ == '__main__':
    os.makedirs(ZIEL, exist_ok=True); wer = [sys.argv[1]] if len(sys.argv) > 1 and sys.argv[1] != 'alle' else list(BILDER)
    for n in wer:
        tun, pix = BILDER[n]; pix = int(sys.argv[2]) if len(sys.argv) > 2 else pix; pr = int(sys.argv[3]) if len(sys.argv) > 3 else 64
        b = rechne_(tun, pix, pr, f'/tmp/{n}.png'); k = b.getchannel('A').point(lambda a: 255 if a > 6 else 0).getbbox(); k = (k[0], k[1], k[2] + (k[2] - k[0]) % 2, k[3] + (k[3] - k[1]) % 2); g = b.crop(k); sichern(g, n); print(n, g.size)
        if n == 'xyno-alles':
            c = rechne_(lambda: augen_zu(tun), pix, pr, f'/tmp/{n}-zu.png').crop(k); d = ImageChops.difference(g.convert('RGB'), c.convert('RGB')).convert('L').point(lambda a: 255 if a > 40 else 0).getbbox()
            q = round(g.width * .02); d = (d[0] - q, d[1] - q, d[2] + q, d[3] + q); a = Image.new('L', (d[2] - d[0], d[3] - d[1]), 0); a.paste(255, (q // 2, q // 2, a.width - q // 2, a.height - q // 2)); a = a.filter(ImageFilter.GaussianBlur(q / 5))
            z = c.crop(d); z.putalpha(ImageChops.multiply(a, z.getchannel('A'))); z.save(f'{ZIEL}/{n}-zu.webp', quality=88, alpha_quality=95, method=6)
            print('Augen in css/meer.css (.mw-zu): left %.2f%%, top %.2f%%, width %.2f%%' % (100 * d[0] / g.width, 100 * d[1] / g.height, 100 * z.width / g.width), z.size)
