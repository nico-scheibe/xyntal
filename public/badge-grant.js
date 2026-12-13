// Abzeichen vergeben auf xyntal.com/name – wie in der Desktop-App (Profil → Abzeichen-Leiste → „Abzeichen vergeben“).
// Sichtbar nur für Staff mit dem Recht users.verify (Owner, Admin, Moderator); die Staff-Rolle liefert der App-Server
// nur für eine Sitzung mit zweitem Faktor. Geprüft wird ohnehin auf dem Server: POST /admin/users/:id/badges
// (xyntal-app-windows server/src/badges/grants.ts) mit { badge, tier 0–5, reason }; 0 nimmt eine Vergabe zurück.
// Der Server rechnet das Konto sofort neu und schickt das Ergebnis an die Website (member_badges, Karte).
(() => {
  const GRANT_ROLES = new Set(["owner", "admin", "moderator"]);
  const UUID = /^[0-9a-f-]{36}$/;
  const t = (s) => (window.XyntalI18n ? window.XyntalI18n.t(s) : s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const TIER_NAMES = ["", "Bronze", "Silber", "Gold", "Platin", "Mythisch"];
  const art = (key, tier) => `/assets/img/abzeichen/${key}-${Math.max(1, tier)}.webp`;

  let staff = null; // Promise<boolean>, einmal je Seitenaufruf
  function canGrant() {
    const X = window.XyntalApp;
    if (!X) return Promise.resolve(false);
    if (!staff) staff = X.me({ silent: true }).then((u) => !!(u && GRANT_ROLES.has(u.staffRole))).catch(() => false);
    return staff;
  }

  function loadScript(src) {
    return new Promise((ok, fail) => {
      if (document.querySelector(`script[src="${src}"]`)) return ok();
      const s = Object.assign(document.createElement("script"), { src, onload: ok, onerror: fail });
      document.head.append(s);
    });
  }
  function loadCss(href) {
    if (document.querySelector(`link[href="${href}"]`)) return;
    document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href }));
  }

  // Knopf in die Aktionsleiste der Profilseite (beide Aufbauten: Links-Seite und Baukasten)
  async function mount(root, card) {
    if (!card || !UUID.test(card.user_id || "") || !(await canGrant())) return;
    const bar = root.querySelector(".pf-actions");
    if (!bar || bar.querySelector("[data-badge-grant]")) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn btn-glass bg-open";
    btn.dataset.badgeGrant = "";
    btn.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" style="margin-right:6px;vertical-align:-3px;flex:none" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9" r="6"/><path d="m8.5 14.2-1.5 7.3 5-2.8 5 2.8-1.5-7.3"/></svg>${esc(t("Abzeichen vergeben"))}`;
    btn.addEventListener("click", () => open(card));
    const copied = bar.querySelector("[data-copy-status]");
    bar.insertBefore(btn, copied || null);
  }

  async function open(card) {
    const X = window.XyntalApp;
    loadCss("/badge-grant.css?v=1");
    const dlg = document.createElement("dialog");
    dlg.className = "xm-dialog bg-dialog";
    dlg.innerHTML = `<div class="xm-dialog-body"><h2>${esc(t("Abzeichen vergeben"))}</h2><p>${esc(t("Lädt …"))}</p></div>`;
    document.body.append(dlg);
    dlg.addEventListener("close", () => dlg.remove());
    dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
    dlg.showModal();

    let profile, A;
    try {
      await loadScript("/pages/abzeichen-data.js?v=6");
      A = window.XyntalAbzeichen;
      ({ profile } = await X.api("GET", `/users/by-website/${encodeURIComponent(card.user_id)}`));
    } catch (err) {
      dlg.querySelector(".xm-dialog-body").innerHTML = `<h2>${esc(t("Abzeichen vergeben"))}</h2>
        <p>${esc(err && err.status === 404 ? t("Diese Person hat noch kein Konto in der App. Abzeichen lassen sich erst vergeben, wenn es eines gibt.") : (err && err.message) || t("Das hat nicht geklappt. Versuch es gleich noch einmal."))}</p>
        <div class="xm-row"><button class="btn btn-small btn-ghost" type="button" data-close>${esc(t("Schließen"))}</button></div>`;
      dlg.querySelector("[data-close]").addEventListener("click", () => dlg.close());
      return;
    }

    const state = new Map((profile.badges || []).map((b) => [b.key, b]));
    const name = profile.displayName || card.name || "";
    let pick = (A.BADGES.find((b) => b.key === "echtheitssiegel") || A.BADGES[0]).key;
    let tier = 0;

    const body = dlg.querySelector(".xm-dialog-body");
    const render = () => {
      const cur = state.get(pick) || { tier: 0, granted: 0 };
      const meta = A.BADGES.find((b) => b.key === pick);
      body.innerHTML = `
        <h2>${esc(t("Abzeichen vergeben"))}</h2>
        <p>${esc(t("Für"))}: <b data-no-i18n>${esc(name)}</b>. ${esc(t("Zählt mindestens in der gewählten Stufe, auch wenn der Messwert darunter liegt. Gilt sofort und landet im Audit-Log."))}</p>
        <div class="bg-grid" role="radiogroup" aria-label="${esc(t("Abzeichen"))}">
          ${A.BADGES.map((b) => {
            const s = state.get(b.key) || { tier: 0, granted: 0 };
            return `<button type="button" class="bg-badge" role="radio" aria-checked="${b.key === pick}" data-badge="${esc(b.key)}" title="${esc(t(b.name))}">
              <img src="${art(b.key, s.tier)}" alt="" width="44" height="44" decoding="async"${s.tier ? "" : ' class="bg-off"'}>
              <span data-no-i18n>${esc(b.name)}</span>
              <small>${s.tier ? esc(t(TIER_NAMES[s.tier])) : "–"}${s.granted ? " · " + esc(t("vergeben")) : ""}</small>
            </button>`;
          }).join("")}
        </div>
        <div class="bg-detail">
          <p><b data-no-i18n>${esc(meta.name)}</b> · ${esc(t(meta.measure))}</p>
          <p>${esc(t("Jetzt"))}: ${cur.tier ? esc(t(TIER_NAMES[cur.tier])) : esc(t("keine Stufe"))}${cur.granted ? ` · ${esc(t("von Xyntal vergeben"))}: ${esc(t(TIER_NAMES[cur.granted]))}` : ""}</p>
        </div>
        <div class="bg-tiers" role="radiogroup" aria-label="${esc(t("Stufe"))}">
          ${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="xm-chip" role="radio" aria-checked="${tier === n}" data-tier="${n}">${esc(t(TIER_NAMES[n]))}</button>`).join("")}
          ${cur.granted ? `<button type="button" class="xm-chip bg-revoke" role="radio" aria-checked="${tier === -1}" data-tier="-1">${esc(t("Vergabe zurücknehmen"))}</button>` : ""}
        </div>
        <label>${esc(t("Begründung (fürs Audit-Log)"))}<textarea name="reason" rows="2" maxlength="500" placeholder="${esc(t("z. B. Firma geprüft, Handelsregister vorgelegt"))}"></textarea></label>
        <p class="bg-status" role="status" data-status></p>
        <div class="xm-row">
          <button class="btn btn-small" type="button" data-save disabled>${esc(t("Vergeben"))}</button>
          <button class="btn btn-small btn-ghost" type="button" data-close>${esc(t("Abbrechen"))}</button>
        </div>`;
      sync();
    };
    let reasonText = "";
    const sync = () => {
      const ta = body.querySelector("textarea");
      if (ta.value !== reasonText) ta.value = reasonText;
      const save = body.querySelector("[data-save]");
      save.disabled = tier === 0 || reasonText.trim().length === 0;
      save.textContent = t(tier === -1 ? "Zurücknehmen" : "Vergeben");
    };

    body.addEventListener("input", (e) => { if (e.target.name === "reason") { reasonText = e.target.value; sync(); } });
    body.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-badge]");
      if (b) { pick = b.dataset.badge; tier = 0; render(); body.querySelector(`[data-badge="${pick}"]`)?.focus(); return; }
      const tb = e.target.closest("[data-tier]");
      if (tb) { tier = Number(tb.dataset.tier); render(); body.querySelector(`[data-tier="${tier}"]`)?.focus(); return; }
      if (e.target.closest("[data-close]")) { dlg.close(); return; }
      const save = e.target.closest("[data-save]");
      if (!save || save.disabled) return;
      const status = body.querySelector("[data-status]");
      save.disabled = true;
      status.textContent = t("Speichert …");
      try {
        const res = await X.api("POST", `/admin/users/${encodeURIComponent(profile.id)}/badges`, {
          badge: pick, tier: tier === -1 ? 0 : tier, reason: reasonText.trim(),
        });
        state.clear();
        for (const row of res.badges || []) state.set(row.key, row);
        const done = tier === -1 ? t("Vergabe zurückgenommen.") : `${t("Vergeben ✓")} ${(A.BADGES.find((x) => x.key === pick) || {}).name} · ${t(TIER_NAMES[tier])}.`;
        tier = 0;
        reasonText = "";
        render();
        body.querySelector("[data-status]").textContent = `${done} ${t("Auf der Karte erscheint es in wenigen Sekunden.")}`;
      } catch (err) {
        status.textContent = err.status === 403 ? t("Dafür fehlt dir das Recht (users.verify) oder die Anmeldung mit zweitem Faktor.") : err.message || t("Das hat nicht geklappt.");
        save.disabled = false;
      }
    });
    render();
  }

  window.XyntalBadgeGrant = { mount };
})();
