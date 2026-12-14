// Store (/store): läuft im <head>, vor dem ersten Bild. Die Weihnachts-Lichterkette (xmas.js, später von account-menu.js
// geladen, gleiche Datumsregel) hängt über die Store-Leiste; die Leiste reserviert ihren Platz darum sofort (shop.css),
// sonst rutscht die Seite beim Einblenden der Kette nach unten.
(() => {
  const q = new URLSearchParams(location.search).get("xmas"), d = new Date();
  // nico 14.12.2026: Weihnachts-Look komplett aus (Deko, Baum, Winterblau, Weihnachts-Logo, Geschenk-Hinweis). Nur ?xmas=1 zeigt ihn noch zum Testen.
  if (q === "1") document.documentElement.classList.add("sh-xmas");
})();
