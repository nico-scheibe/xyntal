// Einladungsseite xyntal.com/j/<code>: zeigt die Community, öffnet die App oder führt in den Store.
// Hat jemand die App noch nicht, kopiert die Seite den Link; die App bietet nach der Installation „Einsetzen“ an.
(function () {
  "use strict";
  // Store-Adressen: leer, solange die App dort noch nicht erschienen ist.
  var STORES = { ios: "", android: "" };
  var API = (window.XYNTAL_CONFIG && window.XYNTAL_CONFIG.appApiUrl) || "https://api.xyntal.de";

  var match = /^\/j\/([a-z0-9]{6,32})\/?$/.exec(location.pathname);
  var $ = function (id) { return document.getElementById(id); };
  if (!match) { $("error").hidden = false; $("open").hidden = true; return; }
  var code = match[1];
  var link = "https://xyntal.com/j/" + code;

  $("open").href = "xyntal://j/" + code;

  fetch(API + "/join/" + code, { headers: { accept: "application/json", "accept-language": "de" } })
    .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })
    .then(function (body) {
      var c = body && body.data && body.data.community;
      if (!c) return;
      $("name").textContent = c.name || "Du bist eingeladen";
      document.title = (c.name ? c.name + " – " : "") + "Einladung – Xyntal";
      if (c.welcomeMessage) $("welcome").textContent = c.welcomeMessage;
      if (typeof c.avatar === "string" && /^data:image\/(png|jpe?g|webp);base64,/.test(c.avatar)) {
        $("logo").src = c.avatar;
        $("logo").hidden = false;
      }
    })
    .catch(function (status) {
      if (status === 404) { $("error").hidden = false; $("open").hidden = true; }
    });

  var ua = navigator.userAgent || "";
  var isAndroid = /Android/i.test(ua);
  var isIOS = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  function show(id, url) { if (url) { $(id).href = url; $(id).hidden = false; } }
  if (isIOS) show("ios", STORES.ios);
  else if (isAndroid) show("android", STORES.android);
  else { show("ios", STORES.ios); show("android", STORES.android); }
  if ($("ios").hidden && $("android").hidden) $("soon").hidden = false;

  function copyLink() {
    if (!navigator.clipboard) return Promise.resolve();
    return navigator.clipboard.writeText(link).then(function () { $("copied").hidden = false; }, function () {});
  }
  ["ios", "android"].forEach(function (id) {
    $(id).addEventListener("click", function (event) {
      // Erst kopieren, dann in den Store: Nach der Installation fügt die App den Link mit einem Tipp ein.
      event.preventDefault();
      var url = $(id).href;
      copyLink().then(function () { location.href = url; });
    });
  });
})();
