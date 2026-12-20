// Gemeinsamer Footer: Jede Seite trägt genau die Vorlage tools/site-footer.html. Abweichung beheben: node tools/site-footer.cjs
const assert = require('node:assert/strict');
const { run } = require('../tools/site-footer.cjs');

const problems = run(true);
assert.deepEqual(problems, [], 'Footer weicht ab:\n' + problems.join('\n'));
console.log('PASS: Footer auf allen Seiten gleich');
