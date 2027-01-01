# Xyno und Lutz

Die beiden Maskottchen (Seite /maskottchen) sind mit Blender gerechnet: `pip install bpy` (Python 3.13).

- `python3.13 duo.py l-winken 1400 32` rechnet ein Einzelbild (Pose, Pixel, Proben) nach /tmp/duo.
- `DUO_AUS=/tmp/fertig python3.13 duo.py folge l-floss silvester 768 12` rechnet eine Bewegung. Mit `TEIL=0/4` bis `TEIL=3/4` teilen sich vier Läufe die Bilder, `PROBE=0,.3,.5` rechnet nur einzelne Zeitpunkte. Bewegungen stehen in `tanz()`, Längen in `DAUER`, Outfits: pur, strasse, silvester, nord, bau.
- Jede Bewegung beginnt und endet in derselben Ruhehaltung (`xruhe`, `lruhe`), damit es nirgends springt. `raus()` hält Lutz' Arme aus Bauch, Schal und Kopf heraus.
- `python3 packen.py /tmp/fertig` macht daraus die Filme in public/assets/film. Vorhandene Dateien vorher löschen, sonst bleiben sie. Im Testbrowser ohne H.264: `FILM_AUS=/tmp/film python3 packen.py /tmp/fertig webm`.
- `public/js/figur.js` spielt die Filme (Bild oben, Deckkraft unten) über WebGL mit durchsichtigem Hintergrund.
- Neue Bewegung oder neues Outfit: danach auch in packen.py (`ANZAHL`), public/js/maskottchen.js (`TUN`), public/maskottchen.html und public/i18n-en.js eintragen.

`figur.py` und `w.py` sind Hilfsfunktionen (Formen, Stoffe, Hüte, Licht, Kamera).

## Xyno als Begleiter

`public/xyno.js` setzt Xyno auf alle Seiten mit dem Chat (`site-chat.js`), außer auf Profilseiten der Mitglieder, bei den Nachrichten und im Admin. Seine Sätze und Rundgänge stehen oben in `SEITEN`.
Seine kleinen Filme liegen in public/assets/film/klein (`KLEIN` in packen.py).
Wer eine Überschrift mit id umbenennt, prüft mit `node tests/xyno-begleiter.cjs`, ob der Rundgang noch passt.
