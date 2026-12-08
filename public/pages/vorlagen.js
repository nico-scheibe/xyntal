// Vorlagen für Xyntal-Karten: Galerie unter /vorlagen, Seite einer Vorlage unter /vorlagen/<kurzname>.
// Daten und Regeln: supabase/migrations/20261218120000_karten_vorlagen.sql (list_card_templates, get_card_template,
// apply_card_template, share_card_template, like_card_template, report_card_template, my_card_templates,
// admin_card_template_reports, admin_set_card_template_status). Karten zeichnet xcard.js, Bewegung card-fx.js/card-bg.js.
// Eine Vorlage ist nur das Aussehen: Die Vorschau zeigt sie mit deinen eigenen Angaben (angemeldet) oder einer Beispielperson.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const t = (de) => (window.XyntalI18n ? window.XyntalI18n.t(de) : de);
  // Offizielle Vorlagen haben feste deutsche Namen und Texte, die i18n-en.js übersetzt; Mitglieder-Vorlagen bleiben, wie sie geschrieben sind.
  const tName = (tpl) => (tpl.official ? t(tpl.name) : tpl.name);
  const tDesc = (tpl) => (tpl.official && tpl.description ? t(tpl.description) : tpl.description);
  const fill = (tpl, map) => Object.keys(map).reduce((out, k) => out.split(`{${k}}`).join(map[k]), tpl);
  const en = () => window.XyntalI18n?.get() === "en";
  const num = (n) => new Intl.NumberFormat(en() ? "en" : "de").format(Number(n) || 0);

  // Schwache Geräte, Handy, Datensparmodus oder langsames Netz: weniger auf einmal laden und weniger Bewegung
  const NET = navigator.connection || {};
  const SLOW_NET = NET.saveData === true || /(^|-)2g$/.test(NET.effectiveType || "");
  const SMALL = window.matchMedia?.("(max-width: 760px)").matches;
  const LITE = SLOW_NET || SMALL || window.matchMedia?.("(pointer: coarse)").matches || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
  const PAGE = SLOW_NET ? 12 : SMALL ? 16 : 30;
  // Nutzungen = Konten, die den Look gerade auf ihrer Karte haben (20261222120000); 0 wird nicht gezeigt
  const usesText = (tpl) => (Number(tpl.uses) > 0 ? fill(t(tpl.uses === 1 ? "{n} Nutzung" : "{n} Nutzungen"), { n: num(tpl.uses) }) : "");
  const PARTS = ["colors", "banner", "bg", "effect", "shape"];
  const PART_LABEL = { colors: "Farben", banner: "Banner", bg: "Hintergrund", effect: "Effekt", shape: "Form & Layout" };
  // Was ein gesperrter Teil braucht: kurz auf der Kachel, als Satzteil auf der Seite der Vorlage („Braucht …“)
  const TIER_SHORT = { profile: "Profil", invite: "Einladung", paid: "Plus", trust4: "Vorbild", mythic: "Mythisch" };
  const TIER_NEED = { profile: "Braucht ein vollständiges Profil", invite: "Braucht eine Einladung", paid: "Braucht Plus",
    trust4: "Braucht die Vertrauensstufe Vorbild", mythic: "Braucht ein mythisches Abzeichen" };
  const TAG_LABEL = { minimal: "Minimal", dark: "Dunkel", light: "Hell", colorful: "Bunt", animated: "Animiert", tech: "Tech", creative: "Kreativ" };
  // Ein Thema je Vorlage (Spalte topic); tech und creative als Stil gibt es nur noch bei älteren Vorlagen
  const TOPIC_LABEL = { builder: "Builder", business: "Business", krypto: "Krypto", ecommerce: "E-Commerce", tech: "Tech", kreativ: "Kreativ",
    natur: "Natur", weltraum: "Weltraum", alltag: "Alltag", abstrakt: "Abstrakt" };
  const STYLE_TAGS = (tpl) => (tpl.tags || []).filter((g) => g !== "tech" && g !== "creative");
  const FX_TIER = { network: "profile", aurora: "profile", holo: "invite", edge: "invite" };
  const REPORT_TEXT = "Danke. Wir sehen uns die Vorlage an.";
  const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z"/></svg>';
  const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  const MARK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3Q15.4 8.6 21 21M3 21Q8.6 8.6 21 3" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';

  // Beispielperson für Gäste (und für Mitglieder ohne Karte)
  const SAMPLE = { name: "Alex Beispiel", role: "Design", level: "Fortgeschritten", city: "Hamburg", mode: "Hybrid",
    pitch: "Ich gestalte Apps, die man gern benutzt.", looking: "Mitgründer:in", skills: ["Figma", "UX", "Branding"], hours: 12, handle: "alex" };

  const state = { me: null, card: null, filters: { q: "", source: "all", access: "all", tag: "", topic: "", sort: "popular" }, offset: 0, items: [], total: 0, seq: 0 };

  // Fehler als Satz für Menschen. Codes aus der Migration: 54000 Grenzen, P0002 fehlt, 42501 Rechte.
  function errorText(err) {
    const m = String((err && (err.message || err.details)) || err || "");
    if (/template daily limit/.test(m)) return t("Heute hast du schon drei Vorlagen geteilt. Morgen geht es weiter.");
    if (/template limit/.test(m)) return t("Du hast schon zehn Vorlagen. Lösch eine, um eine neue zu teilen.");
    if (/card with handle required/.test(m)) return t("Speichere zuerst deine Karte mit Wunsch-Link auf „Meine Karte“.");
    if (/card required/.test(m)) return t("Du hast noch keine Karte. Leg sie auf „Meine Karte“ an, dann kannst du Vorlagen übernehmen.");
    if (/report limit/.test(m)) return t("Du hast heute schon viele Vorlagen gemeldet. Versuch es morgen wieder.");
    if (/account not active/.test(m)) return t("Dafür muss dein Konto bestätigt und aktiv sein.");
    if (/template not found/.test(m)) return t("Diese Vorlage gibt es nicht mehr.");
    if (/invalid template name/.test(m)) return t("Der Name braucht 2 bis 40 Zeichen.");
    if (/invalid tags/.test(m)) return t("Bitte höchstens drei Kategorien wählen.");
    if (/image needs plus/.test(m)) return t("Ein eigenes Hintergrundbild geht mit Plus.");
    if (/invalid image|Payload too large|exceeded the maximum/i.test(m)) return t("Das Bild ließ sich nicht hochladen. Versuch ein anderes (JPG, PNG oder WebP).");
    if (/Could not find the function|does not exist|PGRST202/.test(m)) return t("Vorlagen sind gleich da. Bitte versuch es in ein paar Minuten noch einmal.");
    return friendlyError(err);
  }
  const rpc = async (name, args) => unwrap(await sb.rpc(name, args));

  // ---------- Karte zeichnen ----------
  function personData() {
    const c = state.card;
    if (!c || !c.name) return { ...SAMPLE };
    return { name: c.name, role: c.role, level: c.level, city: c.city, mode: c.mode, pitch: c.pitch, looking: c.looking,
      skills: c.skills || [], hours: c.hours, handle: c.handle || "", extras: c.extras || null };
  }
  // is_premium: nur für die Vorschau, damit Paid-Banner zu sehen sind (gespeichert wird, was der Server erlaubt)
  function cardHtml(tpl, opts = {}) {
    const design = { ...(tpl.design || {}), ...(opts.still ? { still: true } : {}) };
    return window.XyntalCardHtml({ ...personData(), link: "", is_premium: true, design }, { heading: opts.heading || "h3" });
  }
  function tierOfPart(tpl, part) {
    const d = tpl.design || {};
    if (part === "bg") return (window.XyntalCardBg?.LIST.find((b) => b.id === d.bg) || {}).tier || "free";
    if (part === "effect") return FX_TIER[d.effect] || "free";
    if (part === "banner") return (window.XyntalBanners && window.XyntalBanners.LIST ? window.XyntalBanners.LIST.find((b) => b.id === d.banner)?.premium : ["flow", "stars", "pulse", "scan"].includes(d.banner)) ? "paid" : "free";
    return "free";
  }
  const lockedTiers = (tpl) => [...new Set((tpl.locked || []).map((p) => tierOfPart(tpl, p)).filter((x) => x !== "free"))];
  const creatorHtml = (tpl) => tpl.official
    ? `<span class="tpl-by is-official">${MARK}<span>${esc(t("Von Xyntal"))}</span></span>`
    : tpl.creator && tpl.creator.handle
      ? `<span class="tpl-by">${esc(t("von"))} <a href="/${esc(tpl.creator.handle)}" data-no-i18n>@${esc(tpl.creator.handle)}</a></span>`
      : `<span class="tpl-by">${esc(t("aus der Community"))}</span>`;
  const isAnimated = (tpl) => {
    const d = tpl.design || {};
    return (window.XyntalCardBg?.LIST.find((b) => b.id === d.bg) || {}).animated === true || ["network", "aurora", "holo", "edge"].includes(d.effect)
      || ["flow", "stars", "pulse", "scan"].includes(d.banner);
  };

  // Bewegung in der Galerie nur bei Hover oder Fokus (sonst Standbild, wie die Kacheln im Karten-Editor)
  function wake(article, on) {
    const card = article && article.querySelector(".my-card");
    if (!card) return;
    if (on) delete card.dataset.still; else card.dataset.still = "true";
  }

  // ---------- Galerie ----------
  const grid = $("[data-tpl-grid]"), more = $("[data-tpl-more]"), count = $("[data-tpl-count]"), tools = $("[data-tpl-tools]");

  function tile(tpl, opts = {}) {
    const locks = lockedTiers(tpl);
    const tags = (tpl.topic && TOPIC_LABEL[tpl.topic] ? `<span class="is-topic">${esc(t(TOPIC_LABEL[tpl.topic]))}</span>` : "")
      + STYLE_TAGS(tpl).map((g) => `<span>${esc(t(TAG_LABEL[g] || g))}</span>`).join("");
    return `<article class="tpl-tile" data-id="${esc(tpl.id)}">
      <a class="tpl-card member-xcard xcard-host" href="/vorlagen/${esc(tpl.slug)}" aria-label="${esc(fill(t("Vorlage „{name}“ ansehen"), { name: tName(tpl) }))}" tabindex="-1">${cardHtml(tpl, { still: !opts.live })}</a>
      <div class="tpl-meta">
        <div class="tpl-meta-row">
          <h3 class="tpl-name"><a href="/vorlagen/${esc(tpl.slug)}" data-no-i18n>${esc(tName(tpl))}</a></h3>
          ${likeButton(tpl)}
        </div>
        <p class="tpl-line">${creatorHtml(tpl)}${usesText(tpl) ? `<span class="tpl-dot" aria-hidden="true">·</span><span class="mono">${esc(usesText(tpl))}</span>` : ""}</p>
        <p class="tpl-tagline">${isAnimated(tpl) && !(tpl.tags || []).includes("animated") ? `<span class="is-anim">${esc(t("Animiert"))}</span>` : ""}${tags}</p>
        ${locks.length ? `<p class="tpl-lock">${LOCK}<span>${esc(fill(t("Zum Freischalten: {stufe}"), { stufe: locks.map((x) => t(TIER_SHORT[x])).join(" · ") }))}</span></p>` : ""}
      </div>
    </article>`;
  }
  function likeButton(tpl) {
    const canLike = !!state.me && !tpl.mine;
    if (tpl.mine) return `<span class="tpl-like is-static" title="${esc(t("Gefällt mir"))}">${HEART}<span class="mono">${num(tpl.likes)}</span></span>`;
    return `<button class="tpl-like${tpl.liked ? " is-on" : ""}" type="button" data-like="${esc(tpl.id)}" aria-pressed="${tpl.liked ? "true" : "false"}"
      aria-label="${esc(t("Gefällt mir"))}"${canLike ? "" : ` data-login`}>${HEART}<span class="mono">${num(tpl.likes)}</span></button>`;
  }

  // ---------- Dreh-Karussell: offizielle Looks im Kreis, ziehen zum Drehen ----------
  // Ein Ring aus Karten (rotateY + translateZ), gedreht über requestAnimationFrame. Nur die vordere Karte bewegt sich,
  // die übrigen sind Standbilder. Eine Karte, die beim Drehen hinten vorbeikommt, wird gegen die nächste aus dem Pool getauscht,
  // so kommen bei jeder Runde neue Looks nach vorn. Antippen der vorderen Karte öffnet sie, eine andere Karte wird nach vorn gedreht.
  // Ohne Ziehen rückt er alle paar Sekunden eine Karte weiter (nicht bei prefers-reduced-motion) und ruht dazwischen ganz:
  // kein Bild wird neu gezeichnet, solange sich nichts bewegt. Außerhalb des Bildschirms ruht er immer.
  // Gezeichnet werden nur die Karten vorn (Handy: vordere und je zwei daneben), alle als Standbild; bewegt ist die
  // vordere Karte nur auf starken Geräten mit Maus (LITE aus).
  const ring = $("[data-tpl-ring]"), track = $("[data-tpl-ring-track]"), view = ring && $(".tpl-ring-view", ring);
  const RING_N = 14, RING_PAGE = 48, CARD_W = 340, CARD_RATIO = 1.86;
  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  // items: was gerade auf den 14 Plätzen liegt; pool: alle geladenen Vorlagen; Plätze auf der Rückseite bekommen beim Drehen die nächste aus dem Pool.
  const R = { items: [], idx: [], pool: [], cursor: 0, flipped: [], total: 0, angle: 0, vel: 0, target: null, drag: null, idleAt: 0, front: -1, raf: 0, visible: true, farAt: 100, loading: false };
  const AUTO_MS = 4500;
  const ringStep = () => 360 / R.items.length;
  function ringLayout() {
    const w = view.clientWidth || 1000, small = w < 640;
    const cw = small ? 150 : 190, gap = small ? 30 : 60;
    const radius = Math.round((R.items.length * (cw + gap)) / (2 * Math.PI));
    ring.style.setProperty("--cw", cw + "px");
    ring.style.setProperty("--ch", Math.round(cw * CARD_RATIO) + "px");
    ring.style.setProperty("--rr", radius + "px");
    ring.style.setProperty("--cs", String(cw / CARD_W));
    // Wie weit seitlich Karten noch gezeichnet werden (Grad): Handy nur die vordere und je zwei daneben
    R.farAt = small ? 62 : 100;
    R.far = [];
  }
  function renderRing() {
    if (!ring || !R.items.length) return;
    const n = R.items.length;
    track.innerHTML = R.items.map((x, i) => `<div class="tpl-ring-item" data-i="${i}" style="--a:${(i * 360) / n}deg">
        <div class="tpl-ring-face member-xcard xcard-host">${cardHtml(x, { still: true })}</div>
        <div class="tpl-ring-back">${MARK}</div>
      </div>`).join("");
    ring.hidden = false;
    ringLayout();
    window.XyntalCardHtml?.hydrate?.(track);
    R.front = -1; R.far = [];
    ringPaint();
    ringStart();
  }
  // Platz i steht bei (i * Schritt + Drehwinkel); um 180° liegt er ganz hinten und ist nicht zu sehen.
  function ringRefill() {
    const n = R.items.length;
    if (!R.far) R.far = [];
    for (let i = 0; i < n; i++) {
      const rel = ((((i * 360) / n + R.angle) % 360) + 540) % 360 - 180;
      // Hinten (unsichtbar) bekommt der Platz die Vorlage, die zu seiner Stelle im ganzen Durchlauf gehört:
      // vorwärts geht es durch alle offiziellen Vorlagen der Reihe nach, rückwärts zurück.
      if (Math.abs(rel) > 150) {
        if (R.pool.length <= n) continue;
        if (R.pool.length < R.total && Math.abs(Math.round(-R.angle / ringStep())) + n > R.pool.length - 4) ringMore();
        const k = poolIndex(Math.round(-R.angle / ringStep()) + Math.round(rel / ringStep()));
        if (R.idx[i] === k) continue;
        R.items[i] = R.pool[k]; R.idx[i] = k;
        const face = track.children[i]?.querySelector(".tpl-ring-face");
        if (face) { face.innerHTML = cardHtml(R.pool[k], { still: true }); window.XyntalCardHtml?.hydrate?.(face); }
      }
    }
  }
  const poolIndex = (a) => ((a % R.pool.length) + R.pool.length) % R.pool.length;
  function ringIndexAt(angle) { const n = R.items.length; return ((Math.round(-angle / ringStep()) % n) + n) % n; }
  function ringPaint() {
    // Jede Karte bekommt ihre eigene Perspektive statt eines gemeinsamen 3D-Raums: der Browser muss die Karten
    // dann nicht gegeneinander schneiden und sortieren (das war die Hauptlast), die Reihenfolge regelt z-index.
    const n = R.items.length, step = 360 / n;
    if (!R.far) R.far = [];
    for (let i = 0; i < n; i++) {
      const el = track.children[i];
      if (!el) continue;
      const a = i * step + R.angle;
      // Karten weit hinten im Ring werden nicht gezeichnet: das spart den größten Teil der Arbeit pro Bild
      const far = Math.abs((((a % 360) + 540) % 360) - 180) > R.farAt;
      if (R.far[i] !== far) { R.far[i] = far; el.classList.toggle("is-far", far); }
      if (far) continue;
      el.style.transform = `perspective(1900px) rotateX(-10deg) translateZ(calc(var(--rr) * -1)) rotateY(${a.toFixed(2)}deg) translateZ(var(--rr))`;
      const z = String(Math.round(Math.cos((a * Math.PI) / 180) * 20) + 20);
      if (el.style.zIndex !== z) el.style.zIndex = z;
    }
    ringRefill();
    const i = ringIndexAt(R.angle);
    if (i === R.front) return;
    const old = track.children[R.front], cur = track.children[i];
    if (old) { old.classList.remove("is-front"); const c = old.querySelector(".my-card"); if (c) c.dataset.still = "true"; }
    if (cur) { cur.classList.add("is-front"); const c = cur.querySelector(".my-card"); if (c && !reduceMotion && !LITE) delete c.dataset.still; }
    R.front = i;
    const tpl = R.items[i];
    $("[data-ring-name]", ring).textContent = tName(tpl);
    $("[data-ring-count]", ring).textContent = `${String(R.idx[i] + 1).padStart(3, "0")} / ${String(Math.max(R.total, R.pool.length)).padStart(3, "0")}`;
    $("[data-ring-open]", ring).href = `/vorlagen/${tpl.slug}`;
    const locks = lockedTiers(tpl);
    $("[data-ring-lock]", ring).textContent = locks.length ? fill(t("Zum Freischalten: {stufe}"), { stufe: locks.map((x) => t(TIER_SHORT[x])).join(" · ") }) : t("Frei für alle");
  }
  function ringTick(now) {
    R.raf = 0;
    if (document.hidden) return;
    if (!R.drag) {
      if (R.target !== null) {
        const d = R.target - R.angle;
        R.angle += d * 0.12;
        if (Math.abs(d) < 0.05) { R.angle = R.target; R.target = null; }
      } else if (Math.abs(R.vel) > 0.02) {
        R.angle += R.vel; R.vel *= 0.94;
        if (Math.abs(R.vel) <= 0.02) R.target = -Math.round(-R.angle / ringStep()) * ringStep();
      }
    }
    ringPaint();
    ringStart();
  }
  // Läuft nur, solange gezogen wird oder eine Drehung aussteht; sonst ruht er (kein Bild pro Sekunde).
  function ringStart() {
    const busy = R.drag || R.target !== null || Math.abs(R.vel) > 0.02;
    if (!R.raf && busy && !document.hidden) R.raf = requestAnimationFrame(ringTick);
  }
  // Von selbst eine Karte weiter, wenn er sichtbar ist und eine Weile niemand dreht
  setInterval(() => {
    if (reduceMotion || !R.items.length || !R.visible || document.hidden || R.drag || R.target !== null || Math.abs(R.vel) > 0.02) return;
    if (performance.now() - R.idleAt < AUTO_MS) return;
    R.idleAt = performance.now();
    R.target = -(Math.round(-R.angle / ringStep()) + 1) * ringStep();
    ringStart();
  }, 500);
  function ringGoTo(i) {
    const step = ringStep(), cur = ringIndexAt(R.angle), n = R.items.length;
    let diff = i - cur; if (diff > n / 2) diff -= n; if (diff < -n / 2) diff += n;
    R.target = -(Math.round(-R.angle / step) + diff) * step;
    R.vel = 0; R.idleAt = performance.now(); ringStart();
  }
  if (view) {
    view.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      R.drag = { x: e.clientX, y: e.clientY, a: R.angle, lastX: e.clientX, moved: false, id: e.pointerId };
      R.vel = 0; R.target = null;
    });
    view.addEventListener("pointermove", (e) => {
      const d = R.drag; if (!d || d.id !== e.pointerId) return;
      const dx = e.clientX - d.x;
      if (!d.moved && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(e.clientY - d.y)) { d.moved = true; view.setPointerCapture?.(e.pointerId); view.classList.add("is-dragging"); }
      if (!d.moved) return;
      const k = 0.28;
      R.angle = d.a + dx * k;
      R.vel = R.vel * 0.6 + (e.clientX - d.lastX) * k * 0.4;
      d.lastX = e.clientX;
      ringStart();
    });
    const end = (e) => {
      const d = R.drag; if (!d || d.id !== e.pointerId) return;
      R.drag = null; R.idleAt = performance.now(); view.classList.remove("is-dragging");
      if (d.moved) { if (Math.abs(R.vel) <= 0.02) R.target = -Math.round(-R.angle / ringStep()) * ringStep(); ringStart(); return; }
      if (e.type !== "pointerup") return;
      const item = document.elementFromPoint(e.clientX, e.clientY)?.closest(".tpl-ring-item");
      if (!item) return;
      const i = Number(item.dataset.i);
      if (i === R.front) { if (!openModal(R.items[i])) location.href = `/vorlagen/${R.items[i].slug}`; }
      else ringGoTo(i);
    };
    view.addEventListener("pointerup", end);
    view.addEventListener("pointercancel", end);
    view.addEventListener("keydown", (e) => {
      if (!R.items.length) return;
      if (e.key === "ArrowRight") { e.preventDefault(); ringGoTo((R.front + 1) % R.items.length); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); ringGoTo((R.front - 1 + R.items.length) % R.items.length); }
      else if (e.key === "Enter") { e.preventDefault(); if (!openModal(R.items[R.front])) location.href = `/vorlagen/${R.items[R.front].slug}`; }
    });
    $("[data-ring-prev]", ring)?.addEventListener("click", () => ringGoTo((R.front - 1 + R.items.length) % R.items.length));
    $("[data-ring-next]", ring)?.addEventListener("click", () => ringGoTo((R.front + 1) % R.items.length));
    if ("IntersectionObserver" in window) new IntersectionObserver(([en]) => { R.visible = en.isIntersecting; ringStart(); }).observe(view);
    document.addEventListener("visibilitychange", ringStart);
    window.addEventListener("resize", () => { if (R.items.length) { ringLayout(); ringPaint(); } });
  }
  async function loadRing() {
    if (!ring) return;
    try {
      // Alle offiziellen Vorlagen von Xyntal, in Seiten zu 48 (mehr gibt der Server nicht auf einmal)
      const page = (off) => rpc("list_card_templates", { p_query: null, p_source: "official", p_access: "all", p_tag: null, p_sort: "popular", p_limit: RING_PAGE, p_offset: off });
      // Erst nur die erste Seite: der Ring steht sofort. Weitere Seiten kommen nacheinander, wenn er sie bald braucht
      // (oder bei gutem Netz kurz nach dem Start), nie alle gleichzeitig.
      const first = await page(0);
      R.total = Number(first && first.total) || 0;
      R.page = page;
      R.pool = Array.isArray(first && first.items) ? first.items : [];
      const n = Math.min(RING_N, R.pool.length);
      // Platz i steht i Schritte rechts von vorn; die hintere Hälfte zeigt das Ende der Liste (rückwärts blättern)
      R.idx = Array.from({ length: n }, (_, i) => (i <= n / 2 ? i : poolIndex(i - n)));
      R.items = R.idx.map((k) => R.pool[k]);
      if (R.items.length < 5) { ring.hidden = true; return; }
      renderRing();
      if (!SLOW_NET) setTimeout(function next() { ringMore().then((more) => { if (more) setTimeout(next, 1500); }); }, 4000);
    } catch { ring.hidden = true; }
  }
  // Nächste Seite für den Ring nachladen; true, wenn danach noch mehr kommt
  async function ringMore() {
    if (R.loading || !R.page || R.pool.length >= Math.min(R.total, 1000)) return false;
    R.loading = true;
    try {
      const r = await R.page(R.pool.length);
      const add = (Array.isArray(r && r.items) ? r.items : []).filter((x) => !R.pool.some((y) => y.id === x.id));
      if (!add.length) { R.total = R.pool.length; return false; }
      R.pool.push(...add);
      return R.pool.length < Math.min(R.total, 1000);
    } catch { return false; }
    finally { R.loading = false; }
  }

  // append: nur die neu geladenen Kacheln anhängen (statt alle neu zu bauen, das ließ die Seite beim Nachladen hängen)
  function renderGrid(append) {
    if (!grid) return;
    if (append && append.length && grid.querySelector(".tpl-tile")) {
      const tmp = document.createElement("div");
      tmp.innerHTML = append.map(tile).join("");
      const added = [...tmp.children];
      grid.append(...added);
      added.forEach((el) => window.XyntalCardHtml?.hydrate?.(el));
    } else if (!state.items.length) {
      grid.innerHTML = `<p class="empty tpl-empty">${esc(t(state.filters.q || state.filters.tag || state.filters.topic || state.filters.source !== "all" || state.filters.access !== "all"
        ? "Keine Vorlage passt zu deiner Auswahl." : "Noch keine Vorlagen."))}</p>`;
    } else { grid.innerHTML = state.items.map(tile).join(""); window.XyntalCardHtml?.hydrate?.(grid); }
    count.textContent = state.total ? fill(t("{a} von {b}"), { a: num(state.items.length), b: num(state.total) }) : "";
    more.hidden = state.items.length >= state.total;
  }
  // Kartengröße in der Galerie: gebaut in voller Breite, per zoom auf die Spalte gebracht (vorlagen.css)
  if (grid && "ResizeObserver" in window) {
    new ResizeObserver(() => {
      const cell = grid.querySelector(".tpl-card");
      if (cell && cell.clientWidth) grid.style.setProperty("--cs", (cell.clientWidth / 340).toFixed(4));
    }).observe(grid);
  }
  async function load(reset) {
    const seq = ++state.seq;
    if (reset) { state.offset = 0; grid.setAttribute("aria-busy", "true"); }
    more.disabled = true;
    try {
      const f = state.filters;
      const r = await rpc("list_card_templates", { p_query: f.q || null, p_source: f.source, p_access: f.access, p_tag: f.tag || null,
        p_sort: f.sort, p_limit: PAGE, p_offset: state.offset, ...(f.topic ? { p_topic: f.topic } : {}) });
      if (seq !== state.seq) return;
      const items = Array.isArray(r && r.items) ? r.items : [];
      const fresh = reset ? items : items.filter((x) => !state.items.some((y) => y.id === x.id));
      state.items = reset ? items : state.items.concat(fresh);
      state.total = Number(r && r.total) || 0;
      state.offset = state.items.length;
      renderGrid(reset ? null : fresh);
    } catch (err) {
      if (seq !== state.seq) return;
      grid.innerHTML = `<p class="empty tpl-empty">${esc(errorText(err))}</p>`;
      more.hidden = true; count.textContent = "";
    } finally {
      if (seq === state.seq) { grid.removeAttribute("aria-busy"); more.disabled = false; }
    }
  }
  let typing = 0;
  tools?.addEventListener("input", (e) => {
    const fd = new FormData(tools);
    state.filters = { q: String(fd.get("q") || "").trim(), source: fd.get("source") || "all", access: fd.get("access") || "all", tag: fd.get("tag") || "", topic: fd.get("topic") || "", sort: fd.get("sort") || "popular" };
    clearTimeout(typing);
    typing = setTimeout(() => load(true), e.target.name === "q" ? 250 : 0);
  });
  more?.addEventListener("click", () => load(false));
  // Weiter unten lädt die nächste Seite von selbst (der Knopf bleibt für Tastatur und ohne IntersectionObserver)
  if (more && "IntersectionObserver" in window) {
    new IntersectionObserver(([en]) => { if (en.isIntersecting && !more.hidden && !more.disabled) load(false); }, { rootMargin: SLOW_NET ? "200px" : "900px" }).observe(more);
  }
  // Erst wecken, wenn die Maus kurz auf einer Kachel bleibt, und nicht beim Scrollen (sonst springt jede Kachel,
  // die unter der ruhenden Maus vorbeizieht, kurz in Bewegung und das Scrollen ruckelt)
  let scrolledAt = 0, wakeTimer = 0;
  window.addEventListener("scroll", () => { scrolledAt = performance.now(); }, { passive: true });
  grid?.addEventListener("pointerover", (e) => {
    if (e.pointerType === "touch") return;
    const a = e.target.closest(".tpl-tile");
    clearTimeout(wakeTimer);
    if (!a) return;
    wakeTimer = setTimeout(() => { if (performance.now() - scrolledAt > 250 && a.matches(":hover")) wake(a, true); }, 140);
  });
  grid?.addEventListener("pointerout", (e) => {
    const a = e.target.closest(".tpl-tile");
    if (a && !(e.relatedTarget && a.contains(e.relatedTarget))) { clearTimeout(wakeTimer); wake(a, false); }
  });
  grid?.addEventListener("focusin", (e) => wake(e.target.closest(".tpl-tile"), true));
  grid?.addEventListener("focusout", (e) => { const a = e.target.closest(".tpl-tile"); if (a && !a.contains(e.relatedTarget)) wake(a, false); });

  // ---------- Gefällt mir (Galerie und Seite) ----------
  document.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-like]");
    if (!btn) return;
    if (btn.hasAttribute("data-login")) { location.href = "/login?next=vorlagen"; return; }
    btn.disabled = true;
    try {
      const r = await rpc("like_card_template", { p_id: btn.dataset.like });
      for (const b of $$(`[data-like="${CSS.escape(btn.dataset.like)}"]`)) {
        b.classList.toggle("is-on", r.liked === true); b.setAttribute("aria-pressed", r.liked ? "true" : "false");
        b.querySelector(".mono").textContent = num(r.likes);
      }
      const it = state.items.find((x) => x.id === btn.dataset.like);
      if (it) { it.liked = r.liked === true; it.likes = r.likes; }
      if (state.detail && state.detail.id === btn.dataset.like) { state.detail.liked = r.liked === true; state.detail.likes = r.likes; }
    } catch (err) { alertLine(errorText(err)); }
    finally { btn.disabled = false; }
  });
  function alertLine(text) {
    const n = $("#notice");
    if (n) n.innerHTML = `<div class="notice">${esc(text)}</div>`;
    const s = $("[data-tpl-apply-status]");
    if (s) s.textContent = text;
  }

  // ---------- Seite einer Vorlage ----------
  const detail = $("#vorlage");
  function partRows(tpl) {
    const locked = new Set(tpl.locked || []);
    return PARTS.map((p) => {
      const tier = tierOfPart(tpl, p), off = locked.has(p);
      const note = off ? `<span class="tpl-part-lock">${LOCK}${esc(t(TIER_NEED[tier] || TIER_NEED.paid))}</span>`
        : tier !== "free" && tpl.locked ? `<span class="tpl-part-ok">${esc(t("Freigeschaltet"))}</span>` : "";
      return `<label class="tpl-part${off ? " is-locked" : ""}"><input type="checkbox" name="part" value="${p}"${off ? " disabled" : " checked"}>
        <span>${esc(t(PART_LABEL[p]))}</span>${note}</label>`;
    }).join("");
  }
  // Was zum Freischalten fehlt, mit Weg dorthin. Ohne Anmeldung kennt die Seite deinen Stand nicht.
  const UNLOCK_LINK = { paid: ["/preise", "Plus ansehen"], profile: ["/profil", "Profil vervollständigen"], invite: ["/empfehlen", "Freunde einladen"],
    trust4: ["/abzeichen", "So wirst du Vorbild"], mythic: ["/abzeichen", "Zu den Abzeichen"] };
  function unlockBox(tpl) {
    const need = [...new Set(PARTS.map((p) => tierOfPart(tpl, p)).filter((x) => x !== "free"))];
    if (!need.length) return `<div class="tpl-unlock is-free"><b>${esc(t("Nutzt nur freie Funktionen."))}</b> ${esc(t("Jede und jeder kann sie übernehmen."))}</div>`;
    const locked = new Set(lockedTiers(tpl));
    const rows = need.map((tier) => {
      const parts = PARTS.filter((p) => tierOfPart(tpl, p) === tier).map((p) => t(PART_LABEL[p])).join(", ");
      const open = state.me && !locked.has(tier), [href, label] = UNLOCK_LINK[tier] || UNLOCK_LINK.paid;
      return `<li class="${open ? "is-open" : ""}">${open ? "" : LOCK}<span><b>${esc(parts)}</b> · ${esc(t(TIER_NEED[tier] || TIER_NEED.paid))}</span>
        ${open ? `<span class="tpl-part-ok">${esc(t("Freigeschaltet"))}</span>` : `<a class="text-link" href="${href}">${esc(t(label))}</a>`}</li>`;
    }).join("");
    return `<div class="tpl-unlock"><b>${esc(t(locked.size || !state.me ? "So schaltest du alles frei" : "Bei dir ist alles freigeschaltet"))}</b>
      <ul>${rows}</ul>${state.me ? "" : `<p class="tpl-muted">${esc(t("Melde dich an, dann siehst du, was bei dir schon frei ist. Freie Teile kannst du immer übernehmen."))}</p>`}</div>`;
  }
  function viewHtml(tpl, inModal) {
    const tags = (tpl.topic && TOPIC_LABEL[tpl.topic] ? `<a class="chip is-topic" href="/vorlagen?thema=${esc(tpl.topic)}#galerie">${esc(t(TOPIC_LABEL[tpl.topic]))}</a>` : "")
      + STYLE_TAGS(tpl).map((g) => `<a class="chip" href="/vorlagen?stil=${esc(g)}#galerie">${esc(t(TAG_LABEL[g] || g))}</a>`).join("");
    const own = state.card && state.card.name;
    const apply = state.me
      ? `<button class="btn" type="submit" data-tpl-apply>${esc(t("Vorlage übernehmen"))}</button>`
      : `<a class="btn" href="/login?next=vorlagen">${esc(t("Anmelden und übernehmen"))}</a>`;
    const tryBtn = own && state.card.design ? `<button class="btn btn-ghost" type="button" data-tpl-try aria-pressed="false">${esc(t("Meine Karte jetzt"))}</button>` : "";
    const stats = [usesText(tpl), fill(t(tpl.likes === 1 ? "{n} Like" : "{n} Likes"), { n: num(tpl.likes) })].filter(Boolean).map(esc).join(" · ");
    const links = [
      inModal ? `<a class="tpl-text-btn" href="/vorlagen/${esc(tpl.slug)}">${esc(t("Eigene Seite"))}</a>` : "",
      `<button class="tpl-text-btn" type="button" data-tpl-copy>${esc(t("Link kopieren"))}</button>`,
      !tpl.official && tpl.creator && tpl.creator.handle ? `<a class="tpl-text-btn" href="/${esc(tpl.creator.handle)}" data-no-i18n>${esc(fill(t("@{name} besuchen"), { name: tpl.creator.handle }))}</a>` : "",
      !tpl.official && !tpl.mine && state.me ? `<button class="tpl-text-btn" type="button" data-tpl-report-open>${esc(t("Melden"))}</button>` : "",
      tpl.mine ? `<button class="tpl-text-btn is-danger" type="button" data-tpl-delete>${esc(t("Vorlage löschen"))}</button>` : "",
    ].filter(Boolean).join("");
    return `<div class="${inModal ? "tpl-modal-grid" : "wrap tpl-detail-grid"}">
      <div class="tpl-stage">
        <div class="tpl-stage-card member-xcard xcard-host" data-tpl-stage>${cardHtml(tpl, { heading: "h2" })}</div>
        <p class="tpl-muted tpl-stage-note" data-tpl-stage-note>${esc(t(own ? "Vorschau mit deiner Karte" : state.me ? "Vorschau mit einer Beispielperson. Mit eigener Karte siehst du dich selbst." : "Vorschau mit einer Beispielperson"))}</p>
      </div>
      <form class="tpl-panel" data-tpl-apply-form>
        ${inModal ? "" : `<p class="tpl-crumb"><a href="/vorlagen#galerie">${esc(t("Alle Vorlagen"))}</a></p>`}
        <p class="tpl-line">${creatorHtml(tpl)}${tpl.status === "hidden" ? `<span class="tpl-dot">·</span><span class="tpl-flag">${esc(t("Ausgeblendet, wird geprüft"))}</span>` : ""}</p>
        <h1 class="tpl-title" data-no-i18n${inModal ? ' id="tpl-modal-h"' : ""}>${esc(tName(tpl))}</h1>
        <p class="tpl-stats mono">${stats}</p>
        ${tpl.description ? `<p class="tpl-desc" data-no-i18n>${esc(tDesc(tpl))}</p>` : ""}
        <p class="tpl-tagline">${isAnimated(tpl) && !(tpl.tags || []).includes("animated") ? `<span class="is-anim">${esc(t("Animiert"))}</span>` : ""}${tags}</p>
        ${unlockBox(tpl)}
        <details class="tpl-parts"${inModal ? "" : " open"}>
          <summary>${esc(t("Übernommen werden Farben, Banner, Hintergrund, Effekt und Form."))} <span class="text-link">${esc(t("Teile wählen"))}</span></summary>
          <fieldset><legend class="sr-only">${esc(t("Was du übernimmst"))}</legend>${partRows(tpl)}</fieldset>
        </details>
        <p class="tpl-muted">${esc(t("Name, Bild, Texte und Links bleiben deine. Auf „Meine Karte“ kannst du alles jederzeit ändern."))}</p>
        <div class="tpl-small-actions">${links}</div>
        <p class="tpl-status" data-tpl-apply-status role="status"></p>
        <div class="tpl-apply-row">${likeButton(tpl)}<span class="tpl-grow"></span>${tryBtn}${apply}</div>
      </form>
    </div>`;
  }
  function renderDetail(tpl) {
    state.detail = tpl;
    detail.innerHTML = viewHtml(tpl, false);
    window.XyntalCardHtml?.hydrate?.(detail);
    document.title = `${tName(tpl)} – ${t("Vorlage für Xyntal-Karten")}`;
  }
  // ---------- Fenster beim Klick auf ein Design (Galerie, Karussell) ----------
  const modal = $("[data-tpl-modal]"), modalBody = modal && $("[data-tpl-modal-body]", modal);
  function openModal(tpl) {
    if (!modal || !tpl) return false;
    state.detail = tpl;
    modalBody.innerHTML = viewHtml(tpl, true);
    window.XyntalCardHtml?.hydrate?.(modalBody);
    if (!modal.open) modal.showModal();
    modalBody.scrollTop = 0;
    return true;
  }
  $("[data-ring-open]")?.addEventListener("click", (e) => { if (plainClick(e) && R.front >= 0 && openModal(R.items[R.front])) e.preventDefault(); });
  modal?.addEventListener("close", () => { modalBody.innerHTML = ""; if (!location.pathname.startsWith("/vorlagen/")) state.detail = null; });
  // Normaler Klick öffnet das Fenster; Strg/Cmd-Klick oder mittlere Taste öffnen wie gewohnt die eigene Seite
  const plainClick = (e) => !(e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey);
  grid?.addEventListener("click", (e) => {
    const a = e.target.closest(".tpl-card, .tpl-name a");
    if (!a || !plainClick(e)) return;
    const tpl = state.items.find((x) => x.id === a.closest(".tpl-tile")?.dataset.id);
    if (openModal(tpl)) e.preventDefault();
  });
  async function openDetail(slug) {
    $("#galerie").hidden = true; $(".tpl-head").hidden = true; detail.hidden = false;
    detail.innerHTML = `<div class="wrap"><p class="empty">${esc(t("Vorlage wird geladen …"))}</p></div>`;
    try {
      const tpl = await rpc("get_card_template", { p_slug: slug });
      if (!tpl) { detail.innerHTML = `<div class="wrap"><p class="empty">${esc(t("Diese Vorlage gibt es nicht (mehr)."))} <a class="text-link" href="/vorlagen">${esc(t("Zu allen Vorlagen"))}</a></p></div>`; return; }
      renderDetail(tpl);
    } catch (err) {
      detail.innerHTML = `<div class="wrap"><p class="empty">${esc(errorText(err))}</p></div>`;
    }
  }
  for (const root of [detail, modalBody].filter(Boolean)) {
  root.addEventListener("submit", async (e) => {
    const form = e.target.closest("[data-tpl-apply-form]");
    if (!form) return;
    e.preventDefault();
    const status = $("[data-tpl-apply-status]", form), btn = $("[data-tpl-apply]", form);
    const parts = $$('input[name="part"]:checked', form).map((i) => i.value);
    if (!parts.length) { status.textContent = t("Wähl mindestens einen Teil aus."); return; }
    btn.disabled = true; status.textContent = t("Wird übernommen …");
    try {
      const r = await rpc("apply_card_template", { p_id: state.detail.id, p_parts: parts.length === PARTS.length ? null : parts });
      const done = (r.applied || []).map((p) => t(PART_LABEL[p])).join(", ");
      const skipped = (r.skipped || []).map((p) => t(PART_LABEL[p])).join(", ");
      status.innerHTML = `${esc(done ? fill(t("Übernommen: {teile}."), { teile: done }) : t("Nichts übernommen."))}${skipped ? ` ${esc(fill(t("Noch gesperrt: {teile}."), { teile: skipped }))}` : ""} <a class="text-link" href="/meine-karte">${esc(t("Zu meiner Karte"))}</a>`;
      if (state.card && r.design) state.card.design = r.design;
    } catch (err) { status.textContent = errorText(err); }
    finally { btn.disabled = false; }
  });
  root.addEventListener("click", async (e) => {
    const tryBtn = e.target.closest("[data-tpl-try]");
    if (tryBtn) {
      // Vorher/Nachher: deine Karte, wie sie jetzt ist, gegen die Karte mit der Vorlage
      const before = tryBtn.getAttribute("aria-pressed") !== "true";
      tryBtn.setAttribute("aria-pressed", before ? "true" : "false");
      tryBtn.textContent = t(before ? "Mit Vorlage" : "Meine Karte jetzt");
      $("[data-tpl-stage-note]", root).textContent = t(before ? "So sieht deine Karte gerade aus" : "Vorschau mit deiner Karte");
      if (before) { const stage = $("[data-tpl-stage]", root); stage.innerHTML = cardHtml({ design: state.card.design || {} }, { heading: "h2" }); window.XyntalCardHtml?.hydrate?.(stage); }
      else preview(root);
      return;
    }
    if (e.target.closest("[data-tpl-copy]")) {
      const url = `${location.origin}/vorlagen/${state.detail.slug}`;
      try { await navigator.clipboard.writeText(url); e.target.textContent = t("Link kopiert"); }
      catch { prompt(t("Link zur Vorlage"), url); }
    } else if (e.target.closest("[data-tpl-report-open]")) {
      $("[data-tpl-report-status]").textContent = "";
      $("[data-tpl-report-form]").reset();
      $("[data-tpl-report]").showModal();
    } else if (e.target.closest("[data-tpl-delete]")) {
      if (!confirm(t("Vorlage wirklich löschen? Das lässt sich nicht rückgängig machen."))) return;
      try { await rpc("delete_my_card_template", { p_id: state.detail.id }); location.href = "/vorlagen#galerie"; }
      catch (err) { alertLine(errorText(err)); }
    }
  });
  // Live-Vorschau: Teile abwählen zeigt die Karte ohne sie (mit deinen bisherigen Werten)
  root.addEventListener("change", (e) => { if (e.target.name === "part") preview(root); });
  }
  function preview(root) {
    const stage = $("[data-tpl-stage]", root);
    const tb = $("[data-tpl-try]", root);
    if (tb && tb.getAttribute("aria-pressed") === "true") { tb.setAttribute("aria-pressed", "false"); tb.textContent = t("Meine Karte jetzt"); }
    const note = $("[data-tpl-stage-note]", root);
    if (note && state.card && state.card.name) note.textContent = t("Vorschau mit deiner Karte");
    const on = new Set($$('input[name="part"]:checked', root).map((i) => i.value));
    const mine = (state.card && state.card.design) || {};
    const d = state.detail.design, out = { ...mine };
    const keys = { colors: ["theme", "c1", "c2", "surface"], banner: ["banner"], bg: ["bg"], effect: ["effect", "fx", "still"], shape: ["shape", "layout"] };
    for (const p of PARTS) if (on.has(p)) { for (const k of keys[p]) { if (k in d) out[k] = d[k]; else delete out[k]; } }
    stage.innerHTML = cardHtml({ design: out }, { heading: "h2" });
    window.XyntalCardHtml?.hydrate?.(stage);
  }

  // ---------- Melden ----------
  $("[data-tpl-report-form]")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target, status = $("[data-tpl-report-status]");
    const reason = new FormData(form).get("reason");
    if (!reason) { status.textContent = t("Wähl einen Grund."); return; }
    try {
      await rpc("report_card_template", { p_id: state.detail.id, p_reason: reason });
      status.textContent = t(REPORT_TEXT);
      setTimeout(() => $("[data-tpl-report]").close(), 1200);
    } catch (err) { status.textContent = errorText(err); }
  });
  for (const d of $$(".tpl-dialog, .tpl-modal")) d.addEventListener("click", (e) => { if (e.target.closest("[data-tpl-close]") || e.target === d) d.close(); });

  // ---------- Teilen ----------
  const shareDlg = $("[data-tpl-share]"), shareForm = $("[data-tpl-share-form]");
  $("[data-tpl-share-open]")?.addEventListener("click", () => {
    if (!state.me) { location.href = "/login?next=vorlagen"; return; }
    if (!state.card || !state.card.handle) { alertLine(t("Speichere zuerst deine Karte mit Wunsch-Link auf „Meine Karte“.")); $("#notice")?.scrollIntoView({ block: "center" }); return; }
    shareForm.reset();
    $("[data-tpl-share-status]").textContent = "";
    clearShareImage();
    // Eigenes Bild nur mit freigeschaltetem Hintergrund „bild“ (Plus); sonst bleibt das Feld als Hinweis
    const field = $("[data-tpl-share-img]"), file = $("[data-tpl-share-file]");
    if (file) file.disabled = true;
    rpc("my_card_backgrounds").then((list) => {
      const ok = Array.isArray(list) && list.includes("bild");
      if (file) file.disabled = !ok;
      field?.classList.toggle("is-locked", !ok);
    }).catch(() => field?.classList.add("is-locked"));
    shareDlg.showModal();
  });
  // ---------- Eigenes Hintergrundbild ----------
  // Wird auf dem Gerät auf höchstens 752 × 1344 verkleinert (Hochformat der Karte), als WebP hochgeladen
  // (Bucket vorlagen-bilder, eigener Ordner) und dann mit share_card_template verknüpft.
  const share = { blob: null, url: "" };
  function sharePreview() {
    const prev = $("[data-tpl-share-preview]");
    if (!prev || !state.card) return;
    const design = { ...(state.card.design || {}) };
    if (share.url) { design.bg = "none"; delete design.bgimg; }
    prev.innerHTML = `<div class="member-xcard xcard-host">${cardHtml({ design }, {})}</div>`;
    window.XyntalCardHtml?.hydrate?.(prev);
    const card = prev.querySelector(".my-card");
    if (card && share.url) {
      // Lokale Vorschau: wie ein Bild-Motiv, nur mit dem gewählten Bild (data-bg bleibt „none“, damit card-bg.js es nicht ersetzt)
      card.classList.add("tpl-local-photo");
      const layer = document.createElement("span");
      layer.className = "tpl-photo-layer cbg-photo is-in";
      layer.setAttribute("aria-hidden", "true");
      layer.style.backgroundImage = `url("${share.url}")`;
      card.prepend(layer);
    }
  }
  function clearShareImage() {
    if (share.url) URL.revokeObjectURL(share.url);
    share.blob = null; share.url = "";
    const label = $("[data-tpl-share-file-label]"), clear = $("[data-tpl-share-file-clear]"), file = $("[data-tpl-share-file]");
    if (label) label.textContent = t("Bild wählen");
    if (clear) clear.hidden = true;
    if (file) file.value = "";
    sharePreview();
  }
  async function toWebp(file) {
    const bmp = await createImageBitmap(file);
    const s = Math.min(1, 752 / bmp.width, 1344 / bmp.height);
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(bmp.width * s)); c.height = Math.max(1, Math.round(bmp.height * s));
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close?.();
    for (const q of [0.86, 0.75, 0.6]) {
      const blob = await new Promise((res) => c.toBlob(res, "image/webp", q));
      if (blob && blob.type === "image/webp" && blob.size <= 3 * 1024 * 1024) return blob;
    }
    throw new Error("invalid image");
  }
  $("[data-tpl-share-file]")?.addEventListener("change", async (e) => {
    const f = e.target.files && e.target.files[0], status = $("[data-tpl-share-status]");
    if (!f) return;
    status.textContent = "";
    if (!/^image\/(png|jpeg|webp)$/.test(f.type) || f.size > 20 * 1024 * 1024) { status.textContent = t("Bitte ein JPG, PNG oder WebP bis 20 MB wählen."); e.target.value = ""; return; }
    try {
      const blob = await toWebp(f);
      if (share.url) URL.revokeObjectURL(share.url);
      share.blob = blob; share.url = URL.createObjectURL(blob);
      $("[data-tpl-share-file-label]").textContent = t("Anderes Bild");
      $("[data-tpl-share-file-clear]").hidden = false;
      sharePreview();
    } catch (err) { status.textContent = errorText(err); e.target.value = ""; }
  });
  $("[data-tpl-share-file-clear]")?.addEventListener("click", clearShareImage);
  async function uploadShareImage() {
    const { data } = await sb.auth.getUser();
    const uid = data && data.user && data.user.id;
    if (!uid) throw new Error("not authenticated");
    const path = `${uid}/${crypto.randomUUID()}.webp`;
    const { error } = await sb.storage.from("vorlagen-bilder").upload(path, share.blob, { contentType: "image/webp", upsert: false, cacheControl: "31536000" });
    if (error) throw error;
    return path;
  }
  $("[data-tpl-share-tags]")?.addEventListener("change", () => {
    const boxes = $$('[data-tpl-share-tags] input');
    const n = boxes.filter((b) => b.checked).length;
    boxes.forEach((b) => { b.disabled = !b.checked && n >= 3; });
  });
  shareForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(shareForm), status = $("[data-tpl-share-status]"), btn = $("[data-tpl-share-submit]");
    btn.disabled = true; status.textContent = t("Wird geteilt …");
    try {
      const args = { p_name: String(fd.get("name") || "").trim(), p_description: String(fd.get("description") || "").trim(), p_tags: fd.getAll("tags"), p_topic: fd.get("topic") || "abstrakt" };
      if (share.blob) { status.textContent = t("Bild wird hochgeladen …"); args.p_image = await uploadShareImage(); status.textContent = t("Wird geteilt …"); }
      const r = await rpc("share_card_template", args);
      location.href = `/vorlagen/${r.slug}`;
    } catch (err) { status.textContent = errorText(err); btn.disabled = false; }
  });

  // ---------- Eigene Vorlagen und Admin ----------
  async function renderMine() {
    const box = $("[data-tpl-mine]");
    if (!box || !state.me) return;
    let list = [];
    try { list = await rpc("my_card_templates"); } catch { return; }
    if (!Array.isArray(list) || !list.length) return;
    box.hidden = false;
    box.innerHTML = `<h2 class="tpl-h2">${esc(t("Deine Vorlagen"))}</h2><ul class="tpl-mine-list">${list.map((x) => `<li>
      <a href="/vorlagen/${esc(x.slug)}" data-no-i18n>${esc(x.name)}</a>
      <span class="mono">${usesText(x) ? `${esc(usesText(x))} · ` : ""}${HEART}${num(x.likes)}</span>
      ${x.status === "hidden" ? `<span class="tpl-flag">${esc(t("Ausgeblendet, wird geprüft"))}</span>` : ""}</li>`).join("")}</ul>`;
  }
  async function renderAdmin() {
    const box = $("[data-tpl-admin]");
    if (!box || !state.me || state.me.is_admin !== true) return;
    let list;
    try { list = await rpc("admin_card_template_reports"); } catch { return; }
    box.hidden = false;
    const reasons = { inappropriate: "Unangemessen", spam: "Spam", copy: "Kopie", other: "Anderes" };
    box.innerHTML = `<h2 class="tpl-h2">${esc(t("Gemeldete Vorlagen"))} <span class="mono">${num(list.length)}</span></h2>${list.length ? `<ul class="tpl-mine-list">${list.map((r) => `<li>
      <a href="/vorlagen/${esc(r.template.slug)}" data-no-i18n>${esc(r.template.name)}</a>
      <span class="mono">${esc(fill(t("{n} Meldungen"), { n: num(r.reports) }))}: ${Object.entries(r.reasons || {}).map(([k, v]) => `${esc(t(reasons[k] || k))} ${num(v)}`).join(", ")}</span>
      <span class="tpl-flag">${esc(r.template.status === "hidden" ? t("Ausgeblendet") : t("Sichtbar"))}</span>
      <span class="tpl-admin-actions">
        <button class="tpl-text-btn" type="button" data-admin-status="published" data-id="${esc(r.template.id)}">${esc(t("Zeigen"))}</button>
        <button class="tpl-text-btn" type="button" data-admin-status="hidden" data-id="${esc(r.template.id)}">${esc(t("Ausblenden"))}</button>
        <button class="tpl-text-btn is-danger" type="button" data-admin-status="removed" data-id="${esc(r.template.id)}">${esc(t("Entfernen"))}</button>
      </span></li>`).join("")}</ul>` : `<p class="tpl-muted">${esc(t("Keine offenen Meldungen."))}</p>`}`;
  }
  $("[data-tpl-admin]")?.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-admin-status]");
    if (!b) return;
    b.disabled = true;
    try { await rpc("admin_set_card_template_status", { p_id: b.dataset.id, p_status: b.dataset.adminStatus }); await renderAdmin(); load(true); }
    catch (err) { alertLine(errorText(err)); b.disabled = false; }
  });

  // ---------- Start ----------
  async function start() {
    try { state.me = await currentMember(); } catch { state.me = null; }
    if (state.me) {
      try {
        const [card, extras] = await Promise.all([rpc("get_my_card"), sb.rpc("get_my_card_extras").then(({ data }) => data).catch(() => null)]);
        state.card = card ? { ...card, extras } : null;
      } catch { state.card = null; }
    }
    const m = /^\/vorlagen\/([a-z0-9][a-z0-9-]{1,47})\/?$/.exec(location.pathname);
    if (m) { openDetail(m[1]); return; }
    const stil = new URLSearchParams(location.search).get("stil");
    if (stil && TAG_LABEL[stil]) {
      const r = $(`input[name="tag"][value="${stil}"]`, tools);
      if (r) { r.checked = true; state.filters.tag = stil; }
    }
    // Alte Links ?stil=tech / ?stil=creative zeigen jetzt das Thema
    const thema = new URLSearchParams(location.search).get("thema") || ({ tech: "tech", creative: "kreativ" })[stil];
    if (thema && TOPIC_LABEL[thema]) {
      const r = $(`input[name="topic"][value="${thema}"]`, tools);
      if (r) { r.checked = true; state.filters.topic = thema; }
      const s = $(`input[name="tag"][value="${stil}"]`, tools);
      if (s && (stil === "tech" || stil === "creative")) { s.checked = false; $('input[name="tag"][value=""]', tools).checked = true; state.filters.tag = ""; }
    }
    load(true);
    loadRing();
    renderMine();
    renderAdmin();
  }
  // Feste Texte der Karten kommen in der gewählten Sprache: nach einem Sprachwechsel neu aufbauen
  document.addEventListener("xyntal:lang", () => { if (state.detail && !detail.hidden) renderDetail(state.detail); else { if (R.items.length) renderRing(); renderGrid(); } });
  start();
})();
