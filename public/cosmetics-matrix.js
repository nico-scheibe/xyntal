// Kombinationen der Profil-Designs auf der echten Xyntal-Karte (cosmetics-matrix.html, intern).
// ?c=deco,frame,effect,theme,banner,plate;… (Kennungen oder -) – ohne Angabe eine feste Auswahl.
// Die Prüfung (tests/cosmetics-matrix.cjs) misst hier Überlappungen, Abschneiden und Ebenen.
(() => {
  "use strict";
  const root = document.getElementById("cxm");
  const KEYS = ["deco", "frame", "effect", "theme", "banner", "plate"];
  const q = new URLSearchParams(location.search);
  const combos = (q.get("c") || "").split(";").filter(Boolean).map((s) => {
    const parts = s.split(",");
    const look = {};
    KEYS.forEach((k, i) => { if (parts[i] && parts[i] !== "-") look[k] = parts[i]; });
    return look;
  });
  const card = { name: q.get("name") || "Mia Berger", role: "Gründerin · Lern-Startup", level: "Profi", skills: ["Qt", "TypeScript", "Design"],
    hours: 20, mode: "remote", city: "Berlin", looking: "Mitgründer:in Technik", pitch: "Ich baue eine App, mit der Schüler zusammen lernen.",
    link: "https://example.com", design: { theme: "aurora" }, badges: [{ badge: "uhrwerk", tier: 3 }, { badge: "fels", tier: 4 }] };
  const still = q.get("still") === "1";
  const list = combos.length ? combos : [{}];
  root.innerHTML = list.map((look, i) => `<div class="cxm-cell" data-cxm="${i}"><p>${KEYS.map((k) => look[k] || "-").join(" · ")}</p>
    <div class="cxm-host xcard-host">${window.XyntalCardHtml(card, {})}</div></div>`).join("");
  const done = list.map((look, i) => {
    const host = root.querySelector(`[data-cxm="${i}"] .cxm-host`);
    return window.XyntalCardCosmetics.apply(host, look, { static: still, key: `m${i}` });
  });
  Promise.all(done).then(() => { document.documentElement.dataset.cxmReady = "1"; });
})();
