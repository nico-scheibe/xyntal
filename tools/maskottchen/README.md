# Lutz

Das Maskottchen von Xyntal (Seite /maskottchen) ist mit Blender gerechnet: `pip install bpy` (Python 3.13). Die Figuren mit `x` in duo.py sind der frühere Krake, er wird nicht mehr benutzt. Das X der Startseite macht tools/kreuz.py.

- `python3.13 duo.py l-winken 1400 32` rechnet ein Einzelbild (Pose, Pixel, Proben) nach /tmp/duo.
- `DUO_AUS=/tmp/fertig python3.13 duo.py folge l-floss silvester 768 12` rechnet eine Bewegung. Mit `TEIL=0/4` bis `TEIL=3/4` teilen sich vier Läufe die Bilder, `PROBE=0,.3,.5` rechnet nur einzelne Zeitpunkte. Bewegungen stehen in `tanz()`, Längen in `DAUER`, Outfits: pur, strasse, silvester, nord, bau.
- Jede Bewegung beginnt und endet in derselben Ruhehaltung (`xruhe`, `lruhe`), damit es nirgends springt. `raus()` hält Lutz' Arme aus Bauch, Schal und Kopf heraus.
- `python3 packen.py /tmp/fertig` macht daraus die Filme in public/assets/film. Vorhandene Dateien vorher löschen, sonst bleiben sie. Im Testbrowser ohne H.264: `FILM_AUS=/tmp/film python3 packen.py /tmp/fertig webm`.
- `public/js/figur.js` spielt die Filme (Bild oben, Deckkraft unten) über WebGL mit durchsichtigem Hintergrund.
- Neue Bewegung oder neues Outfit: danach auch in packen.py (`ANZAHL`), public/js/maskottchen.js (`TUN`), public/maskottchen.html und public/i18n-en.js eintragen.

`figur.py` und `w.py` sind Hilfsfunktionen (Formen, Stoffe, Hüte, Licht, Kamera).

## Lutz' Filme

768 px breit und hoch (Datei doppelt so hoch: oben Bild, unten Deckkraft). Name: `l-BEWEGUNG-OUTFIT.mp4`. Gerechnet ist bisher das Outfit nord (Mütze). packen.py legt zusätzlich kleine Fassungen mit 400 px in `klein/` an, die Webseite braucht sie gerade nicht.

| Bewegung | Dauer | Läuft |
| --- | --- | --- |
| ruhe | 4,8 s, 30 Bilder je Sekunde | im Kreis (`kreis: true`), dazu Standbild .webp |
| gruss | 2,6 s, 20 Bilder je Sekunde | einmal |
| zeigt | 1,8 s | einmal; `halt: .5` hält die Zeigehaltung, `rest()` nimmt den Arm wieder herunter |
| huepfen | 2,6 s | einmal |
| floss | 4,0 s | einmal |
| surf | 3,6 s | im Kreis; einzige Bewegung, die nicht in Ruhe beginnt, kurz überblenden |

```js
const f = XyntalFigur(canvas, { wurzel: "/assets/film/" });
await f.bild("l-ruhe-nord");                         // Standbild, sofort da
f.spiele("l-ruhe-nord", { kreis: true });            // atmet
if (await f.spiele("l-gruss-nord")) f.spiele("l-ruhe-nord", { kreis: true });
```

Bei „Bewegung reduzieren“ oder ohne WebGL bleibt das Standbild (`f.bewegt` ist dann false).

Die Kamera ist nicht überall gleich weit weg. Bildbreite und Höhe der Bildmitte in Metern: ruhe, gruss, zeigt, floss 5,5 und 2,08; huepfen 6,0 und 2,35; surf 6,6 und 2,05. Mit `passt` in `XyntalFigur` gleicht man das aus, damit Lutz beim Wechsel gleich groß bleibt und auf derselben Linie steht:

```js
const MASS = { "l-huepfen": [6, 2.35], "l-surf": [6.6, 2.05] }, BREIT = 6.6, HOCH = 6.2, UNTEN = -.95; // Canvas im Verhältnis BREIT zu HOCH
const passt = (n) => { const [b, z] = MASS[n.split("-").slice(0, 2).join("-")] || [5.5, 2.08]; return { b: b / BREIT, x: .5, y: (HOCH + UNTEN - z) / HOCH }; };
```
