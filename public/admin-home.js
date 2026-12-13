// Admin-Bereich: Knopf „Zu xyntal.com“ und Website-Links auf xyntal.com (nico 13.12.2026, blieb beim Design-Rückbau).
// Der Admin-Bereich liegt auf admin.xyntal.de: dort führen Links wie "/" oder "/profil" sonst ins Leere bzw. zurück
// in den Admin-Bereich. Deshalb zeigen Logo, „Zu xyntal.com“ und alle Website-Links dort auf https://xyntal.com.
// Lokal (localhost) bleibt alles auf derselben Adresse.
(() => {
  const onAdminHost = /^admin\./.test(location.hostname);
  const SITE = onAdminHost ? "https://xyntal.com" : "";
  const KEEP = /^\/(login|admin|pages|vendor|fonts|assets|api)\b/;
  const toSite = (a) => {
    if (!onAdminHost || !a || !a.href || a.target === "_blank") return;
    let u; try { u = new URL(a.href, location.href); } catch { return; }
    if (u.origin !== location.origin || KEEP.test(u.pathname)) return;
    if (u.pathname === location.pathname && u.hash) return; // Sprungmarken in der Seite
    a.href = SITE + u.pathname + u.search + u.hash;
  };
  const home = () => {
    const wrap = document.querySelector(".nav .wrap");
    if (!wrap || wrap.querySelector(".xa-home")) return;
    const logo = wrap.querySelector(".logo");
    if (logo) { logo.href = SITE + "/"; logo.setAttribute("aria-label", "Zu xyntal.com"); }
    const a = document.createElement("a");
    a.className = "xa-home"; a.href = SITE + "/";
    a.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>Zu xyntal.com';
    const acct = wrap.querySelector(".acct");
    wrap.insertBefore(a, acct || null);
  };
  const run = () => { home(); document.querySelectorAll("a[href]").forEach(toSite); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run); else run();
  // Später eingefügte Links (Konto-Menü, Tabellen): beim Klick umbiegen, bevor der Browser losgeht
  for (const ev of ["pointerdown", "click", "auxclick", "keydown"]) document.addEventListener(ev, (e) => toSite(e.target.closest && e.target.closest("a[href]")), true);
  // Das Konto-Menü kommt per defer nach diesem Skript: „Zu xyntal.com“ dann vor den Konto-Knopf schieben
  addEventListener("load", () => {
    const wrap = document.querySelector(".nav .wrap"), a = wrap && wrap.querySelector(".xa-home"), acct = wrap && wrap.querySelector(".acct");
    if (a && acct && a.nextElementSibling !== acct) wrap.insertBefore(a, acct);
  });
})();
