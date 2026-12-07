(() => {
  const PACK_PRICE = 4.99;
  const ITEM_PRICE = 1.99;
  const eur = (n) => n.toFixed(2).replace(".", ",") + " €";

  const TYPES = {
    "avatar-deko": "Avatar-Deko",
    "rahmen": "Profilrahmen",
    "namensschild": "Namensschild",
    "effekt": "Profil-Effekt",
    "nachricht": "Nachrichten-Design",
    "banner": "Banner",
  };
  const TYPE_TEXT = {
    "avatar-deko": "Liegt um dein Profilbild – auf der Karte, im Profil, im Chat und in Listen.",
    "rahmen": "Rahmt deine Xyntal-Karte, deine Profilseite oder einen anderen Bereich deiner Wahl.",
    "namensschild": "Erscheint hinter deinem Namen in Mitgliederlisten und Workspaces.",
    "effekt": "Spielt kurz ab, wenn jemand dein Profil oder deine Karte öffnet.",
    "nachricht": "Verziert deine Sprechblasen im Chat.",
    "banner": "Großes Bild oben auf deiner Karte und deiner Profilseite.",
  };

  const PACKS = [
    { id: "rabenschwinge", name: "Rabenschwinge", text: "Schwarze Rabenfedern, ein Schädel als Krone und lose Federn im Wind." },
    { id: "dornenrose", name: "Dornenrose", text: "Weiße Rosen, Dornenranken und Tintentropfen im Gothic-Stil." },
    { id: "mondsichel", name: "Mondsichel", text: "Ein verschlafener Mond zwischen Tintenwolken und kleinen Sternen." },
    { id: "x-siegel", name: "X-Siegel", text: "Schmiedeeisen, Krone und das X-Wappen – mit Kette und Schloss." },
  ];
  const PARTS = ["avatar-deko", "rahmen", "namensschild", "effekt", "nachricht"];
  const BANNERS = [
    { id: "glut", name: "Glut" },
    { id: "neon-city", name: "Neon City" },
    { id: "nordlicht", name: "Nordlicht" },
  ];

  const items = [];
  PACKS.forEach((p) => PARTS.forEach((t) => items.push({
    type: t, pack: p.name, name: `${p.name} · ${TYPES[t]}`, short: p.name, src: `/img/${p.id}-${t}.webp`,
  })));
  BANNERS.forEach((b) => items.push({ type: "banner", name: `Banner · ${b.name}`, short: b.name, src: `/img/banner-${b.id}.webp`, dark: true }));

  const h = (tag, attrs = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") el.className = v; else if (k === "text") el.textContent = v; else el.setAttribute(k, v);
    }
    kids.flat().forEach((c) => c && el.append(c));
    return el;
  };
  const img = (src, cls = "") => h("img", { src, alt: "", loading: "lazy", decoding: "async", class: cls });

  const stage = (p) => h("div", { class: "stage" },
    img(`/img/${p.id}-effekt.webp`, "fx"),
    h("div", { class: "ava" }, h("div", { class: "face", text: "N" }), img(`/img/${p.id}-avatar-deko.webp`)),
    h("div", { class: "plate" }, img(`/img/${p.id}-namensschild.webp`), h("span", { text: "Nico" })),
  );

  // Pakete
  const packsEl = document.getElementById("packs");
  const single = PARTS.length * ITEM_PRICE;
  PACKS.forEach((p) => {
    const card = h("button", { class: "pack", type: "button", "aria-label": `${p.name}, Paket ansehen` },
      stage(p),
      h("div", { class: "pack-info" },
        h("h3", { text: p.name }),
        h("p", { text: "5 Teile" }),
        h("div", { class: "row" },
          h("span", { class: "price", text: eur(PACK_PRICE) }),
          h("span", { class: "save", text: `statt ${eur(single)}` }),
        ),
      ),
    );
    card.addEventListener("click", () => openPack(p));
    packsEl.append(card);
  });

  // Filter + Einzelteile
  const chipsEl = document.getElementById("chips");
  const gridEl = document.getElementById("grid");
  let filter = "alle";
  const chipDefs = [["alle", "Alle"], ...Object.entries(TYPES)];
  const renderChips = () => {
    chipsEl.replaceChildren(...chipDefs.map(([k, label]) => {
      const c = h("button", { class: "chip", type: "button", "aria-pressed": String(filter === k), text: label });
      c.addEventListener("click", () => { filter = k; renderChips(); renderGrid(); });
      return c;
    }));
  };
  const renderGrid = () => {
    gridEl.replaceChildren(...items.filter((i) => filter === "alle" || i.type === filter).map((i) => {
      const el = h("button", { class: "item", type: "button", "aria-label": `${i.name} ansehen` },
        h("div", { class: "thumb" + (i.dark ? " dark" : "") }, img(i.src)),
        h("div", { class: "item-info" },
          h("b", { text: i.short }),
          h("small", { text: TYPES[i.type] }),
          h("div", { class: "row" }, h("span", { class: "price", text: eur(ITEM_PRICE) }), h("span", { class: "tag", text: "Bald" })),
        ),
      );
      el.addEventListener("click", () => openItem(i));
      return el;
    }));
  };
  renderChips();
  renderGrid();

  // Detail
  const dlg = document.getElementById("detail");
  const $ = (id) => document.getElementById(id);
  const show = ({ media, dark, type, title, text, list, price }) => {
    const m = $("d-media");
    m.className = "d-media" + (dark ? " dark" : "");
    m.replaceChildren(media);
    $("d-type").textContent = type;
    $("d-title").textContent = title;
    $("d-text").textContent = text;
    $("d-list").replaceChildren(...(list || []).map((t) => h("li", { text: t })));
    $("d-price").textContent = price;
    if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
  };
  const openPack = (p) => show({
    media: stage(p), type: "Design-Paket", title: p.name, text: p.text,
    list: PARTS.map((t) => TYPES[t]), price: eur(PACK_PRICE),
  });
  const openItem = (i) => show({
    media: h("img", { src: i.src, alt: i.name }), dark: i.dark, type: TYPES[i.type], title: i.short,
    text: TYPE_TEXT[i.type] + (i.pack ? ` Teil des Pakets ${i.pack}.` : ""), price: eur(ITEM_PRICE),
  });
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg || e.target.closest("[data-close]")) dlg.close();
  });
})();
