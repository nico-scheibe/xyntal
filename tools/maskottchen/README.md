# Xyno und Lutz

Die beiden Maskottchen (Seite /maskottchen) sind mit Blender gerechnet: `pip install bpy` (Python 3.13).

- `python3.13 duo.py l-winken 1400 32` rechnet ein Einzelbild (Pose, Pixel, Proben) nach /tmp/duo.
- `python3.13 duo.py folge l-floss silvester` rechnet eine Bewegung. Bewegungen stehen in `tanz()`, Outfits: pur, strasse, silvester, nord, bau.
- `cd tools/maskottchen && python3 packen.py` packt fertige Bewegungen nach public/assets/img/maskottchen/. Vorhandene Dateien vorher löschen, sonst bleiben sie.
- Neue Bewegung oder neues Outfit: danach auch in public/js/maskottchen.js (`TUN`), public/maskottchen.html und public/i18n-en.js eintragen.

## Startseite

`python3.13 standbilder.py [Name]` rechnet die großen Standbilder der Startseite nach public/assets/img/start/. Die Startseite zeigt absichtlich stehende Figuren: nur das Wasser und Xynos Atem bewegen sich. Nach einer Änderung an den Figuren neu rechnen, bei `xyno-alles` danach die ausgegebenen Werte für die Augen in public/css/meer.css eintragen und `?v=` in index.html erhöhen.

`figur.py` und `w.py` sind Hilfsfunktionen (Formen, Stoffe, Hüte, Licht, Kamera).

## Xyno als Begleiter

`public/xyno.js` setzt Xyno auf alle Seiten mit dem Chat (`site-chat.js`), außer auf Profilseiten der Mitglieder, bei den Nachrichten und im Admin. Seine Sätze und Rundgänge stehen oben in `SEITEN`.
Eigene kleine Bilder: `DUO_AUS=/tmp/gross python3.13 duo.py folge x-ruhe pur 512 16` (auch x-schwimmt, x-gruss, x-zeigt), dann `python3 packen-xyno.py /tmp/gross /tmp/duo`.
Wer eine Überschrift mit id umbenennt, prüft mit `node tests/xyno-begleiter.cjs`, ob der Rundgang noch passt.
