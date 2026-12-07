# Profil-Designs – UX-Vorgabe (Shop, Anprobieren, Ausrüsten)

Stand 07.12.2026. Entscheidungen des Orchestrators zu offenen Fragen stehen unter „Entscheidungen“.

## Entscheidungen
- Keine Einzelpreise. Alles im Gestaltungspaket (Kauf, Gutschein, Admin; nicht Plus). Kauf/Gutschein-Ablauf aus look-editor.js wiederverwenden (lk-pack, lk-voucher, xy-pack-buy, Stripe-Rückkehr).
- Keine öffentliche Galerie für Nicht-Angemeldete in V1.
- Name „Profil-Designs“.
- Speichern braucht eine Karte (save_my_card_look wirft XYNTAL_LOOK:no_card). Ohne Karte: Anprobe geht, Anlegen-Button ersetzt durch Hinweis „Leg zuerst deine Xyntal-Karte an.“ + Link nach #karte.
- xyntal.com/name: „Aussehen deiner Seite“ (Schrift, Namens-Effekt) hat Vorrang; Profil-Designs liefern Rahmen, Deko, Banner, Effekt, Theme-Farben nur, wo die Seite keine eigenen setzt.
- „Ohne Bewegung“ wird als look-Schlüssel `still: true` gespeichert (frei, kein Paket nötig) und von XyntalCosmetics.apply respektiert.

## 1. Ort
Neuer Reiter im Profil „Profil-Designs“, Hash `#designs`, in der Seitenleiste unter „Dein Auftritt“ direkt nach „Xyntal-Karte“ (gleicher role="tab"-Button). Galerie, Anprobe, Ausrüsten auf dieser einen Seite.
Einstiege: Seitenleiste; Übersicht-Kachel (pov-tile) „Profil-Designs“ – „Rahmen, Avatar-Deko und Namensschild für Karte, Chat und Mitgliederliste.“; in „Aussehen deiner Seite“ eine Zeile „Rahmen, Avatar-Dekos und Namensschilder findest du unter [Profil-Designs].“; Paket-Box-Text ergänzen (siehe 6).
Nicht angemeldet: wie heute bei /profil, danach zurück nach #designs.

## 2. Galerie (von oben nach unten)
1. h1 „Profil-Designs“
2. hint: „Rahmen, Avatar-Dekos, Namensschilder und Effekte für dein Profilbild, deine Karte, den Chat und die Mitgliederliste. Reichweite und Funktionen bleiben für alle gleich.“
3. Paket-Box: ohne Paket die vorhandene lk-pack-Box (Kauf-Button mit Preis, lk-voucher). Mit Paket: „✓ Gestaltungspaket aktiv – alle Designs sind freigeschaltet.“
4. „Dein Design“ (Abschnitt 4)
5. h2 „Pakete“, Gruppen h3 „Farbe“ (Aurora, Nordlicht, Neon City, Glut) und „Noir · Schwarz-weiße Tusche“ (X-Siegel, Mondsichel, Rabenschwinge, Dornenrose) mit hint „Handgezeichnet in Schwarz-Weiß. Wirkt ruhig und edel – mit „Ohne Bewegung“ auch ganz zurückhaltend.“ Ohne Paket über den Paketen: „Alle Designs sind im Gestaltungspaket. Anprobieren ist frei.“
6. h2 „Einzelteile“: Filter-Chips (Buttons, aria-pressed, Optik xb-seg): Alle, Avatar-Dekos, Rahmen, Namensschilder, Effekte, Nachrichten, Banner, Themes; auf 390 px horizontal scrollbar. Raster 2 / 3 (≥600) / 4 (≥960) Spalten.

Paket-Kachel (button, 4:3): statische Vorschau – hinten rechts Mini-Karte mit Rahmen+Theme (+6°), vorne links eigener Avatar mit Deko (−4°), unten Namensschild mit eigenem Vornamen (−3°; Farb-Pakete haben kein Namensschild → Banner-Streifen). Darunter Name · „{n} Teile“. Status: ohne Paket Schloss + „Im Gestaltungspaket“; komplett angelegt „✓ Angelegt“; sonst nichts. Klick probiert das ganze Paket an.
Teil-Kachel (button, 1:1): Vorschau je Typ (Deko am Avatar, Rahmen an leerer Mini-Karte, Namensschild-Leiste mit Vornamen, Effekt als Endbild auf Kartensilhouette, Sprechblase „Hey!“, Banner-Streifen, Mini-Karte in Theme-Farben). Name ohne Präfix, Unterzeile „aus {Paket}“. Klick probiert an; in Anprobe: Akzentrand + Label „Anprobe“, aria-pressed=true. Alle Vorschauen statisch.

## 3. Anprobieren
Vorschau = gespeichertes Design + Anprobe. Kachel-Klick ersetzt den passenden Slot; Paket-Klick setzt alle Slots des Pakets. Gespeichert erst mit „Anlegen“.
Bühne (aria-label „Vorschau mit deinem Profil“), vier Flächen mit echten Daten: Karte; Namensschild (Zeile wie Mitgliederliste, Avatar 32 px); Chat (fremde Nachricht links ungestaltet „Hast du diese Woche Zeit für einen Call?“, eigene rechts mit Nachrichten-Design „Klar – Donnerstag um 10?“); Profil-Kopf. Über jeder Fläche: Bereichsname + select „Rahmen hier“ (zugängliches Label „Rahmen für {Bereich}“): „Wie überall ({Standard-Rahmen}|keiner)“, „Ohne Rahmen“, alle Rahmen alphabetisch. Chat-Select deaktiviert, wenn Nachrichten-Design gesetzt: „Dein Nachrichten-Design bringt schon einen Rahmen mit.“
Paket in Anprobe: Kopf „Paket {Name} · {n} Teile“ + Checkboxen je Teil (alle an); Abhaken nimmt Teil raus.
Aktionsleiste (nur bei Änderungen): „Anprobe · {n} Änderungen“ (1: „1 Änderung“); Hauptaktion „Anlegen“ / „Paket komplett anlegen“ / „Auswahl anlegen“ / ohne Paket „Freischalten und anlegen“; btn-ghost „Verwerfen“ (ohne Rückfrage).
Layout ≥960 px: zwei Spalten, rechts Bühne sticky mit Aktionsleiste. <960 px: Kachel-Klick öffnet Bühne als Vollbild-Sheet (role=dialog, aria-modal, Kopf „Anprobe“, × mit aria-label „Anprobe schließen“, Safe-Area); Schließen behält Anprobe; dann schmale Leiste unten „Anprobe · {n} Änderungen“ + „Ansehen“. Anprobe bleibt beim Reiterwechsel, nicht beim Neuladen (außer Stripe-Rückkehr).

## 4. „Dein Design“
card-form, h2 „Dein Design“, 7 Zeilen: Avatar-Deko, Rahmen (= Standard-Rahmen), Namensschild, Effekt, Nachrichten-Design, Banner, Theme. Je Zeile: 40-px-Vorschau, Slot-Name, Wert oder „Keins“, ggf. Label „Anprobe“, text-link „Ändern“ (Filter setzen, Fokus auf erste Kachel), „Entfernen“ (nur wenn gesetzt).
Darunter: details „Rahmen je Bereich“ mit 6 Selects (Karte, Profil, Namensschild, Nachrichten, Banner, Öffentliche Seite), synchron mit Bühne; Checkbox „Ohne Bewegung“ + hint „Deine Designs bleiben überall stehen – keine Animationen, Effekte nur als ruhiges Bild. Wirkt zurückhaltender.“ (frei); text-link „Alle Designs entfernen“. Alles geht in die Anprobe, ein Speicherweg. Nur Entfernen/Ohne Bewegung → auch ohne Paket „Anlegen“.
Leer: „Noch nichts angelegt. Tippe unten auf ein Paket oder Teil, um es an deinem Profil anzuprobieren.“

## 5. Zustände
- Ohne Paket: „Freischalten und anlegen“ öffnet Dialog „Gestaltungspaket freischalten“: „Du hast {n} Designs anprobiert. Mit dem Gestaltungspaket legst du sie an – und alle anderen Designs sind auch dabei.“ + lk-pack-Box (Kaufen · {Preis}, Gutschein) + btn-ghost „Weiter anprobieren“.
- Gutschein ok: Dialog zu, sofort anlegen, „Gutschein eingelöst – dein Design ist angelegt ✓“. Fehler wie look-editor.js.
- Kauf: Anprobe in sessionStorage, returnTo /profil#designs. Rückkehr success: Anprobe wieder da, „Danke! Das Gestaltungspaket wird gleich freigeschaltet. Deine Anprobe ist noch da – tippe in einer Minute auf „Anlegen“.“ cancel: „Bezahlung abgebrochen – es wurde nichts berechnet. Deine Anprobe ist noch da.“
- Noch nicht freigeschaltet beim Anlegen: „Das Gestaltungspaket ist noch nicht freigeschaltet. Versuch es in einer Minute noch einmal.“
- Angelegt, aber Paket nicht (mehr) aktiv: Zeile „Nicht freigeschaltet – andere sehen es nicht“, Entfernen möglich.
- Keine Karte: siehe Entscheidungen.
- Langer Name: Namensschild/Chat einzeilig mit Ellipse, Karte max. 2 Zeilen; voller Name im title.
- Laden: 4 Paket- + 8 Teil-Skelette, „Designs werden geladen …“. Fehler: „Die Designs konnten nicht geladen werden. Prüf deine Verbindung und versuch es noch einmal.“ + „Erneut laden“.
- Bild fehlt: „Vorschau nicht verfügbar“, Anprobe bleibt möglich. Teil gibt es nicht mehr: „Dieses Design gibt es nicht mehr.“ + Entfernen.
- Speicherfehler: „Dein Design konnte nicht angelegt werden. Deine Anprobe bleibt erhalten – versuch es gleich noch einmal.“ Paket nötig (Server): „Designs gehören zum Gestaltungspaket. Kauf es oder löse einen Gutschein ein.“ Offline: „Keine Verbindung. Deine Anprobe bleibt erhalten – versuch es noch einmal, sobald du online bist.“
- Erfolg: „Dein Design ist angelegt ✓“ bzw. „{Paket} ist angelegt ✓“.
Alle Meldungen über mk-status (role=status, aria-live=polite).

## 6. Texte & Barrierefreiheit
Paket-Box-Text (look-editor.js und profile-builder.js): „Alle Schriften, Effekte, Formen und Mauszeiger, eigene Musik, alle Profil-Designs und die Premium-Designs im Baukasten. Einmal zahlen, für immer behalten.“ Aktiv: „Gestaltungspaket aktiv: alle Schriften, Effekte, Formen, Mauszeiger, eigene Musik und Profil-Designs.“
Alle neuen Texte in i18n-en.js („Gestaltungspaket“ = „Style pack“, „Profil-Designs“ = „Profile designs“).
aria-labels: Paket-Kachel „{Name}, Paket mit {n} Teilen, im Gestaltungspaket – anprobieren“ (mit Paket „…, angelegt“); Teil „{Paket} – {Teil}, im Gestaltungspaket – anprobieren“. Vorschaugrafiken aria-hidden; Live-Region sagt „{Teil} anprobiert“ / „Paket {Name} anprobiert“. Fokus-Ring sichtbar; Sheet/Dialog: Fokus auf Überschrift, Esc schließt, Fokusfalle, Rückkehr auf Auslöser. Touch-Ziele ≥ 44 px. prefers-reduced-motion und „Ohne Bewegung“: keine Animationen. Kontrast ≥ 4,5:1.
Listen (Mitglieder, Suche): Designs immer statisch, ohne Effekt; höchstens ein laufender Effekt sichtbar.
