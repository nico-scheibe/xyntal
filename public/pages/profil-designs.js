// Reiter „Profil-Designs“ im Profil (/profil#designs): Übersicht der angewendeten Ebenen und der Knopf zum
// Design-Overlay (design-overlay.js). Die Auswahl selbst passiert nur im Overlay (eine Stelle, keine doppelte Logik).
// /profil?design=<kennung>#designs öffnet das Overlay gleich mit diesem Teil in der Anprobe (aus dem Store).
(() => {
  "use strict";
  const box = document.querySelector("[data-ds-root]");
  if (!box || typeof sb === "undefined" || !sb) return;
  const t = (de) => (window.XyntalI18n ? window.XyntalI18n.t(de) : de);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let phase = "idle";

  function skeleton() {
    box.innerHTML = `<div class="pd-head"><h2>${esc(t("Profil-Designs"))}</h2>
        <p class="hint">${esc(t("Rahmen, Avatar-Dekos, Effekte, Banner, Schriften und Namensschilder für deine Karte und dein Profil."))}</p></div>
      <div class="pd-sum" aria-busy="true"><p class="hint">${esc(t("Wird geladen …"))}</p></div>`;
  }
  async function render() {
    const O = window.XyntalDesignOverlay;
    let st;
    try { st = await O.state(); } catch {
      box.querySelector(".pd-sum").innerHTML = `<p class="hint">${esc(t("Die Designs konnten nicht geladen werden."))}</p>
        <button class="btn btn-small" type="button" data-pd-retry>${esc(t("Noch einmal versuchen"))}</button>`;
      phase = "error";
      return;
    }
    const K = window.XyntalKatalog;
    const rows = K.LAYERS.map((L) => {
      const names = L.slots.map((k) => {
        const v = st.saved[k];
        if (!v) return "";
        const a = K.SLOTS[k].look ? st.byId.get(`look.${K.SLOTS[k].look}.${v}`) : st.byId.get(v);
        return a && (a.status === "live" || st.admin) ? a.name : t("nicht verfügbar");
      }).filter(Boolean);
      return `<li><span>${esc(t(L.label))}</span><b>${esc(names.join(" · ") || t("Keins"))}</b></li>`;
    }).join("");
    const sum = box.querySelector(".pd-sum");
    sum.removeAttribute("aria-busy");
    // Knopf bleibt dasselbe Element (das Overlay gibt den Fokus dorthin zurück); nur Liste und Hinweis neu
    if (!sum.querySelector("[data-pd-open]")) {
      sum.innerHTML = `<ol class="pd-layers" aria-label="${esc(t("Deine Ebenen, von unten nach oben"))}"></ol>
        <div class="pd-actions">
          <button class="btn btn-primary" type="button" data-pd-open>${esc(t("Designs anpassen"))}</button>
          ${st.admin ? `<a class="btn btn-ghost" href="/store">${esc(t("Zum Store (nur Admins)"))}</a>` : ""}
        </div>
        <p class="hint" data-pd-note></p>`;
    }
    sum.querySelector(".pd-layers").innerHTML = rows;
    sum.querySelector("[data-pd-note]").textContent = st.allowed ? t("Gestaltungspaket aktiv: alle Designs gehören dir.") : t("Ohne Gestaltungspaket kannst du alles anprobieren. Anwenden geht mit dem Paket oder einem Gutschein.");
    phase = "ready";
  }
  box.addEventListener("click", (e) => {
    if (e.target.closest("[data-pd-open]")) window.XyntalDesignOverlay.open({ trigger: e.target.closest("[data-pd-open]") });
    if (e.target.closest("[data-pd-retry]")) { phase = "idle"; window.openDesignsTab(); }
  });
  document.addEventListener("xyntal:look-saved", () => { if (phase === "ready") render(); });

  window.openDesignsTab = () => {
    if (phase !== "idle") return;
    phase = "loading";
    skeleton();
    render();
    const want = new URLSearchParams(location.search).get("design");
    if (want && /^[a-z0-9][a-z0-9.-]{0,47}$/.test(want)) {
      history.replaceState(null, "", `${location.pathname}#designs`);
      window.XyntalDesignOverlay.open({ id: want });
    } else window.XyntalDesignOverlay.resume();
  };
})();
