(async () => {
  const grid = document.getElementById("grid");
  try {
    const me = await currentMember();
    // Mit Konto (nicht abgelehnt): alle Profile sehen und anschreiben
    const viewerIsMember = !!me && me.status !== "rejected";
    // Welche Profile sichtbar sind, regelt die Datenbank (Row Level Security)
    // Ausdrückliche Spaltenliste: Besucher ohne Konto (anon) dürfen nur die öffentlichen Profil-Spalten lesen,
    // select("*") scheitert dort (supabase/migrations/20261202120000_profiles_spalten_anon.sql).
    let members = unwrap(await sb.from("profiles").select("id, name, avatar_path").neq("status", "rejected").order("created_at", { ascending: false }));
    if (!viewerIsMember) {
      document.getElementById("notice").innerHTML = `
        <div class="notice">Du siehst hier die öffentlichen Profile. Mit Konto siehst du alle und kannst sie direkt anschreiben.
        <a class="text-link" href="login#registrieren">Lege ein Konto an</a> oder <a class="text-link" href="login">logg dich ein</a>.</div>`;
    }
    // Nur Mitglieder mit eingerichteter, öffentlich freigegebener Xyntal-Karte erscheinen hier.
    let cards = new Map();
    try {
      // Eigene Angaben (card-extras.js) je Konto; ohne die Funktion zeigen die Karten nur die festen Bausteine
      // Abzeichen ab Gold (get_member_cards_badges) erscheinen als Medaillen auf der Karte; ohne die Funktion keine
      const asMap = ({ data: x }) => (x && typeof x === "object" ? x : {});
      const [{ data }, extras, medals] = await Promise.all([
        sb.rpc("get_member_cards"),
        sb.rpc("get_member_cards_extras").then(asMap).catch(() => ({})),
        sb.rpc("get_member_cards_badges").then(asMap).catch(() => ({})),
      ]);
      if (Array.isArray(data)) cards = new Map(data.map((c) => [c.user_id, { ...c, extras: extras[c.user_id] || null, badges: medals[c.user_id] || null }]));
    } catch { /* ohne Funktion: keine Karten */ }
    // Jede öffentliche Karte erscheint – auch wenn die Profilzeile für diesen Besucher nicht lesbar ist.
    const known = new Set(members.map((m) => m.id));
    members = [...members.filter((m) => cards.has(m.id)), ...[...cards.values()].filter((c) => !known.has(c.user_id))
      .map((c) => ({ id: c.user_id, name: c.name, avatar_path: c.avatar_path }))];
    // Admins und verifizierte Mitglieder stehen ganz oben; innerhalb der Gruppen bleibt die Reihenfolge (neueste zuerst).
    const rank = (m) => { const c = cards.get(m.id); return c.is_admin === true ? 0 : c.is_verified === true ? 1 : 2; };
    members.sort((a, b) => rank(a) - rank(b));
    // Badges (verifiziert, Admin, Paid) kommen aus der Karte von get_member_cards(), nicht aus der Profilzeile.
    // Der Name ist Nutzerinhalt und wird nie übersetzt: Mit Profil-Link übersetzt i18n nur den festen Teil
    // („… – Profil öffnen“, Muster in i18n-en.js). Ohne Link steht der Name in einem versteckten data-no-i18n-Element.
    const tile = (m, i) => {
      const c = cards.get(m.id);
      // Animierte Profilbilder (GIF/WebP) nur, solange das Mitglied einen Paid-Tarif hat
      const okPhoto = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|gif|webp)$/.test(m.avatar_path || "") && (/\.jpg$/.test(m.avatar_path) || c.is_premium === true);
      const photo = okPhoto ? `data-avatar-path="${esc(m.avatar_path)}"` : "";
      const canMessage = viewerIsMember && m.id !== me.id;
      const open = c.handle ? ` data-profile-url="/${esc(c.handle)}" tabindex="0" aria-label="${esc(c.name || m.name)} – Profil öffnen"` : ` aria-labelledby="member-name-${i}"`;
      const label = c.handle ? "" : `<span id="member-name-${i}" hidden data-no-i18n>${esc(c.name || m.name)}</span>`;
      return `<div class="member-xcard xcard-host"><div class="member-xcard-link"${open} role="group">${label}${window.XyntalCardHtml({ ...c, is_verified: c.is_verified === true, is_admin: c.is_admin === true }, { avatarAttrs: photo, messageUrl: canMessage ? `/nachrichten?an=${encodeURIComponent(m.id)}` : "" })}</div></div>`;
    };
    const ownCardHint = viewerIsMember && !cards.has(me.id)
      ? ` <a class="text-link" href="meine-karte">Richte deine Karte ein</a>, dann erscheinst du hier.`
      : "";
    // Suche nach Name, @handle, Skill, Rolle oder Ort – läuft im Browser über die bereits geladenen Karten.
    const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const haystack = new Map(members.map((m) => {
      const c = cards.get(m.id) || {};
      const x = window.XyntalCardExtras ? window.XyntalCardExtras.clean(c.extras) : { fields: [], role_text: "", looking_text: "" };
      return [m.id, norm([c.name, m.name, c.handle, c.role, c.city, ...(c.skills || []), x.role_text, x.looking_text, ...x.fields.map((f) => `${f.label} ${f.text}`)].join(" "))];
    }));
    // Profil-Designs (card-cosmetics.js) in der Liste: Rahmen (außen um die Karte), Avatar-Deko und Namensschild,
    // statisch – ohne Effekte und laufende Animationen (nico 08.12.: das ganze Paket zeigen, nicht nur einen Teil). get_member_cards liefert look nur mit Gestaltungspaket (20270102120000_cosmetics_aussehen.sql).
    // Die Engine lädt erst, wenn mindestens eine Karte Designs hat.
    const CC = window.XyntalCardCosmetics;
    const listLook = (c) => (c && c.look && typeof c.look === "object" ? { deco: c.look.deco, plate: c.look.plate, frame: c.look.frame, frames: c.look.frames && typeof c.look.frames === "object" ? { card: c.look.frames.card } : undefined, still: c.look.still === true } : null);
    const styled = !!CC && members.some((m) => CC.has(listLook(cards.get(m.id))));
    const cardsIn = () => [...grid.querySelectorAll(".member-xcard")].map((h) => h.querySelector('[data-cx="card"]'));
    const applyCosmetics = (shown) => {
      if (!styled) return;
      cardsIn().forEach((el, i) => {
        const look = listLook(cards.get(shown[i]?.id));
        if (el && CC.has(look)) CC.apply(el, look, { static: true });
      });
    };
    const searchBox = document.getElementById("members-search");
    const q = document.getElementById("members-q");
    const count = document.getElementById("members-count");
    const render = () => {
      const words = norm(q.value).split(/\s+/).filter(Boolean);
      const shown = words.length ? members.filter((m) => words.every((w) => haystack.get(m.id).includes(w))) : members;
      const en = window.XyntalI18n?.get() === "en";
      count.textContent = words.length ? (en ? `${shown.length} of ${members.length}` : `${shown.length} von ${members.length}`) : "";
      // Vor dem Neuaufbau die Ebenen der alten Karten lösen (Beobachter)
      if (styled) cardsIn().forEach((el) => el && CC.clear(el));
      if (members.length && window.XyntalCardHtml && !shown.length) {
        grid.innerHTML = `<p class="empty" style="grid-column: 1 / -1">Keine Treffer.</p>`;
        return;
      }
      grid.innerHTML = members.length && window.XyntalCardHtml
        ? shown.map(tile).join("")
        : `<p class="empty" style="grid-column: 1 / -1">Noch keine Karten.${ownCardHint || ' <a class="text-link" href="login#registrieren">Sei eines der ersten Mitglieder.</a>'}</p>`;
      window.XyntalCardHtml?.hydrate?.(grid);
      applyCosmetics(shown);
    };
    render();
    if (members.length && window.XyntalCardHtml) {
      searchBox.hidden = false;
      q.addEventListener("input", render);
    }
    // Die Karte setzt ihre festen Texte beim Aufbau in der gewählten Sprache ein: nach einem Sprachwechsel neu aufbauen
    document.addEventListener("xyntal:lang", render);
    // i18n.js lädt mit defer: Steht die Liste schon vorher, wurde sie deutsch aufgebaut – auf Englisch einmal neu aufbauen
    if (!window.XyntalI18n) document.addEventListener("DOMContentLoaded", () => { if (window.XyntalI18n?.get() === "en") render(); }, { once: true });
    if (members.length && ownCardHint) {
      document.getElementById("notice").insertAdjacentHTML("beforeend", `<div class="notice">Deine Karte fehlt noch.${ownCardHint}</div>`);
    }
    grid.addEventListener("click", (e) => {
      if (e.target.closest("a,button")) return;
      const card = e.target.closest("[data-profile-url]");
      if (card) location.href = card.dataset.profileUrl;
    });
    grid.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" || e.target.closest("a,button")) return;
      const card = e.target.closest("[data-profile-url]");
      if (card) location.href = card.dataset.profileUrl;
    });
  } catch (err) {
    grid.innerHTML = `<p class="empty">${esc(friendlyError(err))}</p>`;
  }
})();
