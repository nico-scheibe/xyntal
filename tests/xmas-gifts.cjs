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
  has(c) { return this._cls.has(c) || String(this.className).split(/\s+/).includes(c); }
  // nur „.klasse“ bzw. „.a .b“ (letzte Klasse zählt, irgendwo darunter)
  querySelector(sel) { const c = sel.trim().split(/\s+/).pop().replace(/^\./, ''); for (const k of this.children) { if (k.has && k.has(c)) return k; const f = k.querySelector && k.querySelector(sel); if (f) return f; } return null; }
  remove() { if (this.parentNode) { const a = this.parentNode.children; a.splice(a.indexOf(this), 1); this.parentNode = null; } }
  addEventListener(type, fn) { (this.on = this.on || {})[type] = fn; }
  cloneNode() { const n = new El(this.tagName); n.className = this.className; return n; }
  focus() { this.focused = true; }
  scrollIntoView(o) { this.scrolled = o; }
}

// rpc: (fn, args) => Antwort { data, error, status } oder wirft; session: false = abgelaufen
function setup({ rpc, session = true, token = true, lang = 'de', still = true } = {}) {
  const head = new El('head');
  // p.hero__tag wie in index.html: Beta-Text und die Karte für Abgemeldete (mit Geschenk-Symbol)
  const tag = new El('p'); tag.className = 'mono label hero__tag';
  const beta = new El('span'); beta.className = 'hero__beta'; beta.textContent = 'Beta · App für Mac und Windows';
  const out = new El('a'); out.className = 'xg-hint xg-hint--out'; out.setAttribute('href', '/login?next=index#registrieren');
  const icon = new El('svg'); icon.className = 'xg-hint__icon'; out.append(icon);
  tag.append(beta, out);
  const html = { lang, _cls: new Set(['js', 'xmas-hero', 'xmas-gift-on']) };
  html.classList = { add: (c) => html._cls.add(c), remove: (c) => html._cls.delete(c), contains: (c) => html._cls.has(c) };
  const listeners = {};
  const box = new El('div'); box.className = 'xmas-gifts';
  const btns = [0, 1, 2, 3].map((i) => { const b = new El('button'); b.dataset.giftIndex = String(i); b.classList.add('xmas-gift'); box.append(b); return b; });
  const cards = [], calls = [];
  const document = {
    documentElement: html, head, readyState: 'complete',
    createElement: (t) => new El(t),
    createTextNode: (t) => { const n = new El('#text'); n.textContent = t; return n; },
    querySelector: (s) => (s === '.xmas-gifts' ? box : s === '.hero__tag' ? tag : null),
    querySelectorAll: (s) => (s === '.xmas-gift' ? btns : []),
    addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); },
  };
  // Sprachwechsel wie i18n.js: lang-Attribut setzen, dann Ereignis xyntal:lang
  const setLang = (l) => { html.lang = l; (listeners['xyntal:lang'] || []).forEach((fn) => fn({ detail: { lang: l } })); };
  const store = token ? { 'sb-db-auth-token': JSON.stringify({ user: { id: 'u1' } }) } : {};
  const client = {
    auth: { getSession: async () => ({ data: { session: session ? { user: { id: 'u1' } } : null }, error: null }) },
    rpc: async (fn, args) => { calls.push({ fn, args }); return rpc(fn, args); },
  };
  const ctx = {
    document, JSON, Date, Math, Number, String, Promise, Error, setTimeout, clearTimeout,
    localStorage: { getItem: (k) => (k in store ? store[k] : null) },
    matchMedia: () => ({ matches: still }),   // Standard: Bewegung reduzieren (keine Wartezeit vor der Karte)
    XyntalAccountClient: async () => client,
    XyntalXmas: { openCard: (o) => { cards.push(o); return { close() {} }; } },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  // Hinweis oben im Hero: null = Beta-Text (keine eigene Karte)
  const hero = () => {
    const el = tag.children.find((c) => c.has('xg-hint--in'));
    if (!tag.has('is-xg')) { assert.equal(el, undefined, 'Karte ohne is-xg'); return null; }
    return { el, tag: el.tagName, href: el.getAttribute('href'), t: el.querySelector('.xg-hint__t').textContent, s: el.querySelector('.xg-hint__s').textContent,
      arrow: !!el.querySelector('.xg-hint__arr'), icon: !!el.querySelector('.xg-hint__icon'), fade: el.has('is-fade'), noI18n: el.getAttribute('data-no-i18n') === '' };
  };
  return { ctx, btns, box, cards, calls, document, html, tag, out, hero, setLang, hint: () => box.children.find((c) => c.className === 'xmas-gifts__hint') };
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
    assert.equal(t.cards[0].ctaHref, '/login?next=weihnachten');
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
    assert.equal(t.cards[0].ctaHref, '/login?next=weihnachten');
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

  // 8b) Englisch und abgemeldet: Anmelden führt zurück auf /en (pages/login.js löst next=en auf)
  {
    const t = setup({ lang: 'en', token: false, rpc: () => { throw new Error('darf nicht'); } });
    await tick();
    await t.ctx.XyntalXmasGifts.open(0, t.btns[0]);
    assert.equal(t.cards[0].title, 'Log in to open your gift');
    assert.equal(t.cards[0].ctaHref, '/login?next=weihnachten');
    assert.equal(t.cards[0].ctaLabel, 'Log in');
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

  // 11) Hinweis oben im Hero (p.hero__tag): Zustände, Texte, Ziele, Sprachwechsel
  {
    // Abgemeldet: keine Abfrage, keine eigene Karte – die Karte steht in index.html (unten geprüft)
    const t = setup({ token: false, rpc: () => { throw new Error('darf nicht'); } });
    await tick();
    assert.equal(t.hero(), null);
    assert.equal(t.calls.length, 0);
    assert(t.html.classList.contains('xmas-gift-on'), 'Mindesthöhe bleibt während der Aktion');
  }
  {
    // open: zu den Geschenken, Fokus aufs erste, kein Öffnen; Einblenden nur ohne reduzierte Bewegung
    let n = 0;
    const t = setup({ still: false, rpc: (fn, a) => (fn === 'get_my_xmas_gift' ? ok(st('open')) : (n++, ok(claimed(a.p_gift, 20)))) });
    assert.equal(t.hero(), null, 'erst Beta-Text, solange der Zustand lädt');
    await tick();
    const h = t.hero();
    assert.equal(h.tag, 'A');
    assert.equal(h.href, '#geschenke');
    assert.equal(t.box.id, 'geschenke');
    assert.equal(h.t, 'Öffne dein Weihnachtsgeschenk');
    assert.equal(h.s, `10 bis 25${NB}% auf dein erstes Abo, bis 24.12.`);
    assert(h.arrow && h.icon && h.noI18n && h.fade);
    let prevented = false;
    h.el.on.click({ preventDefault: () => { prevented = true; } });
    assert(prevented, 'kein Sprung über den Anker');
    assert(t.btns[0].focused, 'Fokus aufs erste Geschenk');
    assert.equal(t.box.scrolled.behavior, 'smooth');
    assert(t.btns.every((b) => b.classList.contains('is-shine')), 'Geschenke glänzen');
    assert.equal(n, 0, 'Klick öffnet nichts');
    assert.equal(t.cards.length, 0);
    // Geschenk auf der Seite geöffnet → still auf claimed, derselbe Link (Fokus bleibt)
    await t.ctx.XyntalXmasGifts.open(1, t.btns[1]);
    const c = t.hero();
    assert.equal(c.el, h.el, 'dasselbe Element');
    assert.equal(c.href, '/tarif');
    assert.equal(c.t, `Dein Geschenk: 20${NB}% Rabatt`);
    assert.equal(c.s, 'Auf die ersten 3 Monate, gilt bis 24.12. Tarif wählen');
    assert.equal(c.el.getAttribute('aria-live'), null);
    let nav = true;
    c.el.on.click({ preventDefault: () => { nav = false; } });
    assert(nav, 'claimed: Link führt zu /tarif');
    // Sprachwechsel: sofort englisch
    t.setLang('en');
    assert.equal(t.hero().t, `Your gift: 20${NB}% off`);
    assert.equal(t.hero().s, 'On the first 3 months, valid until Dec 24. Choose a plan');
    assert.equal(t.hero().href, '/tarif');
  }
  {
    // Bewegung reduzieren: kein Einblenden, Sprung ohne Animation, kein Glanz
    const t = setup({ rpc: () => ok(st('open')) });
    await tick();
    assert.equal(t.hero().fade, false);
    t.hero().el.on.click({ preventDefault() {} });
    assert.equal(t.box.scrolled.behavior, 'auto');
    assert(t.btns[0].focused);
    assert(!t.btns.some((b) => b.classList.contains('is-shine')));
    t.setLang('en');
    assert.equal(t.hero().t, 'Open your Christmas gift');
    assert.equal(t.hero().s, `10 to 25${NB}% off your first subscription, until Dec 24`);
    t.setLang('de');
    assert.equal(t.hero().t, 'Öffne dein Weihnachtsgeschenk');
  }
  {
    // unconfirmed: kein Link, kein Pfeil
    const t = setup({ rpc: () => ok(st('unconfirmed')) });
    await tick();
    const h = t.hero();
    assert.equal(h.tag, 'SPAN');
    assert.equal(h.href, null);
    assert.equal(h.arrow, false);
    assert.equal(h.el.on, undefined, 'nicht interaktiv');
    assert.equal(h.t, 'Bestätige deine E-Mail, dann öffne dein Geschenk');
    assert.equal(h.s, 'Den Link haben wir dir per Mail geschickt.');
    t.setLang('en');
    assert.equal(t.hero().t, 'Confirm your email, then open your gift');
    assert.equal(t.hero().s, "We've sent you the link by email.");
  }
  {
    // claimed (beim Laden), Prozent und /tarif, auch englisch
    for (const p of [10, 15, 20, 25]) {
      const t = setup({ lang: 'en', rpc: () => ok(claimed(2, p)) });
      await tick();
      assert.equal(t.hero().t, `Your gift: ${p}${NB}% off`);
      assert.equal(t.hero().href, '/tarif');
    }
  }
  // Kein Hinweis: claimed + paid, paid, banned, over, nach Aktionsende, unsinnige Prozent, Ladefehler, abgelaufene Sitzung
  for (const [name, opts] of [
    ['claimed+paid', { rpc: () => ok(claimed(1, 15, { paid: true })) }],
    ['paid', { rpc: () => ok(st('paid', { paid: true })) }],
    ['banned', { rpc: () => ok(st('banned')) }],
    ['over', { rpc: () => ok(st('over', { over: true, ends_at: PAST })) }],
    ['open, ends_at vorbei', { rpc: () => ok(st('open', { ends_at: PAST })) }],
    ['claimed, over', { rpc: () => ok(claimed(1, 15, { over: true, ends_at: PAST })) }],
    ['claimed 99 %', { rpc: () => ok(claimed(1, 99)) }],
    ['Fehler', { rpc: () => { throw new TypeError('Failed to fetch'); } }],
    ['Serverfehler', { rpc: () => ({ data: null, error: { code: '500' }, status: 500 }) }],
    ['Sitzung abgelaufen', { session: false, rpc: () => { throw new Error('darf nicht'); } }],
    ['401', { rpc: () => ({ data: null, error: { code: 'PGRST301' }, status: 401 }) }],
  ]) {
    const t = setup(opts);
    await tick();
    assert.equal(t.hero(), null, name + ': Beta-Text');
    assert.equal(t.tag.has('is-xg'), false, name);
    if (/over|vorbei/.test(name)) assert.equal(t.html.classList.contains('xmas-gift-on'), false, name + ': keine Mindesthöhe nach Aktionsende');
  }
  {
    // Server-Text nur über textContent: der Prozentwert ist geprüft, keine Markup-Reste
    const t = setup({ rpc: () => ok(claimed(1, '25<b>')) });
    await tick();
    assert.equal(t.hero(), null);
  }

  // 12) Abgemeldete Karte in weihnachten.html (bis 24.12., seit 14.12. nicht mehr die Startseite), Klassen aus js/neu-boot.js, Aussehen in css/neu.css, Englisch im Wörterbuch
  {
    const html = fs.readFileSync('public/weihnachten.html', 'utf8');
    const tagHtml = /<p class="mono label hero__tag">([\s\S]*?)<\/p>/.exec(html)[1];
    assert.match(tagHtml, /^<span class="hero__beta">App für Windows und Mac<\/span><a class="xg-hint xg-hint--out" href="\/login\?next=weihnachten#registrieren">/);
    assert.match(tagHtml, /<span class="xg-hint__t">Dein Weihnachtsgeschenk wartet<\/span> <span class="xg-hint__s">10 bis 25&nbsp;% auf dein erstes Abo\. Konto anlegen und öffnen<\/span>/);
    assert.match(tagHtml, /<span class="xg-hint__arr" aria-hidden="true">→<\/span><\/a>$/);
    // erstes Kind des Hero nach Canvas/SVG bleibt p.hero__tag (Baum am Handy richtet sich daran aus)
    const hero = /<section class="hero"[^>]*>([\s\S]*?)<\/section>/.exec(html)[1].replace(/<!--[\s\S]*?-->/g, '');
    assert.match(hero.trim(), /^<canvas[^>]*><\/canvas>\s*<svg class="hero__fallback"[\s\S]*?<\/svg>\s*<p class="mono label hero__tag">/);

    const css = fs.readFileSync('public/css/neu.css', 'utf8');
    assert.match(css, /\.xg-hint \{ display: none; \}/);
    assert.match(css, /html\.xmas-gift-on \.hero__tag \{ min-height: 56px; \}/);
    assert.match(css, /html\.xmas-gift-on:not\(\.beta-in\) \.hero__tag > \.xg-hint--out, \.hero__tag\.is-xg > \.xg-hint--in \{ display: inline-flex; \}/);

    const dict = {};
    vm.runInNewContext(fs.readFileSync('public/i18n-en.js', 'utf8'), { window: dict });
    const tr = (de) => dict.XYNTAL_EN[de.replace(/\s+/g, ' ').trim()];   // wie i18n.js
    assert.equal(tr('Dein Weihnachtsgeschenk wartet'), 'A Christmas gift is waiting');
    assert.equal(tr(`10 bis 25${NB}% auf dein erstes Abo. Konto anlegen und öffnen`), `10 to 25${NB}% off your first subscription. Create an account to open it`);

    const BOOT = fs.readFileSync('public/js/neu-boot.js', 'utf8');
    const boot = ({ now, path = '/', search = '', session = false, top = true, links = [] }) => {
      const cls = new Set(['no-js']), ready = [];
      const RealDate = Date;
      class FakeDate extends RealDate { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }
      const ctx = {
        document: { documentElement: { classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c) } },
          addEventListener: (type, fn) => { if (type === 'DOMContentLoaded') ready.push(fn); },
          querySelectorAll: (sel) => (sel === 'a.xg-hint--out[href^="/login?next=index"]' ? links.filter((a) => a.getAttribute('href').startsWith('/login?next=index')) : []) },
        location: { search, pathname: path }, URLSearchParams, JSON, Date: FakeDate,
        matchMedia: () => ({ matches: false }),
        localStorage: { getItem: () => (session ? JSON.stringify({ user: { id: 'u' } }) : null) },
      };
      ctx.window = ctx; ctx.top = top ? ctx : {};
      vm.runInNewContext(BOOT, ctx);
      ready.forEach((fn) => fn());
      return cls;
    };
    const DEC4 = Date.UTC(2026, 11, 4, 12), LAST = Date.UTC(2026, 11, 24, 22, 59), AFTER = Date.UTC(2026, 11, 24, 23, 0), NOV = Date.UTC(2026, 10, 20, 12);
    assert(boot({ now: DEC4 }).has('xmas-gift-on'), 'abgemeldet im Dezember');
    assert(!boot({ now: DEC4 }).has('beta-in'));
    assert(boot({ now: DEC4, path: '/en' }).has('xmas-gift-on'), '/en');
    assert(boot({ now: LAST }).has('xmas-gift-on'), '24.12., 23:59 Uhr Berlin');
    const s = boot({ now: DEC4, session: true });
    assert(s.has('xmas-gift-on') && s.has('beta-in'), 'angemeldet: Klasse für die Mindesthöhe, Karte über xmas-gifts.js');
    for (const [name, o] of [['nach Aktionsende', { now: AFTER }], ['November', { now: NOV }], ['?xmas=0', { now: DEC4, search: '?xmas=0' }],
      ['eingebettet', { now: DEC4, search: '?embed=1' }], ['iframe', { now: DEC4, top: false }], ['andere Seite', { now: DEC4, path: '/preise' }]]) {
      assert(!boot(o).has('xmas-gift-on'), name + ': kein Hinweis');
    }
    assert(boot({ now: NOV, search: '?xmas=1' }).has('xmas-gift-on'), '?xmas=1 vor dem Dezember');
    // Geschenk-Karte auf /en: Registrierung führt zurück auf /en (auch wenn der Server den Link noch nicht umschreibt)
    const card = (href) => { const a = new El('a'); a.setAttribute('href', href); return a; };
    for (const [path, from, want] of [
      ['/en', '/login?next=index#registrieren', '/login?next=en#registrieren'], ['/en/', '/login?next=index', '/login?next=en'],
      ['/en', '/login?next=en#registrieren', '/login?next=en#registrieren'],   // neuer Server: schon umgeschrieben
      ['/', '/login?next=index#registrieren', '/login?next=index#registrieren'], ['/en/preise', '/login?next=index#registrieren', '/login?next=index#registrieren'],
      ['/en', '/login?next=indexx', '/login?next=indexx'],
    ]) {
      const a = card(from);
      boot({ now: DEC4, path, links: [a] });
      assert.equal(a.getAttribute('href'), want, path + ' ' + from);
    }
  }

  console.log('xmas-gifts ok');
})().catch((e) => { console.error(e); process.exit(1); });
