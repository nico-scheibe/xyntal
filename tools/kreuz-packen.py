# Macht aus den Bildern von kreuz.py die Dateien der Startseite. Aufruf: python3 kreuz-packen.py ORDNER (danach ?v= in index.html, bau.css und bau.js erhöhen)
import sys, os, glob
from PIL import Image
W = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public'); Z = W + '/assets/img/kreuz'
for f in sorted(glob.glob(sys.argv[1] + '/*_*.png')):
    art, i = os.path.basename(f)[:-4].split('_'); os.makedirs(f'{Z}/{art}', exist_ok=True)
    try: Image.open(f).convert('RGB').save(f'{Z}/{art}/{i}.webp', quality=82, method=6)
    except OSError: print('fehlt noch', f)
letztes = f'{sys.argv[1]}/quer_55.png'
if os.path.exists(letztes):
    m = Image.open(letztes).convert('RGB'); b, h = m.size; m.crop((int(b * .2), 0, int(b * .8), h)).save(Z + '/ende.webp', quality=86, method=6)
    n = Image.open(f'{sys.argv[1]}/quer_07.png').convert('RGB'); n.crop((0, int(h * .22), b, int(h * .82))).save(Z + '/band.webp', quality=84, method=6)
    o = Image.new('RGB', (1200, 630)); k = m.resize((1120, 630), Image.LANCZOS); o.paste(k, (40, 0)); o.save(W + '/og-image.jpg', quality=90)
