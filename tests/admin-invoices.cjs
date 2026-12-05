// Rechnungen im Admin (public/pages/admin-invoices.js): Beträge, Zeitraum, Grenzen, Kunde, Suche → Query.
// Läuft ohne Browser: node tests/admin-invoices.cjs
const fs = require('fs'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync('public/pages/admin-invoices.js', 'utf8');
const win = {};
vm.runInContext(src, vm.createContext({ window: win, URLSearchParams }));
const { money, germanDay, period, customer, share, tone, query, STATUS } = win.XyntalAdminInvoices;

assert.match(money(2900), /^29,00\s€$/);
assert.match(money(-1000), /^-10,00\s€$/);
assert.equal(germanDay('2026-12-05'), '05.12.2026');
assert.equal(germanDay(null), '');

assert.equal(period({}), '');
assert.equal(period({ serviceFrom: '2026-12-01', serviceTo: '2026-12-01' }), '01.12.2026');
assert.equal(period({ serviceFrom: '2026-12-01', serviceTo: '2026-12-31' }), '01.12.2026 – 31.12.2026');

assert.equal(customer({ company: 'ACME', name: 'Pat', email: 'p@x.de' }), 'ACME, Pat');
assert.equal(customer({ email: 'p@x.de' }), 'p@x.de');
assert.equal(customer(null), 'Unbekannt');

assert.equal(share(1_250_000, 2_500_000), 50);
assert.equal(share(3_000_000, 2_500_000), 100);
assert.equal(share(-5, 100), 0);
assert.equal(tone(50), 'ok'); assert.equal(tone(80), 'warn'); assert.equal(tone(100), 'danger');

assert.equal(query({}).qs, '?limit=50');
assert.equal(query({ q: ' Pat ', from: '2026-01-01', to: '2026-12-31' }, 50).qs, '?q=Pat&from=2026-01-01&to=2026-12-31&limit=50&offset=50');
assert.equal(query({ q: 'x', from: '2026-01-01' }, 0, false).qs, '?q=x&from=2026-01-01');
assert.equal(query({}, 0, false).qs, '');
assert.ok(query({ from: '2026-12-31', to: '2026-01-01' }).error);

for (const s of ['paid', 'cancelled', 'partially_refunded', 'cancellation', 'legacy']) assert.ok(STATUS[s], s);
console.log('admin-invoices: ok');
