// Shop-Seite xyntal.store (store/): passt zur CSP von Caddy (nur 'self', keine style-Attribute, kein Inline-Script),
// alle Bilder vorhanden, Sortiment stimmig (IDs eindeutig, Pakete und Looks zeigen auf echte Teile),
// ehrlich (nur das Gestaltungspaket ist kaufbar, alles andere „bald“, keine erfundenen Preise).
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
const { CATS, IMG, ITEMS, PACKS, LOOKS, MERK_KEY, PROFIL } = JSON.parse(JSON.stringify(sandbox.module.exports)); // aus dem vm-Kontext lösen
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

// Bilder der Profil-Designs: Datei, @2x, Alt-Text, nur für Designs
for (const [id, im] of Object.entries(IMG)) {
  assert.ok(byId[id] && byId[id].k === 'designs', 'Bild gehört zu keinem Profil-Design: ' + id);
  assert.ok(!byId[id].bald, 'Design mit Bild ist nicht „bald“: ' + id);
  for (const f of [im.file + '.webp', im.file + '@2x.webp']) assert.ok(fs.existsSync(path.join(dir, 'img', 'designs', f)), 'Bild fehlt: ' + f);
  assert.ok(im.alt && im.alt.length > 5, 'Alt-Text fehlt: ' + id);
}
for (const f of fs.readdirSync(path.join(dir, 'img', 'designs')).filter((f) => f.endsWith('.webp') && !f.includes('@2x'))) {
  assert.ok(Object.values(IMG).some((im) => im.file + '.webp' === f), 'Bild ohne Eintrag: ' + f);
}

// Sortiment wie abgestimmt: 12 Designs (7 echt, 5 bald), 4 Profilseiten, 6 Overlays (bald)
const count = (k, bald) => ITEMS.filter((p) => p.k === k && (bald === undefined || p.bald === bald)).length;
assert.equal(count('designs'), 12);
assert.equal(count('designs', false), 7);
assert.equal(count('seiten', true), 4);
assert.equal(count('overlay', true), 6);
for (const k of ['schrift', 'effekt', 'form', 'zeiger', 'musik']) assert.equal(count(k, true), 0, k + ' gibt es heute schon');
assert.deepEqual(ITEMS.filter((p) => p.k === 'designs' && !p.bald).map((p) => p.name).sort(),
  ['Dornenrose', 'Glut', 'Mondsichel', 'Neon City', 'Nordlicht', 'Rabenschwinge', 'X-Siegel']);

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

// Ehrlich: genau ein kaufbares Paket (Gestaltungspaket, Kauf im Profil), es enthält alle heute fertigen Teile
const buyable = PACKS.filter((k) => !k.bald);
assert.deepEqual(buyable.map((k) => k.name), ['Gestaltungspaket']);
for (const p of ITEMS.filter((p) => !p.bald)) assert.ok(buyable[0].cover.includes(p.id), 'fertiges Teil nicht im Gestaltungspaket: ' + p.id);
for (const p of ITEMS.filter((p) => p.k === 'seiten' || p.k === 'overlay')) assert.ok(!buyable[0].cover.includes(p.id), 'Gestaltungspaket verspricht ' + p.id);
assert.equal(PROFIL, 'https://xyntal.com/profil#aussehen');
assert.ok(html.includes('href="https://xyntal.com/profil#aussehen"'), 'Kauf-Link ins Profil');
assert.ok(!/(\d+[,.]\d{2}\s*€|€\s*\d|\[PREIS\]|\[SUMME\]|\[ZAHLARTEN\])/.test(html + js), 'keine Preise oder Platzhalter');
assert.ok(!/Warenkorb|Zur Kasse|Meine Käufe|Besitzt du|Für dich nur noch|Gutschein oder Guthabenkarte|Anmelden/.test(html + js), 'nichts aus dem Kauf-Ablauf, den es noch nicht gibt');
assert.ok(html.includes('Kauf startet bald. Das Gestaltungspaket kannst du schon jetzt im Profil kaufen.'));
assert.ok(html.includes('Auf einem Beispielprofil'));
assert.equal(MERK_KEY, 'xyStoreMerkliste');

// Barrierefreiheit im Gerüst
assert.match(html, /<dialog\b[^>]*id="detail"/);
assert.equal((html.match(/role="tab"/g) || []).length, 2);
assert.ok(/aria-selected="true"/.test(html) && /aria-controls="merk"/.test(html));
assert.match(html, /<a class="skip" href="#inhalt">/);
assert.match(css, /prefers-reduced-motion: reduce/);
for (const a of ['impressum', 'datenschutz', 'agb', 'widerruf']) assert.ok(html.includes(`href="https://xyntal.com/${a}"`), 'Rechtslink fehlt: ' + a);

console.log('PASS: Shop-Seite xyntal.store (CSP, Bilder, Sortiment, ehrlich)');
