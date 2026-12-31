// Termin buchen wie Calendly (xyntal.com/termin/…): Terminart → Monatskalender → Uhrzeit →
// Formular → „Fast geschafft“, dazu Bestätigen (/termin/bestaetigen/<token>, erst per Klick,
// Mail-Scanner öffnen Links vorab) und Verwalten (/termin/verwalten/<token>: verschieben, absagen,
// Kalendereintrag). Eingebettet auf /dienstleistungen zeigt <div id="tb-app" data-host="…"> die
// Terminarten einer Person (Erstgespräche mit dem Xyntal-Team).
// Auf der englischen Seite kommen auch die Texte der Terminart und die Mails auf Englisch (lang=en).
// Ersetzt pages/termin.js: Die alte Datei bleibt liegen, weil sie auf dem Server von Hand geändert ist
// und jede Änderung daran im Repo das Autodeploy blockiert.
// Alle Daten kommen vom App-Server (/public/booking/…, xyntal-app-windows bookingPublic.ts);
// Server- und Nutzertexte landen nur über textContent im DOM. Übernommen aus der Buchungsseite
// des App-Servers (bookingPage.ts), Texte zweisprachig über L(de, en), Klassen mit tb-Präfix.
(function () {
  "use strict";
  var root = document.getElementById("tb-app");
  var live = document.getElementById("tb-live");
  if (!root || !live) return;
  // /termin/<slug> buchen, /termin/bestaetigen/<token>, /termin/verwalten/<token> (Links aus den Mails)
  // Eingebettet: <div id="tb-app" data-host="<Website-Konto>"> zeigt die Terminarten dieser Person,
  // data-host="team" die Gespräche mit dem Xyntal-Team (/dienstleistungen; wer gerade Termine anbietet, sagt der Server).
  var HOST = root.getAttribute("data-host") || "";
  var EMBED = HOST !== "";
  var segs = location.pathname.replace(/^\/en(?=\/)/, "").split("/").filter(Boolean);
  var MODE = EMBED ? "host" : segs[1] === "bestaetigen" && segs[2] ? "confirm" : segs[1] === "verwalten" && segs[2] ? "manage" : segs[1] ? "book" : "none";
  var KEY = EMBED ? "" : decodeURIComponent(segs[segs.length - 1] || "");
  var shown = false;
  var API = (window.XYNTAL_CONFIG && window.XYNTAL_CONFIG.appApiUrl) || "https://api.xyntal.de";
  var EN = !!(window.XyntalI18n && window.XyntalI18n.get() === "en");
  var LOC = EN ? "en-US" : "de-DE";
  function L(de, en) { return EN ? en : de; }
  var BROWSER_TZ = safeZone(tryZone()) || "UTC";
  var timers = [];

  function tryZone() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { return null; } }
  function safeZone(z) { if (typeof z !== "string" || !z) return null; try { new Intl.DateTimeFormat(LOC, { timeZone: z }); return z; } catch (e) { return null; } }

  // ── DOM ──────────────────────────────────────────────
  function el(tag, opts, kids) {
    var n = document.createElement(tag);
    if (opts) Object.keys(opts).forEach(function (k) {
      var v = opts[k];
      if (v === null || v === undefined || v === false) return;
      if (k === "text") n.textContent = String(v);
      else if (k === "class") n.className = String(v).split(/\s+/).filter(Boolean).map(function (c) { return "tb-" + c; }).join(" ");
      else if (k.indexOf("on") === 0) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : String(v));
    });
    (kids || []).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      n.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return n;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function clearTimers() { timers.forEach(function (t) { clearInterval(t); clearTimeout(t); }); timers = []; }
  function announce(t) { live.textContent = ""; setTimeout(function () { live.textContent = t; }, 30); }
  function show(nodes, focusHeading) {
    clear(root);
    nodes.forEach(function (n) { if (n) root.appendChild(n); });
    var first = !shown; shown = true;
    if (!EMBED) window.scrollTo(0, 0);
    else if (!first && root.getBoundingClientRect().top < 0) root.scrollIntoView({ block: "start" });
    if (focusHeading !== false && !(EMBED && first)) {
      var h = root.querySelector("[data-focus]");
      if (h) { try { h.focus({ preventScroll: true }); } catch (e) { h.focus(); } }
    }
  }
  function heading(level, text) { if (EMBED) level = level === "h1" ? "h3" : "h4"; return el(level, { text: text, tabindex: "-1", "data-focus": "1" }); }

  // ── API ──────────────────────────────────────────────
  function api(method, path, body) {
    // Englische Seite: der Server liefert Titel, Beschreibung und Fragen auf Englisch.
    if (EN) path += (path.indexOf("?") === -1 ? "?" : "&") + "lang=en";
    var init = { method: method, credentials: "omit", cache: "no-store", headers: { "Accept": "application/json" } };
    if (body !== undefined) { init.headers["Content-Type"] = "application/json"; init.body = JSON.stringify(body); }
    return fetch(API + path, init).then(function (res) {
      return res.json().catch(function () { return null; }).then(function (j) {
        return { ok: res.ok, status: res.status, data: (j && j.data) || null, error: (j && j.error) || null, offline: false };
      });
    }, function () { return { ok: false, status: 0, data: null, error: null, offline: true }; });
  }
  var enc = encodeURIComponent;

  // ── Format ───────────────────────────────────────────
  var fcache = {};
  function fmt(zone, key, opts) {
    var k = zone + "|" + key;
    if (!fcache[k]) { var o = { timeZone: zone }; Object.keys(opts).forEach(function (x) { o[x] = opts[x]; }); fcache[k] = new Intl.DateTimeFormat(LOC, o); }
    return fcache[k];
  }
  function partsOf(f, d) { var o = {}; f.formatToParts(d).forEach(function (p) { o[p.type] = p.value; }); return o; }
  function hm(iso, zone) { var p = partsOf(fmt(zone, "hm", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }), new Date(iso)); return p.hour + ":" + p.minute; }
  function ymd(iso, zone) { var p = partsOf(fmt(zone, "ymd", { year: "numeric", month: "2-digit", day: "2-digit" }), new Date(iso)); return p.year + "-" + p.month + "-" + p.day; }
  function strip(s) { return String(s || "").replace(/\.$/, ""); }
  function dayLabel(iso, zone) { if (EN) return fmt(zone, "dl", { weekday: "short", day: "numeric", month: "short" }).format(new Date(iso)); var p = partsOf(fmt(zone, "dl", { weekday: "short", day: "numeric", month: "short" }), new Date(iso)); return strip(p.weekday) + ", " + p.day + ". " + strip(p.month); }
  function dateOnly(d) { var a = d.split("-"); return new Date(Date.UTC(+a[0], +a[1] - 1, +a[2], 12)); }
  function longDate(d) { return fmt("UTC", "ld", { weekday: "long", day: "numeric", month: "long" }).format(dateOnly(d)); }
  function monthLabel(m) { var a = m.split("-"); return fmt("UTC", "ml", { month: "long", year: "numeric" }).format(new Date(Date.UTC(+a[0], +a[1] - 1, 1))); }
  function zoneCity(z) { return (z.split("/").pop() || z).replace(/_/g, " "); }
  function zoneShort(z) { try { return partsOf(fmt(z, "zn", { timeZoneName: "short" }), new Date()).timeZoneName || ""; } catch (e) { return ""; } }
  function zoneLabel(z) { var c = zoneCity(z), s = zoneShort(z); return s && s !== c ? c + " (" + s + ")" : c; }
  function duration(min) {
    min = Number(min) || 0;
    if (min < 60) return min + L(" Min", " min");
    var h = Math.floor(min / 60), r = min % 60;
    return h + L(" Std", " h") + (r ? " " + r + L(" Min", " min") : "");
  }
  function price(cents, cur) {
    if (!(Number(cents) > 0)) return null;
    try { return new Intl.NumberFormat(LOC, { style: "currency", currency: cur || "EUR" }).format(cents / 100); } catch (e) { return (cents / 100).toFixed(2) + " " + (cur || ""); }
  }
  function firstName(n) { return String(n || "").trim().split(/\s+/)[0] || L("dem Gastgeber", "the host"); }
  function possessive(n) { if (EN) return n + "’s"; return /[sßxz]$/i.test(n) ? n + "’" : n + "s"; }
  function initials(n) { var p = String(n || "").trim().split(/\s+/); return ((p[0] || "")[0] || "?").toUpperCase() + ((p[1] || "")[0] || "").toUpperCase(); }
  var WEEKDAYS = [1, 2, 3, 4, 5, 6, 7].map(function (d) { return strip(new Intl.DateTimeFormat(LOC, { weekday: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, d)))).slice(0, 2); });
  function addMonths(m, k) { var a = m.split("-"); var d = new Date(Date.UTC(+a[0], +a[1] - 1 + k, 1)); return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0"); }
  function mmss(ms) { var s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }
  function sameOrigin(u) { try { return new URL(u, location.href).origin === location.origin; } catch (e) { return false; } }
  function httpsUrl(u) { try { var x = new URL(u); return x.protocol === "https:" ? x.href : null; } catch (e) { return null; } }

  // ── Texte ────────────────────────────────────────────
  var T = {
    offline: L("Keine Verbindung. Prüf dein Internet und versuch's nochmal.", "No connection. Check your internet and try again."),
    retry: L("Nochmal versuchen", "Try again"),
    loading: L("Freie Zeiten werden geladen …", "Loading open times …"),
    monthFull: L("Diesen Monat ist alles belegt. Schau in den nächsten Monat – oder später nochmal rein.", "This month is fully booked. Check next month, or come back later."),
    allFull: L("Gerade ist alles ausgebucht. Neue Zeiten kommen laufend dazu.", "Everything is booked right now. New times are added all the time."),
    slotGone: L("Diese Zeit hat sich gerade jemand anderes geschnappt. Such dir eine andere aus – die Liste ist aktualisiert.", "Someone else just took this time. Pick another one, the list is up to date."),
    linkExpired: L("Der Link ist abgelaufen und die Zeit wieder frei. Buch einfach neu – dauert eine Minute.", "The link has expired and the time is free again. Just book again, it takes a minute."),
    tooMany: L("Kurz durchatmen: zu viele Versuche auf einmal. Probier's in ein paar Minuten nochmal.", "Too many tries at once. Please try again in a few minutes."),
    badEmail: L("Check bitte deine E-Mail-Adresse – da stimmt was nicht.", "Please check your email address, something is off."),
    generic: L("Das hat gerade nicht geklappt. Versuch's bitte nochmal.", "That didn't work. Please try again.")
  };
  function inactiveText(name) { return L("Dieser Buchungslink ist gerade nicht aktiv. Frag direkt ", "This booking link isn't active right now. Ask ") + (name ? L("bei ", "") + name : L("beim Gastgeber", "the host")) + L(" nach.", " directly."); }
  function tooLateText(hours, host) {
    var h = Number(hours);
    return L("Dafür ist es leider zu spät – bis ", "Sorry, it's too late for that. Online it works until ") + (h >= 0 && isFinite(h) ? h + L(" Std vorher", " h before") : L("kurz vorher", "shortly before")) + L(" geht's online. Schreib ", ". Write to ") + host + L(" direkt, dann findet ihr eine Lösung.", " directly and you will find a solution.");
  }

  // ── Bausteine ────────────────────────────────────────
  function avatar(name, url) {
    var box = el("div", { class: "avatar", "aria-hidden": "true" }, [initials(name)]);
    // Bilder liegen auf dem App-Server (relative /files/…-Adresse); sonst bleiben die Initialen.
    if (url && /^\/(?!\/)/.test(url)) {
      var img = el("img", { alt: "", src: API + url, onerror: function () { if (img.parentNode) img.parentNode.removeChild(img); box.textContent = initials(name); } });
      box.textContent = ""; box.appendChild(img);
    }
    return box;
  }
  function header(host, community) {
    if (!host) return null;
    return el("header", { class: "head" }, [
      avatar(host.name, host.avatarUrl),
      el("div", { class: "who" }, [
        el("div", { class: "title", text: L("Termin mit ", "Meeting with ") + (host.name || "") }),
        community && community.name ? el("div", { class: "muted small", text: community.name }) : null
      ])
    ]);
  }
  function messageCard(opts) {
    return el("section", { class: "card stack" }, [
      opts.icon ? el("div", { class: "icon" + (opts.neutral ? " neutral" : ""), "aria-hidden": "true", text: opts.icon }) : null,
      heading("h1", opts.title),
      opts.text ? el("p", { class: "muted", text: opts.text }) : null
    ].concat(opts.actions || []));
  }
  function offlineView(retry, head) {
    show([head || null, el("section", { class: "card stack", role: "alert" }, [
      heading("h2", L("Keine Verbindung", "No connection")),
      el("p", { class: "muted", text: T.offline }),
      el("button", { class: "btn glass", type: "button", text: T.retry, onclick: retry })
    ])]);
  }
  function errorText(r) {
    if (r.offline) return T.offline;
    if (r.status === 429) return T.tooMany;
    if (r.status === 503 && r.error && r.error.code === "BOOKING_PAUSED") return L("Gerade können keine Buchungen angenommen werden. Versuch es in ein paar Minuten nochmal.", "Bookings can't be taken right now. Please try again in a few minutes.");
    return T.generic;
  }
  function summaryCard(rows) {
    var dl = el("dl");
    rows.forEach(function (r) { if (!r) return; dl.appendChild(el("dt", { text: r[0] })); var dd = el("dd"); (Array.isArray(r[1]) ? r[1] : [r[1]]).forEach(function (x) { if (x) dd.appendChild(typeof x === "string" ? document.createTextNode(x) : x); }); dl.appendChild(dd); });
    return dl;
  }

  // ── Kalender + Uhrzeiten (Buchen und Verschieben) ───
  var P = null;
  function newPicker(opts) {
    P = { base: opts.base, hostZone: opts.hostZone, hostFirst: opts.hostFirst, old: opts.old || null, onPick: opts.onPick, viewZone: opts.viewZone || BROWSER_TZ,
          month: null, days: {}, date: null, slots: null, slotsErr: null, notice: null, nothingFree: false, monthErr: null, loadingMonth: true, cal: null, times: null };
    P.curMonth = ymd(new Date().toISOString(), P.hostZone).slice(0, 7);
    P.today = ymd(new Date().toISOString(), P.hostZone);
    P.maxMonth = addMonths(P.curMonth, 3);
    return P;
  }
  function loadMonth(m) {
    if (P.days[m]) return Promise.resolve({ ok: true, list: P.days[m] });
    var p = P;
    return api("GET", p.base + "/days?month=" + enc(m)).then(function (r) {
      if (!r.ok) return { ok: false, r: r };
      var list = (r.data && Array.isArray(r.data.days)) ? r.data.days : [];
      p.days[m] = list;
      return { ok: true, list: list };
    });
  }
  function firstFree(list) { for (var i = 0; i < list.length; i++) if (list[i] && list[i].available) return list[i].date; return null; }
  function pickerInit() {
    var p = P; p.loadingMonth = true; p.monthErr = null; drawCal(); drawTimes();
    function step(m, tries) {
      return loadMonth(m).then(function (res) {
        if (p !== P) return;
        if (!res.ok) { p.loadingMonth = false; p.monthErr = res.r; p.month = p.month || p.curMonth; drawCal(); drawTimes(); return; }
        var f = firstFree(res.list);
        if (f) { p.month = m; p.loadingMonth = false; p.nothingFree = false; selectDate(f); drawCal(); return; }
        if (tries > 0 && m < p.maxMonth) return step(addMonths(m, 1), tries - 1);
        p.month = p.curMonth; p.loadingMonth = false; p.nothingFree = true; p.date = null; drawCal(); drawTimes();
      });
    }
    return step(p.curMonth, 3);
  }
  function goMonth(m) {
    var p = P; p.month = m; p.loadingMonth = true; p.date = null; p.slots = null; p.monthErr = null; p.nothingFree = false; drawCal(); drawTimes();
    loadMonth(m).then(function (res) {
      if (p !== P || p.month !== m) return;
      p.loadingMonth = false;
      if (!res.ok) { p.monthErr = res.r; drawCal(); drawTimes(); return; }
      var f = firstFree(res.list);
      drawCal();
      if (f) selectDate(f); else drawTimes();
    });
  }
  function selectDate(d) {
    var p = P; p.date = d; p.slots = null; p.slotsErr = null; drawCal(); drawTimes();
    api("GET", p.base + "/slots?date=" + enc(d)).then(function (r) {
      if (p !== P || p.date !== d) return;
      if (!r.ok) { p.slotsErr = r; drawTimes(); return; }
      var list = [];
      if (r.data && Array.isArray(r.data.slots)) list = r.data.slots;
      else if (r.data && Array.isArray(r.data.days)) r.data.days.forEach(function (x) { if (x && x.date === d && Array.isArray(x.slots)) list = x.slots; });
      p.slots = list.filter(function (s) { return s && typeof s.start === "string"; });
      drawTimes();
    });
  }
  function refreshAfterSlotGone() {
    var p = P; delete p.days[p.month]; p.notice = T.slotGone;
    loadMonth(p.month).then(function () { if (p === P) drawCal(); });
    if (p.date) selectDate(p.date); else drawTimes();
  }
  function pickerView() {
    P.cal = el("section", { class: "card", "aria-label": L("Tag auswählen", "Pick a day") });
    P.times = el("section", { class: "card", "aria-label": L("Uhrzeit auswählen", "Pick a time") });
    drawCal(); drawTimes();
    return [el("div", { class: "pick" }, [P.cal, P.times])];
  }
  function drawCal() {
    var p = P; if (!p.cal) return; var c = p.cal; clear(c);
    var m = p.month || p.curMonth;
    var prev = el("button", { class: "nav", type: "button", "aria-label": L("Vorheriger Monat", "Previous month"), text: "‹", disabled: p.loadingMonth || m <= p.curMonth, onclick: function () { goMonth(addMonths(m, -1)); } });
    var next = el("button", { class: "nav", type: "button", "aria-label": L("Nächster Monat", "Next month"), text: "›", disabled: p.loadingMonth || m >= p.maxMonth, onclick: function () { goMonth(addMonths(m, 1)); } });
    c.appendChild(el("div", { class: "cal-head" }, [prev, el("h2", { text: monthLabel(m), "aria-live": "polite" }), next]));
    var grid = el("div", { class: "grid", role: "group", "aria-label": monthLabel(m) });
    WEEKDAYS.forEach(function (w) { grid.appendChild(el("div", { class: "wd", "aria-hidden": "true", text: w })); });
    if (p.loadingMonth) {
      for (var i = 0; i < 35; i++) grid.appendChild(el("div", { class: "sk", "aria-hidden": "true" }));
      c.appendChild(grid);
      c.appendChild(el("p", { class: "muted small", text: T.loading, role: "status" }));
      return;
    }
    var a = m.split("-"), y = +a[0], mo = +a[1];
    var lead = (new Date(Date.UTC(y, mo - 1, 1)).getUTCDay() + 6) % 7;
    var count = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    var avail = {};
    (p.days[m] || []).forEach(function (d) { if (d && d.available) avail[d.date] = true; });
    var oldDay = p.old ? ymd(p.old.start, p.hostZone) : null;
    for (var b = 0; b < lead; b++) grid.appendChild(el("div", { class: "day blank", "aria-hidden": "true" }));
    for (var d = 1; d <= count; d++) {
      var ds = m + "-" + String(d).padStart(2, "0");
      var free = !!avail[ds];
      var cls = "day" + (free ? " free" : "") + (ds === p.date ? " sel" : "") + (ds === p.today ? " today" : "") + (ds === oldDay ? " old" : "");
      var label = longDate(ds) + (free ? L(", freie Zeiten", ", open times") : L(", nichts frei", ", nothing free")) + (ds === oldDay ? L(", dein aktueller Termin", ", your current appointment") : "");
      (function (ds, free) {
        grid.appendChild(el("button", { class: cls, type: "button", text: String(d), "aria-label": label, "aria-pressed": ds === p.date ? "true" : "false", disabled: !free, "data-date": ds,
          onclick: function () { p.notice = null; selectDate(ds); },
          onkeydown: function (e) {
            var dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : e.key === "ArrowDown" ? 7 : e.key === "ArrowUp" ? -7 : 0;
            if (!dir) return;
            var btns = Array.prototype.slice.call(grid.querySelectorAll("button.tb-day:not([disabled])"));
            var idx = btns.indexOf(e.currentTarget); if (idx < 0) return;
            e.preventDefault();
            var target = null, cur = e.currentTarget.getAttribute("data-date");
            if (Math.abs(dir) === 1) target = btns[idx + dir];
            else { for (var k = 0; k < btns.length; k++) { var bd = btns[dir > 0 ? k : btns.length - 1 - k]; if ((dir > 0 && bd.getAttribute("data-date") > cur) || (dir < 0 && bd.getAttribute("data-date") < cur)) { var diff = Math.abs(dateOnly(bd.getAttribute("data-date")) - dateOnly(cur)) / 864e5; if (diff >= 7) { target = bd; break; } } } }
            if (target) target.focus();
          }
        }));
      })(ds, free);
    }
    c.appendChild(grid);
  }
  function drawTimes() {
    var p = P; if (!p.times) return; var c = p.times; clear(c);
    if (p.notice) c.appendChild(el("div", { class: "notice", role: "alert", text: p.notice }));
    if (p.loadingMonth) { c.appendChild(el("p", { class: "muted", text: T.loading })); return; }
    if (p.monthErr) {
      c.appendChild(el("div", { class: "err-card stack", role: "alert" }, [el("p", { text: errorText(p.monthErr) }), el("button", { class: "btn glass", type: "button", text: T.retry, onclick: function () { delete p.days[p.month]; p.month === p.curMonth ? pickerInit() : goMonth(p.month); } })]));
      return;
    }
    if (p.nothingFree) { c.appendChild(el("p", { class: "muted", text: T.allFull })); return; }
    if (!p.date) { c.appendChild(el("p", { class: "muted", text: T.monthFull })); return; }
    c.appendChild(el("h2", { text: longDate(p.date) }));
    var zrow = el("div", { class: "zone" }, [el("span", { text: L("Zeiten in: ", "Times in: ") + zoneLabel(p.viewZone) })]);
    c.appendChild(zrow);
    if (BROWSER_TZ !== p.hostZone && zoneShort(BROWSER_TZ) + zoneCity(BROWSER_TZ) !== zoneShort(p.hostZone) + zoneCity(p.hostZone)) {
      var group = el("div", { class: "chips", role: "radiogroup", "aria-label": L("Zeitzone", "Time zone") });
      [[BROWSER_TZ, L("Meine Zeit (", "My time (") + zoneCity(BROWSER_TZ) + ")"], [p.hostZone, possessive(p.hostFirst) + L(" Zeit (", " time (") + zoneCity(p.hostZone) + ")"]].forEach(function (z) {
        group.appendChild(el("button", { class: "chip", type: "button", role: "radio", "aria-checked": p.viewZone === z[0] ? "true" : "false", text: z[1],
          onclick: function () { p.viewZone = z[0]; drawTimes(); } }));
      });
      c.appendChild(group);
      c.appendChild(el("div", { class: "small", "aria-hidden": "true" }, [" "]));
    }
    if (p.slotsErr) {
      c.appendChild(el("div", { class: "err-card stack", role: "alert" }, [el("p", { text: errorText(p.slotsErr) }), el("button", { class: "btn glass", type: "button", text: T.retry, onclick: function () { selectDate(p.date); } })]));
      return;
    }
    if (!p.slots) { c.appendChild(el("p", { class: "muted", text: L("Uhrzeiten werden geladen …", "Loading times …"), role: "status" })); return; }
    var list = p.slots.slice();
    var oldOnDay = p.old && ymd(p.old.start, p.hostZone) === p.date;
    if (oldOnDay) {
      var oldMs = Date.parse(p.old.start);
      list = list.filter(function (s) { return Date.parse(s.start) !== oldMs; });
      list.push({ start: p.old.start, end: p.old.end, old: true });
      list.sort(function (x, y) { return Date.parse(x.start) - Date.parse(y.start); });
    }
    if (!list.length) { c.appendChild(el("p", { class: "muted", text: L("An diesem Tag ist nichts mehr frei. Such dir einen anderen Tag aus.", "Nothing is free on this day anymore. Pick another day.") })); return; }
    var ul = el("div", { class: "slots", role: "list" });
    list.forEach(function (s) {
      var label = hm(s.start, p.viewZone);
      var shown = ymd(s.start, p.viewZone);
      if (shown !== p.date) label += " · " + dayLabel(s.start, p.viewZone);
      if (s.old) label += L(" · dein aktueller Termin", " · your current appointment");
      ul.appendChild(el("div", { role: "listitem" }, [el("button", { class: "slot", type: "button", text: label, disabled: !!s.old,
        "aria-label": s.old ? label : label + L(" Uhr wählen", ", choose"),
        onclick: function () { p.notice = null; p.onPick(s); } })]));
    });
    c.appendChild(ul);
  }

  // ── Buchen ───────────────────────────────────────────
  var B = { info: null, hostZone: "UTC", form: { name: "", email: "", phone: "", answers: {}, website: "" }, slot: null, hold: null, resends: 0 };
  function hostOf() { return (B.info && B.info.host) || null; }
  function bookHead() { return header(hostOf(), B.info && B.info.community); }
  function bookStart() {
    clearTimers();
    show([el("section", { class: "card" }, [el("p", { class: "muted", role: "status", text: L("Wird geladen …", "Loading …") })])], false);
    api("GET", "/public/booking/" + enc(KEY)).then(function (r) {
      if (r.offline) return offlineView(bookStart);
      if (!r.ok) {
        if (r.status === 429) return show([messageCard({ title: L("Moment", "One moment"), text: T.tooMany, actions: [el("button", { class: "btn glass", type: "button", text: T.retry, onclick: bookStart })] })]);
        return show([messageCard({ icon: "!", neutral: true, title: L("Link nicht aktiv", "Link not active"), text: inactiveText(r.error && r.error.hostName) })]);
      }
      B.info = r.data;
      B.hostZone = safeZone(B.info.timeZone) || BROWSER_TZ;
      document.title = (B.info.type && B.info.type.title ? B.info.type.title + " – " : "") + L("Termin buchen", "Book a meeting");
      newPicker({ base: "/public/booking/" + enc(KEY), hostZone: B.hostZone, hostFirst: firstName(hostOf() && hostOf().name), onPick: function (s) { B.slot = s; renderForm(); } });
      renderPick();
      pickerInit();
    });
  }
  function typeCard() {
    var t = (B.info && B.info.type) || {};
    var desc = t.description ? el("p", { class: "desc clamped", id: "desc", text: t.description }) : null;
    var more = null;
    var meta = el("div", { class: "meta" }, [
      el("span", { class: "pill", text: duration(t.durationMin) }),
      el("span", { class: "pill", text: t.mode === "onsite" ? L("Vor Ort", "In person") + (t.location ? " · " + t.location : "") : L("Online", "Online") }),
      price(t.priceCents, t.currency) ? el("span", { class: "pill gold", text: L("Preis: ", "Price: ") + price(t.priceCents, t.currency) }) : null
    ]);
    var card = el("section", { class: "card" }, [heading("h1", t.title || L("Termin", "Meeting")), meta, desc]);
    card.firstChild.classList.add("tb-clamp2");
    if (desc) {
      more = el("button", { class: "link", type: "button", text: L("Mehr", "More"), "aria-expanded": "false", "aria-controls": "desc", onclick: function () {
        var open = desc.classList.toggle("tb-clamped") === false;
        more.textContent = open ? L("Weniger", "Less") : L("Mehr", "More"); more.setAttribute("aria-expanded", open ? "true" : "false");
      } });
      more.hidden = true;
      card.appendChild(more);
      setTimeout(function () { if (desc.scrollHeight > desc.clientHeight + 2) more.hidden = false; }, 0);
    }
    return card;
  }
  function renderPick() {
    clearTimers();
    show([bookHead(), typeCard()].concat(pickerView()));
  }
  function whenText(s, zone) { return dayLabel(s.start, zone) + " · " + hm(s.start, zone) + "–" + hm(s.end, zone); }
  function renderForm(fieldErrors, generalErr) {
    clearTimers();
    var t = B.info.type || {}, host = hostOf() || {}, f = B.form, first = firstName(host.name);
    var zone = P.viewZone;
    var sum = el("section", { class: "card summary stack" }, [
      heading("h1", L("Deine Angaben", "Your details")),
      summaryCard([[L("Termin", "Meeting"), t.title || ""], [L("Wann", "When"), whenText(B.slot, zone)], [L("Zeitzone", "Time zone"), zoneLabel(zone)], [L("Dauer", "Duration"), duration(t.durationMin)], [L("Mit", "With"), host.name || ""]]),
      el("button", { class: "link", type: "button", text: L("Andere Zeit wählen", "Pick another time"), onclick: function () { renderPick(); } })
    ]);
    var form = el("form", { novalidate: true, "aria-label": L("Buchungsformular", "Booking form") });
    var refs = {};
    function field(id, labelText, req, input, extra) {
      var err = el("p", { class: "ferr", id: id + "-err" });
      input.id = id; input.setAttribute("aria-describedby", id + "-err");
      if (req) input.setAttribute("aria-required", "true");
      refs[id] = { input: input, err: err };
      return el("div", { class: "field" }, [el("label", { for: id }, [labelText, req ? el("span", { "aria-hidden": "true", text: " *" }) : el("span", { class: "opt", text: L(" (optional)", " (optional)") })]), input, extra || null, err]);
    }
    function bind(input, set) { input.addEventListener("input", function () { set(input.value); input.removeAttribute("aria-invalid"); var r = refs[input.id]; if (r) r.err.textContent = ""; }); }
    var name = el("input", { type: "text", autocomplete: "name", maxlength: "80", value: f.name }); bind(name, function (v) { f.name = v; });
    var email = el("input", { type: "email", autocomplete: "email", inputmode: "email", maxlength: "254", value: f.email }); bind(email, function (v) { f.email = v; });
    form.appendChild(field("f-name", L("Name", "Name"), true, name));
    form.appendChild(field("f-email", L("E-Mail", "Email"), true, email));
    var askPhone = t.askPhone === "required" || t.askPhone === "optional" ? t.askPhone : "off";
    if (askPhone !== "off") {
      var phone = el("input", { type: "tel", autocomplete: "tel", inputmode: "tel", maxlength: "20", value: f.phone }); bind(phone, function (v) { f.phone = v; });
      form.appendChild(field("f-phone", L("Telefon", "Phone"), askPhone === "required", phone));
    }
    var questions = Array.isArray(t.questions) ? t.questions.slice(0, 10) : [];
    questions.forEach(function (q, i) {
      if (!q || typeof q.id !== "string") return;
      var id = "q-" + i;
      var val = f.answers[q.id] || "";
      if (q.kind === "choice") {
        var lblId = id + "-l";
        var group = el("div", { class: "chips", role: "radiogroup", "aria-labelledby": lblId, tabindex: "-1" });
        group.id = id;
        var err = el("p", { class: "ferr", id: id + "-err" });
        group.setAttribute("aria-describedby", id + "-err");
        if (q.required) group.setAttribute("aria-required", "true");
        (Array.isArray(q.options) ? q.options : []).forEach(function (o) {
          var btn = el("button", { class: "chip", type: "button", role: "radio", "aria-checked": val === o ? "true" : "false", text: String(o), onclick: function () {
            f.answers[q.id] = o; err.textContent = ""; group.removeAttribute("aria-invalid");
            Array.prototype.forEach.call(group.children, function (b) { b.setAttribute("aria-checked", b === btn ? "true" : "false"); });
          } });
          group.appendChild(btn);
        });
        refs[id] = { input: group, err: err, q: q };
        form.appendChild(el("div", { class: "field" }, [el("div", { class: "lbl", id: lblId }, [String(q.label || ""), q.required ? el("span", { "aria-hidden": "true", text: " *" }) : el("span", { class: "opt", text: L(" (optional)", " (optional)") })]), group, err]));
      } else if (q.kind === "long") {
        var ta = el("textarea", { rows: "4", maxlength: "500" }); ta.value = val;
        var count = el("div", { class: "count", "aria-live": "polite", text: ta.value.length + "/500" });
        bind(ta, function (v) { f.answers[q.id] = v; count.textContent = v.length + "/500"; });
        form.appendChild(field(id, String(q.label || ""), !!q.required, ta, count));
        refs[id].q = q;
      } else {
        var inp = el("input", { type: "text", maxlength: "200", value: val }); bind(inp, function (v) { f.answers[q.id] = v; });
        form.appendChild(field(id, String(q.label || ""), !!q.required, inp));
        refs[id].q = q;
      }
    });
    // Honeypot: für Menschen unsichtbar, nicht fokussierbar, nicht vorgelesen.
    var hp = el("input", { type: "text", name: "website", tabindex: "-1", autocomplete: "off", "aria-hidden": "true", value: "" });
    hp.addEventListener("input", function () { f.website = hp.value; });
    form.appendChild(el("div", { class: "hp", "aria-hidden": "true" }, [el("label", { text: "Website" }, [hp])]));
    form.appendChild(el("p", { class: "muted small field", text: first + L(" sieht: Name, E-Mail, ", " sees: name, email, ") + (askPhone !== "off" ? L("Telefon (falls angegeben) ", "phone (if given) ") : "") + L("und deine Antworten.", "and your answers.") }));
    var gen = el("div", { role: "alert" });
    if (generalErr) gen.appendChild(el("div", { class: "err-card field", text: generalErr }));
    form.appendChild(gen);
    var submit = el("button", { class: "btn primary field", type: "submit", text: t.requiresApproval ? L("Termin anfragen", "Request meeting") : L("Termin buchen", "Book a meeting") });
    form.appendChild(submit);
    var ch = Number(B.info.cancelHours);
    form.appendChild(el("p", { class: "muted small field", text: L("Absagen oder verschieben geht ", "You can cancel or move it ") + (ch > 0 ? L("bis ", "until ") + ch + L(" Std vorher ", " h before ") : "") + L("über den Link in deiner E-Mail.", "with the link in your email.") }));

    function setErr(id, text) { var r = refs[id]; if (!r) return false; r.err.textContent = text; r.input.setAttribute("aria-invalid", "true"); return true; }
    function focusFirst() {
      var firstBad = form.querySelector("[aria-invalid='true']");
      if (firstBad) { firstBad.scrollIntoView({ block: "center" }); try { firstBad.focus({ preventScroll: true }); } catch (e) { firstBad.focus(); } }
    }
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      Object.keys(refs).forEach(function (k) { refs[k].err.textContent = ""; refs[k].input.removeAttribute("aria-invalid"); });
      clear(gen);
      var bad = false;
      var nm = f.name.trim(), em = f.email.trim(), ph = (f.phone || "").trim();
      if (nm.length < 2 || nm.length > 80) bad = setErr("f-name", nm ? L("Dein Name braucht 2 bis 80 Zeichen.", "Your name needs 2 to 80 characters.") : L("Wie heißt du?", "What's your name?")) || bad;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em) || em.length > 254) bad = setErr("f-email", em ? T.badEmail : L("Wohin sollen wir die Bestätigung schicken?", "Where should we send the confirmation?")) || bad;
      if (askPhone !== "off") {
        if (!ph && askPhone === "required") bad = setErr("f-phone", L("Bitte gib deine Telefonnummer an.", "Please enter your phone number.")) || bad;
        else if (ph && !/^[+0-9 ()\-\/]{6,20}$/.test(ph)) bad = setErr("f-phone", L("Die Nummer sieht nicht richtig aus. Erlaubt sind Ziffern, +, Leerzeichen, ( ) - /.", "That number doesn't look right. Allowed are digits, +, spaces, ( ) - /.")) || bad;
      }
      var answers = {};
      Object.keys(refs).forEach(function (k) {
        var q = refs[k].q; if (!q) return;
        var v = String(f.answers[q.id] || "").trim();
        if (!v && q.required) bad = setErr(k, q.kind === "choice" ? L("Bitte wähl eine Antwort aus.", "Please pick an answer.") : L("Bitte füll das aus.", "Please fill this in.")) || bad;
        else if (v && q.kind === "long" && v.length > 500) bad = setErr(k, L("Höchstens 500 Zeichen.", "At most 500 characters.")) || bad;
        else if (v && q.kind !== "long" && q.kind !== "choice" && v.length > 200) bad = setErr(k, L("Höchstens 200 Zeichen.", "At most 200 characters.")) || bad;
        if (v) answers[q.id] = v;
      });
      if (bad) { focusFirst(); return; }
      submit.disabled = true; submit.textContent = L("Wird gesendet …", "Sending …"); submit.setAttribute("aria-busy", "true");
      var body = { start: B.slot.start, name: nm, email: em, answers: answers, timeZone: BROWSER_TZ, lang: EN ? "en" : "de", website: f.website || "" };
      if (askPhone !== "off" && ph) body.phone = ph;
      api("POST", "/public/booking/" + enc(KEY), body).then(function (r) {
        if (r.ok) { B.hold = { email: em, start: B.slot.start, expiresAt: Date.parse(r.data && r.data.holdExpiresAt) || Date.now() + 30 * 60000, sentAt: Date.now() }; B.resends = 0; return renderHeld(); }
        var code = r.error && r.error.code;
        if (r.status === 409 || code === "SLOT_UNAVAILABLE") { renderPick(); refreshAfterSlotGone(); return; }
        if (r.status === 404) return show([messageCard({ icon: "!", neutral: true, title: L("Link nicht aktiv", "Link not active"), text: inactiveText(r.error && r.error.hostName || (hostOf() && hostOf().name)) })]);
        var fieldName = r.error && r.error.field;
        if (r.status === 400 && (fieldName === "email" || /EMAIL/.test(code || ""))) { renderForm(); setTimeout(function () { var x = document.getElementById("f-email-err"); var i = document.getElementById("f-email"); if (x && i) { x.textContent = T.badEmail; i.setAttribute("aria-invalid", "true"); i.focus(); } }, 0); return; }
        if (r.status === 400 && fieldName === "phone") { renderForm(); setTimeout(function () { var x = document.getElementById("f-phone-err"); var i = document.getElementById("f-phone"); if (x && i) { x.textContent = L("Die Nummer sieht nicht richtig aus.", "That number doesn't look right."); i.setAttribute("aria-invalid", "true"); i.focus(); } }, 0); return; }
        submit.disabled = false; submit.removeAttribute("aria-busy"); submit.textContent = t.requiresApproval ? L("Termin anfragen", "Request meeting") : L("Termin buchen", "Book a meeting");
        var msg = r.status === 400 ? L("Da stimmt noch etwas nicht. Prüf bitte deine Angaben.", "Something is still off. Please check your details.") : errorText(r);
        clear(gen);
        var card = el("div", { class: "err-card field stack" }, [el("p", { text: msg })]);
        if (r.offline) card.appendChild(el("button", { class: "btn glass", type: "button", text: T.retry, onclick: function () { form.requestSubmit ? form.requestSubmit() : submit.click(); } }));
        gen.appendChild(card);
        gen.scrollIntoView({ block: "center" });
      });
    });
    show([bookHead(), sum, el("section", { class: "card" }, [el("h2", { text: L("Kontakt", "Contact") }), form])]);
    if (fieldErrors) focusFirst();
  }
  function renderHeld() {
    clearTimers();
    var h = B.hold, host = hostOf() || {};
    var count = el("p", { class: "notice", role: "timer", "aria-live": "off" });
    var resend = el("button", { class: "btn glass", type: "button" });
    var resendMsg = el("p", { class: "muted small", role: "status" });
    function tick() {
      var left = h.expiresAt - Date.now();
      if (left <= 0) { clearTimers(); return renderExpiredHold(); }
      count.textContent = L("Wir halten dir die Zeit noch ", "We hold this time for you for another ") + mmss(left) + L(" Min frei.", " min.");
      if (B.resends >= 2) { resend.disabled = true; resend.textContent = L("E-Mail nochmal senden", "Send email again"); return; }
      var wait = h.sentAt + 60000 - Date.now();
      if (wait > 0) { resend.disabled = true; resend.textContent = L("E-Mail nochmal senden (", "Send email again (") + mmss(wait) + ")"; }
      else if (resend.getAttribute("aria-busy") !== "true") { resend.disabled = false; resend.textContent = L("E-Mail nochmal senden", "Send email again"); }
    }
    resend.addEventListener("click", function () {
      resend.disabled = true; resend.setAttribute("aria-busy", "true"); resendMsg.textContent = "";
      api("POST", "/public/booking/" + enc(KEY) + "/resend", { email: h.email, start: h.start }).then(function (r) {
        resend.removeAttribute("aria-busy");
        if (r.ok) {
          B.resends += 1; h.sentAt = Date.now();
          if (r.data && r.data.holdExpiresAt && Date.parse(r.data.holdExpiresAt)) h.expiresAt = Date.parse(r.data.holdExpiresAt);
          resendMsg.textContent = B.resends >= 2 ? L("Ist raus. Mehr geht gerade nicht – schau auch im Spam-Ordner nach.", "Sent. That's all for now, check your spam folder too.") : L("Ist raus. Schau auch im Spam-Ordner nach.", "Sent. Check your spam folder too.");
        } else if (r.status === 404 || r.status === 410) { clearTimers(); return renderExpiredHold(); }
        else { if (r.status === 429) B.resends = 2; resendMsg.textContent = errorText(r); }
        tick();
      });
    });
    var change = el("button", { class: "btn glass", type: "button", text: L("E-Mail-Adresse ändern", "Change email address"), onclick: function () {
      renderForm();
      setTimeout(function () { var i = document.getElementById("f-email"); if (i) { i.focus(); i.select(); } }, 0);
    } });
    show([bookHead(), el("section", { class: "card stack" }, [
      el("div", { class: "icon", "aria-hidden": "true", text: "✉" }),
      heading("h1", L("Fast geschafft", "Almost done")),
      el("p", { text: L("Wir haben dir eine E-Mail an ", "We sent an email to ") + h.email + L(" geschickt. Tipp auf den Link darin, dann ist dein Termin fest. Der Link gilt 30 Minuten, so lange halten wir dir die Zeit frei.", ". Tap the link in it and your meeting is booked. The link works for 30 minutes, that long we hold the time for you.") }),
      el("div", { class: "summary" }, [summaryCard([[L("Termin", "Meeting"), (B.info.type && B.info.type.title) || ""], [L("Wann", "When"), whenText(B.slot, P.viewZone)], [L("Mit", "With"), host.name || ""]])]),
      count, resend, resendMsg, change
    ])]);
    tick();
    timers.push(setInterval(tick, 1000));
  }
  function renderExpiredHold() {
    show([bookHead(), messageCard({ icon: "⏱", neutral: true, title: L("Frist vorbei", "Time is up"), text: T.linkExpired, actions: [
      el("button", { class: "btn primary", type: "button", text: L("Neu buchen", "Book again"), onclick: function () { B.slot = null; B.hold = null; bookStart(); } })
    ] })]);
  }

  // ── Bestätigen / Verwalten ───────────────────────────
  var M = { token: null, booking: null };
  function bHost() { return (M.booking && M.booking.host) || {}; }
  function bFirst() { return firstName(bHost().name); }
  function manageHead() { return M.booking ? header(M.booking.host, M.booking.community) : null; }
  function tokenFrom(data) {
    if (!data) return null;
    if (typeof data.manageToken === "string" && /^[A-Za-z0-9_-]{20,128}$/.test(data.manageToken)) return data.manageToken;
    var u = data.manageUrl || (data.booking && data.booking.manageUrl);
    if (typeof u === "string") { var m = /\/(?:book\/manage|termin\/verwalten)\/([A-Za-z0-9_-]{20,128})/.exec(u); if (m) return m[1]; }
    return null;
  }
  function needsApproval(b) { return !!(b.requiresApproval || (b.type && b.type.requiresApproval)); }
  function confirmStart() {
    var btn = el("button", { class: "btn primary", type: "button", text: L("Termin bestätigen", "Confirm meeting") });
    // Kein automatisches POST beim Laden: Mail-Scanner und Link-Vorschauen öffnen Links, bestätigt wird erst per Klick.
    var status = el("p", { class: "muted", role: "status", text: L("Tipp auf den Button, dann ist dein Termin fest.", "Tap the button and your meeting is booked.") });
    function run() {
      btn.disabled = true; btn.setAttribute("aria-busy", "true"); status.textContent = L("Dein Termin wird bestätigt …", "Confirming your meeting …");
      api("POST", "/public/booking/confirm/" + enc(KEY), {}).then(function (r) {
        btn.removeAttribute("aria-busy");
        if (r.ok && r.data && r.data.booking) {
          M.booking = r.data.booking;
          M.token = tokenFrom(r.data);
          if (M.token && !EMBED && history.replaceState) { try { history.replaceState(null, "", "/termin/verwalten/" + M.token); } catch (e) {} }
          return renderBooking(null);
        }
        var code = r.error && r.error.code;
        var slug = (r.error && typeof r.error.slug === "string" && /^[A-Za-z0-9]{6,40}$/.test(r.error.slug)) ? r.error.slug : null;
        var again = slug ? el("a", { class: "btn primary", href: "/termin/" + slug, text: L("Neu buchen", "Book again") }) : null;
        if (r.status === 409 && code === "SLOT_UNAVAILABLE") return show([messageCard({ icon: "!", neutral: true, title: L("Zeit vergeben", "Time taken"), text: T.slotGone.replace(L(" – die Liste ist aktualisiert.", ", the list is up to date."), "."), actions: [again] })]);
        if (r.status === 404 || r.status === 410 || r.status === 409 || code === "EXPIRED") return show([messageCard({ icon: "⏱", neutral: true, title: L("Frist vorbei", "Time is up"), text: T.linkExpired, actions: [again] })]);
        btn.disabled = false;
        status.textContent = errorText(r);
      });
    }
    btn.addEventListener("click", run);
    show([el("section", { class: "card stack" }, [heading("h1", L("Termin bestätigen", "Confirm meeting")), status, btn])]);
  }
  function manageStart() {
    M.token = KEY;
    show([el("section", { class: "card" }, [el("p", { class: "muted", role: "status", text: L("Wird geladen …", "Loading …") })])], false);
    api("GET", "/public/booking/manage/" + enc(KEY)).then(function (r) {
      if (r.offline) return offlineView(manageStart);
      if (!r.ok || !r.data || !r.data.booking) {
        if (r.status === 429) return show([messageCard({ title: L("Moment", "One moment"), text: T.tooMany, actions: [el("button", { class: "btn glass", type: "button", text: T.retry, onclick: manageStart })] })]);
        return show([messageCard({ icon: "!", neutral: true, title: L("Link nicht mehr gültig", "Link no longer valid"), text: L("Dieser Link gilt nicht mehr. Frag direkt ", "This link isn't valid anymore. Ask ") + (r.error && r.error.hostName ? L("bei ", "") + r.error.hostName : L("beim Gastgeber", "the host")) + L(" nach.", " directly.") })]);
      }
      M.booking = r.data.booking;
      renderBooking(null);
    });
  }
  function gcalUrl(b) {
    var z = function (iso) { return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); };
    var t = b.type || {};
    var title = (t.title || L("Termin", "Meeting")) + L(" mit ", " with ") + (bHost().name || "");
    var url = httpsUrl(b.meetingUrl);
    var loc = url || b.location || t.location || "";
    var q = "action=TEMPLATE&text=" + enc(title) + "&dates=" + z(b.start) + "/" + z(b.end) + (loc ? "&location=" + enc(loc) : "") + (url ? "&details=" + enc(L("Meeting-Link: ", "Meeting link: ") + url) : "");
    return "https://calendar.google.com/calendar/render?" + q;
  }
  function mapsUrl(addr) {
    var apple = /iPhone|iPad|Macintosh/.test(navigator.userAgent || "");
    return apple ? "https://maps.apple.com/?q=" + enc(addr) : "https://www.google.com/maps/search/?api=1&query=" + enc(addr);
  }
  function copyText(text, btn) {
    function done(ok) { btn.textContent = ok ? L("Kopiert", "Copied") : L("Kopieren ging nicht", "Couldn't copy"); announce(ok ? L("Link kopiert", "Link copied") : ""); setTimeout(function () { btn.textContent = L("Link kopieren", "Copy link"); }, 2000); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(fallback()); });
    else done(fallback());
    function fallback() { var ta = el("textarea", { class: "sr", "aria-hidden": "true" }); ta.value = text; document.body.appendChild(ta); ta.select(); var ok = false; try { ok = document.execCommand("copy"); } catch (e) {} document.body.removeChild(ta); return ok; }
  }
  function renderBooking(override, extraNotice) {
    clearTimers();
    var b = M.booking, t = b.type || {}, host = bHost(), first = bFirst();
    var zone = BROWSER_TZ;
    var over = Date.parse(b.end) < Date.now();
    var open = b.status === "confirmed" || b.status === "pending";
    var title, text = null, icon = "✓", neutral = false;
    if (override) title = override;
    else if (b.status === "confirmed") title = over ? L("Dieser Termin ist vorbei", "This meeting is over") : L("Dein Termin steht", "You're booked");
    else if (b.status === "pending") { title = L("Anfrage ist raus", "Request sent"); text = first + L(" schaut sie sich an und du bekommst Bescheid, sobald der Termin steht.", " will look at it and you'll hear back once it's confirmed."); }
    else if (b.status === "cancelled") { title = L("Termin abgesagt", "Meeting cancelled"); text = L("Der Termin findet nicht statt.", "The meeting won't take place."); icon = "✕"; neutral = true; }
    else if (b.status === "declined") { title = L("Termin abgelehnt", "Meeting declined"); text = first + L(" kann diesen Termin leider nicht. Such dir gern eine andere Zeit aus.", " can't make this time. Feel free to pick another one."); icon = "✕"; neutral = true; }
    else { title = L("Dein Termin", "Your meeting"); neutral = true; icon = "•"; }
    if (override && b.status === "pending") text = first + L(" schaut sich die neue Zeit an und du bekommst Bescheid, sobald sie steht.", " will look at the new time and you'll hear back once it's confirmed.");
    var rows = [
      [L("Termin", "Meeting"), t.title || ""],
      [L("Datum", "Date"), dayLabel(b.start, zone)],
      [L("Uhrzeit", "Time"), hm(b.start, zone) + "–" + hm(b.end, zone) + " · " + zoneLabel(zone)],
      [L("Dauer", "Duration"), duration(t.durationMin || Math.round((Date.parse(b.end) - Date.parse(b.start)) / 60000))],
      [L("Mit", "With"), host.name || ""]
    ];
    if (t.mode === "online") {
      var mu = httpsUrl(b.meetingUrl);
      if (mu && b.status === "confirmed") {
        var copyBtn = el("button", { class: "link", type: "button", text: L("Link kopieren", "Copy link"), onclick: function () { copyText(mu, copyBtn); } });
        rows.push([L("Online", "Online"), [el("div", { class: "urlline" }, [el("a", { href: mu, target: "_blank", rel: "noopener noreferrer", text: mu }), copyBtn])]]);
      } else if (b.status === "pending") rows.push([L("Online", "Online"), L("Den Link bekommst du, sobald ", "You'll get the link once ") + first + L(" bestätigt.", " confirms.")]);
      else if (open) rows.push([L("Online", "Online"), L("Den Link findest du in deiner Bestätigungs-E-Mail.", "You'll find the link in your confirmation email.")]);
    } else {
      var addr = b.location || t.location;
      if (addr) rows.push([L("Ort", "Place"), [el("a", { href: mapsUrl(addr), target: "_blank", rel: "noopener noreferrer", text: addr })]]);
    }
    var nodes = [
      el("div", { class: "icon" + (neutral ? " neutral" : ""), "aria-hidden": "true", text: icon }),
      heading("h1", title),
      text ? el("p", { class: "muted", text: text }) : null,
      extraNotice ? el("div", { class: "notice", role: "status", text: extraNotice }) : null,
      el("div", { class: "summary" }, [summaryCard(rows)])
    ];
    var card = el("section", { class: "card stack" }, nodes);
    var actions = el("section", { class: "card stack", "aria-label": L("Aktionen", "Actions") });
    if (open && !over) {
      if (M.token) {
        actions.appendChild(el("div", { class: "row-actions" }, [
          el("a", { class: "btn glass", href: API + "/public/booking/manage/" + enc(M.token) + "/ics?lang=" + (EN ? "en" : "de"), download: L("termin.ics", "meeting.ics"), text: L("Zum Kalender (.ics)", "Add to calendar (.ics)") }),
          el("a", { class: "btn glass", href: gcalUrl(b), target: "_blank", rel: "noopener noreferrer", text: L("Google Kalender", "Google Calendar") })
        ]));
        var late = tooLateText(b.cancelHours, first);
        var canR = b.canReschedule === true;
        var canC = b.canCancel === true;
        actions.appendChild(el("button", { class: "btn glass", type: "button", text: L("Termin verschieben", "Reschedule"), disabled: !canR, onclick: function () { renderReschedule(); } }));
        actions.appendChild(el("button", { class: "danger-text", type: "button", text: L("Termin absagen", "Cancel meeting"), disabled: !canC, onclick: function (e) { openCancel(e.currentTarget); } }));
        if (!canC || !canR) actions.appendChild(el("p", { class: "muted small", text: L("Frist vorbei. ", "Too late. ") + late }));
      } else {
        actions.appendChild(el("p", { class: "muted small", text: L("Verschieben, absagen und den Kalendereintrag findest du über den Link in deiner Bestätigungs-E-Mail.", "To reschedule, cancel or add it to your calendar, use the link in your confirmation email.") }));
      }
    } else if ((b.status === "cancelled" || b.status === "declined") && typeof b.slug === "string" && /^[A-Za-z0-9]{6,40}$/.test(b.slug)) {
      actions.appendChild(el("a", { class: "btn primary", href: "/termin/" + b.slug, text: L("Neue Zeit aussuchen", "Pick a new time") }));
    }
    show([manageHead(), card, actions.childNodes.length ? actions : null]);
  }
  function openCancel(opener) {
    var b = M.booking, first = bFirst();
    var reason = el("textarea", { id: "c-reason", rows: "3", maxlength: "500" });
    var err = el("p", { class: "ferr", role: "alert" });
    var yes = el("button", { class: "btn glass", type: "button", text: L("Absagen", "Cancel it") });
    yes.classList.add("tb-danger-yes");
    var no = el("button", { class: "btn primary", type: "button", text: L("Behalten", "Keep it") });
    var dlg = el("div", { class: "dialog stack", role: "dialog", "aria-modal": "true", "aria-labelledby": "c-title" }, [
      el("h2", { id: "c-title", text: L("Termin absagen?", "Cancel meeting?") }),
      el("p", { class: "muted", text: dayLabel(b.start, BROWSER_TZ) + " · " + hm(b.start, BROWSER_TZ) + L(" mit ", " with ") + (bHost().name || "") }),
      el("div", { class: "field" }, [el("label", { for: "c-reason", text: L("Grund (optional, sieht nur " + first + ")", "Reason (optional, only " + first + " sees it)") }), reason]),
      err,
      el("div", { class: "row-actions" }, [no, yes])
    ]);
    var back = el("div", { class: "backdrop" }, [dlg]);
    function close() { document.removeEventListener("keydown", onKey); if (back.parentNode) back.parentNode.removeChild(back); if (opener && opener.isConnected) opener.focus(); }
    function onKey(e) {
      if (e.key === "Escape") { e.preventDefault(); close(); }
      if (e.key === "Tab") {
        var f = Array.prototype.slice.call(dlg.querySelectorAll("button:not([disabled]),textarea"));
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    }
    back.addEventListener("click", function (e) { if (e.target === back) close(); });
    no.addEventListener("click", close);
    yes.addEventListener("click", function () {
      yes.disabled = true; no.disabled = true; yes.setAttribute("aria-busy", "true"); err.textContent = "";
      var body = {}; var rs = reason.value.trim(); if (rs) body.reason = rs.slice(0, 500);
      api("POST", "/public/booking/manage/" + enc(M.token) + "/cancel", body).then(function (r) {
        yes.removeAttribute("aria-busy");
        if (r.ok) {
          close();
          if (r.data && r.data.booking) M.booking = r.data.booking; else M.booking.status = "cancelled";
          return renderBooking(null);
        }
        yes.disabled = false; no.disabled = false;
        if (r.status === 403) err.textContent = tooLateText((r.error && r.error.cancelHours) != null ? r.error.cancelHours : b.cancelHours, first);
        else if (r.status === 409) err.textContent = L("Dieser Termin ist schon abgesagt oder abgelehnt. Lade die Seite neu.", "This meeting is already cancelled or declined. Reload the page.");
        else err.textContent = errorText(r);
      });
    });
    document.addEventListener("keydown", onKey);
    document.body.appendChild(back);
    reason.focus();
  }
  function renderReschedule() {
    clearTimers();
    var b = M.booking, first = bFirst();
    var hostZone = safeZone(b.hostTimeZone) || safeZone(b.timeZone) || BROWSER_TZ;
    newPicker({ base: "/public/booking/manage/" + enc(M.token), hostZone: hostZone, hostFirst: first, old: { start: b.start, end: b.end }, onPick: function (s) { renderRescheduleConfirm(s); } });
    var top = el("section", { class: "card stack" }, [
      heading("h1", L("Termin verschieben", "Reschedule")),
      el("div", { class: "notice", text: L("Bisher: ", "Before: ") + dayLabel(b.start, BROWSER_TZ) + " · " + hm(b.start, BROWSER_TZ) + "–" + hm(b.end, BROWSER_TZ) }),
      el("button", { class: "link", type: "button", text: L("Zurück", "Back"), onclick: function () { renderBooking(null); } })
    ]);
    show([manageHead(), top].concat(pickerView()));
    pickerInit();
  }
  // Umbuch-Konflikte unterscheidet die API per Code (RESCHEDULE_LIMIT, NOT_MOVABLE, ALREADY_CLOSED, CHANGED).
  function conflictText(code, first) {
    if (code === "RESCHEDULE_LIMIT") return L("Du hast diesen Termin schon dreimal verschoben. Schreib ", "You've already moved this meeting three times. Write to ") + first + L(" direkt, dann findet ihr eine Lösung.", " directly and you will find a solution.");
    if (code === "NOT_MOVABLE") return L("Diesen Termin kannst du nicht mehr verschieben. Sag ihn ab und buch einen neuen.", "You can't move this meeting anymore. Cancel it and book a new one.");
    if (code === "ALREADY_CLOSED") return L("Dieser Termin ist schon abgesagt oder abgelehnt.", "This meeting is already cancelled or declined.");
    return L("Der Termin wurde inzwischen geändert. Lade die Seite neu.", "The meeting changed in the meantime. Reload the page.");
  }
  function renderRescheduleConfirm(slot, errText) {
    clearTimers();
    var b = M.booking, first = bFirst(), zone = P.viewZone;
    var label = needsApproval(b) ? L("Neue Zeit anfragen", "Request new time") : L("Auf neue Zeit verschieben", "Move to new time");
    var go = el("button", { class: "btn primary", type: "button", text: label });
    var err = el("div", { role: "alert" }, errText ? [el("div", { class: "err-card", text: errText })] : []);
    go.addEventListener("click", function () {
      go.disabled = true; go.setAttribute("aria-busy", "true"); clear(err);
      api("POST", "/public/booking/manage/" + enc(M.token) + "/reschedule", { start: slot.start, timeZone: BROWSER_TZ }).then(function (r) {
        go.removeAttribute("aria-busy");
        if (r.ok && r.data && r.data.booking) {
          M.booking = r.data.booking;
          var nt = tokenFrom(r.data);
          if (nt) { M.token = nt; if (!EMBED && history.replaceState) { try { history.replaceState(null, "", "/termin/verwalten/" + nt); } catch (e) {} } }
          return renderBooking(L("Termin verschoben", "Meeting moved"));
        }
        var code = r.error && r.error.code;
        if (r.status === 409 && code === "SLOT_UNAVAILABLE") { renderRescheduleBack(); return; }
        go.disabled = false;
        var msg;
        if (r.status === 403) { msg = tooLateText((r.error && r.error.cancelHours) != null ? r.error.cancelHours : b.cancelHours, first); go.disabled = true; }
        else if (r.status === 409) { msg = conflictText(code, first); go.disabled = true; }
        else msg = errorText(r);
        err.appendChild(el("div", { class: "err-card", text: msg }));
      });
    });
    var oldTxt = el("s", { text: dayLabel(b.start, zone) + " · " + hm(b.start, zone) + "–" + hm(b.end, zone) });
    var newTxt = el("strong", { text: dayLabel(slot.start, zone) + " · " + hm(slot.start, zone) + "–" + hm(slot.end, zone) });
    show([manageHead(), el("section", { class: "card stack summary" }, [
      heading("h1", L("Neue Zeit", "New time")),
      summaryCard([[L("Termin", "Meeting"), (b.type && b.type.title) || ""], [L("Bisher", "Before"), [oldTxt]], [L("Neu", "New"), [newTxt]], [L("Zeitzone", "Time zone"), zoneLabel(zone)], [L("Mit", "With"), bHost().name || ""]]),
      err, go,
      el("button", { class: "link", type: "button", text: L("Andere Zeit wählen", "Pick another time"), onclick: function () { renderRescheduleBack(true); } })
    ])]);
  }
  function renderRescheduleBack(keep) {
    var b = M.booking, p = P;
    var top = el("section", { class: "card stack" }, [
      heading("h1", L("Termin verschieben", "Reschedule")),
      el("div", { class: "notice", text: L("Bisher: ", "Before: ") + dayLabel(b.start, BROWSER_TZ) + " · " + hm(b.start, BROWSER_TZ) + "–" + hm(b.end, BROWSER_TZ) }),
      el("button", { class: "link", type: "button", text: L("Zurück", "Back"), onclick: function () { renderBooking(null); } })
    ]);
    show([manageHead(), top].concat(pickerView()));
    if (!keep && p) refreshAfterSlotGone();
  }

  // ── Eingebettet: Terminarten einer Person ────────────
  function hostStart() {
    var section = root.closest("[data-booking-section]");
    api("GET", HOST === "team" ? "/public/booking/team" : "/public/booking/host/" + enc(HOST)).then(function (r) {
      // Nichts buchbar (noch nicht eingerichtet, ausgeschaltet): der Abschnitt bleibt verborgen.
      if (!r.ok || !r.data || !Array.isArray(r.data.types) || !r.data.types.length) {
        if (section) section.hidden = true;
        var off = document.querySelector("[data-booking-off]");
        if (off) { off.hidden = false; root.hidden = true; }
        return;
      }
      if (section) section.hidden = false;
      var types = r.data.types.filter(function (t) { return t && typeof t.slug === "string" && /^[a-z2-7]{10}$/.test(t.slug); });
      if (types.length === 1) { KEY = types[0].slug; return bookStart(); }
      var list = el("div", { class: "types", role: "list" });
      types.forEach(function (t) {
        var meta = [duration(t.durationMin), t.mode === "onsite" ? L("Vor Ort", "In person") : L("Online", "Online"), price(t.priceCents, t.currency)].filter(Boolean).join(" · ");
        list.appendChild(el("div", { role: "listitem" }, [el("button", { class: "type", type: "button", onclick: function () { KEY = t.slug; bookStart(); } }, [
          el("strong", { text: t.title || L("Termin", "Meeting") }), el("span", { class: "muted small", text: meta }),
          t.description ? el("span", { class: "muted small type-desc", text: t.description }) : null
        ])]));
      });
      show([header(r.data.host, null), el("section", { class: "card stack" }, [heading("h2", L("Worum soll es gehen?", "What would you like to talk about?")), list])], false);
    });
  }

  // Die Texte stehen beim Zeichnen fest: Nach einem Sprachwechsel lädt die Seite neu.
  document.addEventListener("xyntal:lang", function () { location.reload(); });

  if (MODE === "host") hostStart();
  else if (MODE === "none") show([messageCard({ icon: "!", neutral: true, title: L("Link nicht aktiv", "Link not active"), text: L("Hier fehlt der Teil des Links nach /termin/. Nimm den ganzen Link, den du bekommen hast.", "The part of the link after /termin/ is missing. Use the whole link you got.") })]);
  else if (MODE === "book") bookStart();
  else if (MODE === "confirm") confirmStart();
  else if (MODE === "manage") manageStart();
})();
