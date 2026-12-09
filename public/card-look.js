// Aussehen der Seite xyntal.com/name: Schrift, Text-Effekt des Namens, Form des Profilbilds, Mauszeiger,
// eigene Musik, Aufbau der Seite (layout) und eine Overlay-Ebene (overlay, Migration 20270105120000). Gespeichert in waitlist_cards.look (Migration 20261228120000_seite_aussehen_gestaltungspaket.sql),
// geprüft und für die Anzeige gefiltert von card_look_clean / get_card_look.
// OPTIONS ist das Gegenstück zu card_look_options() in der Datenbank: Stufe 'free' für alle, 'pack' mit
// Gestaltungspaket, bezahltem Tarif oder als Admin, 'item' nur mit genau diesem gekauften Artikel oder als Admin
// (Profilseiten-Designs, Migration 20270111120000; das Gestaltungspaket schaltet sie nicht frei). Die Datenbank filtert
// (get_card_look); usable() ist die gleiche Regel für Oberflächen. Die Profilseiten-Designs selbst baut
// card-look-pages.js (nachgeladen, sobald eine Seite eines zeigt).
(() => {
  const OPTIONS = {
    font: [
      ["sans", "Klar", "free"], ["serif", "Serif", "free"], ["display", "Plakativ", "pack"],
      ["mono", "Code", "pack"], ["rounded", "Rund", "pack"], ["mincho", "Mincho", "free"],
    ],
    fx: [
      ["none", "Ohne", "free"], ["gradient", "Farbverlauf", "pack"], ["shimmer", "Schimmer", "pack"],
      ["glow", "Leuchten", "pack"], ["type", "Schreibmaschine", "pack"],
    ],
    avatar: [
      ["circle", "Kreis", "free"], ["rounded", "Abgerundet", "free"], ["square", "Quadrat", "free"],
    ],
    cursor: [
      ["default", "Normal", "free"], ["dot", "Punkt", "pack"], ["ring", "Ring", "pack"], ["glow", "Lichtschein", "pack"],
    ],
    layout: [
      ["standard", "Standard", "free"], ["karte", "Visitenkarte", "pack"], ["portfolio", "Portfolio", "pack"],
      ["magazin", "Magazin", "pack"], ["buehne", "Bühne", "pack"],
      ["aurum", "Aurum", "item"], ["atelier", "Atelier", "item"], ["horizon", "Horizon", "item"],
    ],
    overlay: [
      ["none", "Ohne", "free"], ["snow", "Schneefall", "pack"], ["stardust", "Sternenstaub", "pack"], ["grain", "Filmkorn", "pack"],
      ["rain", "Regen", "pack"], ["fireflies", "Glühwürmchen", "pack"], ["scanlines", "Scanlines", "pack"],
    ],
  };
  const CFG = window.XYNTAL_CONFIG || {};
  const SUPA = CFG.supabaseUrl || "https://db.xyntal.de";
  const t = (de) => (window.XyntalI18n ? window.XyntalI18n.t(de) : de);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const reduced = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const audioUrl = (path) => `${SUPA}/storage/v1/object/public/card-audio/${String(path).split("/").map(encodeURIComponent).join("/")}`;

  let cursorEl = null, cursorRaf = 0, onMove = null;
  function stopCursor() {
    if (onMove) window.removeEventListener("pointermove", onMove);
    onMove = null;
    cancelAnimationFrame(cursorRaf);
    if (cursorEl) cursorEl.remove();
    cursorEl = null;
  }
  // Mauszeiger: ein Begleiter, der dem Zeiger folgt. Der normale Zeiger bleibt sichtbar (Bedienbarkeit),
  // nur mit Maus (pointer: fine), bei „weniger Bewegung“ ohne Nachziehen.
  function startCursor(kind) {
    stopCursor();
    if (!kind || kind === "default" || !(window.matchMedia && matchMedia("(pointer: fine)").matches)) return;
    cursorEl = document.createElement("div");
    cursorEl.className = `lk-cursor lk-cursor--${kind}`;
    cursorEl.setAttribute("aria-hidden", "true");
    document.body.appendChild(cursorEl);
    let x = -100, y = -100, cx = -100, cy = -100;
    const ease = reduced() ? 1 : 0.22;
    const tick = () => {
      cx += (x - cx) * ease; cy += (y - cy) * ease;
      cursorEl.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
      if (Math.abs(x - cx) > 0.3 || Math.abs(y - cy) > 0.3) cursorRaf = requestAnimationFrame(tick);
      else cursorRaf = 0;
    };
    onMove = (e) => {
      if (e.pointerType && e.pointerType !== "mouse") return;
      x = e.clientX; y = e.clientY;
      cursorEl.classList.add("is-on");
      if (!cursorRaf) cursorRaf = requestAnimationFrame(tick);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
  }

  // Overlay: genau eine Ebene je Seite, rein CSS (card-look.css), aria-hidden und ohne Klicks.
  // Baukasten: in der Seitenfläche (.xp-page), sonst fest über dem Fenster hinter dem Inhalt.
  // „Ohne Bewegung“ (look.still) oder reduzierte Bewegung: Standbild. Unsichtbarer Tab: Bewegung pausiert.
  const OV_KEY = "xyntal-look-effects";
  const isOverlay = (v) => !!v && v !== "none" && (OPTIONS.overlay || []).some((o) => o[0] === v);
  const effectsOff = () => { try { return localStorage.getItem(OV_KEY) === "off"; } catch { return false; } };
  const setEffectsOff = (off) => { try { if (off) localStorage.setItem(OV_KEY, "off"); else localStorage.removeItem(OV_KEY); } catch { /* privat */ } };
  function clearOverlay(root) {
    (root || document).querySelectorAll(".lk-ov").forEach((n) => n.remove());
  }
  const pauseOverlays = () => document.querySelectorAll(".lk-ov").forEach((n) => n.classList.toggle("is-paused", document.hidden));
  let visWatch = false;
  // opts.visitor: fremde Seite – der Schalter „Effekte aus“ (localStorage) gilt
  function setOverlay(root, look, opts) {
    if (!root) return null;
    clearOverlay(root);
    look = look && typeof look === "object" ? look : {};
    const kind = look.overlay;
    if (!isOverlay(kind) || (opts && opts.visitor && effectsOff())) return null;
    if (!root.querySelector(".pf")) return null; // nur auf einer Profilseite, nicht auf Hinweisen
    const host = root.querySelector(".pf--kit .xp-page") || root;
    const el = document.createElement("div");
    el.className = `lk-ov lk-ov--${kind}${host === root ? "" : " lk-ov--in"}`;
    el.setAttribute("aria-hidden", "true");
    el.dataset.lkOv = kind;
    if (look.still === true || reduced()) el.classList.add("is-still");
    if (document.hidden) el.classList.add("is-paused");
    host.appendChild(el);
    if (!visWatch) { visWatch = true; document.addEventListener("visibilitychange", pauseOverlays); }
    return el;
  }

  // Eigene Musik: nie automatisch, nur auf Knopfdruck
  function musicHtml(look) {
    if (!look.music) return "";
    const title = look.music_title || t("Musik");
    return `<div class="lk-music" data-lk-music>
      <button type="button" class="lk-music-btn" aria-pressed="false" data-lk-play aria-label="${esc(t("Musik abspielen"))}: ${esc(title)}">
        <svg class="lk-i-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>
        <svg class="lk-i-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 5.5h3v13h-3zM13.5 5.5h3v13h-3z"/></svg>
      </button>
      <span class="lk-music-title" data-no-i18n>${esc(title)}</span>
      <audio preload="none" loop src="${esc(audioUrl(look.music))}"></audio>
    </div>`;
  }

  // Profilseiten-Designs (Stufe 'item'): card-look-pages.js und .css einmal nachladen
  let pagesP = null;
  function loadPages() {
    if (window.XyntalLookPages) return Promise.resolve(window.XyntalLookPages);
    if (pagesP) return pagesP;
    const add = (tag, attrs) => new Promise((ok, fail) => {
      const el = document.createElement(tag);
      Object.assign(el, attrs);
      el.onload = ok; el.onerror = fail;
      document.head.appendChild(el);
    });
    pagesP = Promise.all([
      document.querySelector('link[href^="/card-look-pages.css"]') ? null : add("link", { rel: "stylesheet", href: "/card-look-pages.css?v=1" }),
      add("script", { src: "/card-look-pages.js?v=1", async: false }),
    ]).then(() => window.XyntalLookPages).catch(() => { pagesP = null; return null; });
    return pagesP;
  }
  const isItemLayout = (v) => tierOf("layout", v) === "item";
  // Gilt der Wert für dieses Konto? access: { allowed (Gestaltungspaket/Admin), items: gekaufte Designs, admin }
  function usable(key, value, access) {
    const tier = tierOf(key, value), a = access || {};
    if (tier === "free") return true;
    if (tier === "pack") return a.allowed === true;
    if (tier === "item") return a.admin === true || (Array.isArray(a.items) && a.items.includes(value));
    return false;
  }
  let mountTok = 0;
  // opts.card: Karte (get_public_card) – nur damit baut ein Profilseiten-Design die Seite; ohne bleibt die Seite, wie sie ist
  function mountPage(root, look, opts) {
    const tok = ++mountTok;
    const want = isItemLayout(look.layout) && opts && opts.card ? look.layout : "";
    if (!want) {
      root.classList.remove("lkp-wait");
      if (window.XyntalLookPages) window.XyntalLookPages.unmount(root);
      return;
    }
    // Kurz warten statt Standard-Seite aufblitzen lassen; scheitert das Laden, bleibt die Standard-Seite
    root.classList.add("lkp-wait");
    loadPages().then((P) => {
      if (tok !== mountTok) return;
      root.classList.remove("lkp-wait");
      if (P && root.dataset.lookLayout === want) P.mount(root, want, opts.card, { still: look.still === true });
    });
  }

  // Wendet das Aussehen auf den Seitenbereich an (data-Attribute → card-look.css), setzt Musik und Mauszeiger.
  // Aufbau: data-look-layout (außer 'standard'); Overlay: eine Ebene (setOverlay, opts wie dort).
  function apply(root, look, opts) {
    if (!root) return;
    look = look && typeof look === "object" ? look : {};
    root.querySelectorAll("[data-lk-music]").forEach((n) => n.remove());
    for (const key of ["font", "fx", "avatar"]) {
      if (look[key]) root.dataset["look" + key[0].toUpperCase() + key.slice(1)] = look[key];
      else delete root.dataset["look" + key[0].toUpperCase() + key.slice(1)];
    }
    if (look.layout && look.layout !== "standard" && tierOf("layout", look.layout)) root.dataset.lookLayout = look.layout;
    else delete root.dataset.lookLayout;
    mountPage(root, look, opts);
    setOverlay(root, look, opts);
    // Schreibmaschine: Länge des Namens für die Schritte der Animation
    const name = root.querySelector(".mc-name");
    if (name) name.style.setProperty("--lk-len", String(Math.max(1, (name.textContent || "").trim().length)));
    startCursor(look.cursor);
    if (look.music) {
      const host = root.querySelector(".pf-actions") || root;
      host.insertAdjacentHTML("beforeend", musicHtml(look));
      const box = host.querySelector("[data-lk-music]"), btn = box.querySelector("[data-lk-play]"), audio = box.querySelector("audio");
      btn.addEventListener("click", () => {
        if (audio.paused) audio.play().catch(() => {});
        else audio.pause();
      });
      audio.addEventListener("play", () => { btn.setAttribute("aria-pressed", "true"); box.classList.add("is-playing"); });
      audio.addEventListener("pause", () => { btn.setAttribute("aria-pressed", "false"); box.classList.remove("is-playing"); });
    }
  }

  const tierOf = (key, value) => ((OPTIONS[key] || []).find((o) => o[0] === value) || [])[2] || "";

  window.XyntalLook = { OPTIONS, apply, tierOf, usable, loadPages, audioUrl, stopCursor, setOverlay, clearOverlay, hasOverlay: isOverlay, effectsOff, setEffectsOff };
})();
