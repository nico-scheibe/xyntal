# Xyntal – Website

Website von Xyntal – der Plattform, auf der Entwickler, Designer, Gründer und alle, die etwas aufbauen wollen, ihr Team finden und gemeinsam Projekte starten. Mit Mitgliederprofilen, Projekten mit offenen Rollen, Community, Newsletter und Treffen.
Daten und Login laufen über **Supabase** (Projekt „Xyntal“, Organisation „noxi“).

## Lokal ansehen

```sh
python3 server.py
```

Dann http://localhost:4173 öffnen. Der Server liefert nur die Dateien aus `public/` aus.

## Aufbau

| Datei / Ordner | Inhalt |
|---|---|
| `public/` | Die komplette Website (HTML, CSS, JS) – das ist alles, was online muss |
| `public/config.js` | Supabase-Adresse und öffentlicher Schlüssel |
| `public/front.css` | Startseite: dunkles Grau (#1C1C1C), Off-White (#ECEAE4), Serifen-Überschriften (Source Serif 4), Text in IBM Plex Sans, Mono für Kapitelnummern und Labels, Blau (#4C8DFF) als einzige Signalfarbe. Einstieg mit Status-Zeile und drei erfundenen Mitgliedern als echte Xyntal-Karten (gefächert, `xcard.js`/`xcard.css`/`banners.css`, Porträts aus der App-Demo verkleinert in `public/samples/`; Klick holt die nächste nach vorn, sonst wechselt der Fächer alle sechs Sekunden), „Wen du hier findest“ (drei Spalten mit Linien), Zitat, nummerierte Fragen und Antworten, Zugang, Newsletter. Keine Verläufe, kein Glas; Einblenden beim Laden und Scrollen (`.reveal`, landing.js), bei `prefers-reduced-motion` ohne Bewegung |
| `public/ueber-uns.html`, `public/ueber-uns.css` | Über uns (`/ueber-uns`): Problem, Ansatz, Bedingungen, Firmen, App, Stand, Zugang, Kontakt, Newsletter – schmale Textspalte, Abschnitte mit Mono-Labels. Die frühere Adresse `/brief` (und `/en/brief`) leitet dauerhaft hierher (`MOVED_PAGES` in `hosting/daki/server.cjs` und `server.py`) |
| `public/entwickler.html`, `public/designer.html`, `public/gruender.html`, `public/blog.html`, `public/mitgruender-finden-leitfaden.html`, `public/technischen-mitgruender-finden.html`, `public/mitgruender-vereinbarung-klaeren.html`, `public/ratgeber.css` | Zielgruppen-Seiten und Blog: je eine Seite für Gründer:innen, Entwickler:innen und Designer:innen (Bedingungen, Karte, Claude/MCP, Warteliste, eigene Domain, Fragen mit `FAQPage`), Blog-Übersicht `/blog` (`Blog`-JSON-LD) und drei Artikel (`BlogPosting`). Gleicher Aufbau wie Über uns (`ueber-uns.css` + `ratgeber.css`), alle in `EN_PAGES` (englisch über `i18n-en.js`, Abschnitt „Zielgruppen-Seiten“), in der Sitemap, der Suche und in der Fußzeile (Plattform: Blog, Angebot: drei Zielgruppen). Die Namen `entwickler`, `designer`, `gruender`, `blog` sind als Wunsch-Link gesperrt (`20261226120000_seiten_zielgruppen_blog.sql`); Artikel-Adressen sind bewusst länger als 20 Zeichen. Test: `tests/english-pages.cjs` |
| `public/cosmos.css`, `public/backdrop.css`, `public/site-header.css`, `public/site-footer.css` | Gemeinsame Ebene der Unterseiten, Hintergrund, Kopf- und Fußzeile – dasselbe Grau, dieselben Schriften wie die Startseite |
| `public/winter.css` | Weihnachtszeit (1.12.–6.1.): alle Seiten in Winterblau wie die Startseite. Die Klasse `html.xmas-night` setzt `session-share.js` vor dem ersten Zeichnen (`?xmas=0` schaltet ab, `?xmas=1` erzwingt); geladen direkt nach `site-header.css` |
| `tools/site-header.html`, `tools/site-header.cjs` | Gemeinsame Kopfzeile aller Seiten (Startseite und Unterseiten): Die Vorlage ist die einzige Quelle für Logo, Menüpunkte und „Konto anlegen“. Nach einer Änderung `node tools/site-header.cjs` laufen lassen, das schreibt sie in jede Seite mit `<header class="nav">` und markiert die eigene Seite (`aria-current`). Neue Seite: `<header class="nav"></header>` einsetzen und `site-header.css`, `site-search.css`, `i18n.js`, `site-search.js`, `account-menu.js` laden. Test: `tests/site-header.cjs` |
| `public/landing.js` | Startseite: Newsletter-Formular (Brevo), Einladungslink; die Swipe-Demo läuft nur noch auf Seiten mit `[data-demo]` |
| `public/link-icons.js`, `public/link-editor.js`, `public/linkpage.css` | Linktree-Seite: Symbole und Erkennung aus der Adresse (`link-icons.js`), Editor im Bereich „Deine Links“ von `/meine-karte` (anlegen, ordnen, ausblenden, speichern; `link-editor.js`), Aussehen der Link-Schaltflächen und des Editors (`linkpage.css`). `u.js` zeigt die Links einspaltig unter der Karte und zählt Klicks; ohne eigene Links erscheinen LinkedIn, Instagram und Website aus dem Profil |
| `public/card-extras.js`, `public/card-extras.css` | Eigene Angaben auf der Karte: eigene Felder (bis 6, Titel optional), Socials als Symbole (bis 8), eigene Bezeichnung statt Bereich und „Sucht“ in eigenen Worten (die Auswahl bleibt fürs Matching). Prüfung wie in der Datenbank (`clean`, `url`), Reihenfolge über `design.order`/`design.off` mit den Schlüsseln `socials` und `f_…` (`layout`). Gezeichnet von `xcard.js`, `card-builder.js` (Vorschau, Feed-Bild) und `card-story.js`; auf `/meine-karte` per Drag & Drop in den Listen und direkt auf der Vorschau sortierbar (Maus), Tastatur über die Griffe. Test: `tests/card-extras.cjs` |
| `public/vorlagen.html`, `public/vorlagen.css`, `public/pages/vorlagen.js`, `public/card-bg.js`, `public/card-bg.css` | Vorlagen-Galerie `/vorlagen` (oben ein 3D-Dreh-Karussell mit 14 Plätzen aus einem Vorrat von bis zu 100 Vorlagen, hinten werden beim Drehen neue nachgelegt: ziehen, Pfeiltasten, Antippen öffnet die vordere; darunter Suche, Filter Quelle/Zugang/Stichwort, Sortierung, Likes) und Seite `/vorlagen/<slug>` (Vorschau mit der eigenen Karte, ganz oder nur Teile übernehmen, Link kopieren, melden). Eigene Karte als Vorlage teilen, „Deine Vorlagen“, Admin-Liste gemeldeter Vorlagen. `card-bg.js` zeichnet die 16 animierten Kartenhintergründe (`design.bg`) in `xcard.js`, `card-builder.js` und `card-story.js`; gesperrte Hintergründe zeigen ein Schloss mit der nötigen Stufe. Route `/vorlagen/<slug>` in `server.py` und `hosting/daki/server.cjs`. Braucht `20261218120000_karten_vorlagen.sql`. Test: `tests/vorlagen.cjs` |
| `public/card-story.js` | Story-Bild für Instagram: Knopf „Für Instagram-Story“ neben „Teilen“ auf der eigenen Seite `xyntal.com/name` (`u.js`) und auf `/meine-karte` (`meine-karte.js`). Zeichnet die Karte (wie `xcard.js`/`xcard.css`, Banner über `XyntalBanners.paint` aus `banners.js`) als PNG 1080 × 1920 auf #1C1C1C, darunter `xyntal.com/name` (Source Serif 4, Feld für den Link-Sticker) und `@xyntal` in #4C8DFF; oben 250 px und unten 340 px bleiben für Instagram frei. Profilbild und Banner kommen aus den privaten Buckets per `fetch` mit CORS als Blob (Video: nur die ersten 12 MB per Range), gezeichnet wird bei GIF und Video das erste Bild, sonst Initiale bzw. Farbverlauf. Das Bild wird nach dem Laden vorbereitet; am Handy öffnet ein Tippen sofort `navigator.share({ files })`, sonst Download. Läuft das Tippen doch ab (`NotAllowedError`), zeigt der Knopf „Story-Bild teilen“ und das nächste Tippen teilt. Test: `tests/card-story.cjs` (Testbilder in `tests/fixtures/card-story/`) |
| `public/xmas-gifts.js`, `public/xmas-gifts.css` | Weihnachtsgeschenke auf der Startseite: Ein Geschenk pro Konto, der Server würfelt 10, 15, 20 oder 25 % auf die ersten 3 Monate eines neuen Monatsabos (bis 24.12.2026, 23:59 Uhr Berlin). Nachgeladen von `xmas.js` (Schalter `LOAD_GIFTS_SCRIPT`), fragt beim Laden `get_my_xmas_gift` und öffnet mit `claim_xmas_gift`; Karten über `XyntalXmas.openCard` (nur Text). Eigenes Geschenk bleibt offen (`is-mine`), die anderen blass (`is-other`), Hinweis „Ein Geschenk pro Konto“. Test: `tests/xmas-gifts.cjs` |
| `public/xmas-gift-banner.js` | Hinweis „Dein Weihnachtsgeschenk: X % Rabatt …“ über den Tarifen auf `/preise` (auch `/en/preise`) und `/tarif`, nur bei geöffnetem Geschenk, laufender Aktion und ohne bezahlten Tarif. Test: `tests/xmas-gifts.cjs` |
| `supabase/schema.sql` | Datenbank: Tabellen, Zugriffsregeln, Funktionen (bereits ausgeführt) |
| `supabase/002_login_methods.sql` | Ergänzung für Google/Apple/LinkedIn/Handy-Login (bereits ausgeführt) |
| `supabase/003_community.sql` | Community: Feed, Kommentare, Likes, Börse, Direktnachrichten (bereits ausgeführt) |
| `supabase/004_notifications.sql` | Benachrichtigungen mit RLS und Triggern; nach 003 im SQL Editor ausführen |
| `supabase/005_profile_avatars.sql` | Privater Profilbild-Speicher und Sichtbarkeitsregeln; am 20.10.2026 ausgeführt |
| `supabase/006_events.sql` | Mehrere Treffen, private Zusagen und RPCs; am 20.10.2026 ausgeführt |
| `supabase/007_newsletter_double_opt_in.sql` | Anmeldung schreibt nicht mehr direkt in den Newsletter; **noch auszuführen** (siehe `UEBERGABE-NEWSLETTER.md`) |
| `supabase/008_listing_likes.sql` | Reaktionen auf Börsen-Einträge |
| `supabase/009_projects.sql` | Projekte mit offenen Rollen und „Ich wäre dabei“-Meldungen; **noch auszuführen** |
| `supabase/011_waitlist_cards.sql` | Xyntal-Karten von der Warteliste, nur für Admins lesbar; ausgeführt am 25.10.2026 |
| `supabase/012_waitlist_cards_more.sql` | Karten: Stadt, Arbeitsweise, Erfahrung, Link (Foto und Gestaltung bleiben im Browser) |
| `supabase/013_waitlist_perks.sql` | Wunsch-Link (xyntal.com/name, eindeutig) und Einladungen: Code pro Adresse, geworbene Adressen; nur Admins lesen |
| `supabase/014_admin_actions.sql` | Admins können Einladungen gutschreiben (nur `credited_at`) |
| `supabase/015_public_cards.sql` | Wunsch-Links öffnen: `xyntal.com/name` zeigt die Karte nur mit Zustimmung (`is_public`), sonst „reserviert“; `get_public_card` liefert nur öffentliche Felder |
| `supabase/016_account_cards.sql` | Karte mit Konto verknüpfen: nach Login mit derselben (bestätigten) E-Mail Karte laden/ändern (`get_my_card`, `save_my_card`); öffentliches Profil zeigt zusätzlich Über mich, Angebot, Suche, Links und Profilbild |
| `supabase/017_security.sql` | Sicherheit im Profil: 2FA (Authenticator-App) wird in allen Tabellen, Admin-Rechten und beim Löschen durchgesetzt; `verify_my_password` prüft das aktuelle Passwort (max. 5 Versuche / 15 Min.) |
| `supabase/018_open_projects_messages.sql` | Projekte anlegen, für Rollen melden und Nachrichten schreiben schon mit bestätigtem Konto (ohne Freischaltung); Abgelehnte ausgeschlossen; Spam-Grenzen: 5 Projekte/Tag, 30 Nachrichten und 3 neue Gespräche pro Stunde |
| `supabase/010_beta_applications.sql` | Beta-Programm: Bewerbungstabelle (ursprünglich ohne Konto), lesen und bewerten nur Admins |
| `supabase/migrations/20261103120000_beta_requires_account.sql` | Beta-Programm: Bewerbung nur mit Konto (`apply_for_beta` nur für `authenticated`, `user_id` je Bewerbung, `get_my_beta_application` für den eigenen Stand) |
| `supabase/migrations/20261103130000_beta_accepted_sets_badge.sql` | Beta-Programm: Status „angenommen“ setzt den Beta-Tester-Badge per Trigger |
| `supabase/migrations/20261103140000_beta_status_mail.sql` | Beta-Programm: Spalten `mailed_status`/`mailed_at` für Status-Mails über IONOS; **noch auszuführen** |
| `supabase/migrations/20261103160000_account_requires_beta_application.sql` | Beta-Programm: Bewerbung ist Pflicht für jedes Konto (`beta_application_required`, `is_active_member` verlangt sie für neue Konten); **noch auszuführen** |
| `supabase/migrations/20261103170000_banned_accounts.sql` | Gesperrte Konten (Bann aus dem App-Admin, Spalten `profiles.banned`/`banned_until`, vom App-Server gesetzt): kein Ändern von Profil und Karte, Karte und Profil für andere unsichtbar (nicht gelöscht), keine Mitgliedsrechte; **noch auszuführen** |
| `supabase/migrations/20261103180000_website_ban.sql` | Sperren im Website-Admin (`admin_set_ban`, befristet oder unbefristet, `ban_active` lässt befristete Sperren von selbst enden); danach ausführen, **noch auszuführen** |
| `supabase/migrations/20261105110000_auto_approve_profiles.sql` | Profile automatisch freischalten: `pending` wird `approved`, sobald Name (≥ 2 Zeichen) und „Woran arbeitest du?“ (≥ 10 Zeichen) stehen, die E-Mail bestätigt ist **oder** die Anmeldung über Apple/Google läuft (verborgene Apple-Adressen bekommen keine Bestätigungsmail), das Konto nicht gesperrt ist und kein Text gegen `content_problem` verstößt. Eine Admin-Entscheidung (`admin_set_status`) sperrt die Automatik für dieses Profil (`review_locked`). Abschalten: `site_settings.auto_approve_profiles`. `my_profile_review()` nennt dem Mitglied, was noch fehlt. Schickt bestehende wartende Profile einmal durch die Prüfung; **noch auszuführen** |
| `supabase/migrations/20261105120000_auto_approve_without_content_filter.sql` | Fix dazu: Die Standard-Prüfung nutzt den Schutzfilter `content_problem` nur, wenn `20261028150000_content_safety.sql` ausgeführt ist (sonst scheiterte das Speichern wartender Profile); **direkt nach der vorigen ausführen** |
| `supabase/migrations/20261107120000_card_banners_premium.sql` | Kartenbanner und Paid-Extras: `profiles.is_premium` (setzt der App-Server per Service Role alle 5 Minuten aus dem Tarif, oder ein Admin per `admin_set_premium`; Mitglieder nicht selbst), eigenes Banner-Bild in `profiles.banner_path` + privater Bucket `banners` (JPG/PNG/WebP/GIF, 4 MB, nur mit Paid hochladbar), Profilbilder mit Paid auch als GIF/WebP (Bucket `avatars` bis 4 MB). `get_member_cards` / `get_public_card` liefern `is_premium` und `banner_path`; Banner-Vorlagen stehen in `design.banner` (Liste in `public/banners.js`). Nach `20261103180000_website_ban.sql`; **noch auszuführen** |
| `supabase/migrations/20261107140000_admin_premium.sql` | Admins haben immer die Paid-Extras: ein Trigger hält `profiles.is_premium` bei `is_admin` auf true (auch gegen den Tarif-Abgleich der App), bestehende Admins werden einmal gesetzt. Nach `20261107120000_card_banners_premium.sql`; **noch auszuführen** |
| `supabase/migrations/20261107150000_banner_video.sql` | Eigenes Banner auch als Video: `banner_path` und die Upload-Regel erlauben `.mp4`/`.webm`, Bucket `banners` nimmt `video/mp4`/`video/webm` bis 12 MB (die Seite prüft Dauer ≤ 30 s). Nach `20261107120000_card_banners_premium.sql`; **noch auszuführen** |
| `supabase/migrations/20261107160000_banner_video_limits.sql` | Banner-Video je Tarif: `profiles.plan` (spiegelt der App-Server per Service Role alle 5 Minuten aus dem Tarif, `premiumSync.ts`, oder ein Admin per `admin_set_plan`; Mitglieder nicht selbst), `banner_video_limit_bytes(plan, admin)` (Plus 25 MB, Pro 60 MB, Ultra 150 MB, Enterprise 500 MB, Admins ohne Grenze; Sekunden dazu in `public/banners.js`), Bucket `banners` auf 512 MB, die Upload-Regel prüft die Größe eines Videos gegen den Tarif. Nach `20261107150000_banner_video.sql`; **noch auszuführen** |
| `supabase/migrations/20261107170000_avatar_video.sql` | Profilbild auch als Video (MP4/WebM, stumm in Schleife) und Grenzen je Tarif: `avatar_path`, Bucket `avatars` (512 MB) und die Upload-Regel erlauben `.mp4`/`.webm`; `avatar_video_limit_bytes` (Plus 10 MB, Pro 25 MB, Ultra 60 MB, Enterprise 150 MB) und `avatar_animated_limit_bytes` für GIF/WebP (Plus 4 MB, Pro 8 MB, Ultra 16 MB, Enterprise 32 MB), Admins ohne Grenze; Sekunden dazu in `public/avatars.js`. Nach `20261107160000_banner_video_limits.sql`; **noch auszuführen** |
| `supabase/migrations/20261107190000_banner_limits_table.sql` | Banner mit denselben Grenzen je Tarif wie das Profilbild: Video Plus 10 MB · 15 s, Pro 25 MB · 30 s, Ultra 60 MB · 60 s, Enterprise 150 MB · 2 min; GIF/WebP 4 / 8 / 16 / 32 MB; Admins ohne Grenze (`banner_video_limit_bytes` neu, Upload-Regel prüft auch GIF/WebP). `get_member_cards` liefert `avatar_path` mit (Profilbild auf den Karten in der App). Nach `20261107170000_avatar_video.sql`; **noch auszuführen** |
| `supabase/migrations/20261107200000_cards_always_public.sql` | Mitgliederkarten sind immer öffentlich: Ein Trigger setzt `waitlist_cards.is_public` bei Karten mit Konto auf „hat einen Wunsch-Link“ (für `save_my_card` wie für den App-Server); meine-karte und die App verlangen deshalb einen Wunsch-Link. Ein Admin kann eine Karte weiter ausblenden, bis das Mitglied sie neu speichert. Bestehende Mitgliederkarten mit Link werden einmal öffentlich. Wartelisten-Karten ohne Konto bleiben unverändert. Nach `20261107190000_banner_limits_table.sql`; **noch auszuführen** |
| `supabase/migrations/20261107210000_account_without_beta_application.sql` | Konto ohne Beta-Bewerbung: `beta_application_required()` liefert immer false, damit neue Konten aus dem Login-Panel nicht auf `/beta?pflicht=1` landen und `is_active_member()` keine Bewerbung mehr verlangt. Nach `20261107200000_cards_always_public.sql`; **noch auszuführen** |
| `supabase/migrations/20261107220000_member_invites.sql` | Einladungsprogramm nur mit Konto: Der persönliche Link ist der Wunsch-Link `xyntal.com/deinname`. `claim_referral(handle)` löst die Einladung ein (nur neue Konten ≤ 7 Tage mit bestätigter E-Mail, nicht selbst, nicht bei gesperrten Werbenden, max. 4 pro Werbende:r in 3 Monaten), `get_my_invites()` liefert den eigenen Stand, `member_referrals` lesen nur Admins. Den alten E-Mail-Code (`?ref=`, `waitlist_referrals`) gibt es nicht mehr. 7 Tage Plus für beide bucht der App-Server (`referralSync.ts`) und setzt `*_credited_at`. Frontend: `public/invite.js` (Box auf Startseite und /meine-karte), Link-Name merkt `u.js`, Einlösen in `account-menu.js`; Test `tests/member_invites.sql`. Nach `20261107210000_account_without_beta_application.sql`; **noch auszuführen** |
| `supabase/migrations/20261107250000_link_page.sql` | Linktree-Seite unter `xyntal.com/name`: Tabelle `profile_links` (Titel, Adresse nur http/https, Symbol, Reihenfolge, ausblendbar, Klickzähler), nur über Funktionen zugänglich: `get_my_links`, `save_my_links` (ersetzt die Liste, behält Ids und Klicks, Grenze 15 Links, mit Paid/Admin 100), `track_link_click`. `get_public_card` liefert `links` (nur aktive, ohne Klickzahlen); Klickzahlen sieht nur, wer Paid/Admin ist. Test: `tests/link_page.sql`. Nach `20261107210000_account_without_beta_application.sql`; **noch auszuführen** |
| `supabase/migrations/20261108110000_custom_page.sql` | Freie Seite unter `xyntal.com/name`: `waitlist_cards.page` (Layout als JSON: Hintergrund, Höhe, Elemente Text/Link/Bild mit Position, Größe, Farben), `get_my_page`/`save_my_page` (prüft Typen, Anzahl – Free 20, Paid 100 –, eigene Bildpfade), `get_public_card` liefert `page`, öffentlicher Bucket `page-media` (JPG/PNG/WebP/GIF ≤ 3 MB, nur im eigenen Ordner), `meine-seite` als Wunsch-Link gesperrt. Editor: öffnet sich direkt auf `xyntal.com/name` (Adresse mit `#gestalten`, Knopf „Seite frei gestalten“ für die Besitzerin bzw. den Besitzer; `u.js` lädt `page-editor.js/.css`; `meine-seite.html` leitet nur dorthin weiter) – Ziehen, Skalieren, Drehen, Fenster/Text/Link/Bild, Rückgängig, Bild-Upload; Darstellung für Editor und Seite gemeinsam in `page-canvas.js/.css`. Tests: `tests/custom_page.sql`, `tests/custom-page.cjs`. Nach `20261108100000_link_text_entries.sql`; **noch auszuführen** |
| `supabase/migrations/20261108120000_page_blocks.sql` | Freie Seite: die Bausteine der Profilseite (Karte, Steckbrief, Über mich, Ich biete, Ich suche, Skills) sind als Elemente `type: block` mit `kind` frei platzierbar; `save_my_page` erlaubt sie. Der Editor liegt direkt auf der Profilseite (kein eigenes Layout mehr), Werkzeugleiste unten, Eigenschaften nur bei Auswahl. Nach `20261108110000_custom_page.sql`; **noch auszuführen** |
| `supabase/migrations/20261108130000_page_more_elements.sql` | Freie Seite: mehr Elemente – Formen (`shape`: Rechteck, Kreis, Linie, Verlauf), Knopf mit eigener Adresse (`button`, nur http/https), Link-Symbole (`icons`: alle aktiven Links als Symbole) und Einbettungen (`embed`: YouTube, Vimeo, Spotify, nur geprüfte Ids); Rahmen und Schatten für alle Elemente. Menü „+ Mehr“ im Editor mit Vorlagen (Überschrift, Zitat, Sticker, Badge, Info-Fenster). CSP `frame-src` um `open.spotify.com` erweitert (`hosting/daki/server.cjs`, wirkt nach Daki-Neustart). Nach `20261108120000_page_blocks.sql`; **noch auszuführen** |
| `supabase/migrations/20261108140000_page_animations.sql` | Freie Seite: Animationen pro Element (`anim`): zwölf fertige Effekte (Einblenden, Von unten, Von links, Heranzoomen, Schweben, Pulsieren, Hüpfen, Wackeln, Schütteln, Drehen, Leuchten, Farbwechsel) oder eigener Code in einer Mini-Sprache (`verschieben`, `drehen`, `skalieren`, `schräg`, `deckkraft`, `unschärfe`, `farbton`, `helligkeit`, `farbe`, `hintergrund`; Schritte in Prozent). Auslöser beim Laden, beim Scrollen oder bei Maus; Dauer, Verzögerung, Wiederholung. Das CSS baut `public/page-canvas.js` (`compileAnim`) nur aus geprüften Zahlen und `#rrggbb`-Farben; `save_my_page` prüft Effektname, Länge und erlaubte Zeichen. Bei „Bewegung reduzieren“ keine Animationen. Nach `20261108130000_page_more_elements.sql`; **noch auszuführen** |
| `supabase/migrations/20261108150000_page_embed_own.sql` | Freie Seite: Video / Musik nur als eigenes Projekt. Der Editor verlangt vor dem Einbetten (und nach jeder neuen Adresse) die Bestätigung „mein eigenes Projekt“ (`own: true`); `save_my_page` lehnt Einbettungen ohne Bestätigung ab, die öffentliche Seite zeigt sie nicht. Regel in `community-richtlinien.html#video-musik` (Urheberrecht, Grad B, kann zur Sperre führen). Nach `20261108140000_page_animations.sql`; **noch auszuführen** |
| `supabase/migrations/20261108160000_page_hover.sql` | Freie Seite: Hover-Effekte für Knöpfe, Links, Link-Symbole, Fenster/Texte, Bilder und Formen (`hover`: Anheben, Aufploppen, Leuchten, Neon, Glanz, Füllen, Ring, Rahmen-Puls, Regenbogen, 3D-Kippen, Wackeln, Fokus); `save_my_page` prüft den Namen. Nach `20261108150000_page_embed_own.sql`; **noch auszuführen** |
| `supabase/migrations/20261108170000_page_hover_spotlight.sql` | Freie Seite: Hover-Effekt „Spotlight“ – ein Lichtkreis in der Farbe des Elements folgt der Maus. `save_my_page` kennt den Namen. Nach `20261108160000_page_hover.sql`; **noch auszuführen** |
| `supabase/migrations/20261108180000_page_hover_names.sql` | Freie Seite: mehr Hover-Effekte, alle mit englischen Namen (Motion: Lift, Pop, Pulse, Stretch, Jelly, Shake, Flip, Tilt 3D, Magnet · Light: Glow, Neon, Reflection, Shine, Spotlight, Rainbow, Focus · Fill & Border: Fill, Reveal, Ring, Pulse Ring, Border Flow, Underline · Text: Type, Spread, Glitch). `save_my_page` prüft den Namen nur noch auf die Form (`^[a-z]{0,16}$`), die Liste steht in `public/page-canvas.js` – neue Effekte brauchen kein SQL mehr. Nach `20261108170000_page_hover_spotlight.sql`; **noch auszuführen** |
| `supabase/migrations/20261108190000_page_extras.sql` | Freie Seite: Countdown-Element (`countdown`, Datum geprüft), Hintergrund-Video (`page.bgv`, nur aus dem eigenen Ordner und als eigenes bestätigt), Bucket `page-media` nimmt MP4/WebM (bis 15 MB). Ohne Datenbank-Änderung dazu: Parallax pro Element, Text-Effekte (Gradient, Shimmer, Outline, Letters), Glas-Look, eigener Cursor (Dot, Ring, Glow, Emoji), Partikel/Netz-Overlay, bewegter Verlauf, Themes (Cyberpunk, Minimal, Pastel, Retro, Ocean, Space), Ebenen-Liste und Mehrfachauswahl mit Ausrichten/Verteilen, Vorlagen „Status“, „Verlaufstext“, „Glas-Fenster“. Nach `20261108180000_page_hover_names.sql`; **noch auszuführen** |
| `supabase/migrations/20261108210000_page_pro.sql` | Freie Seite, Ausbau: Entwurf mit automatischem Speichern (`page_draft`, `save_my_page_draft`, `get_my_page_state`), Veröffentlichen legt Versionen an (`page_versions`, letzte 10; `list_my_page_versions`, `get_my_page_version`), Inhaltsfilter (`content_problem`) über alle Texte, Free-Grenze 40 Elemente, Aufrufe (`page_views`, `track_page_view`, `get_public_card` liefert `views`), neue Elemente `contact` und `counter`, Vorlagen-Galerie (`page_templates`, `share_page_template`, `list_page_templates`, `delete_my_page_template`; ohne Bilder, Videos, Links) und `get_my_page_media_refs` (Editor räumt unbenutzte Uploads auf). Nach `20261108200000_restore_card_functions.sql`. |
| `supabase/migrations/20261108220000_page_media_admin.sql` | Freie Seite: Admins laden Bilder und Videos (Hintergrund-Video) ohne Größenlimit hoch; Bucket `page-media` bis 500 MB, für alle anderen prüft die Upload-Regel weiter 3 MB (Bild) bzw. 15 MB (Video). Nach `20261108210000_page_pro.sql`. |
| `supabase/migrations/20261108230000_page_media_server.sql` | Freie Seite: Bilder und Hintergrund-Videos dürfen auch auf dem eigenen Server liegen (`s/<konto>/<datei>`, ausgeliefert unter `xyntal.com/media/…`; Upload über `hosting/daki/media-store.cjs` in den Hetzner-Bucket, Admins bis 5 GB). Ersetzt `page_check`. Nach `20261108220000_page_media_admin.sql`. |
| `supabase/migrations/20261109120000_security_hardening.sql` | Sicherheits-Durchsicht: 2FA auch für Link-Seite, freie Seite, Beta-Bewerbung und Uploads; gesperrte Konten können nichts mehr posten, kommentieren, liken oder ändern (`is_approved_member` prüft die Sperre); Karten von Konten lassen sich ohne Login nicht mehr überschreiben, eine übernommene Warteliste-Karte verliert ihren Link; höchstens 3 Profilbild-Dateien (Premium 10); Emoji-Reaktionen nur aus der Auswahl; keine `javascript:`-Links; alte Empfehlungs-Funktionen ohne Login gesperrt. Test: `tests/security_hardening.sql`. **Noch auszuführen**, nach allen anderen. |
| `supabase/migrations/20261108090000_link_limits_by_plan.sql` | Links je Tarif: Free 5, Plus 25, Pro 50, Ultra 100, Enterprise 250, Admins 1000 (`link_limit`); vorhandene Links darüber bleiben erhalten. Dieselbe Tabelle in `public/link-editor.js`. Nach `20261107250000_link_page.sql`; **noch auszuführen** |
| `supabase/migrations/20261108100000_link_text_entries.sql` | Links-Einträge dürfen statt einer Adresse auch Text enthalten (z. B. „Username: nico“); `xyntal.com/name` zeigt sie zum Kopieren. Nach `20261108090000_link_limits_by_plan.sql`; **noch auszuführen** |
| `supabase/migrations/20261111120000_design_unlocks.sql` | Exklusive Designs pro Konto (erstes: `snow`, Schnee-Overlay der freien Seite): Tabellen `design_unlocks` und `design_unlock_log`, Liste in `exclusive_designs()`, `page_check` lässt ein exklusives Design nur freigeschalteten Konten zu (nie in Vorlagen); Zurücknehmen entfernt es sofort aus Seite, Entwurf und Versionen; einmalige Bereinigung des Altbestands. **MUSS im Supabase SQL Editor ausgeführt werden, BEVOR das Frontend gepusht wird** (ein Push auf `main` geht automatisch live). Sonst kann in der Zwischenzeit jedes Konto das Schnee-Overlay speichern. Bedienung in der Admin-Konsole: `unlock <Konto> <Design> <Grund>`, `lock <Konto> <Design> [Grund]`, `unlocks <Konto>` (Konto als Handle mit `@`, UUID oder E-Mail). Weitere exklusive Designs: Eintrag in `exclusive_designs()` (SQL), `EXCLUSIVE` in `public/page-editor.js` und `DESIGNS` in `public/pages/admin-platform.js`. Test: `tests/design_unlocks.sql` (in einer leeren lokalen Datenbank). **Noch auszuführen** |
| `supabase/migrations/20261111230000_reserve_badge_handles.sql` | Sonder-Handles mit Badge gehören festen Konten: `schneemann` (Schneemann-Badge) und `maxim` (Ei „Last Egg Standing“), Trigger `badge_handles_reserved` (Funktion `reserve_badge_handles`). Anlage ohne Konto (anonyme Warteliste) lässt den Handle weg; fremde Anlage oder Änderung wird abgelehnt; bei Verlust des Besitzes wird der Handle frei gegeben. Bestandsprüfung bricht ab, wenn eine fremde Karte einen Sonder-Handle hält |
| `supabase/migrations/20261127150000_profile_public_with_card.sql` | Profile immer öffentlich: `profiles.is_public` ist standardmäßig und für alle true (kein Haken mehr im Profil); wer eine öffentliche Karte hat (`has_public_card`), dessen Profil darf jede:r lesen, auch ohne Freischaltung. Gesperrte und abgelehnte Profile bleiben verborgen, die Altersgrenze bleibt. `/mitglieder` zeigt jede öffentliche Karte, Namen in der Community führen zu `xyntal.com/name`, nach dem Speichern der Karte mit Link geht es direkt dorthin. Nach `20261127120000_unbestaetigte_konten.sql`; **noch auszuführen** |
| `supabase/migrations/20261127170000_ohne_freischaltung_alle_karten.sql` | Keine Freischaltung mehr: Profile werden automatisch freigeschaltet, sobald die E-Mail bestätigt ist (oder Apple/Google), sie nicht gesperrt sind und die Altersgrenze stimmt – ohne Inhaltsbedingungen, ohne `site_settings`-Schalter und `review_locked`; ein Trigger auf `auth.users` prüft nach der Bestätigung erneut. `get_member_cards` liefert jede Karte mit Konto (auch ohne Wunsch-Link). Nach `20261127150000_profile_public_with_card.sql`; **noch auszuführen** |
| `supabase/migrations/20261130120000_signup_captcha_token.sql` | Bot-Schutz der Konto-Anlage (Cloudflare Turnstile): Das Token aus der Registrierung (`turnstile_token` in den Anmelde-Metadaten) wird nicht gespeichert – zwei Trigger `strip_signup_captcha_token` (BEFORE INSERT/UPDATE) entfernen es aus `auth.users.raw_user_meta_data` (bevor `handle_new_user` läuft) und aus `auth.identities.identity_data` (GoTrue kopiert die Metadaten auch dorthin); schon gespeicherte Token werden einmalig bereinigt. Geprüft wird das Token vorher vom Auth-Hook „before user created“ (`supabase/functions/check-signup-captcha`, Schalter in `hosting/hetzner/supabase/docker-compose.xyntal.yml`, Reihenfolge in `hosting/hetzner/README.md`). Vor oder mit dem Site Key in `public/config.js` einspielen. Ohne Abhängigkeit; **noch auszuführen** |
| `supabase/migrations/20261202120000_profiles_spalten_anon.sql` | Profil-Spalten für Besucher ohne Konto auf das Nötige beschränken: Die Rolle `anon` liest von `profiles` nur noch `id, name, headline, avatar_path, banner_path, status, created_at` (das, was `/mitglieder`, die Autoren-Einbettung der Community und die Lese-Regeln für Profilbild und Banner brauchen). Gesperrt sind für sie die internen Spalten `is_admin`, `is_premium`, `plan`, `is_beta_tester`, `banned`, `banned_until`, `review_locked` und ebenso `about`, `phase`, `category`, `offer`, `seek`, `linkedin`, `instagram`, `website`, `is_public`, `is_verified` (und `avatar_item`); was die öffentliche Karte zeigt, liefern weiter `get_member_cards`/`get_public_card`. `authenticated` bleibt unverändert, welche Zeilen sichtbar sind, regelt weiter „Profile lesen“. `select=*` scheitert als anon danach mit 42501 – jede Abfrage ohne Login braucht eine Spaltenliste (`public/pages/mitglieder.js`; Badges kommen aus `get_member_cards`), neue Spalten sind für anon gesperrt, bis sie hier freigegeben werden. Die Migration bricht ab, wenn anon danach nicht genau diese sieben Spalten liest, ein Schreibrecht auf `profiles` hat oder `authenticated` das Leserecht fehlt. `supabase/schema.sql` ist nachgezogen; `20261117140000_profiles_grants_zurueck.sql` danach nicht mehr allein einspielen (gibt anon wieder die ganze Tabelle) – sonst diese Datei erneut ausführen. Tests: `tests/profiles_spalten_anon.sql`, `tests/mitglieder-anon.cjs`. Erst den Website-Stand ausliefern, dann einspielen. Nach `20261127150000_profile_public_with_card.sql`; **noch auszuführen** |
| `supabase/migrations/20261202130000_xchange_team_bewerbungen.sql` | Bewerbungen fürs Xchange-Team (`/xchange#bewerbung`): Tabelle `xchange_team_applications` (Zeilenschutz, lesen/bewerten/löschen nur Admins) und die Funktion `apply_for_xchange_team(...)` als einziger Weg, eine Bewerbung anzulegen – prüft jedes Feld (`XCHANGE_TEAM_INVALID:<feld>`), Moderation erst ab 18, Mengenbremse (`XCHANGE_TEAM_RATE`), Honeypot. Test: `tests/xchange_team.sql`, `tests/xchange-team.cjs` |
| `supabase/migrations/20261202150000_xchange_team_nur_ueber_captcha.sql` | Bewerbungen fürs Xchange-Team nur noch mit Bot-Schutz: `anon` und `authenticated` verlieren das Recht, `apply_for_xchange_team(...)` direkt aufzurufen; nur `service_role` darf es noch. Das Formular schickt die Bewerbung an die Edge Function `supabase/functions/xchange-team-apply`, die erst Cloudflare Turnstile prüft (ohne `TURNSTILE_SECRET_KEY` lehnt sie alles ab). **Erst ausführen, wenn die Function läuft und die Website veröffentlicht ist** – Reihenfolge in `hosting/hetzner/README.md`. Test: `tests/xchange_team.sql` (Abschnitt h), `tests/xchange-team-function.cjs` |
| `supabase/migrations/20261203120000_profiles_spalten_authenticated.sql` | Profil-Spalten für angemeldete Konten auf die Inhaltsspalten beschränken (Teil 2 zu `20261202120000`): Die Rolle `authenticated` liest von `profiles` direkt nur noch `id, name, headline, about, phase, category, offer, seek, linkedin, instagram, website, avatar_path, banner_path, is_public, status, created_at, is_verified` – dazu `avatar_item` nur, wenn die Spalte existiert (live fehlt sie, `20261115120000_avatar_items.sql` ist nie eingespielt; wird sie später eingespielt, diese Datei danach erneut ausführen). Gesperrt sind in jeder Zeile – auch der eigenen – `is_admin`, `is_premium`, `plan`, `is_beta_tester`, `banned`, `banned_until`, `review_locked`; bisher konnte jedes Konto damit bei allen sichtbaren Profilen ablesen, wer Admin ist, wer zahlt und wer gesperrt ist oder war. Die eigene Zeile mit allen Feldern liefert `get_my_profile()` (security definer, nur eigene Zeile, auch gesperrt, nur mit bestätigter 2FA – dieselbe Regel wie bisher), Admins bekommen Verifiziert/Beta/Sperrstatus aller Profile aus `admin_member_flags()` (`admin_members()` bleibt unverändert). Die drei Upload-Regeln „Xyntal eigenes Profilbild hochladen“, „Xyntal eigenes Banner hochladen“ und „Xyntal Seitenbild hochladen“ fragen jetzt `get_my_profile()` statt der Tabelle, Bedingungen wortgleich. `select=*`, ein leeres `.select()` nach `.update()` und jede Abfrage mit einer gesperrten Spalte scheitern als authenticated danach mit 42501. Die Website nutzt die Funktionen mit Rückfall auf den alten Weg nur, solange sie fehlen (PGRST202/404): `myProfile()` in `public/app.js`, `public/account-menu.js`, `public/page-editor.js`, `public/invite.js`, `public/demo-app.js`, `public/pages/admin.js`, `hosting/daki/media-store.cjs` (dort fail-closed: Profil nicht lesbar → 502, keine Profilzeile wegen fehlender 2FA-Bestätigung → 403 `mfa required`) und – von Hand an einer Stelle umgestellt, weil es keinen Quelltext gibt – das App-Bundle `public/app/assets/index-CVqqr-rw.js`. Achtung: `get_my_profile()` liefert jede künftige Spalte der eigenen Zeile aus; was das Mitglied nicht sehen darf, gehört nicht in `profiles`. Die Migration bricht ab, wenn authenticated danach nicht genau diese 17 (mit `avatar_item` 18) Spalten liest, anon nicht genau die sieben aus Teil 1, authenticated ein Recht auf eine interne Spalte oder danach andere Update-Rechte als vorher hat (die Datei vergibt keine Update-Rechte; der Stand vor dem `revoke` wird festgehalten und verglichen), eine Upload-Regel oder eine andere Policy `profiles` noch direkt nach gesperrten Spalten fragt oder die Funktionen für anon ausführbar sind. Neue Spalten sind für authenticated gesperrt, bis sie hier freigegeben werden. `supabase/schema.sql` ist nachgezogen; `20261117140000_profiles_grants_zurueck.sql` und die älteren Fassungen der drei Upload-Regeln danach nicht mehr allein einspielen – sonst Teil 1 und diese Datei erneut ausführen. Tests: `tests/profiles_spalten_authenticated.sql`, `tests/profiles-authenticated-client.cjs`, `tests/media-store.cjs`. Erst den Website-Stand (Website und `hosting/daki`) ausliefern, dann einspielen. Nach `20261202120000_profiles_spalten_anon.sql`; **noch auszuführen** |
| `supabase/migrations/20261204120000_karten_kontakt_unter_18.sql` | Karten von unter 18-Jährigen: Ohne Login liefern `get_member_cards()` und `get_public_card()` bei hinterlegtem Geburtsdatum unter 18 keine Stadt (`city`), keinen Karten-Link (`link`) und keine Social-Links aus dem Profil (`linkedin`, `instagram`, `website` als leerer Text). Angemeldete Mitglieder sehen alles wie bisher; Konten ohne Geburtsdatum (Altkonten) bleiben unverändert; die Link-Liste (`profile_links`) bleibt öffentlich. Neuer interner Helfer `card_contact_hidden(uuid)`, für anon/authenticated nicht aufrufbar. Kein Website-Stand nötig, das Frontend blendet leere Felder schon aus. Rückgängig: beide Funktionen aus `20261127170000_ohne_freischaltung_alle_karten.sql` und `20261108210000_page_pro.sql` erneut einspielen. Test: `tests/karten_kontakt_unter_18.sql`; **noch auszuführen** |
| `supabase/migrations/20261204130000_xchange_card_handles.sql` | Xchange-Nickname: `xchange_card_handles(schlüssel, kennungen)` liefert dem Guard-Bot je Discord-Kennung den öffentlichen Handle der Karte (bis 500 je Aufruf), damit er ihn als Discord-Nickname setzt. Konto-Zuordnung wie `xchange_plans` (Website vor App), Handle nur bei öffentlicher Karte, nicht abgelehnt, nicht gesperrt und `age_ok`. Nie Name, E-Mail, Tarif oder `user_id`. Gleicher Bot-Schlüssel wie `xchange_plans` (sonst 42501). Test: `tests/xchange_card_handles.sql`; **noch auszuführen**, vor dem Bot-Update |
| `supabase/migrations/20261205120000_geraet_merken.sql` | 2FA „Dieses Gerät 7 Tage merken“: Nach dem Code (aal2) legt `trust_this_device()` einen zufälligen Geräte-Schlüssel an (nur der SHA-256 wird gespeichert, Ablauf 7 Tage ab Code, höchstens 10 Geräte je Konto). Bei der nächsten Anmeldung löst `use_trusted_device(schlüssel)` ihn für genau diese Supabase-Sitzung ein (`trusted_sessions`, Sitzung aus `session_id` im Token); `mfa_ok()` und `my_session_trusted()` zählen sie dann wie aal2. Der App-Server fragt `my_session_trusted()` für Bot-Panel-Login und Bezahlung. Gemerkt werden kann nur direkt nach dem Code (TOTP-Eintrag im `amr`-Claim höchstens 10 Minuten alt), der Ablauf zählt ab dem Code. Passwort, E-Mail und „2FA ausschalten“ verlangen auf der Website immer den echten Code; Konto löschen ebenfalls (`delete_my_account` prüft jetzt `mfa_code_ok()`, das bisherige `mfa_ok()` ohne Geräte). „Vergessen“ und die Anzahl nur mit bestätigter 2FA. Alle gemerkten Geräte verfallen bei Passwort- oder E-Mail-Änderung, bei geändertem oder entferntem 2FA-Faktor (Trigger) und über „Gemerkte Geräte vergessen“ (`forget_trusted_devices()`). Tabellen ohne Rechte für anon/authenticated. Website-Stand (`app.js` v47, `login.js` v14, `profil.js` v20) und Migration gehören zusammen; ohne Migration fällt die Website auf den Code bei jeder Anmeldung zurück. Test: `tests/geraet_merken.sql`; **noch auszuführen** |
| `supabase/migrations/20261205130000_admin_nur_mit_2fa.sql` | Website-Adminbereich nur mit 2FA: `is_admin()` verlangt zusätzlich einen bestätigten 2FA-Faktor (`auth.mfa_factors.status = 'verified'`). Ohne Faktor keine Admin-Funktion, keine Admin-Policy, kein Adminbereich; `profiles.is_admin` bleibt stehen und gilt wieder, sobald 2FA eingerichtet ist. Die Seite `admin.js` (v17) sagt dann, dass 2FA fehlt. Nach `20261205120000_geraet_merken.sql`. Test: `tests/admin_nur_mit_2fa.sql`; **noch auszuführen** |
| `supabase/migrations/20261205140000_live_objekte_nachtragen.sql` | Live-Objekte nachtragen: Was nur auf der Live-Datenbank existierte, steht jetzt im Repo (am 2.12.2026 von live ausgelesen, wortgleich übernommen). Spalten `auto_review_code`, `auto_review_note`, `auto_reviewed_at`, `auto_accepted_at` in `beta_applications`; die automatische Beta-Prüfung (`auto_review_beta_application`, `beta_review_problem`, `beta_text_problem`, `beta_norm`, `beta_review_note`, `beta_review_hint`, `my_beta_review`, `revise_my_beta_application`, `log_deleted_beta_application`, `recheck_beta_on_confirm`, `recheck_beta_on_identity`) mit ihren vier Triggern auf `beta_applications`, `auth.users` und `auth.identities`; `rls_auto_enable()` (ohne Event-Trigger, wie live); `enforce_message_update()` in der Live-Fassung mit Ausnahme für `service_role` (löst die Fassung aus `20261028140000_message_features.sql` ab); Eimer `xyntal-app-files` mit den Regeln „xyntal app files read“, „xyntal app files write“ und „xyntal app files delete“; dazu die Tabelle `beta_application_events` (Verlauf gelöschter und überarbeiteter Bewerbungen, RLS mit „2FA erzwingen“ und „Bewerbungsverlauf lesen (Admins)“) und die Spalte `beta_applications.review_locked`. Rechte wie live, mit zwei bewussten Ausnahmen (Datenschutz): `beta_review_problem(...)` nur noch für `service_role` ausführbar (verriet sonst über PostgREST zu beliebigen E-Mails abgelehnte oder gelöschte Bewerbungen und Sperren), Sequenz `beta_application_events_id_seq` nur noch für `service_role`. Die drei Storage-Regeln brauchen `xyntal_app.file_permission(uuid)` aus dem Repo der nativen App; fehlt sie, werden sie mit Hinweis übersprungen – dann nach dem App-Schema erneut ausführen. Achtung: Ein erneuter Lauf setzt Funktionsrümpfe, Rechte, Trigger und Storage-Regeln auf den Stand vom 2.12.2026 zurück; nicht nach späteren Sicherheits-Migrationen einspielen, die diese Objekte ändern – sonst diese danach erneut ausführen. Sonst entspricht live schon diesem Stand (Stand 2.12.2026); **auszuführen** (setzt Rechte von `beta_review_problem` und der Sequenz enger) |
| `supabase/migrations/20261206120000_weihnachtsgeschenke.sql` | Weihnachtsgeschenke: Tabelle `xmas_gift_claims` (ein Eintrag pro Konto: Geschenk 0–3, Prozent 10/15/20/25, Zeitpunkt; RLS an, keine Policies, keine Rechte für `anon`/`authenticated`). `get_my_xmas_gift()` und `claim_xmas_gift(p_gift)` (security definer, nur `authenticated`) liefern `{state, gift, percent, claimed_at, ends_at, over, paid}`, `state` ∈ `claimed`, `open`, `paid`, `unconfirmed`, `banned`, `over`. Öffnen nur mit bestätigter E-Mail (oder Apple/Google; Handy nur mit bestätigter Nummer), ohne Sperre, ohne bezahlten Tarif (`profiles.plan` nicht `Free`/`Start`, Admins zählen als bezahlt), bis 2026-12-24 22:59:59 UTC; ein zweiter Aufruf ändert nichts. Rechte auf `profiles` unverändert. Den Rabatt zieht der App-Server an der Kasse ab. Test: `tests/weihnachtsgeschenke.sql`; **noch auszuführen** (siehe „Weihnachtsgeschenke einspielen“) |
| `supabase/migrations/20261206130000_xchange_team_discord.sql` | Xchange-Team-Bewerbung nur mit Konto und verknüpftem Discord, Rückmeldung per Discord-DM: `xchange_team_applications` bekommt `user_id`, `discord_id`, `discord_name` (aus `auth.identities` oder der Desktop-App-Verknüpfung `xchange_app_links`, Website zuerst wie bei `xchange_plans`; nie aus dem Formular), `decided_at` (Trigger bei Wechsel auf angenommen/abgelehnt, setzt dabei `notify_attempts = 0`), `notified_status`, `notified_at`, `notify_result`, `notify_attempts`. `apply_for_xchange_team(p_user_id, …)` ersetzt die alte Signatur (ohne `p_email`/`p_discord`; E-Mail bestätigt aus `auth.users`; Fehler `XCHANGE_TEAM_LOGIN`, `XCHANGE_TEAM_NO_DISCORD`, `XCHANGE_TEAM_EMAIL_UNCONFIRMED`, `XCHANGE_TEAM_INVALID:account`; je Konto gleiche Rolle/24 h und max. 4/24 h still ignoriert; EXECUTE nur `service_role`). Für den Discord-Bot mit Bot-Schlüssel (`xchange_bot_keys`): `xchange_team_notices(schlüssel)` und `xchange_team_notice_done(schlüssel, id, status, ergebnis, done)`. `my_xchange_discord()` (nur `authenticated`, nur das eigene Konto, ohne Kennung) sagt dem Formular, ob Discord verknüpft ist. **Reihenfolge (Details in `hosting/hetzner/README.md`):** Migration ausführen, direkt danach Edge Function `xchange-team-apply` (prüft jetzt das Access-Token über `/auth/v1/user`) und Website veröffentlichen; dazwischen zeigt das Formular „wird gerade eingerichtet“. Wer `20261202130000` erneut ausführt, legt die alte Signatur wieder an – danach diese Migration noch einmal ausführen. Test: `tests/xchange_team.sql` (ab i), `tests/xchange-team-function.cjs`, `tests/xchange-team.cjs`; **noch auszuführen** |
| `supabase/migrations/20261207120000_app_gemeinsame_2fa.sql` | Gemeinsame 2FA für Website und Desktop-App: ein TOTP-Geheimnis für verknüpfte Konten, derselbe Code aus derselben Authenticator-App. Der App-Server liest, setzt und löscht den Supabase-Faktor (`auth.mfa_factors`) über vier Funktionen, nur mit dem service_role-Key (anon/authenticated haben kein Ausführungsrecht, weil die Funktionen Geheimnisse im Klartext liefern): `app_totp_factors(p_users uuid[])` (je vorhandenem Konto aus der Liste genau eine Zeile mit dem Geheimnis des neuesten bestätigten TOTP-Faktors oder null; unbekannte Konten fehlen; null/leer → nichts, mehr als 1000 → Fehler 22023; die frühere Fassung ohne Parameter wird entfernt), `app_totp_factor(p_user)` (dasselbe für ein Konto, null = keine 2FA, unbekanntes Konto → Fehler 22023), `app_totp_enroll(p_user, p_secret)` (Base32 prüfen; bestehender bestätigter Faktor → `exists_same`/`exists_other` ohne Änderung, sonst angefangene TOTP-Faktoren löschen und einen bestätigten Faktor „Xyntal“ anlegen → `created`; gibt es danach mehr als einen bestätigten TOTP-Faktor, weil die Website gleichzeitig einen eingerichtet hat, wird der eigene wieder entfernt → `exists_other`), `app_totp_remove(p_user)` (alle TOTP-Faktoren löschen, gibt die Anzahl zurück). Gelöschte oder geänderte Faktoren lassen gemerkte Geräte verfallen (Trigger aus `20261205120000_geraet_merken.sql`). Profil: Hinweis, dass die 2FA auch für die Desktop-App gilt. Vor dem Einspielen live prüfen, dass `auth.mfa_factors.secret` Base32 im Klartext enthält (nicht verschlüsselt). Test: `tests/app_gemeinsame_2fa.sql`; **noch auszuführen**, vor dem App-Server-Update |
| `supabase/migrations/20261208120000_ohne_freischaltung.sql` | Ohne Freischaltung: Konto anlegen + Geburtsdatum ab 16 = Xyntal voll nutzen (nur Tarif- und Spam-Grenzen). Ein Begriff „aktives Mitglied“ in `private.member_active(uuid)` (Schema `private`, von PostgREST nicht ausgeliefert, also kein RPC): nicht abgelehnt, nicht gesperrt, E-Mail/Telefon bestätigt oder Anmeldung über Apple/Google/Discord/LinkedIn, `age_ok`. `is_active_member()` fragt das eigene Konto, `is_approved_member()` bedeutet dasselbe (alle Regeln damit ziehen mit; EXECUTE nicht mehr für PUBLIC, nur anon/authenticated). Statt `status = 'approved'` prüfen jetzt `member_active(ziel)`: „Profile lesen“ (dazu: angemeldete Konten, die selbst nicht aktiv sind, sehen nur die eigene Zeile, keine fremden Profile – Gäste unverändert), „Profile lesen (angemeldet)“, „Nachrichten senden“ (Empfänger), `notify_post_comment`, `xchange_plans` (Konto-Kennung, nur wenn `account_salt` existiert); `set_event_attendance` nutzt `is_active_member()` mit neuer Meldung, `avatar_item_unlocked_by` lässt alle nicht abgelehnten Konten zu (nur wenn die Avatar-Migration eingespielt ist). `card_contact_hidden()` maskiert Stadt, Karten-Link und Social-Links unter 18 für jeden Betrachter, der nicht aktiv ist (bisher nur Gäste); `get_member_cards`/`get_public_card` liefern maskierte Stadt und Link als `''` statt `null` (nicht von einer Karte ohne Stadt/Link unterscheidbar). Setzt `20261204120000_karten_kontakt_unter_18.sql` voraus. Eigene Benachrichtigungen liest jedes angemeldete Konto. Keine Benachrichtigung „freigeschaltet“ mehr (Trigger weg, Funktion leer). `my_profile_review()` meldet `underage` (Datum unter 16) getrennt von `birthdate` (fehlt). Wartende Profile ohne Problem werden einmal `approved`; Unter-16, gesperrt, abgelehnt und unbestätigt bleiben ausgesperrt, `'pending'` sperrt aber nichts mehr. `purge_unconfirmed_accounts` bleibt unverändert (nur unbestätigte Konten). Website-Stand: `app.js` v48 (`viewer()` nach `my_profile_review`, Hinweis „Geburtsdatum eintragen“ oben auf jeder Seite), `pages/profil.js` v21, `avatars.js` v41, `notifications.js` v45, `pages/admin-people.js` v10, `pages/admin.js` v19 (Status aus `admin_profile_review_problems`: aktive Profile mit Alt-Status pending zeigt die Liste als aktiv), Geburtsdatum-Hinweis nicht in eingebetteten Seiten, `i18n-en.js` v171, AGB § 2 und Datenschutz. Website-Stand und Migration gehören zusammen (erst Website, dann Migration; ist `my_profile_review` nicht erreichbar, zeigt die Website alles für nicht abgelehnte, nicht gesperrte Konten und der Server entscheidet). Test: `tests/ohne_freischaltung.sql`; **noch auszuführen**, nach `20261207120000_app_gemeinsame_2fa.sql` |
| `supabase/migrations/20261209120000_creator_tarif.sql` | Tarif „Creator“ (Xchange-Creator-Team, nicht käuflich, Umfang wie Ultra; die App spiegelt ihn wie jeden Tarif in `profiles.plan`): `avatar_video_limit_bytes`, `avatar_animated_limit_bytes` (und damit `banner_video_limit_bytes`) und `link_limit` behandeln Creator wie Ultra, sonst wortgleich. Website-Stand: `avatars.js` v42, `banners.js` v7, `link-editor.js` v9, `pages/tarif.js` v14 und `pages/profil-billing.js` v7 (Creator mit Hinweis „Für das Xchange-Creator-Team · nicht käuflich“, ohne Abo-Portal/Kündigen; nie als Karte), `pages/preise.js` v8 (Creator nie in der Übersicht), `pages/admin-platform.js` v16 (`plan … Creator`), `i18n-en.js` v172. Test: `tests/creator_tarif.sql`, `tests/xchange_plans.sql`; **noch auszuführen** |
| `supabase/migrations/20261209130000_creator_abzeichen.sql` | Creator-Abzeichen: neue generierte Spalte `profiles.is_creator` (`plan = 'Creator'`, folgt dem App-Sync von selbst, nicht schreibbar). Öffentlich ist nur dieses Bit, nicht der Tarif – wie `is_beta_tester` über `get_member_cards()` und `get_public_card()` (wortgleich aus `20261208120000_ohne_freischaltung.sql`, neu allein `'is_creator'`); kein Spaltenrecht für anon/authenticated (die Selbstprüfungen von `20261202120000`/`20261203120000` laufen unverändert erneut). Eigene Zeile: `get_my_profile()`; service_role liest die Spalte direkt. Website-Stand: `xcard.js` v21 (Abzeichen „Creator“ mit Play-Symbol, auch bei Admins, vor Snowman/Egg), `xcard.css` v107, `home.css` v49, `card-story.js` v3 (Story-Bild), `meine-karte.js` v16. Test: `tests/creator_abzeichen.sql`, `tests/xcard-creator.cjs`; **noch auszuführen**, nach `20261209120000_creator_tarif.sql` |
| `supabase/migrations/20261209140000_xchange_team_service_role_lesen.sql` | Xchange-Team: `service_role` (App-Server) darf von `xchange_team_applications` nur `user_id`, `role` und `status` lesen – für den Creator-Sync (`GET /rest/v1/xchange_team_applications?role=eq.creator&status=eq.angenommen&select=user_id`), der seit `20261206130000_xchange_team_discord.sql` (`revoke all … service_role`) mit 42501 scheiterte. E-Mail, Name, Alter, Discord-Kennung usw. bleiben gesperrt, anon/authenticated unverändert; Selbstprüfung bricht ab, wenn service_role mehr liest oder schreiben darf. **Nach jedem erneuten Einspielen von `20261206130000` erneut ausführen.** Test: `tests/xchange_team.sql` (Abschnitt o); **noch auszuführen**, nach `20261209130000_creator_abzeichen.sql` |
| `supabase/migrations/20261209150000_geburtsdatum_aus_app.sql` | Geburtsdatum aus der App: neue Funktion `service_set_birthdates(jsonb)` (nur `service_role`, für `public`/`anon`/`authenticated` entzogen, security definer). Der App-Server überträgt damit das in der App eingetragene Geburtsdatum verknüpfter Konten (`users.supabase_id`), höchstens 500 je Aufruf. Eingetragen wird nur, wenn die Website noch kein Datum hat – ein vorhandenes wird nie überschrieben (Ergebnis je Eintrag `set`/`exists`/`invalid`/`unknown`/`error`; ein scheiternder Eintrag wird zurückgenommen und hält den Stapel nicht auf; `age_mismatch` meldet bei `exists` nur, ob App- und Website-Datum auf verschiedenen Seiten der 16 liegen). Zusätzlich zur Rechtevergabe prüft `service_caller_ok()` die JWT-Rolle (`auth.role() = 'service_role'`; ohne JWT nur Superuser/`postgres`). Neu auch `app_bridge_confirmed_email(uuid)` (nur `service_role`): nur die bestätigte Adresse eines Website-Kontos, für die App-Brücke. Folgeschritte wie `set_my_birthdate()`: Automatik (ab 16 → aktives Mitglied), `sync_author_age_ok`, unter 16 Profil `pending` + nicht öffentlich und Karte offline, abgelehnt bleibt abgelehnt. Gegenstück im App-Repo: `server/src/supabase/birthdateSync.ts`. Website-Stand: Datenschutz (Übernahme des App-Geburtsdatums, Sperrliste der App), `i18n-en.js` v173. Test: `tests/geburtsdatum_aus_app.sql`; **noch auszuführen**, nach `20261208120000_ohne_freischaltung.sql`, vor dem App-Server-Stand |
| `supabase/migrations/20261210120000_karten_effekte.sql` | Karten-Effekte: `design.effect` der Karte (`none`, `tilt` frei; `network`, `aurora` mit vollständigem Profil – dieselbe Regel wie das Profil-Set der Profil-Symbole; `holo`, `edge` sobald eine über `member_referrals` eingeladene Person dabei ist; Paid alles; abgelehnte/gesperrte Konten nur `none`/`tilt`). Liste in `card_effects()`. Trigger `waitlist_cards_effect_guard` setzt einen geänderten, nicht freigeschalteten Effekt still auf den bisherigen zurück (Insert: `none`), normalisiert `fx` (`soft`/`strong`/`off`) und `still` (nur `true`). RPCs nur für `authenticated` und nur das eigene Konto: `my_card_effects()` (freigeschaltet, Profil- und Einladungsfortschritt, gezeigte Freischalt-Momente), `mark_card_effects_seen(tier)`; Tabelle `card_effects_seen` nur über diese Funktionen. Nach `20261115120000_avatar_items.sql` und `20261208120000_ohne_freischaltung.sql`; **noch auszuführen** |
| `supabase/migrations/20261211120000_persoenliche_angaben.sql` | Persönliche Angaben im Profil (Reiter auf /profil): Tabelle `member_personal` (Vor- und Nachname, Telefon, Adresse) nur für das eigene Konto lesbar und änderbar (RLS + `mfa_ok()`), löscht sich mit dem Konto; `get_my_personal()` liefert die eigene Zeile plus Geburtsdatum. Nach `20261210130000_reserve_kooperationen_handles.sql`; **noch auszuführen** |
| `supabase/migrations/20261212120000_abo_geschenk_hinweis.sql` | Geschenktes Abo als Benachrichtigung: neue Art `plan_gift` in `notifications` (Spalten `plan`, `days`, `ends_at`) und `service_notify_plan_gift(uuid, text, integer, timestamptz)` (nur `service_role`). Der App-Server ruft sie auf, wenn das Team in der Admin-Konsole mit `plan` Tage vergibt; die Glocke (`public/notifications.js`) zeigt „Xyntal hat dir 30 Tage Pro geschenkt“ und bekommt neue Hinweise live über Realtime (`notifications` steht in `supabase_realtime`), `/tarif` und Profil > Rechnungen laden den Tarif dabei neu. Ohne die Migration bleibt die Glocke wie bisher. Test: `tests/abo_geschenk_hinweis.sql`. Nach `20261209150000_geburtsdatum_aus_app.sql`; **noch auszuführen** |
| `supabase/migrations/20261212130000_geburtsdatum_fuer_app.sql` | Geburtsdatum für die App: `service_member_birthdate(uuid)` (nur `service_role`) gibt das Datum genau eines Profils zurück. Der App-Server fragt es nur ab, wenn eine Anmeldung mit dem Website-Konto ein Geburtsdatum braucht und keins mitkommt (neues App-Konto oder Platzhalter, z. B. nach `plan` in der Admin-Konsole), und prüft es wie ein eingegebenes. Damit fragt Profil > Rechnungen bzw. `/tarif` nicht mehr nach einem Datum, das auf der Website schon steht. `member_birthdates` bleibt für `service_role` sonst gesperrt. Nach `20261209150000_geburtsdatum_aus_app.sql`; **noch auszuführen** |
| `supabase/migrations/20261214120000_karten_eigene_angaben.sql` | Eigene Angaben auf der Karte: neue Spalte `waitlist_cards.extras` (jsonb, höchstens 12 000 Bytes; getrennt von `design`, das die App überschreibt). `save_my_card_extras(jsonb)` und `get_my_card_extras()` nur für das eigene Konto (`authenticated`, `mfa_ok()`), bereinigt über `private.card_extras_clean` (Felder, Socials nur http(s), Längen wie `card-extras.js`). Öffentlich `get_card_extras(handle)` und `get_member_cards_extras()` mit denselben Sichtbarkeitsregeln wie `get_public_card`/`get_member_cards`; Socials entfallen, wenn `card_contact_hidden` greift. Ohne die Migration zeigt die Website keine Extras und speichert sie nicht (Hinweis beim Speichern). **Noch auszuführen, vor dem Push der Website** |
| `supabase/migrations/20261218120000_karten_vorlagen.sql` | Vorlagen für Xyntal-Karten (Galerie `/vorlagen`): Tabelle `card_templates` (offizielle ohne `owner_id`, Mitglieder-Vorlagen sofort veröffentlicht), dazu `card_template_likes`, `card_template_uses`, `card_template_reports` (nur über Funktionen). Eine Vorlage ist nur das Aussehen (`theme`, `c1`, `c2`, `surface`, `shape`, `layout`, `banner` ohne eigenes Bild, `effect`, `fx`, `still`, `bg`). Neu `design.bg` (animierter Kartenhintergrund, Liste in `card_backgrounds()`: frei / Paid / Vorbild / mythisches Abzeichen) mit Wächter `waitlist_cards_bg_guard` wie bei den Effekten. RPCs: `list_card_templates`, `get_card_template`, `my_card_templates`, `share_card_template` (eigene gespeicherte Karte, Inhaltsfilter, 10 gesamt, 3 je Tag), `update_my_card_template`, `delete_my_card_template`, `like_card_template`, `report_card_template` (ab 3 Meldungen ausgeblendet), `apply_card_template` (ganz oder Teile, gesperrte Teile werden übersprungen), `admin_card_template_reports`, `admin_set_card_template_status`. 100 offizielle Xyntal-Vorlagen mit fester Reihenfolge (`pin`, zählt bei Gleichstand unter „Beliebt“). Wunsch-Links `vorlagen`/`templates` reserviert. Test: `tests/karten_vorlagen.sql`. Nach `20261210120000_karten_effekte.sql`; **noch auszuführen, erst wenn die Website die Galerie hat**
| `hosting/hetzner/` | Eigener Server (Hetzner): Website, App-Backend, HTTPS und Backups mit Docker Compose; Einrichtung und Umzug in `hosting/hetzner/README.md` |
| `ANMELDUNG-EINRICHTEN.md` | Anleitung: Brevo-SMTP einrichten; Google, Apple, Discord, LinkedIn und SMS einschalten |

## Seiten

| Adresse | Inhalt |
|---|---|
| `/` | Startseite: Einstieg, Leitsatz, Fragen und Antworten (für wen, Unterschied zu LinkedIn/Discord, Mac/Windows, was schon geht, Bewerbung, Über Xyntal), Beta-Link, Newsletter. Demo und Karten-Builder liegen auf `/demo` und `/meine-karte` |
| `/ueber-uns` | Über Xyntal: warum es Xyntal gibt, Ansatz, Stand der Beta, Bewerbung, Kontakt (früher `/brief`, leitet weiter) |
| `/mitglied-werden` | Nur noch Weiterleitung auf `/login#registrieren`: Konto anlegen geht direkt im Login-Panel (alte Links, Aliase `/register`, `/signup`, `/registrieren` und die Desktop-App landen dort) |
| `/beta` | Beta-Programm: was Tester bekommen, Bewerbung nur mit Konto. Gäste legen im selben Formular ein Konto an (E-Mail/Passwort oder Google/Apple); die Bewerbung wird bis zur E-Mail-Bestätigung im Browser zwischengespeichert und danach automatisch abgeschickt. Mitglieder sehen nur die Bewerbung oder den Stand ihrer Bewerbung; Bewerbungen erscheinen im Admin-Bereich |
| `/login` | Login als Panel in der Mitte (`public/login.css`): „Willkommen bei Xyntal“, Reiter **Einloggen / Konto anlegen** im selben Panel (`/login#registrieren` öffnet „Konto anlegen“: Name, E-Mail, Passwort mit Stärke-Anzeige, danach Bestätigungsmail), Google, Apple, Discord, LinkedIn oder Handynummer (je nachdem, was in Supabase eingeschaltet ist, siehe `ANMELDUNG-EINRICHTEN.md`), Passwort mit Anzeigen-Auge, „Passwort vergessen?“, 2FA-Code |
| `/passwort-neu` | Neues Passwort setzen (Link aus der E-Mail) |
| `/profil` | Profil bearbeiten, Passwort ändern, Konto löschen |
| `/community` | Feed: Updates, Fragen, Erfolge mit Kommentaren und Likes (Gäste sehen nur öffentliche Beiträge) |
| `/projekte` | Projekte mit offenen Rollen; Mitglieder melden sich für Rollen, Inhaber sehen die Meldungen und markieren Rollen als besetzt (`?neu=1` öffnet das Formular) |
| `/boerse` | Gesuche & Angebote mit Kontaktaufnahme (Gäste sehen nur öffentliche Einträge) |
| `/events` | Kommende und vergangene Treffen, Zu- und Absagen; Admins verwalten Termine und Teilnehmerlisten |
| `/nachrichten` | Dieselben Gespräche wie in der Xyntal-App über den App-Server (`public/pages/nachrichten.js`, `public/chat.css`): Bereiche **Alle · Privat · Teams · Gruppen** (Teams = an Arbeitsbereich oder Projekt gebundene Chats, Gruppen = öffentliche), **Gruppen entdecken** (`?entdecken=1`; Suche, Themen, „Passt zu dir“ nach Skills, Beitreten/Anfragen), Gruppen gründen mit Sichtbarkeit (privat/Arbeitsbereich/öffentlich), Beitritt (offen/Anfrage/Einladung), Thema, Stichwörtern, Höchstzahl und Voraussetzungen (Skills, Sprachen, bestätigtes Konto, Kontoalter) – geprüft auf dem App-Server (`server/src/messaging/groups.ts`, Migration 106); Beitrittsanfragen und Einladungslinks (`?gruppe=<id>&einladung=<code>`) für Inhaber/Admins in der rechten Spalte; Liste mit Filtern, Verlauf mit Einblick zur Zusammenarbeit, Gruppen, Antworten, Reaktionen, @-Erwähnungen, /projekt, GIFs, Dateien, Sprachnachrichten, Link-Vorschauen (Bild vom App-Server; YouTube, TikTok, Instagram und Vimeo spielen nach Klick an Ort und Stelle, `frame-src` in `hosting/daki/server.cjs`), Live-Updates; `?an=<Website-ID>` öffnet das Gespräch mit einem Mitglied |
| `/mitglieder` | Mitglieder mit eingerichteter, öffentlicher Xyntal-Karte (ohne Karte keine Kachel); Gäste sehen nur öffentliche |
| `/name` | Öffentliche Karte unter dem Wunsch-Link (`u.html`); vor einem Daki-Neustart leitet `404.html` dorthin weiter; Admins (`is_admin`) bekommen eine exklusive Seite: Karte mit Metallrahmen, die sich zum Mauszeiger neigt, „Offizielles Konto“ und ein „Team Xyntal“-Ausweis mit Siegel (drehender Schriftring) und Rolle/Status/Zuständig |
| `/meine-karte` | Eigene Xyntal-Karte ansehen und gestalten, Wunsch-Link und Sichtbarkeit ändern (Login nötig; eingebettet im Profil mit `?embed=1`). Export als Bild: „Als Bild speichern“ 1080 × 1350 für den Feed (`card-builder.js`, `drawCard`) und „Für Instagram-Story“ (`card-story.js`, siehe unten). Test: `tests/card-story.cjs` |
| `/profil` | Registerkarten Übersicht (Profilstärke, Kacheln je Bereich; Standard ohne Hash) · Profil & Links (Bio, Bild, eigene Links für xyntal.com/name, `link-editor.js`; `#links` springt zum Abschnitt) · Xyntal-Karte · Matching · Tarif & Rechnungen · Sicherheit (E-Mail und Passwort zum Aufklappen, 2FA, Anmeldemethoden, überall abmelden, gesperrte Mitglieder, Konto löschen) |
| `/profil#matching` | „Für besseres Matching“: Skills, Tech-Stack, Ziele, Interessen, Sprachen, Zeitzone, Verfügbarkeit, Stunden, Sichtbarkeit – gespeichert auf dem App-Server (`api.xyntal.de`), dieselben Daten wie in der Desktop-App (`public/app-api.js`, `public/pages/profil-matching.js`) |
| `/arbeitsstil` | Arbeitsstil-Test der App (28 Blöcke, je vier Aussagen in eine Rangfolge 1–4 bringen; Rang-Logik in `public/pages/arbeitsstil-rang.js`, Test: `tests/arbeitsstil-rang.cjs`), ausgewertet auf dem App-Server |
| `/matching` | Öffentliche Erklärung, wie die Passung berechnet wird (zehn Bereiche, Gewichte je Art der Zusammenarbeit, Plus/Minus, Risiko und Aussagekraft, Auswahl der Vorschläge) – bei Änderungen an `server/src/matching/scoring.ts` mitziehen |
| `/fuer-dich` | Vorschläge aus dem Matching des App-Servers mit Erklärung, Speichern, „Passt nicht“ und „Nachricht schreiben“; `xyntal.com/name` zeigt angemeldeten Mitgliedern zusätzlich „Eure Passung“ |
| `/preise` | Preise (`public/preise.html`, `public/pages/preise.js`, `public/preise.css`; gemeinsame Bausteine in `public/tarife.css` und `public/pages/tarife-kit.js`, auch `/en/preise`): Beta-Banner, dann `#tarife` als Funktionsvergleich – eine echte Tabelle mit Kopfkarten (Name, Kurztext, Preis, Hinweiszeile, Knopf), Umschalter **Einzelpersonen \| Firmen** (`#firmen` öffnet Firmen) und **Monatlich \| Jährlich** (Hinweis „N Monate gratis“ aus den Preisen gerechnet; bei Firmen unsichtbar). Einzelpersonen: alle Tarife ohne `businessOnly`/`contactSales`, Pro hervorgehoben; Firmen: Business (hervorgehoben), Enterprise, Enterprise+ – fehlen die Enterprise-Tarife (`ENTERPRISE_PLANS=0`), nur die vorhandenen Spalten. Preise und Grenzen aus `GET /billing/plans`, KI als „etwa N Anfragen“ wie in `#guthaben`; Werte, die der Katalog nur als Leistungstext kennt (Ordner, Claude-Modelle, Verlauf, Xchange-Rolle, Vertrag), stehen in `FEATS` in `preise.js` und müssen zu `PLANS` in `server/src/billing/routes.ts` passen. Ab 1200 px alle Spalten, schmaler ein Tarif zur Zeit (Auswahl über der Tabelle, keine Seitwärts-Wischerei). Danach KI-Guthaben, Kante zu `/unternehmen`, Fragen. Test: `node tests/preise-vergleich.cjs` |
| `/unternehmen` | Xyntal für Firmen (`public/pages/unternehmen.js`, `public/unternehmen.css`; gemeinsame Bausteine mit `/preise` in `public/tarife.css` und `public/pages/tarife-kit.js`): was Xyntal ersetzt, Ersparnis-Rechner (Personen × heutige Kosten pro Kopf gegen den passenden Tarif aus `GET /billing/plans`, mit eingebautem Rückfall-Katalog), Firmentarife Ultra/Business/Enterprise/Enterprise+ mit Preis pro Person, Anfrage für 30 Tage Test (`POST /site/sales-inquiry` des App-Servers, ohne Server öffnet sich eine fertige E-Mail). Aliase `/firmen`, `/business`, `/enterprise` |
| `/tarif` | Tarif und KI-Guthaben des App-Kontos (`GET /billing` des App-Servers): Ablauf, Monatsbudget, Guthaben aufladen, Grenzen des Tarifs mit Verbrauch (Automationen, Agenten, Rollen, Verlauf, Versionen, Papierkorb, gemerkte Personen), Upgrade für Free-Konten und das Stripe-Abo-Portal; Stripe schickt danach mit `?checkout=…` hierher zurück |
| Herkunft & Feedback | `public/prompts.js` auf Profil, Für dich, Nachrichten, Tarif und Arbeitsstil: einmal „Wie bist du auf Xyntal aufmerksam geworden?“, später „Wie hilfreich ist Xyntal für dich?“ (frühestens nach 7 Tagen, höchstens alle 30 Tage – über App und Website zusammen; Logik im App-Server, `GET /me/prompts`). Auswertung im Admin unter **Feedback & Herkunft** |
| `https://admin.xyntal.de/` | Nur unter eigener Adresse (auf xyntal.com liefern `/admin` und die Admin-Skripte 404); davor Cloudflare Access, Einrichtung in `hosting/hetzner/README.md`. Derselbe Admin-Bereich wie in der Xyntal-App, über den App-Server (`public/pages/admin-platform.js`, `app-api.js`): Übersicht, Nutzer (Sperren, Verwarnen, Stummschalten, 2FA, Sitzungen, Staff-Rollen, Notizen), Konsole (`user`, `ban`, `warn`, `mute`, `kick`, `alts`, `note`, `audit` …), Projekte und Arbeitsbereiche nach Inhaber gruppiert, Support-Tickets, Meldungen, Nachrichtenzugriff, Sicherheit je Konto, KI, Matching, Systemzustand, Ankündigungen, Audit-Log; Weltkarte der Mitgliederländer aus `public/world-geo.js` (Kopie von `qml/components/WorldGeo.js` der App) – sichtbar für Konten mit Staff-Rolle auf dem App-Server. Dazu die Website-Gruppe (`public/pages/admin.js`, Supabase): Warteliste & Beta, Mitglieder freischalten, Karten, Archiv, Newsletter – sichtbar für `profiles.is_admin` |

## Design und Sprachen

- **Look:** „Xyntal OS“ – dunkles Terminal mit dem Logo-Verlauf Lila/Pink → Blau → Cyan. Die gemeinsame Ebene für alle Seiten steckt in `public/cosmos.css` und `public/cosmos.js` (Neon-Netzwerk im Hintergrund, Entschlüsseln von Überschriften, interaktive Konsole im Hero der Startseite mit Befehlen wie `help`, `join`, `demo`, `lang en`).
- **Breakpoints:** Neue CSS-Regeln richten sich nach 560, 760 und 1024 px; bestehende Regeln bleiben unverändert.
- **Ankündigungen:** Was Staff in der App oder unter `/admin` → Ankündigungen veröffentlicht, sehen angemeldete Mitglieder auf jeder Seite als Banner unter der Kopfzeile (`public/announcements.js`, geladen von `account-menu.js`; Quelle `GET /announcements/active` des App-Servers). Weggeklickte Banner merkt sich der Browser.
- **Deutsch/Englisch:** Umschalter DE/EN oben in der Kopfzeile aller Seiten (zwischen Suche und „Bewerben“; bis 1000 px nur die andere Sprache als runder Knopf), Standard ist Deutsch, die Wahl merkt sich der Browser (`localStorage` „xyntal-lang“). `public/i18n.js` tauscht Texte aus, `public/i18n-en.js` ist das Wörterbuch (deutscher Text → englischer Text, plus Muster für Texte mit Zahlen/Namen). Die Startseite lädt das Wörterbuch nicht: Dort führt „EN“ zu `/en` (vom Server übersetzt), „DE“ zurück zu `/`. Aussehen: `public/site-header.css` (Unterseiten) und `public/css/neu.css` (Startseite).
- **App-Bilder auf Englisch:** Liegt unter `public/assets/img/en/` eine Datei mit demselben Namen wie in `public/assets/img/`, zeigt die englische Seite (`/en`) diese (der Server tauscht die Adresse beim Übersetzen). Aufgenommen aus der App 0.2.28 mit englischer Oberfläche und Beispieldaten (Mia Hoffmann, Loopr-Team, Selin Kaya, Tom Berger). Die Zoom-Fahrt der Matching-Szene hat für Englisch eigene Koordinaten in `public/js/neu.js`.
- **Neue Texte:** Wer einen deutschen Text ändert oder neu einbaut, ergänzt die englische Fassung in `i18n-en.js` – sonst bleibt er in der englischen Ansicht deutsch. Bereiche mit `data-no-i18n` werden nicht übersetzt.

## Admin werden

1. Auf `/beta` ein Konto anlegen (Konto und Bewerbung in einem Schritt) und die E-Mail bestätigen.
2. Im Supabase-Dashboard → SQL Editor ausführen:

```sql
update public.profiles
set is_admin = true, status = 'approved'
where id = (select id from auth.users where email = 'deine@email.de');
```

## Online

Die Website wird bei **Daki** gehostet. **https://xyntal.com/** und **https://www.xyntal.com/**
sind über den verschlüsselten Cloudflare-Tunnel `xyntal-daki` mit Daki verbunden.
IONOS bleibt der Domain-Registrar; DNS liegt bei Cloudflare. Nach der erstmaligen Umstellung
müssen DNS-Verteilung und die automatische Ausstellung des Cloudflare-Zertifikats abgeschlossen sein.
Details zum Betrieb stehen in `hosting/daki/README.md`.

Daki prüft den öffentlichen Branch `main` alle 30 Sekunden und übernimmt `public/`
automatisch. Bei einem Abruffehler bleibt die bisherige Version online.
Änderungen veröffentlichen (auf `main`):

```sh
git add -A && git commit -m "Beschreibung der Änderung"
git push
```

Nach etwa 30 Sekunden plus Übertragungszeit ist die neue Version online.
Der Endpunkt `/__deployment` zeigt den veröffentlichten Git-Commit — auf `xyntal.com`.
Auf `admin.xyntal.de` antwortet er mit 404, und auch der Header `X-Xyntal-Commit` entfällt dort:
Vor dem Admin-Host steht kein Schutz (siehe `hosting/hetzner/README.md`), und der ausgerollte
Commit verrät unangemeldet, welcher Quelltext gerade läuft.
Ein Push nach `gh-pages` ist für die Daki-Website nicht erforderlich.

Wenn du `style.css` oder eine `.js`-Datei änderst, erhöhe die Versionsnummer `?v=…` in den HTML-Dateien (z. B. von `?v=3` auf `?v=4`), damit Browser die neue Datei laden statt der zwischengespeicherten.

In Supabase (Authentication → URL Configuration) sind `https://xyntal.com/` als Site URL
sowie `https://xyntal.com/**`, `https://www.xyntal.com/**` und `http://localhost:4173/**` als Redirect URLs eingetragen.
Bei einer eigenen Domain beides dort ergänzen.

Alle Links in `public/` sind relativ (`community` statt `/community`), damit die Seite auch im Unterordner `/xyntal/` funktioniert.

## Wichtig

- Den **secret / service_role key** von Supabase nie in die Website einbauen.
- Der eingebaute Mailversand von Supabase ist nur zum Testen gedacht: wenige Mails pro Stunde und
  laut Supabase nur an Mitglieder deines Supabase-Teams. Vor dem Start einen eigenen Mail-Dienst
  (z. B. Brevo, Resend) unter **Authentication → Emails → SMTP Settings** eintragen.

## Weihnachtsgeschenke einspielen

Auf der Startseite kann jedes Konto bis 24.12.2026, 23:59 Uhr ein Geschenk öffnen (`public/xmas-gifts.js`). Ohne die
Migration zeigt ein Klick „Das hat nicht geklappt“, deshalb erst die Datenbank, dann die Website veröffentlichen.

1. Auf `xyntal-db` den Stand holen (`cd /opt/xyntal/site && git pull`) und die Migration einspielen:
   `docker exec -i supabase-db psql -U supabase_admin -d postgres -v ON_ERROR_STOP=1 < supabase/migrations/20261206120000_weihnachtsgeschenke.sql`
   Sie bricht mit Meldung ab, wenn Rechte oder RLS danach nicht stimmen, und darf mehrfach laufen.
2. Test vorher lokal in einer leeren Datenbank: `psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/weihnachtsgeschenke.sql`.
   Erwartete letzte Ausgabe: `weihnachtsgeschenke ok`. Website-Teil: `node tests/xmas-gifts.cjs` (`xmas-gifts ok`).
3. Die Coupons für den Rabatt legt der App-Server selbst an; er fragt `get_my_xmas_gift` und zieht den Rabatt an der Kasse ab.

Wer was gezogen hat:
`docker exec -i supabase-db psql -U supabase_admin -d postgres -c "select percent, count(*) from public.xmas_gift_claims group by percent order by percent;"`

## Noch offen

- Instagram- und LinkedIn-Links im Footer von `public/index.html`
- Impressum und vollständige Datenschutzerklärung in `public/impressum.html` (Supabase als Dienstleister nennen)
- AGB (`public/agb.html`, `/agb`) und Widerrufsbelehrung (`public/widerruf.html`, `/widerruf`) sind seit 05.11.2026 online, erzeugt aus `docs/rechtliches/AGB-ENTWURF.md` und `WIDERRUF-ENTWURF.md`; noch anwaltlich prüfen lassen und Änderungen in beiden Fassungen nachziehen
- Newsletter versenden: Adressen im Admin als CSV exportieren und z. B. in Brevo oder MailerLite importieren

## Projekte aktivieren

`supabase/009_projects.sql` einmal komplett im Supabase SQL Editor ausführen (läuft als Transaktion).
Bis dahin zeigt `/projekte` den Hinweis „Projekte werden gerade eingerichtet“, der Rest der Seite
funktioniert normal.

- Gäste sehen öffentliche Projekte, freigeschaltete Mitglieder alle.
- Projekte und Rollen anlegen dürfen nur freigeschaltete Mitglieder, höchstens acht Rollen pro Projekt.
- Meldungen („Ich wäre dabei“) sehen nur die meldende Person und der Projektinhaber; für eigene Projekte,
  besetzte Rollen und geschlossene Projekte sind keine Meldungen möglich.
- Wird ein Konto gelöscht, verschwinden seine Projekte, Rollen und Meldungen mit.

SQL-Regressionstest in einer **leeren, separaten lokalen PostgreSQL-Datenbank** (mit Rollen `anon` und
`authenticated`): `psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/projects.sql`. Erwartete letzte Ausgabe: `projects ok`.

Die Demo auf der Startseite gibt die Rollen des Demo-Teams über den lokalen Browser-Speicher
(`xyntal-wunschrollen`) als Vorschlag an das Projektformular weiter.
Das Vorschaubild für geteilte Links ist `public/og-image.jpg` (1200 × 630).

## Benachrichtigungen aktivieren

`supabase/004_notifications.sql` wurde am 20.10.2026 im Xyntal-Projekt erfolgreich
ausgeführt. RLS, beide Policies, alle drei Trigger und die eingeschränkten
Client-Rechte wurden danach per SQL geprüft. Für weitere Umgebungen nach den
bestehenden Migrationen einmal komplett im Supabase SQL Editor ausführen. Sie läuft als Transaktion. Nicht erneut ausführen,
wenn sie schon erfolgreich war. Die Website blendet die Glocke aus, solange die
Tabelle noch fehlt. Es werden nur neue Aktivitäten nach der Migration erfasst.

Freigeschaltete Mitglieder erhalten Hinweise für Direktnachrichten und Kommentare
anderer Mitglieder unter ihren eigenen Beiträgen. Die Glocke zeigt die letzten 30
Hinweise sowie die Gesamtzahl ungelesener Hinweise. Aktualisierung beim Öffnen,
beim Zurückkehren in den Tab und alle 30 Sekunden bei sichtbarem Tab. Keine
Browser-Push- oder E-Mail-Benachrichtigungen. Nachrichteninhalte werden nicht
zusätzlich in der Hinweistabelle gespeichert. „Alle gelesen“ markiert die Hinweise;
die Unterhaltung selbst wird erst beim Öffnen in Nachrichten als gelesen markiert.

SQL-Regressionstest: in einer **leeren, separaten lokalen PostgreSQL-Datenbank**
aus dem Repository-Ordner mit `psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/notifications.sql`
ausführen. Niemals gegen das produktive Supabase-Projekt ausführen: Der Test
legt vereinfachte Tabellen und Testrollen an.

Mailversand: Am 20.10.2026 wurde Brevo-SMTP in Supabase gespeichert und der Empfang
einer Passwort-Reset-Mail vom Betreiber bestätigt. Eine Neuregistrierung mit
Bestätigung und das vollständige Zurücksetzen eines Passworts sind separat noch
zu prüfen. Die Gmail-Absenderadresse ist bei Brevo verifiziert; eine eigene
Absenderdomain ist noch nicht eingerichtet.

## Profilbilder

Unter **Mein Profil** ein JPG, PNG oder WebP bis 8 MB direkt auf den Avatar ziehen
oder den Avatar doppelklicken und eine Datei auswählen. Das Bild wird mittig
quadratisch zugeschnitten und automatisch gespeichert (auch per Enter/Leertaste auswählbar).
Die Website kodiert das Bild neu als JPEG (512 × 512 Pixel, ohne ursprüngliche
Dateimetadaten). Der private Storage-Bucket `avatars` akzeptiert nur JPEG bis 1 MB.
Die Website nutzt Downloads mit RLS und lokale Blob-URLs, keine öffentlichen
Storage-URLs oder weitergebbaren Signed URLs. Bereits heruntergeladene Bilder
lassen sich beim Empfänger nicht nachträglich zurückholen.

`005_profile_avatars.sql` wurde am 20.10.2026 im Xyntal-Projekt ausgeführt;
Bucket-Einstellungen, RLS, Policies und Spaltenrechte wurden per SQL geprüft.
Öffentliche freigeschaltete Profile haben öffentlich sichtbare Bilder. Bei
privaten Profilen dürfen nur freigeschaltete Mitglieder, der Eigentümer und
Admins zugreifen. Nicht freigeschaltete Nutzer können ihr eigenes Bild bearbeiten.
Eigene, nicht mehr verknüpfte Uploads bleiben ausschließlich dem Eigentümer und
Admins zugänglich. Jeder Upload bekommt einen neuen Dateinamen; Überschreiben
ist nicht erlaubt. Fehlerhafte oder nicht erreichbare Bilder zeigen Initialen.

Ersetzen und Entfernen räumt die alte Datei über die Storage-API auf. Bei einem
Aufräumfehler bietet der Editor einen erneuten Versuch an. Vor einer Konto-
oder Admin-Mitgliedslöschung räumt die Website alle Bilder des Mitglieds auf.
Bei Löschungen direkt im Supabase-Dashboard müssen die Storage-Dateien ebenfalls
zuerst über Storage entfernt werden; SQL-DELETE auf `storage.objects` löscht
keine eigentlichen Dateien. Falls ein Kontolöschen nach der Dateibereinigung
fehlschlägt, bleibt das Konto erhalten, die Bilder sind jedoch bereits entfernt.

Prüfung: Browserabläufe mit lokal simuliertem Speicher (Auswahl, Speichern,
Ersetzen, Dateiaufräumen, Entfernen, ungültiger Dateityp), Desktop und 375 px,
keine Konsolenfehler. Ein echtes Nutzerfoto wurde dafür nicht hochgeladen.
Der Security Advisor zeigte keine Fehler und Warnungen zu bestehenden
Tabellen/Funktionen, keine zum neuen Profilbild-Speicher.

`tests/avatars.sql` prüft die Rechte in einer **separaten leeren lokalen**
PostgreSQL-Datenbank mit den Rollen `anon` und `authenticated`:
`psql -v ON_ERROR_STOP=1 -d AVATAR_TESTDATENBANK -f tests/avatars.sql`.
Der Test simuliert Storage-Tabellen; niemals im produktiven Projekt ausführen.

## Mehrere Treffen und Zusagen

Auf `/events` können Gäste öffentliche Treffen ansehen. Freigeschaltete Mitglieder
sehen auch interne Treffen, können **Ich bin dabei** wählen und die Zusage wieder
zurücknehmen. Pro Mitglied und Treffen gibt es maximal eine Zusage. Nach Beginn
oder Absage des Treffens lässt der Server keine neuen Zusagen zu; bestehende
Zusagen lassen sich weiterhin zurücknehmen. Andere Besucher sehen nur die Anzahl
zusagender Mitglieder, keine Namen.

Als Admin unter `/admin` im Reiter **Treffen** auf **Treffen verwalten** klicken
(oder `/events?verwalten=1` öffnen). Dort lassen sich Titel, Datum/Uhrzeit, Ort,
Adresse, Beschreibung und öffentliche Sichtbarkeit bearbeiten. **Zusagen ansehen**
zeigt die Teilnehmerliste ausschließlich Admins. **Treffen absagen** braucht zwei
Klicks; Termine und Zusagen werden dabei als Historie behalten. Kein endgültiges
Löschen und kein automatischer E-Mail-Versand für Terminänderungen/Absagen.
Der Hinweis im Editor erinnert daran, Teilnehmende persönlich zu informieren.

Die Datumseingabe nutzt die dort angezeigte Geräte-Zeitzone und speichert UTC;
die Terminliste zeigt konsequent `Europe/Berlin` (mit Sommer-/Winterzeit).
Die Seite lädt 30 Termine je Seite und bietet weitere Seiten an. Eine manuelle
Aktualisierung ist vorhanden. Auf der Startseite erscheinen die nächsten drei
sichtbaren, nicht abgesagten Treffen. In Produktion werden keine Demo-Termine
angelegt. Die Beispieltermine in den Screenshots sind ausschließlich lokale Testdaten.

`006_events.sql` wurde am 20.10.2026 ausgeführt. Beide Tabellen haben RLS und
gezielte Grants. `set_event_attendance` prüft Freigabe und Terminstatus selbst,
schreibt nur für `auth.uid()` und sperrt die Eventzeile gegen parallele Absagen.
`event_counts` liefert nur Summen zu den für den Aufrufer sichtbaren Treffen.
Client-Rollen dürfen `event_rsvps` nicht direkt beschreiben; Teilnehmerlisten
sind per RLS auf den eigenen Datensatz bzw. Admins eingeschränkt.

`next_event` und `event_signups` bleiben als Altbestand erhalten. Die neue Seite
schreibt nicht mehr in diese Tabellen. Frühere Anmeldungen sind im Admin-Bereich
als Archiv verfügbar. Bei der Umstellung war kein konkreter Alttermin eingetragen
und es gab keine alten Anmeldungen. Ein unbekanntes Textdatum wird grundsätzlich
nicht automatisch als neuer Termin interpretiert.

Prüfung: `tests/events.sql` in einer **separaten leeren lokalen PostgreSQL-DB**
mit vorhandenen Rollen `anon`/`authenticated` ausführen. Der Test prüft Sichtbarkeit,
Adminrechte, Schutz der Teilnehmernamen, doppelte Zusagen, Zurücknehmen sowie
abgesagte/vergangene Treffen. Anschließend kann `tests/events-race.py` in derselben
lokalen Testumgebung laufen (`127.0.0.1:55439`, Datenbank `events_test`): es prüft eine
parallel zur Absage wartende Zusage. **Nie gegen das produktive Projekt ausführen.**
Die Browserabläufe wurden mit lokal simulierten Daten für Admins, Mitglieder
und Gäste sowie bei 375 px und Desktop geprüft. Echte Termine werden vom Betreiber
angelegt; ein echter zweiter Teilnehmer war für diesen Test nicht verfügbar.

Live-Nachprüfung der Event-Migration: alle acht SQL-Checks bestanden; anonyme
REST-Anfragen auf die Terminliste und Zählfunktion erfolgreich, Teilnehmerdaten
für Gäste mit HTTP 401 gesperrt. Der Security Advisor zeigte keine Fehler.
Er markiert die beiden bewusst aufrufbaren `SECURITY DEFINER`-RPCs als Warnungen:
`event_counts` liefert ausschließlich gefilterte Summen, `set_event_attendance`
prüft den angemeldeten Nutzer und dessen Freigabe. Diese Aufrufrechte sind für
die beschriebenen Funktionen erforderlich; die Berechtigungen und Schutzfälle
sind durch die SQL-Tests abgedeckt.

## Xyntal-Karten (Karten-Builder auf der Startseite)

Besucher bauen auf der Startseite ihre Karte (Vorname, Bereich, Skills, Zeit, was sie suchen, ein Satz).
Die Karte bleibt im Browser (`localStorage` „xyntal-karte“) und lässt sich als Bild speichern oder teilen.
Wer sich in die Warteliste einträgt und „Meine Karte mitschicken“ anhakt, landet zusätzlich in Supabase.

Einrichten: `supabase/011_waitlist_cards.sql` und danach `supabase/012_waitlist_cards_more.sql` je einmal komplett im Supabase SQL Editor ausführen (laufen als Transaktion).
Die Karte ist frei gestaltbar (Farben, hell/dunkel, Layout, Fotoform, Reihenfolge und Sichtbarkeit der Blöcke) und kann ein Foto enthalten. Foto und Gestaltung bleiben im Browser; mitgeschickt werden nur die Angaben.
Bis dahin funktioniert die Warteliste normal; die Karte wird nur nicht gespeichert.

- Gäste können Karten nur über `submit_waitlist_card()` speichern, nicht lesen.
- Eine Karte lässt sich nur 30 Minuten nach dem ersten Eintrag noch ändern, damit niemand fremde Karten überschreibt.
- Im Admin-Bereich gibt es den Reiter **Karten**: Filter nach Bereich bzw. „Haben eine Idee“ / „Wollen mitbauen“,
  Stand (Neu, Kontaktiert, Gematcht), eine Notiz pro Karte (speichert beim Verlassen des Feldes) und CSV-Export.

SQL-Regressionstest in einer **leeren, separaten lokalen PostgreSQL-Datenbank** mit den Rollen `anon` und `authenticated`:
`psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/waitlist_cards.sql`. Erwartete letzte Ausgabe: `waitlist cards ok`.

## Admin und Beta-Verwaltung

`/admin` ist ausschließlich für bestehende Admin-Konten zugänglich. Die neue Übersicht
zeigt die bestätigte Brevo-Gesamtzahl getrennt von Karten und Beta-Bewerbungen.
Wer auf dem App-Server eine Staff-Rolle hat, sieht den Eintrag „Admin-Bereich“ im Kontomenü
(`account-menu.js` fragt `XyntalApp.me` still ab) auch ohne `profiles.is_admin`.
Mitglieder und Karten sind durchsuchbar. Beta-Bewerbungen bieten Suche, Bereichs-
und Statusfilter, Sortierung, 15 Einträge pro Seite, interne Notizen und CSV-Export.
Jeder Statuswechsel außer „Neu“ schickt dem Bewerber eine Status-Mail über IONOS
(siehe `hosting/daki/README.md`, Abschnitt Status-Mails); „Angenommen“ setzt den Beta-Tester-Badge.

Die Erweiterung für Beta-Bewerbungen steht unter
`supabase/migrations/20261025210417_beta_admin_workflow.sql`. Lesen, Bearbeiten und
Löschen sind per RLS auf Admins beschränkt; direkte anonyme Tabellenzugriffe sind
gesperrt. Seit `supabase/migrations/20261103120000_beta_requires_account.sql` ist die Bewerbung
an ein Konto gebunden: `apply_for_beta` ist nur für eingeloggte Nutzer aufrufbar, nimmt
Name und E-Mail aus dem Konto und speichert die `user_id` an der Bewerbung (eine pro
Konto). `get_my_beta_application` zeigt Mitgliedern nur Stand und Datum der eigenen
Bewerbung, nie die Admin-Notiz. Alte Bewerbungen ohne Konto bleiben erhalten und
werden beim nächsten Login über die E-Mail dem Konto zugeordnet; im Admin-Bereich
stehen sie als „ohne Konto (alt)“. Seit
`supabase/migrations/20261103130000_beta_accepted_sets_badge.sql` setzt der Status
„angenommen“ per Trigger den Beta-Tester-Badge am verknüpften Konto (und damit die
Desktop-Downloads im Profil); wechselt der Status wieder weg, wird der Badge entfernt.
Der Badge lässt sich zusätzlich weiterhin von Hand am Mitglied setzen.

Seit `supabase/migrations/20261103160000_account_requires_beta_application.sql` gilt die
Umkehrung: **Die Bewerbung ist Pflicht für jedes Konto.** `/mitglied-werden` leitet nur noch auf
`/beta` weiter, alle „Konto anlegen“-Links führen dorthin. Weil Google, Apple, LinkedIn und SMS
(auf `/login`) das Konto trotzdem vor der Bewerbung anlegen, prüft `beta_application_required()`,
ob einem Konto die Bewerbung fehlt: `is_active_member()` (Projekte, Nachrichten, Kommentare) ist
dann `false`, und `currentMember()` in `public/app.js` schickt solche Konten auf jeder
Mitgliederseite nach `/beta?pflicht=1`, wo nur noch die Bewerbung auszufüllen ist. Betroffen sind
Konten, die ab dem 3. 11. 2026 18:00 UTC angelegt wurden; ältere Konten bleiben unberührt. Alte
Bewerbungen ohne Konto zählen über die E-Mail-Adresse.

**Gutscheine** (`public/pages/admin-vouchers.js`, Reiter „Gutscheine“, Recht `billing.manage`): Codes für
Tage in einem bezahlten Tarif oder für KI-Guthaben anlegen, begrenzen (wie oft einlösbar, gültig ab/bis),
pausieren und löschen; die Liste zeigt, wie oft und von wem ein Code eingelöst wurde. Die Daten liegen auf dem
App-Server (`server/src/billing/vouchers.ts`, Migration `115_vouchers.sql` im App-Repository), derselbe Bereich
steht in der App unter Admin → Gutscheine. Eingelöst wird auf `/tarif` („Gutschein einlösen“) oder in der App
unter Einstellungen → Tarif. Test: `node tests/admin-vouchers.cjs`.

UI-Logik prüfen: `node tests/admin-ui.cjs` (Beispieldaten, keine Live-Datenbank).
Karten → „Nicht in der Mitgliederliste“ samt Grund (`public/pages/admin-card-list.js`, gemessen an `get_member_cards()`): `node tests/admin-card-reason.cjs`.
Öffentlicher Testablauf und Feedback: `/beta#testen`.
