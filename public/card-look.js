// Aussehen der Seite xyntal.com/name: Schrift, Text-Effekt des Namens, Form des Profilbilds, Mauszeiger,
// eigene Musik. Gespeichert in waitlist_cards.look (Migration 20261228120000_seite_aussehen_gestaltungspaket.sql),
// geprüft und für die Anzeige gefiltert von card_look_clean / get_card_look.
// OPTIONS ist das Gegenstück zu card_look_options() in der Datenbank: Stufe 'free' für alle, 'pack' mit
// Gestaltungspaket, bezahltem Tarif oder als Admin.
(() => {
  const OPTIONS = {
    font: [
      ["sans", "Klar", "free"], ["serif", "Serif", "free"], ["display", "Plakativ", "pack"],
      ["mono", "Code", "pack"], ["rounded", "Rund", "pack"],
    ],
    fx: [
      ["none", "Ohne", "free"], ["gradient", "Farbverlauf", "pack"], ["shimmer", "Schimmer", "pack"],
      ["glow", "Leuchten", "pack"], ["type", "Schreibmaschine", "pack"],
    ],
    avatar: [
      ["circle", "Kreis", "free"], ["rounded", "Abgerundet", "free"], ["square", "Quadrat", "free"],
      ["hexagon", "Sechseck", "pack"], ["blob", "Welle", "pack"], ["star", "Stern", "pack"],
    ],
    cursor: [
      ["default", "Normal", "free"], ["dot", "Punkt", "pack"], ["ring", "Ring", "pack"], ["glow", "Lichtschein", "pack"],
    ],
  };
  const CFG = window.XYNTAL_CONFIG || {};
  const SUPA = CFG.supabaseUrl || "https://db.xyntal.de";
  const t = (de) => (window.XyntalI18n ? window.XyntalI18n.t(de) : de);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const reduced = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const audioUrl = (path) => `${SUPA}/storage/v1/object/public/card-audio/${String(path).split("/").map(encodeURIComponent).join("/")}`;

  let cursorEl = null, cursorRaf = 0, onMove = null;
  function stopCursor() {
    if (onMove) window.removeEventListener("pointermove", onMove);
    onMove = null;
    cancelAnimationFrame(cursorRaf);
    if (cursorEl) cursorEl.remove();
    cursorEl = null;
  }
  // Mauszeiger: ein Begleiter, der dem Zeiger folgt. Der normale Zeiger bleibt sichtbar (Bedienbarkeit),
  // nur mit Maus (pointer: fine), bei „weniger Bewegung“ ohne Nachziehen.
  function startCursor(kind) {
    stopCursor();
    if (!kind || kind === "default" || !(window.matchMedia && matchMedia("(pointer: fine)").matches)) return;
    cursorEl = document.createElement("div");
    cursorEl.className = `lk-cursor lk-cursor--${kind}`;
    cursorEl.setAttribute("aria-hidden", "true");
    document.body.appendChild(cursorEl);
    let x = -100, y = -100, cx = -100, cy = -100;
    const ease = reduced() ? 1 : 0.22;
    const tick = () => {
      cx += (x - cx) * ease; cy += (y - cy) * ease;
      cursorEl.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
      if (Math.abs(x - cx) > 0.3 || Math.abs(y - cy) > 0.3) cursorRaf = requestAnimationFrame(tick);
      else cursorRaf = 0;
    };
    onMove = (e) => {
      if (e.pointerType && e.pointerType !== "mouse") return;
      x = e.clientX; y = e.clientY;
      cursorEl.classList.add("is-on");
      if (!cursorRaf) cursorRaf = requestAnimationFrame(tick);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
  }

  // Eigene Musik: nie automatisch, nur auf Knopfdruck
  function musicHtml(look) {
    if (!look.music) return "";
    const title = look.music_title || t("Musik");
    return `<div class="lk-music" data-lk-music>
      <button type="button" class="lk-music-btn" aria-pressed="false" data-lk-play aria-label="${esc(t("Musik abspielen"))}: ${esc(title)}">
        <svg class="lk-i-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>
        <svg class="lk-i-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 5.5h3v13h-3zM13.5 5.5h3v13h-3z"/></svg>
      </button>
      <span class="lk-music-title" data-no-i18n>${esc(title)}</span>
      <audio preload="none" loop src="${esc(audioUrl(look.music))}"></audio>
    </div>`;
  }

  // Wendet das Aussehen auf den Seitenbereich an (data-Attribute → card-look.css), setzt Musik und Mauszeiger.
  function apply(root, look) {
    if (!root) return;
    look = look && typeof look === "object" ? look : {};
    root.querySelectorAll("[data-lk-music]").forEach((n) => n.remove());
    for (const key of ["font", "fx", "avatar"]) {
      if (look[key]) root.dataset["look" + key[0].toUpperCase() + key.slice(1)] = look[key];
      else delete root.dataset["look" + key[0].toUpperCase() + key.slice(1)];
    }
    // Schreibmaschine: Länge des Namens für die Schritte der Animation
    const name = root.querySelector(".mc-name");
    if (name) name.style.setProperty("--lk-len", String(Math.max(1, (name.textContent || "").trim().length)));
    startCursor(look.cursor);
    if (look.music) {
      const host = root.querySelector(".pf-actions") || root;
      host.insertAdjacentHTML("beforeend", musicHtml(look));
      const box = host.querySelector("[data-lk-music]"), btn = box.querySelector("[data-lk-play]"), audio = box.querySelector("audio");
      btn.addEventListener("click", () => {
        if (audio.paused) audio.play().catch(() => {});
        else audio.pause();
      });
      audio.addEventListener("play", () => { btn.setAttribute("aria-pressed", "true"); box.classList.add("is-playing"); });
      audio.addEventListener("pause", () => { btn.setAttribute("aria-pressed", "false"); box.classList.remove("is-playing"); });
    }
  }

  const tierOf = (key, value) => ((OPTIONS[key] || []).find((o) => o[0] === value) || [])[2] || "";

  window.XyntalLook = { OPTIONS, apply, tierOf, audioUrl, stopCursor };
})();
