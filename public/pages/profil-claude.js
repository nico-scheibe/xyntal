// Profil · Sicherheit · Claude: verbundene Claude-Apps (Claude-Konnektor, GET /connector/grants des
// App-Servers) mit Trennen (DELETE /connector/grants/:id). Wie in der Desktop-App unter
// Einstellungen → Sicherheit. Trennen beendet Zugriff und Erneuerung sofort.
(() => {
  const X = window.XyntalApp;
  const box = document.getElementById("pc-claude");
  const status = document.getElementById("pc-claude-status");
  if (!X || !box || !status) return;
  const { esc, t } = X;
  const busy = new Set();
  const fail = (err) => (err && err.message) || t("Das hat nicht geklappt. Versuch es gleich noch einmal.");
  const day = (iso) => { const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleDateString(document.documentElement.lang || "de", { day: "numeric", month: "short", year: "numeric" }); };
  const empty = () => { box.innerHTML = `<p class="hint">${esc(t("Keine Claude-App verbunden."))} <a class="text-link" href="claude-verbinden">${esc(t("So verbindest du Claude"))}</a></p>`; };

  // Layout wie die Sperrliste (pb-invoices/pb-invoice), ohne neues CSS.
  function render(list) {
    if (!list.length) return empty();
    box.innerHTML = `<ul class="pb-invoices">${list.map((g) => `
      <li class="pb-invoice">
        <div class="pb-invoice-main"><b data-no-i18n>${esc(g.clientName || "Claude")}</b>
          <small class="hint">${esc(t("Verbunden seit"))} ${esc(day(g.createdAt))} · ${esc(t("zuletzt aktiv"))} ${esc(day(g.lastUsedAt))}</small></div>
        <div class="pb-invoice-side"><button type="button" class="btn btn-small btn-ghost" data-claude-off="${esc(g.id)}"${busy.has(g.id) ? " disabled" : ""}>${esc(t("Trennen"))}</button></div>
      </li>`).join("")}</ul>`;
  }
  // Hintergrundaufruf (silent): öffnet beim Laden keine 2FA-Abfrage
  async function load() {
    try {
      const { grants } = await X.api("GET", "/connector/grants", undefined, { silent: true });
      render(grants || []);
    } catch (err) {
      // Noch kein App-Konto: dann ist auch nichts verbunden.
      if (err && err.code === "BIRTHDATE_REQUIRED") return empty();
      box.innerHTML = `<p class="hint">${esc(fail(err))}</p><div class="btn-row sec-row"><button class="btn btn-small btn-ghost" type="button" data-claude-retry>${esc(t("Noch einmal versuchen"))}</button></div>`;
    }
  }
  box.addEventListener("click", async (e) => {
    if (e.target.closest("[data-claude-retry]")) { box.innerHTML = `<p class="hint">${esc(t("Wird geladen …"))}</p>`; load(); return; }
    const b = e.target.closest("[data-claude-off]");
    if (!b || busy.has(b.dataset.claudeOff)) return;
    const id = b.dataset.claudeOff;
    busy.add(id); b.disabled = true; status.textContent = "";
    try {
      await X.api("DELETE", `/connector/grants/${encodeURIComponent(id)}`);
      busy.delete(id);
      status.textContent = t("Getrennt. Claude hat keinen Zugriff mehr.");
      await load();
    } catch (err) {
      busy.delete(id); b.disabled = false;
      status.textContent = fail(err);
    }
  });
  load();
})();
