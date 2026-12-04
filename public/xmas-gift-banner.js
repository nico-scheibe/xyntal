// Xyntal – Hinweis auf das Weihnachtsgeschenk auf /preise (auch /en/preise) und /tarif.
// Zeigt über den Tarifen einen Absatz „Dein Weihnachtsgeschenk: X % Rabatt …“, wenn das Konto auf der Startseite ein
// Geschenk geöffnet hat (get_my_xmas_gift: state 'claimed'), die Aktion läuft (bis 24.12., 23:59 Uhr Berlin) und noch
// kein bezahlter Tarif läuft (paid). Kein Schließen-Knopf, kein Live-Bereich. Nur textContent, Prozent geprüft.
// Regeln und Antwortform: supabase/migrations/20261206120000_weihnachtsgeschenke.sql. Einbinden nach account-menu.js.
(() => {
  const TOKEN = "sb-db-auth-token";
  const FALLBACK_END = Date.UTC(2026, 11, 24, 22, 59, 59);
  const NB = " ";
  const root = document.documentElement;
  const en = () => (root.lang || "").toLowerCase().startsWith("en");
  if (Date.now() > FALLBACK_END) return;
  try {
    const s = JSON.parse(localStorage.getItem(TOKEN) || "null");
    if (!s || !(s.user || (s.currentSession && s.currentSession.user))) return;
  } catch { return; }

  const client = async () => {
    if (typeof sb !== "undefined" && sb) return sb; // eslint-disable-line no-undef -- app.js
    if (typeof window.XyntalAccountClient === "function") return window.XyntalAccountClient();
    throw new Error("kein Supabase-Client");
  };
  // Seite: /preise hat .xs-note (tarife.css) im Kopf von #tarife; /tarif hat .xm-status (matching.css) über #billing
  const place = (p) => {
    const head = document.querySelector("#tarife .xs-head");
    if (head) {
      p.className = "xs-note xmas-gift-note";
      p.style.marginTop = "14px";
      head.append(p);
      return true;
    }
    const billing = document.getElementById("billing");
    if (billing && billing.parentNode) {
      p.className = "xm-status ok xmas-gift-note";
      p.style.margin = "0 0 14px";
      billing.parentNode.insertBefore(p, billing);
      return true;
    }
    return false;
  };

  async function run() {
    const c = await client();
    const { data: got } = await c.auth.getSession();
    if (!got || !got.session) return;
    const { data, error } = await c.rpc("get_my_xmas_gift");
    if (error || !data || data.state !== "claimed" || data.over === true || data.paid === true) return;
    const percent = Number(data.percent);
    if (![10, 15, 20, 25].includes(percent)) return;
    const end = Date.parse(data.ends_at);
    if (Date.now() > (Number.isFinite(end) ? end : FALLBACK_END)) return;
    const p = document.createElement("p");
    p.setAttribute("data-no-i18n", "");
    const span = document.createElement("span");
    p.append(span);
    const text = () => {
      span.textContent = en()
        ? `Your Christmas gift: ${percent}${NB}% off the first 3 months of a monthly subscription. Applied automatically at checkout, valid until Dec 24, 11:59 pm (CET). Valid for your first Xyntal subscription.`
        : `Dein Weihnachtsgeschenk: ${percent}${NB}% Rabatt auf die ersten 3 Monate eines Monatsabos. Wird an der Kasse automatisch abgezogen, gültig bis 24.12., 23:59 Uhr. Gilt für dein erstes Xyntal-Abo.`;
    };
    text();
    if (!place(p)) return;
    document.addEventListener("xyntal:lang", text);
    if (typeof MutationObserver === "function") new MutationObserver(text).observe(root, { attributes: true, attributeFilter: ["lang"] });
  }
  const go = () => { run().catch(() => { /* still: ohne Hinweis */ }); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go);
  else go();
})();
