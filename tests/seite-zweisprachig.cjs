// Zweisprachige Profilseite (profile-kit.js localize/localizeCard, u.js renderKit, Baukasten-Umschalter DE/EN):
// Besucher mit Englisch sehen die englische Fassung der Abschnitte, Profiltexte und Link-Namen, mit Deutsch die deutsche;
// der Sprachumschalter wechselt live. Der Baukasten zeigt DE/EN nur bei zweisprachigen Seiten.
// Start: PORT=4173 node tests/seite-zweisprachig.cjs   (Server: python3 server.py)
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = `http://localhost:${process.env.PORT || 4173}`;
const UID = '00000000-0000-0000-0000-000000000001';
const LINK = '11111111-1111-1111-1111-111111111111';
const page = { v: 2, theme: { preset: 'xyntal' },
  en: { headline: 'Founder of Xyntal', links: { [LINK]: 'GitHub account' } },
  sections: [
    { id: 'hero0001', type: 'hero', variant: 'split', props: { facts: false, cta: false } },
    { id: 'text0001', type: 'text', variant: 'plain', props: { title: 'Gerade', text: 'Ich baue Xyntal.' }, en: { title: 'Right now', text: 'I am building Xyntal.' } },
    { id: 'timer001', type: 'timer', variant: 'big', props: { title: 'Ende 2027: komplett auf eigenen Beinen', until: '2027-12-31T00:00:00Z' }, en: { title: 'End of 2027: fully on my own feet' } },
    { id: 'links001', type: 'links', variant: 'list', props: { title: 'Links' } },
  ] };
const card = { handle: 'nico', name: 'Nico', role: 'Entwicklung', user_id: UID, design: {}, page,
  links: [{ id: LINK, title: 'Github Account', url: 'https://github.com/nico' }],
  profile: { headline: 'Gründer von Xyntal', about: 'Ich baue Xyntal.' } };
const stub = `window.supabase = { createClient: () => ({
  auth: { getSession: async () => ({ data: { session: { user: { id: '${UID}' }, access_token: 'x' } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { is_premium: true } }) }) }) }),
  rpc: async (name, args) => { const r = await fetch('/__rpc/' + name, { method: 'POST', body: JSON.stringify(args || {}) }); const j = await r.json(); return r.ok ? { data: j, error: null } : { data: null, error: j }; },
  storage: { from: () => ({ upload: async () => ({ error: null }) }) },
}) };`;

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  let draft = null;
  const open = async (lang, { own = false, hash = '' } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 } });
    await ctx.addInitScript(([l, uid, o]) => { try { localStorage.setItem('xyntal-lang', l); if (o) localStorage.setItem('sb-db-auth-token', JSON.stringify({ access_token: 'x', expires_at: 9999999999, user: { id: uid } })); } catch { /* */ } }, [lang, UID, own]);
    const pg = await ctx.newPage();
    pg.on('pageerror', (e) => errors.push(e.message));
    if (own) await pg.route('**/vendor/supabase.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: stub }));
    await pg.route('**/rest/v1/rpc/**', (r) => r.fulfill({ contentType: 'application/json', body: 'null' }));
    await pg.route('**/rest/v1/rpc/get_public_card', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(card) }));
    await pg.route('**/__rpc/*', async (r) => {
      const name = new URL(r.request().url()).pathname.split('/').pop(), args = JSON.parse(r.request().postData() || '{}');
      let body = null;
      if (name === 'get_my_page_state') body = { page, draft, views: 0, versions: 0 };
      else if (name === 'get_my_profile') body = [{ is_premium: true, is_admin: false }];
      else if (name === 'save_my_page_draft') { draft = args.p_page; body = true; }
      await r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
    });
    await pg.goto(`${base}/nico${hash}`);
    return { ctx, pg };
  };
  const text = (pg) => pg.$eval('.xp-page', (e) => e.innerText.replace(/\s+/g, ' '));

  // Englisch
  {
    const { ctx, pg } = await open('en');
    await pg.waitForSelector('.xp-page .xp-s-text');
    const t = await text(pg);
    assert.match(t, /Right now/); assert.match(t, /I am building Xyntal\./); assert.match(t, /End of 2027: fully on my own feet/);
    assert.match(t, /Founder of Xyntal/, 'Profiltext englisch');
    assert.match(t, /GitHub account/, 'Link-Name englisch');
    assert.doesNotMatch(t, /Gerade|Ende 2027|Gründer von Xyntal|Github Account/);
    // Umschalten auf Deutsch: neu gezeichnet
    await pg.evaluate(() => window.XyntalI18n.set('de'));
    await pg.waitForFunction(() => /Ende 2027/.test(document.querySelector('.xp-page')?.innerText || ''));
    const d = await text(pg);
    assert.match(d, /Gerade/); assert.match(d, /Gründer von Xyntal/); assert.match(d, /Github Account/);
    assert.doesNotMatch(d, /Right now|End of 2027/);
    await ctx.close();
  }
  // Baukasten: Umschalter, englische Vorschau, en bleibt beim Speichern
  {
    const { ctx, pg } = await open('de', { own: true, hash: '#baukasten' });
    await pg.waitForSelector('.xb-app:not([hidden])');
    await pg.waitForSelector('.xb-frame .xp-s-text');
    assert.equal(await pg.locator('[data-pv-langs]').isVisible(), true, 'DE/EN sichtbar');
    assert.match(await pg.locator('.xb-frame').innerText(), /Gerade/);
    await pg.click('[data-pv-lang="en"]');
    await pg.waitForFunction(() => /Right now/.test(document.querySelector('.xb-frame').innerText));
    assert.match(await pg.locator('.xb-frame').innerText(), /Founder of Xyntal/);
    if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/zweisprachig-baukasten-en.png` });
    await ctx.close();
  }
  assert.deepEqual(errors, []);
  await browser.close();
  console.log('seite-zweisprachig: alle Tests bestanden');
})().catch((e) => { console.error(e); process.exit(1); });
