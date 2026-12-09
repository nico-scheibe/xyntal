// Design-Overlay (public/design-overlay.js) im Profil (/profil#designs, pages/profil-designs.js):
// Ebenen links, Teile in der Mitte, Live-Vorschau rechts, Anwenden/Zurücksetzen, „Keins“ je Ebene, ungespeicherte
// Änderungen, ESC, Fokusfalle, Scroll-Sperre, Handy-Vollbild, Entwürfe nur für Admins, Paket-Sperre, Gutschein,
// gesperrtes gespeichertes Teil bleibt, Doppelklick speichert einmal.
// Start: node tests/design-overlay.cjs   (Server: python3 server.py auf Port 4173, oder PORT=… setzen)
// SHOTS=/pfad legt Bildschirmfotos ab.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const base = `http://localhost:${process.env.PORT || 4173}`;
const shots = process.env.SHOTS;
const UID = '00000000-0000-0000-0000-000000000001';

// Freigabe wie in der Migration (status je Teil)
const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20270108120000_design_pakete_entwurf.sql'), 'utf8');
const STATUS = new Map([...sql.matchAll(/^\s*\('([a-z0-9.-]+)', (?:'[a-z0-9.-]+'|null), '[A-Za-z]+', '[^']*', '(entwurf|admin_only|live)'\)/gm)].map((m) => [m[1], m[2]]));
const LIVE = [...STATUS].filter(([, s]) => s === 'live').map(([id]) => id);
const DRAFT = [...STATUS].filter(([, s]) => s !== 'live').map(([id, status]) => ({ id, status }));

const TPLS = [
  { id: 't1', slug: 'nachtblau', name: 'Nachtblau', official: true, likes: 41, design: { theme: 'aurora' }, tags: ['dunkel'] },
  { id: 't2', slug: 'papierweiss', name: 'Papierweiß', official: true, likes: 17, design: { theme: 'paper' }, tags: [] },
  { id: 't3', slug: 'gruenes-licht', name: 'Grünes Licht', official: false, creator: { handle: 'lena' }, likes: 9, design: {}, tags: [] },
];
const stub = `(() => {
  const res = (v) => ({ data: v, error: null });
  const chain = () => new Proxy(function () {}, { get: (t, k) => k === 'then' ? (ok) => ok(res(null)) : chain(), apply: () => chain() });
  window.supabase = { createClient: () => ({
    auth: { getSession: async () => res({ session: localStorage.getItem('test-gast') ? null : { user: { id: '${UID}', email: 'mia@example.com', email_confirmed_at: '2026-01-01' } } }),
      getUser: async () => res({ user: { id: '${UID}', email: 'mia@example.com' } }),
      onAuthStateChange: () => res({ subscription: { unsubscribe() {} } }),
      mfa: { getAuthenticatorAssuranceLevel: async () => res({ currentLevel: 'aal1', nextLevel: 'aal1' }), listFactors: async () => res({ all: [], totp: [] }) } },
    from: () => chain(), channel: () => chain(), removeChannel: () => {}, storage: { from: () => chain() }, functions: chain(),
    rpc: async (name, args) => { const r = await fetch('/__rpc/' + name, { method: 'POST', body: JSON.stringify(args || {}) }); const j = await r.json(); return r.ok ? { data: j, error: null } : { data: null, error: j, status: r.status }; },
  }) };
})();`;

// Datenbank im Kleinen wie card_look_clean/save_my_card_look nach 20270108120000
const ENGINE = ['deco', 'frame', 'plate', 'effect', 'bubble', 'banner', 'theme'];
function db(opts) {
  const s = { look: { music_title: 'Mein Track', cursor: 'dot', ...(opts.look || {}) }, allowed: !!opts.allowed, admin: !!opts.admin, saves: [], status: [], delay: opts.delay || 0 };
  const vis = (id) => s.admin || STATUS.get(id) === 'live';
  s.state = () => ({ look: s.look, allowed: s.allowed || s.admin, pack: s.allowed, options: {} });
  s.handle = (name, args) => {
    if (name === 'get_my_profile') return [200, [{ id: UID, name: 'Mia Berger', headline: 'Gründerin', is_admin: s.admin }]];
    if (name === 'get_cosmetics_access') return [200, { admin: s.admin, live: LIVE, draft: s.admin ? DRAFT : [] }];
    if (name === 'list_card_templates') return [200, { total: TPLS.length, items: TPLS }];
    if (name === 'admin_set_cosmetic_status') { if (!s.admin) return [403, { message: 'admin only' }]; let n = 0; for (const id of args.p_ids) if (STATUS.has(id) && STATUS.get(id) !== args.p_status) { s.status.push([id, args.p_status]); n++; } return [200, n]; }
    if (name === 'get_my_card') return [200, { handle: 'mia', name: 'Mia Berger', role: 'Entwicklung', level: 'Fortgeschritten', skills: ['Qt', 'TypeScript'], pitch: 'Ich baue ein Lern-Startup.', design: {}, is_public: true }];
    if (name === 'get_my_card_look') return [200, s.state()];
    if (name === 'redeem_design_voucher') { const ok = args.p_code.toUpperCase() === 'XY-ABCD-EFGH'; if (ok) s.allowed = true; return [200, ok ? { ok: true, already: false } : { ok: false, error: 'invalid' }]; }
    if (name === 'save_my_card_look') {
      s.saves.push(args.p_look);
      const sent = args.p_look, prev = s.look, out = {};
      const allowed = s.allowed || s.admin;
      for (const [k, v] of Object.entries(sent)) {
        if (ENGINE.includes(k)) { if (allowed && v !== 'none' && vis(v)) out[k] = v; }
        else if (k === 'frames') {
          const fr = {};
          for (const [a, v2] of Object.entries(v || {})) if (allowed && (v2 === 'none' || vis(v2))) fr[a] = v2;
          if (Object.keys(fr).length) out.frames = fr;
        } else if (['font', 'fx', 'overlay'].includes(k)) { if (allowed || ['sans', 'serif', 'mincho', 'none'].includes(v)) out[k] = v; }
        else out[k] = v;
      }
      // gesperrte gespeicherte Teile bleiben, wenn die Ebene nicht geändert wurde
      for (const k of ENGINE) if (!(k in out) && prev[k] && !vis(prev[k]) && (!(k in sent) || sent[k] === prev[k])) out[k] = prev[k];
      s.look = out;
      return [200, s.state()];
    }
    return [200, null];
  };
  return s;
}

async function open(browser, opts) {
  if (opts.ctx) await opts.ctx.close().catch(() => {});
  const ctx = await browser.newContext({ viewport: { width: opts.width || 1440, height: opts.height || 900 }, deviceScaleFactor: 1, locale: 'de-DE', reducedMotion: opts.reduced ? 'reduce' : 'no-preference' });
  await ctx.addInitScript(() => { try { localStorage.setItem('xyntal-lang', 'de'); } catch { /* egal */ } });
  if (opts.guest) await ctx.addInitScript(() => { try { localStorage.setItem('test-gast', '1'); } catch { /* egal */ } });
  if (opts.init) await ctx.addInitScript(opts.init);
  const pg = await ctx.newPage();
  const errors = [];
  pg.on('pageerror', (e) => errors.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|ERR_ABORTED/.test(m.text())) errors.push(m.text()); });
  await ctx.route('https://db.xyntal.de/**', (r) => r.fulfill({ contentType: 'application/json', body: 'null', headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route('https://api.xyntal.de/**', (r) => r.abort());
  await pg.route('**/vendor/supabase.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: stub }));
  const s = db(opts);
  await pg.route('**/__rpc/*', async (r) => {
    const name = new URL(r.request().url()).pathname.split('/').pop();
    const [status, body] = s.handle(name, JSON.parse(r.request().postData() || '{}'));
    if (name === 'save_my_card_look' && s.delay) await new Promise((ok) => setTimeout(ok, s.delay));
    await r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  });
  await pg.goto(opts.url ? `${base}${opts.url}` : `${base}/profil${opts.path || '#designs'}`);
  await pg.waitForSelector(opts.wait || '[data-pd-open]', { timeout: 15000 });
  return { ctx, pg, errors, s };
}
const shot = async (pg, name) => { if (shots) await pg.screenshot({ path: `${shots}/${name}.png` }); };
const openOv = async (pg) => { await pg.click('[data-pd-open]'); await pg.waitForSelector('.dov-cat'); };
const tile = (pg, id) => pg.locator(`.dov [data-dov-pick="${id}"]`);
const status = (pg) => pg.locator('.dov-status').innerText();

module.exports = { open, openOv, tile, status, shot, LIVE, DRAFT, STATUS, TPLS };

if (require.main === module) (async () => {
  const browser = await chromium.launch();
  const { pg, errors } = await open(browser, {});
  await openOv(pg);
  await pg.waitForTimeout(800);
  await shot(pg, 'smoke');
  console.log(errors);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
