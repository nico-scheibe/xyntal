// Weihnachtsgeschenke je Konto (public/xmas-gifts.js, public/xmas-gift-banner.js): Zustände, Texte, Knöpfe.
// Nachgebildet: die vier Knöpfe aus xmas.js, window.XyntalXmas.openCard (fängt die Karten ab), der Supabase-Client
// aus account-menu.js (window.XyntalAccountClient). Aufruf: node tests/xmas-gifts.cjs
const fs = require('fs'), vm = require('vm'), assert = require('assert/strict');
const SRC = fs.readFileSync('public/xmas-gifts.js', 'utf8');
const BANNER = fs.readFileSync('public/xmas-gift-banner.js', 'utf8');
const NB = ' ';
const END = '2026-12-24T22:59:59+00:00';
const PAST = '2026-01-01T00:00:00+00:00';

class El {
  constructor(tag) { this.tagName = String(tag).toUpperCase(); this.children = []; this.attrs = {}; this.dataset = {}; this.style = {}; this.hidden = false; this.textContent = ''; this.className = ''; this.parentNode = null; this._cls = new Set(); const self = this; this.classList = { add: (c) => self._cls.add(c), remove: (c) => self._cls.delete(c), contains: (c) => self._cls.has(c), toggle: (c, on) => { if (on === undefined) on = !self._cls.has(c); if (on) self._cls.add(c); else self._cls.delete(c); return on; } }; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  removeAttribute(k) { delete this.attrs[k]; }
  append(...n) { for (const c of n) { c.parentNode = this; this.children.push(c); } }
  insertBefore(n, ref) { n.parentNode = this; const i = this.children.indexOf(ref); this.children.splice(i < 0 ? this.children.length : i, 0, n); }
}

// rpc: (fn, args) => Antwort { data, error, status } oder wirft; session: false = abgelaufen
function setup({ rpc, session = true, token = true, lang = 'de' } = {}) {
  const head = new El('head');
  const box = new El('div'); box.className = 'xmas-gifts';
  const btns = [0, 1, 2, 3].map((i) => { const b = new El('button'); b.dataset.giftIndex = String(i); b.classList.add('xmas-gift'); box.append(b); return b; });
  const cards = [], calls = [];
  const document = {
    documentElement: { lang }, head, readyState: 'complete',
    createElement: (t) => new El(t),
    querySelector: (s) => (s === '.xmas-gifts' ? box : null),
    querySelectorAll: (s) => (s === '.xmas-gift' ? btns : []),
    addEventListener() {},
  };
  const store = token ? { 'sb-db-auth-token': JSON.stringify({ user: { id: 'u1' } }) } : {};
  const client = {
    auth: { getSession: async () => ({ data: { session: session ? { user: { id: 'u1' } } : null }, error: null }) },
    rpc: async (fn, args) => { calls.push({ fn, args }); return rpc(fn, args); },
  };
  const ctx = {
    document, JSON, Date, Math, Number, String, Promise, Error, setTimeout, clearTimeout,
    localStorage: { getItem: (k) => (k in store ? store[k] : null) },
    matchMedia: () => ({ matches: true }),   // Bewegung reduzieren: keine Wartezeit vor der Karte
    XyntalAccountClient: async () => client,
    XyntalXmas: { openCard: (o) => { cards.push(o); return { close() {} }; } },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  return { ctx, btns, box, cards, calls, document, hint: () => box.children.find((c) => c.className === 'xmas-gifts__hint') };
}
const tick = () => new Promise((r) => setTimeout(r, 5));
const ok = (data) => ({ data, error: null, status: 200 });
const st = (state, extra = {}) => ({ state, gift: null, percent: null, claimed_at: null, ends_at: END, over: false, paid: false, ...extra });
const claimed = (gift, percent, extra = {}) => st('claimed', { gift, percent, claimed_at: '2026-12-05T10:00:00+00:00', ...extra });

(async () => {
  const code = (s) => s.replace(/^\s*\/\/.*$/gm, '');   // ohne Kommentarzeilen
  assert(!/innerHTML|insertAdjacentHTML|outerHTML/.test(code(SRC) + code(BANNER)), 'kein innerHTML');
  assert(!/service_role|sb_secret/.test(SRC + BANNER), 'kein geheimer Schlüssel');

  // 1) Nicht angemeldet: Anmelde-Karte, keine Abfrage, Hinweis und Beschriftung
  {
    const t = setup({ token: false, rpc: () => { throw new Error('darf nicht'); } });
    await tick();
    assert.equal(t.calls.length, 0);
    assert.equal(t.hint().textContent, 'Ein Geschenk pro Konto');
    assert.equal(t.hint().hidden, false);
    assert.equal(t.btns[0].getAttribute('aria-label'), 'Geschenk 1 öffnen');
    assert.equal(t.btns[3].getAttribute('aria-label'), 'Geschenk 4 öffnen');
    t.btns[1].classList.add('is-open');
    await t.ctx.XyntalXmasGifts.open(1, t.btns[1]);
    assert.equal(t.btns[1].classList.contains('is-open'), false, 'Deckel bleibt zu');
    assert.equal(t.cards.length, 1);
    assert.equal(t.cards[0].title, 'Melde dich an, um dein Geschenk zu öffnen');
    assert.equal(t.cards[0].text, 'Mit deinem Xyntal-Konto kannst du ein Geschenk öffnen. Dahinter steckt ein Rabatt auf dein neues Abo.');
    assert.equal(t.cards[0].ctaHref, '/login?next=index');
    assert.equal(t.cards[0].ctaLabel, 'Anmelden');
    assert.equal(t.cards[0].returnFocus, t.btns[1]);
  }

  // 2) Öffnen, dann erneuter Klick auf eigenes und fremdes Geschenk
  {
    let n = 0;
    const t = setup({ rpc: (fn, args) => (fn === 'get_my_xmas_gift' ? ok(st('open')) : (n++, ok(claimed(args.p_gift, 15)))) });
    await tick();
    assert.deepEqual(t.calls.map((c) => c.fn), ['get_my_xmas_gift']);
    const p = t.ctx.XyntalXmasGifts.open(2, t.btns[2]);
    assert.equal(t.btns[2].getAttribute('aria-busy'), 'true');
    assert(t.btns[2].classList.contains('is-busy'), 'wackelt');
    await t.ctx.XyntalXmasGifts.open(0, t.btns[0]);   // Klick während des Öffnens: nichts
    await p;
    assert.equal(n, 1, 'genau ein claim');
    assert.equal(JSON.stringify(t.calls[1]), JSON.stringify({ fn: 'claim_xmas_gift', args: { p_gift: 2 } }));
    assert.equal(t.btns[2].getAttribute('aria-busy'), null);
    assert.equal(t.btns[2].classList.contains('is-busy'), false);
    assert.equal(t.cards.length, 1);
    assert.equal(t.cards[0].title, `Frohe Weihnachten! Du hast 15${NB}% gewonnen`);
    assert.equal(t.cards[0].text, `Du sparst 15${NB}% in den ersten 3 Monaten eines neuen Monatsabos. Der Rabatt wird an der Kasse automatisch abgezogen, du brauchst keinen Code. Danach gilt der normale Preis. Gültig bis 24.12., 23:59 Uhr. Gilt für dein erstes Xyntal-Abo.`);
    assert.equal(t.cards[0].ctaHref, '/preise');
    assert.equal(t.cards[0].ctaLabel, 'Tarife ansehen');
    assert(t.btns[2].classList.contains('is-mine'));
    assert(!t.btns[2].classList.contains('is-other'));
    assert(t.btns[0].classList.contains('is-other') && t.btns[1].classList.contains('is-other') && t.btns[3].classList.contains('is-other'));
    assert.equal(t.btns[2].getAttribute('aria-label'), `Dein Geschenk: 15${NB}% Rabatt`);
    assert.equal(t.btns[0].getAttribute('aria-label'), 'Geschenk 1, du hast schon ein Geschenk geöffnet');
    assert.equal(t.hint().hidden, true);

    await t.ctx.XyntalXmasGifts.open(0, t.btns[0]);
    assert.equal(t.calls.length, 2, 'kein weiterer Aufruf');
    assert.equal(t.cards[1].title, `Dein Geschenk: 15${NB}% Rabatt`);
    assert(t.cards[1].text.startsWith('Jedes Konto kann ein Geschenk öffnen. Du sparst 15'));
    await t.ctx.XyntalXmasGifts.open(2, t.btns[2]);
    assert(t.cards[2].text.startsWith('Du sparst 15'));
  }

  // 3) Schon geöffnet (Antwort beim Laden), anderes Geschenk geklickt
  {
    const t = setup({ rpc: () => ok(claimed(3, 25)) });
    await tick();
    assert(t.btns[3].classList.contains('is-mine'));
    assert.equal(t.hint().hidden, true);
    await t.ctx.XyntalXmasGifts.open(1, t.btns[1]);
    assert.equal(t.calls.length, 1);
    assert.equal(t.cards[0].title, `Dein Geschenk: 25${NB}% Rabatt`);
  }

  // 4) Zahlend, unbestätigt, gesperrt: eigene Karte, kein Öffnen
  for (const [state, title] of [['paid', 'Du bist schon dabei!'], ['unconfirmed', 'Bestätige zuerst deine E-Mail'], ['banned', 'Nicht verfügbar']]) {
    const t = setup({ rpc: () => ok(st(state, { paid: state === 'paid' })) });
    await tick();
    await t.ctx.XyntalXmasGifts.open(0, t.btns[0]);
    assert.equal(t.calls.length, 1, state + ': kein claim');
    assert.equal(t.cards[0].title, title);
    if (state === 'paid') {
      assert.equal(t.cards[0].text, 'Der Geschenk-Rabatt gilt nur für neue Abos. Danke, dass du Xyntal unterstützt, frohe Weihnachten!');
      assert.equal(t.hint().hidden, true);
    }
    assert.equal(t.btns[0].classList.contains('is-mine'), false);
  }

  // 5) Netzfehler beim Öffnen (Abfrage beim Laden auch gescheitert)
  {
    const t = setup({ rpc: () => { throw new TypeError('Failed to fetch'); } });
    await tick();
    await t.ctx.XyntalXmasGifts.open(0, t.btns[0]);
    assert.equal(t.cards[0].title, 'Das hat nicht geklappt');
    assert.equal(t.cards[0].text, 'Wir erreichen den Server gerade nicht. Versuch es gleich noch mal.');
    assert.equal(t.btns[0].classList.contains('is-mine'), false);
    assert.equal(t.btns[0].getAttribute('aria-busy'), null);
  }
  // Fehlerantwort des Servers zählt wie Netzfehler
  {
    const t = setup({ rpc: (fn) => (fn === 'get_my_xmas_gift' ? ok(st('open')) : { data: null, error: { code: '500', message: 'x' }, status: 500 }) });
    await tick();
    await t.ctx.XyntalXmasGifts.open(0, t.btns[0]);
    assert.equal(t.cards[0].title, 'Das hat nicht geklappt');
  }

  // Fehler beim Öffnen, Nachladen zeigt: doch geöffnet → „Dein Geschenk“, nicht „gewonnen“
  {
    let gets = 0;
    const t = setup({ rpc: (fn) => (fn === 'get_my_xmas_gift' ? (gets++ === 0 ? ok(st('open')) : ok(claimed(1, 20))) : (() => { throw new Error('Zeitüberschreitung'); })()) });
    await tick();
    await t.ctx.XyntalXmasGifts.open(1, t.btns[1]);
    assert.deepEqual(t.calls.map((c) => c.fn), ['get_my_xmas_gift', 'claim_xmas_gift', 'get_my_xmas_gift']);
    assert.equal(t.cards[0].title, `Dein Geschenk: 20${NB}% Rabatt`);
    assert(t.btns[1].classList.contains('is-mine'));
  }
  // Fehler beim Öffnen, Nachladen scheitert auch → neutrale Meldung
  {
    const t = setup({ rpc: (fn, a) => { if (t && t.calls.length > 1) throw new Error('weg'); return fn === 'get_my_xmas_gift' ? ok(st('open')) : { data: null, error: { code: '500' }, status: 500 }; } });
    await tick();
    await t.ctx.XyntalXmasGifts.open(0, t.btns[0]);
    assert.equal(t.cards[0].text, 'Wir erreichen den Server gerade nicht. Versuch es gleich noch mal.');
  }
  // Laden beim Start gescheitert, beim Klick schon geöffnet → kein claim, „Dein Geschenk“
  {
    let gets = 0;
    const t = setup({ rpc: (fn) => { if (fn !== 'get_my_xmas_gift') throw new Error('kein claim erwartet'); if (gets++ === 0) throw new Error('offline'); return ok(claimed(2, 10)); } });
    await tick();
    await t.ctx.XyntalXmasGifts.open(2, t.btns[2]);
    assert.deepEqual(t.calls.map((c) => c.fn), ['get_my_xmas_gift', 'get_my_xmas_gift']);
    assert.equal(t.cards[0].title, `Dein Geschenk: 10${NB}% Rabatt`);
  }
  // Sofort sichtbar: wackelt schon, während der Zustand noch lädt
  {
    let release;
    const gate = new Promise((r) => { release = r; });
    const t = setup({ rpc: async (fn, a) => { if (fn === 'get_my_xmas_gift') { await gate; return ok(st('open')); } return ok(claimed(a.p_gift, 25)); } });
    const p = t.ctx.XyntalXmasGifts.open(3, t.btns[3]);
    assert.equal(t.btns[3].getAttribute('aria-busy'), 'true');
    assert(t.btns[3].classList.contains('is-busy'));
    release();
    await p;
    assert.equal(t.btns[3].getAttribute('aria-busy'), null);
    assert.equal(t.cards[0].title, `Frohe Weihnachten! Du hast 25${NB}% gewonnen`);
  }
  // Geöffnet und inzwischen bezahlt (auch nach Ablauf): Dank, kein „wird abgezogen“, kein „abgelaufen“
  for (const extra of [{ paid: true }, { paid: true, over: true, ends_at: PAST }]) {
    const t = setup({ rpc: () => ok(claimed(0, 15, extra)) });
    await tick();
    await t.ctx.XyntalXmasGifts.open(0, t.btns[0]);
    assert.equal(t.cards[0].title, `Dein Geschenk: 15${NB}% Rabatt`);
    assert.equal(t.cards[0].text, 'Danke, dass du Xyntal unterstützt! Der Weihnachtsrabatt gilt nur für neue Abos.');
    await t.ctx.XyntalXmasGifts.open(1, t.btns[1]);
    assert.equal(t.cards[1].text, 'Jedes Konto kann ein Geschenk öffnen. Danke, dass du Xyntal unterstützt! Der Weihnachtsrabatt gilt nur für neue Abos.');
  }
  {
    const t = setup({ lang: 'en', rpc: () => ok(claimed(0, 15, { paid: true })) });
    await tick();
    await t.ctx.XyntalXmasGifts.open(0, t.btns[0]);
    assert.equal(t.cards[0].text, 'Thanks for supporting Xyntal! The Christmas discount applies to new subscriptions only.');
  }

  // 6) Sitzung abgelaufen: keine Sitzung mehr bzw. 401 vom Server
  {
    const t = setup({ session: false, rpc: () => { throw new Error('darf nicht'); } });
    await tick();
    await t.ctx.XyntalXmasGifts.open(0, t.btns[0]);
    assert.equal(t.calls.length, 0);
    assert.equal(t.cards[0].title, 'Bitte melde dich neu an');
    assert.equal(t.cards[0].text, 'Deine Sitzung ist abgelaufen. Dein Geschenk ist noch zu.');
    assert.equal(t.cards[0].ctaHref, '/login?next=index');
  }
  {
    const t = setup({ rpc: (fn) => (fn === 'get_my_xmas_gift' ? ok(st('open')) : { data: null, error: { code: 'PGRST301', message: 'JWT expired' }, status: 401 }) });
    await tick();
    await t.ctx.XyntalXmasGifts.open(0, t.btns[0]);
    assert.equal(t.cards[0].title, 'Bitte melde dich neu an');
  }

  // 7) Aktion vorbei: ohne und mit Geschenk
  {
    const t = setup({ rpc: () => ok(st('over', { over: true, ends_at: PAST })) });
    await tick();
    assert.equal(t.btns[1].getAttribute('aria-label'), 'Geschenk 2, Aktion beendet');
    assert.equal(t.hint().hidden, true);
    await t.ctx.XyntalXmasGifts.open(1, t.btns[1]);
    assert.equal(t.calls.length, 1);
    assert.equal(t.cards[0].title, 'Frohe Feiertage');
    assert.equal(t.cards[0].text, 'Die Aktion ist vorbei – danke fürs Vorbeischauen und frohe Feiertage!');
  }
  {
    const t = setup({ rpc: () => ok(claimed(0, 20, { over: true, ends_at: PAST })) });
    await tick();
    await t.ctx.XyntalXmasGifts.open(0, t.btns[0]);
    assert.equal(t.cards[0].title, 'Danke fürs Mitmachen');
    assert.equal(t.cards[0].text, `Dein Rabatt von 20${NB}% ist am 24.12. abgelaufen. Frohe Feiertage!`);
  }

  // 8) Englisch
  {
    const t = setup({ lang: 'en', rpc: (fn, a) => (fn === 'get_my_xmas_gift' ? ok(st('open')) : ok(claimed(a.p_gift, 10))) });
    await tick();
    assert.equal(t.btns[0].getAttribute('aria-label'), 'Open gift 1');
    assert.equal(t.hint().textContent, 'One gift per account');
    await t.ctx.XyntalXmasGifts.open(0, t.btns[0]);
    assert.equal(t.cards[0].title, `Merry Christmas! You won 10${NB}%`);
    assert.equal(t.cards[0].text, `You save 10${NB}% on the first 3 months of a new monthly subscription. It's taken off automatically at checkout, no code needed. After that, the regular price applies. Valid until Dec 24, 11:59 pm (CET). Valid for your first Xyntal subscription.`);
    assert.equal(t.cards[0].ctaHref, '/en/preise');
    assert.equal(t.cards[0].ctaLabel, 'See plans');
    assert.equal(t.btns[0].getAttribute('aria-label'), `Your gift: 10${NB}% off`);
    await t.ctx.XyntalXmasGifts.open(1, t.btns[1]);
    assert.equal(t.cards[1].title, `Your gift: 10${NB}% off`);
    assert(t.cards[1].text.startsWith('Each account can open one gift. You save 10'));
  }

  // 9) Unsinnige Serverantwort wird nicht angezeigt
  {
    const t = setup({ rpc: (fn) => (fn === 'get_my_xmas_gift' ? ok(st('open')) : ok(claimed(1, '<img src=x onerror=alert(1)>'))) });
    await tick();
    await t.ctx.XyntalXmasGifts.open(1, t.btns[1]);
    assert.equal(t.cards[0].title, 'Das hat nicht geklappt');
    assert(!t.cards.some((c) => `${c.title} ${c.text}`.includes('<img')));
  }

  // 10) Hinweis auf /preise und /tarif
  async function banner(data, page) {
    const head = new El('header'), section = new El('section'), billing = new El('div');
    section.append(billing);
    const calls = [];
    const document = {
      documentElement: { lang: 'de' }, readyState: 'complete', createElement: (t) => new El(t), addEventListener() {},
      querySelector: (s) => (page === 'preise' && s === '#tarife .xs-head' ? head : null),
      getElementById: (id) => (page === 'tarif' && id === 'billing' ? billing : null),
    };
    const client = { auth: { getSession: async () => ({ data: { session: {} } }) }, rpc: async (fn) => { calls.push(fn); return ok(data); } };
    const ctx = { document, JSON, Date, Number, String, Promise, Error, localStorage: { getItem: () => JSON.stringify({ user: { id: 'u' } }) }, XyntalAccountClient: async () => client };
    ctx.window = ctx;
    vm.createContext(ctx);
    vm.runInContext(BANNER, ctx);
    await tick();
    return { calls, head, section };
  }
  if (Date.now() <= Date.parse(END)) {
    const a = await banner(claimed(1, 20), 'preise');
    assert.deepEqual(a.calls, ['get_my_xmas_gift']);
    assert.equal(a.head.children.length, 1);
    assert.equal(a.head.children[0].children[0].textContent, `Dein Weihnachtsgeschenk: 20${NB}% Rabatt auf die ersten 3 Monate eines Monatsabos. Wird an der Kasse automatisch abgezogen, gültig bis 24.12., 23:59 Uhr. Gilt für dein erstes Xyntal-Abo.`);
    assert.match(a.head.children[0].className, /xs-note/);
    const b = await banner(claimed(1, 20), 'tarif');
    assert.equal(b.section.children.length, 2);
    assert.match(b.section.children[0].className, /xm-status/);
    for (const d of [claimed(1, 20, { paid: true }), claimed(1, 20, { over: true }), st('open'), st('paid', { paid: true }), claimed(1, 99)]) {
      const c = await banner(d, 'preise');
      assert.equal(c.head.children.length, 0, 'kein Hinweis für ' + JSON.stringify(d));
    }
  } else {
    console.log('Hinweis-Test übersprungen: Aktion vorbei');
  }

  console.log('xmas-gifts ok');
})().catch((e) => { console.error(e); process.exit(1); });
