// xyntal.com/name: Wunsch-Link zur Karte weiterleiten (bis der Server die Adresse selbst kennt)
(function () {
  var h = "";
  try { h = decodeURIComponent(location.pathname.replace(/^\/+|\/+$/g, "")).normalize("NFC").toLowerCase(); } catch (e) { /* ungültig */ }
  if (/^[a-z0-9äöü][a-z0-9äöü_-]{2,19}$/.test(h)) location.replace("/u#" + encodeURIComponent(h));
})();
