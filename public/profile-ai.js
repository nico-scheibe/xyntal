// Xyntal-KI im Baukasten (Reiter „KI“ in profile-builder.js): dieselbe KI wie im AI-Center der App,
// über den App-Server (POST /ai/assistant mit surface "page", app-api.js). Dort bekommt sie nur die
// Werkzeuge für die eigene Seite (xyntal-app-windows server/src/ai/pageTools.ts) und speichert nie selbst:
// Jeder Vorschlag ist eine Karte. Die Seite des Vorschlags (pagePreviews) zeigt der Baukasten sofort in
// der Vorschau; „Übernehmen“ bestätigt die Karte (POST /ai/proposals/:id/confirm, der Server speichert den
// Entwurf), danach lädt der Baukasten den Entwurf neu – rückgängig machbar wie jede andere Änderung.
// Veröffentlicht wird weiterhin nur über „Veröffentlichen“. Mit Plus schreibt die KI auch eigenen Code
// (Sandbox xp-widget.html), CSS und die freie Fläche – wie Claude über den Connector. Deutsch und Englisch: t() und accept-language.
(() => {
  const KEY = "xyntal-kit-ai";
  const MAX = 2000;
  // Bilder als Vorlage (Screenshot, Vorbild, Skizze): höchstens 4 pro Nachricht, verkleinert auf 1600 px,
  // je unter 4 MB (Grenzen wie der App-Server, server/src/ai/routes.ts parseImages)
  const MAX_IMAGES = 4, IMG_EDGE = 1600, IMG_BYTES = 4 * 1024 * 1024;
  const IMG_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
  const PIC = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/></svg>';
  // save_my_profile_texts: Profiltexte (Überschrift, Über mich, Angebot, Suche, Kartensatz, Link-Namen) – gilt sofort, ohne Vorschau
  const PAGE_TOOLS = ["save_my_profile_page_draft", "restore_previous_profile_page_draft", "save_my_profile_texts"];
  const IDEAS = [
    "Mach meine Seite moderner und dunkler.",
    "Schreib einen kurzen Text über mich aus meinem Profil.",
    "Füg einen Abschnitt mit meinen Skills hinzu.",
    "Bau mir eine Developer-Seite mit GitHub-Links.",
  ];

  function create(h) {
    const { t, esc } = h;
    let state = { conv: "", msgs: [] };
    try { state = { conv: "", msgs: [], ...JSON.parse(sessionStorage.getItem(KEY) || "{}") }; } catch { /* privat */ }
    if (!Array.isArray(state.msgs)) state.msgs = [];
    // Offene Karten gelten nur in dieser Sitzung des Baukastens (der Server hält sie 24 h, die Vorschau nicht)
    state.msgs.forEach((m) => { if (m.card && m.card.status === "pending") m.card.status = "stale"; });
    let busy = false, draft = "", active = "";
    // Angehängte Bilder der nächsten Nachricht: { name, mimeType, dataBase64, url }. Vorschaubilder der
    // gesendeten nur im Speicher (zu groß für sessionStorage); nach dem Neuladen steht dort „N Bilder“.
    let pics = [], picNote = "";
    const sentPics = new Map();
    const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify({ conv: state.conv, msgs: state.msgs.slice(-60) })); } catch { /* privat */ } };
    const cardOf = (id) => { for (let i = state.msgs.length - 1; i >= 0; i--) if (state.msgs[i].card && state.msgs[i].card.id === id) return state.msgs[i].card; return null; };

    // ---- Darstellung ----
    function fieldsHtml(card) {
      return (card.fields || []).filter((f) => f && f.label && f.value).slice(0, 6).map((f) => `
        <div class="xb-ai-f"><b>${esc(f.label)}</b><span>${esc(f.value)}</span></div>`).join("");
    }
    function cardHtml(card) {
      const status = {
        done: card.tool === "save_my_profile_texts" ? t("Übernommen – gilt sofort auf deinem Profil.") : t("Übernommen – im Entwurf. Rückgängig geht oben links."),
        cancelled: t("Verworfen."),
        stale: t("Nicht mehr offen. Frag die KI einfach noch einmal."),
        failed: card.error || t("Das hat nicht geklappt."),
      }[card.status];
      const shown = active === card.id;
      return `<div class="xb-ai-card${card.status === "pending" ? "" : " is-closed"}" data-ai-card="${esc(card.id)}">
          <b class="xb-ai-ct">${esc(card.title || t("Profilseite als Entwurf speichern"))}</b>
          ${card.status === "pending" ? fieldsHtml(card) : ""}
          ${card.status === "pending" ? `<div class="xb-ai-cb">
              <button type="button" class="xb-btn xb-primary xb-small" data-ai-apply="${esc(card.id)}" ${busy ? "disabled" : ""}>${esc(t("Übernehmen"))}</button>
              ${pages.has(card.id) ? `<button type="button" class="xb-btn xb-small" data-ai-show="${esc(card.id)}" aria-pressed="${shown}">${esc(t(shown ? "Vorher zeigen" : "Vorschau zeigen"))}</button>` : ""}
              <button type="button" class="xb-btn xb-ghost xb-small" data-ai-drop="${esc(card.id)}" ${busy ? "disabled" : ""}>${esc(t("Verwerfen"))}</button>
            </div>` : `<small class="xb-ai-st" data-kind="${esc(card.status)}">${esc(status || "")}</small>`}
        </div>`;
    }
    function msgHtml(m) {
      if (m.card) return cardHtml(m.card);
      if (m.role === "user") {
        const urls = (m.pid && sentPics.get(m.pid)) || [];
        const thumbs = urls.length ? `<span class="xb-ai-mpics">${urls.map((u) => `<img src="${esc(u)}" alt="">`).join("")}</span>` : m.pics ? `<small class="xb-ai-mcount">${esc(m.pics === 1 ? t("1 Bild") : t("{n} Bilder").replace("{n}", m.pics))}</small>` : "";
        return `<div class="xb-ai-m is-me">${thumbs}${m.text ? `<span>${esc(m.text)}</span>` : ""}</div>`;
      }
      if (m.role === "error") return `<p class="xb-ai-m is-err">${esc(m.text)}${m.link ? ` <a class="text-link" href="${esc(m.link)}">${esc(t(m.linkText || "Mehr"))}</a>` : ""}</p>`;
      return `<p class="xb-ai-m">${esc(m.text)}</p>`;
    }
    function panelHtml() {
      const empty = !state.msgs.length;
      return `<div class="xb-pad xb-ai">
          <div class="xb-ai-head">
            <h2 class="xb-h2">${esc(t("Xyntal-KI"))}</h2>
            ${empty ? "" : `<button type="button" class="xb-btn xb-ghost xb-small" data-ai-new>${esc(t("Neues Gespräch"))}</button>`}
          </div>
          <p class="xb-hint">${esc(t("Sag, wie deine Seite aussehen soll. Die KI baut einen Vorschlag, du siehst ihn sofort in der Vorschau und übernimmst ihn mit einem Klick. Veröffentlicht wird erst, wenn du auf „Veröffentlichen“ drückst."))}</p>
          ${empty ? `<div class="xb-ai-ideas">${IDEAS.map((i) => `<button type="button" class="xb-ai-idea" data-ai-idea="${esc(t(i))}">${esc(t(i))}</button>`).join("")}</div>` : ""}
          <div class="xb-ai-log" data-ai-log aria-live="polite">${state.msgs.map(msgHtml).join("")}${busy ? `<p class="xb-ai-m is-wait"><span></span><span></span><span></span> ${esc(t("Die KI arbeitet an deiner Seite …"))}</p>` : ""}</div>
          <form class="xb-ai-form" data-ai-form>
            ${pics.length ? `<div class="xb-ai-pics">${pics.map((p, i) => `<span class="xb-ai-pic"><img src="${esc(p.url)}" alt="${esc(p.name)}"><button type="button" data-ai-unpic="${i}" aria-label="${esc(t("Bild entfernen"))}" ${busy ? "disabled" : ""}>×</button></span>`).join("")}</div>` : ""}
            ${picNote ? `<small class="xb-ai-pnote" role="status">${esc(picNote)}</small>` : ""}
            <textarea class="xb-ai-in" data-ai-in rows="3" maxlength="${MAX}" placeholder="${esc(t("Zum Beispiel: Mach die Seite heller und schreib einen kurzen Text über mich."))}" aria-label="${esc(t("Nachricht an die Xyntal-KI"))}" ${busy ? "disabled" : ""}>${esc(draft)}</textarea>
            <div class="xb-ai-row">
              <label class="xb-btn xb-ghost xb-small xb-ai-add${busy || pics.length >= MAX_IMAGES ? " is-off" : ""}" title="${esc(t("Bild anhängen: Screenshot, Vorbild oder Skizze. Du kannst Bilder auch einfügen oder hineinziehen."))}">${PIC}<span>${esc(t("Bild"))}</span><input type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple data-ai-file hidden ${busy || pics.length >= MAX_IMAGES ? "disabled" : ""}></label>
              <button type="submit" class="xb-btn xb-primary" ${busy ? "disabled" : ""}>${esc(t(busy ? "Moment …" : "Senden"))}</button>
            </div>
          </form>
          <p class="xb-hint">${esc(t("Die KI nutzt deine Karte, dein Profil und was du ihr schreibst oder als Bild zeigst. Mit Plus baut sie auch eigenen Code, CSS und die freie Fläche – abgeschirmt, ohne Zugriff aufs Internet."))}</p>
        </div>`;
    }
    function draw() {
      if (h.tab() !== "ai") return;
      const log = h.panel.querySelector("[data-ai-log]");
      const keepFocus = document.activeElement && document.activeElement.matches && document.activeElement.matches("[data-ai-in]");
      h.panel.innerHTML = panelHtml();
      const nl = h.panel.querySelector("[data-ai-log]");
      if (nl) nl.scrollTop = nl.scrollHeight;
      // Am Handy nicht wieder ins Feld: die Tastatur würde Vorschau und Vorschlag verdecken
      const narrow = window.matchMedia && window.matchMedia("(max-width: 600px)").matches;
      if (!narrow && (keepFocus || (!busy && log))) { const i = h.panel.querySelector("[data-ai-in]"); if (i && !busy) i.focus(); }
    }

    // ---- Vorschau ----
    // Die Seiten der Vorschläge nur im Speicher (zu groß für sessionStorage)
    const pages = new Map();
    function showPreview(id, how = {}) {
      const card = id && cardOf(id);
      active = card && card.status === "pending" && pages.has(id) ? id : "";
      h.showPreview(active ? pages.get(id) : null, active ? { apply: () => apply(id), drop: () => drop(id) } : null, how);
    }
    // Nach einer eigenen Änderung im Baukasten passt der Vorschlag nicht mehr zur Seite
    function onUserChange() { if (active) { active = ""; draw(); } }

    // ---- Fehler ----
    function errorText(err) {
      const code = err && err.code, status = err && err.status;
      if (code === "PLAN_LIMIT") return { text: t("Die Xyntal-KI gehört zu Plus. Mit Plus baut sie deine Seite für dich."), link: "/tarif", linkText: "Tarife ansehen" };
      if (code === "SIGNED_OUT" || status === 401) return { text: t("Bitte melde dich neu an, dann geht es weiter.") };
      if (code === "TWOFA_CANCELLED") return { text: t("Ohne den Code aus deiner Authenticator-App kann die KI deine Seite nicht ändern.") };
      if (code === "AI_NOT_CONFIGURED") return { text: t("Die KI ist gerade nicht verfügbar. Versuch es später noch einmal.") };
      if (status === 429 || code === "RATE_LIMITED") return { text: t("Gerade sind es zu viele Anfragen. Warte einen Moment und versuch es dann noch einmal.") };
      if (status === 0 || code === "NETWORK") return { text: t("Die KI ist gerade nicht erreichbar. Versuch es gleich noch einmal.") };
      if (code === "PROPOSAL_EXPIRED" || status === 410) return { text: t("Dieser Vorschlag ist abgelaufen. Frag die KI einfach noch einmal.") };
      return { text: (err && err.message) || t("Das hat nicht geklappt. Versuch es gleich noch einmal.") };
    }

    // ---- Bilder ----
    const loadImg = (file) => new Promise((res, rej) => { const u = URL.createObjectURL(file), img = new Image(); img.onload = () => res({ img, u }); img.onerror = () => { URL.revokeObjectURL(u); rej(new Error("bad")); }; img.src = u; });
    const toB64 = (blob) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] || ""); r.readAsDataURL(blob); });
    // Große Bilder werden auf IMG_EDGE verkleinert (als JPEG); kleine bleiben, wie sie sind
    async function prepare(file) {
      if (!IMG_TYPES.includes(file.type)) throw new Error(t("Nur PNG, JPG, WebP oder GIF."));
      const { img, u } = await loadImg(file);
      try {
        const k = Math.min(1, IMG_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
        let blob = file;
        if (k < 1 || file.size > IMG_BYTES) {
          const c = document.createElement("canvas");
          c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          blob = await new Promise((r) => c.toBlob(r, "image/jpeg", .86));
        }
        if (!blob || blob.size > IMG_BYTES) throw new Error(t("Das Bild ist zu groß."));
        const mimeType = blob.type || file.type;
        const dataBase64 = await toB64(blob);
        return { name: String(file.name || "bild").slice(0, 120), mimeType, dataBase64, url: `data:${mimeType};base64,${dataBase64}` };
      } finally { URL.revokeObjectURL(u); }
    }
    async function addFiles(list) {
      const files = [...(list || [])].filter((f) => f && /^image\//.test(f.type));
      if (!files.length || busy) return false;
      picNote = "";
      const room = MAX_IMAGES - pics.length;
      if (files.length > room) picNote = t("Höchstens 4 Bilder pro Nachricht.");
      for (const f of files.slice(0, Math.max(0, room))) {
        try { pics.push(await prepare(f)); } catch (err) { picNote = (err && err.message !== "bad" && err.message) || t("Dieses Bild ließ sich nicht lesen."); }
      }
      draw();
      return true;
    }

    // ---- Senden ----
    async function send(text) {
      text = String(text || "").trim().slice(0, MAX);
      if ((!text && !pics.length) || busy) return;
      if (!window.XyntalApp) { state.msgs.push({ role: "error", text: t("Die KI ist gerade nicht erreichbar. Versuch es gleich noch einmal.") }); draw(); return; }
      busy = true; draft = "";
      // Offene Vorschläge passen gleich nicht mehr: die KI liest die Seite neu
      state.msgs.forEach((m) => { if (m.card && m.card.status === "pending") m.card.status = "stale"; });
      showPreview("");
      const images = pics.map(({ name, mimeType, dataBase64 }) => ({ name, mimeType, dataBase64 }));
      const pid = images.length ? `p${Date.now()}` : "";
      if (pid) sentPics.set(pid, pics.map((p) => p.url));
      pics = []; picNote = "";
      state.msgs.push({ role: "user", text, ...(pid ? { pid, pics: images.length } : {}) });
      save(); draw();
      try {
        // Die KI liest den gespeicherten Entwurf: offene Änderungen vorher sichern
        if (!(await h.flush())) throw new Error(t("Deine letzten Änderungen ließen sich nicht speichern. Versuch es noch einmal."));
        const body = { prompt: text, surface: "page", previews: true };
        if (images.length) body.images = images;
        if (state.conv) body.conversationId = state.conv;
        let r;
        try { r = await window.XyntalApp.api("POST", "/ai/assistant", body); }
        catch (err) {
          // Gespräch weg (z. B. in der App gelöscht): neu anfangen
          if (err && err.status === 404 && state.conv) { state.conv = ""; delete body.conversationId; r = await window.XyntalApp.api("POST", "/ai/assistant", body); }
          else throw err;
        }
        state.conv = r.conversationId || state.conv;
        if (r.text) state.msgs.push({ role: "ai", text: r.text });
        const previews = Array.isArray(r.pagePreviews) ? r.pagePreviews : [];
        let last = "";
        (r.proposals || []).filter((p) => PAGE_TOOLS.includes(p.tool) && p.status === "pending").forEach((p) => {
          const pv = previews.find((x) => x.proposalId === p.id);
          state.msgs.push({ card: { id: p.id, tool: p.tool, title: p.title, fields: p.fields || [], status: "pending", hasPreview: !!pv } });
          if (pv) { pages.set(p.id, pv.page); last = p.id; }
        });
        busy = false; save();
        if (last) showPreview(last);
        draw();
      } catch (err) {
        busy = false;
        const e = errorText(err);
        state.msgs.push({ role: "error", ...e });
        save(); draw();
      }
    }
    async function apply(id) {
      const card = cardOf(id);
      if (!card || card.status !== "pending" || busy) return;
      busy = true; draw();
      try {
        if (!(await h.flush())) throw new Error(t("Deine letzten Änderungen ließen sich nicht speichern. Versuch es noch einmal."));
        await window.XyntalApp.api("POST", `/ai/proposals/${encodeURIComponent(id)}/confirm`, {});
        card.status = "done";
        showPreview("");
        if (card.tool === "save_my_profile_texts") {
          if (h.reloadCard) await h.reloadCard().catch(() => {});
          h.say(t("Profiltexte geändert – sie gelten sofort."), "ok");
        } else {
          await h.reload();
          h.say(t("Vorschlag der KI übernommen – noch nicht veröffentlicht."), "ok");
        }
      } catch (err) {
        card.status = "failed";
        card.error = errorText(err).text;
        showPreview("");
      }
      busy = false; save(); draw();
    }
    async function drop(id) {
      const card = cardOf(id);
      if (!card || card.status !== "pending") return;
      card.status = "cancelled";
      if (active === id) showPreview("");
      save(); draw();
      try { await window.XyntalApp.api("POST", `/ai/proposals/${encodeURIComponent(id)}/cancel`, {}); } catch { /* schon zu */ }
    }

    // ---- Ereignisse aus dem Panel (profile-builder.js leitet sie weiter) ----
    function onClick(e) {
      const b = e.target.closest("button");
      if (!b || b.disabled || !h.panel.contains(b)) return false;
      if (b.dataset.aiIdea) { send(b.dataset.aiIdea); return true; }
      if (b.dataset.aiApply) { apply(b.dataset.aiApply); return true; }
      if (b.dataset.aiDrop) { drop(b.dataset.aiDrop); return true; }
      if (b.dataset.aiUnpic !== undefined) { pics.splice(Number(b.dataset.aiUnpic), 1); picNote = ""; draw(); return true; }
      if (b.dataset.aiShow) { showPreview(active === b.dataset.aiShow ? "" : b.dataset.aiShow, { focus: true }); draw(); return true; }
      if (b.hasAttribute("data-ai-new")) {
        state.msgs.filter((m) => m.card && m.card.status === "pending").forEach((m) => drop(m.card.id));
        state = { conv: "", msgs: [] }; pages.clear(); sentPics.clear(); pics = []; picNote = ""; showPreview(""); save(); draw();
        return true;
      }
      return !!b.closest(".xb-ai");
    }
    function onInput(e) {
      if (!e.target.matches("[data-ai-in]")) return false;
      draft = e.target.value;
      return true;
    }
    function onKeydown(e) {
      if (!e.target.matches("[data-ai-in]")) return false;
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(e.target.value); }
      return true;
    }
    function onChange(e) {
      if (!e.target.matches("[data-ai-file]")) return false;
      addFiles(e.target.files);
      return true;
    }
    // Einfügen (Strg+V eines Screenshots) und Hineinziehen ins KI-Feld
    h.panel.addEventListener("paste", (e) => {
      if (h.tab() !== "ai" || !e.target.closest || !e.target.closest(".xb-ai")) return;
      const files = [...((e.clipboardData && e.clipboardData.files) || [])].filter((f) => /^image\//.test(f.type));
      if (!files.length) return;
      e.preventDefault();
      addFiles(files);
    });
    const dragHasFile = (e) => !!e.dataTransfer && [...(e.dataTransfer.types || [])].includes("Files");
    const dropZone = (on) => { const f = h.panel.querySelector("[data-ai-form]"); if (f) f.classList.toggle("is-drop", on); };
    h.panel.addEventListener("dragover", (e) => {
      if (h.tab() !== "ai" || !dragHasFile(e) || !e.target.closest(".xb-ai")) return;
      e.preventDefault(); dropZone(true);
    });
    h.panel.addEventListener("dragleave", (e) => { if (!e.relatedTarget || !h.panel.contains(e.relatedTarget)) dropZone(false); });
    h.panel.addEventListener("drop", (e) => {
      if (h.tab() !== "ai" || !dragHasFile(e) || !e.target.closest(".xb-ai")) return;
      e.preventDefault(); dropZone(false);
      addFiles(e.dataTransfer.files);
    });
    function onSubmit(e) {
      if (!e.target.matches("[data-ai-form]")) return false;
      e.preventDefault();
      const i = e.target.querySelector("[data-ai-in]");
      send(i ? i.value : "");
      return true;
    }
    // Ein Vorschlag ist sichtbar: Leisten-Knöpfe über der Vorschau rufen das hier auf
    return { panelHtml, onClick, onInput, onKeydown, onSubmit, onChange, onUserChange, active: () => active, send };
  }

  window.XyntalPageAi = { create };
})();
