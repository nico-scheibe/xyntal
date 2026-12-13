# Local fonts

Schriften der Website:

- Manrope (variabel, wght 200–800, in flow.css nur bis 700 freigegeben; latin und latin-ext) – seit 2026-12-06 Überschriften und Fließtext auf allen Seiten (flow.css). Quelle: @fontsource-variable/manrope (npm), Lizenz manrope-OFL.txt.
- Archivo (variabel, wght 100–900, wdth 62–125; nur latin) – nur noch App-Demo (demo-app.css), früher Überschriften. 2026-11-05 aus der Xyntal-App (assets/fonts/Archivo-Variable.ttf) auf latin verkleinert.
- IBM Plex Sans (variabel, wght 100–700, normal und kursiv; nur latin und latin-ext) – früher Fließtext; Fallback, bis alle Stellen auf Manrope sind.
  Source (2026-11-03): https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:ital,wght@0,400;0,500;0,600;1,400&display=swap
- Plus Jakarta Sans (statisch, 400 und 600; latin) – Startseite (css/home.css), wie in der App. 2026-12-13 aus der Xyntal-App (assets/fonts/PlusJakartaSans-Regular/SemiBold.ttf) mit pyftsubset auf latin verkleinert: plusjakarta-400-latin.woff2, plusjakarta-600-latin.woff2, Lizenz plusjakarta-OFL.txt.
- JetBrains Mono (400–500) – Etiketten. Downloaded 2026-10-20 from Google Fonts.

Inter, Space Grotesk, Bricolage Grotesque und Source Serif 4 waren 2026-11-20 von der Website entfernt worden. Seit
2026-12-07 sind sie zurück – nur für den Baukasten der Profilseite (Schriftpaare, public/profile-kit.js FONTS),
wiederhergestellt aus der Git-Historie (Stand vor Commit 3614291574), mit sprechenden Dateinamen:

- Source Serif 4 (variabel, wght 400–700, normal und kursiv; latin, latin-ext): sourceserif4-*.woff2, Lizenz sourceserif4-OFL.txt.
- Space Grotesk (variabel, wght 500–700; vietnamese, latin-ext, latin): spacegrotesk-*.woff2 (früher font-14..16), Lizenz spacegrotesk-OFL.txt.
- Bricolage Grotesque (variabel, wght 300–800; latin, latin-ext): bricolage-*.woff2, Lizenz bricolage-OFL.txt.
- Inter (variabel, wght 400–700; cyrillic-ext, cyrillic, greek-ext, greek, vietnamese, latin-ext, latin): inter-*.woff2 (früher font-1..7), Lizenz inter-OFL.txt.

Die @font-face-Regeln dafür stehen in kit-fonts.css (nur von u.html eingebunden) unter eigenen Familiennamen
(„Xp Inter“, „Xp Space Grotesk“, „Xp Bricolage“, „Xp Source Serif“, „Xp Manrope“). So fordern andere Stylesheets, die
z. B. „Inter“ in ihrer Fallback-Kette haben, die Dateien nie an; der Browser lädt eine Datei erst, wenn eine Seite die
Familie wirklich nutzt. Neue Schrift für den Baukasten: woff2 + Lizenz hier ablegen, @font-face in kit-fonts.css,
Eintrag in FONTS (profile-kit.js) und die Schlüsselliste in page_check.

Shippori Mincho (statisch, wght 700 und 800; nur latin) – Schrift „Mincho“ im Aussehen der Profilseite
(look.font = 'mincho', card-look.css, Kirschblüten-Set). Quelle (2026-12-08): github.com/google/fonts, ofl/shipporimincho
(ShipporiMincho-Bold.ttf, ShipporiMincho-ExtraBold.ttf), mit fonttools/pyftsubset auf den latin-Bereich verkleinert:
shipporimincho-700-latin.woff2, shipporimincho-800-latin.woff2, Lizenz shipporimincho-OFL.txt.

SIL Open Font License 1.1; per-family license files included.
No browser requests to Google Fonts.

Fraunces (variabel, wght 300–400, opsz 9–144, normal und kursiv; nur latin) und Instrument Serif (400, normal und kursiv;
nur latin) – Profilseiten-Designs „Aurum“, „Horizon“ (Fraunces) und „Atelier“ (Instrument Serif), look.layout in
card-look.css. Quelle (2026-12-09): github.com/google/fonts, ofl/fraunces (Fraunces[SOFT,WONK,opsz,wght].ttf und
Fraunces-Italic[…].ttf, mit fonttools varLib.instancer auf SOFT=0, WONK=0, wght 300–400 festgelegt) und
ofl/instrumentserif (InstrumentSerif-Regular.ttf, InstrumentSerif-Italic.ttf), mit pyftsubset auf den latin-Bereich
verkleinert: fraunces-latin.woff2, fraunces-italic-latin.woff2, instrumentserif-latin.woff2,
instrumentserif-italic-latin.woff2, Lizenzen fraunces-OFL.txt, instrumentserif-OFL.txt. Eigene Familiennamen „Lk …“
(card-look.css), damit andere Stylesheets sie nie anfordern.
