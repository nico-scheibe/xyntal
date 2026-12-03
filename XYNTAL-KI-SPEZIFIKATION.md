# Xyntal KI auf der Website – Spezifikation

Stand: 03.12.2026. Gilt für den Assistenten „Xyntal KI“ unten rechts auf jeder Seite von xyntal.com / xyntal.de
(`public/site-chat.js`, `public/site-chat.css`, 3D-Marke in `public/xyntal-core.js`) und für denselben Assistenten
im Discord-Server Xchange. Die Kennungen (A9, B7, C2, D11 …) stehen auch als Kommentare im Code.

Server-Seite: `xyntal-app-windows/server/src/site/chatRoutes.ts` (App-Server, `api.xyntal.de`).

---

## A. Was der Assistent ist

1. **Aufgabe:** Fragen zu Xyntal beantworten (was es ist, Matching, Beta, Tarife und Preise, App, Xchange),
   einen passenden Tarif empfehlen und bei Problemen zum Support führen. Er kennt **keine Kontodaten** und
   sagt das auch so. Er erfindet keine Funktionen, Preise oder Personen.
2. **Wissen:** Kommt vom App-Server – aus dem echten Tarifkatalog (`billing/routes.ts`) und festen Fakten im
   System-Prompt, nicht aus dem Gedächtnis des Modells. Website und Discord haben denselben Wissensstand.
3. **Tarif-Empfehlung:** Der Server entscheidet sie nach einer festen Regel (`recommendPlan`) aus dem Bedarf,
   den das Modell erkennt, nicht das Modell selbst. Die Antwort trägt dann `plan` (z. B. `"Pro"`), die Website
   zeigt dazu eine Tarif-Karte. Ihre Kurzbeschreibung kommt aus `GET /billing/plans` (Feld `blurb`, bei Free
   zusätzlich die Starthilfe aus `limits`), ersatzweise aus `PLAN_LINE` in `site-chat.js`.
4. **Ohne Konto:** `POST /site/chat` braucht keine Anmeldung. Auch angemeldete Besucher bekommen keinen Zugriff
   auf ihr Konto über diesen Chat; dafür gibt es die KI in der App.
5. **Probleme melden:** Klingt eine Nachricht nach einem Problem („geht nicht“, „Fehler“, „Ticket“ …) oder wird der
   Vorschlag „Support-Ticket erstellen“ gewählt, öffnet sich statt einer KI-Antwort das Ticket-Fenster.
   Angemeldet entsteht ein Support-Ticket auf dem App-Server (`/support/tickets`, über `app-api.js`),
   ohne Anmeldung eine vorbereitete E-Mail an admin@xyntal.com. Tickets gehen nie an die KI.
6. **KI-Label:** Antworten stehen im Fenster „Xyntal KI · KI-Assistent · Beta“ – das ganze Fenster ist als KI
   gekennzeichnet.
7. **Barrierefreiheit:** Dialog mit Beschriftung, Statuszeile für Bildschirmleser (B18), Tastaturbedienung (B2, B14),
   reduzierte Bewegung schaltet die 3D-Marke und Animationen ab.
8. **Einbettung:** In Iframes und im Admin-Bereich erscheint der Assistent nicht.
9. **Sprache der Oberfläche (A9):** Wechselt ohne Neuladen. Die Antwortsprache wählt der Server aus
   `Accept-Language` bzw. der Sprache der Frage. Deutsch immer mit „du“.
10. **Spracheingabe (A10):** Erkannter Text landet im Eingabefeld zum Prüfen und wird nie automatisch gesendet.

## B. Bedienung

- **B2** Enter sendet, Umschalt+Enter macht eine neue Zeile.
- **B3** Senden ist aus bei leerem Feld, während einer Antwort und während einer Wartezeit.
- **B4** Eine Frage nach der anderen: Solange eine Antwort läuft, geht keine zweite raus.
- **B5** Zähler: höchstens 800 Zeichen pro Nachricht inklusive Anhang (Grenze des Servers); ab 75 % sichtbar.
- **B6** „Stopp“ während der Antwort bricht den Abruf ab (`AbortController`). Beim Streaming schließt das die
  Verbindung, der Server bricht den Aufruf beim Anbieter ab. Was schon da war, bleibt mit „abgebrochen“ stehen.
- **B7** **Streaming:** Die Website fragt mit `Accept: text/event-stream, application/json`. Antwortet der Server mit
  `text/event-stream`, erscheint der Text, während er entsteht:
  - `event: delta` – `{"text":"…"}` wird angehängt,
  - `event: done` – `{"reply":"…","plan":"Pro"|null}` ist die endgültige Antwort (ersetzt das Gesammelte),
  - `event: error` – `{"code":"…","message":"…"}` bricht ab; die halbe Antwort wird verworfen, eine Fehlerblase erscheint.
  Antwortet der Server mit JSON (`{data:{reply,plan}}`, ältere Server), wird der Text sofort ganz gezeigt.
  Die Zeitgrenze (30 s) gilt für Stille: jedes Stück verlängert sie.
- **B9** Neu generieren hängt eine weitere Fassung an die letzte Antwort; mit ‹ › blättert man zwischen Fassungen.
- **B10** Eine eigene Frage bearbeiten: alles danach fällt weg, die Antwort wird neu geholt.
- **B12** Vorschläge zum Start (Was ist Xyntal? / Matching / Beta / Support-Ticket).
- **B14** Esc schließt der Reihe nach: Ticket-Fenster, Bearbeiten, Rückfrage, laufende Antwort, Fenster.
- **B15** Anhang: nur kurze Textdateien (.txt, .md, .csv, .json); Bilder, PDFs und Präsentationen nur in der App.
- **B16** Spracheingabe über die Web Speech API des Browsers (wo vorhanden).
- **B17** Vorlesen über die Sprachausgabe des Browsers; die Sprache wird grob aus dem Text erkannt.
- **B18** Wichtige Zustände („denkt nach“, „abgebrochen“, Fehler) werden über eine eigene Statuszeile angesagt.

## C. Fehler und Grenzen

- **C1** Keine Verbindung: Die Frage kommt zurück ins Eingabefeld, der Verlauf bleibt ohne sie.
- **C2** Netzwerkfehler oder 5xx vor dem Start werden einmal automatisch wiederholt.
- **C3** Kurze Wartezeit (zu viele Fragen pro Minute): Countdown in der Fehlerblase, Senden ist so lange aus.
- **C8** Fehlerblasen gehen nie an den Server zurück.
- **Fehlerarten** (`site-chat.js`, `ERR`): `offline`, `down`, `rate`, `daily`, `busy`, `blocked`. 429-Antworten tragen
  bei neueren Servern `error.scope`:
  | scope | Bedeutung | Anzeige |
  |---|---|---|
  | `ip_minute` | zu viele Fragen pro Minute von dieser Adresse | Countdown (`retry-after`), dann weiter |
  | `ip_day` | Tageslimit dieser Adresse erreicht | „Für heute sind alle Fragen aufgebraucht …“ |
  | `global_day` | Tagesdeckel des ganzen Assistenten erreicht | „Der Assistent hat heute so viel zu tun …“ |
  | `bot_day` | Tagestopf des Discord-Bots erreicht (nur Discord) | wie `global_day` |
  Ohne `scope` (ältere Server) gilt wie bisher: Meldung mit „daily/today“ → Tageslimit, sonst Countdown.

## D. Datenschutz und Sicherheit

- **Was an den Server geht:** die letzten 12 Nachrichten des Gesprächs (Fragen und Antworten, je höchstens
  800 Zeichen, ohne Fehlerblasen), die UI-Sprache (`Accept-Language`). Sonst nichts – kein Konto, keine
  Cookies, keine Seitenadresse, kein Name.
- **Wo es hingeht:** an den App-Server (`api.xyntal.de`), von dort an den eingestellten KI-Anbieter
  (Anthropic oder OpenAI, siehe `server/src/ai/provider.ts`). Der App-Server speichert den Gesprächstext nicht;
  er bucht nur Nutzung und Kosten (Tokens, Modell, Funktion `site.chat`, ohne Konto) für die Admin-Übersicht.
- **Was im Browser bleibt:** der Verlauf in `sessionStorage` dieses Tabs (Schlüssel `xyntal-site-chat-v2`,
  höchstens 300 Einträge). Er verschwindet, wenn der Tab zu ist, und lässt sich mit „Gespräch löschen“
  sofort leeren (**D12**, mit Rückfrage).
- **D11** Sieht eine Nachricht nach persönlichen Daten aus (E-Mail, IBAN, Telefonnummer, Passwort), fragt die Seite
  vor dem Senden nach.
- **D14** Links in Antworten: nur echte Seiten der Website, die Support-Adresse und der App Store; alles andere
  wird zu Text. Alles wird escaped, HTML aus Antworten wird nie ausgeführt.
- **Grenzen pro IP (Server, `config.siteChat`):** 8 Fragen pro Minute (`SITE_CHAT_PER_MINUTE`), 40 pro Tag
  (`SITE_CHAT_PER_IP_PER_DAY`), dazu ein Tagesdeckel für alle zusammen (`SITE_CHAT_PER_DAY`, Standard 1500).
  Die Tageszähler liegen im Speicher des Servers und beginnen nach einem Neustart von vorn.

## L. Feedback

- Unter jeder Antwort: Daumen hoch / runter; bei „runter“ optional ein Grund (Falsch / Unklar / Nicht hilfreich).
- Die Bewertung geht **anonym** an `POST /site/chat/feedback` mit
  `{"rating":"up"|"down","reason":"wrong"|"unclear"|"not_helpful"(optional),"surface":"web"}` – ohne
  Nachrichtentext, ohne Konto, ohne IP. Nebenbei und ohne zu warten; scheitert es, merkt niemand etwas.
- Wird „runter“ gedrückt und kein Grund gewählt, geht die Bewertung beim nächsten Schritt ohne Grund raus.
- Im Browser merkt sich der Verlauf die Anzeige (`fb`, `fbReason`) in `sessionStorage`, damit die Daumen nach dem
  Neuzeichnen stimmen; dieselbe Bewertung wird nicht doppelt gesendet.
- Grenze des Servers: 20 Bewertungen pro Minute und IP.

## Discord (Xchange)

- Derselbe Assistent antwortet im Discord-Server Xchange über den Bot „Xyntal Guard“
  (`xyntal-app-windows/discord-bot/src/features/assistant`). Der Bot schickt Fragen mit `surface: "discord"` an
  `POST /site/chat`, dazu `direct` (der Bot wurde angesprochen) und optional Wissen über den Server
  (Kanal-Guides, Regeln).
- Der Bot authentisiert sich mit einem gemeinsamen Schlüssel (`x-site-chat-key`) und bekommt dann einen eigenen
  Tagestopf (`SITE_CHAT_BOT_PER_DAY`) statt des Limits pro IP.
- In Discord antwortet der Server immer als JSON (kein Streaming). Liest der Bot nur mit und die Nachricht ist keine
  Frage zu Xyntal, antwortet der Server mit `skip: true`, und der Bot schweigt. Links auf Seiten werden zu vollen
  Adressen (`https://xyntal.com/…`).
- Der Bot schickt nur den Nachrichtentext: Erwähnungen, E-Mail-Adressen und Telefonnummern entfernt er vorher, soweit
  er sie erkennt; Namen und IDs von Mitgliedern, Kanälen und Servern gehen nicht mit. Der Assistent ist pro Server
  aus, bis das Team ihn im Panel einschaltet und bestätigt, was weitergegeben wird.
- Nutzung wird als Funktion `discord.assistant` gebucht (`charged_to = 'discord'`).

## Was der Website-Assistent nicht kann

- Nichts im Konto lesen oder ändern, nichts buchen, nichts löschen.
- Keine Bilder, PDFs oder langen Dateien lesen (das geht in der App).
- Keine Personen auf Xyntal suchen oder vorstellen.
