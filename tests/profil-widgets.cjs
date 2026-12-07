// Baukasten-Ausbau: Widgets für jede Richtung, Richtung wählen, Premium-Designs (Gestaltungspaket) und Gutscheine.
// Start: node tests/profil-widgets.cjs   (Server: python3 server.py auf Port 4173, oder PORT=… setzen)
// SHOTS=/pfad legt dabei Bildschirmfotos ab.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = `http://localhost:${process.env.PORT || 4173}`;
const UID = '00000000-0000-0000-0000-000000000001';
const links = [
  { id: '11111111-1111-1111-1111-111111111111', title: 'Portfolio', url: 'https://example.com', icon: 'globe', active: true },
  { id: '22222222-2222-2222-2222-222222222222', title: 'GitHub', url: 'https://github.com/x', icon: 'github', active: true },
];
const card = { handle: 'nico', name: 'Nico Scheibe', role: 'Entwicklung', level: 'Fortgeschritten', skills: ['Qt', 'TypeScript'], pitch: 'Ich baue Dinge', user_id: UID, links,
  design: {}, profile: { headline: 'Gründer von Xyntal', about: 'Ich baue Xyntal, die App für Builder.', offer: 'Erfahrung', seek: 'Ein Team' } };
const start = { v: 2, theme: { preset: 'xyntal' }, css: '', sections: [
  { id: 'hero0001', type: 'hero', variant: 'split', props: { facts: true, cta: true } },
  { id: 'cta00001', type: 'cta', props: { title: 'Schreib mir', action: 'message' } },
] };
const stub = `window.supabase = { createClient: () => ({
  auth: { getSession: async () => ({ data: { session: { user: { id: '${UID}' } } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { is_premium: false } }) }) }) }),
  rpc: async (name, args) => { const r = await fetch('/__rpc/' + name, { method: 'POST', body: JSON.stringify(args || {}) }); const j = await r.json(); return r.ok ? { data: j, error: null } : { data: null, error: j, status: r.status }; },
  storage: { from: () => ({ upload: async () => ({ error: null }) }) },
}) };`;
const shots = process.env.SHOTS;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 960 }, locale: 'de-DE', deviceScaleFactor: Number(process.env.DSF || 1) });
  await ctx.addInitScript(() => { try { localStorage.setItem('xyntal-lang', 'de'); localStorage.removeItem('xyntal-kit-persona'); } catch { /* Widget */ } });
  const pg = await ctx.newPage();
  const errors = [];
  pg.on('pageerror', (e) => errors.push(e.message));
  pg.on('dialog', (d) => d.accept());
  await pg.addInitScript(([uid]) => { try { localStorage.setItem('sb-db-auth-token', JSON.stringify({ access_token: 'x', expires_at: 9999999999, user: { id: uid } })); } catch { /* Widget */ } }, [UID]);
  let saved = start, draft = null, hasPack = false;
  const calls = [];
  await pg.route('**/vendor/supabase.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: stub }));
  await pg.route('**/rest/v1/rpc/**', (r) => r.fulfill({ contentType: 'application/json', body: 'null' }));
  await pg.route('**/rest/v1/rpc/get_public_card', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...card, page: saved }) }));
  await pg.route('**/__rpc/*', async (r) => {
    const name = new URL(r.request().url()).pathname.split('/').pop(), args = JSON.parse(r.request().postData() || '{}');
    calls.push([name, args]);
    let body = null;
    if (name === 'get_my_page_state') body = { page: saved, draft, views: 12, versions: 1 };
    else if (name === 'get_my_profile') body = [{ is_premium: true, is_admin: false }];
    else if (name === 'get_my_design_pack') body = { allowed: hasPack, admin: false, pack: hasPack };
    else if (name === 'redeem_design_voucher') { const ok = args.p_code.toUpperCase() === 'XY-ABCD-EFGH'; if (ok) hasPack = true; body = ok ? { ok: true, already: false } : { ok: false, error: 'invalid' }; }
    else if (name === 'save_my_page') { saved = args.p_page; draft = null; body = saved; }
    else if (name === 'save_my_page_draft') { draft = args.p_page; body = true; }
    await r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
  });
  const shot = async (name, loc) => { if (shots) await (loc || pg).screenshot({ path: `${shots}/${name}.png` }); };

  await pg.goto(`${base}/nico#baukasten`);
  await pg.waitForSelector('.xb-app:not([hidden]) .xb-row');

  // ---- Richtung wählen: passende Vorlagen zuerst ----
  await pg.click('[data-tab="designs"]');
  assert.equal(await pg.locator('[data-persona]').count(), 8);
  assert.equal(await pg.locator('.xb-dz.is-pack').count(), 5, 'fünf Premium-Designs');
  assert.ok(await pg.locator('.xb-dz.is-pack .xb-dz-pro svg').count() === 5, 'ohne Paket mit Schloss');
  assert.ok(await pg.locator('[data-pack-box]').isVisible(), 'Kauf und Gutschein sichtbar');
  await pg.click('[data-persona="dev"]');
  const order = await pg.locator('.xb-dzs').nth(1).locator('[data-design]').evaluateAll((l) => l.map((x) => x.dataset.design));
  assert.deepEqual(order.slice(0, 2).sort(), ['devfolio', 'tech'], 'Developer-Vorlagen zuerst');
  assert.equal(await pg.evaluate(() => localStorage.getItem('xyntal-kit-persona')), 'dev');
  await pg.waitForTimeout(1200);
  await shot('1-richtung-vorlagen');

  // ---- Developer-Vorlage: Terminal, Stack, Repos ----
  await pg.click('[data-design="devfolio"]');
  await pg.waitForSelector('.xb-frame .xp-s-terminal .xp-term-l');
  assert.ok(await pg.locator('.xb-frame .xp-stack li').count() >= 5);
  assert.ok(await pg.locator('.xb-frame .xp-repo').count() >= 2);
  await pg.waitForTimeout(2600);
  await shot('2-developer', pg.locator('.xb-stage'));

  // ---- Bibliothek: Passend für dich, Countdown einfügen und Datum setzen ----
  await pg.click('[data-tab="sections"]');
  await pg.click('[data-library]');
  const fit = await pg.locator('.xb-pad .xb-lib').first().locator('[data-insert]').evaluateAll((l) => l.map((x) => x.dataset.insert));
  assert.deepEqual(fit.slice(0, 3), ['terminal', 'stack', 'repos'], 'passende Widgets oben');
  assert.ok(await pg.locator('[data-insert="products"]').count() >= 1 && await pg.locator('[data-insert="timer"]').count() >= 1);
  await pg.locator('[data-insert="timer"]').first().click();
  await pg.waitForSelector('input[data-kind="datetime"]');
  const when = new Date(Date.now() + 3 * 864e5 + 5 * 36e5);
  const pad = (n) => String(n).padStart(2, '0');
  await pg.fill('input[data-kind="datetime"]', `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())}T${pad(when.getHours())}:${pad(when.getMinutes())}`);
  await pg.waitForSelector('.xb-frame .xp-timer [data-tm="d"]');
  assert.equal(await pg.locator('.xb-frame .xp-timer [data-tm="d"]').innerText(), '03');
  const s0 = await pg.locator('.xb-frame .xp-timer [data-tm="s"]').innerText();
  await pg.waitForFunction((s) => document.querySelector('.xb-frame .xp-timer [data-tm="s"]').textContent !== s, s0, { timeout: 3000 });

  // Können: Regler
  await pg.click('[data-back]'); await pg.click('[data-library]');
  await pg.locator('[data-insert="bars"]').first().click();
  await pg.waitForSelector('input[data-kind="range"]');
  await pg.locator('input[data-kind="range"]').first().fill('40');
  await pg.waitForFunction(() => /40%/.test(document.querySelector('.xb-frame .xp-bars')?.textContent || ''));

  // ---- Premium ohne Paket: ausprobieren ja, veröffentlichen ohne Premium ----
  await pg.click('[data-tab="designs"]');
  await pg.click('[data-design="aurora"]');
  await pg.waitForSelector('.xb-frame .xp-page[data-fx="aurora"] .xp-fx');
  assert.ok(await pg.locator('.xb-frame .xp-s-timer').count() >= 1, 'Aurora bringt einen Countdown mit');
  await pg.waitForTimeout(800);
  await shot('3-premium-aurora', pg.locator('.xb-stage'));
  await pg.click('[data-tab="designs"]');
  assert.ok(await pg.locator('[data-pack-box]').first().isVisible());
  await shot('4-gutschein-kauf', pg.locator('.xb-side'));
  await pg.click('[data-publish]');
  await pg.waitForFunction(() => document.querySelector('[data-status]').textContent.includes('Veröffentlicht'));
  assert.equal(saved.theme.preset, 'midnight', 'ohne Paket: ähnliches freies Theme');
  assert.equal(saved.theme.fx, undefined, 'ohne Paket: kein Effekt');
  assert.ok(saved.sections.some((s) => s.type === 'timer'), 'Widgets bleiben');

  // ---- Gutschein einlösen ----
  await pg.fill('[data-voucher] input', 'falsch');
  await pg.click('[data-voucher] button');
  await pg.waitForFunction(() => document.querySelector('[data-status]').textContent.includes('gibt es nicht'));
  await pg.fill('[data-voucher] input', 'xy-abcd-efgh');
  await pg.click('[data-voucher] button');
  await pg.waitForFunction(() => document.querySelector('[data-status]').textContent.includes('freigeschaltet'));
  assert.equal(await pg.locator('[data-pack-box]').count(), 0, 'Hinweis weg');
  assert.equal(await pg.locator('.xb-dz.is-pack .xb-dz-pro svg').count(), 0, 'kein Schloss mehr');
  await pg.click('[data-design="gold"]');
  await pg.waitForSelector('.xb-frame .xp-page[data-preset="luxe"][data-fx="beams"]');
  await pg.click('[data-publish]');
  await pg.waitForFunction(() => document.querySelector('[data-status]').textContent.includes('Veröffentlicht'));
  assert.equal(saved.theme.preset, 'luxe');
  assert.equal(saved.theme.fx, 'beams');

  // Design-Reiter: Effekt wählen
  await pg.click('[data-tab="design"]');
  await pg.click('[data-fx="spotlight"]');
  await pg.waitForSelector('.xb-frame .xp-page[data-fx="spotlight"]');

  // ---- Öffentliche Ansicht ----
  saved = { v: 2, theme: { preset: 'aurora', fx: 'aurora' }, css: '', sections: [
    { id: 'hero0001', type: 'hero', variant: 'center', align: 'center', props: { facts: false, cta: true } },
    { id: 'timr0001', type: 'timer', variant: 'cards', align: 'center', props: { title: 'Launch in', until: new Date(Date.now() + 2 * 864e5).toISOString(), done: 'Live' } },
    { id: 'prod0001', type: 'products', variant: 'spotlight', props: { label: 'Kaufen', items: [{ title: 'Hoodie', text: 'Bio-Baumwolle', price: '59 €', old: '79 €', badge: '-25 %', url: 'https://shop.example.com/h', src: '' }, { title: 'Cap', price: '25 €', url: '', src: '' }, { title: 'Sticker', price: '5 €', url: '', src: '' }] } },
    { id: 'stck0001', type: 'stack', props: { items: [{ name: 'TypeScript' }, { name: 'Rust' }, { name: 'Qt' }] } },
    { id: 'revw0001', type: 'reviews', variant: 'cards', props: { items: [{ text: 'Großartig.', name: 'Lena', role: 'CEO', stars: 5 }] } },
    { id: 'pric0001', type: 'pricing', props: { items: [{ title: 'Pro', price: '99 €', text: 'A\nB', label: 'Los', hot: true }] } },
  ] };
  const pub = await ctx.newPage();
  pub.on('pageerror', (e) => errors.push(e.message));
  await pub.route('**/vendor/supabase.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: stub }));
  await pub.route('**/rest/v1/rpc/**', (r) => r.fulfill({ contentType: 'application/json', body: 'null' }));
  await pub.route('**/rest/v1/rpc/get_public_card', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...card, page: saved }) }));
  await pub.route('**/__rpc/*', (r) => r.fulfill({ contentType: 'application/json', body: 'null' }));
  await pub.goto(`${base}/nico`);
  await pub.waitForSelector('.xp-page[data-fx="aurora"] .xp-timer [data-tm="s"]');
  assert.equal(await pub.locator('.xp-pd').count(), 3);
  assert.equal(await pub.locator('a.xp-pd').count(), 1, 'nur Produkte mit Link sind Links');
  assert.equal(await pub.locator('.xp-stack li').count(), 3);
  const t0 = await pub.locator('[data-tm="s"]').innerText();
  await pub.waitForFunction((s) => document.querySelector('[data-tm="s"]').textContent !== s, t0, { timeout: 3000 });
  await pub.waitForTimeout(600);
  await shot('5-oeffentlich-aurora', pub);

  assert.deepEqual(errors, []);
  await browser.close();
  console.log('profil-widgets: alle Tests bestanden');
})().catch((e) => { console.error(e); process.exit(1); });
