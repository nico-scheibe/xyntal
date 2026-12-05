// Eigene Angaben auf der Xyntal-Karte (public/card-extras.js, public/xcard.js; Migration 20261214120000_karten_eigene_angaben.sql).
// Läuft ohne Browser: node tests/card-extras.cjs
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const root = path.resolve(__dirname, '../public');
const load = (files) => {
  const win = {};
  const ctx = vm.createContext({ window: win, document: {}, URL });
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx);
  return win;
};
const win = load(['link-icons.js', 'card-extras.js', 'xcard.js']);
const X = win.XyntalCardExtras;
// Werte aus dem vm-Kontext haben eigene Prototypen: vor dem Vergleich in diesen Kontext holen
const eq = (a, b, m) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b, m);
const card = (c, w = win) => w.XyntalCardHtml({ name: 'Nora', handle: 'nora', role: 'Design', level: 'Profi', looking: 'Mitgründer:in', pitch: 'Ich baue was.', ...c }, { t: (s) => s });

// ---- clean(): nur bekannte Schlüssel, Grenzen wie in der Datenbank ----
eq(X.clean(null), { fields: [], socials: [], role_text: '', looking_text: '' });
eq(X.clean([1, 2]), { fields: [], socials: [], role_text: '', looking_text: '' }, 'Array ist kein extras-Objekt');
const c1 = X.clean({
  fields: [
    { id: 'f_abcd12', label: '  Sprachen ', text: 'Deutsch,\n  Englisch ' },
    { id: 'f_abcd12', label: 'doppelt', text: 'weg' },
    { id: 'evil"><', label: 'x', text: 'falsche id' },
    { id: 'f_leer01', label: 'nur Titel', text: '   ' },
    ...Array.from({ length: 8 }, (_, k) => ({ id: `f_more0${k}`, text: `Feld ${k}` })),
  ],
  socials: ['instagram.com/nora', 'https://instagram.com/nora', 'javascript:alert(1)', 'https://github.com/nora', 'not a url', 'http://localhost', 42],
  role_text: '  Indie   Hacker  ', looking_text: 'x'.repeat(100), extra: 'weg',
});
eq(c1.fields[0], { id: 'f_abcd12', label: 'Sprachen', text: 'Deutsch, Englisch' });
assert.strictEqual(c1.fields.length, 6, 'höchstens 6 Felder');
assert.ok(!c1.fields.some((f) => f.text === 'weg' || f.text === 'falsche id' || f.label === 'nur Titel'), 'Dubletten, falsche IDs, leere Texte fallen weg');
eq(c1.socials, ['https://instagram.com/nora', 'https://github.com/nora'], 'Socials: https ergänzt, Dubletten und Unsinn weg');
assert.strictEqual(c1.role_text, 'Indie Hacker');
assert.strictEqual(c1.looking_text.length, 60);
assert.ok(!('extra' in c1));
eq(X.compact({ role_text: ' ', fields: [], socials: [''] }), {}, 'compact speichert nur Gefülltes');
assert.strictEqual(X.url('instagram.com/x'), 'https://instagram.com/x');
assert.strictEqual(X.url('https://a.b/' + 'x'.repeat(250)), '', 'zu lange Adresse');
assert.strictEqual(X.url('https://exa mple.com'), '');
assert.match(X.newId(), X.FIELD_ID);

// ---- layout(): feste Blöcke + socials + Felder, Fehlendes hinten, unbekannte Schlüssel weg ----
const ex = X.clean({ fields: [{ id: 'f_aaaa', text: 'A' }, { id: 'f_bbbb', text: 'B' }], socials: ['github.com/n'] });
const lay = X.layout({ order: ['f_bbbb', 'pitch', 'unknown', 'f_gone'], off: ['stats', 'f_aaaa', 'nope'] }, ex);
eq(lay.order, ['f_bbbb', 'pitch', 'place', 'skills', 'stats', 'looking', 'socials', 'f_aaaa']);
eq(lay.off, ['stats', 'f_aaaa']);
eq(lay.shown, ['f_bbbb', 'pitch', 'place', 'skills', 'looking', 'socials']);

// ---- xcard.js: Ausgabe ohne extras unverändert; ohne card-extras.js wie bisher ----
const plain = load(['xcard.js']);
assert.strictEqual(card({}), card({}, plain), 'ohne extras gleiche Karte wie ohne card-extras.js');
assert.strictEqual(card({ extras: null }), card({}, plain));
assert.doesNotMatch(card({ extras: { socials: ['https://github.com/n'] } }, plain), /mc-socials/, 'ohne card-extras.js keine Socials');

// ---- xcard.js mit extras ----
const h = card({
  design: { order: ['socials', 'f_aaaa', 'pitch'], off: ['f_bbbb'] },
  extras: {
    fields: [{ id: 'f_aaaa', label: 'Tools <b>', text: 'Figma & "Notion"' }, { id: 'f_bbbb', text: 'versteckt' }, { id: 'f_cccc', text: 'Ohne Titel' }],
    socials: ['https://github.com/nora', 'https://www.instagram.com/nora', 'https://evil.example/?x="1"', 'https://nora.dev'],
    role_text: 'Indie <Hacker>', looking_text: 'eine Designerin',
  },
});
const blocks = /<div class="mc-blocks">([\s\S]*?)<\/div>\s*(<div class="mc-foot">|<\/article>)/.exec(h)[1];
assert.ok(blocks.indexOf('mc-socials') < blocks.indexOf('mc-field') && blocks.indexOf('mc-field') < blocks.indexOf('mc-pitch'), 'Reihenfolge aus design.order');
assert.doesNotMatch(h, /versteckt/, 'ausgeblendetes Feld fehlt');
assert.match(h, /<div class="mc-field"><span class="mc-field-label" data-no-i18n>Tools &lt;b&gt;<\/span><p class="mc-field-text" data-no-i18n>Figma &amp; &quot;Notion&quot;<\/p><\/div>/, 'Feld escaped');
assert.match(h, /<p class="mc-field-text mc-field-solo" data-no-i18n>Ohne Titel<\/p>/, 'Feld ohne Titel als Textzeile, hinten angehängt');
assert.ok(blocks.indexOf('Ohne Titel') > blocks.indexOf('mc-looking'), 'Feld ohne Platz in order kommt ans Ende');
assert.match(h, /<a class="mc-social" href="https:\/\/github\.com\/nora" target="_blank" rel="noopener noreferrer nofollow ugc" aria-label="GitHub" title="GitHub"><svg/);
assert.match(h, /aria-label="Instagram"/);
assert.match(h, /aria-label="nora\.dev"/, 'Website: Domain als Name');
assert.doesNotMatch(h, /x="1"/, 'Adresse mit Anführungszeichen wird nicht gezeigt');
assert.match(h, /<p class="mc-role"><span data-no-i18n>Indie &lt;Hacker&gt;<\/span> · Profi<\/p>/, 'eigene Bezeichnung statt Bereich');
assert.match(h, /<b data-no-i18n>eine Designerin<\/b>/, 'eigener Such-Text');
assert.doesNotMatch(h, /Mitgründer:in/);

// ---- Stil und Einbindung ----
const css = fs.readFileSync(path.join(root, 'card-extras.css'), 'utf8');
for (const sel of ['.mc-field {', '.mc-socials {', '.mc-social {', '.bf-xrow {']) assert.ok(css.includes(sel), sel);
for (const page of ['u.html', 'mitglieder.html', 'meine-karte.html']) {
  const html = fs.readFileSync(path.join(root, page), 'utf8');
  assert.match(html, /card-extras\.css\?v=\d+/, `${page}: card-extras.css`);
  assert.match(html, /card-extras\.js\?v=\d+/, `${page}: card-extras.js`);
  assert.match(html, /link-icons\.js\?v=\d+/, `${page}: link-icons.js`);
}
console.log('card-extras: ok');
