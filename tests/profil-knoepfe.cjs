// Abschnitt „Knöpfe“ (buttons) und Links im eigenen Code (xp-widget.html): Knöpfe ohne Code mit festem Aussehen,
// Links im abgeschotteten Widget öffnen in einem neuen Tab, nur http(s)/mailto, die Seite selbst bleibt.
// Start: node tests/profil-knoepfe.cjs   (Server: python3 server.py auf Port 4173, oder PORT=… setzen). SHOTS=/pfad legt Bilder ab.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = `http://localhost:${process.env.PORT || 4173}`;
const UID = '00000000-0000-0000-0000-000000000001';
const card = { handle: 'nico', name: 'Nico Scheibe', role: 'Entwicklung', level: 'Fortgeschritten', skills: ['Qt'], pitch: 'Ich baue Dinge', user_id: UID, links: [],
  design: {}, profile: { headline: 'Gründer von Xyntal', about: 'Ich baue Xyntal.' } };
const code = `<a id="ok" href="https://example.com/ziel">Ziel</a> <a id="bad" href="javascript:parent.location='https://evil.example'">Böse</a>
<a id="mail" href="mailto:hallo@example.com">Mail</a><button id="win" onclick="window.open('https://example.com/fenster')">Fenster</button>`;
const page = { v: 2, theme: { preset: 'crypto' }, sections: [
  { id: 'knop0001', type: 'buttons', variant: 'row', align: 'center', props: { title: 'Los geht’s', size: 'l', shape: 'pill', items: [
    { label: 'App laden', url: 'https://xyntal.com/download', icon: '⬇', look: 'glow', fx: 'pulse', c: 'accent' },
    { label: 'GitHub', url: 'https://github.com/nico-scheibe', icon: '★', look: 'glass', fx: 'lift', c: 'text' },
    { label: 'Blog', url: 'https://xyntal.com/blog', look: 'gradient', fx: 'shine', c: 'accent2' },
    { label: 'Ohne Link', url: '' },
    { label: 'Böse', url: 'javascript:alert(1)' },
    { label: '<b>x</b>', url: 'https://example.com', look: 'rot;}', fx: 'boom' },
  ] } },
  { id: 'code0001', type: 'code', props: { title: 'Widget', html: code } },
] };
const stub = `window.supabase = { createClient: () => ({
  auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }),
  rpc: async () => ({ data: null, error: null }), storage: { from: () => ({}) } }) };`;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'de-DE', deviceScaleFactor: Number(process.env.DSF || 1) });
  await ctx.addInitScript(() => { try { localStorage.setItem('xyntal-lang', 'de'); } catch { /* Widget */ } });
  await ctx.route(/^https:\/\/(example\.com|evil\.example)\//, (r) => r.fulfill({ contentType: 'text/html', body: '<p>extern</p>' }));
  const pg = await ctx.newPage();
  const errors = [];
  pg.on('pageerror', (e) => errors.push(e.message));
  pg.on('dialog', (d) => { errors.push('dialog ' + d.message()); d.dismiss(); });
  await pg.route('**/vendor/supabase.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: stub }));
  await pg.route('**/rest/v1/rpc/**', (r) => r.fulfill({ contentType: 'application/json', body: 'null' }));
  await pg.route('**/rest/v1/rpc/get_public_card', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...card, page }) }));
  await pg.goto(`${base}/nico`);
  await pg.waitForSelector('.xp-kbs');

  // Knöpfe: nur gültige Links, Werte aus festen Listen, Text maskiert, neuer Tab ohne Verbindung zurück
  const kb = await pg.$$eval('.xp-kbs a.xp-kb', (as) => as.map((a) => ({ href: a.getAttribute('href'), target: a.target, rel: a.rel, cls: a.className, text: a.textContent.trim(), html: a.innerHTML })));
  assert.equal(kb.length, 4, JSON.stringify(kb));
  assert.deepEqual(kb.map((k) => k.href), ['https://xyntal.com/download', 'https://github.com/nico-scheibe', 'https://xyntal.com/blog', 'https://example.com/']);
  assert.ok(kb.every((k) => k.target === '_blank' && /noopener/.test(k.rel) && /noreferrer/.test(k.rel)));
  assert.match(kb[0].cls, /is-glow fx-pulse c-accent/);
  assert.match(kb[1].cls, /is-glass fx-lift c-text/);
  assert.match(kb[3].cls, /is-fill fx-lift c-accent/, 'unbekanntes Aussehen/Effekt → Standard');
  assert.equal(kb[3].text, '<b>x</b>');
  assert.ok(!/<b>/.test(kb[3].html), 'Beschriftung als Text, nicht als HTML');
  assert.equal(await pg.locator('.xp-kbs .is-nolink').count(), 0, 'Knopf ohne Link sehen Besucher nicht');
  assert.equal(await pg.locator('.xp-kbs >> text=Böse').count(), 0);
  const box = await pg.locator('.xp-kbs a.xp-kb').first().boundingBox();
  assert.ok(box.height >= 44, 'Ziel groß genug');
  if (process.env.SHOTS) await pg.locator('.xp-s-buttons, [data-type="buttons"], .xp-kbs').first().screenshot({ path: `${process.env.SHOTS}/knoepfe.png` });

  // Eigener Code: Link öffnet neuen Tab, javascript: nicht, Seite bleibt
  const frameEl = pg.locator('iframe.xp-widget');
  assert.equal(await frameEl.getAttribute('sandbox'), 'allow-scripts allow-popups allow-popups-to-escape-sandbox');
  const fr = pg.frameLocator('iframe.xp-widget');
  await fr.locator('#ok').waitFor();
  const [tab] = await Promise.all([ctx.waitForEvent('page'), fr.locator('#ok').click()]);
  await tab.waitForLoadState().catch(() => {});
  assert.equal(tab.url(), 'https://example.com/ziel');
  assert.equal(await tab.evaluate(() => window.opener), null, 'kein Zugriff zurück auf die Seite');
  await tab.close();
  const [win] = await Promise.all([ctx.waitForEvent('page'), fr.locator('#win').click()]);
  await win.waitForLoadState().catch(() => {});
  assert.equal(win.url(), 'https://example.com/fenster');
  await win.close();
  let opened = false;
  ctx.once('page', () => { opened = true; });
  await fr.locator('#bad').click();
  await pg.waitForTimeout(600);
  assert.equal(opened, false, 'javascript:-Link öffnet nichts');
  assert.equal(new URL(pg.url()).pathname, '/nico', 'Seite bleibt');
  // Ohne Klick öffnet das Widget nichts (Popup-Sperre des Browsers)
  const head = await (await pg.request.get(`${base}/xp-widget`)).headers();
  const csp = head['content-security-policy'] || '';
  assert.match(csp, /sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox;/);
  assert.doesNotMatch(csp, /allow-same-origin|allow-top-navigation|allow-forms/);
  assert.match(csp, /connect-src 'none'/);
  assert.match(csp, /form-action 'none'/);

  // Handy: Knöpfe untereinander, nichts ragt heraus
  await pg.setViewportSize({ width: 390, height: 800 });
  await pg.waitForTimeout(300);
  assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= 390));
  const xs = await pg.$$eval('.xp-kbs a.xp-kb', (as) => as.map((a) => Math.round(a.getBoundingClientRect().left)));
  assert.equal(new Set(xs).size, 1, 'am Handy untereinander');
  assert.deepEqual(errors, []);
  await ctx.close();

  // ---- Baukasten: „Knöpfe“ aus der Bibliothek einfügen und einstellen (Eigentümer, ohne Plus) ----
  const own = await browser.newContext({ viewport: { width: 1440, height: 960 }, locale: 'de-DE', deviceScaleFactor: Number(process.env.DSF || 1) });
  await own.addInitScript(([uid]) => { try { localStorage.setItem('xyntal-lang', 'de'); localStorage.setItem('xyntal-kit-persona', 'dev'); localStorage.setItem('sb-db-auth-token', JSON.stringify({ access_token: 'x', expires_at: 9999999999, user: { id: uid } })); } catch { /* Widget */ } }, [UID]);
  const ed = await own.newPage();
  const edErrors = [];
  ed.on('pageerror', (e) => edErrors.push(e.message));
  ed.on('dialog', (d) => d.accept());
  const ownerStub = `window.supabase = { createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: '${UID}' } } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { is_premium: false } }) }) }) }),
    rpc: async (name, args) => { const r = await fetch('/__rpc/' + name, { method: 'POST', body: JSON.stringify(args || {}) }); const j = await r.json(); return r.ok ? { data: j, error: null } : { data: null, error: j, status: r.status }; },
    storage: { from: () => ({ upload: async () => ({ error: null }) }) },
  }) };`;
  let saved = { v: 2, theme: { preset: 'crypto' }, css: '', sections: [{ id: 'hero0001', type: 'hero', variant: 'split', props: {} }] }, draft = null;
  await ed.route('**/vendor/supabase.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: ownerStub }));
  await ed.route('**/rest/v1/rpc/**', (r) => r.fulfill({ contentType: 'application/json', body: 'null' }));
  await ed.route('**/rest/v1/rpc/get_public_card', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...card, page: saved }) }));
  await ed.route('**/__rpc/*', async (r) => {
    const name = new URL(r.request().url()).pathname.split('/').pop(), args = JSON.parse(r.request().postData() || '{}');
    let body = null;
    if (name === 'get_my_page_state') body = { page: saved, draft, views: 1, versions: 1 };
    else if (name === 'get_my_profile') body = [{ is_premium: false, is_admin: false }];
    else if (name === 'get_my_design_pack') body = { allowed: false, admin: false, pack: false };
    else if (name === 'save_my_page') { saved = args.p_page; draft = null; body = saved; }
    else if (name === 'save_my_page_draft') { draft = args.p_page; body = true; }
    await r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
  });
  await ed.goto(`${base}/nico#baukasten`);
  await ed.waitForSelector('.xb-app:not([hidden]) .xb-row');
  await ed.click('[data-tab="sections"]');
  await ed.click('[data-library]');
  const fit = await ed.locator('.xb-pad .xb-lib').first().locator('[data-insert]').evaluateAll((l) => l.map((x) => x.dataset.insert));
  assert.ok(fit.includes('buttons'), 'Knöpfe passend für Developer: ' + fit);
  await ed.locator('[data-insert="buttons"]').first().click();
  await ed.waitForSelector('.xb-frame .xp-kbs .xp-kb');
  assert.equal(await ed.locator('.xb-frame .xp-kbs .is-nolink').count(), 2, 'Vorgabe: zwei Knöpfe, noch ohne Link');
  // Felder: Link setzen, Aussehen und Effekt aus der Liste
  const url = ed.locator('.xb-pad input[type="url"]').first();
  await url.fill('https://github.com/nico-scheibe');
  await ed.waitForSelector('.xb-frame .xp-kbs a.xp-kb[href="https://github.com/nico-scheibe"]');
  const looks = await ed.locator('.xb-pad select').evaluateAll((l) => l.map((s) => [...s.options].map((o) => o.value).join('|')));
  assert.ok(looks.includes('fill|outline|glass|glow|gradient|soft'), looks.join(' / '));
  assert.ok(looks.includes('lift|none|glow|shine|pulse'));
  const lookSel = ed.locator('.xb-pad select').filter({ has: ed.locator('option[value="gradient"]') }).first();
  await lookSel.selectOption('glow');
  await ed.waitForSelector('.xb-frame .xp-kbs a.xp-kb.is-glow');
  await ed.waitForTimeout(800);
  if (process.env.SHOTS) await ed.locator('.xb-app').screenshot({ path: `${process.env.SHOTS}/knoepfe-baukasten.png` });
  assert.deepEqual(edErrors, []);
  await browser.close();
  console.log('profil-knoepfe: alle Tests bestanden');
})().catch((e) => { console.error(e); process.exit(1); });
