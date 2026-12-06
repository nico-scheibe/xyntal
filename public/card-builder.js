// Xyntal – Karten-Builder: eigene Karte bauen, frei gestalten, als Bild speichern.
// Läuft auf der Startseite (Warteliste) und auf /meine-karte (mit Konto). Ohne Bibliotheken.
(() => {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  /* ---------------------------------------------------------------
     Profil-Builder: eigene Karte, frei gestaltbar, live – bleibt nur in diesem Browser
     --------------------------------------------------------------- */
  (() => {
    const form = $("[data-builder]");
    if (!form) return;
    const STORE = "xyntal-karte";
    // Mit Konto (/meine-karte): Daten kommen vom Server, nicht aus dem Browser-Speicher
    const ACCOUNT = form.hasAttribute("data-account-form");
    const listeners = [];
    const t = (de) => (window.XyntalI18n ? window.XyntalI18n.t(de) : de);
    const SUGGEST = {
      "Entwicklung": ["Swift", "React", "Python", "Flutter", "Node.js"],
      "Design": ["Figma", "UX", "Branding", "Prototyping"],
      "Gründung": ["Strategie", "Finanzen", "Pitch", "Produkt"],
      "Vertrieb": ["Akquise", "Verhandlung", "CRM", "B2B"],
      "Marketing": ["TikTok", "Content", "SEO", "Ads"],
      "Daten & KI": ["Python", "LLMs", "SQL", "Machine Learning"],
    };
    // Vorschläge der gewählten Rolle als [deutscher Ursprungswert, Anzeige in der Seitensprache]
    const suggested = () => (SUGGEST[data.role] || []).map((de) => [de, t(de)]);
    const THEMES = {
      aurora: ["#B95CFF", "#FF5FD2", "#5B8CFF", "#3FD8FF"],
      sunset: ["#FFB547", "#FF6A5C", "#FF3D8B", "#B95CFF"],
      ocean: ["#34D399", "#3FD8FF", "#5B8CFF", "#6D5BFF"],
      mono: ["#FFFFFF", "#C9C9D1", "#7A7A86", "#E4E4E7"],
    };
    const BLOCKS = { place: "Ort & Arbeitsweise", pitch: "Dein Satz", looking: "Was du suchst", skills: "Skills", stats: "Zeit & Erfahrung" };
    const DEFAULT_ORDER = ["place", "pitch", "skills", "stats", "looking"];
    // Eigene Angaben (card-extras.js): Felder (f_…) und „socials“ sind zusätzliche Bausteine der Anordnung
    const XE = window.XyntalCardExtras;
    const GRIP = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/></svg>';
    const LEVELS = ["Einsteiger", "Fortgeschritten", "Profi"];
    const DEFAULT_PITCH = "Ich baue eine KI-App für Musiker:innen.";
    const isHex = (s) => typeof s === "string" && /^#[0-9a-f]{6}$/i.test(s);
    // Effekte (card-fx.js): genau einer je Karte. Stufen wie in 20261210120000_karten_effekte.sql:
    // none/tilt immer frei, network/aurora mit vollständigem Profil, holo/edge mit einer eingeladenen Person, Paid alles.
    const EFFECTS = ["none", "tilt", "network", "aurora", "holo", "edge"];
    const FX_LABEL = { none: "Keiner", tilt: "Neigung", network: "Netzwerk", aurora: "Nordlicht", holo: "Holo-Schimmer", edge: "Lichtkante" };
    const FX_TIER = { none: "free", tilt: "free", network: "profile", aurora: "profile", holo: "invite", edge: "invite" };
    const FX_FREE = ["none", "tilt"];
    // Altdaten ohne effect: fx soft/strong ⇒ Neigung mit dieser Stärke, fx off/fehlt ⇒ kein Effekt (Stärke dezent)
    const effectOf = (d) => {
      const o = d && typeof d === "object" ? d : {};
      if (o.effect !== undefined) return { effect: EFFECTS.includes(o.effect) ? o.effect : "none", fx: o.fx === "strong" ? "strong" : "soft" };
      if (o.fx === "soft" || o.fx === "strong") return { effect: "tilt", fx: o.fx };
      return { effect: "none", fx: "soft" };
    };
    const el = {
      name: $("#bf-name"), city: $("#bf-city"), skill: $("#bf-skill"), hours: $("#bf-hours"), pitch: $("#bf-pitch"), link: $("#bf-link"),
      handle: $("#bf-handle"), handleHint: $("[data-bf-handle-hint]"), mcSite: $("[data-mc-site]"),
      skills: $("[data-bf-skills]"), suggest: $("[data-bf-suggest]"), hoursOut: $("[data-bf-hours-out]"),
      photo: $("[data-bf-photo]"), photoPick: $("[data-bf-photo-pick]"), photoPreview: $("[data-bf-photo-preview]"),
      photoLabel: $("[data-bf-photo-label]"), photoRemove: $("[data-bf-photo-remove]"),
      custom: $("[data-bf-custom]"), customSwatch: $("[data-bf-custom-swatch]"), order: $("[data-bf-order]"),
      card: $("[data-my-card]"), blocks: $("[data-mc-blocks]"), mcAvatar: $("[data-mc-avatar]"), mcName: $("[data-mc-name]"), mcRole: $("[data-mc-role]"),
      mcLevel: $("[data-mc-level]"), mcLevel2: $("[data-mc-level-2]"), mcDots: $$("[data-mc-dots] i"), mcPlace: $("[data-mc-place]"),
      mcSkills: $("[data-mc-skills]"), mcHours: $("[data-mc-hours]"), mcBar: $("[data-mc-bar]"), mcPitch: $("[data-mc-pitch]"),
      mcLooking: $("[data-mc-looking]"), mcLink: $("[data-mc-link]"),
      status: $("[data-card-status]"), save: $("[data-card-save]"), launch: $("[data-launch-card]"),
      banners: $("[data-bf-banner]"), bannerUpload: $("[data-bf-banner-upload]"), bannerRemove: $("[data-bf-banner-remove]"),
      effects: $("[data-bf-effect]"), fxLevel: $("[data-bf-fx-level]"), fxHolo: $("[data-bf-fx-holo]"), unlock: $("[data-bf-unlock]"),
      bgs: $("[data-bf-bg]"), bgHint: $("[data-bf-bg-hint]"),
      fxPlus: $("[data-bf-fx-plus]"), fxPill: $("[data-bf-fx-pill]"), fxNote: $("[data-mk-fx-note]"), fxMoment: $("[data-bf-fx-moment]"),
      roleText: $("#bf-role-text"), lookingText: $("#bf-looking-text"), fieldsList: $("[data-bf-fields]"), fieldAdd: $("[data-bf-field-add]"),
      socialsList: $("[data-bf-socials]"), socialAdd: $("[data-bf-social-add]"), dragHint: $("[data-bp-drag-hint]"),
    };
    // Banner-Vorlagen (banners.js); animierte und das eigene Bild nur mit Paid-Tarif
    const BANNERS = window.XyntalBanners;
    // Hintergründe der ganzen Karte (card-bg.js); Stufen wie card_backgrounds() in 20261218120000_karten_vorlagen.sql
    const BGX = window.XyntalCardBg;
    let data = { name: "", city: "", role: "Entwicklung", level: "Fortgeschritten", skills: [], hours: 8, mode: "Hybrid",
      looking: "Mitgründer:in", pitch: "", link: "", handle: "", photo: "", touched: false,
      theme: "aurora", c1: "#FF5FD2", c2: "#3FD8FF", surface: "dark", shape: "circle", layout: "left", effect: "none", fx: "soft", still: false, banner: "theme", bg: "none", bgimg: "", order: DEFAULT_ORDER.slice(), off: [],
      // Eigene Angaben: Rohwerte des Editors (geprüft wird beim Zeigen und Speichern über card-extras.js)
      fields: [], socials: [], roleText: "", lookingText: "",
      // Nur mit Konto (/meine-karte): Paid-Tarif und Vorschau des eigenen Banner-Bilds, nie gespeichert
      premium: false, bannerUrl: "", bannerIsVideo: false };
    if (!ACCOUNT) try {
      const saved = JSON.parse(localStorage.getItem(STORE) || "null");
      if (saved && typeof saved === "object") data = { ...data, ...saved, ...effectOf(saved), still: saved.still === true };
    } catch { /* egal */ }
    // Wunsch-Link: nur a–z, ä, ö, ü, 0–9, - und _, 3–20 Zeichen, beginnt mit Buchstabe oder Zahl.
    // NFC: ein „ü“ aus u + Trema (macOS, kopierter Text) wird ein Zeichen, sonst bliebe nur das u übrig.
    const cleanHandle = (s) => String(s || "").normalize("NFC").toLowerCase().replace(/[^a-z0-9äöü_-]/g, "").replace(/^[-_]+/, "").slice(0, 20);
    const validHandle = (s) => /^[a-z0-9äöü][a-z0-9äöü_-]{2,19}$/.test(s);
    const extraBlocks = () => (XE ? ["socials", ...(Array.isArray(data.fields) ? data.fields : []).map((f) => f.id)] : []);
    // Werte absichern (aus dem Browser-Speicher oder vom Server)
    function normalize() {
      if (!THEMES[data.theme] && data.theme !== "custom") data.theme = "aurora";
      if (!isHex(data.c1)) data.c1 = "#FF5FD2";
      if (!isHex(data.c2)) data.c2 = "#3FD8FF";
      if (!LEVELS.includes(data.level)) data.level = "Fortgeschritten";
      if (!["Remote", "Hybrid", "Vor Ort"].includes(data.mode)) data.mode = "Hybrid";
      if (!["dark", "light"].includes(data.surface)) data.surface = "dark";
      if (!["circle", "rounded"].includes(data.shape)) data.shape = "circle";
      if (!["left", "center"].includes(data.layout)) data.layout = "left";
      if (!EFFECTS.includes(data.effect)) data.effect = "none";
      if (!["soft", "strong"].includes(data.fx)) data.fx = "soft";
      data.still = data.still === true;
      if (!BANNERS || !BANNERS.valid(data.banner)) data.banner = "theme";
      data.bg = BGX ? BGX.valid(data.bg) : "none";
      // Eigenes Bild (bg „bild“, nur aus einer Vorlage): Pfad im Bucket vorlagen-bilder; ohne Bild kein „bild“
      data.bgimg = BGX && BGX.validImg ? BGX.validImg(data.bgimg) : "";
      if (data.bg === "bild" && !data.bgimg) data.bg = "none";
      data.premium = data.premium === true;
      if (typeof data.bannerUrl !== "string" || !/^(blob:|https:\/\/)/.test(data.bannerUrl)) data.bannerUrl = "";
      data.bannerIsVideo = data.bannerIsVideo === true && data.bannerUrl !== "";
      const ids = new Set();
      data.fields = XE && Array.isArray(data.fields) ? data.fields.filter((f) => f && XE.FIELD_ID.test(f.id) && !ids.has(f.id) && ids.add(f.id)).slice(0, XE.MAX.fields)
        .map((f) => ({ id: f.id, label: String(f.label ?? "").slice(0, XE.MAX.label), text: String(f.text ?? "").slice(0, XE.MAX.text) })) : [];
      data.socials = XE && Array.isArray(data.socials) ? data.socials.filter((s) => typeof s === "string").slice(0, XE.MAX.socials).map((s) => s.slice(0, XE.MAX.url)) : [];
      data.roleText = XE && typeof data.roleText === "string" ? data.roleText.slice(0, XE.MAX.role) : "";
      data.lookingText = XE && typeof data.lookingText === "string" ? data.lookingText.slice(0, XE.MAX.looking) : "";
      const extra = extraBlocks(), valid = (b) => !!BLOCKS[b] || extra.includes(b);
      if (!Array.isArray(data.order)) data.order = [];
      data.order = data.order.filter(valid).concat(DEFAULT_ORDER, extra).filter((b, i, a) => a.indexOf(b) === i);
      data.off = Array.isArray(data.off) ? data.off.filter(valid) : [];
      if (typeof data.photo !== "string" || !/^(data:image\/|blob:|https:\/\/)/.test(data.photo)) data.photo = "";
      data.photoIsVideo = data.photoIsVideo === true && data.photo !== "";
      for (const k of ["name", "city", "pitch", "link", "handle"]) if (typeof data[k] !== "string") data[k] = "";
      data.handle = cleanHandle(data.handle);
      if (!Array.isArray(data.skills)) data.skills = [];
      data.skills = data.skills.filter((x) => typeof x === "string").slice(0, 4);
      data.hours = Math.max(2, Math.min(40, Number(data.hours) || 8));
    }
    normalize();
    // Freischalt-Stand (my_card_effects über meine-karte.js). Ohne Konto: nur none/tilt.
    // saved = gespeicherter Effekt der Karte (bleibt immer wählbar), lastFree = zuletzt gewählter freier Effekt.
    const fx = { status: ACCOUNT ? "loading" : "anon", info: null, saved: null, lastFree: data.effect, hooks: null,
      inviteUrl: "", fresh: new Set(), dismissed: new Set(), marked: new Set(), copied: 0, boxKey: "", tilesKey: "" };
    function unlockedList() { return fx.status === "ok" && fx.info ? fx.info.unlocked : FX_FREE; }
    function owned(e) { return unlockedList().includes(e) || (!!fx.saved && e === fx.saved); }
    function isPreview() { return !owned(data.effect); }
    // Effekt, der gespeichert und exportiert wird: nie eine Vorschau
    function keptEffect() {
      if (!isPreview()) return data.effect;
      if (owned(fx.lastFree)) return fx.lastFree;
      return fx.saved && EFFECTS.includes(fx.saved) ? fx.saved : "none";
    }
    // Hintergrund: freigeschaltet laut my_card_backgrounds (meine-karte.js); ohne Antwort die freien, mit Paid auch die Paid-Stufe.
    // Wie bei Effekten bleibt der gespeicherte immer wählbar, gesperrte lassen sich ausprobieren, gespeichert wird nie eine Vorschau.
    const bgs = { unlocked: null, saved: "none", lastFree: data.bg, tilesKey: "" };
    const bgTier = (id) => (BGX ? (BGX.LIST.find((b) => b.id === id) || {}).tier || "free" : "free");
    function bgOwned(id) {
      if (id === "none" || id === bgs.saved) return true;
      if (bgs.unlocked) return bgs.unlocked.includes(id);
      return bgTier(id) === "free" || (bgTier(id) === "paid" && data.premium);
    }
    function keptBg() {
      if (bgOwned(data.bg)) return data.bg;
      return bgOwned(bgs.lastFree) ? bgs.lastFree : bgs.saved;
    }
    const siteText = () => (validHandle(data.handle) ? `xyntal.com/${data.handle}` : "xyntal.com");

    const colors = () => (data.theme === "custom" ? [data.c1, data.c2] : THEMES[data.theme]);
    const cssGrad = () => `linear-gradient(120deg, ${colors().map((c, k, a) => `${c} ${Math.round((k / (a.length - 1)) * 100)}%`).join(", ")})`;

    // Link: nur echte Webadressen, angezeigt ohne https:// und www.
    const linkUrl = (raw) => {
      const s = (raw || "").trim();
      if (!s) return "";
      try {
        const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
        return /^[^.\s]+(\.[^.\s]+)+$/.test(u.hostname) ? u.href.slice(0, 200) : "";
      } catch { return ""; }
    };
    const linkLabel = (href) => href.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "").slice(0, 40);
    const placeText = () => [data.city.trim(), t(data.mode)].filter(Boolean).join(" · ");
    const shown = (b) => !data.off.includes(b);
    const oneLine = (s) => String(s || "").replace(/\s+/g, " ").trim();
    // Gültige Socials in Editor-Reihenfolge; k = Position in data.socials
    const validSocials = () => {
      if (!XE) return [];
      const seen = new Set();
      return data.socials.map((s, k) => ({ url: XE.url(s), k })).filter((v) => v.url && !seen.has(v.url) && seen.add(v.url)).slice(0, XE.MAX.socials);
    };
    const extrasNow = () => (XE ? XE.clean({ fields: data.fields, socials: data.socials, role_text: data.roleText, looking_text: data.lookingText })
      : { fields: [], socials: [], role_text: "", looking_text: "" });
    // Name eines Bausteins in der Anordnung (eigene Felder: Titel oder Textanfang)
    const blockLabel = (b) => {
      if (BLOCKS[b]) return t(BLOCKS[b]);
      if (b === "socials") return validSocials().length ? t("Socials") : `${t("Socials")} (${t("noch leer")})`;
      const f = data.fields.find((x) => x.id === b);
      return (f && (oneLine(f.label) || oneLine(f.text).slice(0, 28))) || t("Eigenes Feld");
    };

    const radio = (name) => $(`input[name="${name}"]:checked`, form)?.value;
    const persist = () => {
      if (!data.touched) return;
      listeners.forEach((fn) => { try { fn({ ...data }); } catch { /* egal */ } });
      if (ACCOUNT) return;
      const box = $("[data-share-card]"); if (box) box.hidden = false;
      const draft = { ...data, effect: keptEffect() };
      try { localStorage.setItem(STORE, JSON.stringify(draft)); }
      catch { try { localStorage.setItem(STORE, JSON.stringify({ ...draft, photo: "" })); } catch { /* egal */ } }
    };

    function renderChips() {
      $$(".bf-chip", el.skills).forEach((c) => c.remove());
      data.skills.forEach((s, k) => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "bf-chip"; b.dataset.k = k;
        // Skill-Name ist Nutzertext und wird nie übersetzt; „entfernen“ für Screenreader schon.
        b.innerHTML = `<span data-no-i18n>${esc(s)}</span><span aria-hidden="true">×</span><span class="sr-only"> entfernen</span>`;
        el.skills.insertBefore(b, el.skill);
      });
      el.skill.hidden = data.skills.length >= 4;
      // Vorschläge in der Seitensprache: Angezeigt wird der übersetzte Wert, und genau der wird gespeichert
      // (wie ein selbst eingetippter Skill). Schon vorhanden = angezeigter oder deutscher Ursprungswert, ohne Groß-/Kleinschreibung.
      const have = new Set(data.skills.map((s) => s.toLowerCase()));
      const opts = suggested().filter(([de, shown]) => !have.has(shown.toLowerCase()) && !have.has(de.toLowerCase())).slice(0, 4);
      el.suggest.innerHTML = data.skills.length >= 4 ? "" : opts.map(([, s]) => `<button type="button" data-no-i18n data-add="${esc(s)}">+ ${esc(s)}</button>`).join("");
    }

    function renderPhoto() {
      if (!el.photoPreview) return;
      const has = !!data.photo;
      el.photoPreview.innerHTML = has
        ? (data.photoIsVideo ? `<video src="${data.photo}" muted loop autoplay playsinline aria-hidden="true"></video>` : `<img src="${data.photo}" alt="">`)
        : '<svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
      if (el.photoLabel) el.photoLabel.textContent = t(has ? "Foto ändern" : "Foto hinzufügen");
      if (el.photoRemove) el.photoRemove.hidden = !has;
    }

    let pointerDrag = null;
    let keyboardGrabbed = "";
    let keyboardPreviousOrder = null;
    const flipAnimations = new WeakMap();

    function captureLayout(root, selector) {
      return new Map($$(selector, root).map((node) => [node, node.getBoundingClientRect()]));
    }

    function animateLayout(root, previous, { skip = null, duration = 360 } = {}) {
      if (still) return;
      for (const [node, first] of previous) {
        if (node === skip || !node.isConnected) continue;
        const last = node.getBoundingClientRect();
        const y = first.top - last.top;
        if (Math.abs(y) < 1) continue;
        flipAnimations.get(node)?.cancel();
        const animation = node.animate(
          [{ transform: `translateY(${y}px)` }, { transform: "translateY(0)" }],
          { duration, easing: "cubic-bezier(.22, 1, .36, 1)" }
        );
        flipAnimations.set(node, animation);
      }
    }

    function animateCardOrder() {
      const previous = captureLayout(el.blocks, "[data-block]");
      render(false);
      animateLayout(el.blocks, previous, { duration: 680 });
    }

    function settleDraggedItem(item) {
      if (still || !item?.isConnected) return;
      item.animate(
        [{ transform: "scale(1.018)" }, { transform: "scale(1)" }],
        { duration: 380, easing: "cubic-bezier(.22, 1, .36, 1)" }
      );
    }

    // Ziehen zum Sortieren: Listen im Editor (Griff, auch Touch) und die Vorschau (mouseOnly: nur Maus/Stift,
    // damit Wischen auf dem Handy die Seite scrollt). axis "y" für Listen, "xy" für umbrechende Reihen.
    // onEnd(items, moved) bekommt die neue Reihenfolge und darf einen Selektor zum Fokussieren zurückgeben.
    function sortable(root, { item, handle, onEnd, axis = "y", mouseOnly = false, keys = false, start, stop }) {
      if (!root) return;
      if (getComputedStyle(root).position === "static") root.style.position = "relative";
      const items = () => [...root.children].filter((n) => n.matches(item));
      let drag = null;
      const focusAfter = (sel) => { if (sel) $(sel, root)?.focus(); };
      function move(e) {
        const d = drag;
        if (!d || d.id !== e.pointerId) return;
        if (!d.moved) {
          if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
          d.moved = true; root.classList.add("is-dragging"); d.it.classList.add("is-dragging"); start?.();
        }
        e.preventDefault();
        const r = root.getBoundingClientRect(), x = e.clientX - r.left - root.clientLeft, y = e.clientY - r.top - root.clientTop;
        const list = items(), others = list.filter((n) => n !== d.it && !n.hidden);
        const target = others.find((o) => (axis === "y" ? y < o.offsetTop + o.offsetHeight / 2
          : y < o.offsetTop || (y < o.offsetTop + o.offsetHeight && x < o.offsetLeft + o.offsetWidth / 2))) || null;
        const i = list.indexOf(d.it);
        if (target ? list.slice(i + 1).find((n) => !n.hidden) === target : !list.slice(i + 1).some((n) => !n.hidden)) return;
        const previous = captureLayout(root, item);
        if (target) root.insertBefore(d.it, target); else list[list.length - 1].after(d.it);
        animateLayout(root, previous, { skip: d.it, duration: 320 });
      }
      function end(e, cancelled) {
        const d = drag;
        if (!d || d.id !== e.pointerId) return;
        drag = null;
        removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", cancel);
        root.classList.remove("is-dragging"); d.it.classList.remove("is-dragging");
        if (d.moved && cancelled) d.before.forEach((n) => root.append(n));
        else if (d.moved) { focusAfter(onEnd(items(), d.it)); settleDraggedItem(d.it); }
        stop?.();
      }
      const up = (e) => end(e, false), cancel = (e) => end(e, true);
      root.addEventListener("pointerdown", (e) => {
        if (e.xySorted || drag || (mouseOnly && e.pointerType === "touch") || (e.pointerType === "mouse" && e.button !== 0)) return;
        if (e.target.closest("input, textarea, [data-x-del]")) return;
        const h = e.target.closest(handle), it = h && h.closest(item);
        if (!it || it.parentNode !== root) return;
        e.xySorted = true;
        if (mouseOnly) e.preventDefault();
        drag = { id: e.pointerId, it, x: e.clientX, y: e.clientY, moved: false, before: items() };
        addEventListener("pointermove", move, { passive: false }); addEventListener("pointerup", up); addEventListener("pointercancel", cancel);
      });
      if (keys) root.addEventListener("keydown", (e) => {
        const h = e.target.closest(handle), it = h && h.closest(item);
        const dir = e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : 0;
        if (!it || !dir || it.parentNode !== root) return;
        e.preventDefault();
        const list = items(), j = list.indexOf(it) + dir;
        if (j < 0 || j >= list.length) return;
        const previous = captureLayout(root, item);
        if (dir < 0) list[j].before(it); else list[j].after(it);
        animateLayout(root, previous, { duration: 280 });
        h.focus();
        focusAfter(onEnd(items(), it));
      });
    }

    function renderOrder(focusSel) {
      el.order.setAttribute("data-no-i18n", "");
      el.order.innerHTML = data.order.map((b) => `<li data-order-item="${b}" class="${shown(b) ? "" : "is-off"}${keyboardGrabbed === b ? " is-grabbed" : ""}">
          <label><input type="checkbox" data-show="${b}"${shown(b) ? " checked" : ""}><span class="check-box" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7"/></svg></span><span>${esc(blockLabel(b))}</span></label>
          <button type="button" class="bf-drag-handle" data-drag-handle="${b}" aria-pressed="${keyboardGrabbed === b}" aria-keyshortcuts="Space ArrowUp ArrowDown Escape" aria-label="${esc(blockLabel(b))}: ${esc(t("Mit Leertaste greifen und mit den Pfeiltasten verschieben"))}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/></svg></button>
        </li>`).join("");
      if (focusSel) {
        $(focusSel, el.order)?.focus();
      }
    }

    function finishReorder(focusSelector) {
      data.order = $$('[data-order-item]', el.order).map((item) => item.dataset.orderItem);
      data.touched = true;
      persist();
      if (focusSelector) $(focusSelector, el.order)?.focus();
      animateCardOrder();
      el.status.textContent = t("Reihenfolge aktualisiert.");
    }

    function moveOrderItem(block, direction) {
      const from = data.order.indexOf(block), to = from + direction;
      if (from < 0 || to < 0 || to >= data.order.length) return false;
      data.order.splice(to, 0, data.order.splice(from, 1)[0]);
      const previousList = captureLayout(el.order, "[data-order-item]");
      const item = $(`[data-order-item="${block}"]`, el.order);
      const neighbor = $$('[data-order-item]', el.order)[to + (direction < 0 ? 1 : 0)];
      el.order.insertBefore(item, direction < 0 ? neighbor : neighbor?.nextElementSibling || null);
      animateLayout(el.order, previousList, { duration: 280 });
      $(`[data-drag-handle="${block}"]`, el.order)?.focus();
      animateCardOrder();
      return true;
    }

    // Auswahl: kleine Vorschau je Vorlage, gesperrt ohne Paid-Tarif
    function renderBannerChoices() {
      if (!el.banners || !BANNERS) return;
      el.banners.innerHTML = BANNERS.LIST.map((b) => {
        const locked = b.premium && !data.premium;
        const tag = b.premium ? `<span class="bf-btag">${esc(locked || !b.animated ? "Plus" : t("Animiert"))}</span>` : "";
        return `<label class="${locked ? "is-locked" : ""}" title="${esc(locked ? t("Ab Plus") : t(b.label))}">
          <input type="radio" name="banner" value="${b.id}"${b.id === data.banner ? " checked" : ""}${locked ? " disabled" : ""}>
          <span class="my-card bf-bsw" data-banner="${b.id}" aria-hidden="true"><span class="mc-cover"></span></span>${tag}
          <span>${esc(t(b.label))}</span></label>`;
      }).join("");
    }
    function renderBanner() {
      const c = el.card;
      const shown = BANNERS ? BANNERS.effective(data.banner, data.premium, !!data.bannerUrl) : "theme";
      c.dataset.banner = shown;
      if (BANNERS) BANNERS.showFile(c.querySelector(".mc-cover"), data.bannerUrl, data.bannerIsVideo);
      if (el.banners) {
        for (const sw of el.banners.querySelectorAll(".bf-bsw")) {
          sw.style.setProperty("--tg", cssGrad()); sw.style.setProperty("--t1", colors()[0]);
          if (sw.dataset.banner === "image" && data.bannerUrl && BANNERS)
            BANNERS.showFile(sw.querySelector(".mc-cover"), data.bannerUrl, data.bannerIsVideo);
        }
      }
      if (el.bannerUpload) el.bannerUpload.hidden = !(data.premium && data.banner === "image");
      if (el.bannerRemove) el.bannerRemove.hidden = !data.bannerUrl;
    }

    /* ---- Effekte: Kacheln, Freischalt-Box, Vorschau, Freischalt-Moment ----
       Alle Texte per textContent (Daten aus my_card_effects nie als HTML). Die Container tragen data-no-i18n:
       übersetzt wird hier mit t()/tk() und bei „xyntal:lang“ neu gezeichnet. */
    const lang = () => (document.documentElement.lang === "en" ? "en" : "de");
    // Eigener Schlüssel, wenn derselbe deutsche Text anderswo anders übersetzt wird (z. B. „Einladung“)
    const tk = (key, de) => { const en = lang() === "en" && window.XYNTAL_EN ? window.XYNTAL_EN[key] : undefined; return typeof en === "string" ? en : t(de); };
    const fxName = (e) => t(FX_LABEL[e] || FX_LABEL.none);
    const fill = (tpl, map) => Object.keys(map).reduce((out, k) => out.split(`{${k}}`).join(map[k]), tpl);
    const node = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
    const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
    const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
    const fxBlocked = () => fx.status === "ok" && fx.info && fx.info.blocked;
    const fxPremium = () => fx.status === "ok" && fx.info && fx.info.premium && !fx.info.blocked;
    const tierOf = (e) => FX_TIER[e] || "free";
    function fxTooltip(e) {
      if (owned(e)) return fxName(e);
      if (fxBlocked()) return t("Für dein Konto gerade nicht verfügbar.");
      const tpl = tierOf(e) === "invite"
        ? t("{effekt} – frei, sobald eine Person dabei ist, die du eingeladen hast. Tippen zum Ausprobieren.")
        : t("{effekt} – frei mit vollständigem Profil. Tippen zum Ausprobieren.");
      return fill(tpl, { effekt: fxName(e) });
    }

    // Antwort von my_card_effects absichern (nur bekannte Werte, Zahlen begrenzt)
    const KEYS = ["headline", "about", "offer_seek", "link"];
    const num = (v, max) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
    function cleanInfo(raw) {
      const r = raw && typeof raw === "object" ? raw : {};
      const p = r.profile && typeof r.profile === "object" ? r.profile : {}, i = r.invite && typeof r.invite === "object" ? r.invite : {};
      const unlocked = Array.isArray(r.unlocked) ? EFFECTS.filter((e) => r.unlocked.includes(e)) : [];
      return {
        unlocked: unlocked.concat(FX_FREE.filter((e) => !unlocked.includes(e))),
        premium: r.premium === true, blocked: r.blocked === true,
        profile: {
          done: num(p.done, 4), reached: p.reached === true,
          missing: (Array.isArray(p.missing) ? p.missing : []).filter((m) => m && KEYS.includes(m.key)).slice(0, 4).map((m) => ({
            key: m.key, de: String(m.label_de || "").slice(0, 80), en: String(m.label_en || "").slice(0, 80), chars: num(m.chars_missing, 2000),
          })),
        },
        invite: { invited: num(i.invited, 999), joined: num(i.joined, 999), reached: i.reached === true },
        seen: Array.isArray(r.seen) ? r.seen.filter((x) => x === "profile" || x === "invite") : [],
      };
    }

    // Kacheln: kleine .my-card mit Kartenfarben und Banner, im Ruhezustand Standbild (data-still)
    function renderEffectChoices() {
      if (!el.effects) return;
      const blocked = fxBlocked(), premium = fxPremium();
      el.effects.replaceChildren(...EFFECTS.map((e) => {
        const locked = !owned(e), off = locked && blocked;
        const label = node("label", `bf-fxt${locked ? " is-locked" : ""}${off ? " is-blocked" : ""}`);
        label.title = fxTooltip(e);
        const input = node("input"); input.type = "radio"; input.name = "effect"; input.value = e;
        input.checked = e === data.effect; input.disabled = off;
        const card = node("span", "my-card bf-bsw bf-fxsw");
        card.setAttribute("aria-hidden", "true");
        card.dataset.effect = e; card.dataset.still = "true";
        card.append(node("span", "mc-cover"));
        label.append(input, card);
        const isNew = !locked && fx.fresh.has(tierOf(e));
        if (isNew || (locked && !premium && tierOf(e) !== "free")) {
          const chip = node("span", `bf-btag bf-fxtag${isNew ? " is-new" : ""}`);
          chip.setAttribute("role", "img");
          chip.setAttribute("aria-label", isNew ? t("Neu") : fxTooltip(e));
          if (!isNew) chip.innerHTML = LOCK;
          if (!off) chip.append(node("span", "", isNew ? t("Neu") : tierOf(e) === "invite" ? tk("Einladung (Effekt-Stufe)", "Einladung") : t("Profil")));
          label.append(chip);
        }
        label.append(node("span", "bf-fxname", fxName(e)));
        return label;
      }));
      fx.tilesKey = "";
      updateEffectTiles();
    }
    function updateEffectTiles() {
      if (!el.effects) return;
      const shownBanner = BANNERS ? BANNERS.effective(data.banner, data.premium, !!data.bannerUrl) : "theme";
      const key = [data.theme, data.c1, data.c2, data.surface, data.fx, shownBanner, data.bannerUrl, data.bannerIsVideo].join("|");
      if (fx.tilesKey === key) return;
      fx.tilesKey = key;
      for (const sw of $$(".bf-fxsw", el.effects)) {
        sw.style.setProperty("--tg", cssGrad()); sw.style.setProperty("--t1", colors()[0]);
        sw.dataset.theme = data.theme; sw.dataset.surface = data.surface; sw.dataset.fx = data.fx;
        // Ein Banner-Video läuft nicht sechsmal mit: die Kachel zeigt dann den Farbverlauf
        const img = shownBanner === "image" && data.bannerUrl && !data.bannerIsVideo;
        sw.dataset.banner = shownBanner === "image" && !img ? "theme" : shownBanner;
        if (BANNERS) BANNERS.showFile(sw.querySelector(".mc-cover"), img ? data.bannerUrl : "", false);
      }
    }
    // Bewegung nur bei Hover (Maus/Stift) oder Tastaturfokus; Touch bleibt Standbild
    const tileCard = (target) => target && target.closest && target.closest(".bf-fxt")?.querySelector(".bf-fxsw");
    const wake = (card, on) => { if (!card) return; if (on) delete card.dataset.still; else if (!card.dataset.demo) card.dataset.still = "true"; };
    if (el.effects) {
      el.effects.addEventListener("pointerover", (e) => { if (e.pointerType === "mouse" || e.pointerType === "pen") wake(tileCard(e.target), true); });
      el.effects.addEventListener("pointerout", (e) => {
        const card = tileCard(e.target);
        if (card && !(e.relatedTarget && card.closest(".bf-fxt").contains(e.relatedTarget))) wake(card, false);
      });
      el.effects.addEventListener("focusin", (e) => { if (e.target.matches && e.target.matches(":focus-visible")) wake(tileCard(e.target), true); });
      el.effects.addEventListener("focusout", (e) => wake(tileCard(e.target), false));
    }

    // Hintergründe: Kacheln wie bei den Effekten (kleine .my-card, Standbild, Bewegung bei Hover/Fokus)
    const BG_TIER_LABEL = { paid: "Plus", trust4: "Vorbild", mythic: "Mythisch" };
    function bgTooltip(id) {
      const b = BGX && BGX.LIST.find((x) => x.id === id);
      const name = b ? t(b.label) : id;
      if (bgOwned(id)) return name;
      const tier = bgTier(id);
      return tier === "paid" ? fill(t("{name} – mit Plus. Tippen zum Ausprobieren."), { name })
        : tier === "trust4" ? fill(t("{name} – für die Vertrauensstufe Vorbild. Tippen zum Ausprobieren."), { name })
        : fill(t("{name} – mit einem mythischen Abzeichen. Tippen zum Ausprobieren."), { name });
    }
    function renderBgChoices() {
      if (!el.bgs || !BGX) return;
      // Versteckte (eigenes Bild) nur, wenn die Karte sie hat
      el.bgs.replaceChildren(...BGX.LIST.filter((b) => !b.hidden || b.id === data.bg || b.id === bgs.saved).map((b) => {
        const locked = !bgOwned(b.id);
        const label = node("label", `bf-fxt${locked ? " is-locked" : ""}`);
        label.title = bgTooltip(b.id);
        const input = node("input"); input.type = "radio"; input.name = "bg"; input.value = b.id;
        input.checked = b.id === data.bg;
        const card = node("span", "my-card bf-bsw bf-fxsw bf-bgsw");
        card.setAttribute("aria-hidden", "true");
        card.dataset.bg = b.id; card.dataset.still = "true";
        if (b.id === "bild" && data.bgimg) card.dataset.bgimg = data.bgimg;
        card.append(node("span", "mc-cover"));
        label.append(input, card);
        if (locked) {
          const chip = node("span", "bf-btag bf-fxtag");
          chip.setAttribute("role", "img"); chip.setAttribute("aria-label", bgTooltip(b.id));
          chip.innerHTML = LOCK;
          chip.append(node("span", "", t(BG_TIER_LABEL[b.tier] || "Plus")));
          label.append(chip);
        }
        label.append(node("span", "bf-fxname", t(b.label)));
        return label;
      }));
      bgs.tilesKey = "";
      updateBgTiles();
    }
    function updateBgTiles() {
      if (!el.bgs) return;
      if (el.bgHint) el.bgHint.hidden = bgOwned(data.bg);
      const key = [data.theme, data.c1, data.c2, data.surface].join("|");
      if (bgs.tilesKey === key) return;
      bgs.tilesKey = key;
      for (const sw of $$(".bf-bgsw", el.bgs)) {
        sw.style.setProperty("--tg", cssGrad()); sw.style.setProperty("--t1", colors()[0]);
        sw.dataset.theme = data.theme; sw.dataset.surface = data.surface;
      }
    }
    if (el.bgs) {
      el.bgs.addEventListener("pointerover", (e) => { if (e.pointerType === "mouse" || e.pointerType === "pen") wake(tileCard(e.target), true); });
      el.bgs.addEventListener("pointerout", (e) => {
        const card = tileCard(e.target);
        if (card && !(e.relatedTarget && card.closest(".bf-fxt").contains(e.relatedTarget))) wake(card, false);
      });
      el.bgs.addEventListener("focusin", (e) => { if (e.target.matches && e.target.matches(":focus-visible")) wake(tileCard(e.target), true); });
      el.bgs.addEventListener("focusout", (e) => wake(tileCard(e.target), false));
    }

    // Freischalt-Box: Weg zu den gesperrten Effekten
    function renderUnlock() {
      const box = el.unlock;
      if (!box) return;
      const preview = isPreview(), premium = fxPremium(), blocked = fxBlocked();
      const info = fx.status === "ok" ? fx.info : null;
      const anyLocked = EFFECTS.some((e) => !owned(e));
      if (el.fxPlus) el.fxPlus.hidden = !premium;
      const show = !premium && !blocked && (anyLocked || preview);
      const key = [show, preview && data.effect, fx.status, lang(), JSON.stringify(info), fx.inviteUrl, fx.copied].join("|");
      if (key === fx.boxKey) return;
      fx.boxKey = key;
      box.hidden = !show;
      if (!show) { box.replaceChildren(); return; }
      const tier = preview ? tierOf(data.effect) : "";
      const parts = [];
      const head = node("p", "bf-unlock-head", preview
        ? fill(tier === "invite" ? t("{effekt} gehört dir, sobald eine Person dabei ist, die du eingeladen hast.") : t("{effekt} gehört dir, sobald dein Profil vollständig ist."), { effekt: fxName(data.effect) })
        : t("Mehr Effekte freischalten"));
      parts.push(head);
      if (fx.status === "loading") {
        const sk = node("div", "bf-unlock-skel"); sk.setAttribute("aria-hidden", "true");
        sk.append(node("i"), node("i"), node("i"));
        parts.push(sk);
      } else if (fx.status === "error") {
        const row = node("div", "bf-unlock-row is-error");
        row.append(node("p", "bf-hint is-error", t("Wir konnten deinen Fortschritt gerade nicht laden.")));
        const retry = node("button", "btn btn-glass btn-sm", t("Erneut laden")); retry.type = "button"; retry.dataset.fxRetry = "";
        row.append(retry);
        parts.push(row);
      } else {
        // Profil
        const pr = node("div", `bf-unlock-row${tier === "profile" ? " is-hl" : ""}${info && info.profile.reached ? " is-done" : ""}`);
        if (info) {
          const title = node("p", "bf-unlock-title", fill(t("Profil: {d} von 4 erledigt"), { d: String(info.profile.done) }));
          pr.append(title);
          const bar = node("span", "bf-unlock-bar"); bar.setAttribute("aria-hidden", "true");
          for (let k = 0; k < 4; k++) bar.append(node("i", k < info.profile.done ? "on" : ""));
          pr.append(bar);
          if (info.profile.reached) pr.append(doneBadge());
          else {
            const list = info.profile.missing.map((m) => {
              const label = (lang() === "en" ? m.en : m.de) || m.de || m.en;
              return m.chars > 0 ? `${label} ${fill(t("(noch {n} Zeichen)"), { n: String(m.chars) })}` : label;
            }).filter(Boolean);
            if (list.length) pr.append(node("p", "bf-hint", `${t("Noch offen:")} ${list.join(", ")}`));
            const first = info.profile.missing[0];
            const a = node("a", "btn btn-glass btn-sm", t("Profil ergänzen"));
            a.href = `profil?feld=${first ? first.key : "headline"}#profile`;
            pr.append(a);
          }
        } else {
          // Ohne Konto: nur der Weg
          pr.append(node("p", "bf-unlock-title", t("Profil")));
          const a = node("a", "btn btn-glass btn-sm", t("Profil ergänzen")); a.href = "profil#profile"; pr.append(a);
        }
        parts.push(pr);
        // Einladung
        const ir = node("div", `bf-unlock-row${tier === "invite" ? " is-hl" : ""}${info && info.invite.reached ? " is-done" : ""}`);
        if (info) {
          ir.append(node("p", "bf-unlock-title", fill(t("Einladung: {j} von 1"), { j: String(Math.min(1, info.invite.joined)) })));
        } else ir.append(node("p", "bf-unlock-title", tk("Einladung (Effekt-Stufe)", "Einladung")));
        if (info && info.invite.reached) ir.append(doneBadge());
        else {
          const n = info ? info.invite.invited : 0;
          ir.append(node("p", "bf-hint", n > 0
            ? fill(t(n === 1 ? "{n} Person eingeladen · noch nicht dabei" : "{n} Personen eingeladen · noch niemand dabei"), { n: String(n) })
            : t("Lade eine Person ein. Sobald sie dabei ist, gehören beide Effekte dir.")));
          if (fx.inviteUrl) {
            const b = node("button", "btn btn-glass btn-sm", fx.copied ? t("Kopiert") : t("Einladungslink kopieren"));
            b.type = "button"; b.dataset.fxCopy = "";
            ir.append(b);
          } else {
            const a = node("a", "text-link", t("Zu deinen Einladungen →")); a.href = "profil#invite-head"; ir.append(a);
          }
        }
        parts.push(ir);
        const plus = node("p", "bf-unlock-plus");
        const pa = node("a", "text-link", t("Oder alle sofort mit Plus")); pa.href = "preise";
        plus.append(pa);
        parts.push(plus);
      }
      if (preview) {
        const end = node("button", "btn btn-glass btn-sm bf-unlock-end", t("Vorschau beenden")); end.type = "button"; end.dataset.fxEnd = "";
        parts.push(end);
      }
      box.classList.toggle("is-preview", preview);
      box.replaceChildren(...parts);
    }
    function doneBadge() {
      const b = node("span", "bf-unlock-done");
      b.innerHTML = CHECK;
      b.append(node("span", "", t("Erledigt")));
      return b;
    }
    function setEffect(e) {
      data.effect = e; data.touched = true;
      if (owned(e)) fx.lastFree = e;
      $$('input[name="effect"]', form).forEach((r) => { r.checked = r.value === e; });
      persist(); render();
    }
    el.unlock?.addEventListener("click", async (e) => {
      const btn = e.target.closest("button");
      if (!btn) return;
      if (btn.hasAttribute("data-fx-end")) { setEffect(keptEffect()); $(`input[name="effect"][value="${data.effect}"]`, form)?.focus(); }
      else if (btn.hasAttribute("data-fx-retry")) loadEffects();
      else if (btn.hasAttribute("data-fx-copy") && fx.inviteUrl) {
        try { await navigator.clipboard.writeText(fx.inviteUrl); }
        catch { el.status.textContent = fx.inviteUrl; return; }
        clearTimeout(fx.copied); fx.copied = setTimeout(() => { fx.copied = 0; renderUnlock(); }, 2000);
        renderUnlock(); $("[data-fx-copy]", el.unlock)?.focus();
      }
    });

    // Freischalt-Moment: einmal pro Konto und Stufe (serverseitig gemerkt)
    function renderMoment() {
      const box = el.fxMoment;
      if (!box) return;
      const info = fx.status === "ok" ? fx.info : null;
      const tier = info && !info.premium && !info.blocked
        ? ["profile", "invite"].find((k) => info[k].reached && !info.seen.includes(k) && !fx.dismissed.has(k)) : "";
      if (!tier) { box.hidden = true; box.replaceChildren(); delete box.dataset.tier; return; }
      if (box.dataset.tier === tier && box.dataset.lang === lang()) return;
      box.dataset.tier = tier; box.dataset.lang = lang();
      const title = node("p", "bf-fx-moment-title", tier === "profile" ? t("Neu freigeschaltet: Netzwerk und Nordlicht") : t("Neu freigeschaltet: Holo-Schimmer und Lichtkante"));
      const text = node("p", "bf-hint", tier === "profile"
        ? t("Dein Profil ist vollständig. Die beiden Effekte gehören jetzt dir.")
        : t("Deine Einladung hat geklappt – jemand ist durch dich dabei. Danke dafür."));
      const row = node("div", "bf-fx-moment-actions");
      const tryIt = node("button", "btn btn-primary btn-sm", t("Ausprobieren")); tryIt.type = "button"; tryIt.dataset.fxTry = tier;
      const later = node("button", "btn btn-glass btn-sm", t("Später")); later.type = "button"; later.dataset.fxLater = tier;
      row.append(tryIt, later);
      box.replaceChildren(title, text, row);
      box.setAttribute("role", "status");
      box.hidden = false;
      if (!fx.marked.has(tier)) {
        fx.marked.add(tier);
        fx.fresh.add(tier);
        renderEffectChoices();
        if (fx.hooks && fx.hooks.markSeen) Promise.resolve().then(() => fx.hooks.markSeen(tier)).catch(() => { /* nächstes Mal erneut */ });
        demo(tier);
      }
    }
    // Kurze Vorführung der neuen Kacheln – nicht bei „weniger Bewegung“
    function demo(tier) {
      if (still || !el.effects) return;
      const cards = $$(".bf-fxsw", el.effects).filter((c) => tierOf(c.dataset.effect) === tier);
      cards.forEach((c) => { c.dataset.demo = "1"; delete c.dataset.still; });
      setTimeout(() => cards.forEach((c) => { delete c.dataset.demo; if (c.isConnected) c.dataset.still = "true"; }), 4000);
    }
    el.fxMoment?.addEventListener("click", (e) => {
      const tryBtn = e.target.closest("[data-fx-try]"), later = e.target.closest("[data-fx-later]");
      if (!tryBtn && !later) return;
      const tier = (tryBtn || later).dataset.fxTry || (tryBtn || later).dataset.fxLater;
      fx.dismissed.add(tier);
      renderMoment();
      if (!tryBtn) return;
      setEffect(tier === "profile" ? "aurora" : "holo");
      $("#bf-tab-design")?.click();
      const group = $("#bf-effects");
      if (group) requestAnimationFrame(() => {
        group.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" });
        $(`input[name="effect"][value="${data.effect}"]`, form)?.focus({ preventScroll: true });
      });
    });

    // Vorschau-Hinweise, Stärke, Holo-Hinweis – nach jeder Änderung
    function updateEffects() {
      if (!el.effects) return;
      updateEffectTiles();
      const preview = isPreview();
      if (el.fxPill) {
        const text = preview ? t("Vorschau – nur für dich") : "";
        if (el.fxPill.textContent !== text) el.fxPill.textContent = text;
      }
      if (el.fxNote) {
        el.fxNote.hidden = !preview;
        el.fxNote.textContent = preview ? fill(t("{effekt} ist nur eine Vorschau und wird nicht gespeichert."), { effekt: fxName(data.effect) }) : "";
      }
      if (el.fxHolo) el.fxHolo.hidden = data.effect !== "holo";
      if (el.fxLevel) {
        const none = data.effect === "none";
        el.fxLevel.classList.toggle("is-off", none);
        $$("input", el.fxLevel).forEach((r) => { r.disabled = none; });
      }
      renderUnlock();
    }
    function refreshEffects() { renderEffectChoices(); fx.boxKey = ""; renderUnlock(); renderMoment(); render(false); }

    async function loadEffects() {
      if (!fx.hooks || !fx.hooks.load) return;
      fx.status = "loading"; refreshEffects();
      try {
        const [info, url] = await Promise.all([
          fx.hooks.load(),
          fx.inviteUrl || !fx.hooks.inviteUrl ? fx.inviteUrl : Promise.resolve().then(fx.hooks.inviteUrl).catch(() => ""),
        ]);
        fx.info = cleanInfo(info); fx.status = "ok";
        fx.inviteUrl = typeof url === "string" && /^https:\/\/xyntal\.com\/[a-z0-9äöü][a-z0-9äöü_-]{2,19}\/invite$/.test(url) ? url : "";
      } catch { fx.status = "error"; fx.info = null; }
      if (owned(data.effect)) fx.lastFree = data.effect;
      refreshEffects();
    }

    // Eigene Bausteine in der Vorschau: Socials-Reihe und ein Block je Feld (leerer Text als Platzhalter)
    function renderExtraBlocks() {
      if (!XE || !el.blocks) return;
      let soc = $(':scope > [data-block="socials"]', el.blocks);
      if (!soc) {
        soc = document.createElement("ul");
        soc.className = "mc-socials is-sortable"; soc.dataset.block = "socials"; soc.setAttribute("data-no-i18n", "");
        el.blocks.append(soc);
        sortable(soc, { item: "li", handle: "li", axis: "xy", mouseOnly: true, start: holdStill, stop: releaseStill,
          onEnd(items) {
            const ks = items.map((n) => Number(n.dataset.socialK)), rest = data.socials.map((_, k) => k).filter((k) => !ks.includes(k));
            data.socials = ks.concat(rest).map((k) => data.socials[k]);
            soc.dataset.key = "";
            data.touched = true; persist(); renderSocialsEditor(); render(false);
            el.status.textContent = t("Reihenfolge aktualisiert.");
          } });
      }
      const list = validSocials(), key = list.map((v) => `${v.k}:${v.url}`).join("|");
      if (soc.dataset.key !== key) {
        soc.dataset.key = key;
        soc.innerHTML = list.map((v) => `<li data-social-k="${v.k}"><span class="mc-social" role="img" aria-label="${esc(XE.label(v.url))}" title="${esc(XE.label(v.url))}">${XE.icon(v.url)}</span></li>`).join("");
      }
      const ids = new Set(data.fields.map((f) => f.id));
      for (const n of $$(':scope > [data-block^="f_"]', el.blocks)) if (!ids.has(n.dataset.block)) el.blocks.removeChild(n);
      for (const f of data.fields) {
        let n = $(`:scope > [data-block="${f.id}"]`, el.blocks);
        if (!n) { n = document.createElement("div"); n.dataset.block = f.id; n.setAttribute("data-no-i18n", ""); el.blocks.append(n); }
        const label = oneLine(f.label), text = oneLine(f.text);
        n.className = label ? "mc-field" : "";
        n.innerHTML = `${label ? `<span class="mc-field-label">${esc(label)}</span>` : ""}<p class="mc-field-text${label ? "" : " mc-field-solo"}${text ? "" : " is-ghost"}">${esc(text || t("Dein Text"))}</p>`;
      }
    }
    // Während des Ziehens auf der Vorschau keine Neigung (card-fx.js reagiert auf data-still)
    function holdStill() { el.card.dataset.still = "true"; }
    function releaseStill() { if (data.still) el.card.dataset.still = "true"; else delete el.card.dataset.still; }

    /* ---- Eigene Felder und Socials: Listen im Reiter „Inhalt“ ---- */
    function renderFieldsEditor(focusSel) {
      if (!el.fieldsList || !XE) return;
      el.fieldsList.setAttribute("data-no-i18n", "");
      el.fieldsList.innerHTML = data.fields.map((f) => `<li class="bf-xrow" data-x-item="${f.id}">
          <button type="button" class="bf-drag-handle" data-x-handle aria-label="${esc(t("Feld verschieben (Pfeiltasten)"))}">${GRIP}</button>
          <div class="bf-xinputs">
            <input type="text" data-x-label maxlength="${XE.MAX.label}" value="${esc(f.label)}" autocomplete="off" placeholder="${esc(t("Titel (optional), z. B. Sprachen"))}" aria-label="${esc(t("Titel des Felds"))}">
            <input type="text" data-x-text maxlength="${XE.MAX.text}" value="${esc(f.text)}" autocomplete="off" placeholder="${esc(t("Text, z. B. Deutsch, Englisch, Spanisch"))}" aria-label="${esc(t("Text des Felds"))}">
          </div>
          <button type="button" class="bf-xdel" data-x-del aria-label="${esc(t("Feld entfernen"))}"><span aria-hidden="true">×</span></button>
        </li>`).join("");
      if (el.fieldAdd) el.fieldAdd.disabled = data.fields.length >= XE.MAX.fields;
      if (focusSel) $(focusSel, el.fieldsList)?.focus();
    }
    function renderSocialsEditor(focusSel) {
      if (!el.socialsList || !XE) return;
      el.socialsList.setAttribute("data-no-i18n", "");
      el.socialsList.innerHTML = data.socials.map((s, k) => {
        const u = XE.url(s);
        return `<li class="bf-xrow" data-x-item="${k}">
          <button type="button" class="bf-drag-handle" data-x-handle aria-label="${esc(t("Social verschieben (Pfeiltasten)"))}">${GRIP}</button>
          <span class="bf-xicon" data-x-icon aria-hidden="true">${XE.icon(u)}</span>
          <div class="bf-xinputs"><input type="text" inputmode="url" data-x-url maxlength="${XE.MAX.url}" value="${esc(s)}" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="${esc(t("z. B. instagram.com/deinname"))}" aria-label="${esc(t("Link zu deinem Profil"))}"${s.trim() && !u ? " aria-invalid" : ""}></div>
          <button type="button" class="bf-xdel" data-x-del aria-label="${esc(t("Social entfernen"))}"><span aria-hidden="true">×</span></button>
        </li>`;
      }).join("");
      if (el.socialAdd) el.socialAdd.disabled = data.socials.length >= XE.MAX.socials;
      if (focusSel) $(focusSel, el.socialsList)?.focus();
    }
    const extrasChanged = () => { data.touched = true; normalize(); persist(); renderOrder(); render(false); };

    function render(animatePulse = true) {
      const name = data.name.trim() || "Alex";
      const c = el.card;
      c.dataset.theme = data.theme; c.dataset.surface = data.surface; c.dataset.shape = data.shape; c.dataset.layout = data.layout;
      c.dataset.effect = data.effect; c.dataset.fx = data.fx;
      if (data.still) c.dataset.still = "true"; else delete c.dataset.still;
      c.dataset.bg = data.bg;
      if (data.bg === "bild" && data.bgimg) c.dataset.bgimg = data.bgimg; else delete c.dataset.bgimg;
      c.style.setProperty("--tg", cssGrad()); c.style.setProperty("--t1", colors()[0]);
      renderBanner();
      updateBgTiles();
      updateEffects();
      el.customSwatch.style.setProperty("--tg", `linear-gradient(120deg, ${data.c1}, ${data.c2})`);
      el.custom.hidden = data.theme !== "custom";
      el.mcName.textContent = name;
      el.mcAvatar.innerHTML = data.photo
        ? (data.photoIsVideo ? `<video src="${data.photo}" muted loop autoplay playsinline aria-hidden="true"></video>` : `<img src="${data.photo}" alt="">`)
        : `<span>${esc(name[0].toUpperCase())}</span>`;
      const roleOwn = XE ? oneLine(data.roleText) : "";
      el.mcRole.textContent = roleOwn || t(data.role); el.mcRole.toggleAttribute("data-no-i18n", !!roleOwn);
      el.mcLevel.textContent = el.mcLevel2.textContent = t(data.level);
      el.mcDots.forEach((d, k) => d.classList.toggle("on", k <= LEVELS.indexOf(data.level)));
      el.mcPlace.textContent = placeText();
      // Gespeicherte Skills bleiben, wie sie sind; nur die Platzhalter folgen der Seitensprache.
      const skills = data.skills.length ? data.skills : suggested().slice(0, 3).map(([, s]) => s);
      el.mcSkills.innerHTML = skills.map((s) => `<li>${esc(s)}</li>`).join("");
      el.mcSkills.classList.toggle("is-ghost", !data.skills.length);
      el.mcHours.textContent = `${data.hours} Std./Woche`;
      el.mcBar.style.width = `${Math.min(100, (data.hours / 20) * 100)}%`;
      el.hoursOut.textContent = `${data.hours} Std.`;
      el.mcPitch.textContent = data.pitch.trim() || t(DEFAULT_PITCH);
      el.mcPitch.classList.toggle("is-ghost", !data.pitch.trim());
      const lookOwn = XE ? oneLine(data.lookingText) : "";
      el.mcLooking.textContent = lookOwn || t(data.looking); el.mcLooking.toggleAttribute("data-no-i18n", !!lookOwn);
      // Blöcke in der gewählten Reihenfolge, ausgeblendete (und leere Socials) verstecken
      renderExtraBlocks();
      const noSocials = !validSocials().length;
      for (const b of data.order) {
        const node = $(`:scope > [data-block="${b}"]`, el.blocks);
        if (!node) continue;
        node.hidden = !shown(b) || (b === "socials" && noSocials);
        el.blocks.append(node);
      }
      const href = linkUrl(data.link);
      el.mcLink.hidden = !href;
      el.mcLink.textContent = href ? ((/(^|\.)linkedin\.com$/i.test(new URL(href).hostname) ? "LinkedIn" : "Website") + " ↗") : "";
      if (href) el.mcLink.href = href; else el.mcLink.removeAttribute("href");
      el.link.toggleAttribute("aria-invalid", !!data.link.trim() && !href);
      el.mcSite.textContent = siteText();
      const badHandle = !!data.handle && !validHandle(data.handle);
      el.handle.toggleAttribute("aria-invalid", badHandle);
      el.handleHint.classList.toggle("is-error", badHandle);
      if (animatePulse) { c.classList.remove("pulse"); void c.offsetWidth; c.classList.add("pulse"); }
      // kleine Vorschau in der Warteliste
      if (el.launch && data.touched) {
        el.launch.hidden = false;
        const av = data.photo ? `<img src="${data.photo}" alt="">` : esc(name[0].toUpperCase());
        el.launch.innerHTML = `<span class="mc-avatar">${av}</span><span><b>${esc(name)}</b> · ${esc(t(data.role))}</span><span class="lc-ok">${esc(t("Karte bereit"))}</span>`;
      }
    }

    function sync() {
      data.name = el.name.value; data.city = el.city.value; data.pitch = el.pitch.value; data.link = el.link.value;
      if (el.roleText) data.roleText = el.roleText.value;
      if (el.lookingText) data.lookingText = el.lookingText.value;
      const h = cleanHandle(el.handle.value);
      if (el.handle.value !== h) el.handle.value = h;
      data.handle = h;
      data.hours = Number(el.hours.value);
      for (const key of ["role", "level", "mode", "looking", "theme", "surface", "shape", "layout", "banner", "effect", "fx", "bg"]) data[key] = radio(key) || data[key];
      if (bgOwned(data.bg)) bgs.lastFree = data.bg;
      if (radio("motion")) data.still = radio("motion") === "off";
      if (owned(data.effect)) fx.lastFree = data.effect;
      const c1 = form.c1.value, c2 = form.c2.value;
      if (isHex(c1)) data.c1 = c1; if (isHex(c2)) data.c2 = c2;
      data.touched = true;
      persist(); render();
    }
    function addSkill(raw) {
      const s = raw.trim().replace(/\s+/g, " ").slice(0, 20);
      if (!s || data.skills.length >= 4 || data.skills.some((x) => x.toLowerCase() === s.toLowerCase())) return;
      data.skills.push(s); data.touched = true;
      persist(); renderChips(); render();
    }

    // Anordnung: ein-/ausblenden und verschieben
    el.order.addEventListener("change", (e) => {
      const b = e.target.dataset.show; if (!b) return;
      data.off = e.target.checked ? data.off.filter((x) => x !== b) : data.off.concat(b);
      data.touched = true; persist(); renderOrder(`[data-show="${b}"]`); render();
    });
    el.order.addEventListener("pointerdown", (e) => {
      const handle = e.target.closest("[data-drag-handle]");
      if (!handle || (e.pointerType === "mouse" && e.button !== 0)) return;
      const item = handle.closest("[data-order-item]");
      pointerDrag = { pointerId: e.pointerId, block: handle.dataset.dragHandle, handle, item,
        startY: e.clientY, lastY: e.clientY, direction: 0, moved: false, previousOrder: data.order.slice() };
      try { handle.setPointerCapture(e.pointerId); } catch { /* Pointer capture is optional. */ }
    });
    el.order.addEventListener("pointermove", (e) => {
      const drag = pointerDrag;
      if (!drag || drag.pointerId !== e.pointerId) return;
      if (!drag.moved && Math.abs(e.clientY - drag.startY) < 5) return;
      drag.moved = true;
      e.preventDefault();
      el.order.classList.add("is-dragging");
      drag.item.classList.add("is-dragging");
      const previousY = drag.lastY;
      drag.lastY = e.clientY;
      if (e.clientY > previousY + 4) drag.direction = 1;
      else if (e.clientY < previousY - 4) drag.direction = -1;
      const localY = e.clientY - el.order.getBoundingClientRect().top;
      const remaining = $$('[data-order-item]', el.order)
        .filter((item) => item !== drag.item)
        .sort((a, b) => a.offsetTop - b.offsetTop);
      const target = remaining.find((item) => {
        const midpoint = item.offsetTop + item.offsetHeight / 2;
        const threshold = midpoint + drag.direction * 10;
        return localY < threshold;
      }) || null;
      const currentSlot = $$('[data-order-item]', el.order).indexOf(drag.item);
      const targetSlot = target ? remaining.indexOf(target) : remaining.length;
      if (targetSlot === currentSlot) return;
      $$("li.is-drop-target", el.order).forEach((item) => item.classList.remove("is-drop-target"));
      target?.classList.add("is-drop-target");
      const previousList = captureLayout(el.order, "[data-order-item]");
      el.order.insertBefore(drag.item, target);
      animateLayout(el.order, previousList, { skip: drag.item, duration: 560 });
    });
    const endPointerDrag = (e, cancelled) => {
      const drag = pointerDrag;
      if (!drag || drag.pointerId !== e.pointerId) return;
      pointerDrag = null;
      el.order.classList.remove("is-dragging");
      $$("li.is-dragging, li.is-drop-target", el.order).forEach((item) => item.classList.remove("is-dragging", "is-drop-target"));
      if (cancelled) {
        data.order = drag.previousOrder;
        renderOrder();
      } else if (drag.moved) {
        finishReorder(`[data-drag-handle="${drag.block}"]`);
        settleDraggedItem(drag.item);
      }
    };
    el.order.addEventListener("pointerup", (e) => endPointerDrag(e, false));
    el.order.addEventListener("pointercancel", (e) => endPointerDrag(e, true));
    el.order.addEventListener("keydown", (e) => {
      const handle = e.target.closest("[data-drag-handle]");
      if (!handle) return;
      const block = handle.dataset.dragHandle;
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        if (keyboardGrabbed === block) {
          keyboardGrabbed = ""; keyboardPreviousOrder = null;
          data.touched = true; persist(); renderOrder(`[data-drag-handle="${block}"]`); render();
          el.status.textContent = t("Reihenfolge aktualisiert.");
          return;
        }
        keyboardGrabbed = block; keyboardPreviousOrder = data.order.slice();
        renderOrder(`[data-drag-handle="${block}"]`);
        el.status.textContent = t("Element aufgenommen. Mit den Pfeiltasten verschieben, mit Leertaste ablegen.");
        return;
      }
      if (e.key === "Escape" && keyboardGrabbed === block) {
        e.preventDefault(); data.order = keyboardPreviousOrder || data.order;
        keyboardGrabbed = ""; keyboardPreviousOrder = null;
        renderOrder(`[data-drag-handle="${block}"]`); render();
        el.status.textContent = t("Verschieben abgebrochen.");
        return;
      }
      if (keyboardGrabbed !== block) return;
      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault(); moveOrderItem(block, e.key === "ArrowUp" ? -1 : 1);
      }
    });

    // Eigene Felder: tippen, entfernen, hinzufügen, ziehen
    el.fieldsList?.addEventListener("input", (e) => {
      const li = e.target.closest("[data-x-item]"), f = li && data.fields.find((x) => x.id === li.dataset.xItem);
      if (!f) return;
      if (e.target.matches("[data-x-label]")) f.label = e.target.value;
      else if (e.target.matches("[data-x-text]")) f.text = e.target.value;
      else return;
      extrasChanged();
    });
    el.fieldsList?.addEventListener("click", (e) => {
      const del = e.target.closest("[data-x-del]");
      if (!del) return;
      const id = del.closest("[data-x-item]").dataset.xItem, i = data.fields.findIndex((x) => x.id === id);
      data.fields = data.fields.filter((x) => x.id !== id);
      data.order = data.order.filter((b) => b !== id); data.off = data.off.filter((b) => b !== id);
      renderFieldsEditor(); extrasChanged();
      const rows = $$("[data-x-item]", el.fieldsList);
      (rows[Math.min(i, rows.length - 1)]?.querySelector("[data-x-del]") || el.fieldAdd)?.focus();
      el.status.textContent = t("Feld entfernt.");
    });
    el.fieldAdd?.addEventListener("click", () => {
      if (!XE || data.fields.length >= XE.MAX.fields) return;
      const id = XE.newId();
      data.fields.push({ id, label: "", text: "" });
      extrasChanged(); renderFieldsEditor(`[data-x-item="${id}"] [data-x-label]`);
    });
    sortable(el.fieldsList, { item: "[data-x-item]", handle: "[data-x-handle]", keys: true,
      onEnd(items, moved) {
        const ids = items.map((n) => n.dataset.xItem);
        data.fields.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
        // Auf der Karte tauschen die Felder ihre Plätze untereinander, die übrigen Bausteine bleiben stehen
        const slots = data.order.map((b, k) => (ids.includes(b) ? k : -1)).filter((k) => k >= 0);
        slots.forEach((slot, j) => { data.order[slot] = ids[j]; });
        data.touched = true; persist(); renderOrder(); animateCardOrder();
        el.status.textContent = t("Reihenfolge aktualisiert.");
        return `[data-x-item="${moved.dataset.xItem}"] [data-x-handle]`;
      } });

    // Socials: Adresse tippen (Symbol folgt live), entfernen, hinzufügen, ziehen
    el.socialsList?.addEventListener("input", (e) => {
      const li = e.target.closest("[data-x-item]");
      if (!li || !e.target.matches("[data-x-url]")) return;
      data.socials[Number(li.dataset.xItem)] = e.target.value;
      const u = XE.url(e.target.value);
      $("[data-x-icon]", li).innerHTML = XE.icon(u);
      if (u || !e.target.value.trim()) e.target.removeAttribute("aria-invalid");
      extrasChanged();
    });
    el.socialsList?.addEventListener("change", (e) => {
      if (!e.target.matches("[data-x-url]")) return;
      const u = XE.url(e.target.value), bad = !!e.target.value.trim() && !u;
      // Gespeichert wird die volle Adresse mit https://
      if (u && u !== e.target.value) { e.target.value = u; data.socials[Number(e.target.closest("[data-x-item]").dataset.xItem)] = u; extrasChanged(); }
      e.target.toggleAttribute("aria-invalid", bad);
      if (bad) el.status.textContent = t("Dieser Link sieht nicht richtig aus – z. B. instagram.com/deinname.");
    });
    el.socialsList?.addEventListener("click", (e) => {
      const del = e.target.closest("[data-x-del]");
      if (!del) return;
      const k = Number(del.closest("[data-x-item]").dataset.xItem);
      data.socials.splice(k, 1);
      renderSocialsEditor(); extrasChanged();
      const rows = $$("[data-x-item]", el.socialsList);
      (rows[Math.min(k, rows.length - 1)]?.querySelector("[data-x-del]") || el.socialAdd)?.focus();
      el.status.textContent = t("Social entfernt.");
    });
    el.socialAdd?.addEventListener("click", () => {
      if (!XE || data.socials.length >= XE.MAX.socials) return;
      data.socials.push("");
      extrasChanged(); renderSocialsEditor(`[data-x-item="${data.socials.length - 1}"] [data-x-url]`);
    });
    sortable(el.socialsList, { item: "[data-x-item]", handle: "[data-x-handle]", keys: true,
      onEnd(items, moved) {
        const ks = items.map((n) => Number(n.dataset.xItem));
        data.socials = ks.map((k) => data.socials[k]);
        data.touched = true; persist(); renderSocialsEditor(); render(false);
        el.status.textContent = t("Reihenfolge aktualisiert.");
        return `[data-x-item="${ks.indexOf(Number(moved.dataset.xItem))}"] [data-x-handle]`;
      } });

    // Vorschau: Bausteine mit der Maus direkt auf der Karte verschieben (Touch nutzt die Listen)
    if (XE && el.blocks) {
      el.blocks.classList.add("is-sortable");
      sortable(el.blocks, { item: "[data-block]", handle: "[data-block]", mouseOnly: true, start: holdStill, stop: releaseStill,
        onEnd(items) {
          data.order = items.map((n) => n.dataset.block);
          data.touched = true; normalize(); persist(); renderOrder(); render(false);
          el.status.textContent = t("Reihenfolge aktualisiert.");
        } });
    } else if (el.dragHint) el.dragHint.hidden = true;

    // Foto: quadratisch zuschneiden und verkleinern – bleibt im Browser
    async function readPhoto(file) {
      if (!file || !/^image\//.test(file.type)) throw new Error("type");
      const url = URL.createObjectURL(file);
      try {
        const img = new Image();
        img.src = url;
        await img.decode();
        const w = img.naturalWidth, h = img.naturalHeight, s = Math.min(w, h);
        if (!s) throw new Error("size");
        const cv = document.createElement("canvas");
        cv.width = cv.height = 400;
        const g = cv.getContext("2d");
        g.imageSmoothingQuality = "high";
        g.drawImage(img, (w - s) / 2, (h - s) / 2.6, s, s, 0, 0, 400, 400);
        return cv.toDataURL("image/jpeg", 0.86);
      } finally { URL.revokeObjectURL(url); }
    }
    if (el.photoPick && el.photo) el.photoPick.addEventListener("click", () => el.photo.click());
    if (el.photo) el.photo.addEventListener("change", async () => {
      const file = el.photo.files && el.photo.files[0];
      el.photo.value = "";
      if (!file) return;
      try {
        data.photo = await readPhoto(file);
        data.touched = true;
        persist(); renderPhoto(); render();
        el.status.textContent = t("Foto übernommen. Es bleibt nur auf deinem Gerät.");
      } catch {
        el.status.textContent = t("Dieses Bild konnte nicht geladen werden. Probier ein JPG oder PNG.");
      }
    });
    if (el.photoRemove) el.photoRemove.addEventListener("click", () => { data.photo = ""; persist(); renderPhoto(); render(); el.photoPick.focus(); });

    // Formular mit gespeicherten Werten füllen
    // Kommt man über einen freien Link (xyntal.com/name → „Diesen Link sichern“), ist der Name schon eingetragen
    try {
      const params = new URLSearchParams(location.search), wanted = cleanHandle(params.get("handle") || "");
      if (validHandle(wanted)) { data.handle = wanted; data.touched = true; persist(); }
      if (params.has("handle")) { params.delete("handle"); history.replaceState(null, "", location.pathname + (params.toString() ? `?${params}` : "") + location.hash); }
    } catch { /* egal */ }
    function fillForm() {
      el.name.value = data.name; el.city.value = data.city; el.pitch.value = data.pitch; el.link.value = data.link; el.hours.value = data.hours;
      el.handle.value = data.handle;
      if (el.roleText) el.roleText.value = data.roleText;
      if (el.lookingText) el.lookingText.value = data.lookingText;
      form.c1.value = data.c1; form.c2.value = data.c2;
      for (const key of ["role", "level", "mode", "looking", "theme", "surface", "shape", "layout", "banner", "effect", "fx", "bg"]) $$(`input[name="${key}"]`, form).forEach((r) => { r.checked = r.value === data[key]; });
      $$('input[name="motion"]', form).forEach((r) => { r.checked = r.value === (data.still ? "off" : "on"); });
    }
    fillForm();

    form.addEventListener("input", (e) => { if (e.target !== el.skill && e.target !== el.photo && !e.target.dataset.show && !e.target.closest("[data-bf-fields], [data-bf-socials]")) sync(); });
    form.addEventListener("change", (e) => { if (e.target.type === "radio") { sync(); renderChips(); } });
    form.addEventListener("submit", (e) => e.preventDefault());
    el.skill.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addSkill(el.skill.value); el.skill.value = ""; }
      else if (e.key === "Backspace" && !el.skill.value && data.skills.length) { data.skills.pop(); persist(); renderChips(); render(); }
    });
    el.skill.addEventListener("blur", () => { if (el.skill.value.trim()) { addSkill(el.skill.value); el.skill.value = ""; } });
    el.skills.addEventListener("click", (e) => {
      const chip = e.target.closest(".bf-chip");
      if (chip) { data.skills.splice(Number(chip.dataset.k), 1); persist(); renderChips(); render(); el.skill.focus(); }
      else if (e.target === el.skills) el.skill.focus();
    });
    el.suggest.addEventListener("click", (e) => { const b = e.target.closest("[data-add]"); if (b) addSkill(b.dataset.add); });

    /* ---- Karte als Bild zeichnen – folgt Farben, Layout und Anordnung ----
       Format "feed" 1080 × 1350 (4:5). Das Story-Bild für Instagram (1080 × 1920) zeichnet card-story.js. */
    const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, Arial, sans-serif';
    function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
    function wrap(g, text, maxW, max) {
      const words = text.split(" "), lines = []; let line = "";
      for (const w of words) { const test = line ? line + " " + w : w; if (g.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test; }
      if (line) lines.push(line);
      if (lines.length > max) { lines.length = max; lines[max - 1] = lines[max - 1].replace(/\s*\S*$/, "") + " …"; }
      return lines;
    }
    const loadImg = (src, cors = false) => new Promise((res) => { const i = new Image(); if (cors) i.crossOrigin = "anonymous"; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
    // Eigenes Banner-Bild oder erstes Bild eines Videos; null, wenn es nicht (CORS-sauber) lädt – dann zeigt die Karte den Farbverlauf
    function loadBannerMedia() {
      if (!data.bannerUrl) return Promise.resolve(null);
      if (!data.bannerIsVideo) return loadImg(data.bannerUrl, true);
      return new Promise((res) => {
        const v = document.createElement("video"); let done = false;
        const end = (ok) => { if (!done) { done = true; res(ok ? v : null); } };
        v.crossOrigin = "anonymous"; v.muted = true; v.playsInline = true; v.preload = "auto";
        v.onloadeddata = () => end(true); v.onerror = () => end(false); setTimeout(() => end(v.readyState >= 2), 6000);
        v.src = data.bannerUrl;
      });
    }
    const rgba = (h, a) => `rgba(${parseInt(h.slice(1, 3), 16)},${parseInt(h.slice(3, 5), 16)},${parseInt(h.slice(5, 7), 16)},${a})`;
    const PALETTE = {
      dark: { bg1: "#1A1A23", bg2: "#121219", text: "#F5F5F7", text2: "#C4C4CC", text3: "#8A8A95", chip: "rgba(255,255,255,0.08)", panel: "rgba(255,255,255,0.05)", line: "rgba(255,255,255,0.09)", track: "rgba(255,255,255,0.1)" },
      light: { bg1: "#FFFFFF", bg2: "#F3F3F7", text: "#121218", text2: "#3F3F4A", text3: "#71717F", chip: "rgba(0,0,0,0.06)", panel: "rgba(0,0,0,0.04)", line: "rgba(0,0,0,0.09)", track: "rgba(0,0,0,0.09)" },
    };

    // Inhalt der Karte (ohne Hintergrund) auf g zeichnen; liefert die nötige Höhe
    function paintContent(g, CW, photo) {
      const P = PALETTE[data.surface], C = colors(), pad = 64, center = data.layout === "center", ex = extrasNow();
      const grad = (x0, x1) => { const gr = g.createLinearGradient(x0, 0, x1, 0); C.forEach((col, k) => gr.addColorStop(k / (C.length - 1), col)); return gr; };
      const name = data.name.trim() || "Alex";
      const tx = center ? CW / 2 : pad, align = center ? "center" : "left";
      // Avatar
      const ar = 100, ax = center ? CW / 2 : pad + ar, ay = 230;
      const shape = (r) => { if (data.shape === "rounded") roundRect(g, ax - r, ay - r, r * 2, r * 2, r * 0.42); else { g.beginPath(); g.arc(ax, ay, r, 0, Math.PI * 2); } };
      shape(ar + 10); g.fillStyle = grad(ax - ar, ax + ar); g.fill();
      shape(ar + 3); g.fillStyle = P.bg1; g.fill();
      g.save(); shape(ar - 3); g.clip();
      if (photo) g.drawImage(photo, ax - ar, ay - ar, ar * 2, ar * 2);
      else { g.fillStyle = grad(ax - ar, ax + ar); g.fillRect(ax - ar, ay - ar, ar * 2, ar * 2); g.fillStyle = data.theme === "mono" ? "#111" : "#fff"; g.font = `700 88px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(name[0].toUpperCase(), ax, ay + 4); }
      g.restore();
      // Name, Rolle
      let cy = ay + ar + 96; g.textBaseline = "alphabetic"; g.textAlign = align;
      g.font = `700 76px ${FONT}`; g.fillStyle = P.text; g.fillText(name, tx, cy);
      cy += 54; g.font = `500 36px ${FONT}`; g.fillStyle = P.text2; g.fillText(`${ex.role_text || t(data.role)} · ${t(data.level)}`, tx, cy);
      cy += 22;
      const blocks = {
        place() {
          const place = placeText(); if (!place) return;
          g.font = `500 32px ${FONT}`; const pw = g.measureText(place).width + 42, x0 = center ? CW / 2 - pw / 2 : pad;
          g.save(); g.translate(x0 - 2, cy + 2); g.scale(1.4, 1.4); g.strokeStyle = P.text3; g.lineWidth = 2.2;
          g.beginPath(); g.moveTo(12, 21); g.bezierCurveTo(9, 18.5, 5.5, 14.5, 5.5, 10); g.arc(12, 10, 6.5, Math.PI, 0); g.bezierCurveTo(18.5, 14.5, 15, 18.5, 12, 21); g.stroke();
          g.beginPath(); g.arc(12, 10, 2.3, 0, Math.PI * 2); g.stroke(); g.restore();
          g.textAlign = "left"; g.fillStyle = P.text3; g.fillText(place, x0 + 42, cy + 30); g.textAlign = align;
          cy += 40;
        },
        pitch() {
          g.font = `600 42px ${FONT}`; g.fillStyle = data.pitch.trim() ? P.text : P.text3;
          for (const line of wrap(g, data.pitch.trim() || t(DEFAULT_PITCH), CW - pad * 2, 3)) { cy += 52; g.fillText(line, tx, cy); }
          cy += 12;
        },
        looking() {
          const sl = t("Sucht"), lk = ex.looking_text || t(data.looking);
          g.font = `500 28px ${FONT}`; const slw = g.measureText(sl).width; g.font = `700 30px ${FONT}`; const lkw = g.measureText(lk).width;
          const pw = Math.min(CW - pad * 2, slw + lkw + 66), px = center ? CW / 2 - pw / 2 : pad;
          roundRect(g, px, cy, pw, 60, 30); g.fillStyle = P.chip; g.fill();
          g.textAlign = "left"; g.textBaseline = "middle";
          g.font = `500 28px ${FONT}`; g.fillStyle = P.text3; g.fillText(sl, px + 26, cy + 31);
          g.font = `700 30px ${FONT}`; g.fillStyle = grad(px, px + pw); g.fillText(lk, px + 40 + slw, cy + 31);
          g.textAlign = align; g.textBaseline = "alphabetic"; cy += 60;
        },
        skills() {
          const list = data.skills.length ? data.skills : suggested().slice(0, 3).map(([, s]) => s);
          g.font = `500 30px ${FONT}`;
          const rows = [[]]; let rw = 0;
          for (const s of list) { const sw = g.measureText(s).width + 50; if (rw + sw > CW - pad * 2 && rows.at(-1).length) { rows.push([]); rw = 0; } rows.at(-1).push([s, sw]); rw += sw + 12; }
          g.textAlign = "left"; g.textBaseline = "middle";
          rows.forEach((row, ri) => {
            const total = row.reduce((a, [, sw]) => a + sw, 0) + 12 * (row.length - 1);
            let sx = center ? CW / 2 - total / 2 : pad; const ry = cy + ri * 68;
            for (const [s, sw] of row) { roundRect(g, sx, ry, sw, 56, 28); g.fillStyle = P.chip; g.fill(); g.fillStyle = data.skills.length ? P.text : P.text3; g.fillText(s, sx + 25, ry + 29); sx += sw + 12; }
          });
          g.textAlign = align; g.textBaseline = "alphabetic"; cy += rows.length * 68 - 12;
        },
        stats() {
          const bw = (CW - pad * 2 - 20) / 2, lv = LEVELS.indexOf(data.level);
          const box = (bx, label, value) => {
            roundRect(g, bx, cy, bw, 140, 26); g.fillStyle = P.panel; g.fill();
            g.textAlign = "left"; g.font = `500 26px ${FONT}`; g.fillStyle = P.text3; g.fillText(label, bx + 28, cy + 46);
            g.font = `700 34px ${FONT}`; g.fillStyle = P.text; g.fillText(value, bx + 28, cy + 90);
          };
          box(pad, t("Zeit"), t(`${data.hours} Std./Woche`));
          roundRect(g, pad + 28, cy + 110, bw - 56, 9, 4.5); g.fillStyle = P.track; g.fill();
          roundRect(g, pad + 28, cy + 110, Math.max(18, (bw - 56) * Math.min(1, data.hours / 20)), 9, 4.5); g.fillStyle = grad(pad, pad + bw); g.fill();
          const bx2 = pad + bw + 20; box(bx2, t("Erfahrung"), t(data.level));
          const dw = (bw - 56 - 14) / 3;
          for (let k = 0; k < 3; k++) { roundRect(g, bx2 + 28 + k * (dw + 7), cy + 110, dw, 9, 4.5); g.fillStyle = k <= lv ? grad(bx2, bx2 + bw) : P.track; g.fill(); }
          g.textAlign = align; cy += 140;
        },
      };
      // Eigene Angaben (card-extras.js): Socials als Namen-Chips, Felder als Kasten mit Titel oder als Textzeile
      blocks.socials = () => {
        if (!ex.socials.length) return false;
        g.font = `600 28px ${FONT}`;
        const rows = [[]]; let rw = 0;
        for (const u of ex.socials) {
          const s = XE.label(u), sw = g.measureText(s).width + 48;
          if (rw + sw > CW - pad * 2 && rows.at(-1).length) { rows.push([]); rw = 0; }
          rows.at(-1).push([s, sw]); rw += sw + 12;
        }
        g.textAlign = "left"; g.textBaseline = "middle";
        rows.forEach((row, ri) => {
          const total = row.reduce((a, [, sw]) => a + sw, 0) + 12 * (row.length - 1);
          let sx = center ? CW / 2 - total / 2 : pad; const ry = cy + ri * 68;
          for (const [s, sw] of row) { roundRect(g, sx, ry, sw, 56, 28); g.fillStyle = P.chip; g.fill(); g.fillStyle = P.text2; g.fillText(s, sx + 24, ry + 29); sx += sw + 12; }
        });
        g.textAlign = align; g.textBaseline = "alphabetic"; cy += rows.length * 68 - 12;
      };
      for (const f of ex.fields) blocks[f.id] = () => {
        const w = CW - pad * 2;
        if (!f.label) {
          g.font = `500 36px ${FONT}`; g.fillStyle = P.text2;
          for (const line of wrap(g, f.text, w, 3)) { cy += 46; g.fillText(line, tx, cy); }
          cy += 10; return;
        }
        g.font = `500 34px ${FONT}`;
        const lines = wrap(g, f.text, w - 56, 3), h = 130 + (lines.length - 1) * 44;
        roundRect(g, pad, cy, w, h, 26); g.fillStyle = P.panel; g.fill();
        g.textAlign = "left"; g.font = `500 26px ${FONT}`; g.fillStyle = P.text3; g.fillText(f.label, pad + 28, cy + 48);
        g.font = `500 34px ${FONT}`; g.fillStyle = P.text; lines.forEach((l, k) => g.fillText(l, pad + 28, cy + 96 + k * 44));
        g.textAlign = align; cy += h;
      };
      for (const b of data.order) if (shown(b) && blocks[b]) { const top = cy; cy += 36; if (blocks[b]() === false) cy = top; }
      // Fuß
      cy += 48; g.fillStyle = P.line; g.fillRect(pad, cy, CW - pad * 2, 2);
      cy += 52; g.textBaseline = "middle"; g.font = `500 30px ${FONT}`; g.textAlign = "left";
      const href = linkUrl(data.link);
      if (href) { g.fillStyle = P.text2; g.fillText(linkLabel(href), pad, cy); }
      g.textAlign = "right"; g.fillStyle = validHandle(data.handle) ? P.text2 : P.text3; g.fillText(siteText(), CW - pad, cy); g.textAlign = "left";
      return cy + 50;
    }

    // Die Karte selbst (900 px breit, Höhe nach Inhalt) als eigene Zeichenfläche
    async function paintCard() {
      const CW = 900;
      const C = colors(), P = PALETTE[data.surface];
      const photo = data.photo ? await loadImg(data.photo) : null;
      const bannerId = BANNERS ? BANNERS.effective(data.banner, data.premium, !!data.bannerUrl) : "theme";
      const bannerMedia = bannerId === "image" ? await loadBannerMedia() : null;
      // 1. Inhalt auf eine Zwischenfläche, um die Höhe zu kennen
      const tmp = document.createElement("canvas"); tmp.width = CW; tmp.height = 2400;
      const CH = Math.ceil(paintContent(tmp.getContext("2d"), CW, photo));
      // 2. Karte zusammensetzen
      const card = document.createElement("canvas"); card.width = CW; card.height = CH;
      const k = card.getContext("2d");
      const grad = (x0, y0, x1, y1) => { const gr = k.createLinearGradient(x0, y0, x1, y1); C.forEach((col, i) => gr.addColorStop(i / (C.length - 1), col)); return gr; };
      k.save(); roundRect(k, 2, 2, CW - 4, CH - 4, 62); const bg = k.createLinearGradient(0, 0, 0, CH); bg.addColorStop(0, P.bg1); bg.addColorStop(1, P.bg2); k.fillStyle = bg; k.fill(); k.clip();
      k.fillStyle = grad(0, 0, CW, 230); k.fillRect(0, 0, CW, 230);
      const shade = k.createLinearGradient(0, 0, 0, 230); shade.addColorStop(0, "rgba(10,10,16,0.02)"); shade.addColorStop(1, data.surface === "light" ? "rgba(255,255,255,0.35)" : "rgba(26,26,35,0.55)"); k.fillStyle = shade; k.fillRect(0, 0, CW, 230);
      k.restore();
      // Hintergrund der Karte als Standbild (card-bg.js): unter das Titelbild, das danach neu darübergelegt wird
      if (BGX && keptBg() !== "none") {
        // Bild-Motive und eigenes Bild erst laden, sonst bleibt die Fläche leer
        if (BGX.preload) { const m = await BGX.preload(keptBg(), data.bgimg); if (m && m.img && !m.img.complete) await m.img.decode().catch(() => {}); }
        k.save(); roundRect(k, 2, 2, CW - 4, CH - 4, 62); k.clip();
        BGX.paint(k, keptBg(), CW, CH, C, { surface: data.surface, bgimg: data.bgimg });
        k.fillStyle = grad(0, 0, CW, 230); k.fillRect(0, 0, CW, 230); k.fillStyle = shade; k.fillRect(0, 0, CW, 230);
        k.restore();
      }
      if (bannerId !== "theme") { k.save(); roundRect(k, 2, 2, CW - 4, CH - 4, 62); k.clip(); BANNERS.paint(k, bannerId, CW, 230, C, bannerMedia); k.restore(); }
      // Effekt als Standbild (card-fx.js), nie die Vorschau: Netzwerk/Nordlicht im Titelbild, Holo/Lichtkante unten über allem
      const effect = keptEffect(), FXP = window.XyntalCardFx;
      const paintFx = () => { if (FXP && FXP.paint) { k.save(); k.translate(2, 2); FXP.paint(k, effect, data.fx, CW - 4, CH - 4, 228, C, 62, { surface: data.surface, image: bannerId === "image" }); k.restore(); } };
      if (effect === "network" || effect === "aurora") paintFx();
      k.save(); roundRect(k, 2, 2, CW - 4, CH - 4, 62); k.lineWidth = 4; k.strokeStyle = grad(0, 0, CW, CH); k.stroke(); k.restore();
      // Logo und Badge im Titelbild
      const ink = data.theme === "mono" ? "#111" : "#fff";
      k.save(); k.translate(58, 42); k.scale(1.7, 1.7); k.strokeStyle = ink; k.lineWidth = 2.8; k.lineCap = "round";
      k.beginPath(); k.moveTo(5, 5); k.lineTo(19, 19); k.moveTo(19, 5); k.lineTo(13.7, 10.3); k.moveTo(10.3, 13.7); k.lineTo(5, 19); k.stroke(); k.restore();
      k.textBaseline = "middle"; k.fillStyle = ink; k.font = `700 40px ${FONT}`; k.fillText("xyntal", 104, 64);
      k.font = `600 28px ${FONT}`; const badge = t("Early Access"); const bw = k.measureText(badge).width + 48;
      roundRect(k, CW - 64 - bw, 38, bw, 54, 27); k.fillStyle = "rgba(0,0,0,0.32)"; k.fill();
      k.fillStyle = "#fff"; k.fillText(badge, CW - 64 - bw + 24, 66);
      k.drawImage(tmp, 0, 0);
      if (effect === "holo" || effect === "edge") paintFx();
      return card;
    }

    // Karte auf das Ausgabeformat setzen
    const FORMATS = {
      feed: { W: 1080, H: 1350, box: [60, 1170], tagline: 1310 },
    };
    async function drawCard(format = "feed") {
      const F = FORMATS[format] || FORMATS.feed, { W, H } = F;
      const card = await paintCard();
      const C = colors(), light = data.surface === "light";
      const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
      g.fillStyle = light ? "#ECECF2" : "#07070B"; g.fillRect(0, 0, W, H);
      for (const [gx, gy, r, col] of [[160, 80, 900, C[0]], [W, H, 800, C[C.length - 1]]]) {
        const gl = g.createRadialGradient(gx, gy, 0, gx, gy, r); gl.addColorStop(0, rgba(col, 0.35)); gl.addColorStop(1, rgba(col, 0)); g.fillStyle = gl; g.fillRect(0, 0, W, H);
      }
      const [top, boxH] = F.box, s = Math.min(1, boxH / card.height), dw = card.width * s, dh = card.height * s;
      g.drawImage(card, (W - dw) / 2, top + (boxH - dh) / 2, dw, dh);
      const tg = g.createLinearGradient(W / 2 - 330, 0, W / 2 + 330, 0); C.forEach((col, i) => tg.addColorStop(i / (C.length - 1), col));
      g.font = `700 44px ${FONT}`; g.fillStyle = data.theme === "mono" && light ? "#111" : tg; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.fillText("Stop swiping. Start building.", W / 2, F.tagline);
      return c;
    }

    // Als PNG teilen (Handy: Teilen-Menü) oder herunterladen
    const EXPORTS = {
      feed: { file: "meine-xyntal-karte.png", title: "Meine Xyntal-Karte" },
    };
    async function exportCard(format, button) {
      const { file: name, title } = EXPORTS[format];
      button.disabled = true;
      try {
        const canvas = await drawCard(format);
        const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
        if (!blob) return;
        const file = new File([blob], name, { type: "image/png" });
        try {
          if (navigator.canShare && navigator.canShare({ files: [file] }) && matchMedia("(pointer: coarse)").matches) {
            await navigator.share({ files: [file], title, text: `Stop swiping. Start building. – ${siteText()}` });
            el.status.textContent = t("Geteilt!");
            return;
          }
        } catch (err) { if (err && err.name === "AbortError") return; }
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob); a.download = name;
        document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        el.status.textContent = t(`Bild gespeichert: ${name}`);
      } finally { button.disabled = false; }
    }
    el.save.addEventListener("click", () => exportCard("feed", el.save));
    $("[data-card-join]")?.addEventListener("click", () => setTimeout(() => $("#wl-email")?.focus({ preventScroll: true }), still ? 0 : 600));

    // Für die Warteliste: nur die Angaben – Foto und Gestaltung bleiben auf dem Gerät
    window.XyntalCard = () => ({ name: data.name, city: data.city, role: data.role, level: data.level, skills: data.skills.slice(), hours: data.hours,
      mode: data.mode, looking: data.looking, pitch: data.pitch, link: linkUrl(data.link), handle: validHandle(data.handle) ? data.handle : "", touched: data.touched,
      design: { theme: data.theme, c1: data.c1, c2: data.c2, surface: data.surface, shape: data.shape, layout: data.layout, effect: keptEffect(), fx: data.fx,
        ...(data.still ? { still: true } : {}), banner: data.banner, bg: keptBg(), order: data.order.slice(), off: data.off.slice() } });
    window.XyntalCardDraw = drawCard;
    // Schnittstelle für /meine-karte: Karte vom Server laden, Änderungen beobachten
    window.XyntalBuilder = {
      get: () => ({ ...data, skills: data.skills.slice(), order: data.order.slice(), off: data.off.slice(), fields: data.fields.map((f) => ({ ...f })), socials: data.socials.slice() }),
      // Eigene Angaben für save_my_card_extras und das Story-Bild (geprüft, nur Gefülltes)
      extras: () => (XE ? XE.compact({ fields: data.fields, socials: data.socials, role_text: data.roleText, looking_text: data.lookingText }) : {}),
      set(values) {
        data = { ...data, ...values, touched: true };
        normalize(); if (owned(data.effect)) fx.lastFree = data.effect;
        if (bgOwned(data.bg)) bgs.lastFree = data.bg;
        renderBannerChoices(); renderEffectChoices(); renderBgChoices(); fillForm();
        renderChips(); renderPhoto(); renderFieldsEditor(); renderSocialsEditor(); renderOrder(); render(); showShare();
      },
      onChange: (fn) => listeners.push(fn),
      validHandle, cleanHandle, linkUrl,
      // Effekte: Freischaltung vom Server (meine-karte.js), gespeicherter Effekt, Vorschau
      fx: {
        effectOf,
        label: fxName,
        // hooks: { load() → my_card_effects, markSeen(tier), inviteUrl() → "https://xyntal.com/<handle>/invite" oder "" }
        connect(hooks) { fx.hooks = hooks || null; return loadEffects(); },
        reload: () => loadEffects(),
        setSaved(effect) {
          fx.saved = EFFECTS.includes(effect) ? effect : "none";
          if (data.effect === fx.saved || !owned(fx.lastFree)) fx.lastFree = fx.saved;
          refreshEffects();
        },
        saved: () => fx.saved,
        kept: () => keptEffect(),
        isPreview: () => isPreview(),
      },
      // Hintergründe: unlocked = Liste von my_card_backgrounds (oder null), saved = gespeicherter Hintergrund
      bg: {
        setUnlocked(list) { bgs.unlocked = Array.isArray(list) && BGX ? list.filter((id) => BGX.IDS.includes(id)) : null; renderBgChoices(); render(false); },
        setSaved(id) { bgs.saved = BGX ? BGX.valid(id) : "none"; if (data.bg === bgs.saved || !bgOwned(bgs.lastFree)) bgs.lastFree = bgs.saved; renderBgChoices(); render(false); },
        kept: () => keptBg(),
        isPreview: () => !bgOwned(data.bg),
      },
    };
    const shareBox = $("[data-share-card]"), publicBox = $("[data-public-card]");
    const showShare = () => {
      if (shareBox) shareBox.hidden = !data.touched;
      if (publicBox) {
        const ok = data.touched && validHandle(data.handle);
        publicBox.hidden = !ok;
        if (!ok) { const cb = $("input", publicBox); if (cb) cb.checked = false; }
        const label = $("[data-public-handle]", publicBox); if (label) label.textContent = `xyntal.com/${ok ? data.handle : "deinname"}`;
      }
    };
    form.addEventListener("input", showShare);
    form.addEventListener("change", showShare);
    renderBannerChoices(); renderEffectChoices(); renderBgChoices(); fillForm();
    renderChips(); renderPhoto(); renderFieldsEditor(); renderSocialsEditor(); renderOrder(); render(); showShare(); renderMoment();
    document.addEventListener("xyntal:lang", () => { renderBannerChoices(); renderEffectChoices(); renderBgChoices(); renderChips(); renderPhoto(); renderFieldsEditor(); renderSocialsEditor(); renderOrder(); render(); renderMoment(); });
  })();
})();
