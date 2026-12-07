// Profil-Designs im Store. Jedes Design steht als Eintrag in DESIGNS.
// Vorschaubild einsetzen: Datei als /img/designs/<id>.webp ablegen (quadratisch oder 4:5) und beim
// Eintrag bild: true setzen. Ohne Bild zeigt die Kachel einen Platzhalter mit „In Arbeit“.
(() => {
  const DESIGNS = [
    { id: "design-01", name: "", bild: false },
    { id: "design-02", name: "", bild: false },
    { id: "design-03", name: "", bild: false },
    { id: "design-04", name: "", bild: false },
    { id: "design-05", name: "", bild: false },
    { id: "design-06", name: "", bild: false },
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
    const item = h("li", "design" + (ready ? "" : " design--soon"));
    item.dataset.id = d.id;
    const media = h("div", "design__media");
    if (ready) {
      const img = document.createElement("img");
      img.src = `/img/designs/${encodeURIComponent(d.id)}.webp`;
      img.alt = `Vorschau: ${name}`;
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
