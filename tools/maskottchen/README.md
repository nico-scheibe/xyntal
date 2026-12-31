# Xyno und Lutz

Die beiden Maskottchen (Seite /maskottchen) sind mit Blender gerechnet: `pip install bpy` (Python 3.13).

- `python3.13 duo.py l-winken 1400 32` rechnet ein Einzelbild (Pose, Pixel, Proben) nach /tmp/duo.
- `python3.13 duo.py folge l-floss silvester` rechnet eine Bewegung. Bewegungen stehen in `tanz()`, Outfits: pur, strasse, silvester, nord, bau.
- `cd tools/maskottchen && python3 packen.py` packt fertige Bewegungen nach public/assets/img/maskottchen/. Vorhandene Dateien vorher löschen, sonst bleiben sie.
- Neue Bewegung oder neues Outfit: danach auch in public/js/maskottchen.js (`TUN`), public/maskottchen.html und public/i18n-en.js eintragen.

`figur.py` und `w.py` sind Hilfsfunktionen (Formen, Stoffe, Hüte, Licht, Kamera).
