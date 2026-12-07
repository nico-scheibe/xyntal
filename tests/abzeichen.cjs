// Abzeichen (/abzeichen): Stufen, Schwellen, Punkte und Sortierung aus public/pages/abzeichen-data.js,
// das Markup in public/abzeichen.html (passt zu den Daten?) und die Regeln der Migration
// supabase/migrations/20261217120000_abzeichen_bestenlisten.sql (Punkte, Mindestwerte, Opt-out, Rechte).
// Läuft ohne Browser: node tests/abzeichen.cjs
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const win = {};
vm.runInContext(read('public/pages/abzeichen-data.js'), vm.createContext({ window: win }));
const A = win.XyntalAbzeichen;
const HTML = read('public/abzeichen.html'), CSS = read('public/css/abzeichen.css'), PAGE = read('public/pages/abzeichen.js');
const SQL = read('supabase/migrations/20261217120000_abzeichen_bestenlisten.sql');

// Stufen wie vorgegeben
const tiers = A.TIERS.slice(1).map((t) => [t.name, t.rim, t.fill, t.points]);
assert.deepEqual(JSON.parse(JSON.stringify(tiers)), [
  ['Bronze', '#c98a5a', '#2e2017', 1], ['Silber', '#c3cfdf', '#1e2733', 2], ['Gold', '#f0c35a', '#2a2412', 4],
  ['Platin', '#7fd8d0', '#123230', 7], ['Mythisch', '#b9a6ff', '#231d3d', 12]]);
for (const t of A.TIERS.slice(1)) assert.ok(CSS.includes(`--rim: ${t.rim}; --fill: ${t.fill};`), 'CSS-Farben Stufe ' + t.name);
console.log('PASS: fünf Stufen mit Farben und Punkten');

// Zwölf Abzeichen: 5 live, 7 zählend, je 5 aufsteigende (Blitzantwort: absteigende) Schwellen
assert.equal(A.BADGES.length, 12);
assert.equal(A.BADGES.filter((b) => b.kind === 'live').length, 5);
assert.deepEqual(A.BADGES.filter((b) => b.kind === 'live').map((b) => b.key), ['fan-liebling', 'uhrwerk', 'fels', 'blitzantwort', 'unaufhaltsam']);
for (const b of A.BADGES) {
  assert.equal(b.thresholds.length, 5, b.key);
  for (let i = 1; i < 5; i++) assert.ok(b.dir > 0 ? b.thresholds[i] > b.thresholds[i - 1] : b.thresholds[i] < b.thresholds[i - 1], 'Schwellen sortiert: ' + b.key);
  assert.ok(b.name && b.motto && b.measure && b.stands && b.brings, 'Texte vollständig: ' + b.key);
  if (b.kind === 'live') assert.ok(b.sinks, 'Live braucht „Kann sinken“: ' + b.key);
  assert.ok(new RegExp(`'${b.key}'`).test(SQL), 'Abzeichen in der Migration: ' + b.key);
}
console.log('PASS: zwölf Abzeichen vollständig');

// Stufe aus Messwert
const t = A.tierFor;
assert.equal(t('fan-liebling', 4.5, 5), 3);
assert.equal(t('fan-liebling', 4.95, 4), 0, 'Fan-Liebling erst ab 5 Bewertungen');
assert.equal(t('fan-liebling', 3.99, 50), 0);
assert.equal(t('fan-liebling', 4.9, 50), 5);
assert.equal(t('uhrwerk', 98, 9), 0, 'Uhrwerk erst ab 10 Aufgaben');
assert.equal(t('uhrwerk', 94.9, 10), 3);
assert.equal(t('fels', 100), 5);
assert.equal(t('blitzantwort', 30), 4, 'Blitzantwort: „< 30 Min.“ heißt strikt kleiner');
assert.equal(t('blitzantwort', 29), 5);
assert.equal(t('blitzantwort', 1440), 0);
assert.equal(t('blitzantwort', 1439), 1);
assert.equal(t('unaufhaltsam', 103), 4);
assert.equal(t('finisher', 0), 0);
assert.equal(t('finisher', 1), 1);
assert.equal(t('echtheitssiegel', 3), 3);
assert.equal(t('gibt-es-nicht', 5), 0);
assert.equal(t('finisher', NaN), 0);
assert.equal(t('finisher', '10'), 0, 'nur Zahlen');
console.log('PASS: Stufe aus Messwert, Mindestwerte');

// Punkte
assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map(A.points), [0, 1, 2, 4, 7, 12, 0]);
assert.equal(A.totalPoints([{ tier: 5 }, { tier: 4 }, { tier: 1 }, { tier: 0 }]), 20);
assert.equal(A.totalPoints([3, 3, 3]), 12);
assert.equal(A.totalPoints(null), 0);
assert.ok(/when 1 then 1 when 2 then 2 when 3 then 4 when 4 then 7 when 5 then 12/.test(SQL), 'Punkte in der Migration gleich');
console.log('PASS: Gesamtpunkte');

// Sortierung und Gleichstand
const sorted = (key, list) => list.slice().sort((a, b) => A.compare(key, a, b)).map((x) => x.id).join('');
assert.equal(sorted('gesamt', [
  { id: 'a', points: 10, trust: 2, avgRating: 4.9 }, { id: 'b', points: 12, trust: 0, avgRating: 3 },
  { id: 'c', points: 10, trust: 3, avgRating: 4.0 }, { id: 'd', points: 10, trust: 2, avgRating: 4.95 }]), 'bcda');
assert.equal(sorted('blitzantwort', [
  { id: 'a', tier: 4, value: 50, trust: 0, avgRating: 0 }, { id: 'b', tier: 5, value: 25, trust: 0, avgRating: 0 },
  { id: 'c', tier: 4, value: 35, trust: 0, avgRating: 0 }]), 'bca');
assert.equal(sorted('finisher', [
  { id: 'a', tier: 3, value: 12, trust: 1, avgRating: 0 }, { id: 'b', tier: 3, value: 12, trust: 4, avgRating: 0 },
  { id: 'c', tier: 4, value: 25, trust: 0, avgRating: 0 }]), 'cba');
console.log('PASS: Sortierung mit Vertrauensstufe und Ø Bewertung');

// Texte und Werte
const labels = (k) => [0, 1, 2, 3, 4].map((i) => A.thresholdLabel(k, i)).join(' · ');
assert.equal(labels('fan-liebling'), '4,0 · 4,3 · 4,5 · 4,7 · 4,9');
assert.equal(labels('uhrwerk'), '75 % · 85 % · 90 % · 95 % · 98 %');
assert.equal(labels('fels'), '80 % · 90 % · 95 % · 98 % · 100 %');
assert.equal(labels('blitzantwort'), '< 24 Std. · < 8 Std. · < 4 Std. · < 2 Std. · < 30 Min.');
assert.equal(labels('unaufhaltsam'), '4 Wochen · 12 Wochen · 26 Wochen · 52 Wochen · 104 Wochen');
assert.equal(labels('chamaeleon'), '2 Rollen · 3 Rollen · 4 Rollen · 5 Rollen · 6 Rollen');
assert.equal(labels('echtheitssiegel'), 'E-Mail · Telefon · Ausweis · Firma · Bewährt verifiziert');
assert.equal(labels('kritikerstimme'), '3 · 10 · 25 · 50 · 100');
assert.equal(A.formatValue('fan-liebling', 4.876), '4,88 ★');
assert.equal(A.formatValue('blitzantwort', 95), '1,6 Std.');
assert.equal(A.formatValue('blitzantwort', 12), '12 Min.');
assert.equal(A.formatValue('unaufhaltsam', 1), '1 Woche');
assert.equal(A.formatValue('echtheitssiegel', 4), 'Firma');
assert.equal(A.formatValue('finisher', 1234), '1.234');
assert.equal(A.formatValue('finisher', null), '–');
console.log('PASS: Schwellen und Messwerte als Text');

// Profil-Links nur xyntal.com/@name, nichts Fremdes
assert.equal(A.profileUrl('maxim'), 'https://xyntal.com/@maxim');
for (const bad of ['', null, 'a', 'x/../admin', 'javascript:alert(1)', '<b>', 'a b', '-start']) assert.equal(A.profileUrl(bad), null, String(bad));
assert.equal(A.esc('<a href="x">&\''), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;');
console.log('PASS: Profil-Links und Escaping');

// Medaillen: je Abzeichen und Stufe ein Bild, das es auch wirklich gibt
for (let i = 1; i <= 5; i++) assert.ok(HTML.includes(`<symbol id="t${i}"`), 'Form t' + i);
for (const b of A.BADGES) for (let i = 1; i <= 5; i++) {
  const src = A.art(b.key, i);
  assert.equal(src, `/assets/img/abzeichen/${b.key}-${i}.webp`);
  assert.ok(fs.existsSync(path.join(root, 'public', src)), 'Bild fehlt: ' + src);
}
assert.ok(A.svg('uhrwerk', 3).includes('src="/assets/img/abzeichen/uhrwerk-3.webp"') && A.svg('uhrwerk', 3).includes('class="bdg bdg--t3"'));
assert.ok(A.svg('uhrwerk', 3, 20, 'Chronomeister <Gold>').includes('alt="Chronomeister &lt;Gold&gt;"'));
assert.equal(A.svg('uhrwerk', 9), '');
assert.ok(!/<use href="#i-(?!pokal|gebaeude)/.test(HTML), 'keine alten Symbol-Abzeichen mehr im Markup');
console.log('PASS: Abzeichen-SVG');

// Markup passt zu den Daten
const cards = HTML.match(/<article class="bc" [\s\S]*?<\/article>/g) || [];
assert.equal(cards.length, 12, 'zwölf Karten');
A.BADGES.forEach((b, i) => {
  const c = cards[i];
  assert.ok(c.includes(`id="b-${b.key}"`) && c.includes(`data-kind="${b.kind}"`), 'Karte ' + b.key);
  const ths = [...c.matchAll(/<span class="tier-th[^"]*">([^<]*)<\/span>/g)].map((m) => m[1].replace(/&lt;/g, '<'));
  assert.deepEqual(ths, [0, 1, 2, 3, 4].map((k) => A.thresholdLabel(b.key, k)), 'Schwellen in der Karte ' + b.key);
  assert.equal((c.match(/data-tip="/g) || []).length, 5, 'fünf Tooltips ' + b.key);
  assert.equal((c.match(/<button type="button" class="tier-btn"/g) || []).length, 5, 'Tooltips per Tastatur erreichbar ' + b.key);
  for (const h of ['So bekommst du es', 'Dafür steht es', 'Das bringt es dir']) assert.ok(c.includes(h), h + ' in ' + b.key);
  assert.equal(c.includes('Kann sinken, wenn'), b.kind === 'live', '„Kann sinken“ nur bei Live: ' + b.key);
});
assert.equal((HTML.match(/role="tab"/g) || []).length, 13, 'Tabs: Gesamt + 12');
for (const id of ['abzeichen', 'vertrauen', 'bestenlisten', 'stufen', 'echtheitssiegel', 'fragen']) assert.ok(HTML.includes(`id="${id}"`), 'Abschnitt ' + id);
for (const h of ['#abzeichen', '#vertrauen', '#bestenlisten']) assert.ok(HTML.includes(`href="${h}"`), 'Sprunglink ' + h);
assert.equal((HTML.match(/<span class="vname__n">Maxim<\/span>/g) || []).length, 3, 'drei Namens-Varianten mit Maxim');
assert.ok(HTML.includes('· BEWÄHRT') && HTML.includes('chip--firma') && HTML.includes('#rosette'));
for (const w of ['Neu', 'Aktiv', 'Verlässlich', 'Bewährt', 'Vorbild']) assert.ok(new RegExp(`<span class="trust__name"[^>]*>${w}</span>`).test(HTML), 'Vertrauensstufe ' + w);
assert.ok(/30 Tage Schonfrist/.test(HTML) && /Nichts ist käuflich/.test(HTML), 'Regeln sichtbar');
assert.ok(/nur öffentliche Profile/.test(HTML) && /Privatsphäre-Einstellungen/.test(HTML), 'Hinweis auf Datenschutz und Opt-out');
assert.ok(HTML.includes('Bestenlisten starten bald'), 'leerer Zustand ohne JS');
assert.ok(HTML.includes('<a class="nav-main nav-end" href="/abzeichen" aria-current="page">Abzeichen</a>'), 'Navigation markiert die Seite');
console.log('PASS: Markup passt zu den Daten');

// Website-Regeln: keine Inline-Skripte (CSP script-src 'self'), nichts von außen, kein Glow
const scripts = [...HTML.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
for (const [, attrs, body] of scripts) assert.ok(/\ssrc="\/?[a-z]/.test(attrs) && !body.trim(), 'nur eigene Skriptdateien: ' + attrs);
assert.ok(!/https?:\/\/(?!xyntal\.com|db\.xyntal\.de|www\.tiktok\.com|www\.instagram\.com|discord\.gg)[a-z]/i.test(HTML.replace(/<meta[^>]*>|<link rel="(canonical|alternate)"[^>]*>/g, '')), 'keine fremden Adressen');
assert.ok(!/text-shadow|drop-shadow|filter:\s*blur|radial-gradient/.test(CSS), 'flach: kein Glow');
assert.ok(!/\bon[a-z]+="/i.test(HTML), 'keine Inline-Handler');
console.log('PASS: CSP und Stil');

// Navigation: jede Seite mit Hauptnavigation führt zu /abzeichen
const pub = path.join(root, 'public');
for (const f of fs.readdirSync(pub).filter((f) => f.endsWith('.html'))) {
  const h = fs.readFileSync(path.join(pub, f), 'utf8');
  if (/class="nav-main" href="\/xchange"/.test(h) || /class="top__nav"/.test(h)) assert.ok(/href="\/abzeichen"/.test(h), 'Abzeichen in der Navigation: ' + f);
}
assert.ok(read('public/i18n-en.js').includes('"Abzeichen": "Badges"'));
assert.ok(read('public/site-search.js').includes('href: "/abzeichen"'));
console.log('PASS: Navigation, Suche, Englisch');

// Migration: nur öffentliche Felder, Opt-out, Mindestwerte, keine direkten Tabellenrechte
assert.ok(/leaderboard_opt_out boolean not null default false/.test(SQL));
assert.ok(/not p\.leaderboard_opt_out/.test(SQL), 'Opt-out ausgeschlossen');
assert.ok(/has_public_card|c\.is_public and c\.handle is not null/.test(SQL) && /p\.is_public/.test(SQL) && /ban_active/.test(SQL), 'nur öffentliche, nicht gesperrte Profile');
assert.ok(/b\.sample_size >= 5/.test(SQL) && /b\.sample_size >= 10/.test(SQL), 'Mindestwerte');
assert.ok(/limit 50/.test(SQL), 'Top 50');
assert.ok(/revoke all on public\.member_badges from anon, authenticated/.test(SQL) && /revoke all on public\.member_trust from anon, authenticated/.test(SQL), 'Tabellen nur über Funktionen');
assert.ok(/grant execute on function public\.badge_leaderboard\(text, text\) to anon, authenticated/.test(SQL));
assert.ok(/grant execute on function public\.badge_my_rank\(text, text\) to authenticated;/.test(SQL), 'eigener Platz nur angemeldet');
assert.ok(!/grant execute on function public\.badge_board_rows/.test(SQL) && !/grant execute on function public\.badge_board_members/.test(SQL), 'interne Funktionen nicht freigegeben');
const pub50 = SQL.match(/create or replace function public\.badge_leaderboard[\s\S]*?\$\$;/)[0];
assert.ok(!/user_id/.test(pub50.split('as $$')[0]), 'öffentliche Liste ohne user_id');
assert.ok(/'abzeichen'\]/.test(SQL), 'Wunsch-Link „abzeichen“ reserviert');
assert.ok(/LEADERBOARD_LIVE = false/.test(PAGE), 'Bestenlisten aus, bis die Migration läuft');
console.log('PASS: Migration');

console.log('Alle Abzeichen-Tests bestanden.');
