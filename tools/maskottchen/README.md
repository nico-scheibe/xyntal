# Xyno und Lutz

Die beiden Maskottchen (Seite /maskottchen) sind mit Blender gerechnet: `pip install bpy` (Python 3.13).

- `python3.13 duo.py l-winken 1400 32` rechnet ein Einzelbild (Pose, Pixel, Proben) nach /tmp/duo.
- `DUO_AUS=/tmp/fertig python3.13 duo.py folge l-floss silvester 768 12` rechnet eine Bewegung. Mit `TEIL=0/4` bis `TEIL=3/4` teilen sich vier Läufe die Bilder, `PROBE=0,.3,.5` rechnet nur einzelne Zeitpunkte. Bewegungen stehen in `tanz()`, Längen in `DAUER`, Outfits: pur, strasse, silvester, nord, bau.
- Jede Bewegung beginnt und endet in derselben Ruhehaltung (`xruhe`, `lruhe`), damit es nirgends springt. `raus()` hält Lutz' Arme aus Bauch, Schal und Kopf heraus.
- `python3 packen.py /tmp/fertig` macht daraus die Filme in public/assets/film. Vorhandene Dateien vorher löschen, sonst bleiben sie. Im Testbrowser ohne H.264: `FILM_AUS=/tmp/film python3 packen.py /tmp/fertig webm`.
- `public/js/figur.js` spielt die Filme (Bild oben, Deckkraft unten) über WebGL mit durchsichtigem Hintergrund.
- Neue Bewegung oder neues Outfit: danach auch in packen.py (`ANZAHL`), public/js/maskottchen.js (`TUN`), public/maskottchen.html und public/i18n-en.js eintragen.

`figur.py` und `w.py` sind Hilfsfunktionen (Formen, Stoffe, Hüte, Licht, Kamera).

## Lutz' Filme

768 px breit und hoch (Datei doppelt so hoch: oben Bild, unten Deckkraft), für den Begleiter in `klein/` 400 px. Name: `l-BEWEGUNG-OUTFIT.mp4`.

| Bewegung | Dauer | Läuft |
| --- | --- | --- |
| ruhe | 4,8 s, 30 Bilder je Sekunde | im Kreis (`kreis: true`), dazu Standbild .webp |
| gruss | 2,6 s, 20 Bilder je Sekunde | einmal, auch klein |
| zeigt | 1,8 s | einmal, auch klein; `halt: .5` hält die Zeigehaltung, `rest()` nimmt den Arm wieder herunter |
| huepfen | 2,6 s | einmal |
| floss | 4,0 s | einmal |
| surf | 3,6 s | im Kreis; einzige Bewegung, die nicht in Ruhe beginnt, kurz überblenden |

```js
const f = XyntalFigur(canvas, { wurzel: "/assets/film/klein/" });
await f.bild("l-ruhe-pur");                         // Standbild, sofort da
f.spiele("l-ruhe-pur", { kreis: true });            // atmet
if (await f.spiele("l-gruss-pur")) f.spiele("l-ruhe-pur", { kreis: true });
```

Bei „Bewegung reduzieren“ oder ohne WebGL bleibt das Standbild (`f.bewegt` ist dann false).
