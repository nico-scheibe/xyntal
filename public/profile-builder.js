// Editor des Baukastens (Profilseite Version 2), läuft direkt auf xyntal.com/name (u.js öffnet ihn über #baukasten).
// Links: Abschnitte (ordnen, hinzufügen, bearbeiten), Design (Theme, Farben, Schrift, Ecken, Dichte, Breite, Bewegung)
// und Code (eigenes CSS, Plus). Rechts die Vorschau – gezeichnet von profile-kit.js, genau wie für Besucher.
// Speichert automatisch als Entwurf (save_my_page_draft); öffentlich wird erst „Veröffentlichen“ (save_my_page).
// Reiter „KI“: die Xyntal-KI baut Vorschläge, die in der Vorschau erscheinen (profile-ai.js).
(() => {
  const K = window.XyntalProfileKit, cfg = window.XYNTAL_CONFIG;
  const t = (de) => (window.XyntalI18n ? window.XyntalI18n.t(de) : de);
  const esc = K.esc;
  const svg = (d, extra = "") => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"${extra}>${d}</svg>`;
  const I = {
    up: svg('<path d="m18 15-6-6-6 6"/>'), down: svg('<path d="m6 9 6 6 6-6"/>'), back: svg('<path d="m15 18-6-6 6-6"/>'),
    eye: svg('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>'),
    eyeOff: svg('<path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.9 8.4 2 12 2 12s3.6 7 10 7a9.8 9.8 0 0 0 5.4-1.6"/>'),
    copy: svg('<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
    trash: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
    grip: svg('<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>'),
    undo: svg('<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'), redo: svg('<path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>'),
    desktop: svg('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'), phone: svg('<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M10.5 18h3"/>'),
    spark: svg('<path d="M12 3l1.8 4.9L19 9.7l-5.2 1.8L12 16.5l-1.8-5L5 9.7l5.2-1.8z"/><path d="M19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2-2.2-.8 2.2-.8z"/>'),
    lock: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'), more: svg('<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>'),
  };
  const markup = () => `
    <div class="xb" data-xb>
      <p class="xb-msg" data-loading>${esc(t("Wird geladen …"))}</p>
      <div class="xb-app" data-app hidden>
        <header class="xb-top">
          <button type="button" class="xb-btn xb-ghost" data-close aria-label="${esc(t("Fertig"))}">${I.back}<span>${esc(t("Fertig"))}</span></button>
          <strong class="xb-title">${esc(t("Baukasten"))}</strong>
          <div class="xb-seg" role="group" aria-label="${esc(t("Vorschau"))}">
            <button type="button" data-device="desktop" aria-pressed="true" title="${esc(t("Desktop"))}">${I.desktop}<span>${esc(t("Desktop"))}</span></button>
            <button type="button" data-device="phone" aria-pressed="false" title="${esc(t("Handy"))}">${I.phone}<span>${esc(t("Handy"))}</span></button>
          </div>
          <div class="xb-seg xb-lang" role="group" aria-label="${esc(t("Sprache der Vorschau"))}" data-pv-langs hidden>
            <button type="button" data-pv-lang="de" aria-pressed="true" title="${esc(t("Vorschau auf Deutsch"))}" data-no-i18n>DE</button>
            <button type="button" data-pv-lang="en" aria-pressed="false" title="${esc(t("Vorschau auf Englisch"))}" data-no-i18n>EN</button>
          </div>
          <div class="xb-top-r">
            <button type="button" class="xb-icon" data-undo aria-label="${esc(t("Rückgängig"))}" title="${esc(t("Rückgängig"))}" disabled>${I.undo}</button>
            <button type="button" class="xb-icon" data-redo aria-label="${esc(t("Wiederholen"))}" title="${esc(t("Wiederholen"))}" disabled>${I.redo}</button>
            <span class="xb-status" data-status role="status" aria-live="polite"></span>
            <div class="xb-more">
              <button type="button" class="xb-icon" data-more aria-haspopup="true" aria-expanded="false" aria-label="${esc(t("Mehr"))}">${I.more}</button>
              <div class="xb-menu" data-menu hidden>
                <button type="button" class="xb-m-phone" data-redo-m disabled>${I.redo}${esc(t("Wiederholen"))}</button>
                <p class="xb-m-phone xb-m-status" data-status-m></p>
                <button type="button" data-starter>${esc(t("Neu beginnen mit einem Design"))}</button>
                <button type="button" data-free>${esc(t("Zur freien Seite wechseln"))}</button>
                <button type="button" data-remove>${esc(t("Baukasten entfernen (Standardseite)"))}</button>
              </div>
            </div>
            <button type="button" class="xb-btn xb-primary" data-publish>${esc(t("Veröffentlichen"))}</button>
          </div>
        </header>
        <div class="xb-body">
          <aside class="xb-side" aria-label="${esc(t("Werkzeuge"))}">
            <button type="button" class="xb-sheet-grip" data-grip aria-label="${esc(t("Bereich größer oder kleiner"))}"><i></i></button>
            <nav class="xb-tabs" role="tablist">
              <button type="button" role="tab" data-tab="ai" aria-selected="false" class="xb-tab-ai">${I.spark}${esc(t("KI"))}</button>
              <button type="button" role="tab" data-tab="designs" aria-selected="false">${esc(t("Vorlagen"))}</button>
              <button type="button" role="tab" data-tab="sections" aria-selected="true">${esc(t("Abschnitte"))}</button>
              <button type="button" role="tab" data-tab="elements" aria-selected="false">${esc(t("Elemente"))}</button>
              <button type="button" role="tab" data-tab="design" aria-selected="false">${esc(t("Design"))}</button>
              <button type="button" role="tab" data-tab="code" aria-selected="false">${esc(t("Code"))}</button>
            </nav>
            <div class="xb-panel" data-panel></div>
          </aside>
          <main class="xb-stage" data-stage>
            <div class="xb-done" data-done role="status" hidden></div>
            <div class="xb-done xb-ai-bar" data-ai-bar role="status" hidden></div>
            <div class="xb-frame" data-frame data-device="desktop"><div data-preview></div></div>
          </main>
        </div>
        <div class="xb-start" data-start hidden></div>
        <nav class="xb-bar" data-bar aria-label="${esc(t("Werkzeuge"))}">
          <button type="button" data-bar-tab="ai" aria-pressed="false" class="xb-tab-ai">${I.spark}${esc(t("KI"))}</button>
          <button type="button" data-bar-tab="designs" aria-pressed="false">${esc(t("Vorlagen"))}</button>
          <button type="button" data-bar-tab="sections" aria-pressed="false">${esc(t("Abschnitte"))}</button>
          <button type="button" data-bar-tab="design" aria-pressed="false">${esc(t("Design"))}</button>
        </nav>
        <p class="xb-toast" data-toast role="status" aria-live="polite" hidden></p>
      </div>
    </div>`;

  function open(root, opts = {}) {
    const $ = (s) => root.querySelector(s);
    root.innerHTML = markup();
    document.body.classList.add("xb-active");
    const loading = $("[data-loading]"), app = $("[data-app]"), panel = $("[data-panel]"), preview = $("[data-preview]"), frame = $("[data-frame]");
    const statusEl = $("[data-status]"), publishBtn = $("[data-publish]"), undoBtn = $("[data-undo]"), redoBtn = $("[data-redo]");
    if (!window.supabase || !cfg || !K) { loading.textContent = t("Der Baukasten konnte nicht geladen werden."); return; }
    const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, window.XyntalSession ? window.XyntalSession.clientOptions : undefined);
    const safeRpc = async (name, args) => { try { return await sb.rpc(name, args); } catch { return { data: null, error: true }; } };

    // Handy (≤ 600 px): Vorschau immer Handy, Werkzeuge als Bottom-Sheet über einer unteren Leiste
    const phoneMQ = window.matchMedia ? window.matchMedia("(max-width: 600px)") : { matches: false };
    const isPhone = () => !!phoneMQ.matches;
    let pvLang = "de";
    let page = K.starter(), tab = "sections", view = "list", sel = null, device = isPhone() ? "phone" : "desktop";
    // Stand in der Datenbank (veröffentlicht / Entwurf): entscheidet, was der freie Editor nach dem Wechsel lädt
    let srvSaved = null, srvDraft = null;
    // pack: Gestaltungspaket (Kauf, Gutschein oder Admin) für Premium-Designs, -Themes und Effekte
    let pack = { allowed: false, admin: false, pack: false }, persona = "";
    try { persona = localStorage.getItem("xyntal-kit-persona") || ""; } catch { /* privat */ }
    let uid = "", paid = false, canDraft = false, dirty = false, draftSaved = true, draftTimer = 0, busy = false, dropped = 0;
    const undo = [], redo = [];
    let lastKey = "", lastAt = 0;
    const find = (id) => page.sections.find((s) => s.id === id);
    const C = window.XyntalPageCanvas, D = window.XyntalProfileDesigns;
    const canvasSec = () => page.sections.find((s) => s.type === "canvas") || null;
    // Theme mit allen Farben, die Elemente und Vorlagen brauchen (auch die gerechneten wie „soft“)
    const fullTheme = (theme = page.theme) => {
      const th = K.resolveTheme(theme), v = K.themeVars(theme);
      return { ...th, soft: v["--xp-soft"], onAccent: v["--xp-on-accent"], serif: th.font === "serif" };
    };
    // Vorgaben neuer Abschnitte (Beispieltexte) in der Sprache der Seite; Code, Adressen und Bilder bleiben
    const localize = (sec) => {
      const walk = (o) => Object.keys(o).forEach((k) => {
        if (typeof o[k] === "string" && !["html", "url", "src", "action"].includes(k)) o[k] = t(o[k]);
        else if (o[k] && typeof o[k] === "object") walk(o[k]);
      });
      walk(sec.props);
      return sec;
    };
    const starterPage = () => { const p = K.starter(); p.sections.forEach(localize); return p; };
    // Statuszeile; am Handy steht sie im Menü ⋯ und erscheint 3 s als Toast über der unteren Leiste (quiet: nur Statuszeile)
    let toastTimer = 0;
    const say = (msg, kind = "", quiet = false) => {
      statusEl.textContent = msg; statusEl.dataset.kind = kind;
      const m = $("[data-status-m]"); if (m) { m.textContent = msg; m.dataset.kind = kind; }
      const toast = $("[data-toast]");
      if (!toast || quiet || !msg || !isPhone()) return;
      toast.textContent = msg; toast.dataset.kind = kind; toast.hidden = false;
      clearTimeout(toastTimer); toastTimer = setTimeout(() => { toast.hidden = true; }, 3000);
    };

    // ---- Verlauf und Änderungen ----
    // key: gleiche Änderung kurz hintereinander (Tippen) wird ein einziger Schritt im Verlauf
    function change(fn, key = "", opt = {}) {
      const now = Date.now();
      if (!key || key !== lastKey || now - lastAt > 900) { undo.push(JSON.stringify(page)); if (undo.length > 80) undo.shift(); redo.length = 0; }
      lastKey = key; lastAt = now;
      if (ai) ai.onUserChange();
      const thBefore = fullTheme();
      fn();
      if (!opt.noFollow) followTheme(thBefore);
      dirty = true; draftSaved = false;
      scheduleDraft();
      drawPreview();
      if (opt.panel) drawPanel();
      buttons();
    }
    // Elemente der freien Fläche, die Farben der Seite tragen, wechseln mit dem Theme mit
    function followTheme(before) {
      const cs = canvasSec();
      if (!cs || !window.XyntalFreeArea || !cs.props.page) return;
      window.XyntalFreeArea.follow(cs.props.page, before, fullTheme());
    }
    // Für Ziehen in der Vorschau: Stand vorher merken, beim Loslassen als einen Schritt speichern
    const snapshot = () => JSON.stringify(page);
    function commitFrom(before, opt = {}) {
      if (before === JSON.stringify(page)) { drawPreview(); return; }
      undo.push(before); if (undo.length > 80) undo.shift(); redo.length = 0; lastKey = "";
      dirty = true; draftSaved = false;
      scheduleDraft(); drawPreview();
      if (opt.panel) drawPanel();
      buttons();
    }
    function restore(json) { if (ai) ai.onUserChange(); page = JSON.parse(json); if (sel && !find(sel)) { sel = null; view = "list"; } dirty = true; draftSaved = false; scheduleDraft(); drawAll(); }
    function doUndo() { if (!undo.length) return; redo.push(JSON.stringify(page)); restore(undo.pop()); lastKey = ""; }
    function doRedo() { if (!redo.length) return; undo.push(JSON.stringify(page)); restore(redo.pop()); lastKey = ""; }
    function buttons() {
      undoBtn.disabled = !undo.length; redoBtn.disabled = !redo.length;
      const rm = $("[data-redo-m]"); if (rm) rm.disabled = !redo.length;
      publishBtn.disabled = busy || !dirty;
    }

    // ---- Vorschau ----
    let previewFrame = 0, avatarHtml = "";
    function drawPreview() {
      cancelAnimationFrame(previewFrame);
      previewFrame = requestAnimationFrame(() => {
        // Profilbild nicht bei jeder Änderung neu laden: vorhandenes übernehmen
        const slot = preview.querySelector("[data-pub-avatar]");
        if (slot && slot.innerHTML.trim()) avatarHtml = slot.innerHTML;
        // Vorschlag der KI (profile-ai.js): nur ansehen, bis er übernommen ist
        const base = aiPreview || page;
        // Zweisprachig: Umschalter DE/EN nur, wenn die Seite eine englische Fassung hat
        const bilingual = !!(K.hasEnglish && K.hasEnglish(base));
        const langs = root.querySelector("[data-pv-langs]"); if (langs) langs.hidden = !bilingual;
        const lang = bilingual ? pvLang : "de";
        const ctx = { ...opts.ctx(`<a class="btn btn-primary" href="#">${esc(t("Nachricht schreiben"))}</a>`, { lang, page: base }), editing: true };
        const shown = K.localize ? K.localize(base, lang) : base;
        // Freie Fläche: am Desktop im Bearbeiten-Modus (Animationen ruhen, Links führen nirgendwohin), am Handy wie für Besucher
        if (ctx.canvasOpts) ctx.canvasOpts = { ...ctx.canvasOpts, edit: device !== "phone" && !aiPreview };
        preview.innerHTML = K.html(shown, ctx);
        const r = K.mount(preview, shown, { ...ctx, allowCss: paid });
        dropped = r.dropped;
        const fresh = preview.querySelector("[data-pub-avatar]");
        if (fresh && avatarHtml) { fresh.innerHTML = avatarHtml; window.XyntalCardHtml && window.XyntalCardHtml.hydrate && window.XyntalCardHtml.hydrate(preview); }
        else if (opts.after) opts.after(preview);
        markSelected();
        if (free && !aiPreview) free.afterPreview();
        const note = panel.querySelector("[data-css-dropped]");
        if (note) note.textContent = droppedText();
      });
    }
    const droppedText = () => (dropped ? t("{n} Regeln oder Angaben wurden entfernt (nicht erlaubt oder fehlerhaft).").replace("{n}", dropped) : "");
    function markSelected() {
      preview.querySelectorAll(".xp-sec").forEach((el) => el.classList.toggle("xb-sel", el.dataset.sec === sel));
    }
    // Klick in die Vorschau wählt den Abschnitt; Links und Knöpfe führen im Editor nirgendwohin
    preview.addEventListener("click", (e) => {
      if (e.target.closest("a, button, summary") && !e.target.closest("summary")) e.preventDefault();
      if (aiPreview) return;
      // Klicks in die freie Fläche (Desktop) übernimmt profile-free.js
      if (free && device !== "phone" && e.target.closest(".xp-s-canvas .pc")) return;
      const sec = e.target.closest(".xp-sec");
      if (!sec || !find(sec.dataset.sec)) return;
      if (free) free.select(null);
      sel = sec.dataset.sec; tab = "sections"; view = "section";
      drawPanel(); markSelected(); syncTabs();
      if (isPhone()) openSheet(Math.max(sheet, 60));
    });

    // ---- Seitenleiste ----
    function syncTabs() { root.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab))); syncBar(); }
    function drawAll() { drawPanel(); drawPreview(); buttons(); }
    function drawPanel() {
      // Am Handy gibt es weder Elemente noch Code (nur Hinweis-Panel der Abschnitte)
      if (isPhone() && (tab === "elements" || tab === "code")) tab = "sections";
      syncTabs();
      if (tab === "ai" && ai) { panel.innerHTML = ai.panelHtml(); const log = panel.querySelector("[data-ai-log]"); if (log) log.scrollTop = log.scrollHeight; }
      else if (tab === "ai") { tab = "sections"; drawPanel(); }
      else if (tab === "design") panel.innerHTML = designHtml();
      else if (tab === "elements" && free) panel.innerHTML = free.panelHtml();
      else if (tab === "designs") { panel.innerHTML = designsHtml(); drawThumbs(); }
      else if (tab === "code") panel.innerHTML = codeHtml();
      else if (view === "library") panel.innerHTML = libraryHtml();
      else if (view === "section" && find(sel)) panel.innerHTML = sectionHtml(find(sel));
      else { view = "list"; panel.innerHTML = listHtml(); }
    }
    const variantName = (s) => K.SECTIONS[s.type].variants[s.variant] || "";

    function listHtml() {
      const rows = page.sections.map((s, i) => `
        <li class="xb-row${s.id === sel ? " is-sel" : ""}${s.hidden ? " is-off" : ""}" draggable="${!isPhone()}" data-id="${esc(s.id)}">
          <span class="xb-grip" aria-hidden="true">${I.grip}</span>
          <button type="button" class="xb-row-main" data-open="${esc(s.id)}"><b>${esc(t(K.SECTIONS[s.type].label))}</b><small>${rowNote(s)}</small></button>
          <button type="button" class="xb-icon" data-hide="${esc(s.id)}" aria-label="${esc(t(s.hidden ? "Einblenden" : "Ausblenden"))}" title="${esc(t(s.hidden ? "Einblenden" : "Ausblenden"))}">${s.hidden ? I.eyeOff : I.eye}</button>
          <button type="button" class="xb-icon" data-move="-1" data-id="${esc(s.id)}" aria-label="${esc(t("Nach oben"))}" ${i === 0 ? "disabled" : ""}>${I.up}</button>
          <button type="button" class="xb-icon" data-move="1" data-id="${esc(s.id)}" aria-label="${esc(t("Nach unten"))}" ${i === page.sections.length - 1 ? "disabled" : ""}>${I.down}</button>
        </li>`).join("");
      // Nur „Freie Fläche“ (übernommene freie Seite): Weg zu richtigen Abschnitten anbieten
      const legacy = page.sections.length && page.sections.every((s) => s.type === "canvas");
      return `<div class="xb-pad">
          ${legacy ? `<div class="xb-legacy" role="note"><p>${esc(t("Deine bisherige Seite steckt in einer „Freien Fläche“. Bau sie mit Abschnitten neu auf – die alte Fläche bleibt ausgeblendet erhalten."))}</p>
            <button type="button" class="xb-btn xb-primary" data-rebuild>${esc(t("Mit Abschnitten neu aufbauen"))}</button></div>` : ""}
          <p class="xb-hint">${esc(t(isPhone() ? "Ordne Abschnitte mit den Pfeilen. Tipp auf einen Abschnitt, um ihn zu bearbeiten." : "Ziehe Abschnitte in die gewünschte Reihenfolge. Klick auf einen Abschnitt – hier oder in der Vorschau – um ihn zu bearbeiten."))}</p>
          ${page.sections.length ? `<ol class="xb-list" data-list>${rows}</ol>` : `<p class="xb-empty">${esc(t("Noch keine Abschnitte."))}</p>`}
          <button type="button" class="xb-add" data-library ${page.sections.length >= K.LIMITS.sections ? "disabled" : ""}>+ ${esc(t("Abschnitt hinzufügen"))}</button>
        </div>`;
    }
    // Zweite Zeile in der Liste: Variante, Beispiel, ausgeblendet, am Handy „am Rechner bearbeiten“
    function rowNote(s) {
      if (isExample(s)) return `${esc(t("Beispiel"))} · ${esc(t("ausgeblendet"))}`;
      const parts = [esc(t(variantName(s)))];
      if (s.type === "now" && K.stale(s.props.stamp)) parts.push(esc(t("seit 3 Monaten nicht aktualisiert")));
      if (isPhone() && deskOnly(s)) parts.push(esc(t("am Rechner bearbeiten")));
      if (s.hidden) parts.push(esc(t("ausgeblendet")));
      return parts.filter(Boolean).join(" · ");
    }
    function libraryHtml() {
      const codeCount = page.sections.filter((s) => s.type === "code").length;
      const libItem = (k) => {
          const d = K.SECTIONS[k], locked = d.premium && !paid, once = !!d.max && page.sections.filter((s) => s.type === k).length >= d.max;
          const full = (k === "code" && codeCount >= K.LIMITS.codeSections) || (k === "canvas" && !!canvasSec()) || once;
          return `<button type="button" class="xb-lib-item" data-insert="${k}" ${locked || full ? "disabled" : ""}>
              <span class="xb-lib-thumb xb-thumb-${k}" aria-hidden="true"><i></i><i></i><i></i></span>
              <b>${esc(t(d.label))}${locked ? ` <span class="xb-badge">${I.lock} Plus</span>` : ""}</b>
              <small>${esc(t(full ? (k === "canvas" ? "Schon auf deiner Seite – bearbeite sie unter „Elemente“." : once ? "Schon auf deiner Seite" : "Höchstens 3 Widgets pro Seite.") : d.desc))}</small>
            </button>`;
      };
      const groups = K.GROUPS.map((g) => {
        const items = K.TYPES.filter((k) => K.SECTIONS[k].group === g && !K.SECTIONS[k].internal).map(libItem).join("");
        return items ? `<h3 class="xb-h">${esc(t(g))}</h3><div class="xb-lib">${items}</div>` : "";
      }).join("");
      // Passend zur gewählten Richtung zuerst
      const P = D && D.PERSONAS && D.PERSONAS.find((x) => x.key === persona);
      const mine = P ? `<h3 class="xb-h">${esc(t("Passend für dich"))} · ${esc(t(P.label))}</h3><div class="xb-lib">${P.types.filter((k) => K.SECTIONS[k] && !K.SECTIONS[k].internal).map((k) => libItem(k)).join("")}</div>` : "";
      return `<div class="xb-pad"><button type="button" class="xb-back" data-back>${I.back}${esc(t("Zurück"))}</button>
        <h2 class="xb-h2">${esc(t("Abschnitt hinzufügen"))}</h2>${personaChips()}${mine}${groups}</div>`;
    }

    // ---- Felder eines Abschnitts ----
    const fieldId = (path) => `xb-f-${path.replace(/\./g, "-")}`;
    function fieldHtml(f, value, path, s) {
      const id = fieldId(path), label = f.label ? `<label class="xb-label" for="${id}">${esc(t(f.label))}</label>` : "";
      const ph = f.ph ? ` placeholder="${esc(t(f.ph))}"` : "";
      switch (f.type) {
        case "toggle":
          return `<label class="xb-check"><input type="checkbox" data-f="${path}" ${value ? "checked" : ""}><span>${esc(t(f.label))}</span></label>`;
        case "select":
          return `<div class="xb-field">${label}<select id="${id}" data-f="${path}">${Object.entries(f.options).map(([k, v]) => `<option value="${k}"${k === value ? " selected" : ""}>${esc(t(v))}</option>`).join("")}</select></div>`;
        case "textarea":
          return `<div class="xb-field">${label}<textarea id="${id}" rows="4" maxlength="${f.max}" data-f="${path}"${ph}>${esc(value)}</textarea></div>`;
        case "url": {
          const bad = value && !K.safeUrl(value);
          return `<div class="xb-field">${label}<input id="${id}" type="url" inputmode="url" maxlength="500" placeholder="https://" value="${esc(value)}" data-f="${path}">${bad ? `<small class="xb-warn">${esc(t("Bitte eine vollständige Adresse mit https:// eingeben."))}</small>` : ""}</div>`;
        }
        case "image": {
          const img = value && opts.ctx ? opts.ctx("").media(value) : "";
          return `<div class="xb-field"><span class="xb-label">${esc(t(f.label))}</span><div class="xb-image">
              ${img ? `<img src="${esc(img)}" alt="">` : `<span class="xb-image-empty">${esc(t("Kein Bild"))}</span>`}
              <label class="xb-btn xb-small" tabindex="0">${esc(t(img ? "Ersetzen" : "Hochladen"))}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" data-upload="${path}" hidden></label>
              ${img ? `<button type="button" class="xb-btn xb-small xb-ghost" data-clear="${path}">${esc(t("Entfernen"))}</button>` : ""}
            </div>${f.hint ? `<small class="xb-hint">${esc(t(f.hint))}</small>` : ""}</div>`;
        }
        case "embed": {
          const p = s.props, have = p.provider && p.eid;
          return `<div class="xb-field">${label}<input id="${id}" type="url" placeholder="https://youtube.com/…" data-embed value="${have ? esc(embedUrl(p)) : ""}">
              <small class="xb-hint" data-embed-note>${esc(t(have ? `Erkannt: ${p.provider}` : "YouTube, Vimeo oder Spotify"))}</small></div>
            <label class="xb-check"><input type="checkbox" data-f="own" ${p.own ? "checked" : ""}><span>${esc(t("Das ist mein eigenes Projekt (Community-Richtlinien, Regel 8)"))}</span></label>`;
        }
        case "datetime": {
          // Ortszeit im Feld, gespeichert als ISO in UTC
          const d = value ? new Date(value) : null, pad = (n) => String(n).padStart(2, "0");
          const local = d && !Number.isNaN(d.getTime()) ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}` : "";
          return `<div class="xb-field">${label}<input id="${id}" type="datetime-local" value="${local}" data-f="${path}" data-kind="datetime">
              <small class="xb-hint">${esc(t("Deine Ortszeit. Besucher sehen die verbleibende Zeit."))}</small></div>`;
        }
        case "range": {
          const v = Number.isFinite(Number(value)) && value !== "" ? Number(value) : f.def;
          return `<div class="xb-field">${label}<div class="xb-range"><input id="${id}" type="range" min="${f.min}" max="${f.max}" step="${f.step || 1}" value="${v}" data-f="${path}" data-kind="range"><output>${v}</output></div></div>`;
        }
        case "stamp": return "";
        case "code":
          return `<div class="xb-field">${label}<textarea id="${id}" class="xb-code" rows="14" spellcheck="false" maxlength="${f.max}" data-f="${path}" ${paid ? "" : "disabled"}>${esc(value)}</textarea>
              <small class="xb-hint">${esc(t("Läuft abgeschottet: kein Zugriff auf dein Konto, keine Anfragen ins Netz, keine Formulare. Die Farben deiner Seite stehen als var(--xp-accent) usw. bereit."))}</small></div>`;
        case "items": {
          const list = Array.isArray(value) ? value : [];
          const rows = list.map((it, i) => `<fieldset class="xb-item">
              <legend>${esc(t(f.add))} ${i + 1}</legend>
              <div class="xb-item-tools">
                <button type="button" class="xb-icon" data-item-move="-1" data-item="${path}.${i}" aria-label="${esc(t("Nach oben"))}" ${i === 0 ? "disabled" : ""}>${I.up}</button>
                <button type="button" class="xb-icon" data-item-move="1" data-item="${path}.${i}" aria-label="${esc(t("Nach unten"))}" ${i === list.length - 1 ? "disabled" : ""}>${I.down}</button>
                <button type="button" class="xb-icon" data-item-del="${path}.${i}" aria-label="${esc(t("Entfernen"))}">${I.trash}</button>
              </div>
              ${f.fields.map((g) => fieldHtml(g, it[g.k], `${path}.${i}.${g.k}`, s)).join("")}
            </fieldset>`).join("");
          return `<div class="xb-items"><span class="xb-label">${esc(t(f.label))}</span>${rows}
              <button type="button" class="xb-add xb-small" data-item-add="${path}" ${list.length >= f.max ? "disabled" : ""}>+ ${esc(t(f.add))}</button></div>`;
        }
        default:
          return `<div class="xb-field">${label}<input id="${id}" type="text" maxlength="${f.max || 200}" value="${esc(value)}" data-f="${path}"${ph}></div>`;
      }
    }
    const embedUrl = (p) => (p.provider === "youtube" ? `https://youtu.be/${p.eid}` : p.provider === "vimeo" ? `https://vimeo.com/${p.eid}` : `https://open.spotify.com/${p.eid}`);
    const seg = (name, map, value) => `<div class="xb-seg xb-seg-wide" role="group">${Object.entries(map).map(([k, v]) =>
      `<button type="button" data-${name}="${k}" aria-pressed="${k === value}">${esc(t(Array.isArray(v) ? v[0] : v))}</button>`).join("")}</div>`;

    function sectionHtml(s) {
      if (K.SECTIONS[s.type].appOnly) return appOnlyHtml(s);
      if (isPhone() && deskOnly(s)) return phoneOnlyHtml(s);
      const d = K.SECTIONS[s.type];
      const fields = d.fields.filter((f) => !f.when || f.when(s.props)).map((f) => fieldHtml(f, s.props[f.k], f.k, s)).join("");
      const variants = Object.keys(d.variants).length > 1 ? `<h3 class="xb-h">${esc(t("Variante"))}</h3>${seg("variant", d.variants, s.variant)}` : "";
      const locked = d.premium && !paid;
      return `<div class="xb-pad">
          <button type="button" class="xb-back" data-back>${I.back}${esc(t("Alle Abschnitte"))}</button>
          <div class="xb-sec-head"><h2 class="xb-h2">${esc(t(d.label))}</h2>
            <button type="button" class="xb-icon" data-dup="${esc(s.id)}" aria-label="${esc(t("Duplizieren"))}" title="${esc(t("Duplizieren"))}" ${page.sections.length >= K.LIMITS.sections || s.type === "canvas" || d.max === 1 ? "disabled" : ""}>${I.copy}</button>
            <button type="button" class="xb-icon xb-danger" data-del="${esc(s.id)}" aria-label="${esc(t("Löschen"))}" title="${esc(t("Löschen"))}">${I.trash}</button></div>
          ${locked ? `<p class="xb-note">${I.lock} ${esc(t("Eigener Code gehört zu Plus. Ohne Plus wird der Abschnitt nicht veröffentlicht."))} <a class="text-link" href="/preise">${esc(t("Tarife ansehen"))}</a></p>` : ""}
          ${s.type === "canvas" ? `<p class="xb-hint">${esc(t("Hier liegen Bilder, Texte, Grafiken, Social Links und Animationen frei platziert. Verschieben und skalieren kannst du sie direkt in der Vorschau."))}</p>
            <button type="button" class="xb-btn xb-primary" data-goto-elements>${esc(t("Elemente bearbeiten"))}</button>
            <button type="button" class="xb-btn xb-small" data-free-edit>${esc(t("Im freien Editor bearbeiten"))}</button>` : ""}
          ${variants}
          ${extraHtml(s, d)}
          ${fields ? `<h3 class="xb-h">${esc(t("Inhalt"))}</h3><div class="xb-fields">${fields}</div>` : ""}
          <h3 class="xb-h">${esc(t("Hintergrund"))}</h3>${seg("bg", K.STYLE.bg, s.bg)}
          ${ovPanelHtml(s)}
          <h3 class="xb-h">${esc(t("Abstand"))}</h3>${seg("pad", K.STYLE.pad, s.pad)}
          <h3 class="xb-h">${esc(t("Ausrichtung"))}</h3>${seg("align", K.STYLE.align, s.align)}
          <h3 class="xb-h">${esc(t("Erscheinen"))}</h3>${seg("anim", K.STYLE.anim, s.anim)}
          <h3 class="xb-h">${esc(t("Sichtbarkeit"))}</h3>
          <label class="xb-check"><input type="checkbox" data-hidden ${s.hidden ? "checked" : ""}><span>${esc(t("Für Besucher ausblenden"))}</span></label>
          <details class="xb-adv"><summary>${esc(t("Für eigenes CSS"))}</summary>
            <div class="xb-field"><label class="xb-label" for="xb-name">${esc(t("Name des Abschnitts"))}</label>
              <input id="xb-name" type="text" maxlength="24" pattern="[a-z][a-z0-9-]*" placeholder="z. B. projekte" value="${esc(s.name)}" data-name>
              <small class="xb-hint">${esc(t("Kleinbuchstaben, Ziffern, Bindestrich. Im CSS als .xp-u-NAME, außerdem immer #xp-ID und .xp-s-TYP.")).replace("ID", esc(s.id)).replace("TYP", esc(s.type))}</small></div>
          </details>
        </div>`;
    }

    // Zusätze der neuen Abschnitte über den Feldern: Hinweise, Galerie „Bilder hinzufügen“, „Gerade dran“ noch aktuell
    function extraHtml(s, d) {
      const out = [];
      if (d.note) out.push(`<p class="xb-note">${esc(t(d.note))}</p>`);
      if (d.hint) out.push(`<p class="xb-hint">${esc(t(d.hint))}</p>`);
      if (s.type === "gallery") {
        out.push((s.props.items || []).length >= K.LIMITS.items ? `<p class="xb-hint">${esc(t("Höchstens 12 Bilder pro Galerie."))}</p>`
          : `<label class="xb-btn xb-small" tabindex="0">${esc(t("Bilder hinzufügen"))}<input type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif" data-upload-many hidden></label>`);
      }
      if (s.type === "now" && K.stale(s.props.stamp)) {
        out.push(`<p class="xb-note">${esc(t("seit 3 Monaten nicht aktualisiert"))}</p><button type="button" class="xb-btn xb-small" data-now-fresh>${esc(t("Ist noch aktuell"))}</button>`);
      }
      return out.join("");
    }
    // „Gerade dran“: jede Änderung setzt den Stand auf den aktuellen Monat
    const touch = (s) => { if (s && s.type === "now") s.props.stamp = K.thisMonth(); };

    // Freie Fläche und Eigener Code: am Handy nur Hinweis, Sichtbarkeit, Reihenfolge, Duplizieren, Löschen
    const deskOnly = (s) => s.type === "canvas" || s.type === "code";
    function phoneOnlyHtml(s) {
      const d = K.SECTIONS[s.type], i = page.sections.indexOf(s);
      const note = s.type === "canvas" ? "Die freie Fläche bearbeitest du am Rechner – dort platzierst du Elemente frei. Hier kannst du sie verschieben, ausblenden oder löschen." : "Eigenen Code bearbeitest du am Rechner.";
      return `<div class="xb-pad">
          <button type="button" class="xb-back" data-back>${I.back}${esc(t("Alle Abschnitte"))}</button>
          <div class="xb-sec-head"><h2 class="xb-h2">${esc(t(d.label))}</h2>
            <button type="button" class="xb-icon" data-move="-1" data-id="${esc(s.id)}" aria-label="${esc(t("Nach oben"))}" ${i === 0 ? "disabled" : ""}>${I.up}</button>
            <button type="button" class="xb-icon" data-move="1" data-id="${esc(s.id)}" aria-label="${esc(t("Nach unten"))}" ${i === page.sections.length - 1 ? "disabled" : ""}>${I.down}</button>
            <button type="button" class="xb-icon" data-dup="${esc(s.id)}" aria-label="${esc(t("Duplizieren"))}" title="${esc(t("Duplizieren"))}" ${page.sections.length >= K.LIMITS.sections || s.type === "canvas" ? "disabled" : ""}>${I.copy}</button>
            <button type="button" class="xb-icon xb-danger" data-del="${esc(s.id)}" aria-label="${esc(t("Löschen"))}" title="${esc(t("Löschen"))}">${I.trash}</button></div>
          <p class="xb-note xb-desk-only">${I.desktop} ${esc(t(note))}</p>
          <h3 class="xb-h">${esc(t("Sichtbarkeit"))}</h3>
          <label class="xb-check"><input type="checkbox" data-hidden ${s.hidden ? "checked" : ""}><span>${esc(t("Für Besucher ausblenden"))}</span></label>
        </div>`;
    }

    // Nur in der App bearbeitbar (Karte: die Ortssuche braucht den App-Login). Hier nur lesbar: Hinweis, Reihenfolge,
    // Löschen. Inhalt und Gestaltung bleiben unangetastet und gehen beim Speichern unverändert mit.
    function appOnlyHtml(s) {
      const d = K.SECTIONS[s.type], i = page.sections.indexOf(s), pl = s.props && s.props.place;
      return `<div class="xb-pad">
          <button type="button" class="xb-back" data-back>${I.back}${esc(t("Alle Abschnitte"))}</button>
          <div class="xb-sec-head"><h2 class="xb-h2">${esc(t(d.label))}</h2>
            <button type="button" class="xb-icon" data-move="-1" data-id="${esc(s.id)}" aria-label="${esc(t("Nach oben"))}" ${i === 0 ? "disabled" : ""}>${I.up}</button>
            <button type="button" class="xb-icon" data-move="1" data-id="${esc(s.id)}" aria-label="${esc(t("Nach unten"))}" ${i === page.sections.length - 1 ? "disabled" : ""}>${I.down}</button>
            <button type="button" class="xb-icon xb-danger" data-del="${esc(s.id)}" aria-label="${esc(t("Löschen"))}" title="${esc(t("Löschen"))}">${I.trash}</button></div>
          <p class="xb-note xb-desk-only">${I.phone} ${esc(t("Diesen Baustein bearbeitest du in der Xyntal-App."))}</p>
          ${pl ? `<p class="xb-hint"><span>${esc(t("Ort"))}:</span> <span data-no-i18n>${esc(pl.label)}</span></p>` : ""}
        </div>`;
    }

    // ---- Beispielinhalte: nie öffentlich ----
    // Abschnitte, in denen nur der Beispielinhalt eines Designs steckt, werden beim Übernehmen ausgeblendet; die erste
    // Änderung am Inhalt blendet sie wieder ein. Erkennung wie beim Designwechsel (profile-designs.js isSample).
    const exampleType = (s) => D && D.isSample && D.DESIGNS && (["text", "embed", "code"].includes(s.type)
      || (K.SECTIONS[s.type].fields || []).some((f) => f.type === "items"));
    const isSampleSec = (s) => { try { return !!exampleType(s) && D.isSample(s, K, t); } catch { return false; } };
    const isExample = (s) => !!s.hidden && s.type !== "canvas" && isSampleSec(s);
    function hideSamples(pg) {
      let n = 0;
      pg.sections.forEach((s) => { if (!s.hidden && s.type !== "canvas" && isSampleSec(s)) { s.hidden = true; n++; } });
      return n;
    }
    // Änderung am Inhalt eines Abschnitts: ein ausgeblendetes Beispiel wird dabei sichtbar
    function contentChange(s, fn, key = "", opt = {}) {
      const ex = isExample(s);
      change(() => { fn(); if (ex) s.hidden = false; }, key, opt);
      if (!ex) return;
      const cb = panel.querySelector("[data-hidden]"); if (cb) cb.checked = false;
      say(t("Abschnitt ist jetzt für Besucher sichtbar."), "ok");
    }

    // ---- Overlays des Abschnitts (profile-kit.js OVERLAYS): Kacheln, Feineinstellung hinter „Mehr einstellen“ ----
    // Gratis 1, Plus bis 3 übereinander. Höchstens 2 bewegte auf der ganzen Seite (K.movingOverlays): darüber kommen
    // neue still dazu und „Bewegt“ ist gesperrt.
    let ovAdd = "";            // Abschnitt, bei dem gerade ein weiteres Overlay ausgewählt wird
    const ovOpen = new Set();  // aufgeklappte „Mehr einstellen“ (Abschnitt:Nummer)
    const ovFull = (s, i) => K.movingOverlays(page, { id: s.id, i }) >= K.OV_LIMITS.moving;
    function newOv(k, s, i) {
      const d = K.OVERLAYS[k];
      return { k, c: d.c0 || "accent", o: d.o, d: 3, m: d.move && !ovFull(s, i) };
    }
    function ovTiles(s, i, cur) {
      const used = (s.ov || []).map((e) => e.k);
      const tiles = Object.entries(K.OVERLAYS).map(([k, d]) => `<button type="button" class="xb-ovt" data-ov-pick="${k}" data-ov-i="${i}" aria-pressed="${cur === k}"${used.includes(k) && cur !== k ? " disabled" : ""}${d.move ? ` title="${esc(t("bewegt sich"))}"` : ""}>${esc(t(d.label))}${d.move ? ' <span class="xb-ov-dot" aria-hidden="true">●</span>' : ""}</button>`).join("");
      return `<div class="xb-ovts" role="group" aria-label="${esc(t("Overlay"))}"><button type="button" class="xb-ovt" data-ov-pick="" data-ov-i="${i}" aria-pressed="${!cur}">${esc(t("Keins"))}</button>${tiles}</div>`;
    }
    function ovMoreHtml(s, e, i) {
      const d = K.OVERLAYS[e.k], th = K.resolveTheme(page.theme), key = `${s.id}:${i}`;
      const custom = !K.OV_COLORS[e.c];
      const col = custom ? e.c : e.c === "accent2" ? th.accent2 : e.c === "text" ? th.text : th.accent;
      const color = d.c ? `<div class="xb-field"><span class="xb-label">${esc(t("Farbe"))}</span>
          <div class="xb-seg xb-seg-wide" role="group">${Object.entries(K.OV_COLORS).map(([k, v]) => `<button type="button" data-ov-c="${k}" data-ov-i="${i}" aria-pressed="${e.c === k}">${esc(t(v))}</button>`).join("")}
            <button type="button" data-ov-c="custom" data-ov-i="${i}" aria-pressed="${custom}">${esc(t("Eigene"))}</button></div>
          ${custom ? `<label class="xb-color"><input type="color" value="${esc(col)}" data-ov-hex data-ov-i="${i}"><span>${esc(t("Eigene Farbe"))}</span><code>${esc(col)}</code></label>` : ""}</div>` : "";
      const max = d.pos === "top" ? 60 : 100;
      const opacity = `<div class="xb-field"><label class="xb-label" for="xb-ov-o-${i}">${esc(t("Deckkraft"))} <output data-ov-o-out="${i}">${e.o} %</output></label>
          <input id="xb-ov-o-${i}" type="range" min="10" max="${max}" step="5" value="${e.o}" data-ov-o data-ov-i="${i}"></div>`;
      const density = d.d ? `<div class="xb-field"><label class="xb-label" for="xb-ov-d-${i}">${esc(t("Dichte"))}</label>
          <input id="xb-ov-d-${i}" type="range" min="1" max="5" step="1" value="${e.d}" data-ov-d data-ov-i="${i}">
          <span class="xb-range-ends" aria-hidden="true"><small>${esc(t("Wenig"))}</small><small>${esc(t("Viel"))}</small></span></div>` : "";
      const blocked = !e.m && ovFull(s, i);
      const move = d.move ? `<label class="xb-check${blocked ? " is-off" : ""}"><input type="checkbox" data-ov-m data-ov-i="${i}" ${e.m ? "checked" : ""} ${blocked ? "disabled" : ""}><span>${esc(t("Bewegt"))}</span></label>` : "";
      return `<details class="xb-adv xb-ov-more" data-ov-more="${esc(key)}"${ovOpen.has(key) ? " open" : ""}><summary>${esc(t("Mehr einstellen"))}</summary>
          <div class="xb-fields">${color}${opacity}${density}${move}</div></details>`;
    }
    function ovPanelHtml(s) {
      const list = s.ov || [];
      const many = list.length > 1 || ovAdd === s.id;
      const rows = list.map((e, i) => {
        const d = K.OVERLAYS[e.k];
        const still = d.move && !e.m && ovFull(s, i)
          ? `<p class="xb-hint" data-ov-still>${esc(t("Auf deiner Seite bewegen sich schon 2 Overlays. Dieses bleibt still – schalte woanders eins aus, damit es sich bewegt."))}</p>` : "";
        return `<div class="xb-ovr" data-ov-row="${i}">${many ? `<span class="xb-label">${esc(t("Overlay"))} ${i + 1}</span>` : ""}${ovTiles(s, i, e.k)}${still}${ovMoreHtml(s, e, i)}</div>`;
      }).join("");
      const adding = ovAdd === s.id && list.length && list.length < K.OV_LIMITS.perSection
        ? `<div class="xb-ovr" data-ov-row="${list.length}"><span class="xb-label">${esc(t("Overlay"))} ${list.length + 1}</span>${ovTiles(s, list.length, "")}</div>` : "";
      const more = list.length && list.length < K.OV_LIMITS.perSection && !adding
        ? `<button type="button" class="xb-add xb-small" data-ov-add>+ ${esc(t("Weiteres Overlay"))}${paid ? "" : ` <span class="xb-badge">${I.lock} Plus</span>`}</button>
          ${paid ? "" : `<p class="xb-note" data-ov-plus hidden>${I.lock} ${esc(t("Mehrere Overlays übereinander gehören zu Plus."))} <a class="text-link" href="/preise">${esc(t("Tarife ansehen"))}</a></p>`}` : "";
      const extra = !paid && list.length > 1 ? `<p class="xb-note">${I.lock} ${esc(t("Mehrere Overlays übereinander gehören zu Plus. Veröffentlicht wird nur das erste."))} <a class="text-link" href="/preise">${esc(t("Tarife ansehen"))}</a></p>` : "";
      return `<h3 class="xb-h">${esc(t("Overlay"))}</h3>
          ${list.length ? rows : `<div class="xb-ovr" data-ov-row="0">${ovTiles(s, 0, "")}</div>`}${adding}${more}${extra}`;
    }
    // Klick in den Overlay-Bereich; true = erledigt
    function ovClick(b, s) {
      if (!s) return false;
      if (b.hasAttribute("data-ov-add")) {
        if (!paid) { const n = panel.querySelector("[data-ov-plus]"); if (n) n.hidden = false; return true; }
        ovAdd = s.id; drawPanel();
        return true;
      }
      const i = Number(b.dataset.ovI);
      if (b.dataset.ovPick !== undefined) {
        const k = b.dataset.ovPick, list = s.ov || [];
        if (!k) {
          if (i < list.length) change(() => { list.splice(i, 1); if (list.length) s.ov = list; else delete s.ov; ovOpen.clear(); }, "", { panel: true });
          else { ovAdd = ""; drawPanel(); }
          return true;
        }
        if (list[i] && list[i].k === k) return true;
        ovAdd = "";
        change(() => { const next = [...list]; next[i] = newOv(k, s, i); s.ov = next; }, "", { panel: true });
        return true;
      }
      if (b.dataset.ovC && s.ov && s.ov[i]) {
        const e = s.ov[i], v = b.dataset.ovC;
        if (v === "custom") {
          if (!K.OV_COLORS[e.c]) return true;
          const th = K.resolveTheme(page.theme);
          change(() => { e.c = e.c === "accent2" ? th.accent2 : e.c === "text" ? th.text : th.accent; }, "", { panel: true });
        } else change(() => { e.c = v; }, "", { panel: true });
        return true;
      }
      return false;
    }

    // ---- Vorlagen (profile-designs.js): fertige Designs, Vorschau mit den eigenen Angaben ----
    const designInfo = () => {
      const c = opts.card || {}, pr = c.profile || {};
      const name = String(c.name || "").trim();
      return { name, first: name.split(/\s+/)[0] || "", handle: c.handle || "", headline: String(pr.headline || c.pitch || "").slice(0, 140),
        links: (Array.isArray(c.links) ? c.links : []).filter((l) => l && l.active !== false) };
    };
    const designPage = (key) => D.build(key, page, fullTheme(D.DESIGNS.find((d) => d.key === key).theme), designInfo(), K, t);
    // Richtung wählen: passende Vorlagen und Widgets zuerst (nur im Browser gemerkt)
    function personaChips() {
      if (!D || !D.PERSONAS) return "";
      return `<div class="xb-personas" role="group" aria-label="${esc(t("Deine Richtung"))}">${D.PERSONAS.map((p) =>
        `<button type="button" class="xb-chip" data-persona="${p.key}" aria-pressed="${p.key === persona}"><span aria-hidden="true">${p.icon}</span>${esc(t(p.label))}</button>`).join("")}</div>`;
    }
    const packLocked = () => !pack.allowed;
    // Hinweis und Freischalten (Kauf oder Gutschein), wenn die Seite Premium nutzt oder ein Premium-Design gezeigt wird
    function packBox(always) {
      if (!packLocked() || (!always && !K.isPackTheme(page.theme))) return "";
      return `<div class="xb-pack" data-pack-box>
          <p><b>${I.lock} ${esc(t("Gestaltungspaket"))}</b> · ${esc(t(K.isPackTheme(page.theme) ? "Deine Seite nutzt ein Premium-Design. Ausprobieren geht, veröffentlichen erst mit dem Gestaltungspaket." : "Alle Schriften, Effekte, Formen und Mauszeiger, eigene Musik, alle Profil-Designs und die Premium-Designs im Baukasten. Einmal zahlen, für immer behalten."))}</p>
          <div class="xb-pack-row">
            <button type="button" class="xb-btn xb-primary xb-small" data-buy-pack ${window.XyntalApp ? "" : "disabled"}>${esc(t("Gestaltungspaket kaufen"))}</button>
            <form class="xb-voucher" data-voucher><input type="text" name="code" maxlength="20" autocomplete="off" spellcheck="false" placeholder="XY-XXXX-XXXX" aria-label="${esc(t("Gutschein-Code"))}"><button type="submit" class="xb-btn xb-small">${esc(t("Einlösen"))}</button></form>
          </div>
        </div>`;
    }
    function designsHtml() {
      if (!D) return `<div class="xb-pad"><p class="xb-empty">${esc(t("Vorlagen konnten nicht geladen werden."))}</p></div>`;
      const tile = (d) => {
        const th = K.resolveTheme(d.theme), locked = d.pack && packLocked();
        return `<button type="button" class="xb-dz${d.pack ? " is-pack" : ""}" data-design="${d.key}" style="--a:${th.bg};--c:${th.accent}">
            <span class="xb-dz-thumb" data-thumb="${d.key}" aria-hidden="true" inert></span>
            ${d.pack ? `<em class="xb-dz-pro">${locked ? I.lock : "★"} ${esc(t("Premium"))}</em>` : ""}
            <span class="xb-dz-text"><b>${esc(t(d.name))}</b><small>${esc(t(d.desc))}</small></span>
          </button>`;
      };
      const fits = (d) => !persona || (d.for || []).includes(persona);
      const free = D.DESIGNS.filter((d) => !d.pack), pro = D.DESIGNS.filter((d) => d.pack);
      // Passende zuerst, darunter die, für die die Richtung an erster Stelle steht
      const rank = (d) => (d.for || []).indexOf(persona);
      const sort = (list) => [...list.filter(fits).sort((x, y) => rank(x) - rank(y)), ...list.filter((d) => !fits(d))];
      const P = D.PERSONAS && D.PERSONAS.find((x) => x.key === persona);
      return `<div class="xb-pad">
          <h3 class="xb-h">${esc(t("Wofür ist deine Seite?"))}</h3>${personaChips()}
          <p class="xb-hint">${esc(t("Ein Klick setzt Design und Aufbau auf einmal. Deine Angaben aus Karte und Profil, eigene Texte, Projekte und Zahlen bleiben erhalten. Rückgängig geht jederzeit."))}</p>
          ${packBox(false)}
          <h3 class="xb-h">${esc(t("Premium-Designs"))}</h3>
          ${packLocked() ? `<p class="xb-hint">${esc(t("Zum Ausprobieren frei. Veröffentlichen mit dem Gestaltungspaket."))}</p>` : ""}
          <div class="xb-dzs">${sort(pro).map(tile).join("")}</div>
          ${packBox(true) && !K.isPackTheme(page.theme) ? packBox(true) : ""}
          <h3 class="xb-h">${esc(t(P ? "Vorlagen" : "Alle Vorlagen"))}${P ? ` · ${esc(t(P.label))} ${esc(t("zuerst"))}` : ""}</h3>
          <div class="xb-dzs">${sort(free).map(tile).join("")}</div>
        </div>`;
    }
    // Kleine echte Vorschau jedes Designs (ohne Bewegung), erst wenn der Reiter offen ist
    function drawThumbs(host = panel) {
      const ctx = { ...opts.ctx(`<span class="btn btn-primary">${esc(t("Nachricht schreiben"))}</span>`), editing: false };
      if (ctx.canvasOpts) ctx.canvasOpts = { ...ctx.canvasOpts, edit: true };
      // Am Handy zeigen die Kacheln die Handy-Darstellung der Seite
      const W = isPhone() ? 390 : 1280;
      host.querySelectorAll("[data-thumb]").forEach((box, i) => setTimeout(() => {
        if (!box.isConnected) return;
        try {
          const pg = designPage(box.dataset.thumb);
          box.innerHTML = `<span class="xb-dz-scale" style="width:${W}px">${K.html(pg, ctx)}</span>`;
          box.querySelectorAll(".xp-sec").forEach((x) => x.classList.add("is-in"));
          box.querySelectorAll("a, button, iframe, input").forEach((x) => { x.setAttribute("tabindex", "-1"); });
          const inner = box.firstElementChild;
          inner.style.transform = `scale(${box.clientWidth / W})`;
        } catch { box.textContent = ""; }
      }, i * 40));
    }
    function applyDesign(key) {
      const d = D && D.DESIGNS.find((x) => x.key === key);
      if (!d) return;
      const next = designPage(key);
      if (!next) return;
      hideSamples(next);
      const mine = canvasSec(), keep = next.sections.find((s) => s.type === "canvas");
      if (mine && keep && mine !== keep && mine.props.page && mine.props.page.items.length
          && !confirm(t("Dieses Design bringt eine eigene freie Fläche mit und ersetzt deine. Rückgängig ist möglich. Weiter?"))) return;
      const own = !D.hasOwnCanvas(key) && next.sections.some((s) => s.type === "canvas");
      change(() => {
        const before = fullTheme();
        page = next;
        // Eigene freie Fläche, die bleibt, nimmt die Farben des neuen Designs mit
        if (own) followTheme(before);
      }, "", { noFollow: true });
      sel = null; view = "list"; tab = "sections";
      if (free) free.select(null);
      drawPanel();
      say(t(d.pack && packLocked() ? "Premium-Design „{n}“ zum Ausprobieren – veröffentlichen mit dem Gestaltungspaket." : "Design „{n}“ übernommen – Rückgängig mit ↶.").replace("{n}", t(d.name)), "ok");
      preview.scrollIntoView && $("[data-stage]").scrollTo({ top: 0, behavior: "smooth" });
    }

    // ---- Design ----
    function designHtml() {
      const th = K.resolveTheme(page.theme), issues = K.themeIssues(page.theme);
      const presets = Object.entries(K.THEMES).map(([k, v]) => `<button type="button" class="xb-theme${v.pack ? " is-pack" : ""}" data-preset="${k}" aria-pressed="${page.theme.preset === k}"
          style="--a:${v.bg};--b:${v.surface};--c:${v.accent};--d:${v.text}"><span class="xb-swatch" aria-hidden="true"><i></i><i></i><i></i></span>${esc(t(v.label))}${v.pack ? ` <span class="xb-badge">${packLocked() ? I.lock : "★"}</span>` : ""}</button>`).join("");
      const COLORS = { bg: "Hintergrund", surface: "Flächen", text: "Text", accent: "Akzent", accent2: "Akzent 2" };
      const colors = Object.entries(COLORS).map(([k, l]) => `<label class="xb-color"><input type="color" value="${th[k]}" data-color="${k}"><span>${esc(t(l))}</span><code>${th[k]}</code></label>`).join("");
      const custom = ["bg", "surface", "text", "accent", "accent2"].some((k) => page.theme[k]);
      return `<div class="xb-pad">
          <h3 class="xb-h">${esc(t("Theme"))}</h3><div class="xb-themes">${presets}</div>
          <h3 class="xb-h">${esc(t("Farben"))}</h3><div class="xb-colors">${colors}</div>
          ${custom ? `<button type="button" class="xb-btn xb-small xb-ghost" data-colors-reset>${esc(t("Farben des Themes wiederherstellen"))}</button>` : ""}
          <div class="xb-check-list" role="status">${issues.length ? issues.map((x) => `<p class="xb-warn">⚠ ${esc(t(x))}</p>`).join("") : `<p class="xb-ok">✓ ${esc(t("Gut lesbar (WCAG AA)."))}</p>`}</div>
          <h3 class="xb-h">${esc(t("Schrift"))}</h3>${fontHtml(th)}
          <h3 class="xb-h">${esc(t("Ecken"))}</h3>${seg("radius", K.RADII, th.radius)}
          <h3 class="xb-h">${esc(t("Dichte"))}</h3>${seg("density", K.DENSITY, th.density)}
          <h3 class="xb-h">${esc(t("Breite"))}</h3>${seg("width", K.WIDTHS, th.width)}
          <h3 class="xb-h">${esc(t("Bewegung"))}</h3>${seg("motion", K.MOTION, th.motion)}
          <h3 class="xb-h">${esc(t("Hintergrund-Effekt"))} <span class="xb-badge">${packLocked() ? I.lock : "★"} ${esc(t("Premium"))}</span></h3>${seg("fx", K.FX, th.fx)}
          ${packBox(false)}
        </div>`;
    }

    // Schrift: 8 Paare (gratis) und „Selbst mischen“ (Plus; ausprobieren geht, veröffentlicht wird dann die Textschrift)
    let mixOpen = false;  // „Selbst mischen“ bleibt beim Ausprobieren offen
    function fontHtml(th) {
      // Zustand direkt aus dem DOM: das toggle-Ereignis kommt erst nach dem Klick und ginge beim Neuzeichnen verloren
      const cur = panel.querySelector(".xb-mix"); if (cur) mixOpen = cur.open;
      const pair = K.pairOf(page.theme), stack = (k) => esc(K.FONTS[k][1]);
      const tiles = Object.entries(K.FONT_PAIRS).map(([k, p]) => `<button type="button" class="xb-fp" data-pair="${k}" aria-pressed="${pair === k}">
          <span class="xb-fp-h" style="font-family:${stack(p.head)}" aria-hidden="true">Aa</span>
          <span class="xb-fp-t" style="font-family:${stack(p.text)}" aria-hidden="true">${esc(t("Gut lesbarer Text"))}</span>
          <b>${esc(t(p.label))}</b></button>`).join("");
      const opt = (cur) => Object.entries(K.FONTS).map(([k, v]) => `<option value="${k}"${k === cur ? " selected" : ""}>${esc(t(v[0]))}</option>`).join("");
      const plus = !paid ? `<p class="xb-note">${I.lock} ${esc(t("Selbst gemischte Schriften gehören zu Plus. Ausprobieren geht – veröffentlicht wird dann deine Textschrift für alles."))} <a class="text-link" href="/preise">${esc(t("Tarife ansehen"))}</a></p>` : "";
      return `<div class="xb-fps">${tiles}</div>
          <details class="xb-adv xb-mix"${pair && !mixOpen ? "" : " open"}><summary>${esc(t("Selbst mischen"))}${paid ? "" : ` <span class="xb-badge">${I.lock} Plus</span>`}</summary>
            <div class="xb-fields">
              <div class="xb-field"><label class="xb-label" for="xb-font-head">${esc(t("Überschrift"))}</label><select id="xb-font-head" data-font-head>${opt(th.fontHead)}</select></div>
              <div class="xb-field"><label class="xb-label" for="xb-font-text">${esc(t("Text"))}</label><select id="xb-font-text" data-font-text>${opt(th.font)}</select></div>
              <p class="xb-hint" data-font-mix>${pair ? esc(t("Passt zum Paar „{n}“.").replace("{n}", t(K.FONT_PAIRS[pair].label))) : esc(t("Eigene Mischung"))}</p>
              ${plus}
            </div></details>`;
    }

    // ---- Code ----
    const cssBad = (css) => {
      const m = K.CSS_FORBIDDEN.exec(css || "");
      return m ? esc(t("„{x}“ ist nicht erlaubt – so lässt sich die Seite nicht speichern.").replace("{x}", m[1].trim())) : "";
    };
    function codeHtml() {
      return `<div class="xb-pad">
          <h3 class="xb-h">${esc(t("Eigenes CSS"))}</h3>
          ${paid ? "" : `<p class="xb-note">${I.lock} ${esc(t("Eigenes CSS und Widgets gehören zu Plus."))} <a class="text-link" href="/preise">${esc(t("Tarife ansehen"))}</a></p>`}
          <textarea class="xb-code" rows="16" spellcheck="false" maxlength="${K.LIMITS.css}" data-css placeholder=".xp-s-hero .xp-h1 { letter-spacing: -0.05em; }" ${paid ? "" : "disabled"}>${esc(page.css)}</textarea>
          <p class="xb-count"><span data-css-count>${page.css.length}</span> / ${K.LIMITS.css}</p>
          <p class="xb-warn" data-css-bad>${cssBad(page.css)}</p>
          <p class="xb-warn" data-css-dropped>${esc(droppedText())}</p>
          <details class="xb-adv" open><summary>${esc(t("So funktioniert es"))}</summary>
            <ul class="xb-doc">
              <li>${esc(t("Wirkt nur auf deine Seite – nie auf Kopfzeile, Menüs oder die Knöpfe von Xyntal."))}</li>
              <li>${esc(t(":root, html und body stehen für die Fläche deiner Seite."))}</li>
              <li>${esc(t("Abschnitte: .xp-s-hero, .xp-s-about, .xp-s-showcase … oder dein eigener Name als .xp-u-NAME."))}</li>
              <li>${esc(t("Variablen: --xp-bg, --xp-surface, --xp-text, --xp-muted, --xp-accent, --xp-accent-2, --xp-radius, --xp-font, --xp-space."))}</li>
              <li>${esc(t("Nicht erlaubt: @import, @font-face und url() – Bilder lädst du über den Showcase hoch."))}</li>
              <li>${esc(t("Eigenes HTML und JavaScript: Abschnitt „Eigener Code“ hinzufügen."))}</li>
            </ul>
          </details>
        </div>`;
    }

    // ---- Werte setzen ----
    function setPath(obj, path, value) {
      const keys = path.split(".");
      let o = obj;
      for (let i = 0; i < keys.length - 1; i++) o = o[keys[i]];
      o[keys[keys.length - 1]] = value;
    }
    function getPath(obj, path) { return path.split(".").reduce((o, k) => (o == null ? o : o[k]), obj); }
    function itemsField(s, path) { return K.SECTIONS[s.type].fields.find((f) => f.k === path.split(".")[0]); }

    panel.addEventListener("input", (e) => {
      if (tab === "ai" && ai && ai.onInput(e)) return;
      if (tab === "elements" && free && free.onInput(e)) return;
      const el = e.target, s = find(sel);
      if (el.matches("[data-f]") && s && el.type !== "checkbox" && el.tagName !== "SELECT") {
        let v = el.value;
        if (el.dataset.kind === "datetime") { const d = v ? new Date(v) : null; v = d && !Number.isNaN(d.getTime()) ? d.toISOString() : ""; }
        else if (el.dataset.kind === "range") { v = Number(v); const o = el.parentElement.querySelector("output"); if (o) o.textContent = v; }
        contentChange(s, () => { setPath(s.props, el.dataset.f, v); touch(s); }, `${s.id}:${el.dataset.f}`);
        if (el.type === "url") { const bad = el.value && !K.safeUrl(el.value); let w = el.parentElement.querySelector(".xb-warn"); if (bad && !w) el.insertAdjacentHTML("afterend", `<small class="xb-warn">${esc(t("Bitte eine vollständige Adresse mit https:// eingeben."))}</small>`); else if (!bad && w) w.remove(); }
      } else if (el.matches("[data-name]") && s) {
        const v = el.value.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 24);
        change(() => { s.name = /^[a-z][a-z0-9-]*$/.test(v) ? v : ""; }, `${s.id}:name`);
      } else if (el.matches("[data-embed]") && s) {
        const r = window.XyntalPageCanvas && window.XyntalPageCanvas.parseEmbed(el.value);
        const note = panel.querySelector("[data-embed-note]");
        if (note) note.textContent = r ? `${t("Erkannt")}: ${r.provider}` : el.value ? t("Diese Adresse wird nicht erkannt.") : t("YouTube, Vimeo oder Spotify");
        contentChange(s, () => { s.props.provider = r ? r.provider : ""; s.props.eid = r ? r.id : ""; }, `${s.id}:embed`);
      } else if ((el.matches("[data-ov-o]") || el.matches("[data-ov-d]")) && s && s.ov && s.ov[Number(el.dataset.ovI)]) {
        const i = Number(el.dataset.ovI), k = el.matches("[data-ov-o]") ? "o" : "d";
        change(() => { s.ov[i][k] = Number(el.value); }, `${s.id}:ov${i}${k}`);
        const out = panel.querySelector(`[data-ov-o-out="${i}"]`);
        if (k === "o" && out) out.textContent = `${el.value} %`;
      } else if (el.matches("[data-css]")) {
        panel.querySelector("[data-css-count]").textContent = el.value.length;
        panel.querySelector("[data-css-bad]").innerHTML = cssBad(el.value);
        change(() => { page.css = el.value; }, "css");
      }
    });
    panel.addEventListener("change", (e) => {
      if (tab === "ai" && ai && ai.onChange(e)) return;
      if (tab === "elements" && free && free.onChange(e)) return;
      if (tab === "designs" && e.target.matches("[data-design-keep]")) return;
      const el = e.target, s = find(sel);
      if (el.matches("[data-f]") && s && (el.type === "checkbox" || el.tagName === "SELECT")) {
        contentChange(s, () => { setPath(s.props, el.dataset.f, el.type === "checkbox" ? el.checked : el.value); touch(s); }, "", { panel: el.tagName === "SELECT" });
      } else if (el.matches("[data-hidden]") && s) change(() => { s.hidden = el.checked; }, "");
      else if (el.matches("[data-ov-m]") && s && s.ov && s.ov[Number(el.dataset.ovI)]) {
        const i = Number(el.dataset.ovI);
        // Grenze: mehr als 2 bewegte gehen nicht (der Schalter ist dann ohnehin gesperrt)
        if (el.checked && ovFull(s, i)) { el.checked = false; return; }
        change(() => { s.ov[i].m = el.checked; }, "", { panel: true });
      } else if (el.matches("[data-ov-hex]") && s && s.ov && s.ov[Number(el.dataset.ovI)]) {
        const i = Number(el.dataset.ovI);
        change(() => { s.ov[i].c = el.value.toLowerCase(); }, "", { panel: true });
      } else if (el.matches("[data-font-head]") || el.matches("[data-font-text]")) {
        const k = el.matches("[data-font-head]") ? "fontHead" : "font", other = k === "font" ? "fontHead" : "font";
        const th = K.resolveTheme(page.theme);
        change(() => { page.theme[k] = el.value; page.theme[other] = th[other]; }, "", { panel: true });
      }
      else if (el.matches("[data-color]")) {
        const k = el.dataset.color, v = el.value.toLowerCase();
        change(() => { page.theme[k] = v; }, "", { panel: true });
      } else if (el.matches("[data-upload]") && s) upload(el, s);
      else if (el.matches("[data-upload-many]") && s) uploadMany(el, s);
    });
    // Farbwähler: beim Ziehen nur die Vorschau, gespeichert wird bei „change“
    panel.addEventListener("input", (e) => {
      const el = e.target;
      if (!el.matches("[data-color]")) return;
      page.theme[el.dataset.color] = el.value.toLowerCase();
      const code = el.parentElement.querySelector("code"); if (code) code.textContent = el.value.toLowerCase();
      drawPreview();
    });
    // Tab in Code-Feldern rückt ein, statt das Feld zu verlassen (Escape, dann Tab verlässt es)
    panel.addEventListener("keydown", (e) => {
      if (tab === "ai" && ai && ai.onKeydown(e)) return;
      const el = e.target;
      if (e.key === "Tab" && !e.shiftKey && el.classList && el.classList.contains("xb-code") && !el.dataset.escaped) {
        e.preventDefault();
        el.setRangeText("  ", el.selectionStart, el.selectionEnd, "end");
        el.dispatchEvent(new Event("input", { bubbles: true }));
      } else if (e.key === "Escape" && el.classList && el.classList.contains("xb-code")) el.dataset.escaped = "1";
      else if (el.dataset) delete el.dataset.escaped;
    });

    panel.addEventListener("submit", (e) => { if (tab === "ai" && ai) ai.onSubmit(e); });
    panel.addEventListener("click", (e) => {
      if (tab === "ai" && ai && ai.onClick(e)) return;
      if (tab === "elements" && free && free.onClick(e)) return;
      const b = e.target.closest("button");
      if (!b || b.disabled) return;
      if (b.dataset.design) { applyDesign(b.dataset.design); return; }
      const s = find(sel);
      if (b.dataset.open) { sel = b.dataset.open; view = "section"; drawPanel(); markSelected(); scrollToSel(); return; }
      if (b.hasAttribute("data-library")) { view = "library"; drawPanel(); return; }
      if (b.hasAttribute("data-back")) { view = "list"; drawPanel(); return; }
      if (b.hasAttribute("data-free-edit")) { toFree(sel); return; }
      if (b.hasAttribute("data-rebuild")) {
        // Standard-Abschnitte, die bisherige Fläche ausgeblendet ans Ende; Theme und eigenes CSS bleiben
        const keep = { theme: page.theme, css: page.css }, old = page.sections.filter((x) => x.type === "canvas").map((x) => ({ ...x, hidden: true }));
        change(() => { const next = starterPage(); page = { ...next, ...keep, sections: [...next.sections, ...old] }; });
        sel = null; view = "list"; drawPanel();
        return;
      }
      if (b.hasAttribute("data-goto-elements")) { tab = "elements"; drawPanel(); if (free) free.afterPreview(); return; }
      if (b.dataset.insert === "canvas") {
        change(() => ensureCanvas());
        sel = canvasSec().id; tab = isPhone() ? "sections" : "elements"; view = isPhone() ? "section" : "list"; drawPanel(); markSelected(); scrollToSel();
        return;
      }
      if (b.dataset.insert) {
        const type = b.dataset.insert;
        const ns = localize(K.section(type, type === "cta" ? { bg: "soft", align: "center" } : undefined));
        touch(ns);
        const at = sel && find(sel) ? page.sections.indexOf(find(sel)) + 1 : page.sections.length;
        change(() => { page.sections.splice(at, 0, ns); });
        sel = ns.id; view = "section"; drawPanel(); markSelected(); scrollToSel();
        return;
      }
      if (b.dataset.hide) { const x = find(b.dataset.hide); change(() => { x.hidden = !x.hidden; }, "", { panel: true }); return; }
      if (b.dataset.move && b.dataset.id) { move(b.dataset.id, Number(b.dataset.move)); return; }
      if (b.dataset.dup) {
        const x = find(b.dataset.dup), copy = JSON.parse(JSON.stringify(x));
        copy.id = K.newId();
        change(() => {
          page.sections.splice(page.sections.indexOf(x) + 1, 0, copy);
          // Kopierte bewegte Overlays bleiben still, wenn sonst mehr als 2 auf der Seite liefen
          (copy.ov || []).forEach((e, i) => { if (e.m && K.movingOverlays(page, { id: copy.id, i }) >= K.OV_LIMITS.moving) e.m = false; });
        });
        sel = copy.id; drawPanel(); markSelected(); scrollToSel();
        return;
      }
      if (b.dataset.del) {
        const x = find(b.dataset.del);
        if (x.type === "canvas" && !confirm(t("Die freie Fläche wirklich löschen? Ihr Inhalt ist danach nur noch über „Rückgängig“ zu holen."))) return;
        change(() => page.sections.splice(page.sections.indexOf(x), 1));
        sel = null; view = "list"; drawPanel();
        return;
      }
      if (ovClick(b, s)) return;
      if (b.dataset.pair && K.FONT_PAIRS[b.dataset.pair]) {
        const p = K.FONT_PAIRS[b.dataset.pair];
        change(() => { page.theme.font = p.text; page.theme.fontHead = p.head; }, "", { panel: true });
        return;
      }
      if (s && b.dataset.variant) { change(() => { s.variant = b.dataset.variant; }, "", { panel: true }); return; }
      for (const k of ["bg", "pad", "align", "anim"]) if (s && b.dataset[k]) { change(() => { s[k] = b.dataset[k]; }, "", { panel: true }); return; }
      if (s && b.dataset.itemAdd) {
        const f = itemsField(s, b.dataset.itemAdd);
        const blank = {}; f.fields.forEach((g) => { blank[g.k] = g.type === "range" ? g.def : g.type === "toggle" ? false : ""; });
        contentChange(s, () => { const list = getPath(s.props, b.dataset.itemAdd) || []; list.push(blank); setPath(s.props, b.dataset.itemAdd, list); }, "", { panel: true });
        return;
      }
      if (s && b.dataset.itemDel) {
        const parts = b.dataset.itemDel.split("."), i = Number(parts.pop()), list = getPath(s.props, parts.join("."));
        contentChange(s, () => list.splice(i, 1), "", { panel: true });
        return;
      }
      if (s && b.dataset.itemMove) {
        const parts = b.dataset.item.split("."), i = Number(parts.pop()), list = getPath(s.props, parts.join(".")), j = i + Number(b.dataset.itemMove);
        if (j < 0 || j >= list.length) return;
        contentChange(s, () => { [list[i], list[j]] = [list[j], list[i]]; }, "", { panel: true });
        return;
      }
      if (s && b.hasAttribute("data-now-fresh")) { contentChange(s, () => touch(s), "", { panel: true }); return; }
      if (s && b.dataset.clear) { contentChange(s, () => setPath(s.props, b.dataset.clear, ""), "", { panel: true }); return; }
      if (b.dataset.preset) {
        // Neues Theme: eigene Farben, Schrift und Ecken fallen weg; Dichte, Breite und Bewegung bleiben
        const keep = { density: page.theme.density, width: page.theme.width, motion: page.theme.motion, fx: page.theme.fx };
        // Schrift des Themes als Paar (plex → Klar, serif → Buch, mono → Code, archivo → Kräftig)
        const pair = K.FONT_PAIRS[K.PRESET_PAIR[(K.THEMES[b.dataset.preset] || {}).font]];
        change(() => {
          page.theme = { preset: b.dataset.preset }; Object.entries(keep).forEach(([k, v]) => { if (v) page.theme[k] = v; });
          if (pair) { page.theme.font = pair.text; page.theme.fontHead = pair.head; }
        }, "", { panel: true });
        return;
      }
      if (b.hasAttribute("data-colors-reset")) { change(() => { ["bg", "surface", "text", "accent", "accent2"].forEach((k) => delete page.theme[k]); }, "", { panel: true }); return; }
      if (b.dataset.persona) {
        persona = persona === b.dataset.persona ? "" : b.dataset.persona;
        try { localStorage.setItem("xyntal-kit-persona", persona); } catch { /* privat */ }
        drawPanel(); return;
      }
      if (b.hasAttribute("data-buy-pack")) { buyPack(b); return; }
      if (b.dataset.fx) { change(() => { if (b.dataset.fx === "none") delete page.theme.fx; else page.theme.fx = b.dataset.fx; }, "", { panel: true }); return; }
      for (const k of ["font", "radius", "density", "width", "motion"]) if (b.dataset[k]) { change(() => { page.theme[k] = b.dataset[k]; }, "", { panel: true }); return; }
    });
    panel.addEventListener("submit", async (e) => {
      const f = e.target.closest("[data-voucher]");
      if (!f) return;
      e.preventDefault();
      const code = f.code.value.trim();
      if (!code) { f.code.focus(); return; }
      f.querySelector("button").disabled = true;
      say(t("Gutschein wird geprüft …"));
      const { data, error } = await safeRpc("redeem_design_voucher", { p_code: code });
      const res = error ? { ok: false, error: "error" } : data || {};
      if (res.ok) {
        await loadPack();
        say(t(res.already ? "Das Gestaltungspaket ist bei dir schon aktiv." : "Gutschein eingelöst – das Gestaltungspaket ist freigeschaltet ✓"), "ok");
        drawPanel();
        return;
      }
      const MSG = { invalid: "Diesen Gutschein gibt es nicht, oder er ist abgelaufen.", used: "Dieser Gutschein wurde schon eingelöst.", too_many: "Zu viele Versuche. Bitte warte eine Stunde." };
      say(t(MSG[res.error] || "Einlösen hat nicht geklappt. Versuch es gleich noch einmal."), "error");
      f.querySelector("button").disabled = false;
    });
    // Kauf über den App-Server (Stripe), wie in look-editor.js
    async function buyPack(button) {
      if (!window.XyntalApp) return;
      button.disabled = true; say(t("Weiter zu Stripe …"));
      try {
        if (!draftSaved) await saveDraft();
        try { sessionStorage.setItem("xy-pack-buy", "1"); } catch { /* egal */ }
        const r = await window.XyntalApp.api("POST", "/billing/design-pack/checkout", { returnTo: `${location.origin}${location.pathname}#baukasten` }, { websiteToken: true });
        if (r && r.url) { draftSaved = true; location.href = r.url; return; }
        say(t("Stripe hat keinen Link geliefert. Versuch es gleich noch einmal."), "error");
      } catch (err) {
        say((err && err.message) || t("Das hat nicht geklappt. Versuch es gleich noch einmal."), "error");
      }
      button.disabled = false;
    }
    // Aufgeklappte „Mehr einstellen“ der Overlays bleiben nach dem Neuzeichnen offen
    panel.addEventListener("toggle", (e) => {
      const d = e.target;
      if (d.matches && d.matches(".xb-mix")) { mixOpen = d.open; return; }
      if (!d.matches || !d.matches("[data-ov-more]")) return;
      if (d.open) ovOpen.add(d.dataset.ovMore); else ovOpen.delete(d.dataset.ovMore);
    }, true);
    panel.addEventListener("keydown", (e) => {
      const lab = e.target.closest("label.xb-btn");
      if (lab && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); lab.querySelector("input").click(); }
    });
    function move(id, dir) {
      const x = find(id), i = page.sections.indexOf(x), j = i + dir;
      if (j < 0 || j >= page.sections.length) return;
      change(() => { page.sections.splice(i, 1); page.sections.splice(j, 0, x); }, "", { panel: true });
      const btn = panel.querySelector(`[data-move="${dir}"][data-id="${id}"]`);
      if (btn && !btn.disabled) btn.focus();
    }
    function scrollToSel() {
      const el = preview.querySelector(`[data-sec="${sel}"]`);
      if (el) setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "nearest" }), 60);
    }

    // Ziehen und Ablegen in der Liste
    let dragId = null;
    panel.addEventListener("dragstart", (e) => { const row = e.target.closest(".xb-row"); if (!row) return; dragId = row.dataset.id; row.classList.add("is-drag"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", dragId); });
    panel.addEventListener("dragend", () => { dragId = null; panel.querySelectorAll(".is-drag, .is-over").forEach((x) => x.classList.remove("is-drag", "is-over")); });
    panel.addEventListener("dragover", (e) => {
      const row = e.target.closest(".xb-row"); if (!row || !dragId) return;
      e.preventDefault();
      panel.querySelectorAll(".is-over").forEach((x) => x.classList.remove("is-over"));
      if (row.dataset.id !== dragId) row.classList.add("is-over");
    });
    panel.addEventListener("drop", (e) => {
      const row = e.target.closest(".xb-row"); if (!row || !dragId || row.dataset.id === dragId) return;
      e.preventDefault();
      const x = find(dragId), target = find(row.dataset.id);
      change(() => { page.sections.splice(page.sections.indexOf(x), 1); page.sections.splice(page.sections.indexOf(target) + (e.offsetY > row.offsetHeight / 2 ? 1 : 0), 0, x); }, "", { panel: true });
    });

    // ---- Bilder hochladen (Showcase): wie im freien Editor, Bucket page-media, als WebP auf höchstens 1600 px ----
    async function upload(input, s) {
      const file = input.files && input.files[0], path = input.dataset.upload;
      input.value = "";
      if (!file) return;
      const name = await uploadFile(file);
      if (name) contentChange(s, () => setPath(s.props, path, name), "", { panel: true });
    }
    // Galerie „Bilder hinzufügen“: je Datei ein Eintrag, höchstens 12 Bilder pro Galerie
    async function uploadMany(input, s) {
      const files = [...(input.files || [])];
      input.value = "";
      if (!files.length) return;
      const room = Math.max(0, K.LIMITS.items - (s.props.items || []).length), take = files.slice(0, room), names = [];
      for (const f of take) { const n = await uploadFile(f); if (n) names.push(n); }
      // Während des Hochladens kann sich die Seite geändert haben (Rückgängig): den aktuellen Abschnitt nehmen
      const cur = find(s.id);
      if (names.length && cur) contentChange(cur, () => { cur.props.items = [...(cur.props.items || []), ...names.map((src) => ({ src, alt: "", caption: "" }))].slice(0, K.LIMITS.items); }, "", { panel: true });
      if (files.length > room) say(t("Höchstens 12 Bilder pro Galerie – die übrigen wurden nicht hinzugefügt."), "error");
    }
    async function uploadFile(file) {
      say(t("Bild wird hochgeladen …"));
      try {
        let blob = file, ext = file.type === "image/gif" ? "gif" : file.type === "image/png" ? "png" : "jpg";
        if (file.type !== "image/gif") {
          const bmp = await createImageBitmap(file);
          const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
          const cv = document.createElement("canvas"); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
          cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
          const webp = await new Promise((ok) => cv.toBlob(ok, "image/webp", 0.86));
          if (webp && webp.type === "image/webp") { blob = webp; ext = "webp"; }
        }
        if (blob.size > 3 * 1024 * 1024) throw new Error("size");
        const name = `${uid}/${crypto.randomUUID()}.${ext}`;
        const { error } = await sb.storage.from("page-media").upload(name, blob, { contentType: blob.type || `image/${ext}`, upsert: false });
        if (error) throw error;
        say("");
        return name;
      } catch (err) {
        say(t(err && err.message === "size" ? "Das Bild ist größer als 3 MB." : "Das Bild konnte nicht hochgeladen werden."), "error");
        return "";
      }
    }

    // ---- Freie Fläche (profile-free.js) ----
    // Legt die Fläche an, wenn es noch keine gibt: nach dem gewählten Abschnitt, sonst nach dem Kopfbereich
    function ensureCanvas() {
      if (canvasSec()) { canvasSec().hidden = false; return canvasSec(); }
      const th = fullTheme();
      const s = K.section("text");
      Object.assign(s, { type: "canvas", variant: "free", pad: "m", props: { page: C.normalize({ w: C.WIDE, h: 560, bg: { color: th.bg }, items: [] }) } });
      const cur = sel && find(sel);
      const hero = page.sections.findIndex((x) => x.type === "hero");
      const at = cur ? page.sections.indexOf(cur) + 1 : hero >= 0 ? hero + 1 : 0;
      page.sections.splice(at, 0, s);
      if (page.sections.length > K.LIMITS.sections) page.sections.length = K.LIMITS.sections;
      return s;
    }
    let free = null;
    if (window.XyntalFreeArea && C) {
      free = window.XyntalFreeArea.create({
        t, esc, panel, preview, stage: $("[data-stage]"),
        canvas: () => { const cs = canvasSec(); return cs && cs.props.page ? cs : null; },
        ensureCanvas, theme: () => fullTheme(), paid: () => paid, device: () => device, tab: () => tab,
        links: () => ((opts.card && Array.isArray(opts.card.links) ? opts.card.links : []).filter((l) => l && l.active !== false && l.id)),
        blocks: () => { const c = opts.ctx("").canvasOpts; const out = {}; Object.keys(C.BLOCKS).forEach((k) => { out[k] = c && c.block ? c.block(k) : ""; }); return out; },
        base: () => (opts.ctx("").base || ""),
        change, snapshot, commitFrom, restore: (json) => { page = JSON.parse(json); drawAll(); },
        drawPanel, drawPreview, say, upload: uploadFile,
        selectCanvas: () => { const cs = canvasSec(); if (cs) { sel = cs.id; markSelected(); } },
        showElements: () => { tab = "elements"; drawPanel(); },
      });
    }

    // ---- Xyntal-KI (profile-ai.js) ----
    // aiPreview: Seite des gerade gezeigten Vorschlags (nur Vorschau, nichts gespeichert)
    let ai = null, aiPreview = null;
    const aiBar = $("[data-ai-bar]");
    let aiBarActions = null;
    // Handy: ein neuer Vorschlag macht das Sheet halb hoch (Leiste und Vorschau oben sichtbar), „Vorschau zeigen“ schließt es
    function showAiPreview(p, actions, how = {}) {
      aiPreview = p ? K.normalize(p) : null;
      aiBarActions = aiPreview ? actions : null;
      if (aiPreview) {
        aiBar.innerHTML = `<div class="xb-done-t"><b>${esc(t("Vorschlag der KI"))}</b><small>${esc(t("So sähe deine Seite aus. Noch nichts ist gespeichert."))}</small></div>
          <div class="xb-done-b"><button type="button" class="xb-btn xb-primary" data-ai-bar-apply>${esc(t("Übernehmen"))}</button>
          <button type="button" class="xb-btn xb-ghost" data-ai-bar-drop>${esc(t("Verwerfen"))}</button></div>`;
        aiBar.hidden = false;
        hideDone();
        if (isPhone() && sheet) { if (how.focus) closeSheet(); else openSheet(60); }
      } else { aiBar.hidden = true; aiBar.innerHTML = ""; }
      drawPreview();
    }
    aiBar.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b || !aiBarActions) return;
      if (b.hasAttribute("data-ai-bar-apply")) aiBarActions.apply();
      else if (b.hasAttribute("data-ai-bar-drop")) aiBarActions.drop();
    });
    // Nach „Übernehmen“: der Server hat den Entwurf gespeichert – ihn laden, als ein Schritt im Verlauf
    async function reloadDraft() {
      const st = await sb.rpc("get_my_page_state");
      if (st.error) throw st.error;
      const draft = st.data && st.data.draft, saved = st.data && st.data.page;
      const next = K.isKit(draft) ? draft : K.isKit(saved) ? saved : null;
      if (!next) return;
      undo.push(JSON.stringify(page)); if (undo.length > 80) undo.shift(); redo.length = 0; lastKey = "";
      page = K.normalize(next);
      srvDraft = draft || null; srvSaved = saved || srvSaved;
      if (sel && !find(sel)) { sel = null; view = "list"; }
      dirty = true; draftSaved = true;
      drawPreview(); buttons();
    }
    if (window.XyntalPageAi) {
      ai = window.XyntalPageAi.create({
        t, esc, panel, tab: () => tab, say,
        flush: async () => (canDraft ? saveDraft() : true),
        reload: reloadDraft,
        reloadCard: async () => { if (opts.refreshCard) { await opts.refreshCard(); drawPreview(); } },
        showPreview: showAiPreview,
      });
    }

    // ---- Speichern ----
    function saveError(err) {
      const code = err && err.code, msg = String((err && err.message) || "");
      if (code === "54000") return t(/too large/.test(msg) ? "Die Seite ist zu groß. Kürze Texte oder Code." : "Zu viele Abschnitte oder Elemente für deinen Tarif.");
      if (code === "P0002") return t("Lege zuerst deine Karte an.");
      if (code === "28000") return t("Bitte melde dich neu an.");
      if (/design pack needed/.test(msg)) return t("Premium-Designs gehören zum Gestaltungspaket. Kauf es oder löse einen Gutschein ein.");
      if (/overlays needs plus/.test(msg)) return t("Mehrere Overlays übereinander gehören zu Plus. Lass pro Abschnitt eins stehen oder wechsle den Tarif.");
      if (/font mix needs plus/.test(msg)) return t("Deine Schrift-Mischung gehört zu Plus. Wähl ein fertiges Schriftpaar oder wechsle den Tarif.");
      if (/needs plus/.test(msg)) return t("Eigenes CSS und eigener Code gehören zu Plus. Entferne sie oder wechsle den Tarif.");
      if (/map only in app/.test(msg)) return t("Die Karte änderst du in der Xyntal-App. Hier kannst du sie nur verschieben oder löschen.");
      if (code === "42501") return t("Dein Konto ist gesperrt – Änderungen sind gerade nicht möglich.");
      if (/XYNTAL_MODERATION:beleidigung/.test(msg)) return t("Bitte bleib respektvoll: Ein Text enthält eine Beleidigung und wurde nicht gespeichert.");
      if (/XYNTAL_MODERATION:scam/.test(msg)) return t("Ein Text sieht nach Betrug oder Spam aus und wurde nicht gespeichert.");
      if (/XYNTAL_MODERATION/.test(msg)) return t("Ein Text oder eine Adresse ist nicht erlaubt (z. B. Kurzlinks oder verschleierte Adressen).");
      if (/embed not confirmed/.test(msg)) return t("Bitte bestätige beim Video / bei der Musik, dass es dein eigenes Projekt ist.");
      if (/invalid css/.test(msg)) return t("Das CSS enthält etwas Unerlaubtes (@import, url() oder Ähnliches).");
      if (/invalid (section|page|theme)/.test(msg) || code === "22023") return t("Die Datenbank kennt den Baukasten noch nicht oder lehnt einen Wert ab – bitte das neueste SQL ausführen.");
      return t("Speichern hat nicht geklappt. Bitte versuch es noch einmal.");
    }
    // Was gespeichert wird: bereinigt; ohne Plus kein CSS und keine Code-Abschnitte
    function outgoing() {
      const p = K.normalize(page);
      if (!paid) {
        p.css = ""; p.sections = p.sections.filter((s) => s.type !== "code");
        // Ohne Plus: ein Overlay je Abschnitt, Schrift-Mischung ohne Paar wird zur Textschrift für alles
        p.sections.forEach((s) => { if (s.ov && s.ov.length > K.OV_LIMITS.free) s.ov = s.ov.slice(0, K.OV_LIMITS.free); });
        if (K.fontNeedsPlus(p.theme)) delete p.theme.fontHead;
      }
      // Ohne Gestaltungspaket: ähnliches freies Theme, kein Effekt (page_check lehnt sonst ab)
      if (packLocked() && K.isPackTheme(p.theme)) {
        const FREE = { luxe: "xyntal", aurora: "midnight", holo: "paper", noir: "minimal" };
        if (FREE[p.theme.preset]) p.theme.preset = FREE[p.theme.preset];
        delete p.theme.fx;
      }
      return p;
    }
    function scheduleDraft() {
      if (!canDraft) return;
      clearTimeout(draftTimer);
      draftTimer = setTimeout(saveDraft, 1500);
      say(t("Änderungen …"), "", true);
    }
    async function saveDraft() {
      clearTimeout(draftTimer);
      if (!canDraft || draftSaved) return true;
      const out = outgoing();
      const { error } = await sb.rpc("save_my_page_draft", { p_page: out });
      if (error) { say(saveError(error), "error"); return false; }
      srvDraft = out;
      draftSaved = true;
      say(t("Entwurf gespeichert – noch nicht veröffentlicht."), "", true);
      return true;
    }
    publishBtn.addEventListener("click", async () => {
      if (busy) return;
      if (!paid && (page.css || page.sections.some((s) => s.type === "code")) && !confirm(t("Eigenes CSS und Widgets gehören zu Plus und werden nicht veröffentlicht. Trotzdem veröffentlichen?"))) return;
      if (packLocked() && K.isPackTheme(page.theme) && !confirm(t("Premium-Theme und Hintergrund-Effekt gehören zum Gestaltungspaket und werden ohne es nicht veröffentlicht (die Seite bekommt ein ähnliches freies Theme). Trotzdem veröffentlichen?"))) return;
      if (!paid && page.sections.some((s) => s.ov && s.ov.length > K.OV_LIMITS.free) && !confirm(t("Mehrere Overlays übereinander gehören zu Plus. Veröffentlicht wird pro Abschnitt nur das erste. Trotzdem veröffentlichen?"))) return;
      if (!paid && K.fontNeedsPlus(page.theme) && !confirm(t("Deine Schrift-Mischung gehört zu Plus. Veröffentlicht wird deine Textschrift für alles. Trotzdem veröffentlichen?"))) return;
      busy = true; buttons(); say(t("Wird veröffentlicht …"));
      clearTimeout(draftTimer);
      const out = outgoing();
      const { error } = await sb.rpc("save_my_page", { p_page: out });
      busy = false;
      if (error) { say(saveError(error), "error"); buttons(); return; }
      srvSaved = out; srvDraft = null;
      dirty = false; draftSaved = true;
      say(t("Veröffentlicht ✓"), "ok");
      hideDone();
      buttons();
    });
    $("[data-close]").addEventListener("click", async () => {
      if (startMode === "restart") { closeStart(); return; }
      if (!draftSaved && canDraft) { say(t("Entwurf wird gespeichert …")); await saveDraft(); }
      if (!draftSaved && !confirm(t("Ungespeicherte Änderungen verwerfen?"))) return;
      draftSaved = true;
      location.assign(location.pathname);
    });
    window.addEventListener("beforeunload", (e) => { if (!draftSaved) { e.preventDefault(); e.returnValue = ""; } });

    // ---- Kopfzeile ----
    root.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => { tab = b.dataset.tab; drawPanel(); }));
    $("[data-redo-m]").addEventListener("click", () => { toggleMenu(false); doRedo(); });
    root.querySelectorAll("[data-pv-lang]").forEach((b) => b.addEventListener("click", () => {
      pvLang = b.dataset.pvLang;
      root.querySelectorAll("[data-pv-lang]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      drawPreview();
    }));
    root.querySelectorAll("[data-device]").forEach((b) => b.addEventListener("click", () => {
      device = b.dataset.device; frame.dataset.device = device;
      root.querySelectorAll("[data-device]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      if (canvasSec()) { drawPreview(); if (tab === "elements") drawPanel(); }
    }));
    undoBtn.addEventListener("click", doUndo);
    redoBtn.addEventListener("click", doRedo);
    document.addEventListener("keydown", (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z") return;
      if (e.target.closest && e.target.closest("input, textarea")) return;
      e.preventDefault();
      if (e.shiftKey) doRedo(); else doUndo();
    });
    const menu = $("[data-menu]"), moreBtn = $("[data-more]");
    const toggleMenu = (on) => { menu.hidden = !on; moreBtn.setAttribute("aria-expanded", String(on)); };
    moreBtn.addEventListener("click", () => toggleMenu(menu.hidden));
    document.addEventListener("click", (e) => { if (!menu.hidden && !e.target.closest(".xb-more")) toggleMenu(false); });
    $("[data-starter]").addEventListener("click", () => {
      toggleMenu(false);
      if (!confirm(t("Neu beginnen? Deine eigenen Texte, Projekte und Zahlen bleiben erhalten. Rückgängig ist möglich."))) return;
      showStart("restart");
    });
    // Zum freien Editor (Menü „Zur freien Seite wechseln“ und „Im freien Editor bearbeiten“ bei der Freien Fläche)
    // Mit Freier Fläche bearbeitet der freie Editor nur diese (welche: sessionStorage), der Rest der Seite bleibt
    async function toFree(id) {
      // Was der freie Editor gleich lädt: offene Änderungen werden vorher zum Entwurf (gleiche Regel: K.freeCanvas)
      const canvas = !!K.freeCanvas(srvSaved, !draftSaved && canDraft ? outgoing() : srvDraft, id);
      if (!confirm(t(canvas ? "Zum freien Editor wechseln? Dort bearbeitest du die Freie Fläche, der Rest deiner Seite bleibt, wie er ist."
        : "Zum freien Editor wechseln? Deine Seite hat keine Freie Fläche – sobald du dort etwas änderst, ersetzt das deinen Baukasten-Entwurf, beim Veröffentlichen auch die Seite."))) return;
      // Entwurf ließ sich nicht sichern: nicht wechseln, die Fehlermeldung bleibt stehen
      if (!draftSaved && !(await saveDraft())) return;
      draftSaved = true;
      try { if (id) sessionStorage.setItem("xyntal-kit-canvas", id); else sessionStorage.removeItem("xyntal-kit-canvas"); } catch { /* dann die erste Fläche */ }
      location.assign(`${location.pathname}#frei`);
      location.reload();
    }
    $("[data-free]").addEventListener("click", () => { toggleMenu(false); toFree(); });
    $("[data-remove]").addEventListener("click", async () => {
      toggleMenu(false);
      if (!confirm(t("Baukasten entfernen? Deine Seite zeigt dann wieder die Standardansicht. Die letzten Fassungen bleiben gespeichert."))) return;
      const { error } = await sb.rpc("save_my_page", { p_page: null });
      if (error) { say(saveError(error), "error"); return; }
      draftSaved = true;
      location.assign(location.pathname);
    });

    // ---- Start in 60 Sekunden: Auswahl eines Designs, gefüllt mit den eigenen Angaben ----
    // mode "first": erster Start (nichts angelegt, „Fertig“ schließt ohne Spuren); "restart": Menü „Neu beginnen mit einem Design“
    let startMode = "";
    const startEl = $("[data-start]"), doneEl = $("[data-done]");
    function startHtml() {
      const head = `<h2 class="xb-start-h">${esc(t("Wie soll deine Seite aussehen?"))}</h2>`;
      if (!(opts.card && opts.card.name)) {
        return `<div class="xb-start-in">${head}<p class="xb-start-msg">${esc(t("Deine Seite baut auf deiner Karte auf. Leg sie zuerst an – das dauert eine Minute."))}</p>
          <a class="xb-btn xb-primary" href="/meine-karte">${esc(t("Karte anlegen"))}</a></div>`;
      }
      if (!D || !D.DESIGNS) {
        return `<div class="xb-start-in">${head}<p class="xb-start-msg">${esc(t("Vorlagen konnten nicht geladen werden."))}</p>
          <button type="button" class="xb-btn xb-primary" data-start-default>${esc(t("Mit Standard-Abschnitten starten"))}</button></div>`;
      }
      const tiles = D.DESIGNS.map((d) => {
        const th = K.resolveTheme(d.theme);
        return `<button type="button" class="xb-dz" data-start-design="${d.key}" style="--a:${th.bg};--c:${th.accent}">
            <span class="xb-dz-thumb" data-thumb="${d.key}" aria-hidden="true" inert></span>
            <span class="xb-dz-text"><b>${esc(t(d.name))}</b><small>${esc(t(d.desc))}</small></span>
          </button>`;
      }).join("");
      return `<div class="xb-start-in">${head}
          <p class="xb-start-msg">${esc(t("Wähl ein Design – wir füllen es mit deinen Angaben aus Karte und Profil. Alles lässt sich danach ändern."))}</p>
          <div class="xb-dzs">${tiles}</div></div>`;
    }
    function showStart(mode) {
      startMode = mode;
      toggleMenu(false); hideDone(); closeSheet();
      app.classList.add("is-start");
      startEl.hidden = false; startEl.innerHTML = startHtml(); startEl.scrollTop = 0;
      drawThumbs(startEl);
      const first = startEl.querySelector("button, a"); if (first && mode === "restart") first.focus();
    }
    function closeStart() {
      startMode = ""; app.classList.remove("is-start");
      startEl.hidden = true; startEl.innerHTML = "";
    }
    // Erster Start: Seite direkt setzen (kein Schritt im Verlauf); nach „Neu beginnen“ wie der Reiter „Vorlagen“ (rückgängig machbar)
    function startWith(key) {
      const restart = startMode === "restart";
      closeStart();
      if (restart) applyDesign(key);
      else {
        const d = D.DESIGNS.find((x) => x.key === key), next = d && designPage(key);
        if (!next) return;
        hideSamples(next);
        page = next; dirty = true; draftSaved = false;
        sel = null; view = "list"; tab = "sections";
        scheduleDraft(); drawAll();
      }
      showDone();
    }
    function startDefault() {
      closeStart();
      page = starterPage(); dirty = true; draftSaved = false;
      sel = null; view = "list"; tab = "sections";
      scheduleDraft(); drawAll();
    }
    startEl.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.startDesign) startWith(b.dataset.startDesign);
      else if (b.hasAttribute("data-start-default")) startDefault();
    });
    // Erfolgsleiste über der Vorschau
    function showDone() {
      const hidden = page.sections.some(isExample);
      doneEl.innerHTML = `<div class="xb-done-t"><b>${esc(t("Deine Seite ist fertig."))}</b>${hidden ? `<small>${esc(t("Abschnitte mit Beispieltext bleiben ausgeblendet, bis du sie bearbeitest."))}</small>` : ""}</div>
        <div class="xb-done-b"><button type="button" class="xb-btn xb-primary" data-done-publish>${esc(t("Jetzt veröffentlichen"))}</button>
        <button type="button" class="xb-btn xb-ghost" data-done-close>${esc(t("Erst anpassen"))}</button></div>`;
      doneEl.hidden = false;
    }
    function hideDone() { doneEl.hidden = true; doneEl.innerHTML = ""; }
    doneEl.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.hasAttribute("data-done-publish")) publishBtn.click();
      else if (b.hasAttribute("data-done-close")) hideDone();
    });

    // ---- Handy: Bottom-Sheet und untere Leiste ----
    // sheet: 0 zu, 60 oder 92 (% der Höhe). Leiste: Tipp öffnet bei 60 %, erneuter Tipp auf denselben Reiter schließt.
    let sheet = 0;
    const bar = $("[data-bar]");
    function syncBar() { root.querySelectorAll("[data-bar-tab]").forEach((b) => b.setAttribute("aria-pressed", String(!!sheet && b.dataset.barTab === tab))); }
    function openSheet(h = 60) { sheet = h; app.dataset.sheet = String(h); syncBar(); }
    function closeSheet() { sheet = 0; delete app.dataset.sheet; syncBar(); }
    bar.addEventListener("click", (e) => {
      const b = e.target.closest("[data-bar-tab]");
      if (!b) return;
      if (sheet && tab === b.dataset.barTab) { closeSheet(); return; }
      tab = b.dataset.barTab;
      if (tab === "sections") view = "list";
      drawPanel(); openSheet(sheet || 60);
    });
    // Griff: Tippen wechselt 60 ↔ 92 %, Ziehen nach oben 92 %, nach unten kleiner bzw. zu
    const grip = $("[data-grip]");
    let gripY = null, gripMoved = false;
    grip.addEventListener("pointerdown", (e) => { gripY = e.clientY; gripMoved = false; try { grip.setPointerCapture(e.pointerId); } catch { /* egal */ } });
    grip.addEventListener("pointermove", (e) => { if (gripY !== null && Math.abs(e.clientY - gripY) > 12) gripMoved = true; });
    grip.addEventListener("pointerup", (e) => {
      if (gripY === null) return;
      const dy = e.clientY - gripY; gripY = null;
      if (!gripMoved) return;
      if (dy < 0) openSheet(92); else if (sheet === 92 && dy < 220) openSheet(60); else closeSheet();
    });
    grip.addEventListener("pointercancel", () => { gripY = null; });
    grip.addEventListener("click", () => { if (gripMoved) { gripMoved = false; return; } if (sheet === 92) openSheet(60); else openSheet(92); });
    // Fokus in einem Textfeld: Sheet ganz hoch, damit die Tastatur nichts verdeckt
    panel.addEventListener("focusin", (e) => {
      if (isPhone() && sheet && e.target.matches("input[type=text], input[type=url], input:not([type]), textarea")) openSheet(92);
    });
    // Wechsel zwischen Handy und breitem Fenster: Vorschau-Gerät mitnehmen
    const onMQ = () => {
      device = isPhone() ? "phone" : root.querySelector('[data-device="phone"][aria-pressed="true"]') ? "phone" : "desktop";
      frame.dataset.device = device;
      if (!isPhone()) closeSheet();
      if (!app.hidden) { drawPanel(); drawPreview(); }
    };
    if (phoneMQ.addEventListener) phoneMQ.addEventListener("change", onMQ);
    frame.dataset.device = device;

    // is_premium / is_admin der eigenen Zeile (wie page-editor.js); Admins haben alles von Plus
    async function ownFlags() {
      const r = await safeRpc("get_my_profile");
      if (r.error && (r.error.code === "PGRST202" || r.status === 404)) return sb.from("profiles").select("is_premium,is_admin").eq("id", uid).maybeSingle();
      return { data: r.error ? null : (Array.isArray(r.data) ? r.data[0] : r.data) || null };
    }

    // Gestaltungspaket: get_my_design_pack (Migration 20270101120000); fehlt sie, zählen nur Admins
    async function loadPack() {
      const r = await safeRpc("get_my_design_pack");
      if (!r.error && r.data && typeof r.data === "object") pack = { allowed: !!r.data.allowed, admin: !!r.data.admin, pack: !!r.data.pack };
    }

    // ---- Start ----
    (async () => {
      const { data: { session } } = await sb.auth.getSession();
      if (!session) { loading.innerHTML = `${esc(t("Melde dich an, um deine Seite zu gestalten."))} <a class="text-link" href="/login">${esc(t("Anmelden"))}</a>`; return; }
      uid = session.user.id;
      try {
        const [st, pr] = await Promise.all([sb.rpc("get_my_page_state"), ownFlags()]);
        let saved = null, draft = null;
        if (st.error) { const p = await sb.rpc("get_my_page"); if (p.error) throw p.error; saved = p.data; }
        else { canDraft = true; saved = st.data && st.data.page; draft = st.data && st.data.draft; }
        paid = !!(pr && pr.data && (pr.data.is_premium || pr.data.is_admin));
        pack.allowed = pack.admin = !!(pr && pr.data && pr.data.is_admin);
        await loadPack();
        srvSaved = saved || null; srvDraft = draft || null;
        // Ohne Karte gibt es nichts zu füllen: Hinweis und Weg zur Karte (Startauswahl im Zustand „keine Karte“)
        if (!(opts.card && opts.card.name)) { loading.hidden = true; app.hidden = false; showStart("first"); buttons(); return; }
        if (K.isKit(draft)) { page = K.normalize(draft); dirty = true; say(t("Dein Entwurf ist geladen – noch nicht veröffentlicht.")); }
        else if (K.isKit(saved)) page = K.normalize(saved);
        else if (saved && Array.isArray(saved.items) && saved.items.length) {
          // Erster Start mit bisheriger freier Seite: als Freie Fläche übernehmen
          page = K.fromLegacy(saved);
          dirty = true; draftSaved = false;
          say(t("Noch nicht veröffentlicht."));
        } else {
          // Erster Start ohne alles: Auswahl eines Designs. Bis zur Wahl ist nichts angelegt.
          loading.hidden = true; app.hidden = false;
          showStart("first");
          buttons();
          return;
        }
        loading.hidden = true; app.hidden = false;
        drawAll();
      } catch {
        loading.textContent = t("Deine Seite lässt sich gerade nicht laden. Bitte versuch es später noch einmal.");
      }
    })();
  }

  window.XyntalProfileBuilder = { open };
})();
