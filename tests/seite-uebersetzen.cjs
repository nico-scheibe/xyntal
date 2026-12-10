// Live-Übersetzung der Profilseite (u.js translationFor/trNote, profile-kit.js translatePage/translateCard):
// Besucher sehen Abschnitte, Profiltexte und Link-Namen in ihrer Sprache, mit Hinweis „Automatisch übersetzt“
// und Knopf „Original anzeigen“. Kommt die Übersetzung spät, wird neu gezeichnet. Links bleiben unberührt.
// Start: PORT=4173 node tests/seite-uebersetzen.cjs   (Server: python3 server.py)
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = `http://localhost:${process.env.PORT || 4173}`;
const LINK = '11111111-1111-1111-1111-111111111111';
const page = { v: 2, theme: { preset: 'xyntal' }, sections: [
  { id: 'hero0001', type: 'hero', variant: 'split', props: { facts: false, cta: false } },
  { id: 'text0001', type: 'text', variant: 'plain', props: { title: 'Gerade', text: 'Ich baue Xyntal.' } },
  { id: 'links001', type: 'links', variant: 'list', props: { title: 'Links' } },
] };
const card = { handle: 'nico', name: 'Nico', role: 'Entwicklung', user_id: '00000000-0000-0000-0000-000000000001', design: {}, page,
  links: [{ id: LINK, title: 'Mein GitHub', url: 'https://github.com/nico' }], profile: { headline: 'Gründer von Xyntal' } };
const MAP = { Gerade: 'Right now', 'Ich baue Xyntal.': 'I am building Xyntal.', 'Gründer von Xyntal': 'Founder of Xyntal', 'Mein GitHub': 'My GitHub', 'https://github.com/nico': 'BAD' };

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const open = async (lang, delay = 0) => {
    const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 } });
    await ctx.addInitScript((l) => { try { localStorage.setItem('xyntal-lang', l); } catch { /* */ } }, lang);
    const pg = await ctx.newPage();
    pg.on('pageerror', (e) => errors.push(e.message));
    const asked = [];
    await pg.route('**/rest/v1/rpc/**', (r) => r.fulfill({ contentType: 'application/json', body: 'null' }));
    await pg.route('**/rest/v1/rpc/get_public_card', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(card) }));
    await pg.route('**/public/page/nico/translation*', async (r) => {
      const l = new URL(r.request().url()).searchParams.get('lang');
      asked.push(l);
      if (delay) await new Promise((res) => setTimeout(res, delay));
      await r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ data: { lang: l, texts: l === 'en' ? MAP : {}, complete: true }, error: null }) });
    });
    await pg.route('**/public/page/nico', (r) => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"data":null,"error":null}' }));
    await pg.goto(`${base}/nico`);
    return { ctx, pg, asked };
  };
  const text = (pg) => pg.$eval('.xp-page', (e) => e.innerText.replace(/\s+/g, ' '));

  {
    const { ctx, pg, asked } = await open('en');
    await pg.waitForSelector('.xp-page .xp-s-text');
    const t = await text(pg);
    assert.match(t, /Right now/); assert.match(t, /I am building Xyntal\./); assert.match(t, /Founder of Xyntal/); assert.match(t, /My GitHub/);
    assert.doesNotMatch(t, /Gerade|Gründer/);
    assert.equal(await pg.locator('a[href="https://github.com/nico"]').count() > 0, true, 'Link-Ziel unverändert');
    assert.deepEqual(asked, ['en']);
    assert.match(await pg.locator('.pf-tr').innerText(), /Automatically translated/);
    if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/uebersetzt-en.png`, fullPage: true });
    await pg.click('[data-tr-toggle]');
    await pg.waitForFunction(() => /Gerade/.test(document.querySelector('.xp-page').innerText));
    assert.match(await pg.locator('.pf-tr').innerText(), /Show translation/);
    await pg.click('[data-tr-toggle]');
    await pg.waitForFunction(() => /Right now/.test(document.querySelector('.xp-page').innerText));
    await ctx.close();
  }
  // Deutsch: nichts zu übersetzen, kein Hinweis
  {
    const { ctx, pg } = await open('de');
    await pg.waitForSelector('.xp-page .xp-s-text');
    assert.match(await text(pg), /Gerade/);
    assert.equal(await pg.locator('.pf-tr').count(), 0);
    await ctx.close();
  }
  // Späte Übersetzung: erst Original, dann neu gezeichnet
  {
    const { ctx, pg } = await open('en', 3000);
    await pg.waitForSelector('.xp-page .xp-s-text');
    assert.match(await text(pg), /Gerade/);
    await pg.waitForFunction(() => /Right now/.test(document.querySelector('.xp-page')?.innerText || ''), null, { timeout: 8000 });
    await ctx.close();
  }
  assert.deepEqual(errors, []);
  await browser.close();
  console.log('seite-uebersetzen: alle Tests bestanden');
})().catch((e) => { console.error(e); process.exit(1); });
