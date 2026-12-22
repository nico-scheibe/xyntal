// Vorlagen für Xyntal-Karten (/vorlagen, /vorlagen/<kurzname>; public/pages/vorlagen.js) gegen ein nachgestelltes Supabase.
// Die offiziellen Vorlagen kommen aus supabase/migrations/20261218120000_karten_vorlagen.sql.
// Start: node tests/vorlagen.cjs   (Server: python3 server.py auf Port 4173, oder PORT=… setzen)
// Mit OUT=<ordner> werden Bildschirmfotos dort abgelegt.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, devices } = require('playwright');
const base = `http://localhost:${process.env.PORT || 4173}`;
const SUPA = 'https://db.xyntal.de';
const OUT = process.env.OUT;
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const shot = (pg, name, opts = {}) => (OUT ? pg.screenshot({ path: path.join(OUT, name), animations: 'disabled', ...opts }) : null);
const ME = '11111111-2222-3333-4444-555555555555';
// 4×4-WebP (verlustfrei), Platzhalter für ein Motiv
const MOTIF_WEBP = Buffer.from('UklGRjIAAABXRUJQVlA4TCUAAAAvB0ADALkKRPQ/dhHR/wCRts3gRM2/stNzsWCKdwfRaEV2snIDAA==', 'base64');

// Offizielle Vorlagen aus der Migration lesen
const sql = fs.readFileSync(path.join(__dirname, '../supabase/migrations/20261218120000_karten_vorlagen.sql'), 'utf8');
const official = [...sql.matchAll(/\('(xyntal-[a-z-]+)', null, '([^']+)', '([^']+)', array\[([^\]]*)\],\s*'(\{[^']+\})'\)/g)]
  .map((m, i) => ({ id: `00000000-0000-0000-0000-0000000000${String(i + 10)}`, slug: m[1], name: m[2], description: m[3],
    tags: m[4].split(',').map((x) => x.trim().replace(/'/g, '')), design: JSON.parse(m[5]), official: true, creator: null,
    uses: 20 - i, likes: 0, liked: false, mine: false,
    topic: m[4].includes('tech') ? 'tech' : 'abstrakt' }));
// Reihenfolge wie in der Datenbank (pin, höher zuerst)
const PIN = Object.fromEntries([...sql.matchAll(/\('(xyntal-[a-z-]+)', (\d+)\)/g)].map((m) => [m[1], Number(m[2])]));
official.sort((a, b) => (PIN[b.slug] || 0) - (PIN[a.slug] || 0));
official.forEach((t, i) => { t.uses = 40 - i; });
assert.equal(official.length, 100, '100 offizielle Vorlagen in der Migration');
const TIER = { network: 'profile', aurora: 'profile', holo: 'invite', edge: 'invite', stardust: 'paid', gridlight: 'paid', veil: 'paid', ripple: 'paid', prism: 'trust4', mythos: 'mythic',
  smoke: 'paid', horizon: 'paid', constellation: 'paid', eclipse: 'trust4' };
// aurora und holo heißen als Effekt und als Hintergrund gleich: Hintergründe getrennt nachschlagen
const BG_TIER = { aurora: 'paid', holo: 'paid' };
const PAID_BANNERS = ['flow', 'stars', 'pulse', 'scan'];
function decorate(t, loggedIn) {
  const parts = { banner: PAID_BANNERS.includes(t.design.banner) ? 'paid' : 'free', bg: BG_TIER[t.design.bg] || TIER[t.design.bg] || 'free', effect: TIER[t.design.effect] || 'free' };
  const requires = [...new Set(Object.values(parts).filter((x) => x !== 'free'))];
  // Angemeldet: Paid-Konto, Profil vollständig (Effekte bis 'profile' frei), kein Vorbild, kein mythisches Abzeichen
  const has = loggedIn ? ['free', 'paid', 'profile'] : ['free'];
  const locked = Object.entries(parts).filter(([, v]) => !has.includes(v)).map(([k]) => k);
  return { ...t, requires, locked };
}

async function mockSupabase(ctx, state) {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' };
  await ctx.route(`${SUPA}/**`, async (route) => {
    const req = route.request(), url = new URL(req.url());
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const json = (body, status = 200) => route.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(body) });
    const p = url.pathname, body = req.postDataJSON ? (() => { try { return req.postDataJSON(); } catch { return {}; } })() : {};
    const all = () => state.templates.map((t) => decorate(t, state.loggedIn));
    state.calls.push([p, body]);
    if (p === '/rest/v1/rpc/get_my_profile') return json(state.loggedIn ? [{ id: ME, name: 'Nico Test', status: 'approved', is_admin: false, is_premium: true }] : []);
    if (p === '/rest/v1/rpc/get_my_card') return json(state.loggedIn ? { user_id: ME, handle: 'nicotest', name: 'Nico', role: 'Entwicklung', level: 'Profi',
      city: 'Regensburg', mode: 'Hybrid', pitch: 'Ich baue Xyntal.', skills: ['Qt', 'QML'], hours: 20, design: { theme: 'mono', bg: 'none' } } : null);
    if (p === '/rest/v1/rpc/list_card_templates') {
      let items = all();
      if (body.p_source === 'official') items = items.filter((t) => t.official);
      if (body.p_source === 'community') items = items.filter((t) => !t.official);
      if (body.p_access === 'free') items = items.filter((t) => !t.requires.length);
      if (body.p_access === 'unlock') items = items.filter((t) => t.requires.length);
      if (body.p_topic) items = items.filter((t) => t.topic === body.p_topic);
      if (body.p_tag) items = items.filter((t) => t.tags.includes(body.p_tag));
      if (body.p_query) items = items.filter((t) => t.name.toLowerCase().includes(body.p_query.toLowerCase()));
      return json({ total: items.length, items: items.slice(body.p_offset, body.p_offset + body.p_limit) });
    }
    if (p === '/rest/v1/rpc/get_card_template') return json(all().find((t) => t.slug === body.p_slug) || null);
    if (p === '/rest/v1/rpc/apply_card_template') {
      const t = all().find((x) => x.id === body.p_id);
      const parts = body.p_parts || ['colors', 'banner', 'bg', 'effect', 'shape'];
      return json({ applied: parts.filter((x) => !t.locked.includes(x)), skipped: parts.filter((x) => t.locked.includes(x)), design: t.design });
    }
    if (p === '/rest/v1/rpc/share_card_template') {
      const t = { id: 'aaaaaaaa-0000-0000-0000-000000000001', slug: 'mein-look-abc123', name: body.p_name, description: body.p_description, tags: body.p_tags,
        design: { theme: 'mono', bg: 'none', banner: 'theme', effect: 'none' }, official: false, creator: { handle: 'nicotest', name: 'Nico' }, uses: 0, likes: 0, liked: false, mine: true, status: 'published' };
      state.templates.push(t);
      return json(decorate(t, true));
    }
    if (p === '/rest/v1/rpc/my_card_templates') return json(all().filter((t) => t.mine));
    return json(p.startsWith('/rest/') ? [] : {});
  });
  // Bild-Motive (card-bg.js): ein kleines echtes WebP statt des App-Servers
  await ctx.route('https://api.xyntal.de/card-motifs/**', (r) => { state.motifs = (state.motifs || []).concat(new URL(r.request().url()).pathname);
    return r.fulfill({ status: 200, contentType: 'image/webp', body: MOTIF_WEBP, headers: { 'Access-Control-Allow-Origin': '*' } }); });
  await ctx.route(/^https:\/\/api\.xyntal\.de\/(?!card-motifs\/)/, (r) => r.abort());
}
const session = `localStorage.setItem('sb-db-auth-token', JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: '${ME}' } }));`;

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const watch = (pg) => pg.on('pageerror', (e) => errors.push(e.message));

  // ---------- 1. Gast: Galerie, Filter, Seite einer Vorlage ----------
  {
    const state = { templates: official.map((t) => ({ ...t })), loggedIn: false, calls: [] };
    const ctx = await browser.newContext({ viewport: { width: 1360, height: 1000 }, deviceScaleFactor: OUT ? 2 : 1, locale: 'de-DE' });
    await ctx.addInitScript(() => localStorage.setItem('xyntal-lang', 'de'));
    // Testrechner mit wenigen Kernen gelten sonst als schwach (LITE, Karussell ganz still)
    await ctx.addInitScript(() => { Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 }); Object.defineProperty(navigator, 'deviceMemory', { get: () => 8 }); });
    await mockSupabase(ctx, state);
    const pg = await ctx.newPage(); watch(pg);
    await pg.goto(`${base}/vorlagen`);
    await pg.waitForSelector('[data-tpl-grid] .tpl-tile');
    assert.equal(await pg.locator('[data-tpl-grid] .tpl-tile').count(), 30, 'erste Seite: 30 Kacheln');
    // Dreh-Karussell: 14 offizielle Looks, nur die vordere Karte bewegt sich, Pfeiltaste dreht weiter
    await pg.waitForSelector('[data-tpl-ring]:not([hidden]) .tpl-ring-item.is-front');
    assert.equal(await pg.locator('.tpl-ring-item').count(), 14, 'Karussell: 14 Karten');
    await pg.waitForTimeout(800);
    if (OUT) await pg.locator('.tpl-head').screenshot({ path: path.join(OUT, '0-karussell.png') });
    assert.equal(await pg.locator('.tpl-ring-item .my-card:not([data-still])').count(), 1, 'Karussell: nur vorne live');
    // Weitere Seiten lädt der Ring nach und nach (erste nach 4 s, dann alle 1,5 s)
    const ringPage = (off) => state.calls.some(([p, b]) => p.endsWith('list_card_templates') && b.p_source === 'official' && b.p_limit === 48 && b.p_offset === off);
    for (let i = 0; i < 40 && !ringPage(96); i++) await pg.waitForTimeout(250);
    assert.ok(ringPage(96), 'Karussell lädt alle offiziellen Vorlagen');
    const front1 = await pg.locator('[data-ring-name]').textContent();
    await pg.locator('.tpl-ring-view').focus();
    await pg.keyboard.press('ArrowRight');
    await pg.waitForFunction((n) => document.querySelector('[data-ring-name]').textContent !== n, front1);
    const box = await pg.locator('.tpl-ring-view').boundingBox();
    await pg.mouse.move(box.x + box.width / 2, box.y + 200); await pg.mouse.down();
    await pg.mouse.move(box.x + box.width / 2 - 300, box.y + 200, { steps: 8 }); await pg.mouse.up();
    await pg.waitForTimeout(1200);
    assert.match(await pg.locator('[data-ring-count]').textContent(), /^\d{3} \/ 100$/, 'Zähler');
    // Weiterdrehen bringt neue Karten: nach mehr als einer halben Runde steht eine Vorlage jenseits der ersten 14 vorn
    for (let k = 0; k < 20; k++) { await pg.locator('[data-ring-next]').click(); await pg.waitForTimeout(260); }
    await pg.waitForTimeout(900);
    const seen = Number((await pg.locator('[data-ring-count]').textContent()).slice(0, 3));
    assert.ok(seen > 14, 'neue Karte vorn, Nr. ' + seen);
    assert.equal(await pg.locator('[data-tpl-grid] .tpl-tile .my-card[data-bg="horizon"]').count(), 2, 'Hintergrund auf der Kachel');
    assert.equal(await pg.locator('[data-tpl-grid] .tpl-tile .my-card[data-still="true"]').count(), 30, 'Galerie ruht');
    assert.match(await pg.locator('[data-tpl-count]').textContent(), /30 von 100/);
    assert.ok(await pg.locator('[data-tpl-grid] .tpl-tile .tpl-lock').count() > 0, 'Gast sieht Schlösser');
    await pg.waitForTimeout(500);
    await shot(pg, '1-galerie-desktop.png', { fullPage: true });
    // Bild-Motiv als Kartenhintergrund: Foto-Ebene, Bild vom App-Server
    await pg.evaluate(() => {
      const box = document.createElement('div'); box.id = 'motiv-test'; box.className = 'member-xcard xcard-host'; box.style.width = '340px';
      box.innerHTML = window.XyntalCardHtml({ name: 'Test', design: { bg: 'm-nebelwald', banner: 'solid', theme: 'mono' } }, {});
      document.querySelector('#galerie .wrap').prepend(box);
    });
    await pg.waitForSelector('#motiv-test .cbg-photo.is-in');
    assert.ok(state.motifs.includes('/card-motifs/nebelwald.webp'), 'Motiv vom App-Server geladen');
    assert.match(await pg.locator('#motiv-test .cbg-photo').evaluate((e) => e.style.backgroundImage), /blob:/, 'als blob-Adresse');
    await pg.evaluate(() => document.getElementById('motiv-test').remove());
    // Klick auf ein Design öffnet das Fenster (Gast)
    await pg.locator('[data-tpl-grid] .tpl-tile .tpl-card').first().click();
    await pg.waitForSelector('[data-tpl-modal][open] .tpl-title');
    assert.equal(await pg.locator('[data-tpl-modal] .tpl-title').textContent(), 'Holo');
    assert.match(await pg.locator('[data-tpl-modal] .tpl-unlock').textContent(), /Braucht Plus/, 'Fenster zeigt, was zum Freischalten fehlt');
    assert.equal(await pg.locator('[data-tpl-modal] .tpl-unlock a[href="/preise"]').count() > 0, true, 'Weg zu Plus');
    assert.equal(await pg.locator('[data-tpl-modal] a.btn:has-text("Anmelden und übernehmen")').count(), 1);
    assert.equal(new URL(pg.url()).pathname, '/vorlagen', 'Fenster statt Seitenwechsel');
    await pg.waitForTimeout(400);
    await shot(pg, '7-fenster-gast.png');
    await pg.keyboard.press('Escape');
    await pg.waitForFunction(() => !document.querySelector('[data-tpl-modal]').open);
    await pg.click('.tpl-topics label:has-text("Tech")');
    await pg.waitForFunction(() => document.querySelectorAll('[data-tpl-grid] .tpl-tile').length === 14);
    const last = state.calls.filter(([p]) => p.endsWith('list_card_templates')).pop()[1];
    assert.equal(last.p_topic, 'tech', 'Thema geht an den Server');
    await pg.click('.tpl-seg label:has-text("Frei")');
    await pg.waitForFunction(() => [...document.querySelectorAll('[data-tpl-grid] .tpl-tile')].every((t) => !t.querySelector('.tpl-lock')));
    // Seite einer Vorlage
    await pg.goto(`${base}/vorlagen/xyntal-prisma`);
    await pg.waitForSelector('.tpl-title');
    assert.equal(await pg.locator('.tpl-title').textContent(), 'Prisma');
    assert.equal(await pg.locator('#galerie').isHidden(), true, 'Galerie aus');
    assert.equal(await pg.locator('input[name="part"][value="bg"]').isDisabled(), true, 'Hintergrund gesperrt');
    assert.match(await pg.locator('.tpl-part.is-locked').first().textContent(), /Braucht/);
    assert.equal(await pg.locator('a.btn:has-text("Anmelden und übernehmen")').getAttribute('href'), '/login?next=vorlagen');
    assert.equal(await pg.locator('[data-tpl-stage] .my-card[data-bg="prism"]').count(), 1, 'große Vorschau mit Prisma');
    await pg.waitForTimeout(600);
    await shot(pg, '2-vorlage-gast.png');
    await pg.goto(`${base}/vorlagen/gibt-es-nicht`);
    await pg.waitForSelector('#vorlage .empty');
    assert.match(await pg.locator('#vorlage .empty').textContent(), /gibt es nicht/);
    await ctx.close();
  }

  // ---------- 2. Angemeldet: eigene Karte als Vorschau, Teile übernehmen, Look teilen ----------
  {
    const state = { templates: official.map((t) => ({ ...t })), loggedIn: true, calls: [] };
    const ctx = await browser.newContext({ viewport: { width: 1360, height: 1000 }, deviceScaleFactor: OUT ? 2 : 1, locale: 'de-DE' });
    await ctx.addInitScript(session);
    await ctx.addInitScript(() => localStorage.setItem('xyntal-lang', 'de'));
    await mockSupabase(ctx, state);
    const pg = await ctx.newPage(); watch(pg);
    await pg.goto(`${base}/vorlagen/xyntal-sternenstaub`);
    await pg.waitForSelector('.tpl-title');
    assert.match(await pg.locator('[data-tpl-stage] .mc-name').textContent(), /Nico/, 'Vorschau mit eigener Karte');
    assert.equal(await pg.locator('input[name="part"]:disabled').count(), 0, 'Paid-Konto: alles frei');
    await pg.uncheck('input[name="part"][value="colors"]');
    assert.equal(await pg.locator('[data-tpl-stage] .my-card').getAttribute('data-theme'), 'mono', 'ohne Farben: eigene Farben in der Vorschau');
    await pg.click('[data-tpl-apply]');
    await pg.waitForFunction(() => /Übernommen/.test(document.querySelector('[data-tpl-apply-status]').textContent));
    const applied = state.calls.filter(([p]) => p.endsWith('apply_card_template')).pop()[1];
    assert.deepEqual(applied.p_parts, ['banner', 'bg', 'effect', 'shape'], 'nur gewählte Teile');
    await shot(pg, '3-vorlage-angemeldet.png');
    // Mythos: Hintergrund bleibt gesperrt
    await pg.goto(`${base}/vorlagen/xyntal-mythos`);
    await pg.waitForSelector('.tpl-title');
    assert.equal(await pg.locator('input[name="part"][value="bg"]').isDisabled(), true);
    assert.match(await pg.locator('.tpl-part.is-locked').first().textContent(), /mythisches Abzeichen/);
    // Fenster in der Galerie: vorher/nachher, Übernehmen
    await pg.goto(`${base}/vorlagen`);
    await pg.waitForSelector('[data-tpl-grid] .tpl-tile');
    await pg.locator('[data-tpl-grid] .tpl-tile .tpl-name a').nth(1).click();
    await pg.waitForSelector('[data-tpl-modal][open] .tpl-title');
    assert.match(await pg.locator('[data-tpl-modal] [data-tpl-stage] .mc-name').textContent(), /Nico/);
    await pg.click('[data-tpl-modal] [data-tpl-try]');
    assert.equal(await pg.locator('[data-tpl-modal] [data-tpl-stage] .my-card').getAttribute('data-theme'), 'mono', 'Meine Karte jetzt');
    await pg.click('[data-tpl-modal] [data-tpl-try]');
    await pg.waitForTimeout(400);
    await shot(pg, '8-fenster-angemeldet.png');
    await pg.click('[data-tpl-modal] [data-tpl-apply]');
    await pg.waitForFunction(() => /Übernommen/.test(document.querySelector('[data-tpl-modal] [data-tpl-apply-status]').textContent));
    assert.ok(state.calls.filter(([p]) => p.endsWith('apply_card_template')).length >= 2, 'aus dem Fenster übernommen');
    await pg.keyboard.press('Escape');
    // Teilen
    await pg.click('[data-tpl-share-open]');
    await pg.fill('[data-tpl-share-form] input[name="name"]', 'Mein Look');
    for (const tag of ['Minimal', 'Dunkel', 'Hell']) await pg.click(`[data-tpl-share-tags] label:has-text("${tag}")`);
    assert.equal(await pg.locator('[data-tpl-share-tags] input[value="colorful"]').isDisabled(), true, 'höchstens drei Kategorien');
    await pg.selectOption('[data-tpl-share-topic]', 'krypto');
    await shot(pg, '4-teilen.png');
    await Promise.all([pg.waitForURL(/\/vorlagen\/mein-look-abc123$/), pg.click('[data-tpl-share-submit]')]);
    await pg.waitForSelector('[data-tpl-delete]');
    const shared = state.calls.filter(([p]) => p.endsWith('share_card_template')).pop()[1];
    assert.deepEqual(shared, { p_name: 'Mein Look', p_description: '', p_tags: ['minimal', 'dark', 'light'], p_topic: 'krypto' });
    await ctx.close();
  }

  // ---------- 3. Handy ----------
  {
    const state = { templates: official.map((t) => ({ ...t })), loggedIn: false, calls: [] };
    const ctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'de-DE' });
    await ctx.addInitScript(() => localStorage.setItem('xyntal-lang', 'de'));
    await mockSupabase(ctx, state);
    const pg = await ctx.newPage(); watch(pg);
    await pg.goto(`${base}/vorlagen`);
    await pg.waitForSelector('[data-tpl-grid] .tpl-tile');
    const overflow = await pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 1, `keine Seitwärts-Bewegung am Handy (${overflow}px)`);
    await shot(pg, '5-galerie-handy.png');
    await pg.goto(`${base}/vorlagen/xyntal-schleier`);
    await pg.waitForSelector('.tpl-title');
    await shot(pg, '6-vorlage-handy.png', { fullPage: true });
    await ctx.close();
  }

  await browser.close();
  assert.deepEqual(errors, [], 'keine Skriptfehler');
  console.log('vorlagen: ok');
})().catch((e) => { console.error(e); process.exit(1); });
