# Macht aus den Bildern von haus.py die Dateien der Webseite. Aufruf: python3 haus-packen.py ORDNER
# Danach ?v= bei /assets/img/haus/ erhöhen (index.html, css/haus.css, css/bau.css, js/haus.js, marke.css).
import sys, os
from PIL import Image
W = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public'); Z = W + '/assets/img/haus'; O = sys.argv[1]; os.makedirs(Z, exist_ok=True)
def weg(quelle, ziel, breite=None, q=82):
    f = f'{O}/{quelle}.png'
    if not os.path.exists(f): return print('fehlt noch', quelle)
    try: m = Image.open(f).convert('RGB')
    except OSError: return print('wird noch geschrieben', quelle)
    if breite and breite < m.width: m = m.resize((breite, round(m.height * breite / m.width)), Image.LANCZOS)
    m.save(f'{Z}/{ziel}.webp', quality=q, method=6)
for art in ('quer', 'hoch'):
    weg(f'{art}-an', f'an-{art}', q=84); weg(f'{art}-tag', f'tag-{art}', q=84); weg(f'{art}-aus', f'aus-{art}', q=70)
for z in ('werkstatt', 'musik', 'buero', 'besprechung', 'kaffee', 'foto', 'planung', 'lesen'):
    weg(z + '-an', z + '-1600', 1600); weg(z + '-an', z + '-960', 960); weg(z + '-tag', z + '-tag-1280', 1280); weg(z + '-tag', z + '-tag-960', 960)
for n in ('dach', 'band'): weg(n + '-an', n); weg(n + '-tag', n + '-tag')
for n in ('leute0', 'leute1', 'leute2', 'app', 'rad0', 'rad1', 'rad2', 'rad3', 'nische0', 'nische1', 'nische2', 'nische3'): weg(n, n, q=84)  # aus raeume.py
if os.path.exists(f'{O}/quer-an.png'):
    m = Image.open(f'{O}/quer-an.png').convert('RGB'); h = round(m.width * 630 / 1200); y = int(m.height * .05)
    m.crop((0, y, m.width, y + h)).resize((1200, 630), Image.LANCZOS).save(W + '/og-image.jpg', quality=90)
