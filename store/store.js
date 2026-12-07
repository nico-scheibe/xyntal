// Profil-Designs im Store. Jedes Design steht als Eintrag in DESIGNS.
// Vorschaubild einsetzen: Datei als /img/designs/<id>.webp (und <id>@2x.webp) ablegen, beim Eintrag
// bild: true sowie w/h (Pixelmaße der 1x-Datei) setzen. art "banner" belegt im Raster eine breitere Kachel.
// Ohne Bild zeigt die Kachel einen Platzhalter mit „In Arbeit“.
(() => {
  const DESIGNS = [
    { id: "rabenschwinge", name: "Rabenschwinge", art: "set", bild: true, w: 512, h: 512 },
    { id: "dornenrose", name: "Dornenrose", art: "set", bild: true, w: 512, h: 512 },
    { id: "mondsichel", name: "Mondsichel", art: "set", bild: true, w: 512, h: 512 },
    { id: "x-siegel", name: "X-Siegel", art: "set", bild: true, w: 512, h: 512 },
    { id: "nordlicht", name: "Nordlicht", art: "banner", bild: true, w: 672, h: 288 },
    { id: "neon-city", name: "Neon City", art: "banner", bild: true, w: 672, h: 288 },
    { id: "glut", name: "Glut", art: "banner", bild: true, w: 672, h: 288 },
  ];

  const list = document.getElementById("designs");
  if (!list) return;

  const h = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    return el;
  };

  // Platzhalter: angedeutetes Profil (Profilbild, Name, Zeilen) in feinen Linien
  const placeholder = () => {
    const box = h("div", "design__ph");
    box.setAttribute("aria-hidden", "true");
    box.append(h("span", "ph__ava"), h("span", "ph__line ph__line--name"), h("span", "ph__line ph__line--short"),
      h("span", "ph__block"), h("span", "ph__line"), h("span", "ph__line ph__line--mid"));
    return box;
  };

  list.replaceChildren(...DESIGNS.map((d) => {
    const ready = Boolean(d.bild);
    const name = d.name || "Neues Profil-Design";
    const item = h("li", "design" + (d.art ? ` design--${d.art}` : "") + (ready ? "" : " design--soon"));
    item.dataset.id = d.id;
    const media = h("div", "design__media");
    if (ready) {
      const img = document.createElement("img");
      const base = `/img/designs/${encodeURIComponent(d.id)}`;
      img.src = `${base}.webp`;
      img.srcset = `${base}.webp 1x, ${base}@2x.webp 2x`;
      img.width = d.w;
      img.height = d.h;
      img.alt = d.art === "banner" ? `Vorschau: Banner ${name}` : `Vorschau: ${name} – Avatar-Deko`;
      img.loading = "lazy";
      img.decoding = "async";
      media.append(img);
    } else {
      media.append(placeholder());
    }
    const info = h("div", "design__info");
    info.append(h("span", "design__name", name), h("span", "tag", ready ? "Im Paket" : "In Arbeit"));
    item.append(media, info);
    return item;
  }));
})();
