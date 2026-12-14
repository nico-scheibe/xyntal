// Xyntal – Weihnachtsgeschenke je Konto auf der Startseite (Aussehen in xmas-gifts.css, ergänzt xmas.css).
// Wird von xmas.js nachgeladen (Schalter LOAD_GIFTS_SCRIPT), wenn der Baum mit den vier Geschenken (.xmas-gift,
// data-gift-index 0–3) steht. xmas.js ruft bei jedem Klick window.XyntalXmasGifts.open(index, button) auf und
// öffnet dann keine eigene Karte; die Karte zeigt dieses Skript über window.XyntalXmas.openCard (nur textContent).
// Regeln (Server, supabase/migrations/20261206120000_weihnachtsgeschenke.sql): Jedes Konto öffnet genau EIN Geschenk,
// der Server würfelt 10, 15, 20 oder 25 % für die ersten 3 Monate eines neuen Monatsabos (an der Kasse automatisch
// abgezogen). Öffnen bis 24.12., 23:59 Uhr Berlin (ends_at vom Server, sonst 2026-12-24 22:59:59 UTC).
// Was in den anderen Geschenken gewesen wäre, verrät weder der Server noch diese Seite.
// Keine Daten vom Server über innerHTML: Prozent und Geschenk werden geprüft und nur als Text gesetzt.
(() => {
  if (window.XyntalXmasGifts) return;
  const root = document.documentElement;
  const TOKEN = "sb-db-auth-token";
  const FALLBACK_END = Date.UTC(2026, 11, 24, 22, 59, 59);
  const STATES = ["claimed", "open", "paid", "unconfirmed", "banned", "over"];
  const NB = " ";
  const en = () => (root.lang || "").toLowerCase().startsWith("en");
  const still = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (!document.querySelector("link[data-xmas-gifts-css]")) {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "/xmas-gifts.css?v=2-fx1-hd1";
    css.setAttribute("data-xmas-gifts-css", "");
    document.head.append(css);
  }

  // ---------- Zustand ----------
  let info = null;      // geprüfte letzte Antwort des Servers
  let loading = null;   // laufende Abfrage beim Laden
  let busy = false;     // Öffnen läuft

  // Angemeldet? Wie account-menu.js: Supabase-Sitzung im localStorage (ohne die Bibliothek zu laden)
  const hasSession = () => {
    try {
      const s = JSON.parse(localStorage.getItem(TOKEN) || "null");
      return !!(s && (s.user || (s.currentSession && s.currentSession.user)));
    } catch { return false; }
  };
  // Supabase-Client von account-menu.js (lädt die Bibliothek bei Bedarf nach)
  const getClient = async () => {
    for (let n = 0; n < 20 && typeof window.XyntalAccountClient !== "function"; n++) await new Promise((r) => setTimeout(r, 150));
    if (typeof window.XyntalAccountClient !== "function") throw new Error("kein Supabase-Client");
    return window.XyntalAccountClient();
  };
  const timeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("Zeitüberschreitung")), ms))]);
  const LOAD_MS = 6000, CLAIM_MS = 8000;   // Zustand laden / Öffnen: danach gilt der Server als nicht erreichbar
  // { data } | { expired: true }; Netz- und Serverfehler werfen
  const call = async (fn, args, ms) => {
    const c = await getClient();
    const got = await timeout(c.auth.getSession(), ms);
    if (got.error) throw got.error;
    if (!got.data || !got.data.session) return { expired: true };
    const res = await timeout(args ? c.rpc(fn, args) : c.rpc(fn), ms);
    if (res.error) {
      const code = String(res.error.code || "");
      if (res.status === 401 || code === "42501" || code === "PGRST301" || code === "PGRST303") return { expired: true };
      throw res.error;
    }
    return { data: res.data };
  };
  // Antwort prüfen: nur bekannte Zustände, Prozent aus 10/15/20/25, Geschenk 0–3
  const norm = (d) => {
    if (!d || typeof d !== "object" || !STATES.includes(d.state)) return null;
    const percent = [10, 15, 20, 25].includes(Number(d.percent)) && d.percent !== null ? Number(d.percent) : null;
    const gift = d.gift !== null && d.gift !== undefined && [0, 1, 2, 3].includes(Number(d.gift)) ? Number(d.gift) : null;
    if (d.state === "claimed" && (percent === null || gift === null)) return null;
    const end = Date.parse(d.ends_at);
    return { state: d.state, gift: d.state === "claimed" ? gift : null, percent: d.state === "claimed" ? percent : null,
      ends: Number.isFinite(end) ? end : FALLBACK_END, over: d.over === true || d.state === "over", paid: d.paid === true };
  };
  const isOver = () => (info ? info.over || Date.now() > info.ends : Date.now() > FALLBACK_END);
  const mine = () => (info && info.state === "claimed" ? info.gift : null);
  const indexOf = (b, k) => { const n = Number(b.dataset && b.dataset.giftIndex); return [0, 1, 2, 3].includes(n) ? n : k; };

  // ---------- Texte ----------
  const pct = (p) => `${p}${NB}%`;
  const plans = (E) => ({ ctaHref: E ? "/en/pricing" : "/preise", ctaLabel: E ? "See plans" : "Tarife ansehen" });
  const body = (E, p) => (E
    ? `You save ${pct(p)} on the first 3 months of a new monthly subscription. It's taken off automatically at checkout, no code needed. After that, the regular price applies. Valid until Dec 24, 11:59 pm (CET). Valid for your first Xyntal subscription.`
    : `Du sparst ${pct(p)} in den ersten 3 Monaten eines neuen Monatsabos. Der Rabatt wird an der Kasse automatisch abgezogen, du brauchst keinen Code. Danach gilt der normale Preis. Gültig bis 24.12., 23:59 Uhr. Gilt für dein erstes Xyntal-Abo.`);
  // Englisch zurück auf /en (pages/login.js löst „en“ auf), wie plans() auf /en/preise
  const login = (E) => ({ ctaHref: E ? "/login?next=en" : "/login?next=index", ctaLabel: E ? "Log in" : "Anmelden" });
  const CARDS = {
    login: (E) => ({ ...login(E), title: E ? "Log in to open your gift" : "Melde dich an, um dein Geschenk zu öffnen",
      text: E ? "With your Xyntal account you can open one gift. Inside is a discount on your new subscription." : "Mit deinem Xyntal-Konto kannst du ein Geschenk öffnen. Dahinter steckt ein Rabatt auf dein neues Abo." }),
    expired: (E) => ({ ...login(E), title: E ? "Please log in again" : "Bitte melde dich neu an",
      text: E ? "Your session has expired. Your gift is still closed." : "Deine Sitzung ist abgelaufen. Dein Geschenk ist noch zu." }),
    error: (E) => ({ title: E ? "That didn't work" : "Das hat nicht geklappt",
      text: E ? "We can't reach the server right now. Please try again in a moment." : "Wir erreichen den Server gerade nicht. Versuch es gleich noch mal." }),
    won: (E, p) => ({ ...plans(E), title: E ? `Merry Christmas! You won ${pct(p)}` : `Frohe Weihnachten! Du hast ${pct(p)} gewonnen`, text: body(E, p) }),
    again: (E, p, other) => ({ ...plans(E), title: E ? `Your gift: ${pct(p)} off` : `Dein Geschenk: ${pct(p)} Rabatt`,
      text: (other ? (E ? "Each account can open one gift. " : "Jedes Konto kann ein Geschenk öffnen. ") : "") + body(E, p) }),
    // Geöffnet und inzwischen bezahlt (auch nach Ablauf): kein „wird abgezogen“, kein „abgelaufen“
    thanks: (E, p, other) => ({ title: E ? `Your gift: ${pct(p)} off` : `Dein Geschenk: ${pct(p)} Rabatt`,
      text: (other ? (E ? "Each account can open one gift. " : "Jedes Konto kann ein Geschenk öffnen. ") : "") +
        (E ? "Thanks for supporting Xyntal! The Christmas discount applies to new subscriptions only." : "Danke, dass du Xyntal unterstützt! Der Weihnachtsrabatt gilt nur für neue Abos.") }),
    over: (E) => ({ title: E ? "Happy holidays" : "Frohe Feiertage",
      text: E ? "The promotion has ended – thanks for stopping by and happy holidays!" : "Die Aktion ist vorbei – danke fürs Vorbeischauen und frohe Feiertage!" }),
    overMine: (E, p) => ({ title: E ? "Thanks for joining in" : "Danke fürs Mitmachen",
      text: E ? `Your ${pct(p)} discount expired on Dec 24. Happy holidays!` : `Dein Rabatt von ${pct(p)} ist am 24.12. abgelaufen. Frohe Feiertage!` }),
    paid: (E) => ({ title: E ? "You're already in!" : "Du bist schon dabei!",
      text: E ? "The gift discount is for new subscriptions only. Thanks for supporting Xyntal, merry Christmas!" : "Der Geschenk-Rabatt gilt nur für neue Abos. Danke, dass du Xyntal unterstützt, frohe Weihnachten!" }),
    unconfirmed: (E) => ({ title: E ? "Confirm your email first" : "Bestätige zuerst deine E-Mail",
      text: E ? "Click the link in the email we sent you to confirm your address. Then you can open your gift." : "Klick auf den Link in der Mail, die wir dir geschickt haben, und bestätige deine Adresse. Danach kannst du dein Geschenk öffnen." }),
    banned: (E) => ({ title: E ? "Not available" : "Nicht verfügbar",
      text: E ? "The Christmas gifts aren't available for this account right now." : "Die Weihnachtsgeschenke sind für dieses Konto gerade nicht verfügbar." }),
  };
  const card = (opts, b) => {
    if (window.XyntalXmas && typeof window.XyntalXmas.openCard === "function") window.XyntalXmas.openCard({ ...opts, returnFocus: b });
  };
  // Karte zum bekannten Zustand (ohne neues Öffnen)
  const showState = (i, b) => {
    const E = en();
    if (info && info.state === "claimed") {
      if (info.paid) return card(CARDS.thanks(E, info.percent, info.gift !== i), b);
      if (isOver()) return card(CARDS.overMine(E, info.percent), b);
      return card(CARDS.again(E, info.percent, info.gift !== i), b);
    }
    if (isOver()) return card(CARDS.over(E), b);
    const s = info && info.state;
    if (s === "paid" || s === "unconfirmed" || s === "banned") return card(CARDS[s](E), b);
    return card(CARDS.error(E), b);
  };

  // ---------- Knöpfe: eigenes Geschenk offen, andere blass, Beschriftung, Hinweis ----------
  let hint = null;
  const apply = () => {
    const E = en(), over = isOver(), own = mine();
    document.querySelectorAll(".xmas-gift").forEach((b, k) => {
      const i = indexOf(b, k), n = i + 1;
      b.classList.toggle("is-mine", own === i);
      b.classList.toggle("is-other", own !== null && own !== i);
      let label;
      if (own === i) label = E ? `Your gift: ${pct(info.percent)} off` : `Dein Geschenk: ${pct(info.percent)} Rabatt`;
      else if (over) label = E ? `Gift ${n}, promotion ended` : `Geschenk ${n}, Aktion beendet`;
      else if (own !== null) label = E ? `Gift ${n}, you've already opened a gift` : `Geschenk ${n}, du hast schon ein Geschenk geöffnet`;
      else label = E ? `Open gift ${n}` : `Geschenk ${n} öffnen`;
      b.setAttribute("aria-label", label);
    });
    const box = document.querySelector(".xmas-gifts");
    if (box && !box.id) box.id = "geschenke";   // Ziel des Hero-Hinweises „Öffne dein Weihnachtsgeschenk“
    if (box && !hint) {
      hint = document.createElement("p");
      hint.className = "xmas-gifts__hint";
      hint.setAttribute("data-no-i18n", "");
      box.append(hint);
    }
    if (hint) {
      hint.textContent = E ? "One gift per account" : "Ein Geschenk pro Konto";
      const s = info && info.state;
      hint.hidden = over || own !== null || s === "paid" || s === "banned";
    }
    heroTag();
  };

  // ---------- Hinweis oben im Hero (p.hero__tag, Aussehen css/neu.css „Weihnachtsgeschenk-Hinweis“) ----------
  // Abgemeldet steht die Karte schon in index.html (.xg-hint--out, sichtbar über html.xmas-gift-on aus js/neu-boot.js).
  // Angemeldet erst der Beta-Text; sobald der Zustand vom Server da ist, diese Karte (.xg-hint--in, 200 ms Einblenden):
  // open → zu den Geschenken, unconfirmed → ohne Link, claimed und nicht bezahlt → /tarif. Alles andere (paid, banned,
  // over, nach Aktionsende, Ladefehler, abgelaufene Sitzung): Beta-Text. Wechsel danach (Geschenk geöffnet, Sprache)
  // still und ohne Live-Bereich; derselbe Link bleibt stehen, damit ein Fokus darauf nicht verloren geht.
  let tagEl = null, tagKind = "";
  const tagWant = (E) => {
    if (!info || isOver() || !hasSession()) return null;
    if (info.state === "open") return { kind: "open", tag: "a", href: "#geschenke",
      t: E ? "Open your Christmas gift" : "Öffne dein Weihnachtsgeschenk",
      s: E ? `10 to 25${NB}% off your first subscription, until Dec 24` : `10 bis 25${NB}% auf dein erstes Abo, bis 24.12.` };
    if (info.state === "unconfirmed") return { kind: "unconfirmed", tag: "span",
      t: E ? "Confirm your email, then open your gift" : "Bestätige deine E-Mail, dann öffne dein Geschenk",
      s: E ? "We've sent you the link by email." : "Den Link haben wir dir per Mail geschickt." };
    if (info.state === "claimed" && !info.paid && info.percent !== null) return { kind: "claimed", tag: "a", href: "/tarif",
      t: E ? `Your gift: ${pct(info.percent)} off` : `Dein Geschenk: ${pct(info.percent)} Rabatt`,
      s: E ? "On the first 3 months, valid until Dec 24. Choose a plan" : "Auf die ersten 3 Monate, gilt bis 24.12. Tarif wählen" };
    return null;
  };
  // „Öffne dein Weihnachtsgeschenk“: zu den Geschenken, Fokus aufs erste, alle glänzen einmal. Öffnet selbst nichts.
  const toGifts = (e) => {
    if (tagKind !== "open") return;
    e.preventDefault();
    const box = document.querySelector(".xmas-gifts");
    const all = Array.from(document.querySelectorAll(".xmas-gift"));
    const calm = still();
    if (box && typeof box.scrollIntoView === "function") box.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "nearest" });
    if (all[0] && typeof all[0].focus === "function") all[0].focus({ preventScroll: true });
    if (calm) return;
    all.forEach((b) => {
      b.classList.remove("is-shine"); void b.offsetWidth; b.classList.add("is-shine");
      setTimeout(() => b.classList.remove("is-shine"), 950);
    });
  };
  function heroTag() {
    const p = document.querySelector(".hero__tag");
    if (!p) return;
    // Aktion vorbei (auch laut Server früher als gedacht): keine Mindesthöhe mehr, abgemeldete Karte weg
    if (isOver() && root.classList) root.classList.remove("xmas-gift-on");
    const want = tagWant(en());
    if (!want) {
      if (tagEl) { tagEl.remove(); tagEl = null; }
      tagKind = "";
      p.classList.remove("is-xg");
      return;
    }
    const fresh = !tagEl;
    if (tagEl && tagEl.tagName.toLowerCase() !== want.tag) { tagEl.remove(); tagEl = null; }
    if (!tagEl) {
      tagEl = document.createElement(want.tag);
      tagEl.className = "xg-hint xg-hint--in";
      tagEl.setAttribute("data-no-i18n", "");
      // Geschenk-Symbol aus der Karte in index.html (feste Zeichnung, keine Daten von außen)
      const tpl = p.querySelector(".xg-hint--out .xg-hint__icon");
      if (tpl) tagEl.append(tpl.cloneNode(true));
      const txt = document.createElement("span");
      txt.className = "xg-hint__txt";
      const t = document.createElement("span"), s = document.createElement("span");
      t.className = "xg-hint__t"; s.className = "xg-hint__s";
      txt.append(t, document.createTextNode(" "), s);
      tagEl.append(txt);
      if (want.tag === "a") {
        const arr = document.createElement("span");
        arr.className = "xg-hint__arr";
        arr.setAttribute("aria-hidden", "true");
        arr.textContent = "→";
        tagEl.append(arr);
        tagEl.addEventListener("click", toGifts);
      }
      if (fresh && !still()) tagEl.classList.add("is-fade");
      p.append(tagEl);
    }
    tagKind = want.kind;
    if (want.href) tagEl.setAttribute("href", want.href);
    tagEl.querySelector(".xg-hint__t").textContent = want.t;
    tagEl.querySelector(".xg-hint__s").textContent = want.s;
    p.classList.add("is-xg");
  }

  // ---------- Zustand laden: "ok" | "expired" | "error" ----------
  const load = async () => {
    try {
      const r = await call("get_my_xmas_gift", null, LOAD_MS);
      if (r.expired) return "expired";
      const n = norm(r.data);
      if (!n) return "error";
      info = n;
      apply();
      return "ok";
    } catch { return "error"; }
  };

  // ---------- Öffnen ----------
  // „Du hast X % gewonnen“ nur direkt nach einem frischen Öffnen (Zustand vorher bekannt 'open'); kam der Zustand
  // schon als 'claimed' vom Server, heißt die Karte immer „Dein Geschenk: X % Rabatt“.
  async function open(i, b) {
    // Deckel bleibt zu, bis der Server ein Geschenk bestätigt (xmas.js hat ihn beim Klick schon geöffnet)
    if (b && b.classList) b.classList.remove("is-open");
    if (busy || !b) return;
    if (!hasSession()) return card(CARDS.login(en()), b);
    busy = true;
    // Sofort reagieren: wackelt (bei „Bewegung reduzieren“ ruhig, xmas-gifts.css), bis eine Antwort da ist
    b.setAttribute("aria-busy", "true");
    b.classList.add("is-busy");
    const done = () => { b.classList.remove("is-busy"); b.removeAttribute("aria-busy"); };
    try {
      if (loading) { try { await loading; } catch { /* unten erneut */ } }
      // Zustand unbekannt (Laden gescheitert): erst fragen, damit klar ist, ob schon geöffnet wurde
      if (!info && !isOver()) {
        const r = await load();
        if (r !== "ok") { done(); card(r === "expired" ? CARDS.expired(en()) : CARDS.error(en()), b); return; }
      }
      if ((info && info.state !== "open") || isOver()) { done(); showState(i, b); return; }
      let r;
      try { r = await call("claim_xmas_gift", { p_gift: i }, CLAIM_MS); } catch { r = null; }
      if (r && r.expired) { done(); card(CARDS.expired(en()), b); return; }
      const next = r && norm(r.data);
      if (!next) {
        // Keine verwertbare Antwort: Vielleicht ist das Geschenk trotzdem offen – einmal nachfragen
        const again = await load();
        done();
        if (again === "expired") card(CARDS.expired(en()), b);
        else if (again === "ok" && info.state === "claimed") showState(i, b);
        else card(CARDS.error(en()), b);
        return;
      }
      info = next;
      apply();
      done();
      if (next.state === "claimed" && next.gift === i && !next.paid && !isOver()) {
        await new Promise((res) => setTimeout(res, still() ? 0 : 380));   // erst Deckel auf, dann Karte
        card(CARDS.won(en(), next.percent), b);
        return;
      }
      showState(i, b);
    } finally {
      done();
      busy = false;
    }
  }

  window.XyntalXmasGifts = { open };

  apply();
  if (typeof MutationObserver === "function") new MutationObserver(apply).observe(root, { attributes: true, attributeFilter: ["lang"] });
  document.addEventListener("xyntal:lang", apply);
  // Beim Laden einmal fragen (nur angemeldet); Fehler und abgelaufene Sitzung bleiben still
  if (hasSession()) loading = load().finally(() => { loading = null; });
})();
