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

// Kleinstes Community-Abo, in das alle passen (Starter ist kostenlos bis 25)
assert.equal(S.planFor(1).name, 'Starter');
assert.equal(S.planFor(26).name, 'Growth');
assert.equal(S.planFor(101).name, 'Scale');
assert.equal(S.planFor(500).name, 'Scale');
// Tarif für den Arbeitsbereich: nach Personen und nach dem kleinsten Tarif, der die Funktion hat
assert.equal(S.teamFor(5).id, 'Free');
assert.equal(S.teamFor(10).id, 'Plus');
assert.equal(S.teamFor(3, 'Plus').id, 'Plus');
assert.equal(S.teamFor(60).id, 'Ultra');
assert.equal(S.teamFor(500).id, 'Enterprise');

// 10 Leute, Slack + ChatGPT: Slack braucht ein Community-Abo (Starter, 0 €), ChatGPT einen Tarif mit KI (Plus, 120 €)
const a = S.calc(['slack', 'chatgpt'], 10);
assert.equal(a.todayCents, (by('slack').cents + 2300) * 10 * 12);
assert.deepEqual(JSON.parse(JSON.stringify(a.needs.map((x) => [x.kind, x.name, x.yearCents]))), [['com', 'Starter', 0], ['team', 'Plus', 12000]]);
assert.equal(a.xyntalCents, 12000);
assert.equal(a.saveCents, a.todayCents - 12000);
// 50 Leute: Community Growth (300 €) + Ultra (790 €); Zoom und Linktree stecken in jedem Konto
const b = S.calc(['slack', 'notion', 'zoom', 'linktree'], 50);
assert.deepEqual(JSON.parse(JSON.stringify(b.needs.map((x) => [x.kind, x.name, x.yearCents, x.apps.map((q) => q.id).join('+')]))), [['com', 'Growth', 30000, 'slack'], ['team', 'Ultra', 79000, 'notion'], ['base', null, 0, 'zoom+linktree']]);
// Nur Notion mit 4 Leuten: Free reicht; Dropbox dazu braucht Plus
assert.equal(S.calc(['notion'], 4).needs[0].name, 'Free');
assert.equal(S.calc(['notion', 'dropbox'], 4).needs[0].name, 'Plus');
// Über 300 Leute im Arbeitsbereich: Enterprise, Preis „ab“
assert.equal(S.calc(['trello'], 400).from, true);
// Abo-Pakete: 100 Mitglieder (Growth) + 10 im Team mit KI (Plus) = Growth-Paket 350 € statt 420 €
const k = S.calc(['slack', 'chatgpt'], 10, 100);
assert.equal(k.needs[0].kind, 'pack');
assert.equal(k.needs[0].yearCents, 35000);
assert.equal(k.needs[0].singleCents, 42000);
assert.equal(k.xyntalCents, 35000);
assert.equal(k.todayCents, by('slack').cents * 100 * 12 + 2300 * 10 * 12); // Chat pro Mitglied, KI pro Person
// 400 Mitglieder + 20 im Team: Scale + Pro = Scale-Paket 650 € statt 790 €
assert.equal(S.calc(['slack', 'notion'], 20, 400).needs[0].yearCents, 65000);
// kein Paket, wenn es nicht günstiger ist (Growth 300 € + Free 0 €) oder nur ein Teil nötig ist
assert.equal(S.calc(['slack', 'notion'], 4, 100).pack, null);
assert.equal(S.calc(['notion', 'chatgpt'], 10, 100).pack, null);
assert.equal(S.calc(['slack'], 10, 100).pack, null);
// Mitglieder-Regler: gleiche Abschnitte je Stufe, rastet an 25, 100, 500 und 2.000 ein
assert.equal(S.posToMembers(0), 1);
assert.equal(S.posToMembers(250), 25);
assert.equal(S.posToMembers(258), 25);
assert.equal(S.posToMembers(495), 100);
assert.equal(S.posToMembers(750), 500);
assert.equal(S.posToMembers(1000), 2000);
assert.equal(S.posToMembers(625), 300);
for (const m of [1, 12, 25, 60, 100, 300, 500, 1250, 2000]) assert.ok(Math.abs(S.posToMembers(S.membersToPos(m)) - m) <= Math.max(2, m * 0.02), 'hin und zurück: ' + m);
// Tarife aus /billing/plans ersetzen den Rückfall
S.setPlans([{ id: 'Free', name: 'Free', yearlyPriceCents: 0, limits: { membersPerWorkspace: 5 } }, { id: 'Plus', name: 'Plus', yearlyPriceCents: 15000, limits: { membersPerWorkspace: 15 } }]);
assert.equal(S.calc(['chatgpt'], 10).xyntalCents, 15000);
// Zapier und Linktree zählen einmal pro Konto, nicht pro Person
assert.equal(S.calc(['zapier'], 50).todayCents, by('zapier').cents * 12);
// Grenzen: mindestens 1, höchstens MAX_PEOPLE; ohne Auswahl keine Ersparnis
assert.equal(S.calc(['slack'], 0).people, 1);
assert.equal(S.calc(['slack'], 99999).people, S.MAX_PEOPLE);
assert.equal(S.calc([], 10).saveCents, 0);
assert.equal(S.calc([], 10).needs.length, 0);
// 19 Apps; Circle zählt einmal pro Community und braucht ein Community-Abo, Teams zählt pro Mitglied
assert.equal(S.APPS.length, 19);
assert.equal(S.calc(['circle'], 10, 300).todayCents, by('circle').cents * 12);
assert.equal(S.calc(['circle'], 10, 300).needs[0].name, 'Scale');
assert.equal(S.calc(['teams'], 10, 300).todayCents, 350 * 300 * 12);
assert.equal(S.calc(['gworkspace'], 3).needs[0].name, 'Plus');
// jede App hat eine Logo-Datei in Originalfarben; elf davon sind der offizielle Schriftzug
for (const app of S.APPS) {
  const f = path.join(root, 'assets/img/apps', app.id + '.svg');
  assert.ok(fs.existsSync(f) && /^<svg[\s\S]*<\/svg>$/.test(fs.readFileSync(f, 'utf8').trim()), 'Logo fehlt: ' + app.id);
}
assert.equal(S.WORDMARKS.length, 11);
for (const id of S.WORDMARKS) assert.ok(by(id), 'Schriftzug ohne App: ' + id);
// Dollarpreise sind umgerechnet: Slack Pro 8,75 $ zum Kurs 1,0846
assert.equal(by('slack').cents, Math.round((8.75 / S.USD_PER_EUR) * 100));
assert.match(S.STAND, /^\d{4}-\d{2}-\d{2}$/);

// Markup und Übersetzungen
const HTML = fs.readFileSync(path.join(root, 'preise.html'), 'utf8');
assert.match(HTML, /<section class="xs-scene xp-sv" id="sparen"[^>]*data-sparen/);
assert.match(HTML, /01 \/ Tarife[\s\S]*Spar-Rechner[\s\S]*02 \/ KI-Guthaben/);
const w2 = {};
vm.runInContext(fs.readFileSync(path.join(root, 'i18n-en.js'), 'utf8'), vm.createContext({ window: w2 }));
for (const de of ['Spar-Rechner', 'Xyntal statt vieler Abos.', 'Wähle die Apps, die ihr heute nutzt', 'Das braucht ihr dafür bei Xyntal', 'Apps, die ihr ersetzt', 'Summe', 'Ersparnis', 'Angebot anfragen', 'Kostenlos starten', 'Wie viele arbeiten im Team?', 'Mitglieder in eurer Community']) assert.ok(w2.XYNTAL_EN[de], 'Übersetzung fehlt: ' + de);
console.log('spar-rechner ok');
