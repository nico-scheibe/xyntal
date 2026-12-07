// Baukasten Release 1 – Fixes vor dem Livegang: englischer Editor (alle sechs neuen Abschnitte ohne Skriptfehler,
// Beispieltexte der Designs übersetzt, eigene Fehlertexte ohne Plus) und Knöpfe unter Baukasten-Seiten
// (Symbole 14×14 am Handy und am Rechner, Besucher und Besitzer) – mit nachgebautem Supabase.
// Start: PORT=4173 node tests/baukasten-englisch-knoepfe.cjs   (Server: python3 server.py)
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = `http://localhost:${process.env.PORT || 4173}`;
const UID = '00000000-0000-0000-0000-000000000001';
const kitPage = { v: 2, theme: { preset: 'xyntal' }, sections: [
  { id: 'hero0001', type: 'hero', variant: 'intro', props: { facts: false, cta: false } },
  { id: 'text0001', type: 'text', props: { title: 'Über mich', text: 'Ich baue Dinge.' } },
] };
const card = { handle: 'nico', name: 'Nico Beispiel', role: 'Entwicklung', level: 'Profi', skills: ['Qt'], pitch: 'Ich baue Dinge', user_id: UID, links: [], design: {},
  views: 12, is_premium: false, member_since: '2026-12', profile: { headline: '', about: 'Über mich', offer: '', seek: '' } };

const stub = `window.supabase = { createClient: () => ({
  auth: { getSession: async () => ({ data: { session: { user: { id: '${UID}' } } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { is_premium: false } }) }) }) }),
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
  const lang = (c, l) => c.addInitScript((x) => { try { localStorage.setItem('xyntal-lang', x); } catch { /* ohne Speicher */ } }, l);
  // Seite öffnen; owner: angemeldet als Besitzer (nachgebautes Supabase)
  async function open({ viewport, l = 'de', owner = false, hash = '', saveError = null }) {
    const ctx = await browser.newContext({ viewport, locale: l === 'en' ? 'en-US' : 'de-DE' });
    await lang(ctx, l);
    const pg = await ctx.newPage();
    pg.on('pageerror', (e) => errors.push(`${viewport.width}/${l}: ${e.message}`));
    pg.on('dialog', (d) => d.accept());
    const state = { saved: kitPage, fail: saveError };
    if (owner) {
      await pg.addInitScript(([uid]) => { try { localStorage.setItem('sb-db-auth-token', JSON.stringify({ access_token: 'x', expires_at: 9999999999, user: { id: uid } })); } catch { /* */ } }, [UID]);
      await pg.route('**/vendor/supabase.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: stub }));
    }
    await pg.route('**/rest/v1/rpc/**', (r) => r.fulfill({ contentType: 'application/json', body: 'null' }));
    await pg.route('**/rest/v1/rpc/get_public_card', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...card, page: state.saved }) }));
    await pg.route('**/__rpc/*', async (r) => {
      const name = new URL(r.request().url()).pathname.split('/').pop(), args = JSON.parse(r.request().postData() || '{}');
      if ((name === 'save_my_page' || name === 'save_my_page_draft') && state.fail) {
        await r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify(state.fail) });
        return;
      }
      let body = null;
      if (name === 'get_my_page_state') body = { page: state.saved, draft: null, views: 12, versions: 1 };
      else if (name === 'get_my_profile') body = [{ is_premium: false, is_admin: false }];
      else if (name === 'save_my_page') { state.saved = args.p_page; body = state.saved; }
      else if (name === 'save_my_page_draft') body = true;
      await r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
    });
    await pg.goto(`${base}/nico${hash}`);
    return { ctx, pg, state };
  }

  // ---- 1. Knöpfe unter der Baukasten-Seite: Symbole 14×14 (Handy und Rechner, Besucher und Besitzer) ----
  for (const width of [375, 1280]) {
    const viewport = { width, height: 900 };
    {
      const { ctx, pg } = await open({ viewport });
      await pg.waitForSelector('.pf--kit .pf-actions--kit .pf-report svg');
      const s = await pg.locator('.pf-actions--kit .pf-report svg').boundingBox();
      assert.ok(s && Math.round(s.width) === 14 && Math.round(s.height) === 14, `${width}: Melden-Symbol 14×14: ${JSON.stringify(s)}`);
      assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}: nichts ragt heraus`);
      await ctx.close();
    }
    {
      const { ctx, pg } = await open({ viewport, owner: true });
      await pg.waitForSelector('.pf--kit .pf-actions--kit [data-edit-kit] svg');
      const boxes = await pg.$$eval('.pf-actions--kit svg', (l) => l.map((e) => { const r = e.getBoundingClientRect(); return [e.closest('a, button, p').className, Math.round(r.width), Math.round(r.height)]; }));
      assert.ok(boxes.length >= 2, `${width}: Besitzer-Knöpfe mit Symbol: ${JSON.stringify(boxes)}`);
      for (const [cls, w, h] of boxes) assert.ok(w === 14 && h === 14, `${width}: ${cls} Symbol ${w}×${h}`);
      await ctx.close();
    }
  }

  // ---- 2. Englischer Editor: jeden der sechs neuen Abschnitte hinzufügen und sein Panel öffnen ----
  {
    const { ctx, pg } = await open({ viewport: { width: 1400, height: 900 }, l: 'en', owner: true, hash: '#baukasten' });
    await pg.waitForSelector('.xb-app:not([hidden]) .xb-row');
    // t() hält auch Werte ohne Text aus; neue englische Texte sind da
    const tr = await pg.evaluate(() => { const T = window.XyntalI18n.t; return [T(undefined) === undefined, T(null), T('Hochladen'), T('Höchstens 3 Widgets pro Seite.')]; });
    assert.deepEqual(tr, [true, null, 'Upload', 'At most 3 widgets per page.']);
    const heads = {};
    for (const k of ['gallery', 'voices', 'logos', 'now', 'motto', 'club']) {
      await pg.click('[data-library]');
      await pg.click(`[data-insert="${k}"]`);
      await pg.waitForSelector(`.xb-frame .xp-s-${k}`);
      await pg.waitForSelector('.xb-panel .xb-h2');
      heads[k] = await pg.locator('.xb-panel .xb-h2').innerText();
      await pg.click('[data-back]');
      // und über die Liste noch einmal öffnen
      const id = await pg.locator(`.xb-frame .xp-s-${k}`).last().getAttribute('data-sec');
      await pg.locator(`.xb-row[data-id="${id}"] [data-open]`).click();
      await pg.waitForSelector('.xb-panel .xb-h2');
      await pg.click('[data-back]');
    }
    assert.equal(heads.now, 'Working on now');
    assert.equal(heads.gallery, 'Gallery');
    assert.deepEqual(errors, [], 'englischer Editor ohne Skriptfehler');

    // Vorschau der Designs: Beispieltexte auf Englisch, Name der Person bleibt
    await pg.click('[data-tab="designs"]');
    await pg.waitForFunction(() => [...document.querySelectorAll('[data-thumb]')].every((b) => b.querySelector('.xp-page')));
    const thumbs = await pg.$$eval('[data-thumb]', (l) => Object.fromEntries(l.map((b) => [b.dataset.thumb, b.textContent.replace(/\s+/g, ' ')])));
    const all = Object.values(thumbs).join(' | ');
    assert.doesNotMatch(all, /Hi, ich bin|Mein Projekt|Werdegang|Nachricht schreiben|Ausgewählte Arbeiten|Jahre Erfahrung|Gründungen|Meilensteine|Fragen & Antworten|Wofür kann man|Start von meinem Projekt|Worum es geht|Offen für Projekte/, all);
    assert.match(thumbs.creator, /Hi, I'm Nico/);
    assert.match(thumbs.creator, /My project/);
    assert.match(thumbs.portfolio, /Selected work/);
    assert.match(thumbs.gruender, /Milestones|Questions/);
    await ctx.close();
  }

  // ---- 3. Speichern ohne Plus: eigene Texte für Overlays und Schrift-Mischung (Deutsch und Englisch) ----
  const cases = [
    ['de', 'overlays needs plus', /Mehrere Overlays übereinander gehören zu Plus/],
    ['de', 'font mix needs plus', /Deine Schrift-Mischung gehört zu Plus/],
    ['en', 'overlays needs plus', /Stacking several overlays is part of Plus/],
    ['en', 'font mix needs plus', /Your font mix is part of Plus/],
    ['de', 'css needs plus', /Eigenes CSS und eigener Code gehören zu Plus/],
  ];
  for (const [l, message, want] of cases) {
    const { ctx, pg } = await open({ viewport: { width: 1400, height: 900 }, l, owner: true, hash: '#baukasten', saveError: { code: '42501', message } });
    await pg.waitForSelector('.xb-app:not([hidden]) .xb-row');
    await pg.click('[data-library]');
    await pg.click('[data-insert="motto"]');
    await pg.waitForSelector('.xb-frame .xp-s-motto');
    await pg.click('[data-publish]');
    await pg.waitForFunction((re) => new RegExp(re).test(document.querySelector('[data-status]').textContent), want.source);
    assert.doesNotMatch(await pg.locator('[data-status]').textContent(), message.startsWith('css') ? /Overlays|Schrift/ : /CSS/);
    await ctx.close();
  }

  assert.deepEqual(errors, [], 'keine Skriptfehler');
  await browser.close();
  console.log('baukasten-englisch-knoepfe: alle Tests bestanden');
})().catch((e) => { console.error(e); process.exit(1); });
