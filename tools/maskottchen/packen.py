# Macht aus Einzelbildern (duo.py folge) die Filme für public/js/figur.js.
# Aufruf: python3 packen.py ORDNER [Ziel-Endung]
# Ein Film zeigt oben das Bild auf Schwarz und darunter die Deckkraft als Graustufen. So läuft ein durchsichtiger Film in jedem Browser.
import glob, os, subprocess, sys
import numpy as np
from PIL import Image
AN = sys.argv[1]; END = sys.argv[2] if len(sys.argv) > 2 else 'mp4'
Z = os.environ.get('FILM_AUS') or os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/assets/film/'); os.makedirs(Z + '/klein', exist_ok=True)
ANZAHL = {'x-ruhe': 48, 'x-gruss': 52, 'x-zeigt': 36, 'x-schwimmt': 38, 'x-jonglage': 84, 'x-welle': 72, 'x-twist': 52, 'l-ruhe': 48, 'l-gruss': 52, 'l-zeigt': 36, 'l-floss': 80, 'l-huepfen': 52, 'l-surf': 72}
KLEIN = {'x-ruhe', 'x-gruss', 'x-zeigt', 'x-schwimmt', 'l-ruhe', 'l-gruss', 'l-zeigt'}  # braucht der Begleiter (public/xyno.js)
def film(f, g, ziel, mal):
    fps = 10 * mal if mal > 1 else 20
    k = ['-c:v', 'libx264', '-preset', 'veryslow', '-crf', '22', '-tune', 'animation', '-movflags', '+faststart'] if END == 'mp4' else ['-c:v', 'libvpx-vp9', '-crf', '30', '-b:v', '0', '-cpu-used', '4']
    p = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{g}x{2 * g}', '-r', str(fps), '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', *k, ziel], stdin=subprocess.PIPE)
    def lies(x):
        a = np.asarray(Image.open(x).convert('RGBA').convert('RGBa').resize((g, g), Image.LANCZOS)).astype(np.float32); return np.concatenate([a[..., :3], np.repeat(a[..., 3:], 3, 2)])
    B = lies(f[0]); erst = B
    for i in range(len(f)):
        C = lies(f[i + 1]) if i + 1 < len(f) else erst
        for j in range(mal): p.stdin.write((B + (C - B) * j / mal + .5).clip(0, 255).astype(np.uint8).tobytes())
        B = C
    p.stdin.close(); p.wait() and sys.exit('ffmpeg: ' + ziel)
for n, zahl in ANZAHL.items():
    for k in ('pur', 'strasse', 'silvester', 'nord', 'bau'):
        f = [f'{AN}/{n}_{k}_{i:03d}.png' for i in range(zahl)]
        if not all(map(os.path.exists, f)): continue
        mal = 3 if n.endswith('ruhe') else 1
        if not os.path.exists(f'{Z}/{n}-{k}.{END}'): film(f, 768, f'{Z}/{n}-{k}.{END}', mal)
        if n in KLEIN and not os.path.exists(f'{Z}/klein/{n}-{k}.{END}'): film(f, 400, f'{Z}/klein/{n}-{k}.{END}', mal)
        if n.endswith('ruhe'):  # Standbild, bis der Film da ist und für „Bewegung reduzieren“
            b = Image.open(f[0]).convert('RGBA'); b.save(f'{Z}/{n}-{k}.webp', quality=86, method=6)
            b.resize((400, 400), Image.LANCZOS).save(f'{Z}/klein/{n}-{k}.webp', quality=88, method=6)
            if n == 'x-ruhe' and k == 'pur': b.resize((256, 256), Image.LANCZOS).crop((40, 22, 216, 198)).save(f'{Z}/klein/kopf.webp', quality=88, method=6)
F = glob.glob(Z + '/**/*.*', recursive=True); print(len(F), 'Dateien', sum(map(os.path.getsize, F)) // 1024, 'KB')
