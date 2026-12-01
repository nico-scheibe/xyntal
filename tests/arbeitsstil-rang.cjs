// Arbeitsstil-Test (/arbeitsstil): Rangfolge je Block (public/pages/arbeitsstil-rang.js) und der Body
// für POST /profile/assessment. Der App-Server nimmt nur 28 × { ranks: [r0, r1, r2, r3] } an, jede
// Zahl von 1 bis 4 genau einmal (server/src/profiles/routes.ts, parseAnswers).
// Läuft ohne Browser: node tests/arbeitsstil-rang.cjs
const fs = require('fs'), vm = require('vm'), assert = require('assert');
const win = {};
vm.runInContext(fs.readFileSync('public/pages/arbeitsstil-rang.js', 'utf8'), vm.createContext({ window: win }));
const { BLOCK_COUNT, isQuestionnaire, arrowTarget, emptyRanks, setRank, missingRanks, isComplete, hasAny, isDraft, toBody } = win.XyntalArbeitsstil;
const same = (a, b, msg) => assert.deepEqual([...a], b, msg); // Arrays aus dem vm-Kontext haben ein anderes Array.prototype

// Dieselben Regeln wie parseAnswers auf dem App-Server
assert.equal(BLOCK_COUNT, 28, 'Blockzahl wie auf dem App-Server');
function parseAnswers(body) {
  const raw = body?.answers;
  if (!Array.isArray(raw) || raw.length !== BLOCK_COUNT) return null;
  const answers = [];
  for (const entry of raw) {
    if (entry === null || typeof entry !== 'object') return null;
    const ranks = entry.ranks;
    if (!Array.isArray(ranks) || ranks.length !== 4) return null;
    for (const rank of ranks) if (typeof rank !== 'number' || !Number.isInteger(rank) || rank < 1 || rank > 4) return null;
    if (new Set(ranks).size !== 4) return null;
    answers.push({ ranks: [...ranks] });
  }
  return answers;
}

// Setzen
same(emptyRanks(), [-1, -1, -1, -1]);
let r = setRank(emptyRanks(), 2, 1);
same(r, [-1, -1, 1, -1]);
const before = emptyRanks(); setRank(before, 0, 3);
same(before, [-1, -1, -1, -1], 'setRank ändert die übergebene Liste nicht');
// Entfernen: derselbe Rang noch einmal
same(setRank(r, 2, 1), [-1, -1, -1, -1]);
// Anderer Rang für dieselbe Aussage ersetzt den alten
same(setRank(r, 2, 4), [-1, -1, 4, -1]);
// Tauschen: Aussage ohne Rang nimmt einen vergebenen Rang, die bisherige Inhaberin steht ohne da
same(setRank(r, 0, 1), [1, -1, -1, -1]);
// Tauschen: beide haben einen Rang
same(setRank([1, 2, 3, 4], 0, 4), [4, 2, 3, 1]);
same(setRank([1, 2, -1, -1], 1, 1), [2, 1, -1, -1]);
// Unsinnige Eingaben ändern nichts
for (const [s, k] of [[4, 1], [-1, 1], [0, 0], [0, 5], [0, 1.5], ['0', 1], [0, NaN]]) same(setRank([1, 2, -1, -1], s, k), [1, 2, -1, -1], `setRank(${s}, ${k})`);
console.log('PASS: setzen, entfernen, tauschen');

// Jede Folge von Klicks hält die Ränge eindeutig
let seed = 7; const rnd = (n) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
r = emptyRanks();
for (let i = 0; i < 5000; i++) {
  r = setRank(r, rnd(4), 1 + rnd(4));
  const set = [...r].filter((x) => x !== -1);
  assert.ok(set.every((x) => x >= 1 && x <= 4) && new Set(set).size === set.length && r.length === 4, 'Ränge eindeutig: ' + [...r]);
  assert.equal(isComplete(r), set.length === 4);
  same(missingRanks(r), [1, 2, 3, 4].filter((x) => !set.includes(x)));
}
console.log('PASS: 5000 zufällige Klicks, Ränge bleiben eindeutig');

// Vollständig erst mit allen vier Rängen (Weiter/Fertig)
assert.equal(isComplete(emptyRanks()), false);
assert.equal(isComplete([1, 2, 3, -1]), false);
assert.equal(isComplete([1, 2, 3, 3]), false);
assert.equal(isComplete([4, 2, 1, 3]), true);
assert.equal(isComplete({ most: 0, least: 1 }), false);
same(missingRanks([-1, 3, -1, 1]), [2, 4]);
assert.equal(hasAny(emptyRanks()), false); assert.equal(hasAny([-1, -1, 2, -1]), true);
console.log('PASS: vollständig / fehlende Ränge');

// Zwischenstände: alte Entwürfe ({ most, least }) und kaputte Daten werden nicht geladen
const fresh = () => Array.from({ length: BLOCK_COUNT }, emptyRanks);
assert.equal(isDraft(fresh(), BLOCK_COUNT), true);
assert.equal(isDraft(JSON.parse(JSON.stringify(fresh().map(() => [2, -1, 1, -1]))), BLOCK_COUNT), true);
assert.equal(isDraft(Array.from({ length: BLOCK_COUNT }, () => ({ most: 0, least: 2 })), BLOCK_COUNT), false, 'altes Format');
assert.equal(isDraft(Array.from({ length: BLOCK_COUNT }, () => ({ most: -1, least: -1 })), BLOCK_COUNT), false, 'altes Format, leer');
assert.equal(isDraft(fresh().slice(1), BLOCK_COUNT), false, 'falsche Länge');
for (const bad of [[1, 2, 3], [1, 2, 3, 4, -1], [1, 1, -1, -1], [0, -1, -1, -1], [5, -1, -1, -1], ['1', -1, -1, -1], [1.5, -1, -1, -1], [null, -1, -1, -1], null, 'abcd'])
  assert.equal(isDraft([bad, ...fresh().slice(1)], BLOCK_COUNT), false, 'kaputter Block: ' + JSON.stringify(bad));
for (const bad of [null, undefined, {}, 'x', 28]) assert.equal(isDraft(bad, BLOCK_COUNT), false);
console.log('PASS: Zwischenstände, altes Format fällt durch');

// Body: ein komplett ausgefüllter Test geht beim Server durch, ein unvollständiger nicht
const orders = [[1, 2, 3, 4], [4, 3, 2, 1], [2, 4, 1, 3], [3, 1, 4, 2]];
let answers = fresh();
answers = answers.map((ranks, b) => { orders[b % 4].forEach((rank, s) => { ranks = setRank(ranks, s, rank); }); return ranks; });
const body = JSON.parse(JSON.stringify(toBody(answers))); // so, wie er über die Leitung geht
const parsed = parseAnswers(body);
assert.ok(parsed, 'Server nimmt den Body an');
assert.equal(parsed.length, BLOCK_COUNT);
assert.deepEqual(Object.keys(body), ['answers']);
body.answers.forEach((a, b) => { assert.deepEqual(Object.keys(a), ['ranks']); assert.deepEqual(a.ranks, orders[b % 4]); });
toBody(answers).answers[0].ranks[0] = 9;
same(answers[0], orders[0], 'toBody gibt Kopien heraus');
assert.equal(parseAnswers(JSON.parse(JSON.stringify(toBody(fresh())))), null, 'leerer Test');
const oneOpen = answers.slice(); oneOpen[27] = setRank(oneOpen[27], 0, oneOpen[27][0]);
assert.equal(parseAnswers(JSON.parse(JSON.stringify(toBody(oneOpen)))), null, 'ein Rang fehlt');
assert.equal(parseAnswers({ answers: Array.from({ length: BLOCK_COUNT }, () => ({ most: 0, least: 1 })) }), null, 'altes Format lehnt der Server ab');
console.log('PASS: Body für POST /profile/assessment besteht parseAnswers');

// Fragebogen vom Server: nur 28 Blöcke zu je vier Aussagen werden angezeigt
const block = () => ({ statements: ['a', 'b', 'c', 'd'] });
const sheet = () => Array.from({ length: BLOCK_COUNT }, block);
assert.equal(isQuestionnaire(sheet()), true);
assert.equal(isQuestionnaire(JSON.parse(JSON.stringify(sheet()))), true);
for (const bad of [undefined, null, [], {}, 'x', sheet().slice(1), [...sheet(), block()]]) assert.equal(isQuestionnaire(bad), false, 'Fragebogen: ' + JSON.stringify(bad)?.slice(0, 40));
for (const bad of [null, {}, 'abcd', ['a', 'b', 'c', 'd'], { statements: ['a', 'b', 'c'] }, { statements: ['a', 'b', 'c', 'd', 'e'] }, { statements: ['a', 'b', 'c', 4] }, { statements: ['a', 'b', 'c', ' '] }, { statements: 'abcd' }])
  assert.equal(isQuestionnaire([...sheet().slice(1), bad]), false, 'Block: ' + JSON.stringify(bad));
console.log('PASS: Fragebogen nur mit 28 Blöcken zu je vier Aussagen');

// Pfeiltasten verschieben nur den Fokus in der Vierergruppe, alle anderen Tasten nicht
assert.equal(arrowTarget(1, 'ArrowRight'), 2); assert.equal(arrowTarget(2, 'ArrowDown'), 3); assert.equal(arrowTarget(4, 'ArrowRight'), 1);
assert.equal(arrowTarget(3, 'ArrowLeft'), 2); assert.equal(arrowTarget(2, 'ArrowUp'), 1); assert.equal(arrowTarget(1, 'ArrowLeft'), 4);
for (const key of [' ', 'Enter', 'Tab', 'a', '']) assert.equal(arrowTarget(2, key), 0, 'Taste ' + key);
assert.equal(arrowTarget(0, 'ArrowRight'), 0); assert.equal(arrowTarget(NaN, 'ArrowLeft'), 0);
console.log('PASS: Pfeiltasten');

// Seite: Logik vor arbeitsstil.js eingebunden, kein altes Format mehr, englische Texte vorhanden
const html = fs.readFileSync('public/arbeitsstil.html', 'utf8'), page = fs.readFileSync('public/pages/arbeitsstil.js', 'utf8');
assert.ok(html.indexOf('/pages/arbeitsstil-rang.js?v=') > 0 && html.indexOf('/pages/arbeitsstil-rang.js?v=') < html.indexOf('/pages/arbeitsstil.js?v='), 'arbeitsstil-rang.js vor arbeitsstil.js');
assert.ok(!/\bmost\b|\bleast\b/.test(page), 'kein most/least mehr in arbeitsstil.js');
assert.ok(page.includes('R.toBody(answers)'));
assert.ok(!/\b28\b/.test(page.replace(/^\s*\/\/.*$/gm, '')), 'Blockzahl steht nur in arbeitsstil-rang.js');
const i18n = { window: {} };
vm.runInContext(fs.readFileSync('public/i18n-en.js', 'utf8'), vm.createContext(i18n));
const dict = i18n.window.XYNTAL_EN;
for (const [, text] of page.matchAll(/\bt\("([^"]+)"\)/g)) assert.ok(dict[text], 'Übersetzung fehlt: ' + text);
for (const text of ['Wird gespeichert …', 'Fertig', 'Weiter']) assert.ok(dict[text], 'Übersetzung fehlt: ' + text);
const intro = html.match(/<p>(Wie arbeitest du am liebsten\?[^<]+)<\/p>/)[1];
assert.ok(dict[intro], 'Übersetzung der Einleitung fehlt');
console.log('PASS: Einbindung und englische Texte');
