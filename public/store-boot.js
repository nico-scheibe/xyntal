// Store (/store): läuft im <head>, vor dem ersten Bild. Die Weihnachts-Lichterkette (xmas.js, später von account-menu.js
// geladen, gleiche Datumsregel) hängt über die Store-Leiste; die Leiste reserviert ihren Platz darum sofort (shop.css),
// sonst rutscht die Seite beim Einblenden der Kette nach unten.
(() => {
  const q = new URLSearchParams(location.search).get("xmas"), d = new Date();
  if (q === "1" || (q !== "0" && (d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6)))) document.documentElement.classList.add("sh-xmas");
})();
