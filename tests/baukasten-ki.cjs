// Baukasten: Reiter „KI“ (profile-ai.js) – die Xyntal-KI des App-Servers baut einen Vorschlag, die Vorschau zeigt ihn
// sofort, „Übernehmen“ bestätigt die Karte und lädt den Entwurf (rückgängig machbar), „Verwerfen“ zeigt wieder die
// eigene Seite. Ohne Plus ein Hinweis mit Link zu den Tarifen. Englisch: Texte über i18n-en.js.
// Start: node tests/baukasten-ki.cjs   (Server: python3 server.py auf Port 4173, oder PORT=… setzen)
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = `http://localhost:${process.env.PORT || 4173}`;
// SHOTS=ordner: Bildschirmfotos für die Abnahme
const shot = (pg, name) => (process.env.SHOTS ? pg.screenshot({ path: `${process.env.SHOTS}/${name}.png` }) : null);
const UID = '00000000-0000-0000-0000-000000000001';
const card = { handle: 'nico', name: 'Nico Scheibe', role: 'Entwicklung', skills: ['Qt'], user_id: UID, links: [], design: {}, profile: { headline: 'Gründer von Xyntal', about: 'Ich baue Xyntal.' } };
const mine = { v: 2, theme: { preset: 'xyntal' }, sections: [
  { id: 'hero0001', type: 'hero', variant: 'split', props: { facts: true, cta: true } },
  { id: 'text0001', type: 'text', variant: 'plain', props: { title: 'Gerade', text: 'Alter Text' } },
] };
const proposed = { v: 2, theme: { preset: 'midnight' }, sections: [mine.sections[0], { ...mine.sections[1], props: { title: 'Gerade', text: 'Neuer Text von der KI' } }] };

const stub = `window.supabase = { createClient: () => ({
  auth: { getSession: async () => ({ data: { session: { user: { id: '${UID}' }, access_token: 'x' } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { is_premium: true } }) }) }) }),
  rpc: async (name, args) => {
    const r = await fetch('/__rpc/' + name, { method: 'POST', body: JSON.stringify(args || {}) });
    const j = await r.json();
    return r.ok ? { data: j, error: null } : { data: null, error: j, status: r.status };
  },
  storage: { from: () => ({ upload: async () => ({ error: null }) }) },
}) };`;

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  let saved = mine, draft = null, aiCalls = [], plan = 'Plus', headline = 'Gründer von Xyntal', cardReads = 0;

  async function setup(ctx, lang = 'de') {
    await ctx.addInitScript(([uid, l]) => {
      try { localStorage.setItem('xyntal-lang', l); localStorage.setItem('sb-db-auth-token', JSON.stringify({ access_token: 'x', expires_at: 9999999999, user: { id: uid } })); } catch { /* Widget */ }
    }, [UID, lang]);
    const pg = await ctx.newPage();
    pg.on('pageerror', (e) => errors.push(e.message));
    pg.on('dialog', (d) => d.accept());
    await pg.route('**/vendor/supabase.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: stub }));
    await pg.route('**/rest/v1/rpc/**', (r) => r.fulfill({ contentType: 'application/json', body: 'null' }));
    await pg.route('**/rest/v1/rpc/get_public_card', (r) => { cardReads++; return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...card, profile: { ...card.profile, headline }, page: saved }) }); });
    await pg.route('**/__rpc/*', async (r) => {
      const name = new URL(r.request().url()).pathname.split('/').pop(), args = JSON.parse(r.request().postData() || '{}');
      let body = null;
      if (name === 'get_my_page_state') body = { page: saved, draft, views: 0, versions: 0 };
      else if (name === 'get_my_profile') body = [{ is_premium: true, is_admin: false }];
      else if (name === 'save_my_page_draft') { draft = args.p_page; body = true; }
      await r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
    });
    // Der App-Server (api.xyntal.de)
    const json = (r, status, body) => r.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
    await pg.route(/\/auth\/supabase$/, (r) => json(r, 200, { data: { user: { id: 'app-1' }, token: 'tok', expiresAt: new Date(Date.now() + 864e5).toISOString() } }));
    await pg.route(/\/ai\/assistant$/, (r) => {
      const body = JSON.parse(r.request().postData() || '{}');
      aiCalls.push({ path: 'assistant', body, lang: r.request().headers()['accept-language'] });
      if (plan !== 'Plus') return json(r, 403, { error: { code: 'PLAN_LIMIT', message: 'Xyntal AI is part of the paid plans — upgrade to Plus to use it.' } });
      if (body.prompt.includes('Englisch')) return json(r, 200, { data: { text: 'Deine Profiltexte auf Englisch.', conversationId: 'conv-1',
        proposals: [{ id: 'prop-t', tool: 'save_my_profile_texts', status: 'pending', title: 'Profiltexte ändern', fields: [{ label: 'Überschrift', value: 'Founder of Xyntal' }] }], pagePreviews: [] } });
      return json(r, 200, { data: {
        text: body.prompt.includes('Fehler') ? '' : 'Ich habe das Design dunkler gemacht und deinen Text erneuert.',
        conversationId: 'conv-1',
        proposals: [{ id: 'prop-1', tool: 'save_my_profile_page_draft', status: 'pending', title: 'Profilseite als Entwurf speichern', fields: [{ label: 'Design', value: 'xyntal → midnight' }] }],
        pagePreviews: [{ proposalId: 'prop-1', tool: 'save_my_profile_page_draft', page: proposed }],
      } });
    });
    await pg.route(/\/ai\/proposals\/prop-t\/confirm$/, (r) => { aiCalls.push({ path: 'confirm-t' }); headline = 'Founder of Xyntal'; return json(r, 200, { data: { proposal: { id: 'prop-t', status: 'done' } } }); });
    await pg.route(/\/ai\/proposals\/prop-1\/(confirm|cancel)$/, (r) => {
      const what = r.request().url().split('/').pop();
      aiCalls.push({ path: what });
      if (what === 'confirm') draft = proposed;
      return json(r, 200, { data: what === 'confirm' ? { proposal: { id: 'prop-1', status: 'done' }, summary: 'Saved' } : { cancelled: true } });
    });
    return pg;
  }
  const openKit = async (pg) => { await pg.goto(`${base}/nico#baukasten`); await pg.waitForSelector('.xb-app:not([hidden])'); await pg.waitForSelector('.xb-frame .xp-s-text'); };
  const previewText = (pg) => pg.locator('.xb-frame .xp-s-text').innerText();

  // ================= Desktop, Deutsch =================
  {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, locale: 'de-DE' });
    const pg = await setup(ctx);
    await openKit(pg);
    await pg.click('[data-tab="ai"]');
    assert.match(await pg.locator('.xb-ai').innerText(), /Die KI baut einen Vorschlag/);
    if (process.env.SHOTS) { await pg.waitForTimeout(300); await shot(pg, '0-desktop-start'); }
    assert.equal(await pg.locator('[data-ai-idea]').count(), 4);

    // Senden: Entwurf vorher gesichert, Anfrage an die KI mit surface "page", Vorschlag sofort in der Vorschau
    await pg.fill('[data-ai-in]', 'Mach die Seite dunkler');
    await pg.keyboard.press('Enter');
    await pg.waitForSelector('[data-ai-card="prop-1"] [data-ai-apply]');
    const call = aiCalls.find((c) => c.path === 'assistant');
    assert.equal(call.body.surface, 'page');
    assert.equal(call.body.previews, true);
    assert.equal(call.body.prompt, 'Mach die Seite dunkler');
    assert.match(call.lang, /^de/);
    assert.match(await pg.locator('.xb-ai-log').innerText(), /dunkler gemacht/);
    await pg.waitForFunction(() => /Neuer Text von der KI/.test(document.querySelector('.xb-frame .xp-s-text').textContent));
    assert.equal(await pg.locator('[data-ai-bar]').isHidden(), false, 'Leiste über der Vorschau');
    assert.match(await pg.locator('[data-ai-bar]').innerText(), /Vorschlag der KI/);
    await shot(pg, '1-desktop-vorschlag');
    assert.equal(draft, null, 'nichts gespeichert, solange nicht übernommen');

    // Vorher/Vorschau umschalten
    await pg.click('[data-ai-show="prop-1"]');
    await pg.waitForFunction(() => /Alter Text/.test(document.querySelector('.xb-frame .xp-s-text').textContent));
    assert.equal(await pg.locator('[data-ai-bar]').isHidden(), true);
    await pg.click('[data-ai-show="prop-1"]');
    await pg.waitForFunction(() => /Neuer Text von der KI/.test(document.querySelector('.xb-frame .xp-s-text').textContent));

    // Übernehmen: Karte bestätigt, Entwurf geladen, ein Schritt im Verlauf
    await pg.click('[data-ai-bar-apply]');
    await pg.waitForSelector('[data-ai-card="prop-1"].is-closed');
    assert.ok(aiCalls.some((c) => c.path === 'confirm'));
    assert.match(await pg.locator('[data-ai-card="prop-1"]').innerText(), /Übernommen/);
    await shot(pg, '2-desktop-uebernommen');
    assert.match(await previewText(pg), /Neuer Text von der KI/);
    assert.equal(await pg.locator('[data-ai-bar]').isHidden(), true);
    assert.equal(await pg.locator('[data-undo]').isDisabled(), false);
    assert.equal(await pg.locator('[data-publish]').isDisabled(), false);
    await pg.click('[data-undo]');
    await pg.waitForFunction(() => /Alter Text/.test(document.querySelector('.xb-frame .xp-s-text').textContent));
    await pg.click('[data-redo]');

    // Zweiter Vorschlag, verworfen: eigene Seite wieder in der Vorschau
    aiCalls = [];
    await pg.click('[data-tab="sections"]');
    await pg.click('[data-tab="ai"]');
    assert.match(await pg.locator('.xb-ai-log').innerText(), /Mach die Seite dunkler/, 'Verlauf bleibt beim Reiterwechsel');
    // Kurz warten, bis der Entwurf nach Rückgängig/Wiederholen gespeichert ist
    await pg.waitForTimeout(1700);
    draft = null; saved = mine;
    await pg.fill('[data-ai-in]', 'Noch einmal');
    await pg.click('.xb-ai-form button[type=submit]');
    await pg.waitForSelector('.xb-ai-card:not(.is-closed) [data-ai-drop]');
    assert.equal(aiCalls[0].body.conversationId, 'conv-1', 'dasselbe Gespräch');
    await pg.click('.xb-ai-card:not(.is-closed) [data-ai-drop]');
    await pg.waitForFunction(() => document.querySelector('[data-ai-bar]').hidden);
    for (let i = 0; i < 20 && !aiCalls.some((c) => c.path === 'cancel'); i++) await pg.waitForTimeout(100);
    assert.ok(aiCalls.some((c) => c.path === 'cancel'));

    // Bilder: anhängen, entfernen, nur mit Bild senden; Einfügen eines großen Screenshots wird verkleinert
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    await pg.setInputFiles('[data-ai-file]', { name: 'vorbild.png', mimeType: 'image/png', buffer: png });
    await pg.waitForSelector('.xb-ai-pic img');
    await pg.click('[data-ai-unpic="0"]');
    assert.equal(await pg.locator('.xb-ai-pic').count(), 0, 'Bild entfernt');
    await pg.setInputFiles('[data-ai-file]', { name: 'vorbild.png', mimeType: 'image/png', buffer: png });
    await pg.waitForSelector('.xb-ai-pic img');
    await shot(pg, '5-desktop-bild-angehaengt');
    aiCalls = [];
    await pg.click('.xb-ai-form button[type=submit]');
    await pg.waitForSelector('.xb-ai-card:not(.is-closed) [data-ai-drop]');
    const withPic = aiCalls.find((c) => c.path === 'assistant');
    assert.equal(withPic.body.images.length, 1);
    assert.equal(withPic.body.images[0].mimeType, 'image/png');
    assert.equal(withPic.body.images[0].dataBase64, png.toString('base64'));
    assert.equal(withPic.body.prompt, '');
    assert.equal(await pg.locator('.xb-ai-m.is-me .xb-ai-mpics img').count(), 1, 'Bild im Verlauf');
    assert.equal(await pg.locator('.xb-ai-pic').count(), 0, 'nach dem Senden leer');
    await pg.click('.xb-ai-card:not(.is-closed) [data-ai-drop]');
    await pg.evaluate(async () => {
      const c = document.createElement('canvas'); c.width = 3200; c.height = 1800;
      const x = c.getContext('2d'); x.fillStyle = '#4b2a7a'; x.fillRect(0, 0, 3200, 1800);
      const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
      const dt = new DataTransfer(); dt.items.add(new File([blob], 'screenshot.png', { type: 'image/png' }));
      document.querySelector('[data-ai-in]').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    });
    await pg.waitForSelector('.xb-ai-pic img');
    const dims = await pg.$eval('.xb-ai-pic img', (i) => new Promise((r) => (i.complete ? r([i.naturalWidth, i.naturalHeight]) : (i.onload = () => r([i.naturalWidth, i.naturalHeight])))));
    assert.deepEqual(dims, [1600, 900], 'auf 1600 px verkleinert');
    aiCalls = [];
    await pg.fill('[data-ai-in]', 'So soll es aussehen');
    await pg.keyboard.press('Enter');
    await pg.waitForSelector('.xb-ai-card:not(.is-closed) [data-ai-drop]');
    const pasted = aiCalls.find((c) => c.path === 'assistant');
    assert.equal(pasted.body.images[0].mimeType, 'image/jpeg');
    assert.equal(pasted.body.prompt, 'So soll es aussehen');
    await shot(pg, '6-desktop-bild-gesendet');

    // Profiltexte: eigene Karte ohne Vorschau, nach dem Übernehmen gilt sofort und die Karte wird neu geholt
    await pg.click('.xb-ai-card:not(.is-closed) [data-ai-drop]');
    await pg.fill('[data-ai-in]', 'Alles auf Englisch bitte');
    await pg.keyboard.press('Enter');
    await pg.waitForSelector('[data-ai-card="prop-t"] [data-ai-apply]');
    assert.equal(await pg.locator('[data-ai-show="prop-t"]').count(), 0, 'keine Vorschau für Profiltexte');
    assert.match(await pg.locator('[data-ai-card="prop-t"]').innerText(), /Founder of Xyntal/);
    const readsBefore = cardReads;
    await pg.click('[data-ai-apply="prop-t"]');
    await pg.waitForSelector('[data-ai-card="prop-t"].is-closed');
    assert.ok(aiCalls.some((c) => c.path === 'confirm-t'));
    assert.match(await pg.locator('[data-ai-card="prop-t"]').innerText(), /gilt sofort/);
    assert.ok(cardReads > readsBefore, 'Karte neu geholt');
    await pg.waitForFunction(() => /Founder of Xyntal/.test(document.querySelector('.xb-frame').textContent));
    await ctx.close();
  }

  // ================= Ohne Plus: Hinweis mit Link zu den Tarifen =================
  {
    plan = 'Free'; saved = mine; draft = null;
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, locale: 'de-DE' });
    const pg = await setup(ctx);
    await openKit(pg);
    await pg.click('[data-tab="ai"]');
    await pg.click('[data-ai-idea]');
    await pg.waitForSelector('.xb-ai-m.is-err');
    assert.match(await pg.locator('.xb-ai-m.is-err').innerText(), /gehört zu Plus/);
    assert.equal(await pg.locator('.xb-ai-m.is-err a').getAttribute('href'), '/tarif');
    await ctx.close();
  }

  // ================= Handy, Englisch =================
  {
    plan = 'Plus'; saved = mine; draft = null; aiCalls = [];
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US' });
    const pg = await setup(ctx, 'en');
    await openKit(pg);
    assert.equal(await pg.locator('.xb-bar button').count(), 4);
    await pg.click('[data-bar-tab="ai"]');
    assert.match(await pg.locator('.xb-ai').innerText(), /The AI builds a suggestion/);
    assert.match(await pg.locator('[data-ai-idea]').first().innerText(), /Make my page more modern/);
    await shot(pg, '3-handy-en-start');
    await pg.fill('[data-ai-in]', 'Make it darker');
    await pg.click('.xb-ai-form button[type=submit]');
    await pg.waitForSelector('[data-ai-card="prop-1"] [data-ai-apply]');
    assert.match(aiCalls[0].lang, /^en/);
    assert.match(await pg.locator('[data-ai-card="prop-1"]').innerText(), /Apply/);
    // Neuer Vorschlag: Sheet nur halb hoch, darüber die Leiste mit Übernehmen/Verwerfen
    assert.equal(await pg.locator('.xb-app').getAttribute('data-sheet'), '60');
    if (process.env.SHOTS) { await pg.waitForTimeout(700); await shot(pg, '4-handy-en-vorschlag'); }
    await pg.click('[data-ai-card="prop-1"] [data-ai-apply]');
    await pg.waitForSelector('[data-ai-card="prop-1"].is-closed');
    assert.match(await pg.locator('[data-ai-card="prop-1"]').innerText(), /Applied/);
    await ctx.close();
  }

  await browser.close();
  assert.deepEqual(errors, [], 'keine Fehler auf der Seite');
  console.log('Baukasten KI: ok');
})().catch((e) => { console.error(e); process.exit(1); });
