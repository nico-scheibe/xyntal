// Spar-Rechner auf /preise (public/pages/spar-rechner.js): reine Rechnung ohne Browser.
// node tests/spar-rechner.cjs
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const root = path.resolve(__dirname, '../public');
const win = { XyntalI18n: { get: () => 'de' }, matchMedia: () => ({ matches: false }), XYNTAL_CONFIG: {} };
const ctx = vm.createContext({ window: win, document: { querySelector: () => null }, console });
for (const f of ['pages/tarife-kit.js', 'pages/preise.js', 'pages/spar-rechner.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx);
const S = win.XySparen;
assert.ok(S, 'spar-rechner.js gibt seine Rechnung frei');
const by = (id) => S.APPS.find((a) => a.id === id);

// Kleinstes bezahltes Abo, in das alle passen
assert.equal(S.planFor(1).name, 'Growth');
assert.equal(S.planFor(100).name, 'Growth');
assert.equal(S.planFor(101).name, 'Scale');
assert.equal(S.planFor(500).name, 'Scale');

// 10 Leute, Slack + ChatGPT: pro Person × 10 × 12 Monate, dagegen Growth im Jahr (300 €)
const a = S.calc(['slack', 'chatgpt'], 10);
assert.equal(a.todayCents, (by('slack').cents + 2300) * 10 * 12);
assert.equal(a.xyntalCents, 30000);
assert.equal(a.saveCents, a.todayCents - 30000);
// Zapier und Linktree zählen einmal pro Konto, nicht pro Person
assert.equal(S.calc(['zapier'], 50).todayCents, by('zapier').cents * 12);
// Grenzen: mindestens 1, höchstens MAX_PEOPLE; ohne Auswahl keine Ersparnis
assert.equal(S.calc(['slack'], 0).people, 1);
assert.equal(S.calc(['slack'], 99999).people, S.MAX_PEOPLE);
assert.ok(S.calc([], 10).saveCents < 0);
// „Vergleichen mit“: ein größeres Abo gilt, ein zu kleines rückt auf
assert.equal(S.calc(['slack'], 10, 'Pro').plan.name, 'Scale');
assert.equal(S.calc(['slack'], 300, 'Plus').plan.name, 'Scale');
assert.equal(S.calc(['slack'], 10, 'Free').plan.name, 'Growth');
// jedes App hat ein Logo
for (const app of S.APPS) assert.ok(S.LOGOS[app.id] && S.LOGOS[app.id].d.length > 50, 'Logo fehlt: ' + app.id);
// Dollarpreise sind umgerechnet: Slack Pro 8,75 $ zum Kurs 1,0846
assert.equal(by('slack').cents, Math.round((8.75 / S.USD_PER_EUR) * 100));
assert.match(S.STAND, /^\d{4}-\d{2}-\d{2}$/);

// Markup und Übersetzungen
const HTML = fs.readFileSync(path.join(root, 'preise.html'), 'utf8');
assert.match(HTML, /<section class="xs-scene xp-sv" id="sparen"[^>]*data-sparen/);
assert.match(HTML, /01 \/ Tarife[\s\S]*Spar-Rechner[\s\S]*02 \/ KI-Guthaben/);
const w2 = {};
vm.runInContext(fs.readFileSync(path.join(root, 'i18n-en.js'), 'utf8'), vm.createContext({ window: w2 }));
for (const de of ['Spar-Rechner', 'Ein Abo statt vieler.', 'Wähle die Apps, die ihr heute nutzt', 'Vergleichen mit', 'Apps, die ihr ersetzt', 'Summe', 'Ersparnis', 'Angebot anfragen', 'Kostenlos starten', 'Wie viele seid ihr?']) assert.ok(w2.XYNTAL_EN[de], 'Übersetzung fehlt: ' + de);
console.log('spar-rechner ok');
