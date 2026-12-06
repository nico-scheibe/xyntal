// Warteliste auf der Seite xyntal.com/name: Formular für Besucher, wenn das Mitglied sie eingeschaltet hat
// (look.wl). Eintragen geht über den App-Server (POST /card-waitlist/join), der die Bestätigungsmail
// verschickt (Double-Opt-in). Nach dem Klick auf den Link kommt man mit ?warteliste=… hierher zurück.
(() => {
  const CFG = window.XYNTAL_CONFIG || {};
  const API = CFG.appApiUrl || "https://api.xyntal.de";
  const t = (de) => (window.XyntalI18n ? window.XyntalI18n.t(de) : de);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const DONE = {
    bestaetigt: ["Danke! Du stehst jetzt auf der Warteliste.", "ok"],
    abgemeldet: ["Du wurdest von der Warteliste entfernt.", "ok"],
    abgelaufen: ["Der Link ist abgelaufen. Trag dich bitte noch einmal ein.", "error"],
  };

  function render(root, card, look, { own = false } = {}) {
    root.querySelectorAll("[data-lk-wl]").forEach((n) => n.remove());
    if (!look || !look.wl || !card || !card.handle) return;
    const host = root.querySelector(".pf-side") || root.querySelector(".pf") || root;
    const name = card.name || "";
    host.insertAdjacentHTML("beforeend", `<section class="lk-wl" data-lk-wl aria-labelledby="lk-wl-h">
      <h2 id="lk-wl-h">${esc(t("Warteliste"))}</h2>
      <p data-no-i18n>${esc(look.wl_text || t("Trag dich ein und erfahre als Erste:r, wenn es losgeht."))}</p>
      <form class="lk-wl-form" novalidate data-lk-wl-form>
        <div class="lk-wl-row">
          <label class="sr-only" for="lk-wl-email">${esc(t("E-Mail-Adresse"))}</label>
          <input id="lk-wl-email" type="email" name="email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false" maxlength="254" required placeholder="${esc(t("du@beispiel.de"))}"${own ? " disabled" : ""}>
          <button class="btn btn-glass" type="submit"${own ? " disabled" : ""}>${esc(t("Eintragen"))}</button>
        </div>
        <label class="lk-wl-check"><input type="checkbox" name="consent" required${own ? " disabled" : ""}>
          <span>${esc(t("Ich bin einverstanden, dass {name} mir über Xyntal eine E-Mail schreiben darf, wenn es Neuigkeiten gibt. Abmelden geht jederzeit über den Link in der Bestätigungsmail.").replace("{name}", name))} <a href="/datenschutz">${esc(t("Datenschutz"))}</a></span></label>
        <p class="lk-wl-status" role="status" aria-live="polite" data-lk-wl-status>${own ? esc(t("So sieht deine Warteliste für Besucher aus. Einträge findest du im Profil unter Aussehen deiner Seite.")) : ""}</p>
      </form>
    </section>`);
    const form = host.querySelector("[data-lk-wl-form]"), out = host.querySelector("[data-lk-wl-status]");
    const say = (text, kind = "") => { out.textContent = text; out.className = "lk-wl-status" + (kind ? ` is-${kind}` : ""); };
    const done = new URLSearchParams(location.search).get("warteliste");
    if (done && DONE[done]) {
      say(t(DONE[done][0]), DONE[done][1]);
      history.replaceState(null, "", location.pathname + location.hash);
    }
    if (own) return;
    let busy = false;
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (busy) return;
      const email = form.email.value.trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { say(t("Bitte gib eine gültige E-Mail-Adresse an."), "error"); form.email.focus(); return; }
      if (!form.consent.checked) { say(t("Bitte bestätige dein Einverständnis."), "error"); return; }
      busy = true; say(t("Wird gesendet …"));
      try {
        const res = await fetch(`${API}/card-waitlist/join`, {
          method: "POST", headers: { "content-type": "application/json", accept: "application/json",
            "accept-language": document.documentElement.lang === "en" ? "en" : "de" },
          body: JSON.stringify({ handle: card.handle, email }),
        });
        const json = await res.json().catch(() => ({}));
        const state = json.data && json.data.state;
        if (res.ok && (state === "pending" || state === "already")) {
          say(t(state === "already" ? "Du stehst schon auf der Warteliste." : "Fast geschafft: Bitte bestätige deine Adresse über den Link in der E-Mail."), "ok");
          form.reset();
        } else if (state === "full") say(t("Die Warteliste ist gerade voll."), "error");
        else if (state === "closed") say(t("Die Warteliste ist geschlossen."), "error");
        else if (res.status === 429) say(t("Zu viele Versuche. Bitte warte kurz."), "error");
        else say(t("Das hat nicht geklappt. Versuch es gleich noch einmal."), "error");
      } catch {
        say(t("Das hat nicht geklappt. Versuch es gleich noch einmal."), "error");
      } finally { busy = false; }
    });
  }

  window.XyntalCardWaitlist = { render };
})();
