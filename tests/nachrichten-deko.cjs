// Nachrichten-Deko im Website-Chat (public/pages/nachrichten.js, nico 09.12.): Trägt der Absender ein
// Nachrichten-Design (authorLook vom App-Server), liegt es um seine Blasen – bei eigenen und fremden Nachrichten,
// für jeden Betrachter. Ohne authorLook bleibt die Blase wie immer.
// Start: node tests/nachrichten-deko.cjs   (Server: python3 server.py auf Port 4173)   SHOTS=/pfad für Bilder
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { open } = require('./design-overlay.cjs');
const shots = process.env.SHOTS;
const UID = '00000000-0000-0000-0000-000000000001';

const MOND = { bubble: 'noir.mondsichel.nachricht' };
const at = (min) => new Date(Date.UTC(2026, 11, 9, 12, min)).toISOString();
const msg = (id, author, mine, body, min, look) => ({ id, conversationId: 'c1', authorId: author, author: author === 'me' ? 'Mia' : 'Nico', mine, kind: 'text', body, ts: at(min), reactions: [], attachments: [], ...(look ? { authorLook: look } : {}) });
const MESSAGES = [
  msg('m1', 'nico', false, 'Hey! Schau dir die neue Deko an.', 1, MOND),
  msg('m2', 'me', true, 'Sieht stark aus 🌙', 2, null),
  msg('m3', 'nico', false, 'Lange Nachricht, damit man sieht, wie die Deko mit mehreren Zeilen umgeht. Die Ecken bleiben gleich groß, die Kanten wachsen mit.', 9, MOND),
  msg('m4', 'me', true, 'Und meine eigene mit Deko', 10, { bubble: 'noir.dornenrose.nachricht' }),
];

async function chat(browser, width) {
  return open(browser, {
    width, height: 900, url: '/nachrichten?c=c1', wait: '.xc-msg',
    init: `localStorage.setItem('xyntal-app-session', JSON.stringify({ sb: '${UID}', userId: 'me', token: 't', expiresAt: '2099-01-01T00:00:00Z' }));`,
    beforeGoto: (pg) => pg.route('https://api.xyntal.de/**', (r) => {
      const u = new URL(r.request().url());
      let data = {};
      if (u.pathname === '/conversations') data = { conversations: [{ id: 'c1', kind: 'dm', partnerId: 'nico', title: 'Nico', lastMessage: 'Hey', lastAt: at(10), unread: 0, memberCount: 2, partnerPlate: 'noir.mondsichel.schild' }, { id: 'c2', kind: 'dm', partnerId: 'anna', title: 'Anna', lastSnippet: 'Bis morgen', updatedTs: at(5), unread: 2, memberCount: 2, partnerPlate: 'kol.jade.schild' }, { id: 'c3', kind: 'dm', partnerId: 'ben', title: 'Ben', lastSnippet: 'Ok', updatedTs: at(3), unread: 0, memberCount: 2 }] };
      else if (u.pathname === '/conversations/c1/messages') data = { messages: MESSAGES, hasMore: false, readers: [] };
      else if (u.pathname === '/users/nico') data = { profile: { id: 'nico', displayName: 'Nico' } };
      else if (u.pathname.startsWith('/realtime/poll')) return new Promise(() => {});
      r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ data }) });
    }),
  });
}

(async () => {
  const browser = await chromium.launch();
  let checks = 0;
  for (const width of [1440, 390]) {
    const { pg, errors, ctx } = await chat(browser, width);
    await pg.waitForFunction(() => document.querySelectorAll('.xc-bubble.cx-bubble').length === 3, null, { timeout: 15000 });
    const info = await pg.evaluate(() => [...document.querySelectorAll('.xc-msg')].map((m) => {
      const b = m.querySelector('.xc-bubble');
      const cs = getComputedStyle(b);
      return { id: m.dataset.msg, deco: b.classList.contains('cx-bubble'), mine: b.classList.contains('is-mine'), id2: b.querySelector('[data-cx-id]')?.dataset.cxId || b.querySelector('.cx-frame')?.dataset.cxId || '', bg: cs.backgroundColor, color: cs.color, w: b.offsetWidth, h: b.offsetHeight, padL: parseFloat(cs.paddingLeft) };
    }));
    const by = Object.fromEntries(info.map((i) => [i.id, i]));
    assert.equal(by.m1.deco, true, 'fremde Nachricht mit Deko');
    assert.equal(by.m2.deco, false, 'ohne authorLook keine Deko');
    assert.equal(by.m3.deco, true);
    assert.equal(by.m4.deco, true, 'eigene Nachricht mit Deko');
    assert.equal(by.m4.mine, true, 'eigene Deko gespiegelt');
    assert.equal(by.m1.mine, false);
    assert.equal(by.m1.bg, 'rgba(0, 0, 0, 0)', 'Blasenfläche tritt zurück');
    assert.notEqual(by.m2.bg, 'rgba(0, 0, 0, 0)', 'normale Blase behält ihre Fläche');
    assert.equal(by.m4.color, 'rgb(244, 243, 247)', 'heller Text auf der dunklen Deko-Fläche, auch bei eigenen');
    assert.ok(by.m1.padL > 20, 'Text rückt aus dem Motiv');
    assert.ok(by.m1.w >= 90 && by.m1.h >= 45, `Mindestgröße für das Motiv (${by.m1.w}×${by.m1.h})`);
    checks += 11;
    // Neu zeichnen (Live-Aktualisierung) lässt keine doppelten Ebenen zurück
    await pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    const layers = await pg.evaluate(() => document.querySelector('[data-msg="m1"] .xc-bubble').querySelectorAll('.cx-bubble-bg').length);
    assert.equal(layers, 1); checks++;
    if (shots) { await pg.waitForTimeout(2500); await pg.screenshot({ path: `${shots}/chat-deko-${width}.png` }); }
    // Namensschild des Partners: in der Liste und im Kopf (nico 09.12.), ohne Schild keins
    await pg.waitForFunction(() => document.querySelectorAll('.xc-item .cx-plate').length === 2, null, { timeout: 15000 });
    const plates = await pg.evaluate(() => ({
      list: [...document.querySelectorAll('.xc-item')].map((b) => b.querySelector('.cx-plate')?.dataset.cxId || ''),
      head: document.querySelector('.xc-head-main .cx-plate')?.dataset.cxId || '',
    }));
    assert.deepEqual(plates.list, ['noir.mondsichel.schild', 'kol.jade.schild', '']);
    if (width > 800) assert.equal(plates.head, 'noir.mondsichel.schild');
    checks += 2;
    assert.deepEqual(errors.filter((e) => !/api\.xyntal|realtime/.test(e)), []); checks++;
    await ctx.close();
  }
  await browser.close();
  console.log(`nachrichten-deko: ${checks} Prüfungen ok`);
})().catch((e) => { console.error(e); process.exit(1); });
