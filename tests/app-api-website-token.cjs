// X-Website-Token (public/app-api.js, public/pages/tarif.js): Nur der Abo-Checkout schickt zusätzlich
// das Supabase-Access-Token mit – auch beim zweiten Versuch nach 401 –, sonst kein Aufruf.
// Ohne gültiges Token fehlt der Header, der Aufruf läuft trotzdem. Aufruf: node tests/app-api-website-token.cjs
const fs = require('fs'), vm = require('vm'), assert = require('assert/strict');
const SRC = fs.readFileSync('public/app-api.js', 'utf8');
const TARIF = fs.readFileSync('public/pages/tarif.js', 'utf8');

function setup({ expired = false, unauthOnce = false } = {}) {
  const future = new Date(Date.now() + 3600e3).toISOString();
  const store = {
    'xyntal-app-session': JSON.stringify({ sb: 'u1', userId: 'a1', token: 'app-old', expiresAt: future }),
    'sb-db-auth-token': JSON.stringify({ user: { id: 'u1' }, access_token: 'sb-access', expires_at: Math.floor(Date.now() / 1000) + (expired ? -10 : 3600) }),
  };
  const calls = [];
  let failNext = unauthOnce;
  const fetch = async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith('/auth/supabase')) return reply(200, { data: { user: { id: 'a1' }, token: 'app-new', expiresAt: future } });
    if (failNext) { failNext = false; return reply(401, { error: { code: 'UNAUTHENTICATED', message: 'x' } }); }
    return reply(200, { data: { url: 'https://checkout.stripe.com/x' } });
  };
  const reply = (status, json) => ({ ok: status < 400, status, json: async () => json, headers: { get: () => null } });
  const ctx = {
    window: { XYNTAL_CONFIG: { appApiUrl: 'https://api.example.test', supabaseUrl: 'https://db.xyntal.de' } },
    document: { documentElement: { lang: 'de' } },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } },
    fetch, JSON, Date, Math, Number, String, Promise, Error, URL, Object,
  };
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  return { X: ctx.window.XyntalApp, calls };
}
const hdr = (c) => c.init.headers['x-website-token'];

(async () => {
  // Mit Option: Header mit dem Supabase-Token, nur an den konfigurierten API-Host
  {
    const { X, calls } = setup();
    await X.api('POST', '/billing/checkout', { plan: 'plus' }, { websiteToken: true });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://api.example.test/billing/checkout');
    assert.equal(hdr(calls[0]), 'sb-access');
    assert.equal(calls[0].init.headers.authorization, 'Bearer app-old');
  }
  // Ohne Option: kein Header
  {
    const { X, calls } = setup();
    await X.api('POST', '/billing/credits/checkout', { cents: 500 });
    await X.api('GET', '/billing', undefined, { silent: true });
    assert.equal(calls.length, 2);
    for (const c of calls) assert.equal(hdr(c), undefined);
  }
  // Abgelaufenes Token (App-Sitzung gilt noch): Header weglassen, Aufruf läuft
  for (const opts of [{ expired: true }]) {
    const { X, calls } = setup(opts);
    const r = await X.api('POST', '/billing/checkout', { plan: 'plus' }, { websiteToken: true });
    assert.equal(r.url, 'https://checkout.stripe.com/x');
    assert.equal(hdr(calls[0]), undefined);
  }
  // Retry nach 401: neuer Tausch (ohne Header), zweiter Checkout-Versuch wieder mit Header
  {
    const { X, calls } = setup({ unauthOnce: true });
    await X.api('POST', '/billing/checkout', { plan: 'plus' }, { websiteToken: true });
    assert.deepEqual(calls.map((c) => c.url.replace('https://api.example.test', '')), ['/billing/checkout', '/auth/supabase', '/billing/checkout']);
    assert.equal(hdr(calls[0]), 'sb-access');
    assert.equal(hdr(calls[1]), undefined);
    assert.equal(hdr(calls[2]), 'sb-access');
    assert.equal(calls[2].init.headers.authorization, 'Bearer app-new');
  }
  // tarif.js: nur die beiden Abo-Checkouts mit websiteToken, Credits und Portal ohne
  {
    const lines = TARIF.split('\n').filter((l) => /\bgo\("/.test(l));
    const withToken = lines.filter((l) => l.includes('websiteToken: true'));
    assert.equal(withToken.length, 2);
    for (const l of withToken) assert.match(l, /go\("\/billing\/checkout"/);
    for (const l of lines.filter((l) => !l.includes('websiteToken'))) assert.doesNotMatch(l, /go\("\/billing\/checkout"/);
    assert.equal((TARIF.match(/websiteToken/g) || []).length, 3); // zwei Aufrufe + Kommentar in go()
  }
  console.log('app-api-website-token: ok');
})().catch((e) => { console.error(e); process.exit(1); });
