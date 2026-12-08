// Shop-Seite xyntal.store (store/): passt zur CSP von Caddy (nur 'self', keine style-Attribute, kein Inline-Script),
// alle Bilder vorhanden, Sortiment stimmig (IDs eindeutig, Pakete und Looks zeigen auf echte Teile),
// ehrlich (nur das Gestaltungspaket ist kaufbar, genau die gebauten Teile und Looks sind „im Gestaltungspaket“,
// der Rest „bald“, keine erfundenen Preise).
// Start: node tests/store-page.cjs   (ohne Server und Browser)
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const dir = path.join(__dirname, '..', 'store');
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(dir, 'store.css'), 'utf8');
const js = fs.readFileSync(path.join(dir, 'store.js'), 'utf8');
const local = (p) => path.join(dir, decodeURIComponent(p.replace(/^\//, '').split(/[?#]/)[0]));

// CSP: default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'
assert.ok(!/\sstyle\s*=/i.test(html), 'kein style="…" in store/index.html');
assert.ok(!/<style[\s>]/i.test(html), 'kein <style>-Block in store/index.html');
for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
  assert.match(m[1], /\ssrc="\/[^"]+"/, 'nur Skripte mit src von der eigenen Seite');
  assert.equal(m[2].trim(), '', 'kein Inline-Script');
}
assert.ok(!/\son[a-z]+\s*=/i.test(html), 'keine Inline-Event-Handler (onclick=…)');
assert.ok(!/https?:\/\/[^"'\s]*(fonts\.googleapis|fonts\.gstatic)/i.test(html + css), 'keine Google Fonts');
for (const m of html.matchAll(/<(link|script|img|source|iframe)\b[^>]*>/gi)) {
  for (const u of m[0].matchAll(/\s(?:src|href|srcset)="([^"]*)"/g)) assert.ok(u[1].startsWith('/') && !u[1].startsWith('//'), 'Ressource nur von der eigenen Seite: ' + m[0]);
}
for (const m of css.matchAll(/url\(([^)]+)\)/g)) assert.ok(m[1].startsWith('/'), 'CSS lädt nur Eigenes: ' + m[1]);
assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(js), 'kein innerHTML & Co. in store.js');
assert.ok(!/setAttribute\(\s*["']style["']/.test(js) && !/\.style\.cssText/.test(js), 'Stile nur über Klassen oder style.setProperty');

// Eigene Ressourcen aus HTML und CSS existieren
for (const m of html.matchAll(/(?:src|href)="(\/[^"]*)"/g)) assert.ok(fs.existsSync(local(m[1])), 'fehlt: ' + m[1]);
for (const m of css.matchAll(/url\((\/[^)]+)\)/g)) assert.ok(fs.existsSync(local(m[1])), 'fehlt: ' + m[1]);

// Daten aus store.js (ohne document wird nur exportiert)
const sandbox = { module: { exports: {} } };
vm.runInNewContext(js, sandbox, { filename: 'store.js' });
const { CATS, IMG, ITEMS, PACKS, LOOKS, MERK_KEY, PROFIL, DESIGNS } = JSON.parse(JSON.stringify(sandbox.module.exports)); // aus dem vm-Kontext lösen
assert.ok(ITEMS && PACKS && LOOKS, 'store.js exportiert die Daten');

// IDs eindeutig, über Teile, Pakete und Looks hinweg
const all = [...ITEMS.map((p) => p.id), ...PACKS.map((k) => k.id), ...LOOKS.map((l) => l.id)];
assert.equal(new Set(all).size, all.length, 'IDs doppelt: ' + all.filter((id, i) => all.indexOf(id) !== i).join(', '));
const byId = Object.fromEntries(ITEMS.map((p) => [p.id, p]));
for (const p of ITEMS) {
  assert.ok(CATS[p.k], 'unbekannte Kategorie bei ' + p.id);
  assert.ok(p.st === 's' || p.st === 'v', 'Stil fehlt bei ' + p.id);
  assert.match(p.a, /^#[0-9A-F]{6}$/i, 'Farbe a bei ' + p.id);
  assert.match(p.b, /^#[0-9A-F]{6}$/i, 'Farbe b bei ' + p.id);
}

// Bilder der Profil-Designs: Datei, @2x, Alt-Text, nur für Designs. Bild-Designs als webp (+ @2x),
// die Code-Designs Schiefer bis Tiefsee als svg (aus den echten Bannern in public/cosmetics-code.js).
const CODE_DESIGNS = ['aurora', 'schiefer', 'papier', 'kirsch', 'gold', 'tiefsee'];
for (const [id, im] of Object.entries(IMG)) {
  assert.ok(byId[id] && byId[id].k === 'designs', 'Bild gehört zu keinem Profil-Design: ' + id);
  assert.equal(Boolean(im.svg), CODE_DESIGNS.includes(id), 'Bild-Designs als webp, Code-Designs als svg: ' + id);
  const files = im.svg ? [im.file + '.svg'] : [im.file + '.webp', im.file + '@2x.webp'];
  for (const f of files) assert.ok(fs.existsSync(path.join(dir, 'img', 'designs', f)), 'Bild fehlt: ' + f);
  assert.ok(im.alt && im.alt.length > 5, 'Alt-Text fehlt: ' + id);
}
for (const f of fs.readdirSync(path.join(dir, 'img', 'designs')).filter((f) => /\.(webp|svg)$/.test(f) && !f.includes('@2x'))) {
  assert.ok(Object.values(IMG).some((im) => im.file + (im.svg ? '.svg' : '.webp') === f), 'Bild ohne Eintrag: ' + f);
}

// Sortiment wie abgestimmt: 13 Designs (wie COLOR_PACKS + NOIR_PACKS in public/designs-shop.js), 4 Profilseiten, 6 Overlays. Seit #423 (Migration 20270105120000,
// public/look-editor.js, public/cosmetics-code.js) sind alle gebaut: Aufbau karte/portfolio/magazin/buehne,
// Overlays snow/stardust/grain/rain/fireflies/scanlines, Pakete schiefer/papier/kirschbluete/goldader/tiefsee.
const count = (k, bald) => ITEMS.filter((p) => p.k === k && (bald === undefined || p.bald === bald)).length;
assert.equal(count('designs'), 13);
assert.equal(count('seiten'), 4);
assert.equal(count('overlay'), 6);
const ECHT = ['schiefer', 'papier', 'rabe', 'rose', 'mond', 'siegel', 'nord', 'neon', 'glut', 'aurora', 'kirsch', 'gold', 'tiefsee',
  's-karte', 's-portfolio', 's-magazin', 's-buehne', 'o-schnee', 'o-sterne', 'o-korn', 'o-regen', 'o-glueh', 'o-scan',
  'plakativ', 'code', 'rund', 'verlauf', 'schimmer', 'leuchten', 'tipp', 'punkt', 'ring', 'licht', 'musik'];
assert.deepEqual(ITEMS.filter((p) => !p.bald).map((p) => p.id).sort(), [...ECHT].sort(), 'genau die gebauten Teile sind nicht „bald“');
assert.deepEqual(ITEMS.filter((p) => p.bald).map((p) => p.id), [], 'kein Teil mehr „bald“');
assert.deepEqual(ITEMS.filter((p) => p.k === 'designs').map((p) => p.name).sort(),
  ['Aurora', 'Dornenrose', 'Glut', 'Goldader', 'Kirschblüte', 'Mondsichel', 'Neon City', 'Nordlicht', 'Papier', 'Rabenschwinge', 'Schiefer', 'Tiefsee', 'X-Siegel']);
// Namen wie im Produkt (look-editor.js CHOICES)
assert.deepEqual(ITEMS.filter((p) => p.k === 'seiten').map((p) => p.name.replace('Profilseite ', '')), ['Visitenkarte', 'Portfolio', 'Magazin', 'Bühne']);
assert.deepEqual(ITEMS.filter((p) => p.k === 'overlay').map((p) => p.name.replace('Overlay ', '')), ['Schneefall', 'Sternenstaub', 'Filmkorn', 'Regen', 'Glühwürmchen', 'Scanlines']);

// Pakete und Looks zeigen nur auf echte Teile; Zahlen in den Texten stimmen
for (const k of PACKS) {
  assert.ok(k.cover.length > 0, 'Paket leer: ' + k.id);
  for (const id of k.cover) assert.ok(byId[id], `Paket ${k.id}: unbekanntes Teil ${id}`);
  for (const t of k.items) {
    const m = t.match(/^Alle (\d+) (Profil-Designs|Profilseiten|Overlays|Schriften|Namenseffekte|Profilbild-Formen)/);
    if (!m) continue;
    const kat = { 'Profil-Designs': 'designs', Profilseiten: 'seiten', Overlays: 'overlay', Schriften: 'schrift', Namenseffekte: 'effekt', 'Profilbild-Formen': 'form' }[m[2]];
    assert.equal(Number(m[1]), count(kat), `Paket ${k.id}: „${t}“`);
    assert.equal(k.cover.filter((id) => byId[id].k === kat).length, count(kat), `Paket ${k.id} deckt nicht alle ${m[2]} ab`);
  }
}
for (const l of LOOKS) {
  assert.ok(l.parts.length >= 2, 'Look zu klein: ' + l.id);
  for (const id of l.parts) assert.ok(byId[id], `Look ${l.id}: unbekanntes Teil ${id}`);
  assert.equal(new Set(l.parts.map((id) => byId[id].k)).size, l.parts.length, `Look ${l.id}: zwei Teile derselben Kategorie`);
}
assert.deepEqual(LOOKS.find((l) => l.id === 'l-klar').parts, ['schiefer', 's-karte', 'rund'], 'Klar & seriös: Schiefer, Visitenkarte, Rund');
// Looks wie in look-editor.js: alle drei gebaut, also nicht „bald“; ein Look ist nur echt, wenn alle Teile echt sind
assert.deepEqual(LOOKS.map((l) => l.name), ['Nordlicht-Abend', 'Klar & seriös', 'Neon-Nacht']);
for (const l of LOOKS) assert.equal(l.bald, l.parts.some((id) => byId[id].bald), 'Look-Status folgt den Teilen: ' + l.id);
assert.deepEqual(LOOKS.filter((l) => l.bald).map((l) => l.id), [], 'alle Looks sind gebaut');

// Ehrlich: genau ein kaufbares Paket (Gestaltungspaket, Kauf im Profil), es enthält alle heute fertigen Teile.
// Design-Sets (set: true) gibt es schon, aber nicht einzeln: sie zählen nicht als kaufbar.
const buyable = PACKS.filter((k) => !k.bald && !k.set);
assert.deepEqual(buyable.map((k) => k.name), ['Gestaltungspaket']);
for (const p of ITEMS.filter((p) => !p.bald)) assert.ok(buyable[0].cover.includes(p.id), 'fertiges Teil nicht im Gestaltungspaket: ' + p.id);
// „Bald“-Pakete sind nur Teilmengen des Gestaltungspakets (nichts, was es dort nicht schon gibt)
for (const k of PACKS.filter((k) => k.bald)) for (const id of k.cover) assert.ok(buyable[0].cover.includes(id), `Paket ${k.id}: ${id} fehlt im Gestaltungspaket`);
assert.deepEqual(PACKS.filter((k) => k.bald).map((k) => k.id), ['p-start', 'p-designs', 'p-seiten'], 'andere Pakete gibt es nicht einzeln');
const inhalt = buyable[0].items.join(' | ');
for (const w of ['Visitenkarte', 'Bühne', 'Schneefall', 'Scanlines', 'Nordlicht-Abend', 'Neon-Nacht', '13 Profil-Designs', 'Tiefsee'])
  assert.ok(inhalt.includes(w), 'Gestaltungspaket nennt ' + w);
assert.ok(!/sobald sie fertig sind|kommen bald/.test(inhalt), 'Gestaltungspaket verspricht nichts mehr für später');
assert.ok(!/Profilseiten, Overlays und (fertige )?Looks kommen bald|Looks kommen bald|Neu und bald verfügbar|Nordlicht-Abend“ · bald/.test(html), 'Seite nennt Gebautes nicht mehr „bald“');
assert.equal(PROFIL, 'https://xyntal.com/profil#aussehen');
assert.ok(html.includes('href="https://xyntal.com/profil#aussehen"'), 'Kauf-Link ins Profil');
assert.ok(!/(\d+[,.]\d{2}\s*€|€\s*\d|\[PREIS\]|\[SUMME\]|\[ZAHLARTEN\])/.test(html + js), 'keine Preise oder Platzhalter');
assert.ok(!/Warenkorb|Zur Kasse|Meine Käufe|Besitzt du|Für dich nur noch|Gutschein oder Guthabenkarte|Anmelden/.test(html + js), 'nichts aus dem Kauf-Ablauf, den es noch nicht gibt');
assert.ok(html.includes('Alles, was „Im Gestaltungspaket“ zeigt, bekommst du mit dem Gestaltungspaket in deinem Profil.'), 'Merkliste-Hinweis passt zu echten Teilen');
assert.ok(html.includes('Einzeln kaufen geht noch nicht. Alles steckt im Gestaltungspaket.'));
assert.ok(html.includes('Auf einem Beispielprofil'));
assert.equal(MERK_KEY, 'xyStoreMerkliste');

// Kirschblüten-Paket: Design-Set direkt nach dem Gestaltungspaket, Inhalt nur, was gebaut ist (Namen wie im Code)
const kirsch = PACKS.find((k) => k.id === 'p-kirsch');
assert.ok(kirsch, 'Paket p-kirsch fehlt');
assert.deepEqual(PACKS.filter((k) => k.set).map((k) => k.id), ['p-kirsch'], 'nur p-kirsch ist ein Design-Set');
assert.equal(PACKS.findIndex((k) => k.id === 'p-kirsch'), PACKS.findIndex((k) => k.id === 'p-gestaltung') + 1, 'Kirschblüten-Paket direkt nach dem Gestaltungspaket');
assert.equal(kirsch.bald, undefined, 'Kirschblüten-Paket ist gebaut, nicht „bald“');
assert.equal(kirsch.name, 'Kirschblüten-Paket');
assert.deepEqual(kirsch.cover, ['kirsch']);
assert.equal(DESIGNS, 'https://xyntal.com/profil#designs');
{
  const root = path.join(__dirname, '..', 'public');
  const code = fs.readFileSync(path.join(root, 'cosmetics-code.js'), 'utf8');
  const bg = fs.readFileSync(path.join(root, 'card-bg.js'), 'utf8');
  const look = fs.readFileSync(path.join(root, 'card-look.js'), 'utf8');
  const mig = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20270106120000_karten_motive_sakura.sql'), 'utf8');
  const packItems = code.match(/id: 'pack\.kirschbluete'[^\]]*\]/)[0];
  const named = (kind, id) => {
    assert.ok(packItems.includes(`'code.${kind === 'frame' ? 'rahmen' : 'deko'}.${id}'`), `${id} gehört zu pack.kirschbluete`);
    return code.match(new RegExp(`${kind}\\('${id}', '([^']+)'`))[1];
  };
  const frames = ['kb-goldfaden', 'kb-girlande', 'kb-eckzweige', 'kb-kamon', 'kb-bluetenkette', 'kb-leuchtrahmen'].map((id) => named('frame', id));
  const decos = ['kb-bluetenkranz', 'kb-zweig', 'kb-gluehen', 'kb-orbit'].map((id) => named('deco', id));
  const bgName = (id) => bg.match(new RegExp(`id: "${id}", label: "([^"]+)", tier: "(\\w+)"`)).slice(1);
  const [yoru, washi, mizu] = ['m-sakura-yoru', 'm-sakura-washi', 'm-sakura-mizu'].map(bgName);
  assert.deepEqual([yoru[1], washi[1], mizu[1]], ['paid', 'free', 'paid'], 'Tiers der Hintergründe in card-bg.js');
  for (const [id, t] of [['m-sakura-yoru', 'paid'], ['m-sakura-washi', 'free'], ['m-sakura-mizu', 'paid']]) assert.ok(mig.includes(`('${id}', '${t}')`), 'Migration: ' + id);
  assert.match(look, /\["mincho", "Mincho", "free"\]/);
  assert.match(mig, /'mincho', 'free'/);
  assert.match(code, /code\.banner\.kirschbluete/);
  assert.deepEqual(kirsch.items, [
    'Profil-Design Kirschblüte: Banner mit fallenden Blüten, Rahmen, Avatar-Deko, Effekt und Farbthema',
    `${frames.length} Kartenrahmen: ${frames.join(', ')}`,
    `${decos.length} Rahmen fürs Profilbild: ${decos.join(', ')}`,
    `3 Karten-Hintergründe: ${yoru[0]}, ${washi[0]} (gratis), ${mizu[0]}`,
    'Schrift Mincho für deine Karte (gratis)',
  ], 'Inhaltsliste wie im Code');
  // Ehrlich beim Kauf: kein Preis, Plus-Teile benannt, gratis-Teile benannt
  assert.match(kirsch.note, /Einzeln kaufen geht noch nicht/);
  assert.match(kirsch.note, /Gestaltungspaket/);
  assert.match(kirsch.note, /Washi und Mincho sind gratis/);
  assert.match(kirsch.note, /Yoru und Mizu gehören zu Plus/);
}

// Barrierefreiheit im Gerüst
assert.match(html, /<dialog\b[^>]*id="detail"/);
assert.equal((html.match(/role="tab"/g) || []).length, 2);
assert.ok(/aria-selected="true"/.test(html) && /aria-controls="merk"/.test(html));
assert.match(html, /<a class="skip" href="#inhalt">/);
assert.match(css, /prefers-reduced-motion: reduce/);
for (const a of ['impressum', 'datenschutz', 'agb', 'widerruf']) assert.ok(html.includes(`href="https://xyntal.com/${a}"`), 'Rechtslink fehlt: ' + a);

// Suche: UND über Wörter, Umlaute vereinheitlicht, Stilwörter nur als ganzes Wort
const { matches } = sandbox.module.exports;
const find = (q) => ITEMS.filter((p) => matches(p, q)).map((p) => p.id);
assert.deepEqual(find('schnee'), ['o-schnee']);
assert.deepEqual(find('buehne'), ['s-buehne'], '„buehne“ findet die Bühne');
assert.deepEqual(find('gluehwuermchen'), ['o-glueh']);
assert.deepEqual(find('Glühwürmchen'), ['o-glueh']);
assert.deepEqual(find('overlay ganze seite schnee'), ['o-schnee'], 'mehrere Wörter als UND');
assert.equal(find('overlay xyzxyz').length, 0);
assert.ok(find('ä').length < 5, '„ä“ trifft nicht über das versteckte „auffällig“: ' + find('ä').length);
assert.deepEqual(find('auffällig').sort(), ITEMS.filter((p) => p.st === 'v').map((p) => p.id).sort(), 'Stilwort als ganzes Wort');
assert.ok(find('schlicht').includes('schiefer') && !find('schlicht').includes('neon'));

console.log('PASS: Shop-Seite xyntal.store (CSP, Bilder, Sortiment, ehrlich, Suche)');

// Im Browser (wenn Playwright da ist): Merkliste bleibt beim Entfernen offen, schließt beim Hinaustabben, Esc wirkt
// überall; dabei keine CSP-Verstöße. Eigener kleiner Server mit der CSP aus hosting/hetzner/Caddyfile.
// Browser-Pfad optional über CHROMIUM_PATH.
let pw = null;
for (const name of ['playwright', 'playwright-core']) { try { pw = require(name); break; } catch {} }
if (!pw) { console.log('SKIP: Browser-Teil (Playwright nicht installiert)'); return; }
const http = require('node:http');
const CSP = "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'self'";
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]);
  const file = path.join(dir, rel.endsWith('/') ? rel + 'index.html' : rel);
  if (!file.startsWith(dir) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Content-Security-Policy': CSP });
  fs.createReadStream(file).pipe(res);
});
server.listen(0, '127.0.0.1', async () => {
  const base = `http://127.0.0.1:${server.address().port}/`;
  let browser;
  try {
    browser = await pw.chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  } catch (e) { console.log('SKIP: Browser-Teil (Chromium startet nicht: ' + e.message.split('\n')[0] + ')'); server.close(); return; }
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective)); });
    await page.goto(base, { waitUntil: 'networkidle' });
    await page.evaluate((k) => localStorage.setItem(k, JSON.stringify(['o-schnee', 'o-regen', 'l-nord'])), MERK_KEY);
    await page.reload({ waitUntil: 'networkidle' });
    const open = () => page.locator('#merk').isVisible();

    // 1: Entfernen lässt die Liste offen, Fokus auf den nächsten Eintrag, bei leerer Liste auf Schließen
    await page.click('#merk-toggle');
    await page.click('#merk-list .icon-btn >> nth=0');
    assert.equal(await open(), true, 'Merkliste bleibt nach „Entfernen“ offen');
    assert.equal(await page.locator('#merk-list .merk__item').count(), 2);
    assert.match(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), /entfernen: Overlay Regen/);
    await page.click('#merk-list .icon-btn >> nth=0');
    await page.click('#merk-list .icon-btn >> nth=0');
    assert.equal(await open(), true);
    assert.equal(await page.evaluate(() => document.activeElement.classList.contains('merk__close')), true, 'leere Liste: Fokus auf Schließen');
    assert.equal(await page.isVisible('#merk-empty'), true);

    // 2: Mit Tab hinaus schließt die Liste; Esc wirkt auch, wenn der Fokus nicht in der Liste steht
    await page.focus('#merk-list ~ a.btn');
    await page.keyboard.press('Tab');
    assert.equal(await open(), false, 'Tab aus der Merkliste schließt sie');
    await page.click('#merk-toggle');
    await page.evaluate(() => document.activeElement.blur());
    await page.keyboard.press('Escape');
    assert.equal(await open(), false, 'Esc schließt die Merkliste auch ohne Fokus darin');
    // Außen-Klick schließt weiterhin
    await page.click('#merk-toggle');
    await page.click('h1');
    assert.equal(await open(), false, 'Klick außerhalb schließt die Merkliste');

    // Kirschblüten-Paket: gerendert direkt nach dem Gestaltungspaket, mit Cover, Inhaltsliste, Anprobe-Link und Merken
    const packIds = await page.locator('#pakete-liste > .pack').evaluateAll((els) => els.map((e) => e.dataset.pack));
    assert.deepEqual(packIds.slice(0, 3), ['p-start', 'p-gestaltung', 'p-kirsch']);
    const kp = page.locator('.pack[data-pack="p-kirsch"]');
    assert.equal(await kp.locator('h3').innerText(), 'Kirschblüten-Paket');
    assert.equal(await kp.locator('.pack__cover').getAttribute('aria-hidden'), 'true');
    assert.equal(await kp.locator('.pack__cover svg').count(), 2, 'zwei Blütenzweige im Cover');
    // Verläufe der Zweige (Hero + Cover): jede ID nur einmal, jeder url(#…)-Verweis zeigt auf eine vorhandene ID
    const grad = await page.evaluate(() => {
      const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
      const refs = [...document.querySelectorAll('svg [fill^="url(#"], svg [stroke^="url(#"]')].flatMap((e) => ['fill', 'stroke'].map((k) => e.getAttribute(k) || '').filter((v) => v.startsWith('url(#')).map((v) => v.slice(5, -1)));
      return { dup: ids.filter((id, i) => ids.indexOf(id) !== i), missing: refs.filter((r) => !ids.includes(r)), branches: document.querySelectorAll('svg radialGradient[id^="xc-pe-"]').length };
    });
    assert.deepEqual(grad.dup, [], 'keine doppelten IDs');
    assert.deepEqual(grad.missing, [], 'alle Verläufe auffindbar');
    assert.equal(grad.branches, 4, 'vier Zweige mit eigenen Verläufen (Hero 2, Cover 2)');
    assert.equal(await kp.locator('.badge').innerText(), 'IM GESTALTUNGSPAKET');
    assert.deepEqual(await kp.locator('.checks li').allTextContents(), kirsch.items, 'Inhaltsliste im Browser');
    assert.equal(await kp.locator('a.btn').getAttribute('href'), 'https://xyntal.com/profil#designs');
    assert.ok((await kp.locator('.pack__sub').innerText()).includes('Yoru und Mizu gehören zu Plus'));
    await kp.locator('[data-merk="p-kirsch"]').click();
    assert.equal(await kp.locator('[data-merk="p-kirsch"]').getAttribute('aria-pressed'), 'true');
    assert.deepEqual(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), MERK_KEY), ['p-kirsch']);
    await page.click('#merk-toggle');
    assert.equal(await page.locator('#merk-list .merk__c').first().innerText(), 'Paket · Im Gestaltungspaket');
    await page.click('#merk-list .merk__name');
    assert.equal(await open(), false);
    await kp.locator('[data-merk="p-kirsch"]').click();
    assert.equal(await kp.locator('[data-merk="p-kirsch"]').getAttribute('aria-pressed'), 'false');
    // Detail Kirschblüte nennt beide Pakete
    await page.click('.card[data-id="kirsch"] .icon-btn');
    assert.deepEqual(await page.locator('#d-packs a').allTextContents(), ['Gestaltungspaket', 'Kirschblüten-Paket']);
    await page.click('#d-close');

    // Detailansicht eines echten Teils: „Auch enthalten in“ nennt keine „bald“-Pakete
    await page.click('.card[data-id="papier"] .icon-btn');
    assert.deepEqual(await page.locator('#d-packs a').allTextContents(), ['Gestaltungspaket'], 'echtes Teil: nur echte Pakete');
    await page.click('#d-close');

    assert.deepEqual(await page.evaluate(() => window.__csp), [], 'keine CSP-Verstöße');
    assert.deepEqual(errors, [], 'keine Fehler in der Konsole');
    console.log('PASS: Shop-Seite im Browser (Merkliste, CSP)');
  } finally { await browser.close(); server.close(); }
});
