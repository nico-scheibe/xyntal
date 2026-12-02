// Angemeldete Konten lesen von profiles nur die Inhaltsspalten (17 feste, dazu avatar_item, falls die Spalte existiert); die internen Felder der eigenen Zeile kommen aus
// get_my_profile(), die fremder Zeilen im Adminbereich aus admin_member_flags()
// (supabase/migrations/20261203120000_profiles_spalten_authenticated.sql).
// Geprüft wird ohne Browser und ohne Datenbank:
//   1) Die Migration gibt genau die 17 festen Spalten frei, avatar_item nur bedingt (do-Block mit execute).
//   2) Statisch, über allen Website- und Server-Code (public/, hosting/, server.py, supabase/functions, ios/): Keine
//      Abfrage auf profiles nutzt "*", ein leeres .select() oder eine gesperrte Spalte (auch nicht als Filter oder
//      Sortierung) – außer im Rückfall, der nur läuft, solange die Funktion in der Datenbank fehlt (PGRST202 / 404).
//      Das App-Bundle public/app/assets/index-*.js (Build ohne Quelltext) wird eigens geprüft: genau zwei Abfragen
//      auf profiles, die Mitgliederliste mit freigegebenen Spalten und die eigene Zeile über get_my_profile() mit
//      select("*") nur im Rückfall; dieser Ausdruck wird in 3) auch ausgeführt.
//   3) Simuliert für beide Datenbankstände: myProfile()/currentMember() aus public/app.js und isAdmin() aus
//      public/invite.js. Vorher (Funktion fehlt): Rückfall auf die Tabelle. Nachher: nur die Funktion, kein
//      Tabellenzugriff. Anderer Fehler: KEIN Rückfall.
// Start aus dem Projektordner: node tests/profiles-authenticated-client.cjs
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');

// ---- 1) Spaltenliste aus der Migration selbst ----
const sql = fs.readFileSync('supabase/migrations/20261203120000_profiles_spalten_authenticated.sql', 'utf8').replace(/--[^\n]*/g, '');
const grants = [...sql.matchAll(/grant select \(([^)]+)\)\s+on public\.profiles to authenticated/g)].map((m) => m[1].split(',').map((s) => s.trim()));
assert.equal(grants.length, 2, 'ein festes grant select und eins für avatar_item');
const [fixed, [optional]] = grants;
assert.deepEqual(fixed.slice().sort(), ['about', 'avatar_path', 'banner_path', 'category', 'created_at', 'headline', 'id',
  'instagram', 'is_public', 'is_verified', 'linkedin', 'name', 'offer', 'phase', 'seek', 'status', 'website']);
// avatar_item ist optional: nur per execute im do-Block, wenn die Spalte existiert (live fehlt sie).
assert.equal(optional, 'avatar_item');
assert.equal(grants[1].length, 1);
assert.ok(/if exists \(select 1 from information_schema\.columns[^;]*column_name = 'avatar_item'\) then\s+execute 'grant select \(avatar_item\) on public\.profiles to authenticated';/.test(sql),
  'avatar_item wird nur freigegeben, wenn die Spalte existiert');
// Für die statische Prüfung zählt avatar_item als frei: Ohne die Spalte scheitert die Abfrage ohnehin, mit ihr ist sie freigegeben.
const allowed = new Set([...fixed, optional]);
const LOCKED = ['is_admin', 'is_premium', 'plan', 'is_beta_tester', 'banned', 'banned_until', 'review_locked'];
for (const c of LOCKED) assert.ok(!allowed.has(c), c + ' ist für authenticated gesperrt');
assert.ok(/revoke select on public\.profiles from authenticated;/.test(sql));
assert.ok(!/grant select on public\.profiles/.test(sql), 'kein select auf die ganze Tabelle');
assert.ok(!/\b(grant|revoke)\b[^;]*\bon public\.profiles\b[^;]*\banon\b/.test(sql), 'anon bleibt beim Stand aus Teil 1');
assert.ok(!/\bgrant (update|insert|delete|all)\b[^;]*public\.profiles/.test(sql), 'Schreibrechte bleiben unberührt');
console.log('PASS: Migration gibt authenticated genau 17 feste Spalten frei (avatar_item bedingt), keine interne');

// ---- 2) Statische Prüfung ----
function files(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!/^(node_modules|assets|vendor|\.git)$/.test(e.name)) files(p, out); }
    else if (/\.(js|cjs|mjs|html|ts|py|swift)$/.test(e.name) && !/^i18n-/.test(e.name)) out.push(p);
  }
  return out;
}
const sources = [...files('public'), ...files('hosting'), 'server.py', ...files(path.join('supabase', 'functions')), ...files('ios')];
assert.ok(sources.some((f) => f.endsWith('.swift')) && sources.some((f) => f.startsWith(path.join('supabase', 'functions'))), 'ios/ und supabase/functions werden durchsucht');
assert.ok(sources.includes(path.join('public', 'app.js')) && sources.includes(path.join('hosting', 'daki', 'media-store.cjs')));
assert.ok(!sources.some((f) => f.includes(path.join('public', 'app', 'assets'))), 'der Build wird nicht geprüft');

// Ein Rückfall ist erlaubt, wenn dieselbe Anweisung oder die Zeilen direkt davor an der fehlenden Funktion hängen.
const FALLBACK = /PGRST202|rpcMissing\(|\.status === 404/;
const cols = (s) => s.split(',').map((c) => c.trim()).filter(Boolean);
// Liefert alle Zugriffe auf profiles in einem Quelltext: { line, text, used: [Spalten, '*' oder '' für leeres select] }
function accesses(src) {
  const out = [];
  const lineOf = (i) => src.slice(0, i).split('\n').length;
  // a) supabase-js: from("profiles") … bis zum Ende der Anweisung
  for (const m of src.matchAll(/\.from\(\s*["']profiles["']\s*\)/g)) {
    const rest = src.slice(m.index);
    const text = rest.slice(0, rest.search(/;|\n\s*\n/) + 1 || 400);
    const used = [];
    for (const s of text.matchAll(/\.select\(\s*(?:["'`]([^"'`]*)["'`])?\s*\)/g)) used.push(...(s[1] === undefined ? [''] : cols(s[1])));
    for (const f of text.matchAll(/\.(?:eq|neq|in|is|gt|gte|lt|lte|like|ilike|order|not|contains)\(\s*["'`]([a-z_]+)["'`]/g)) used.push(f[1]);
    for (const f of text.matchAll(/\.(?:or|filter)\(\s*["'`]([^"'`]*)["'`]/g)) used.push(...LOCKED.filter((c) => new RegExp(`\\b${c}\\b`).test(f[1])));
    out.push({ line: lineOf(m.index), text, used, select: /\.select\(/.test(text) });
  }
  // b) fetch direkt gegen PostgREST: /rest/v1/profiles?…
  for (const m of src.matchAll(/\/rest\/v1\/profiles\?([^`"'\s]*)/g)) {
    const used = [];
    const q = m[1].replace(/\$\{[^}]*\}/g, 'X');
    const sel = /(?:^|&)select=([^&]*)/.exec(q);
    used.push(...(sel ? cols(sel[1]) : ['*'])); // ohne select liefert PostgREST alle Spalten
    for (const p of q.split('&')) { const k = p.split('=')[0]; if (k && !['select', 'limit', 'offset'].includes(k)) used.push(k === 'order' ? p.split('=')[1].split('.')[0] : k); }
    out.push({ line: lineOf(m.index), text: m[0], used, select: true });
  }
  // c) Einbettung in die Abfrage einer anderen Tabelle: author:profiles!fk(spalten)
  for (const m of src.matchAll(/profiles(?:![a-z_]+)?\(([^)]*)\)/g)) {
    if (/^\s*["'`]/.test(m[1]) || !/^[\sa-z_,*]+$/.test(m[1])) continue; // from("profiles") u. Ä., oben erfasst
    out.push({ line: lineOf(m.index), text: m[0], used: cols(m[1]), select: true });
  }
  return out;
}
const bad = (a) => a.used.filter((c) => !allowed.has(c));
let total = 0, fallbacks = 0;
const problems = [];
for (const file of sources) {
  const src = fs.readFileSync(file, 'utf8');
  const lines = src.split('\n');
  for (const a of accesses(src)) {
    total++;
    if (!bad(a).length) continue;
    const around = lines.slice(Math.max(0, a.line - 4), a.line).join('\n') + a.text;
    if (FALLBACK.test(around)) { fallbacks++; continue; }
    problems.push(`${file}:${a.line} nutzt ${bad(a).map((c) => c || 'leeres select()').join(', ')}`);
  }
}
assert.deepEqual(problems, [], 'Abfragen auf profiles mit "*", leerem select() oder gesperrter Spalte außerhalb eines Rückfalls');
assert.ok(total >= 20, `die Suche findet die Zugriffe (${total})`);
// Rückfälle: app.js, account-menu.js, page-editor.js, invite.js, demo-app.js, media-store.cjs je einer, admin.js zwei
assert.equal(fallbacks, 8, `genau die bekannten Rückfälle (${fallbacks})`);
// Gegenprobe: Die Suche erkennt die Muster, die vor dieser Änderung im Code standen.
const old = [
  ['sb.from("profiles").select("*").eq("id", x).maybeSingle();', ['*']],
  ['unwrap(await sb.from("profiles").update(p).eq("id", me.id).select().single());', ['']],
  ['c.from("profiles").select("name, avatar_path, is_admin").eq("id", x).maybeSingle();', ['is_admin']],
  ['sb.from("profiles").select("id,is_verified,is_beta_tester,banned,banned_until").then(unwrap)', ['is_beta_tester', 'banned', 'banned_until']],
  ['fetch(`${SUPA}/rest/v1/profiles?id=eq.${s.uid}&select=is_admin`, {})', ['is_admin']],
  ['fetch(`${u}/rest/v1/profiles?is_admin=eq.true&select=id`)', ['is_admin']],
  ['fetch(`${u}/rest/v1/profiles?id=eq.${x}`)', ['*']],
  ['sb.from("profiles").select("id").eq("banned", true);', ['banned']],
  ['sb.from("profiles").select("id").order("plan");', ['plan']],
  ['sb.from("posts").select("id, author:profiles!posts_author_id_fkey(id, is_premium)")', ['is_premium']],
];
for (const [code, want] of old) assert.deepEqual(accesses(code).flatMap(bad), want, 'Gegenprobe: ' + code);
assert.deepEqual(accesses('sb.from("profiles").update({ a: 1 }).eq("id", x);').flatMap(bad), [], 'update ohne select ist in Ordnung');
// Die umgestellten Stellen rufen die Funktionen wirklich auf
for (const [file, fn] of [['public/app.js', 'get_my_profile'], ['public/account-menu.js', 'get_my_profile'], ['public/page-editor.js', 'get_my_profile'],
  ['public/invite.js', 'get_my_profile'], ['public/demo-app.js', 'get_my_profile'], ['hosting/daki/media-store.cjs', 'get_my_profile'],
  ['public/pages/admin.js', 'admin_member_flags']]) {
  assert.ok(new RegExp(`rpc(\\(["']|/)${fn}\\b`).test(fs.readFileSync(file, 'utf8')), `${file} ruft ${fn}() auf`);
}
for (const [file, call] of [['public/link-editor.js', 'myProfile(session.user.id)'], ['public/pages/profil.js', 'myProfile(me.id)']]) {
  assert.ok(fs.readFileSync(file, 'utf8').includes(call), `${file} nutzt myProfile() aus app.js`);
}

// Das App-Bundle: Build ohne Quelltext im Repo, eine Stelle von Hand umgestellt.
const bundleDir = path.join('public', 'app', 'assets');
const bundleNames = fs.readdirSync(bundleDir).filter((f) => /^index-.*\.js$/.test(f));
assert.equal(bundleNames.length, 1, 'genau ein Bundle');
const bundle = fs.readFileSync(path.join(bundleDir, bundleNames[0]), 'utf8');
assert.ok(fs.readFileSync(path.join('public', 'app', 'index.html'), 'utf8').includes(`/app/assets/${bundleNames[0]}?v=`), 'index.html lädt dieses Bundle');
// Minifiziert stehen die Abfragen als Listenelemente hintereinander; für die Suche je Abfrage trennen.
const inBundle = accesses(bundle.replace(/\),(\w+)\.(from|rpc)\(/g, ');$1.$2('));
assert.equal(inBundle.length, 2, 'Bundle: genau zwei Abfragen auf profiles');
assert.deepEqual(inBundle.map((a) => bad(a)), [[], ['*']], 'Bundle: Mitgliederliste mit freigegebenen Spalten, eigene Zeile mit *');
assert.ok(!/rest\/v1\/profiles/.test(bundle));
// Die eigene Zeile: erst get_my_profile(), select("*") nur im Zweig "Funktion fehlt"
const OWN = /(\w+)\.rpc\("get_my_profile"\)\.then\(r=>r\.error&&\(r\.error\.code==="PGRST202"\|\|r\.status===404\)\?\1\.from\("profiles"\)\.select\("\*"\)\.eq\("id",(\w+)\.id\)\.maybeSingle\(\):r\.error\?r:\{\.\.\.r,data:\(Array\.isArray\(r\.data\)\?r\.data\[0\]:r\.data\)\|\|null\}\)/;
const own = OWN.exec(bundle);
assert.ok(own, 'Bundle: eigene Zeile über get_my_profile() mit Rückfall');
const star = '.from("profiles").select("*")';
assert.equal(bundle.split(star).length - 1, 1, 'Bundle: select("*") auf profiles steht genau einmal');
const at = bundle.indexOf(star), start = bundle.indexOf(own[0]);
assert.ok(at > start && at < start + own[0].length, 'Bundle: … und zwar im Rückfall nach get_my_profile()');
console.log(`PASS: ${total} Zugriffe auf profiles geprüft – keiner nutzt *, leeres select() oder eine interne Spalte (außer ${fallbacks} Rückfällen bei fehlender Funktion)`);

// ---- 3) Beide Datenbankstände ----
const ME = '11111111-1111-4111-8111-111111111111';
const ROW = { id: ME, name: 'Ada', headline: 'Baut', avatar_path: null, status: 'approved', is_verified: false,
  is_admin: true, is_premium: true, plan: 'Plus', is_beta_tester: true, banned: false, banned_until: null, review_locked: false };
// state: 'vorher'  Funktion fehlt (404 / PGRST202), Tabelle mit allen Spalten lesbar
//        'nachher' Funktion da; Tabelle: "*" und interne Spalten -> 42501
//        'fehler'  Funktion antwortet mit einem anderen Fehler (500); Tabelle wie nachher
//        'leer'    Funktion liefert keine Zeile (Sitzung ohne zweiten Faktor)
function database(state) {
  const calls = [];
  const rpcAnswer = () => {
    if (state === 'vorher') return { status: 404, data: null, error: { code: 'PGRST202', message: 'Could not find the function public.get_my_profile without parameters in the schema cache' } };
    if (state === 'fehler') return { status: 500, data: null, error: { code: 'XX000', message: 'kaputt' } };
    return { status: 200, data: state === 'leer' ? [] : [{ ...ROW }], error: null };
  };
  const tableAnswer = (list) => {
    if (state !== 'vorher' && list.some((c) => c === '*' || !allowed.has(c))) return { status: 403, data: null, error: { code: '42501', message: 'permission denied for table profiles' } };
    return { status: 200, data: list[0] === '*' ? { ...ROW } : Object.fromEntries(list.map((c) => [c, ROW[c]])), error: null };
  };
  const sb = {
    auth: { getSession: async () => ({ data: { session: { user: { id: ME, email: 'ada@example.org' } } } }) },
    rpc: async (name) => { calls.push('rpc:' + name); return rpcAnswer(); },
    from: (table) => {
      let list = ['*'];
      const api = { select(c) { list = cols(c); return api; }, eq() { return api; },
        maybeSingle: async () => { calls.push(`${table}:${list.join(',')}`); return tableAnswer(list); } };
      return api;
    },
  };
  // Dasselbe über fetch (PostgREST): Zeilen als Liste
  const fetch = async (url, opts = {}) => {
    const u = new URL(url);
    const reply = (r) => ({ status: r.status, ok: r.status === 200, json: async () => (r.error ? r.error : [].concat(r.data || [])) });
    if (u.pathname === '/rest/v1/rpc/get_my_profile') {
      calls.push('rpc:get_my_profile');
      assert.equal(opts.method, 'POST'); assert.equal(opts.body, '{}');
      return reply(rpcAnswer());
    }
    assert.equal(u.pathname, '/rest/v1/profiles');
    const list = cols(u.searchParams.get('select') || '*');
    calls.push('profiles:' + list.join(','));
    return reply(tableAnswer(list));
  };
  return { calls, sb, fetch };
}

// myProfile() und currentMember() aus app.js, ohne den Rest der Datei
const app = fs.readFileSync('public/app.js', 'utf8');
const helper = app.slice(app.indexOf('function rpcMissing('), app.indexOf('function memberCard('));
assert.ok(/async function myProfile\(/.test(helper) && /async function currentMember\(/.test(helper));
async function member(state, source = helper) {
  const db = database(state);
  const ctx = vm.createContext({ sb: db.sb, mfaPending: async () => false, mfaRedirect: () => null, Array });
  vm.runInContext(source + '\nthis.run = currentMember;', ctx);
  return { me: await ctx.run(), calls: db.calls };
}
// isAdmin() aus invite.js
const invite = fs.readFileSync('public/invite.js', 'utf8');
const isAdminSrc = /async function isAdmin\(s\) \{[\s\S]*?\n  \}\n/.exec(invite)[0];
async function inviteAdmin(state) {
  const db = database(state);
  const ctx = vm.createContext({ fetch: db.fetch, SUPA: 'https://db.example', KEY: 'anon' });
  vm.runInContext(isAdminSrc + '\nthis.run = isAdmin;', ctx);
  return { admin: await ctx.run({ uid: ME, jwt: 'token' }), calls: db.calls };
}

(async () => {
  let r = await member('nachher');
  assert.deepEqual(r.calls, ['rpc:get_my_profile'], 'nachher: nur die Funktion, kein Tabellenzugriff');
  assert.equal(r.me.is_admin, true); assert.equal(r.me.plan, 'Plus'); assert.equal(r.me.is_beta_tester, true);
  assert.equal(r.me.email, 'ada@example.org'); assert.equal(r.me.name, 'Ada');

  r = await member('vorher');
  assert.deepEqual(r.calls, ['rpc:get_my_profile', 'profiles:*'], 'vorher: Funktion fehlt -> Rückfall auf die Tabelle');
  assert.equal(r.me.is_admin, true); assert.equal(r.me.plan, 'Plus'); assert.equal(r.me.email, 'ada@example.org');
  assert.deepEqual({ ...r.me }, { ...(await member('nachher')).me }, 'vorher und nachher dasselbe Mitglied');

  r = await member('fehler');
  assert.deepEqual(r.calls, ['rpc:get_my_profile'], 'anderer Fehler: KEIN Rückfall auf die Tabelle');
  assert.equal(r.me, null, 'anderer Fehler: wie bisher kein Profil');

  r = await member('leer');
  assert.deepEqual(r.calls, ['rpc:get_my_profile']);
  assert.equal(r.me, null, 'keine Zeile (zweiter Faktor fehlt): kein Profil, kein Rückfall');

  // Gegenprobe: Der Stand vor dieser Änderung (select("*")) bekommt nach der Migration kein Profil mehr.
  const before = 'async function currentMember() { const { data: { session } } = await sb.auth.getSession();'
    + ' const { data: profile } = await sb.from("profiles").select("*").eq("id", session.user.id).maybeSingle();'
    + ' return profile ? { ...profile, email: session.user.email } : null; }';
  r = await member('nachher', before);
  assert.deepEqual(r.calls, ['profiles:*']); assert.equal(r.me, null, 'Gegenprobe: select("*") scheitert nachher');
  assert.equal((await member('vorher', before)).me.is_admin, true, 'Gegenprobe: vorher lief der alte Stand');
  console.log('PASS: app.js – vorher Rückfall auf die Tabelle, nachher nur get_my_profile(), bei anderem Fehler kein Rückfall');

  let a = await inviteAdmin('nachher');
  assert.equal(a.admin, true); assert.deepEqual(a.calls, ['rpc:get_my_profile']);
  a = await inviteAdmin('vorher');
  assert.equal(a.admin, true); assert.deepEqual(a.calls, ['rpc:get_my_profile', 'profiles:is_admin']);
  a = await inviteAdmin('fehler');
  assert.equal(a.admin, false); assert.deepEqual(a.calls, ['rpc:get_my_profile'], 'invite.js: bei 500 kein Rückfall');
  a = await inviteAdmin('leer');
  assert.equal(a.admin, false);
  console.log('PASS: invite.js – is_admin in beiden Datenbankständen, bei anderem Fehler kein Rückfall');

  // Der Ausdruck aus dem App-Bundle, so wie er dort steht (Client und Sitzung heißen dort own[1] und own[2])
  const bundleOwn = async (state) => {
    const db = database(state);
    const ctx = vm.createContext({ [own[1]]: db.sb, [own[2]]: { id: ME }, Array });
    return { res: await vm.runInContext(own[0], ctx), calls: db.calls };
  };
  let b = await bundleOwn('nachher');
  assert.deepEqual(b.calls, ['rpc:get_my_profile'], 'Bundle nachher: nur die Funktion');
  assert.equal(b.res.error, null); assert.equal(b.res.data.is_admin, true); assert.equal(b.res.data.name, 'Ada');
  b = await bundleOwn('vorher');
  assert.deepEqual(b.calls, ['rpc:get_my_profile', 'profiles:*'], 'Bundle vorher: Rückfall auf die Tabelle');
  assert.equal(b.res.error, null); assert.equal(b.res.data.is_admin, true);
  b = await bundleOwn('fehler');
  assert.deepEqual(b.calls, ['rpc:get_my_profile'], 'Bundle: bei anderem Fehler kein Rückfall');
  assert.equal(b.res.error.code, 'XX000', 'Bundle: der Fehler bleibt stehen (die App wirft ihn wie bisher)');
  b = await bundleOwn('leer');
  assert.equal(b.res.error, null); assert.equal(b.res.data, null, 'Bundle: keine Zeile -> data null wie maybeSingle()');
  console.log('PASS: App-Bundle – eigene Zeile in beiden Datenbankständen, Fehler bleibt Fehler');
})().catch((e) => { console.error(e); process.exit(1); });
