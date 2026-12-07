#!/usr/bin/env python3
"""Rahmen-Engine: 9-Slice-Insets, Ecken und Katalog für die Noir-Cosmetics.

Start (braucht Pillow):
    python3 tools/cosmetics-insets.py [ORIGINAL-ORDNER]

ORIGINAL-ORDNER ist der Ordner mit den PNG-Originalen (mit Alpha), Standard:
~/Pictures/Xyntal-Designs/assets/cosmetics (darin noir/<paket>/<teil>.png).

Was passiert:
- Für jedes rahmen.png und nachricht.png wird der Alpha-Kanal analysiert: das freie
  Innenfeld (Loch) wird per Flutfüllung gefunden, daraus und aus den Ornamenten an den
  Ecken ergeben sich die Insets oben/rechts/unten/links (px des Originals), so dass jedes
  Eck-Ornament (Rosen, Mond, Sprechblasen-Schwanz …) vollständig in seiner Ecke liegt.
- Ornamente mitten auf der oberen/unteren Kante (Rabenkopf, Krone) würden beim Dehnen
  verzerrt. Sie werden ausgeschnitten (mitte-oben/-unten) und aus einer bereinigten
  Slice-Quelle (rahmen-slice.webp / nachricht-slice.webp) entfernt; die Engine legt sie
  unverzerrt wieder darüber.
- Für den Modus `corners` werden die 4 Ecken als WebP geschnitten (@1x und @2x) und eine
  dominante Linienfarbe, Linienlage und -stärke bestimmt.
- Jedes Bild wird geprüft (Rand wirklich transparent? Mitte frei?) – Auffälligkeiten
  werden ausgegeben.
- public/cosmetics.json wird geschrieben bzw. aktualisiert (fremde Einträge bleiben).

Handjustierung: OVERRIDES unten (Werte in px des Originals).
"""

import json
import os
import statistics
import sys

from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC = os.path.join(ROOT, "public")
OUT_DIR = os.path.join(PUBLIC, "assets", "cosmetics", "noir")
URL_BASE = "/assets/cosmetics/noir"
CATALOG = os.path.join(PUBLIC, "cosmetics.json")
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser("~/Pictures/Xyntal-Designs/assets/cosmetics")

PRICE = "Gestaltungspaket"
RECT_AREAS = ["card", "profile", "nameplate", "message", "banner", "publicPage"]
PACKS = [
    ("rabenschwinge", "Rabenschwinge"),
    ("dornenrose", "Dornenrose"),
    ("mondsichel", "Mondsichel"),
    ("x-siegel", "X-Siegel"),
]
# Teil-Datei -> (ID-Suffix, Typ, Anzeigename, Areas, animiert)
PARTS = [
    ("avatar-deko", "deko", "avatarDecoration", "Avatar-Deko", ["avatar"], True),
    ("rahmen", "rahmen", "frame", "Rahmen", RECT_AREAS, False),
    ("namensschild", "schild", "nameplate", "Namensschild", ["nameplate", "profile"], True),
    ("effekt", "effekt", "profileEffect", "Profil-Effekt", ["card", "profile", "publicPage"], True),
    ("nachricht", "nachricht", "messageStyle", "Nachrichten-Design", ["message", "card"], False),
]
# Handjustierung nach Sichtprüfung der Testseite:
# (paket, teil) -> {"insets": [t, r, b, l], "ornTop": [[von, bis]], "ornBottom": [...], "noOrnaments": True}
OVERRIDES = {
    # Die Flügel laufen zum Kopf hin zusammen: der Kopf ist das Ornament, die Flügel werden gedehnt.
    ("rabenschwinge", "rahmen"): {"ornTop": [[385, 505]]},
    # Krone, Schild und beide Schnörkel gehören zusammen.
    ("x-siegel", "rahmen"): {"ornTop": [[296, 584]]},
    # Hängende Sternketten an der Oberkante würden beim Kacheln mehrfach erscheinen: abschneiden.
    ("mondsichel", "rahmen"): {"trimTop": 150},
    # Rosenknospe unten rechts zählt zum Seitenband, würde aber gekachelt: Ecke unten höher.
    ("dornenrose", "nachricht"): {"insets": [241, 405, 290, 391]},
}

ALPHA_MIN = 40


def q(values, p):
    v = sorted(values)
    if not v:
        return 0
    return v[min(len(v) - 1, max(0, int(round(p * (len(v) - 1)))))]


def save_webp(img, rel, scale_1x=0.5):
    """rel ohne Endung, relativ zu OUT_DIR. Speichert @2x (Original) und @1x (halb)."""
    path = os.path.join(OUT_DIR, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path + "@2x.webp", "WEBP", quality=88, method=6)
    small = img.resize((max(1, round(img.width * scale_1x)), max(1, round(img.height * scale_1x))), Image.LANCZOS)
    small.save(path + ".webp", "WEBP", quality=88, method=6)
    return f"{URL_BASE}/{rel}.webp"


class Edge:
    """Profil einer Kante: outer = erste deckende Stelle von außen, inner = Beginn des Lochs."""

    def __init__(self, outer, inner, length):
        self.outer, self.inner, self.length = outer, inner, length
        idx = [i for i, v in enumerate(inner) if v is not None]
        self.lo, self.hi = idx[0], idx[-1]
        span = self.hi - self.lo
        mid = [i for i in idx if self.lo + 0.2 * span <= i <= self.hi - 0.2 * span]
        ins = [inner[i] for i in mid]
        outs = [outer[i] for i in mid if outer[i] is not None]
        self.band = max(1, statistics.median(ins) - (statistics.median(outs) if outs else 0))
        tol = max(14, 0.12 * self.band)
        self.lim_in = q(ins, 0.75) + tol
        self.lim_out = (q(outs, 0.25) - tol) if outs else -1

    def dev_in(self, i):
        return self.inner[i] is not None and self.inner[i] > self.lim_in

    def dev_out(self, i):
        o = self.outer[i]
        return o is not None and o < self.lim_out

    def dev(self, i):
        return self.dev_in(i) or self.dev_out(i)

    def extent(self, from_start, gap):
        """Wie weit reicht das Eck-Ornament von der Ecke aus (Index entlang der Kante)?"""
        rng = range(self.lo, self.lo + (self.hi - self.lo) // 2) if from_start else range(self.hi, self.hi - (self.hi - self.lo) // 2, -1)
        last, since = None, 0
        for i in rng:
            if self.dev(i):
                last, since = i, 0
            else:
                since += 1
                if since > gap:
                    break
        if last is None:
            return self.lo if from_start else self.hi
        return last


def analyse(path, side_check=False):
    im = Image.open(path).convert("RGBA")
    W, H = im.size
    a = im.getchannel("A")
    mask = a.point(lambda v: 255 if v > ALPHA_MIN else 0)
    # Lücken zwischen Ranken/Federn schließen, sonst läuft die Flutfüllung nach außen
    closed = mask.filter(ImageFilter.MaxFilter(9))
    ImageDraw.floodfill(closed, (W // 2, H // 2), 128)
    cp, mp = closed.load(), mask.load()
    hole = bytearray(W * H)
    for y in range(H):
        for x in range(W):
            if cp[x, y] == 128:
                hole[y * W + x] = 1
    if hole[0] or hole[W - 1] or hole[(H - 1) * W]:
        raise SystemExit(f"{path}: Innenfeld ist nach außen offen – Rahmen nicht geschlossen")

    def col_top(x):
        o = next((y for y in range(H) if mp[x, y]), None)
        i = next((y for y in range(H) if hole[y * W + x]), None)
        return o, i

    def col_bot(x):
        o = next((y for y in range(H) if mp[x, H - 1 - y]), None)
        i = next((y for y in range(H) if hole[(H - 1 - y) * W + x]), None)
        return o, i

    def row_left(y):
        o = next((x for x in range(W) if mp[x, y]), None)
        i = next((x for x in range(W) if hole[y * W + x]), None)
        return o, i

    def row_right(y):
        o = next((x for x in range(W) if mp[W - 1 - x, y]), None)
        i = next((x for x in range(W) if hole[y * W + W - 1 - x]), None)
        return o, i

    def edge(fn, n):
        pairs = [fn(k) for k in range(n)]
        return Edge([p[0] for p in pairs], [p[1] for p in pairs], n)

    top, bot = edge(col_top, W), edge(col_bot, W)
    left, right = edge(row_left, H), edge(row_right, H)
    gx, gy = max(8, int(0.03 * W)), max(8, int(0.03 * H))
    pad = 6
    # Eck-Ausdehnung entlang der Kanten (absolut im Bild)
    l_ext = max(top.extent(True, gx), bot.extent(True, gx)) + pad
    r_ext = W - min(top.extent(False, gx), bot.extent(False, gx)) + pad
    t_ext = max(left.extent(True, gy), right.extent(True, gy)) + pad
    b_ext = H - min(left.extent(False, gy), right.extent(False, gy)) + pad

    def max_inner(e, a0, a1):
        vals = [e.inner[i] for i in range(max(a0, e.lo), min(a1, e.hi + 1)) if e.inner[i] is not None]
        return max(vals) if vals else 0

    # Innenfeld, das an jeder Stelle der Kanten frei ist (für Innenabstände)
    free = [max_inner(left, t_ext, H - b_ext), max_inner(top, l_ext, W - r_ext),
            W - max_inner(right, t_ext, H - b_ext), H - max_inner(bot, l_ext, W - r_ext)]
    L = max(l_ext, max_inner(left, t_ext, H - b_ext) + pad)
    R = max(r_ext, max_inner(right, t_ext, H - b_ext) + pad)
    T = max(t_ext, max_inner(top, L, W - R) + pad)
    B = max(b_ext, max_inner(bot, L, W - R) + pad)

    # Seiten-Slices dürfen nur das Seitenband enthalten (nur Blasen, bei Rahmen gehören Blätter/Federn zur Seite). Ragt ein Eck-Ornament (Rose, Wolke)
    # weiter in die Zeilen der Seitenkante hinein, wird die Ecke höher.
    band_l = int(left.lim_in) + 4
    band_r = int(right.lim_in) + 4
    for _ in range(4 if side_check else 0):
        changed = False
        for y in range(T, H - B):
            stray = any(mp[x, y] for x in range(band_l, L)) or any(mp[x, y] for x in range(W - R, W - band_r))
            if not stray:
                continue
            if y < H / 2 and y + pad > T and y + pad + B <= 0.97 * H:
                T, changed = y + pad, True
            elif y >= H / 2 and H - y + pad > B and H - y + pad + B <= 0.97 * H:
                B, changed = H - y + pad, True
        if not changed:
            break

    def ornaments(e):
        """Ornamente nach außen mitten auf der Kante (z. B. Rabenkopf, Krone)."""
        runs, cur = [], None
        for i in range(L, W - R):
            if e.dev_out(i):
                if cur and i - cur[1] <= gx:
                    cur[1] = i
                else:
                    cur = [i, i]
                    runs.append(cur)
        return [r for r in runs if r[1] - r[0] >= 0.025 * W]

    orn_top, orn_bot = ornaments(top), ornaments(bot)

    # Mitte frei? Deckende Pixel im (verkleinerten) Lochbereich zählen
    hx = [x for x in range(W) if hole[(H // 2) * W + x]]
    hy = [y for y in range(H) if hole[y * W + W // 2]]
    x0, x1, y0, y1 = hx[0], hx[-1], hy[0], hy[-1]
    mx, my = (x1 - x0) // 8, (y1 - y0) // 8
    inside = sum(1 for y in range(y0 + my, y1 - my, 2) for x in range(x0 + mx, x1 - mx, 2) if mp[x, y])
    total = max(1, ((y1 - y0 - 2 * my) // 2) * ((x1 - x0 - 2 * mx) // 2))

    # Linie für den corners-Modus: Lage, Stärke, Farbe aus den ruhigen Kantenstücken
    px = im.load()

    def line(e, horizontal):
        offs, widths, cols = [], [], []
        step = max(1, (e.hi - e.lo) // 120)
        lo, hi = (L, W - R) if horizontal else (T, H - B)
        for i in range(lo, hi, step):
            if e.dev(i) or e.outer[i] is None or e.inner[i] is None:
                continue
            o, n = e.outer[i], e.inner[i]
            cnt = 0
            for d in range(o, n):
                x, y = (i, d) if horizontal else (d, i)
                if e is bot:
                    y = H - 1 - d
                if e is right:
                    x = W - 1 - d
                r, g, b, al = px[x, y]
                if al > 200:
                    cnt += 1
                    cols.append((r, g, b))
            offs.append((o + n) / 2)
            widths.append(cnt)
        return (statistics.median(offs) if offs else e.band / 2, statistics.median(widths) if widths else 4, cols)

    lt, lr, lb, ll = line(top, True), line(right, False), line(bot, True), line(left, False)
    allc = lt[2] + lr[2] + lb[2] + ll[2]
    # dominante Farbe: Mittelwert der helleren Hälfte (Tusche hat schwarze Schraffur + helle Linie)
    lum = sorted(allc, key=lambda c: c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114)
    half = lum[len(lum) // 2:] or [(200, 200, 200)]
    col = tuple(int(sum(c[k] for c in half) / len(half)) for k in range(3))

    return {
        "im": im, "W": W, "H": H, "insets": [T, R, B, L],
        "hole": free, "orn_top": orn_top, "orn_bot": orn_bot,
        "line": {
            "color": "#%02x%02x%02x" % col,
            "offset": [round(lt[0]), round(lr[0]), round(lb[0]), round(ll[0])],
            "width": round(statistics.median([lt[1], lr[1], lb[1], ll[1]]), 1),
        },
        "inside": inside / total,
    }


def clean_slice(res, edge_name, runs):
    """Ornamente aus dem Kantenband entfernen; Rest zusammenschieben und auf alte Länge strecken."""
    im, W, H = res["im"], res["W"], res["H"]
    T, R, B, L = res["insets"]
    band_h = T if edge_name == "top" else B
    y0 = 0 if edge_name == "top" else H - B
    band = im.crop((L, y0, W - R, y0 + band_h))
    seg_w = band.width
    keep, last = [], 0
    for a, b in runs:
        keep.append((last, a - L))
        last = b - L + 1
    keep.append((last, seg_w))
    keep = [(a, b) for a, b in keep if b > a]
    joined_w = sum(b - a for a, b in keep)
    joined = Image.new("RGBA", (joined_w, band_h))
    x, seams = 0, []
    for a, b in keep:
        joined.paste(band.crop((a, 0, b, band_h)), (x, 0))
        x += b - a
        seams.append(x)
    seams = seams[:-1]
    stretched = joined.resize((seg_w, band_h), Image.LANCZOS)
    k = seg_w / joined_w
    # Mittelstück über die Ränder transparent machen, dann Band ersetzen
    im.paste((0, 0, 0, 0), (L, y0, W - R, y0 + band_h))
    im.paste(stretched, (L, y0))
    return [s * k / seg_w for s in seams]


def ornament_crop(res, edge_name, run, prefix, key):
    im0 = res["orig"]
    W, H = res["W"], res["H"]
    T, R, B, L = res["insets"]
    a, b = run
    w = b - a
    p = max(12, min(40, int(0.35 * w)))
    x0, x1 = max(L, a - p), min(W - R, b + p)
    y0, y1 = (0, T) if edge_name == "top" else (H - B, H)
    crop = im0.crop((x0, y0, x1, y1))
    # Seiten weich auslaufen lassen, damit das Ornament ins gedehnte Band übergeht
    alpha = crop.getchannel("A")
    ap = alpha.load()
    fade = max(1, x1 - x0 - (b - a)) // 2
    for x in range(crop.width):
        d = min(x, crop.width - 1 - x)
        if d < fade:
            f = d / fade
            for y in range(crop.height):
                ap[x, y] = int(ap[x, y] * f)
    crop.putalpha(alpha)
    url = save_webp(crop, f"{key}/ecken/{prefix}mitte-{'oben' if edge_name == 'top' else 'unten'}")
    return {"edge": edge_name, "asset": url, "box": [x0, y0, x1 - x0, y1 - y0], "core": [a - x0, b - a]}


def process_frame(key, part, report):
    src = os.path.join(SRC, "noir", key, part + ".png")
    # Blasen: Eck-Ornamente (Rose, Wolke) ragen in die kurzen Seitenkanten – dort Ecken vergrößern
    res = analyse(src, side_check=(part == "nachricht"))
    ov = OVERRIDES.get((key, part), {})
    if "insets" in ov:
        res["insets"] = list(ov["insets"])
    if ov.get("noOrnaments"):
        res["orn_top"], res["orn_bot"] = [], []
    if "ornTop" in ov:
        res["orn_top"] = [list(r) for r in ov["ornTop"]]
    if "ornBottom" in ov:
        res["orn_bot"] = [list(r) for r in ov["ornBottom"]]
    res["orig"] = res["im"].copy()
    T, R, B, L = res["insets"]
    W, H = res["W"], res["H"]
    prefix = "" if part == "rahmen" else "nachricht-"
    corners = []
    for name, box in (("tl", (0, 0, L, T)), ("tr", (W - R, 0, W, T)), ("bl", (0, H - B, L, H)), ("br", (W - R, H - B, W, H))):
        corners.append(save_webp(res["orig"].crop(box), f"{key}/ecken/{prefix}{name}"))
    ornaments = []
    slice_url = None
    trimmed = False
    if "trimTop" in ov:
        res["im"].paste((0, 0, 0, 0), (L, ov["trimTop"], W - R, T))
        trimmed = True
    for edge_name, runs in (("top", res["orn_top"]), ("bottom", res["orn_bot"])):
        if not runs:
            continue
        # benachbarte Ornamente zu einem zusammenfassen
        merged = [min(r[0] for r in runs), max(r[1] for r in runs)] if len(runs) > 1 else runs[0]
        o = ornament_crop(res, edge_name, merged, prefix, key)
        o["at"] = round(clean_slice(res, edge_name, [merged])[0], 4)
        ornaments.append(o)
    if ornaments or trimmed:
        slice_url = save_webp(res["im"], f"{key}/{part}-slice")
    frame = {
        "mode": "nineSlice",
        "insets": [T, R, B, L],
        "size": [W, H],
        "hole": res["hole"],
        "corners": corners,
        "slice": slice_url or f"{URL_BASE}/{key}/{part}.webp",
        "repeat": ["stretch" if any(o["edge"] in ("top", "bottom") for o in ornaments) else "round", "round"],
        "line": res["line"],
    }
    if ornaments:
        frame["ornaments"] = ornaments
    report.append(f"{key}/{part}: insets t{T} r{R} b{B} l{L}  frei {res['hole']}  ornaments {[(o['edge'], o['box'][0], o['box'][2]) for o in ornaments]}"
                  f"  line {res['line']}  mitte-deckend {res['inside'] * 100:.2f}%")
    if res["inside"] > 0.01:
        report.append(f"  WARNUNG {key}/{part}: Mitte nicht ganz frei ({res['inside'] * 100:.1f}% deckend)")
    return frame


def check_background(path, report):
    im = Image.open(path).convert("RGBA")
    W, H = im.size
    a = im.getchannel("A").load()
    ring = [a[x, y] for x in range(0, W, 4) for y in (0, 1, H - 2, H - 1)] + [a[x, y] for y in range(0, H, 4) for x in (0, 1, W - 2, W - 1)]
    semi = sum(1 for v in ring if v > 16) / len(ring)
    if semi > 0.02:
        report.append(f"  WARNUNG {os.path.relpath(path, SRC)}: Rand nicht transparent ({semi * 100:.0f}% der Randpixel deckend)")


def asset_url(key, part):
    return f"{URL_BASE}/{key}/{part}.webp"


def main():
    report, items, packs = [], [], []
    for key, pname in PACKS:
        ids = []
        for part, suffix, typ, label, areas, animated in PARTS:
            src = os.path.join(SRC, "noir", key, part + ".png")
            if not os.path.exists(src):
                report.append(f"FEHLT {src}")
                continue
            check_background(src, report)
            item = {
                "id": f"noir.{key}.{suffix}",
                "packId": f"noir.{key}",
                "type": typ,
                "name": f"{pname} – {label}",
                "source": "image",
                "asset": asset_url(key, part),
                "areas": areas,
                "animated": animated,
                "price": PRICE,
            }
            if part in ("rahmen", "nachricht"):
                item["frame"] = process_frame(key, part, report)
            items.append(item)
            ids.append(item["id"])
        packs.append({"id": f"noir.{key}", "name": pname, "items": ids, "price": PRICE})

    catalog = {"version": 1, "items": [], "packs": []}
    if os.path.exists(CATALOG):
        with open(CATALOG, encoding="utf-8") as fh:
            catalog = json.load(fh)
    new_ids = {i["id"] for i in items}
    new_packs = {p["id"] for p in packs}
    catalog["version"] = 1
    catalog["items"] = items + [i for i in catalog.get("items", []) if i.get("id") not in new_ids]
    catalog["packs"] = packs + [p for p in catalog.get("packs", []) if p.get("id") not in new_packs]
    with open(CATALOG, "w", encoding="utf-8") as fh:
        json.dump(catalog, fh, ensure_ascii=False, indent=1)
        fh.write("\n")
    print("\n".join(report))
    print(f"→ {os.path.relpath(CATALOG, ROOT)}: {len(catalog['items'])} Teile, {len(catalog['packs'])} Pakete")


if __name__ == "__main__":
    main()
