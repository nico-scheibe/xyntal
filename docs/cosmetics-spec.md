# Prompt: Xyntal Cosmetics – Design-Pakete einbauen

> Diesen Text komplett an deinen Coding-Agenten geben (z. B. Claude Code im Xyntal-Projekt).
> Im selben Ordner liegen `assets-download.sh` (lädt alle Bilder) und `referenz/` (die Design-Vorlagen als HTML).

---

## Ziel

Baue in Xyntal ein **Cosmetics-System** (Design-Pakete), mit dem Nutzer ihr Profil gestalten können – ähnlich wie Profil-Designs in großen Community-Apps, aber mit eigenen Xyntal-Motiven.
Wichtig: **Jedes Design ist ein eigenständiges Teil**, und **jeder Rahmen lässt sich auf jeden Bereich anwenden** (Avatar, Xyntal-Karte, Profilseite, Namensschild, Chat-Nachricht, Banner). Nichts darf fest an einen einzigen Bereich gekoppelt sein.

Pakete ändern **nur das Aussehen**. Reichweite, Suche und alle Funktionen bleiben für alle gleich.

Passe alles an den bestehenden Stack der Xyntal-App (Mac + Windows) an. Erfinde keine neuen Frameworks, wenn das Projekt schon eins nutzt.

---

## 1. Bereiche (Areas)

Jedes Teil wird auf einen oder mehrere dieser Bereiche gelegt:

| Area-ID | Was | Form |
|---|---|---|
| `avatar` | Profilbild überall (Karte, Profil, Chat, Listen, Suche) | rund |
| `card` | Xyntal-Karte (Suche, Entdecken, Vorschau) | Rechteck, Hochformat |
| `profile` | Profilseite (Header + Inhalt) | Rechteck, breit |
| `nameplate` | Namensschild in Mitgliederlisten, Workspace-Listen | Leiste, sehr breit |
| `message` | Chat-Nachricht / Sprechblase | Rechteck, variabel |
| `banner` | Banner oben auf Karte und Profil | breit |
| `publicPage` | öffentliche Seite xyntal.com/username | Seite |

---

## 2. Teil-Typen (Slots)

| Typ | Beschreibung | Standard-Area | darf auch auf |
|---|---|---|---|
| `avatarDecoration` | Ring/Ornament um das runde Profilbild | `avatar` | überall wo ein Avatar erscheint, jede Größe |
| `frame` | Rahmen um eine Fläche | `card` | `profile`, `message`, `nameplate`, `banner`, `publicPage` |
| `nameplate` | Kunst-Leiste hinter dem Namen | `nameplate` | als Akzent im `profile`-Header |
| `profileEffect` | große Illustration/Animation über der Karte | `card` | `profile`, `publicPage` |
| `messageStyle` | verzierte Sprechblase | `message` | als `frame` auf `card` |
| `banner` | Banner-Bild | `banner` | `publicPage`-Header, Hintergrund vom `nameplate` |
| `theme` | Farbthema der ganzen Karte (Verlauf, Akzent, Namens-Schimmer) | `card` | `profile`, `publicPage` |

Der Nutzer rüstet pro Slot genau ein Teil aus. **Zusätzlich** kann er pro Area überschreiben, welcher Rahmen dort benutzt wird (z. B. Dornenrose-Rahmen auf der Karte, X-Siegel-Rahmen auf Chat-Nachrichten).

---

## 3. Rahmen-Engine – ein Rahmen für alle Bereiche (Kernanforderung)

Baue **eine** Komponente `FramedSurface` (Name an Projekt anpassen):

```
<FramedSurface frameId="dornenrose" area="message"> …Inhalt… </FramedSurface>
```

Sie muss jede Rahmen-Grafik auf jede Größe/Form bringen. Drei Modi, pro Asset in den Metadaten festgelegt:

1. **`nineSlice`** (Standard): CSS `border-image` bzw. 9-Slice-Rendering. Ecken bleiben unverzerrt, Kanten werden `round`/`stretch` gekachelt. Insets (oben/rechts/unten/links in px des Originals) stehen in den Metadaten.
2. **`corners`**: Für Rahmen, deren Kanten nicht gut kacheln. Nur die 4 Ecken als ausgeschnittene Bilder platzieren, die Kanten als dünne Linie in passender Farbe (CSS) zeichnen.
3. **`fit`**: Ganze Grafik skalieren – nur wenn das Seitenverhältnis der Fläche nah am Original ist (±15 %).

Automatisch wählen: `nineSlice` → falls die Fläche extrem breit/flach ist (z. B. `nameplate`, kurze `message`) → `corners`.
Ecken skalieren mit der Flächengröße, aber mit Min/Max-Größe (z. B. Ecke 24–72 px), damit kleine Chat-Blasen nicht überladen wirken.

**Pflicht:** Schreibe ein Skript, das für jedes Rahmen-Asset die Alpha-Kanäle analysiert und die 9-Slice-Insets + Eck-Ausschnitte automatisch erzeugt (z. B. Node + sharp oder Python + Pillow). Ergebnis in `cosmetics.json`. Danach jeden Rahmen auf allen Areas rendern und Screenshots vergleichen; Insets bei Bedarf von Hand nachjustieren.

Avatar-Dekorationen: quadratisch, zentriert auf dem Avatar, **Größe = Avatar-Durchmesser × 1,57** (Vorlage: Avatar 140 px → Deko 220 px), `pointer-events: none`, darf über den Kartenrand ragen. Muss bei 24 px (Chat-Liste) bis 168 px (öffentliche Seite) gut aussehen; unter 32 px automatisch eine vereinfachte/kleinere Version oder nur den Ring zeigen.

Profil-Effekte: Ebene **über** der Karte, `pointer-events: none`, `overflow: hidden` mit dem Kartenradius. Einmal beim Öffnen abspielen (Einblenden/Hochfliegen ~1,5 s) und danach dezent stehen lassen oder sanft animieren.

Nachrichten-Designs: Sprechblase bleibt lesbar – Text immer auf ruhiger Fläche (leicht abgedunkelt), Kontrast mindestens 4.5:1. Schwanz der Blase spiegeln, wenn die Nachricht rechts steht (eigene Nachricht).

---

## 4. Die Pakete

### A) Noir-Kollektion (Bilder, mit KI erzeugt, schwarz-weiße Tusche, transparenter Hintergrund)

Jedes Paket hat 5 Teile. Dateinamen = wie im Download-Skript.

| Paket | Avatar-Deko | Rahmen | Namensschild | Profil-Effekt | Nachrichten-Design |
|---|---|---|---|---|---|
| **Rabenschwinge** – Rabenflügel, Federn, Rabenschädel | `noir/rabenschwinge/avatar-deko.png` | `…/rahmen.png` | `…/namensschild.png` | `…/effekt.png` | `…/nachricht.png` |
| **Dornenrose** – Dornenranken, weiße Rosen, Tintentropfen | `noir/dornenrose/…` | | | | |
| **Mondsichel** – schlafender Mond, Sterne, Tintenwolken | `noir/mondsichel/…` | | | | |
| **X-Siegel** – Schmiedeeisen, zerbrochene Ketten, Krone mit Xyntal-X | `noir/x-siegel/…` | | | | |

Formate: Avatar-Deko 1:1, Rahmen 3:4, Namensschild 21:9 (Motiv rechts, läuft nach links aus), Effekt 9:16, Nachricht 21:9.

Animation für Noir-Teile (dezent, per CSS): Avatar-Deko leicht „atmen“ (scale 1 → 1.02), Effekt beim Öffnen von unten einblenden + leichtes Schweben, Namensschild beim Hover leicht nach links gleiten. Immer `prefers-reduced-motion` respektieren.

### B) Farb-Pakete (aus Code, siehe `referenz/`)

- **Aurora** (Xyntal-Verlauf Lila #B44CFF → Indigo #5B6CFF → Cyan #22D3EE, Fläche #151228, Nacht #0D0B1A): Profil-Banner mit Sternen, Verlauf-Avatar-Ring, Badge „AURORA“, Buttons, Tags. Vorlagen: `referenz/Main.dc.html`, `Cards.dc.html`, `Profile-Aurora.dc.html`.
- **Premium-Profile** (`referenz/Showcase.dc.html`) – drei Komplett-Looks mit animiertem Rahmen (rotierender Conic-Verlauf), illustriertem SVG-Banner, Avatar-Deko, schimmerndem Namen, Effekt über der Karte, Namensschild:
  - **Nordlicht**: Polarlichter über Bergen, Orbit-Monde, Sternenfunkeln. Banner-Bild: `banner/nordlicht.png`
  - **Neon City**: Synthwave-Sonne, Skyline, Gitterboden, Cyber-Halo, Datenregen. Banner-Bild: `banner/neon-city.png`
  - **Glut**: Vulkan mit Lava, Flammenring, Funkenflug. Banner-Bild: `banner/glut.png`
- **Avatar-Dekorationen aus SVG** (`referenz/Decorations.dc.html`): Orbit, Sternenkrone, Flammenring, Cyber-Halo, Kirschblüte, Goldlorbeer – animiert, skalierbar, als eigene Komponenten übernehmen.
- **Kartenränder** (`referenz/Borders.dc.html`): Aurora Glow, Gold-Filigran, Neon Circuit, Prisma, Magma, 8-Bit – als `frame`-Teile im Code-Modus (CSS statt Bild), müssen ebenfalls auf alle Areas passen.
- **Öffnungs-Effekte** (`referenz/Effects.dc.html`): Aurora-Welle, Sternenregen, Glitch-Scan, Goldstaub.
- **Öffentliche Seite** (`referenz/UserPage.dc.html`): Layout für xyntal.com/username, übernimmt Theme, Banner, Avatar-Deko und Rahmen des Nutzers.

Die `.dc.html`-Dateien sind Design-Vorlagen: HTML + Inline-Styles, die Logik steht im `<script type="text/x-dc">`. Farben, Maße, Keyframes und SVG-Pfade 1:1 übernehmen, aber als echte Komponenten im Projekt neu bauen.

---

## 5. Datenmodell

```ts
type Area = 'avatar' | 'card' | 'profile' | 'nameplate' | 'message' | 'banner' | 'publicPage';
type ItemType = 'avatarDecoration' | 'frame' | 'nameplate' | 'profileEffect' | 'messageStyle' | 'banner' | 'theme';

interface CosmeticItem {
  id: string;                 // 'noir.dornenrose.rahmen'
  packId: string;             // 'noir.dornenrose'
  type: ItemType;
  name: string;               // 'Dornenrose – Rahmen'
  source: 'image' | 'code';
  asset?: string;             // Pfad zum Bild
  component?: string;         // Name der Code-Komponente
  areas: Area[];              // wo es benutzt werden darf (Rahmen: alle Rechteck-Areas)
  frame?: { mode: 'nineSlice' | 'corners' | 'fit'; insets: [number, number, number, number]; corners?: string[] };
  animated: boolean;
  price: string;              // '[PREIS]' bis festgelegt
}

interface CosmeticPack { id: string; name: string; items: string[]; price: string; }

interface UserCosmetics {
  owned: string[];
  equipped: Partial<Record<ItemType, string>>;
  frameOverrides: Partial<Record<Area, string>>; // pro Bereich anderer Rahmen
}
```

Alle Definitionen in `cosmetics.json`. Kein Teil hart im UI verdrahten.

---

## 6. Shop-UI

- Shop-Seite mit **Paket-Kacheln** (Vorschau zeigt Avatar mit Deko, Karte mit Rahmen, Namensschild – schräg übereinander gelegt), Name, Anzahl Teile („5 St.“), Preis.
- Darunter **Einzelteile** als Kacheln (Avatar-Dekos, Rahmen, Namensschilder, Effekte, Nachrichten-Designs), filterbar nach Typ.
- **Anprobieren**: Klick auf ein Teil zeigt eine Live-Vorschau mit dem eigenen Profil – Karte, Profil, Chat-Nachricht und Namensschild gleichzeitig. In der Vorschau kann man den Rahmen auf andere Bereiche ziehen/umschalten.
- **Ausrüsten-Seite** in den Einstellungen: pro Slot auswählen, pro Area Rahmen überschreiben.
- Preise überall als `[PREIS]`, bis sie festgelegt sind. Kein echter Bezahlvorgang ohne Rückfrage einbauen.

---

## 7. Qualität & Abnahme

- Jedes Bild beim Import prüfen: Hintergrund wirklich transparent? Mitte (Avatar/Rahmen/Blase) wirklich frei? Sonst melden statt einbauen.
- Bilder als WebP/AVIF exportieren, @1x und @2x; Animationen nur mit `transform`/`opacity`.
- Alle Rahmen auf allen Areas in einer **Testseite** rendern (Matrix: Rahmen × Area) und Screenshots machen.
- Barrierefreiheit: Dekos/Effekte `aria-hidden`, Kontrast im Text ≥ 4.5:1, `prefers-reduced-motion` stoppt alle Animationen.
- Performance: max. 1 laufender Profil-Effekt gleichzeitig im sichtbaren Bereich; in langen Listen nur statische Versionen.

---

## 8. Reihenfolge

1. `bash assets-download.sh` ausführen (lädt alle Bilder in `assets/cosmetics/`).
2. Bilder prüfen, Insets-Skript schreiben und laufen lassen → `cosmetics.json`.
3. `FramedSurface`, `AvatarDecoration`, `ProfileEffect`, `Nameplate`, `MessageBubble` bauen.
4. Testseite (Matrix) bauen und prüfen.
5. Code-Pakete aus `referenz/` übernehmen.
6. Shop-UI, Anprobieren, Ausrüsten.
7. Mir eine kurze Zusammenfassung geben: was eingebaut ist, welche Bilder Probleme hatten, was noch fehlt.
