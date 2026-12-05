// /mitglieder ohne Konto: Die Seite fragt von profiles nur freigegebene Spalten ab und nimmt die Badges aus der
// Karte von get_member_cards() (public/pages/mitglieder.js, Migration 20261202120000_profiles_spalten_anon.sql).
// Läuft ohne Browser: node tests/mitglieder-anon.cjs
const fs = require('fs'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync('public/pages/mitglieder.js', 'utf8');

// Spalten, die anon nach der Migration lesen darf – aus der Migration selbst gelesen
const sql = fs.readFileSync('supabase/migrations/20261202120000_profiles_spalten_anon.sql', 'utf8').replace(/--[^\n]*/g, '');
const allowed = new Set(/grant select \(([^)]+)\)\s+on public\.profiles to anon/.exec(sql)[1].split(',').map((s) => s.trim()));
const locked = ['is_admin', 'is_premium', 'plan', 'is_beta_tester', 'banned', 'banned_until', 'review_locked',
  'about', 'phase', 'category', 'offer', 'seek', 'linkedin', 'instagram', 'website', 'is_public', 'is_verified', 'avatar_item'];
assert.deepEqual([...allowed].sort(), ['avatar_path', 'banner_path', 'created_at', 'headline', 'id', 'name', 'status']);
for (const c of locked) assert.ok(!allowed.has(c), c + ' ist für anon gesperrt');
assert.ok(/revoke select on public\.profiles from anon;/.test(sql));
assert.ok(!/\b(grant|revoke)\b[^;]*\bauthenticated\b/.test(sql), 'kein grant/revoke gegen authenticated');

// Community (auch ohne Konto lesbar): Die Einbettungen des Autors nutzen nur freigegebene Spalten
const embeds = [...fs.readFileSync('public/pages/community.js', 'utf8').matchAll(/profiles!\w+\(([^)]*)\)/g)].map((m) => m[1].split(',').map((s) => s.trim()));
assert.equal(embeds.length, 4, 'vier Einbettungen in community.js');
for (const cols of embeds) for (const c of cols) assert.ok(allowed.has(c), `community.js: Spalte ${c} ist für anon frei`);
console.log('PASS: Migration gibt genau sieben Spalten frei; Einbettungen in community.js passen dazu');

const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222', C = '33333333-3333-4333-8333-333333333333', D = '44444444-4444-4444-8444-444444444444';
// Profilzeilen, wie die Datenbank sie führt (mit internen Spalten)
const rows = [
  { id: A, name: 'Ada', avatar_path: `${A}/${A}.jpg`, status: 'approved', created_at: '2026-11-03', is_verified: true, is_admin: true, is_premium: true, banned: false },
  { id: B, name: 'Ben', avatar_path: `${B}/${B}.gif`, status: 'approved', created_at: '2026-11-02', is_verified: false, is_admin: false, is_premium: false, banned: false },
  { id: D, name: 'Ohne Karte', avatar_path: null, status: 'approved', created_at: '2026-11-01', is_verified: true, is_admin: true, is_premium: false, banned: false },
];
const cards = [
  { user_id: A, handle: 'ada', name: 'Ada L.', is_verified: true, is_admin: true, is_premium: true, avatar_path: `${A}/${A}.jpg` },
  { user_id: B, handle: 'ben', name: 'Ben', is_verified: false, is_admin: false, is_premium: false, avatar_path: null },
  { user_id: C, handle: null, name: 'Nur Karte', is_verified: true, is_admin: false, is_premium: false, avatar_path: null },
];

// strict = Datenbank nach der Migration (anon): * und gesperrte Spalten scheitern mit 42501.
// sonst  = heutiger Stand: alles lesbar.
async function run({ strict, me }) {
  const calls = [];
  const grid = { innerHTML: '', addEventListener() {} };
  const notice = { innerHTML: '', addEventListener() {}, insertAdjacentHTML(_, h) { this.innerHTML += h; } };
  const tiles = [];
  const query = (table) => {
    const q = { cols: null, filters: [], order: null };
    const api = {
      select(cols) { q.cols = cols; return api; },
      neq(col, val) { q.filters.push(col); q.neq = [col, val]; return api; },
      order(col) { q.order = col; return api; },
      then(ok, fail) {
        calls.push({ table, ...q });
        const cols = q.cols === '*' ? ['*'] : q.cols.split(',').map((s) => s.trim());
        const used = [...cols, ...q.filters, q.order].filter(Boolean);
        if (strict && used.some((c) => c === '*' || !allowed.has(c))) return Promise.resolve({ data: null, error: { code: '42501', message: 'permission denied for table profiles' } }).then(ok, fail);
        let out = rows.filter((r) => !q.neq || r[q.neq[0]] !== q.neq[1]);
        if (q.order) out = [...out].sort((a, b) => (a[q.order] < b[q.order] ? 1 : -1));
        out = out.map((r) => (cols[0] === '*' ? { ...r } : Object.fromEntries(cols.map((c) => [c, r[c]]))));
        return Promise.resolve({ data: out, error: null }).then(ok, fail);
      },
    };
    return api;
  };
  const XyntalCardHtml = (c, opts) => { tiles.push({ c, opts }); return `<card ${c.user_id}>`; };
  XyntalCardHtml.hydrate = () => {};
  const ctx = vm.createContext({
    document: { getElementById: (id) => (id === 'grid' ? grid : notice), addEventListener() {} },
    window: { XyntalCardHtml },
    location: {},
    currentMember: async () => me,
    sb: { from: query, rpc: async (name) => (name === 'get_member_cards' ? { data: cards } : { data: null }) },
    unwrap: ({ data, error }) => { if (error) throw error; return data; },
    esc: (s) => String(s ?? ''),
    friendlyError: (e) => 'FEHLER: ' + (e.message || e),
    encodeURIComponent, Map, Set, Array,
  });
  vm.runInContext(src, ctx);
  await new Promise((r) => setTimeout(r, 20));
  return { calls, grid, notice, tiles };
}

(async () => {
  for (const strict of [true, false]) {
    const label = strict ? 'nach der Migration' : 'heutiger Stand';
    const { calls, grid, notice, tiles } = await run({ strict, me: null });
    assert.ok(!/FEHLER/.test(grid.innerHTML), `${label}: kein Fehler (${grid.innerHTML})`);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].table, 'profiles');
    const cols = calls[0].cols.split(',').map((s) => s.trim());
    assert.ok(!cols.includes('*'), 'kein select *');
    for (const c of [...cols, ...calls[0].filters, calls[0].order]) assert.ok(allowed.has(c), `Spalte ${c} ist für anon frei`);
    // Reihenfolge: Admins, dann Verifizierte, dann der Rest (je nach created_at, Karten ohne lesbare Profilzeile danach); "Ohne Karte" fehlt
    assert.deepEqual(tiles.map((t) => t.c.user_id), [A, C, B], label);
    // Badges kommen aus der Karte
    assert.deepEqual(tiles.map((t) => [t.c.is_verified, t.c.is_admin]), [[true, true], [true, false], [false, false]], label);
    // Bild: JPG immer, GIF nur mit Paid, ohne Pfad keins
    assert.deepEqual(tiles.map((t) => !!t.opts.avatarAttrs), [true, false, false], label);
    assert.ok(tiles.every((t) => t.opts.messageUrl === ''), 'ohne Konto kein Anschreiben');
    assert.match(notice.innerHTML, /öffentlichen Profile/);
  }
  console.log('PASS: ohne Konto – nur freigegebene Spalten, Badges aus der Karte, heute und nach der Migration gleich');

  // Mit Konto: Anschreiben für fremde Karten, nicht für die eigene
  const { tiles, grid } = await run({ strict: false, me: { id: A, status: 'approved' } });
  assert.ok(!/FEHLER/.test(grid.innerHTML));
  assert.deepEqual(tiles.map((t) => !!t.opts.messageUrl), [false, true, true]);
  console.log('PASS: mit Konto – Anschreiben nur bei fremden Karten');

  // Gegenprobe: Der alte Stand der Seite (select("*")) scheitert nach der Migration – der Stub prüft also wirklich.
  const old = src.replace('.select("id, name, avatar_path")', '.select("*")');
  assert.notEqual(old, src);
  const calls = [];
  const grid2 = { innerHTML: '', addEventListener() {} };
  const fail = { data: null, error: { code: '42501', message: 'permission denied for table profiles' } };
  const chain = { select(c) { calls.push(c); return chain; }, neq: () => chain, order: () => chain, then: (ok, no) => Promise.resolve(fail).then(ok, no) };
  vm.runInContext(old, vm.createContext({
    document: { getElementById: () => grid2 }, window: {}, location: {}, currentMember: async () => null,
    sb: { from: () => chain, rpc: async () => ({ data: [] }) },
    unwrap: ({ data, error }) => { if (error) throw error; return data; }, esc: String, friendlyError: (e) => 'FEHLER: ' + e.message,
  }));
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(calls, ['*']);
  assert.match(grid2.innerHTML, /FEHLER: permission denied/);
  console.log('PASS: Gegenprobe – select("*") scheitert nach der Migration');
})().catch((e) => { console.error(e); process.exit(1); });
