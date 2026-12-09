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

  // Aufbau: links die eigene Karte live (so sehen andere sie), rechts je Ebene eine Kachel mit Bild und Namen.
  // Ein Klick auf eine Kachel öffnet das Overlay gleich auf dieser Ebene.
  function skeleton() {
    box.innerHTML = `<p class="pd-lead">${esc(t("Rahmen, Avatar-Dekos, Effekte, Banner, Schriften und Namensschilder für deine Karte und dein Profil."))}</p>
      <div class="pd-sum" aria-busy="true"><p class="hint">${esc(t("Wird geladen …"))}</p></div>`;
  }
  let stageKey = "";
  // Profil-Effekt spielt hier nicht: er läge sonst bei jedem Öffnen des Reiters über der Karte
  const noFx = (l) => { const o = { ...l }; delete o.effect; return o; };
  async function render() {
    const O = window.XyntalDesignOverlay;
    let st;
    try { st = await O.state(); } catch {
      box.querySelector(".pd-sum").innerHTML = `<p class="hint">${esc(t("Die Designs konnten nicht geladen werden."))}</p>
        <button class="btn btn-small" type="button" data-pd-retry>${esc(t("Noch einmal versuchen"))}</button>`;
      phase = "error";
      return;
    }
    const K = window.XyntalKatalog, X = window.XyntalCosmetics;
    const first = String((st.me && st.me.name) || (st.card && st.card.name) || "").trim().split(/\s+/)[0] || t("Du");
    const tiles = K.LAYERS.map((L) => {
      const arts = L.slots.map((k) => {
        const v = st.saved[k];
        if (!v) return null;
        const a = K.SLOTS[k].look ? st.byId.get(`look.${K.SLOTS[k].look}.${v}`) : st.byId.get(v);
        return a && (a.status === "live" || st.admin) ? a : { missing: true };
      }).filter(Boolean);
      const a = arts.find((x) => !x.missing);
      const name = arts.length ? arts.map((x) => (x.missing ? t("nicht verfügbar") : t(x.name))).join(" · ") : t("Keins");
      const art = a ? `<span class="pd-art" data-art="${esc(a.id)}">${K.thumb(a, { name: first })}</span>` : `<span class="pd-art is-none" aria-hidden="true"><span class="kv kv--none"></span></span>`;
      return `<li><button type="button" class="pd-tile${arts.length ? "" : " is-empty"}" data-pd-layer="${esc(L.key)}">
          ${art}<span class="pd-txt"><small>${esc(t(L.label))}</small><b>${esc(name)}</b></span></button></li>`;
    }).join("");
    const sum = box.querySelector(".pd-sum");
    sum.removeAttribute("aria-busy");
    // Knopf bleibt dasselbe Element (das Overlay gibt den Fokus dorthin zurück); nur Bühne, Kacheln und Hinweis neu
    if (!sum.querySelector("[data-pd-open]")) {
      sum.innerHTML = `<div class="pd-grid">
          <figure class="pd-stage-box"><div class="pd-stage" data-pd-stage></div>
            <figcaption>${esc(t("So sehen andere deine Karte."))}</figcaption></figure>
          <div class="pd-side">
            <ol class="pd-layers" aria-label="${esc(t("Deine Ebenen, von unten nach oben"))}"></ol>
            <div class="pd-actions">
              <button class="btn btn-primary" type="button" data-pd-open>${esc(t("Designs anpassen"))}</button>
              ${st.admin ? `<a class="btn btn-ghost" href="/store">${esc(t("Zum Store (nur Admins)"))}</a>` : ""}
            </div>
            <p class="pd-note" data-pd-note></p>
          </div>
        </div>`;
    }
    sum.querySelector(".pd-layers").innerHTML = tiles;
    K.paint(sum.querySelector(".pd-layers"), X);
    const note = sum.querySelector("[data-pd-note]");
    note.textContent = st.allowed ? t("Gestaltungspaket aktiv: alle Designs gehören dir.") : t("Ohne Gestaltungspaket kannst du alles anprobieren. Anwenden geht mit dem Paket oder einem Gutschein.");
    note.classList.toggle("is-ok", !!st.allowed);
    const key = JSON.stringify(st.look) + JSON.stringify([st.saved.font, st.saved.fx, st.saved.overlay]);
    if (key !== stageKey) {
      stageKey = key;
      const c = st.card || { role: t("Dein Bereich"), skills: ["Design", "Code"], pitch: t("Das ist deine Xyntal-Karte.") };
      K.stage(sum.querySelector("[data-pd-stage]"), { view: "card", look: noFx(st.look), font: st.saved.font, fx: st.saved.fx,
        overlay: st.saved.overlay, still: st.saved.still, me: st.me || {}, card: { ...c, name: (st.card && st.card.name) || (st.me && st.me.name) || "" }, t, key: "pd" });
    }
    phase = "ready";
  }
  box.addEventListener("click", (e) => {
    if (e.target.closest("[data-pd-open]")) window.XyntalDesignOverlay.open({ trigger: e.target.closest("[data-pd-open]") });
    const L = e.target.closest("[data-pd-layer]");
    if (L) window.XyntalDesignOverlay.open({ layer: L.dataset.pdLayer, trigger: L });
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
