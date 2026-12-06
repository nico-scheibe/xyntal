// Eigene Domain für die Seite xyntal.com/name (/profil#domain), ab Tarif Business.
// RPCs get_my_card_domain / set_my_card_domain / remove_my_card_domain (Migration 20261229120000);
// die DNS-Prüfung macht der App-Server (POST /card-domain/verify), weil nur er das Ergebnis eintragen darf.
(() => {
  const box = document.querySelector("[data-domain]");
  if (!box || typeof sb === "undefined" || !sb) return;
  const t = (de) => (window.XyntalI18n ? window.XyntalI18n.t(de) : de);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const body = box.querySelector("[data-domain-body]"), out = box.querySelector("[data-domain-status]");
  const say = (text, kind = "") => { out.textContent = text; out.className = "mk-status" + (kind ? ` is-${kind}` : ""); };
  const IPV4 = "91.98.171.233", IPV6 = "2a01:4f8:1c19:5598::1";
  const ERRORS = {
    "XYNTAL_DOMAIN:plan": "Eine eigene Domain gibt es ab dem Tarif Business.",
    "XYNTAL_DOMAIN:invalid": "Das ist keine gültige Domain. Beispiel: deinname.de",
    "XYNTAL_DOMAIN:taken": "Diese Domain ist schon mit einer anderen Seite verbunden.",
  };
  let state = null, busy = false;

  function row(type, name, value) {
    return `<tr><td data-no-i18n>${type}</td><td data-no-i18n><code>${esc(name)}</code></td><td data-no-i18n><code>${esc(value)}</code></td></tr>`;
  }

  function render() {
    if (!state.allowed) {
      body.innerHTML = `<p class="hint">${esc(t("Eine eigene Domain gibt es ab dem Tarif Business."))}</p>
        <div class="mk-actions"><a class="btn btn-ghost" href="/tarife">${esc(t("Tarife ansehen"))}</a></div>`;
      return;
    }
    const d = state.domain;
    if (!d) {
      body.innerHTML = `<label class="lk-field"><span>${esc(t("Domain"))}</span>
        <input type="text" inputmode="url" autocapitalize="off" spellcheck="false" maxlength="253" data-domain-input placeholder="deinname.de"></label>
        <div class="mk-actions"><button class="btn" type="button" data-domain-set>${esc(t("Domain verbinden"))}</button></div>`;
      return;
    }
    body.innerHTML = `<p class="lk-now"><b data-no-i18n>${esc(d.domain)}</b> · ${d.verified_at
      ? `<span class="is-ok">${esc(t("verbunden"))}</span>` : `<span>${esc(t("wartet auf DNS"))}</span>`}</p>
      ${d.verified_at ? `<p class="hint">${esc(t("Deine Seite ist unter dieser Adresse erreichbar. Das Zertifikat für HTTPS entsteht beim ersten Aufruf."))}</p>`
      : `<p class="hint">${esc(t("Trag bei deinem Domain-Anbieter diese Einträge ein und prüfe danach. Änderungen am DNS brauchen manchmal ein paar Stunden."))}</p>`}
      <div class="lk-dns"><table><thead><tr><th>${esc(t("Typ"))}</th><th>${esc(t("Name"))}</th><th>${esc(t("Wert"))}</th></tr></thead><tbody>
        ${row("A", d.domain, IPV4)}${row("AAAA", d.domain, IPV6)}${row("TXT", "_xyntal." + d.domain, d.token)}
      </tbody></table></div>
      <div class="mk-actions">
        ${d.verified_at ? `<a class="btn btn-ghost" href="https://${esc(d.domain)}" target="_blank" rel="noopener">${esc(t("Seite ansehen"))} ↗</a>`
          : `<button class="btn" type="button" data-domain-verify>${esc(t("DNS prüfen"))}</button>`}
        <button class="btn btn-ghost" type="button" data-domain-remove>${esc(t("Domain entfernen"))}</button>
      </div>`;
  }

  async function load() {
    const { data, error } = await sb.rpc("get_my_card_domain");
    if (error) throw error;
    state = data;
    render();
  }

  async function run(fn) {
    if (busy) return;
    busy = true;
    try { await fn(); } catch (err) {
      const msg = String((err && err.message) || "");
      const key = Object.keys(ERRORS).find((k) => msg.includes(k));
      say(key ? t(ERRORS[key]) : msg && err.code === undefined ? msg : t("Das hat nicht geklappt. Versuch es gleich noch einmal."), "error");
    } finally { busy = false; }
  }

  box.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.hasAttribute("data-domain-set")) run(async () => {
      const input = box.querySelector("[data-domain-input]");
      const { data, error } = await sb.rpc("set_my_card_domain", { p_domain: input.value });
      if (error) throw error;
      state = data; render(); say(t("Gespeichert. Trag jetzt die DNS-Einträge ein."), "ok");
    });
    else if (b.hasAttribute("data-domain-remove")) run(async () => {
      if (!confirm(t("Die eigene Domain entfernen? Deine Seite bleibt unter xyntal.com erreichbar."))) return;
      const { error } = await sb.rpc("remove_my_card_domain");
      if (error) throw error;
      await load(); say(t("Domain entfernt."), "ok");
    });
    else if (b.hasAttribute("data-domain-verify")) run(async () => {
      if (!window.XyntalApp) throw new Error(t("Das hat nicht geklappt. Versuch es gleich noch einmal."));
      say(t("Wird geprüft …"));
      const r = await window.XyntalApp.api("POST", "/card-domain/verify", {}, { websiteToken: true });
      await load();
      say(r && r.verified ? t("Verbunden! Deine Seite ist jetzt unter deiner Domain erreichbar.")
        : t("Der TXT-Eintrag wurde noch nicht gefunden. Prüf die Schreibweise oder versuch es später noch einmal."), r && r.verified ? "ok" : "error");
    });
  });

  (async () => {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return;
    try { await load(); box.hidden = false; } catch { /* Migration fehlt noch: Bereich bleibt verborgen */ }
  })();
})();
