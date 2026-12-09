# Design-Pakete: Bestand, Fehlerliste, Ebenen (Stand 09.12.2026)

## Bestand (Engine `public/cosmetics.js`, 112 Teile, gleich mit `public.cosmetic_items`)

| Paket | Teile | Status ab Migration 20270108120000 |
|---|---|---|
| Noir: Rabenschwinge, Dornenrose, Mondsichel, X-Siegel | je Avatar-Deko, Rahmen, Namensschild, Profil-Effekt, Nachrichten-Stil | nur Admins |
| Bild-Banner (`banner.bilder`) | 3 Banner | nur Admins |
| Aurora, Nordlicht, Neon City, Glut, Schiefer, Papier, Goldader, Tiefsee (`pack.*`) | je Avatar-Deko, Rahmen, Profil-Effekt, Banner, Farbwelt | nur Admins |
| Kirschblüte (`pack.kirschbluete`) | 5 Avatar-Dekos, 7 Rahmen, Profil-Effekt, Banner, Farbwelt | nur Admins |
| Code-Teile ohne Paket (`code.*`) | 5 Rahmen, 3 Effekte, 2 Avatar-Dekos | nur Admins |
| **Neu:** Kollektionen Mitternacht, Dämmerung, Jade, Frost (`kol.*`) | je Farbwelt, Banner, Rahmen, Avatar-Deko, Profil-Effekt, Namensschild | live |

Look-Optionen aus `card-look.js` (Schriften, Text-Effekte, Seiten-Ebenen, Mauszeiger, Seitenaufbau) sind im Store als Artikel aufgeführt
(`look.<schlüssel>.<wert>`, frei oder im Gestaltungspaket). Sie haben keinen Status, weil sie es vorher auch nicht hatten.

## Ebenen (von unten nach oben, `--cx-z-*` in `cosmetics.css`)

Hintergrund (Farbwelt) → Banner (`-1`) → Karte (Inhalt) → Schrift → Rahmen außen (`3`) → Avatar-Rahmen/Deko (`4`) → Effekte (`5`) → Dekoration (Namensschild, Nachrichten-Stil: außerhalb der Karte, in Listen/Chats).
Jede Ebene hat genau einen Platz (Slot). „Keins“ leert die Ebene. Rahmen-Deko liegt immer außen (Regel nico 08.12.).

## Fehlerliste und Stand

| # | Fehler | Stand |
|---|---|---|
| 1 | Avatar-Deko lag in manchen Kombinationen über dem Namen | behoben (7b7b674), Matrix prüft es |
| 2 | Rahmen-Ornamente ragten in den Inhalt statt in den Streifen | behoben (7b7b674) |
| 3 | Deko verrutschte in verkleinerten Karten (Mitgliederliste, Vorschau) | behoben (7b7b674) |
| 4 | Manche Rahmen machten die Seite am Handy breiter (waagerechtes Scrollen) | behoben (7b7b674) |
| 5 | Keine feste Stapel-Reihenfolge: z-index je Paket verschieden | behoben, Ebenen-Stufen `--cx-z-*` (f69a33e) |
| 6 | Alte Galerie (`designs-shop.js`) ohne Vorschau aller Ebenen, ohne Anwenden/Zurücksetzen, ohne ESC/Fokusfalle | ersetzt durch `design-overlay.js` |
| 7 | Nicht freigegebene Teile waren nur im Browser versteckt; die Datenbank nahm jede ID an | behoben: `card_look_clean` prüft `cosmetic_visible()` (Migration, noch nicht eingespielt) |
| 8 | Bereits angelegte, jetzt gesperrte Teile wären beim nächsten Speichern verloren gegangen | behoben: `save_my_card_look` behält sie, bis die Ebene geändert wird; Anzeige fällt auf Standard zurück |
| 9 | `tests/site-header.cjs` schlug für Testseiten ohne Kopfzeile fehl | behoben (NO_HEADER ergänzt) |
| 10 | Wunsch-Links „store“ und „shop“ wären vergeben worden | gesperrt in `reject_page_handles` |

Prüfung aller Kombinationen: `public/cosmetics-matrix.html` + `tests/cosmetics-matrix.cjs` (437 Karten, Überlappung, Ausbruch, Breite).
