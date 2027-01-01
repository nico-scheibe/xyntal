# Packt Xynos kleine Bögen für den Begleiter (public/xyno.js): 512 px je Bild, 4 Spalten.
# Aufruf: python3 packen-xyno.py ORDNER_256 ORDNER_600 (Einzelbilder aus duo.py folge, klein und groß)
import os, sys
from PIL import Image
B = 512; K, G = sys.argv[1:3]; Z = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/assets/img/xyno/'); os.makedirs(Z, exist_ok=True)
for q, ts in ((K, {'ruhe': 16, 'schwimmt': 16, 'gruss': 16, 'zeigt': 16}), (G, {'jonglage': 24, 'welle': 16, 'twist': 16})):
    for t, n in ts.items():
        for k in ('pur', 'strasse', 'silvester', 'nord', 'bau'):
            f = [f'{q}/x-{t}_{k}_{i:02d}.png' for i in range(n)]; z = f'{Z}{t}-{k}.webp'
            if os.path.exists(z) or not all(map(os.path.exists, f)): continue
            b = Image.new('RGBA', (4 * B, B * (n // 4)))
            for i, x in enumerate(f): b.paste(Image.open(x).convert('RGBA').resize((B, B), Image.LANCZOS), (i % 4 * B, i // 4 * B))
            b.save(z, quality=82, alpha_quality=90, method=6)
f = f'{K}/x-ruhe_pur_00.png'
if os.path.exists(f): Image.open(f).convert('RGBA').resize((256, 256), Image.LANCZOS).crop((40, 22, 216, 198)).save(Z + 'kopf.webp', quality=88, method=6)
