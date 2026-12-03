// Gemeinsame Helfer für /preise und /unternehmen (tarife.css): Formatierung, Zählwerk,
// Umschalter, Erscheinen beim Scrollen, Fragen mit eigener Adresse, Vergleichstabelle.
// Keine Daten, keine Preise – die holen die Seiten selbst vom App-Server.
window.XyTarife = (() => {
  const en = () => window.XyntalI18n?.get?.() === "en";
  const T = (de, eng) => (en() ? eng : de);
  const loc = () => (en() ? "en-GB" : "de-DE");
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const api = () => (window.XYNTAL_CONFIG && window.XYNTAL_CONFIG.appApiUrl) || "https://api.xyntal.de";
  const calmQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const calm = () => calmQuery.matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  const euro = (cents, digits) => (cents / 100).toLocaleString(loc(), { minimumFractionDigits: digits ?? (cents % 100 ? 2 : 0), maximumFractionDigits: digits ?? 2 }) + " €";
  const count = (n) => n.toLocaleString(loc());
  const bytes = (n) => (n >= 1024 ** 4 ? `${Math.round(n / 1024 ** 4)} TB` : n >= 1024 ** 3 ? `${Math.round(n / 1024 ** 3)} GB` : `${Math.round(n / 1024 ** 2)} MB`);
  // Das KI-Budget als Anfragen statt in Euro, gerundet wie unter Profil → Tarif (pages/tarif.js):
  // abgerundet, damit die Zahl nie mehr verspricht, als das Budget hergibt.
  const requests = (cents, callCents) => {
    const n = callCents > 0 ? Math.floor(cents / callCents) : 0;
    if (n < 20) return Math.max(0, n);
    const step = n < 100 ? 5 : n < 1000 ? 10 : 50;
    return Math.floor(n / step) * step;
  };

  // ---- Zählwerk ---------------------------------------------------------------
  // Zeigt einen Text wie „1.290 €“; jede Ziffer ist eine Walze von 0 bis 9, die auf ihren
  // Wert rollt. Ausgerichtet wird von rechts, damit die Einer-Stelle ihre Walze behält.
  const REEL = Array.from({ length: 10 }, (_, i) => `<span>${i}</span>`).join("");
  // instant: neue Walzen stehen gleich auf ihrer Ziffer (z. B. beim stillen Neuzeichnen).
  function odometer(el, text, { instant = false } = {}) {
    text = String(text);
    if (el.dataset.odo === text) return;
    el.dataset.odo = text;
    el.classList.add("xs-odo");
    el.setAttribute("data-no-i18n", "");
    const old = [...el.children].reverse();
    const chars = [...text].reverse();
    const next = [];
    let digitIndex = 0;
    chars.forEach((ch, i) => {
      const isDigit = ch >= "0" && ch <= "9";
      let node = old[i];
      if (isDigit) {
        if (!node || !node.classList.contains("xs-odo__d")) {
          node = document.createElement("span");
          node.className = "xs-odo__d";
          node.innerHTML = `<span class="xs-odo__r">${REEL}</span>`;
          node.dataset.v = calm() || instant ? ch : "0";
          node.firstChild.style.transform = `translateY(${-10 * Number(node.dataset.v)}%)`;
        }
        node.firstChild.style.setProperty("--i", digitIndex++);
        node.dataset.to = ch;
      } else if (!node || !node.classList.contains("xs-odo__c") || node.textContent !== ch) {
        node = document.createElement("span");
        node.className = "xs-odo__c" + (ch === " " || ch === "\u00a0" ? " xs-odo__c--sp" : "");
        node.textContent = ch;
      }
      next.push(node);
    });
    el.replaceChildren(...next.reverse());
    // Erst einhängen, dann drehen – sonst gibt es nichts zu überblenden.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      el.querySelectorAll(".xs-odo__d").forEach((d) => {
        if (d.dataset.v === d.dataset.to) return;
        d.dataset.v = d.dataset.to;
        d.firstChild.style.transform = `translateY(${-10 * Number(d.dataset.to)}%)`;
      });
    }));
  }

  // ---- Zahl weich hochzählen ---------------------------------------------------
  function tween(el, to, render, ms = 650) {
    const from = typeof el._n === "number" ? el._n : to;
    el._n = to;
    cancelAnimationFrame(el._raf || 0);
    if (calm() || from === to || document.hidden) { render(to); return; }
    const t0 = performance.now();
    const step = (t) => {
      const k = clamp((t - t0) / ms, 0, 1);
      const e = 1 - Math.pow(1 - k, 4);
      render(from + (to - from) * e);
      if (k < 1) el._raf = requestAnimationFrame(step);
    };
    el._raf = requestAnimationFrame(step);
  }

  // ---- Umschalter: die helle Fläche gleitet unter die gewählte Seite -------------
  function seg(root, onChange) {
    const thumb = document.createElement("span");
    thumb.className = "xs-seg__thumb";
    thumb.setAttribute("aria-hidden", "true");
    root.prepend(thumb);
    const place = () => {
      const on = root.querySelector('[aria-pressed="true"]');
      if (!on || !root.offsetWidth) return;
      const inner = root.clientWidth - 8;
      thumb.style.setProperty("--l", `${on.offsetLeft - 4}px`);
      thumb.style.setProperty("--r", `${inner - (on.offsetLeft - 4) - on.offsetWidth}px`);
      root.classList.add("is-ready");
    };
    root.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-value]");
      if (!b || b.getAttribute("aria-pressed") === "true") return;
      root.querySelectorAll("button[data-value]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      place();
      onChange(b.dataset.value);
    });
    if ("ResizeObserver" in window) new ResizeObserver(place).observe(root);
    document.fonts?.ready.then(place);
    place();
    return { place, set(v) { root.querySelectorAll("button[data-value]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.value === v))); place(); } };
  }

  // ---- Erscheinen: [data-in] bekommt .is-in, sobald es im Bild ist ----------------
  let io = null;
  function watch(root = document) {
    const els = root.querySelectorAll("[data-in]:not(.is-in):not([data-in-bound])");
    if (!("IntersectionObserver" in window) || calm()) { els.forEach((el) => el.classList.add("is-in")); return; }
    io ||= new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
    }, { rootMargin: "0px 0px -12% 0px", threshold: 0.05 });
    els.forEach((el) => { el.setAttribute("data-in-bound", ""); io.observe(el); });
  }

  // ---- Meldung ---------------------------------------------------------------------
  let toastEl = null, toastTimer = 0;
  function toast(text) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.className = "xs-toast";
      toastEl.setAttribute("role", "status");
      toastEl.setAttribute("data-no-i18n", "");
      document.body.append(toastEl);
    }
    toastEl.textContent = text;
    requestAnimationFrame(() => toastEl.classList.add("is-on"));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("is-on"), 2200);
  }
  async function copy(text, done) {
    try { await navigator.clipboard.writeText(text); }
    catch {
      const ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;left:-9999px;top:0";
      document.body.append(ta); ta.select();
      try { document.execCommand("copy"); } catch { /* dann eben nicht */ }
      ta.remove();
    }
    toast(done);
  }

  // ---- Fragen ------------------------------------------------------------------------
  // <details class="xs-q" id="frage-…">: funktioniert ohne Skript. Mit Skript gleitet alles,
  // was darunter steht, an seinen neuen Platz (nur transform), die Antwort blendet ein, und
  // die Adresse der Frage steht in der Adresszeile – zum Weitergeben.
  function following(el) {
    const out = [];
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      for (let s = n.nextElementSibling; s; s = s.nextElementSibling) {
        if (s.tagName === "SCRIPT" || s.classList.contains("sc") || s.classList.contains("xs-toast")) continue;
        out.push(s);
      }
    }
    return out;
  }
  function glide(item, change) {
    if (calm() || !item.animate) { change(); return; }
    const before = item.getBoundingClientRect().height;
    change();
    const delta = item.getBoundingClientRect().height - before;
    if (!delta) return;
    const opts = { duration: 520, easing: "cubic-bezier(.2,.8,.2,1)" };
    for (const el of following(item)) el.animate([{ transform: `translateY(${-delta}px)` }, { transform: "none" }], opts);
    const a = item.querySelector(".xs-q__a");
    if (a && item.open) a.animate([{ opacity: 0, transform: "translateY(-8px)" }, { opacity: 1, transform: "none" }], { duration: 420, delay: 80, easing: opts.easing, fill: "backwards" });
  }
  function faq(root) {
    if (!root) return;
    const items = [...root.querySelectorAll("details.xs-q")];
    for (const item of items) {
      const sum = item.querySelector("summary");
      sum.addEventListener("click", (e) => {
        e.preventDefault();
        const open = !item.open;
        glide(item, () => { item.open = open; });
        if (item.id) history.replaceState(null, "", open ? `#${item.id}` : location.pathname + location.search);
      });
      const link = item.querySelector(".xs-q__link");
      link?.addEventListener("click", (e) => {
        e.preventDefault();
        history.replaceState(null, "", `#${item.id}`);
        copy(location.origin + location.pathname + `#${item.id}`, T("Link zur Frage kopiert", "Link to this question copied"));
      });
    }
    const fromHash = () => {
      const item = location.hash.length > 1 && items.find((i) => `#${i.id}` === location.hash);
      if (!item) return;
      item.open = true;
      requestAnimationFrame(() => item.scrollIntoView({ block: "start", behavior: calm() ? "auto" : "smooth" }));
    };
    window.addEventListener("hashchange", fromHash);
    fromHash();
    // Ausweg: der Xyntal-Assistent unten rechts (site-chat.js)
    root.querySelectorAll("[data-open-chat]").forEach((b) => b.addEventListener("click", () => {
      const btn = document.querySelector(".sc .sc-open");
      if (!btn) { location.href = "mailto:admin@xyntal.com"; return; }
      if (btn.getAttribute("aria-expanded") !== "true") btn.click();
      setTimeout(() => document.querySelector(".sc textarea, .sc input")?.focus(), 250);
    }));
  }

  // ---- Vergleichstabelle ---------------------------------------------------------------
  // Haken als SVG, die sich zeichnen. Schmal: Knöpfe über der Tabelle springen zur Spalte,
  // und beim Wischen zeigt der Knopf, welche Spalte gerade vorn steht.
  const CHECK = '<svg viewBox="0 0 18 18" aria-hidden="true"><path pathLength="1" d="M3.5 9.6l3.6 3.6 7.4-8"/></svg>';
  function table(wrap, { onPick } = {}) {
    const scroller = wrap.querySelector(".xs-cmp__scroll");
    const jump = wrap.querySelector(".xs-cmp__jump");
    const tbl = wrap.querySelector("table");
    function dress() {
      tbl.querySelectorAll(".xs-y:empty").forEach((y) => { y.innerHTML = CHECK; });
      tbl.querySelectorAll("tbody tr:not(.is-group)").forEach((tr) => {
        tr.setAttribute("data-in", "");
        [...tr.children].forEach((c, i) => c.style.setProperty("--c", i));
      });
      watch(tbl);
      if (!jump) return;
      const heads = [...tbl.querySelectorAll("thead th")].slice(1);
      jump.innerHTML = heads.map((th, i) => `<button type="button" data-col="${i}" aria-pressed="false">${esc(th.dataset.name || th.textContent.trim())}</button>`).join("");
      sync();
    }
    function select(col) {
      tbl.querySelectorAll(".is-sel").forEach((c) => c.classList.remove("is-sel"));
      if (col < 0) return;
      tbl.querySelectorAll("tr").forEach((tr) => { if (!tr.classList.contains("is-group")) tr.children[col + 1]?.classList.add("is-sel"); });
    }
    function front() {
      const heads = [...tbl.querySelectorAll("thead th")].slice(1);
      if (!heads.length) return 0;
      const w = heads[0].offsetWidth || 1;
      return clamp(Math.round(scroller.scrollLeft / w), 0, heads.length - 1);
    }
    function sync() {
      if (!jump) return;
      const f = front();
      jump.querySelectorAll("button").forEach((b, i) => {
        const on = i === f;
        if (on && b.getAttribute("aria-pressed") !== "true" && jump.scrollWidth > jump.clientWidth) jump.scrollTo({ left: b.offsetLeft - 20, behavior: calm() ? "auto" : "smooth" });
        b.setAttribute("aria-pressed", String(on));
      });
    }
    function show(col) {
      const th = tbl.querySelectorAll("thead th")[col + 1];
      if (!th || scroller.scrollWidth <= scroller.clientWidth) return;
      scroller.scrollTo({ left: th.offsetWidth * col, behavior: calm() ? "auto" : "smooth" });
    }
    let raf = 0;
    scroller?.addEventListener("scroll", () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(sync); }, { passive: true });
    jump?.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-col]");
      if (!b) return;
      show(Number(b.dataset.col));
      onPick?.(Number(b.dataset.col));
    });
    return { dress, select, show };
  }

  // ---- Tarifkarten: gemeinsam für /preise und /tarif ------------------------------------
  // Alles, was auf einer Karte steht, kommt aus dem Katalog des App-Servers (GET /billing/plans
  // bzw. GET /billing). Hier wird nur gerechnet, sortiert und gesetzt – jeder Text vom Server
  // geht durch esc(). Die Seiten bauen nur den Knopf (cta) selbst, mit den Helfern unten.
  const company = (p) => !!(p.businessOnly || p.contactSales);
  // Preisfelder nur als echte Zahlen; fehlt eins, gilt es als nicht vorhanden (nie „NaN €“).
  const cents = (v) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
  const isFree = (p) => cents(p.priceCents) === 0 && cents(p.yearlyPriceCents) === 0;
  // Tarife mit zwei Zeiträumen: Monat (bei Business das Quartal) oder Jahr
  const twoCycles = (p) => cents(p.priceCents) > 0 && cents(p.yearlyPriceCents) > 0 && !p.yearlyOnly && !p.contactSales;
  const quarterOnly = (p) => Array.isArray(p.intervals) && !p.intervals.includes("month") && cents(p.quarterlyPriceCents) > 0;
  const onlyYear = (p) => !!p.yearlyOnly || (Array.isArray(p.intervals) && p.intervals.length > 0 && p.intervals.every((i) => i === "year"));
  // Zeitraum für den Checkout: Jahr nur, wenn der Tarif es anbietet und gewählt ist (oder nur Jahr kennt).
  // „month“ rechnet der Server bei Business vierteljährlich ab.
  const intervalOf = (p, cycle) => ((cycle === "year" && twoCycles(p)) || onlyYear(p) ? "year" : "month");

  // Preis einer Karte: kleiner Vorsatz („ab“), Betrag fürs Zählwerk, Zeile darunter, Kurzform.
  // na: kein Preis im Katalog – dann „Auf Anfrage“ statt einer Zahl.
  function planPrice(p, cycle) {
    const m = cents(p.priceCents), y = cents(p.yearlyPriceCents), q = cents(p.quarterlyPriceCents);
    const na = { pre: "", amount: T("Auf Anfrage", "On request"), per: T("Preis auf Anfrage", "Price on request"), unit: "", na: true };
    const year = () => {
      if (!(y > 0)) return na;
      const month = Math.round(y / 12);
      return {
        pre: "",
        amount: euro(y),
        per: T("pro Jahr", "per year") + (!onlyYear(p) && m > 0 ? ` · ${T(`entspricht ${euro(month)} im Monat`, `equals ${euro(month)} a month`)}` : ""),
        unit: T("/ Jahr", "/ year"),
      };
    };
    if (isFree(p)) return { pre: "", amount: euro(0), per: T("für immer", "forever"), unit: "" };
    if (p.contactSales) return y > 0 ? { pre: T("ab", "from"), amount: euro(y), per: T("pro Jahr · auf Anfrage", "per year · on request"), unit: T("/ Jahr", "/ year") } : na;
    if (onlyYear(p) || (cycle === "year" && twoCycles(p))) return year();
    if (quarterOnly(p)) {
      return { pre: "", amount: euro(q), per: T("pro Quartal · nur für Unternehmen", "per quarter · companies only") + (p.trialDays > 0 ? T(" · 30 Tage kostenlos", " · 30 days free") : ""), unit: T("/ Quartal", "/ quarter") };
    }
    if (m > 0) return { pre: "", amount: euro(m), per: T("pro Monat", "per month"), unit: T("/ Monat", "/ month") };
    return year();
  }
  // Der Satz für Screenreader: „120 € pro Jahr, entspricht 10 € im Monat“
  const priceSay = (pr) => `${pr.pre ? `${pr.pre} ` : ""}${pr.amount} ${pr.per}`.replace(/ · /g, ", ");

  // Sparhinweis am Schalter, aus den Preisen gerechnet: ganze Monatsbeiträge, sonst „bis zu X %“.
  // Leer, wenn kein Tarif zwei Zeiträume hat – dann gibt es auch keinen Schalter.
  function saving(plans) {
    const both = plans.filter(twoCycles);
    if (!both.length) return null;
    const months = both.map((p) => 12 - p.yearlyPriceCents / p.priceCents);
    const whole = months.every((m) => Math.abs(m - Math.round(m)) < 0.01 && Math.round(m) === Math.round(months[0]));
    if (whole) {
      const n = Math.round(months[0]);
      if (n <= 0) return "";
      return n === 1 ? T("Spare 1 Monatsbeitrag", "Save 1 monthly fee") : T(`Spare ${n} Monatsbeiträge`, `Save ${n} monthly fees`);
    }
    const pct = Math.floor(Math.max(...both.map((p) => (1 - p.yearlyPriceCents / (12 * p.priceCents)) * 100)));
    return pct > 0 ? T(`Spare bis zu ${pct} %`, `Save up to ${pct}%`) : "";
  }

  // Leistungen einer Karte: KI-Zeile, Basiszeile („Alles aus …“, am Text erkannt) und der Rest.
  const BASE_RE = /^(?:Alles aus|Everything in)\s+(.+)$/;
  // Starthilfe ohne KI-Tarif (Free): „Profil 1× per KI ausfüllen, Bildschirm-KI 3× im Monat“. Die Zahlen kommen aus
  // limits (GET /billing/plans: profileAiStarterRuns, screenAiPerMonth) bzw. den Grenzen des Kontos (GET /billing:
  // entitlements); fehlen sie (älterer Server, Katalog ohne limits), gelten die Werte des App-Servers für Free.
  function starter(l) {
    const lim = l || {};
    const prof = Number(lim.profileAiStarterRuns) > 0 ? Number(lim.profileAiStarterRuns) : 1;
    const screen = typeof lim.screenAiPerMonth === "number" ? lim.screenAiPerMonth : lim.screenAiPerMonth === null ? null : 3;
    const a = prof === 1 ? T("Profil 1× per KI ausfüllen", "AI fills in your profile once") : T(`Profil ${count(prof)}× per KI ausfüllen`, `AI fills in your profile ${count(prof)}×`);
    const b = screen === null ? T("Bildschirm-KI unbegrenzt", "unlimited screen AI") : screen > 0 ? T(`Bildschirm-KI ${count(screen)}× im Monat`, `screen AI ${count(screen)}× a month`) : "";
    return b ? `${a}, ${b}` : a;
  }
  // Leistungstexte des Katalogs, die die Starthilfe-Zeile schon sagt (Free-Karte)
  const STARTER_LINE = /^(?:Profil einmal per KI ausfüllen|AI fills in your profile once|Geteilten Bildschirm .+ von der KI erklären lassen|Ask AI about a shared screen .+)$/;
  function featureParts(p, callCents) {
    const all = Array.isArray(p.features) ? p.features.map(String) : [];
    let ai = null;
    if (cents(p.aiIncludedCents) > 0) {
      ai = {
        text: callCents > 0
          ? T(`etwa ${count(requests(p.aiIncludedCents, callCents))} KI-Anfragen pro Monat`, `about ${count(requests(p.aiIncludedCents, callCents))} AI requests a month`)
          : (p.aiBudgetLine || T("KI-Budget pro Monat", "AI budget a month")),
        sub: T("inklusive, füllt sich jeden Monat neu", "included, refills every month"),
      };
    } else if (isFree(p)) {
      // Nur Free sagt „keine KI“; fehlt die Angabe bei einem bezahlten Tarif, entfällt die Zeile.
      ai = { text: T("Keine KI inklusive", "No AI included"), sub: starter(p.limits), starter: true };
    }
    let baseFrom = "";
    const rest = all.filter((f) => {
      if (p.aiBudgetLine && f === p.aiBudgetLine) return false;
      if (ai && ai.starter && STARTER_LINE.test(f)) return false;
      const m = !baseFrom && f.match(BASE_RE);
      if (m) { baseFrom = m[1]; return false; }
      return true;
    });
    const base = baseFrom ? T(`Alles aus ${baseFrom}, dazu:`, `Everything in ${baseFrom}, plus:`) : T("Das ist drin:", "What's included:");
    return { ai, base, rest };
  }

  // Ton der Karte (Verlauf im Kopf) aus der Id; unbekannte Tarife bekommen den neutralen.
  const TONES = ["free", "plus", "pro", "ultra", "business", "enterprise", "enterprise-plus"];
  const toneOf = (p) => { const t = String(p.id || "").toLowerCase().replace(/\+/g, "-plus"); return TONES.includes(t) ? t : "free"; };
  const LIGHT = new Set(["enterprise", "enterprise-plus"]);
  // Der Tarif, mit dem KI anfängt (der erste ohne Firmenbindung mit KI-Budget): er steht hervorgehoben.
  const hotOf = (plans) => plans.find((p) => !company(p) && p.aiIncludedCents > 0) || null;

  const ICON_AI = '<svg class="xt-ico" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M10 2.5l1.7 4.6 4.8 1.9-4.8 1.9L10 15.5l-1.7-4.6L3.5 9l4.8-1.9z" fill="currentColor"/><path d="M15.5 13.5l.6 1.6 1.4.6-1.4.6-.6 1.6-.6-1.6-1.4-.6 1.4-.6z" fill="currentColor"/></svg>';
  const ICON_BASE = '<svg class="xt-ico" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M10 3l7 3.6-7 3.6-7-3.6z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M3 10.2l7 3.6 7-3.6M3 13.6l7 3.6 7-3.6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>';
  const ICON_CHECK = '<svg class="xt-ico" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M4.5 10.6l3.6 3.6 7.4-8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  // Knöpfe einer Karte. Texte und Ziele kommen von der Seite und werden hier escaped.
  const cta = {
    link: (href, text) => `<a class="xs-pill xt-cta" href="${esc(href)}">${esc(text)} <i aria-hidden="true">→</i></a>`,
    // attrs: { "data-upgrade": "Plus" } – nur data-*-Namen, Werte escaped
    button: (attrs, text, disabled = false) => `<button type="button" class="xs-pill xt-cta"${Object.entries(attrs || {}).filter(([k]) => /^data-[a-z-]+$/.test(k)).map(([k, v]) => ` ${k}="${esc(v)}"`).join("")}${disabled ? " disabled" : ""}>${esc(text)}</button>`,
    current: (text) => `<p class="xt-cta xt-cta--current">${ICON_CHECK}<span>${esc(text)}</span></p>`,
    text: (text) => `<p class="xt-cta xt-cta--text">${esc(text)}</p>`,
    contact: (p) => cta.link(`mailto:admin@xyntal.com?subject=${encodeURIComponent(`Xyntal ${p.name}`)}`, T("Kontakt aufnehmen", "Get in touch")),
  };

  // Aufklappen: wie viele Leistungen dazukommen (breit 4 sichtbar, schmal 3)
  const moreText = (n) => (n === 1 ? T("Eine weitere Leistung anzeigen", "Show 1 more feature") : T(`Weitere ${n} Leistungen anzeigen`, `Show ${n} more features`));

  // Eine Karte. opts: { cycle, callCents, tag, hot, current, cta (HTML aus den Helfern), note }
  function card(p, opts = {}) {
    const tone = toneOf(p);
    const pr = planPrice(p, opts.cycle);
    const parts = featureParts(p, opts.callCents);
    const id = `xt-${tone}-${String(p.id).replace(/[^A-Za-z0-9_-]/g, "")}`;
    const more = parts.rest.length;
    const sub = (f, i) => `<li${i >= 4 ? ' class="is-more"' : i === 3 ? ' class="is-more-sm"' : ""}>${esc(f)}</li>`;
    const firm = company(p);
    return `<article class="xt-card${LIGHT.has(tone) ? " is-light" : ""}${opts.hot ? " is-hot" : ""}${opts.current ? " is-current" : ""}" data-tone="${tone}" data-plan-id="${esc(p.id)}" aria-labelledby="${id}" data-no-i18n>
      <div class="xt-card__head">
        <div class="xt-card__top"><h3 class="xt-card__name" id="${id}">${esc(p.name)}</h3>${opts.tag ? `<span class="xt-card__tag">${esc(opts.tag)}</span>` : ""}</div>
        <p class="xt-card__blurb">${esc(p.blurb || "")}</p>
        <div class="xt-card__cost">
          <p class="xt-card__price"><span class="sr-only" data-xt-say>${esc(priceSay(pr))}</span><span class="xt-card__amt" aria-hidden="true"><small data-xt-pre>${esc(pr.pre)}</small><span data-xt-odo></span></span></p>
          <p class="xt-card__per" aria-hidden="true" data-xt-per>${esc(pr.per)}</p>
        </div>
        <div class="xt-card__act">${opts.cta || ""}${opts.note ? `<p class="xt-card__note">${esc(opts.note)}</p>` : ""}</div>
      </div>
      <div class="xt-card__body">
        <ul class="xt-feat" id="${id}-f">
          ${parts.ai ? `<li class="xt-feat__ai">${ICON_AI}<span>${esc(parts.ai.text)}</span><ul><li>${esc(parts.ai.sub)}</li></ul></li>` : ""}
          <li class="xt-feat__base">${ICON_BASE}<span>${esc(parts.base)}</span>${more ? `<ul>${parts.rest.map(sub).join("")}</ul>` : ""}</li>
        </ul>
        ${more > 3 ? `<button type="button" class="xt-more${more === 4 ? " xt-more--sm" : ""}" aria-expanded="false" aria-controls="${id}-f" data-xt-more><span class="xt-more__closed">${more > 4 ? `<span class="xt-more__d">${esc(moreText(more - 4))}</span>` : ""}<span class="xt-more__m">${esc(moreText(more - 3))}</span></span><span class="xt-more__open">${esc(T("Weniger anzeigen", "Show less"))}</span></button>` : ""}
      </div>
      <div class="xt-card__foot">
        <a class="xs-tlink" href="/preise#${firm ? "firmen" : "tarife"}">${esc(T("Alle Grenzen im Vergleich", "All limits compared"))}</a>
        ${firm ? `<a class="xs-tlink" href="/unternehmen">${esc(T("Alles für Firmen", "Everything for companies"))}</a>` : ""}
      </div>
    </article>`;
  }

  // Beide Reihen: „Für dich und dein Team“ und „Für Firmen“ (erste Zelle Text).
  // cardOpts(p) liefert je Tarif die Optionen für card().
  function rows(plans, cardOpts) {
    const self = plans.filter((p) => !company(p));
    const co = plans.filter(company);
    const row = (key, label, list, lead = "") => (list.length || lead ? `
      <div class="xt-row" role="group" aria-labelledby="xt-row-${key}">
        <p class="xt-row__label" id="xt-row-${key}">${esc(label)}</p>
        <div class="xt-grid${lead ? " xt-grid--co" : ""}">${lead}${list.map((p) => card(p, cardOpts(p))).join("")}</div>
      </div>` : "");
    const lead = co.length ? `<div class="xt-co"><p class="xt-co__h">${esc(T("Ihr seid 50 oder mehr?", "Are you 50 or more?"))}</p><p class="xt-co__p">${esc(T("Dann zahlt ihr einen Festpreis statt Kosten pro Kopf. Drüben wartet ein Ersparnis-Rechner, und testen könnt ihr 30 Tage kostenlos.", "Then you pay one fixed price instead of paying per head. Over there you'll find a savings calculator, and you can try it free for 30 days."))}</p><a class="xs-tlink" href="/unternehmen">${esc(T("Zur Seite für Firmen", "To the page for companies"))} <i aria-hidden="true">→</i></a></div>` : "";
    return row("self", T("Für dich und dein Team", "For you and your team"), self) + (co.length ? row("co", T("Für Firmen", "For companies"), co, lead) : "");
  }

  // Schalter Monatlich/Jährlich. Leer, wenn kein Tarif zwei Zeiträume hat.
  function cycleSwitch(plans, cycle) {
    const save = saving(plans);
    if (save === null) return "";
    const year = cycle === "year";
    return `<div class="xt-cycle" data-xt-cycle data-no-i18n>
      <span class="xt-cycle__w${year ? "" : " is-on"}" data-xt-to="month" aria-hidden="true">${esc(T("Monatlich", "Monthly"))}</span>
      <button type="button" class="xs-switch xt-switch" role="switch" aria-checked="${year}" aria-label="${esc(T("Jährlich abrechnen", "Bill yearly"))}" data-xt-switch><span class="xs-switch__track" aria-hidden="true"></span></button>
      <span class="xt-cycle__w${year ? " is-on" : ""}" data-xt-to="year" aria-hidden="true">${esc(T("Jährlich", "Yearly"))}</span>
      ${save ? `<span class="xt-cycle__save">${esc(save)}</span>` : ""}
      <span class="sr-only" aria-live="polite" data-xt-live></span>
    </div>`;
  }
  // Klick im Schalter: der neue Zeitraum oder null, wenn der Klick nicht ihm galt.
  function cycleFromClick(e, cycle) {
    const box = e.target.closest("[data-xt-cycle]");
    if (!box) return null;
    if (e.target.closest("[data-xt-switch]")) return cycle === "year" ? "month" : "year";
    const w = e.target.closest("[data-xt-to]");
    return w && w.dataset.xtTo !== cycle ? w.dataset.xtTo : null;
  }

  // Preise aller Karten in root auf den Zeitraum setzen; announce: Live-Region ansagen.
  // instant: Zählwerk springt ohne Rollen (stilles Neuzeichnen, z. B. /tarif jede Minute).
  function paintCards(root, plans, cycle, announce = false, instant = false) {
    root.querySelectorAll(".xt-card[data-plan-id]").forEach((el) => {
      const p = plans.find((q) => String(q.id) === el.dataset.planId);
      if (!p) return;
      const pr = planPrice(p, cycle);
      odometer(el.querySelector("[data-xt-odo]"), pr.amount, { instant });
      el.querySelector("[data-xt-pre]").textContent = pr.pre;
      el.querySelector("[data-xt-per]").textContent = pr.per;
      el.querySelector("[data-xt-say]").textContent = priceSay(pr);
    });
    root.querySelectorAll("[data-xt-cycle]").forEach((box) => {
      const year = cycle === "year";
      box.querySelector("[data-xt-switch]")?.setAttribute("aria-checked", String(year));
      box.querySelectorAll("[data-xt-to]").forEach((w) => w.classList.toggle("is-on", (w.dataset.xtTo === "year") === year));
      if (announce) box.querySelector("[data-xt-live]").textContent = year ? T("Preise jetzt jährlich", "Prices now yearly") : T("Preise jetzt monatlich", "Prices now monthly");
    });
  }
  // „Alle N Leistungen anzeigen“ / „Weniger anzeigen“
  function moreFromClick(e) {
    const b = e.target.closest("[data-xt-more]");
    if (!b) return false;
    const open = b.getAttribute("aria-expanded") !== "true";
    b.setAttribute("aria-expanded", String(open));
    b.closest(".xt-card").classList.toggle("is-open", open);
    return true;
  }
  // Aufgeklappte Karten merken und nach dem Neuzeichnen wieder öffnen
  const openIds = (root) => [...root.querySelectorAll(".xt-card.is-open[data-plan-id]")].map((c) => c.dataset.planId);
  function reopen(root, ids) {
    root.querySelectorAll(".xt-card[data-plan-id]").forEach((c) => {
      if (!ids.includes(c.dataset.planId)) return;
      c.classList.add("is-open");
      c.querySelector("[data-xt-more]")?.setAttribute("aria-expanded", "true");
    });
  }

  const tiers = { company, isFree, twoCycles, intervalOf, openIds, reopen, planPrice, priceSay, saving, featureParts, hotOf, cta, card, rows, cycleSwitch, cycleFromClick, paintCards, moreFromClick };

  return { en, T, loc, esc, api, calm, clamp, euro, count, bytes, requests, starter, odometer, tween, seg, watch, toast, copy, faq, table, tiers };
})();
