// Xyntal-Karte als HTML – gemeinsam für das öffentliche Profil (u.js) und die Mitglieder-Seite.
// Aussehen: home.css (Startseite/Profil) bzw. xcard.css (Seiten mit style.css).
// data-cx: Haken für die Profil-Designs (card-cosmetics.js) – Karte, Banner, Avatar, Namensleiste; ohne Designs wirkungslos.
(() => {
  const THEMES = {
    aurora: ["#B95CFF", "#FF5FD2", "#5B8CFF", "#3FD8FF"], sunset: ["#FFB547", "#FF6A5C", "#FF3D8B", "#B95CFF"],
    ocean: ["#34D399", "#3FD8FF", "#5B8CFF", "#6D5BFF"], mono: ["#FFFFFF", "#C9C9D1", "#7A7A86", "#E4E4E7"],
  };
  const BLOCKS = ["place", "pitch", "skills", "stats", "looking"];
  const LEVELS = ["Einsteiger", "Fortgeschritten", "Profi"];
  const EFFECTS = ["none", "tilt", "network", "aurora", "holo", "edge"];
  // This profile was matched to the requested account. Use only its public
  // card identifier/handle here; never ship the account email to visitors.
  const FIRST_USER_ID = "be172112-15cd-49de-af85-e7f71dfeac47";
  const FIRST_USER_HANDLE = "maxim";
  const SNOWMAN_HANDLE = "schneemann";
  const SNOWMAN_USER_ID = "0b842a42-ac01-4e81-9815-208108a8eb03";
  // Abzeichen ab Gold (Stufe 3) als Medaillen unter der Rolle: c.badges = [{badge, tier}] aus get_card_badges
  // (Migration 20270107120000_karten_medaillen.sql). Namen wie abzeichen-data.js, in beiden Sprachen englisch.
  const MEDALS = { "fan-liebling": "Cult Status", uhrwerk: "Chronomaster", fels: "Titan", blitzantwort: "Hypersonic",
    unaufhaltsam: "Eternal Flame", finisher: "Final Boss", "crew-magnet": "Gravity", "hot-pick": "Supernova",
    chamaeleon: "Shapeshifter", echtheitssiegel: "Unforgeable", wegbereiter: "Pack Leader", kritikerstimme: "Verdict" };
  const MEDAL_TIERS = { 3: "Gold", 4: "Platin", 5: "Mythisch" };
  const medalsOf = (list) => (Array.isArray(list) ? list : [])
    .filter((m) => m && MEDALS[m.badge] && MEDAL_TIERS[m.tier])
    .filter((m, i, a) => a.findIndex((o) => o.badge === m.badge) === i)
    .sort((a, b) => b.tier - a.tier);
  const isHex = (s) => typeof s === "string" && /^#[0-9a-f]{6}$/i.test(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // opts: t (Übersetzung), heading ("h1"/"h3"), avatarAttrs (zusätzliche Attribute am Avatar), messageUrl (interner Nachrichtenlink)
  function html(c, opts = {}) {
    const t = opts.t || ((de) => (window.XyntalI18n ? window.XyntalI18n.t(de) : de));
    const heading = opts.heading === "h1" ? "h1" : "h3";
    const d = c.design && typeof c.design === "object" ? c.design : {};
    const theme = d.theme === "custom" && isHex(d.c1) && isHex(d.c2) ? "custom" : THEMES[d.theme] ? d.theme : "aurora";
    const cols = theme === "custom" ? [d.c1, d.c2] : THEMES[theme];
    const grad = `linear-gradient(120deg, ${cols.map((col, k, a) => `${col} ${Math.round((k / (a.length - 1)) * 100)}%`).join(", ")})`;
    const surface = d.surface === "light" ? "light" : "dark", shape = d.shape === "rounded" ? "rounded" : "circle", layout = d.layout === "center" ? "center" : "left";
    // Effekt (card-fx.js): nur Werte aus der Liste. Altdaten ohne effect: fx soft/strong ⇒ Neigung, sonst keiner.
    // Die Freischaltung kennt die Karte nicht – gezeigt wird der gespeicherte Effekt (der Server prüft beim Speichern).
    let effect, fx;
    if (d.effect !== undefined) { effect = EFFECTS.includes(d.effect) ? d.effect : "none"; fx = d.fx === "strong" ? "strong" : "soft"; }
    else if (d.fx === "soft" || d.fx === "strong") { effect = "tilt"; fx = d.fx; }
    else { effect = "none"; fx = "soft"; }
    const still = d.still === true;
    // Hintergrund der ganzen Karte (card-bg.js): gezeigt wird der gespeicherte, der Server prüft beim Speichern
    const bg = window.XyntalCardBg ? window.XyntalCardBg.valid(d.bg) : "none";
    // Eigenes Bild aus einer Vorlage (bg „bild“): Pfad im Bucket vorlagen-bilder, card-bg.js prüft die Form
    const bgimg = bg === "bild" && window.XyntalCardBg.validImg ? window.XyntalCardBg.validImg(d.bgimg) : "";
    // Eigene Angaben (card-extras.js, Spalte extras): Felder, Socials, eigene Bezeichnung und „Sucht“-Text
    const X = window.XyntalCardExtras, ex = X ? X.clean(c.extras) : null, lay = X ? X.layout(d, ex) : null;
    const order = lay ? lay.order : (Array.isArray(d.order) ? d.order.filter((b) => BLOCKS.includes(b)) : []).concat(BLOCKS).filter((b, i, a) => a.indexOf(b) === i);
    const off = lay ? lay.off : Array.isArray(d.off) ? d.off.filter((b) => BLOCKS.includes(b)) : [];
    const name = c.name || "?";
    // Banner: Vorlagen aus banners.js; animierte und das eigene Bild nur mit Paid-Tarif
    const B = window.XyntalBanners;
    const bannerPath = B && B.validPath(c.banner_path) ? c.banner_path : "";
    const banner = B ? B.effective(d.banner, c.is_premium === true, !!bannerPath) : "theme";
    const firstUser = opts.firstUser === true || c.user_id === FIRST_USER_ID
      || String(c.handle || "").toLowerCase() === FIRST_USER_HANDLE;
    const snowman = c.user_id === SNOWMAN_USER_ID || String(c.handle || "").toLowerCase() === SNOWMAN_HANDLE;
    const level = LEVELS.includes(c.level) ? c.level : "";
    const place = [c.city, c.mode ? t(c.mode) : ""].filter(Boolean).join(" · ");
    const link = /^https?:\/\//.test(c.link || "") ? c.link : "";
    let linkText = "Website";
    try { if (link && /(^|\.)linkedin\.com$/i.test(new URL(link).hostname)) linkText = "LinkedIn"; } catch { /* ungültig */ }
    const lv = LEVELS.indexOf(level);
    const medals = medalsOf(c.badges);
    const medalRow = medals.length ? `<ul class="mc-medals" data-cx="medals" aria-label="${esc(t("Abzeichen"))}">${medals.map((m) => {
      const label = `${MEDALS[m.badge]} · ${t(MEDAL_TIERS[m.tier])}`;
      return `<li class="mc-medal" data-tier="${m.tier}" title="${esc(label)}"><img src="/assets/img/abzeichen/${m.badge}-${m.tier}.webp" alt="${esc(label)}" width="40" height="40" loading="lazy" decoding="async"></li>`;
    }).join("")}</ul>` : "";
    const blocks = {
      place: place ? `<p class="mc-place"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/></svg><span data-no-i18n>${esc(place)}</span></p>` : "",
      pitch: c.pitch ? `<p class="mc-pitch" data-no-i18n>${esc(c.pitch)}</p>` : "",
      looking: ex && ex.looking_text ? `<p class="mc-looking"><span>${esc(t("Sucht"))}</span> <b data-no-i18n>${esc(ex.looking_text)}</b></p>`
        : c.looking ? `<p class="mc-looking"><span>${esc(t("Sucht"))}</span> <b>${esc(t(c.looking))}</b></p>` : "",
      skills: (c.skills || []).length ? `<ul class="mc-skills" data-no-i18n>${c.skills.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>` : "",
      stats: `<div class="mc-stats"><div><span>${esc(t("Zeit"))}</span><b>${esc(t(`${Number(c.hours) || 0} Std./Woche`))}</b><i class="mc-bar"><i style="width:${Math.min(100, ((Number(c.hours) || 0) / 20) * 100)}%"></i></i></div>${level ? `<div><span>${esc(t("Erfahrung"))}</span><b>${esc(t(level))}</b><i class="mc-dots">${[0, 1, 2].map((k) => `<i class="${k <= lv ? "on" : ""}"></i>`).join("")}</i></div>` : ""}</div>`,
    };
    if (ex) {
      blocks.socials = ex.socials.length ? `<ul class="mc-socials" data-no-i18n>${ex.socials.map((u) => `<li><a class="mc-social" href="${esc(u)}" target="_blank" rel="noopener noreferrer nofollow ugc" aria-label="${esc(X.label(u))}" title="${esc(X.label(u))}">${X.icon(u)}</a></li>`).join("")}</ul>` : "";
      for (const f of ex.fields) blocks[f.id] = f.label
        ? `<div class="mc-field"><span class="mc-field-label" data-no-i18n>${esc(f.label)}</span><p class="mc-field-text" data-no-i18n>${esc(f.text)}</p></div>`
        : `<p class="mc-field-text mc-field-solo" data-no-i18n>${esc(f.text)}</p>`;
    }
    const roleText = ex && ex.role_text ? `<span data-no-i18n>${esc(ex.role_text)}</span>` : esc(t(c.role || ""));
    const message = typeof opts.messageUrl === "string" && opts.messageUrl ? `<a class="mc-message mc-link-button" href="${esc(opts.messageUrl)}">Nachricht schreiben</a>` : "";
    // Fuß: Website-Link, Adresse der Karte (nur mit Wunsch-Link) und Anschreiben-Knopf; ohne Inhalt entfällt er samt Trennlinie
    const foot = `${link ? `<a class="mc-link mc-link-button" href="${esc(link)}" target="_blank" rel="noopener noreferrer nofollow" data-no-i18n>${esc(linkText)} ↗</a>` : ""}${c.handle ? `<span class="mc-site" data-no-i18n>xyntal.com/${esc(c.handle)}</span>` : ""}${message}`;
    return `<article data-cx="card" class="my-card${firstUser ? " is-first-user" : ""}${snowman ? " mc-snow" : ""}" data-first-user="${firstUser ? "true" : "false"}" data-theme="${theme}" data-surface="${surface}" data-shape="${shape}" data-layout="${layout}" data-effect="${effect}" data-fx="${fx}"${still ? ' data-still="true"' : ""} data-banner="${banner}" data-bg="${bg}"${bgimg ? ` data-bgimg="${bgimg}"` : ""} style="--tg:${grad};--t1:${cols[0]}">
          <div class="mc-cover" data-cx="banner" aria-hidden="true"${banner === "image" ? ` data-banner-path="${esc(bannerPath)}"` : ""}>
            ${c.is_admin === true ? `<span class="mc-badge mc-badge-admin"><svg viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="xa-g" x1="4" y1="3" x2="20" y2="21" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#8FD0FF"/><stop offset=".55" stop-color="#6D7BFF"/><stop offset="1" stop-color="#B07CFF"/></linearGradient></defs><path d="M12 2.6 4.6 5.5v5.9c0 4.5 3.1 8.3 7.4 9.9 4.3-1.6 7.4-5.4 7.4-9.9V5.5z" fill="url(#xa-g)"/><path d="m8.6 12.1 2.4 2.4 4.6-4.8" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>${esc(t("Admin"))}</span>` : ""}
            <span class="mc-badges">
            ${c.is_creator === true ? `<span class="mc-badge mc-badge-creator" data-no-i18n><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 9.2v5.6l4.8-2.8z" fill="currentColor"/></svg>Creator</span>` : ""}
            ${snowman ? `<span class="mc-badge mc-badge-snowman" title="Snowman"><img src="/badges/snowman.png" alt="" width="28" height="30" loading="lazy" decoding="async">Snowman</span>` : ""}
            ${firstUser ? `<span class="mc-badge mc-badge-egg" title="Last Egg Standing"><img src="/badges/egg-full.png" alt="" width="19" height="30" loading="lazy" decoding="async">Last Egg Standing</span>` : ""}
            ${c.is_admin === true ? "" : `<span class="mc-badge${firstUser ? " mc-badge-first-user" : ""}">${esc(t(firstUser ? "First User" : "Early Access"))}</span>`}
            ${c.is_beta_tester === true && c.is_admin !== true ? `<span class="mc-badge mc-badge-beta-tester">${esc(t("Beta-Tester"))}</span>` : ""}
            </span>
          </div>
          <div class="mc-head"><span class="mc-avatar" data-cx="avatar"${opts.avatarAttrs ? " " + opts.avatarAttrs : ""}><span>${esc(name[0].toUpperCase())}</span></span></div>
          <div class="mc-id" data-cx="nameplate" data-cx-noplate>
            <${heading} class="mc-name${firstUser ? " mc-name-first-user" : ""}" data-no-i18n>${esc(name)}${c.is_verified === true ? ` <span class="verified-mark" role="img" aria-label="${esc(t("Verifiziertes Mitglied"))}" title="${esc(t("Verifiziertes Mitglied"))}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5.2 10.3 3.1 3.1 6.7-7"/></svg></span>` : ""}</${heading}>
            <p class="mc-role">${roleText}${level ? ` · ${esc(t(level))}` : ""}</p>
            ${medalRow}
          </div>
          <div class="mc-blocks">${order.filter((b) => !off.includes(b)).map((b) => blocks[b] || "").join("")}</div>
          ${foot ? `<div class="mc-foot">${foot}</div>` : ""}
        </article>`;
  }

  // Auch für u.js (das Ei mit Sprechblase auf der Profilseite des ersten Users)
  html.isFirstUser = (c) => !!c && (c.user_id === FIRST_USER_ID || String(c.handle || "").toLowerCase() === FIRST_USER_HANDLE);
  // Eigene Banner liegen privat im Bucket „banners“; lesbar ist nur, was ein Profil zeigt.
  // Jede Datei bekommt eine signierte URL (banners.js fileUrl): Bilder wie Videos laden
  // direkt vom Speicher, ein Video streamt, statt erst ganz heruntergeladen zu werden.
  const bannerFiles = new Map();
  html.hydrate = (root = document) => {
    const cfg = window.XYNTAL_CONFIG;
    if (!cfg || !cfg.supabaseUrl || !cfg.supabaseKey) return;
    root.querySelectorAll("[data-banner-path]").forEach((cover) => {
      const path = cover.dataset.bannerPath;
      if (cover.dataset.bannerLoaded || !window.XyntalBanners?.validPath(path)) return;
      cover.dataset.bannerLoaded = "1";
      if (!bannerFiles.has(path)) {
        const client = typeof sb !== "undefined" && sb && sb.storage ? sb : null;
        bannerFiles.set(path, window.XyntalBanners.fileUrl(path, client, cfg));
      }
      bannerFiles.get(path).then((url) => {
        if (url) window.XyntalBanners.showFile(cover, url, window.XyntalBanners.isVideo(path));
      });
    });
  };
  html.medals = medalsOf;
  window.XyntalCardHtml = html;
})();
