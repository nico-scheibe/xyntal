// xyntal.com/termine: Termine einstellen fürs Xyntal-Team. Hier legt man fest, wann Firmen ein
// Erstgespräch buchen können (Wochenzeiten, Regeln, freie Tage), welche Terminarten es gibt, und
// bestätigt oder sagt gebuchte Termine ab. Die Buchung selbst läuft auf /dienstleistungen und /termin/…
// (pages/termin.js). Daten: App-Server /me/booking/… über app-api.js (Anmeldung mit dem Website-Konto).
// Vorerst nur fürs Team: Alle anderen bekommen vom Server 403 und sehen einen Hinweis.
(function () {
  "use strict";
  var root = document.getElementById("tb-app");
  if (!root) return;
  var live = document.getElementById("tb-live");

  var EN = document.documentElement.lang === "en" || (window.XyntalI18n && window.XyntalI18n.get() === "en");
  var LOC = EN ? "en-US" : "de-DE";
  function L(de, en) { return EN ? en : de; }
  var DURATIONS = [15, 30, 45, 60, 90];
  var ZONES = (function () {
    try { if (Intl.supportedValuesOf) return Intl.supportedValuesOf("timeZone"); } catch (e) { /* alt */ }
    return ["Europe/Berlin", "Europe/Vienna", "Europe/Zurich", "Europe/London", "America/New_York", "America/Los_Angeles", "UTC"];
  })();

  var state = { settings: null, blocked: [], types: [], bookings: [] };

  // ── kleine Helfer ──────────────────────────────────
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === "class") n.className = String(v).split(" ").filter(Boolean).map(function (c) { return "tb-" + c; }).join(" ");
      else if (k === "text") n.textContent = v;
      else if (k.slice(0, 2) === "on") n.addEventListener(k.slice(2), v);
      else if (k === "checked" || k === "disabled" || k === "selected") n[k] = !!v;
      else if (k === "value") n.value = v;
      else n.setAttribute(k, v === true ? "" : v);
    });
    (kids || []).forEach(function (c) { if (c !== null && c !== undefined && c !== false) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }
  function say(text) { if (live) { live.textContent = ""; setTimeout(function () { live.textContent = text; }, 30); } }
  function hhmm(min) { var h = Math.floor(min / 60), m = min % 60; return (h < 10 ? "0" : "") + h + ":" + (m < 10 ? "0" : "") + m; }
  function minOf(v) { var m = /^(\d{1,2}):(\d{2})$/.exec(v || ""); return m ? Math.min(1440, Number(m[1]) * 60 + Number(m[2])) : null; }
  function weekdayName(d) { return new Intl.DateTimeFormat(LOC, { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, d))); } // 1.1.2024 war ein Montag
  function when(iso, tz) {
    try { return new Intl.DateTimeFormat(LOC, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: tz || undefined }).format(new Date(iso)); }
    catch (e) { return iso; }
  }
  function dayLabel(d) {
    try { return new Intl.DateTimeFormat(LOC, { weekday: "short", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(d + "T12:00:00Z")); }
    catch (e) { return d; }
  }
  function X() { return window.XyntalApp; }
  function call(method, path, body) { return X().api(method, path, body); }
  function errText(e) { return (e && e.message) || L("Das hat nicht geklappt. Versuch es gleich noch einmal.", "That didn't work. Try again in a moment."); }
  function show(nodes) { root.textContent = ""; nodes.forEach(function (n) { if (n) root.appendChild(n); }); }
  function card(title, kids) { return el("section", { class: "card stack" }, [title ? el("h2", { text: title }) : null].concat(kids)); }
  function busy(btn, on) { if (btn) btn.disabled = on; }
  function status(node, text, isErr) { node.textContent = text; node.className = isErr ? "tb-ferr" : "tb-saved"; if (text) say(text); }

  // ── Laden ──────────────────────────────────────────
  function load() {
    if (!X()) { show([card(null, [el("p", { text: L("Die Seite konnte nicht geladen werden. Lad sie neu.", "The page couldn't load. Reload it.") })])]); return; }
    show([el("p", { class: "muted", text: L("Wird geladen …", "Loading …") })]);
    Promise.all([call("GET", "/me/booking/admin"), call("GET", "/me/booking/bookings?from=" + todayIso())]).then(function (r) {
      state.settings = r[0].settings;
      state.blocked = r[0].blockedDays || [];
      state.types = r[0].types || [];
      state.bookings = (r[1].bookings || []).filter(function (b) { return b.status === "pending" || b.status === "confirmed"; });
      render();
    }, function (e) {
      if (e && (e.status === 401 || e.code === "SIGNED_OUT")) {
        show([card(L("Bitte melde dich an", "Please sign in"), [
          el("p", { class: "muted", text: L("Hier stellst du deine Termine ein. Melde dich dafür mit deinem Xyntal-Konto an.", "This is where you set up your appointments. Sign in with your Xyntal account first.") }),
          el("a", { class: "btn primary", href: "/login?next=termine", text: L("Anmelden", "Sign in") })
        ])]);
      } else if (e && e.status === 403) {
        show([card(L("Nur fürs Xyntal-Team", "Only for the Xyntal team"), [
          el("p", { class: "muted", text: L("Eigene Terminbuchung gibt es vorerst nur fürs Xyntal-Team. Firmen buchen Gespräche auf der Seite Digitale Dienstleistungen.", "Your own booking page is only for the Xyntal team for now. Companies book calls on the Digital services page.") }),
          el("a", { href: "/dienstleistungen#termin", text: L("Zu den Dienstleistungen", "Go to the services") })
        ])]);
      } else {
        show([card(null, [el("p", { class: "ferr", text: errText(e) }), el("button", { class: "mini", type: "button", text: L("Nochmal versuchen", "Try again"), onclick: load })])]);
      }
    });
  }
  function todayIso() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }

  function render() {
    show([
      el("h1", { text: L("Deine Termine", "Your appointments") }),
      el("p", { class: "muted", text: L("Hier legst du fest, wann Firmen auf xyntal.com/dienstleistungen ein Erstgespräch mit dir buchen können. Gebuchte Termine landen in deinem Xyntal-Kalender.", "Set when companies can book a first call with you on xyntal.com/services. Booked calls show up in your Xyntal calendar.") }),
      el("div", { style: "height:18px" }),
      onCard(), bookingsCard(), typesCard(), weekCard(), rulesCard(), blockedCard()
    ]);
  }

  // ── Ein/Aus ────────────────────────────────────────
  function onCard() {
    var s = state.settings;
    var msg = el("p", { class: "saved", role: "status" });
    var publicTypes = state.types.filter(function (t) { return t.active && t.publicLink; });
    var box = el("input", { type: "checkbox", id: "tm-on", checked: s.enabled, onchange: function () {
      box.disabled = true;
      call("PUT", "/me/booking/settings", { enabled: box.checked }).then(function (r) {
        state.settings = r.settings; render(); say(r.settings.enabled ? L("Buchung ist an.", "Booking is on.") : L("Buchung ist aus.", "Booking is off."));
      }, function (e) { box.checked = !box.checked; box.disabled = false; status(msg, errText(e), true); });
    } });
    var hint = !s.enabled ? L("Aus: Auf /dienstleistungen ist kein Kalender zu sehen.", "Off: no calendar shows on the services page.")
      : publicTypes.length ? L("An: Firmen sehen deinen Kalender auf /dienstleistungen.", "On: companies see your calendar on the services page.")
      : L("An, aber ohne öffentliche Terminart. Leg unten eine an, sonst bleibt der Kalender verborgen.", "On, but with no public kind of appointment. Add one below, otherwise the calendar stays hidden.");
    return card(null, [
      el("label", { class: "switch", for: "tm-on" }, [el("span", {}, [el("strong", { text: L("Buchung über die Website", "Booking on the website") }), el("br"), el("span", { class: "muted small", text: hint })]), box]),
      s.enabled && publicTypes.length ? el("a", { href: "/dienstleistungen#termin", target: "_blank", rel: "noopener", text: L("So sieht es auf /dienstleistungen aus ↗", "See it on the services page ↗") }) : null,
      msg
    ]);
  }

  // ── Gebuchte Termine ───────────────────────────────
  function bookingsCard() {
    var list = state.bookings;
    if (!list.length) return card(L("Anstehende Termine", "Upcoming appointments"), [el("p", { class: "muted", text: L("Noch keine Buchungen.", "No bookings yet.") })]);
    return card(L("Anstehende Termine", "Upcoming appointments"), [el("ul", { class: "list" }, list.map(bookingItem))]);
  }
  function bookingItem(b) {
    var who = b.guest ? b.guest.name : (b.member && b.member.name) || "";
    var msg = el("p", { class: "saved", role: "status" });
    var answers = b.answers && typeof b.answers === "object" ? Object.keys(b.answers).map(function (k) { return b.answers[k]; }).filter(function (v) { return typeof v === "string" && v; }) : [];
    function act(path, body, done) {
      return function (ev) {
        var btn = ev.currentTarget; busy(btn, true);
        call("POST", "/bookings/" + encodeURIComponent(b.id) + path, body).then(function () { say(done); load(); }, function (e) { busy(btn, false); status(msg, errText(e), true); });
      };
    }
    var actions = [];
    if (b.status === "pending") {
      actions.push(el("button", { class: "mini", type: "button", text: L("Bestätigen", "Confirm"), onclick: act("/confirm", {}, L("Termin bestätigt.", "Appointment confirmed.")) }));
      actions.push(el("button", { class: "mini", type: "button", text: L("Ablehnen", "Decline"), onclick: act("/decline", {}, L("Termin abgelehnt.", "Appointment declined.")) }));
    } else if (b.canCancel) {
      actions.push(el("button", { class: "mini", type: "button", text: L("Absagen", "Cancel"), onclick: function (ev) {
        if (!window.confirm(L("Termin wirklich absagen? Die Firma bekommt eine E-Mail.", "Cancel this appointment? The company gets an email."))) return;
        act("/cancel", {}, L("Termin abgesagt.", "Appointment cancelled."))(ev);
      } }));
    }
    return el("li", { class: "item" }, [
      el("div", { class: "item-top" }, [el("strong", { text: when(b.start) + " · " + (b.type && b.type.title || "") }),
        el("span", { class: "tag" + (b.status === "confirmed" ? " on" : ""), text: b.status === "pending" ? L("Wartet auf dich", "Waiting for you") : L("Bestätigt", "Confirmed") })]),
      el("span", { text: who + (b.guest && b.guest.email ? " · " + b.guest.email : "") + (b.phone ? " · " + b.phone : "") }),
      answers.length ? el("span", { class: "muted small", text: answers.join(" · ") }) : null,
      b.note ? el("span", { class: "muted small", text: b.note }) : null,
      actions.length ? el("div", { class: "actions" }, actions) : null,
      msg
    ]);
  }

  // ── Terminarten ────────────────────────────────────
  function typesCard() {
    var kids = [el("p", { class: "muted small", text: L("Was Firmen buchen können, z. B. „Erstgespräch, 30 Minuten“. Gibt es nur eine, öffnet sich auf /dienstleistungen gleich der Kalender.", "What companies can book, e.g. “First call, 30 minutes”. With just one, the calendar opens right away on the services page.") })];
    var shown = state.types.filter(function (t) { return t.active; });
    if (shown.length) kids.push(el("ul", { class: "list" }, shown.map(typeItem)));
    kids.push(el("button", { class: "mini", type: "button", text: L("+ Terminart anlegen", "+ Add a kind"), onclick: function (ev) { ev.currentTarget.replaceWith(typeForm(null)); } }));
    return card(L("Terminarten", "Kinds of appointment"), kids);
  }
  function typeItem(t) {
    var li = el("li", { class: "item" });
    var meta = [t.durationMin + " min", t.mode === "onsite" ? L("Vor Ort", "In person") : L("Online", "Online"), t.requiresApproval ? L("Bestätigst du selbst", "You confirm by hand") : null].filter(Boolean).join(" · ");
    li.appendChild(el("div", { class: "item-top" }, [el("strong", { text: t.title }), el("span", { class: "tag" + (t.publicLink ? " on" : ""), text: t.publicLink ? L("Öffentlich", "Public") : L("Nicht öffentlich", "Not public") })]));
    li.appendChild(el("span", { class: "muted small", text: meta }));
    if (t.publicUrl) li.appendChild(el("a", { class: "small", href: t.publicUrl, target: "_blank", rel: "noopener", text: t.publicUrl.replace(/^https?:\/\//, "") }));
    li.appendChild(el("div", { class: "actions" }, [el("button", { class: "mini", type: "button", text: L("Bearbeiten", "Edit"), onclick: function () { li.replaceWith(typeForm(t)); } })]));
    return li;
  }
  function typeForm(t) {
    var id = "tm-" + Math.random().toString(36).slice(2, 8);
    var msg = el("p", { class: "saved", role: "status" });
    function field(label, input, opt) { input.id = id + label.length; return el("div", { class: "field" }, [el("label", { for: input.id }, [label, opt ? el("span", { class: "opt", text: " " + opt }) : null]), input]); }
    var title = el("input", { maxlength: "80", value: t ? t.title : L("Erstgespräch", "First call"), required: true });
    var desc = el("textarea", { maxlength: "1000", rows: "3" }); desc.value = t ? t.description || "" : "";
    var dur = el("select", {}, DURATIONS.map(function (d) { return el("option", { value: String(d), selected: (t ? t.durationMin : 30) === d, text: d + " " + L("Minuten", "minutes") }); }));
    var mode = el("select", {}, [el("option", { value: "online", selected: !t || t.mode === "online", text: L("Online (Videocall)", "Online (video call)") }), el("option", { value: "onsite", selected: t && t.mode === "onsite", text: L("Vor Ort", "In person") })]);
    var url = el("input", { type: "url", maxlength: "500", placeholder: "https://meet.google.com/…", value: t ? t.meetingUrl || "" : "" });
    var place = el("input", { maxlength: "200", value: t ? t.location || "" : "" });
    var approve = el("input", { type: "checkbox", checked: t ? t.requiresApproval : false });
    var pub = el("input", { type: "checkbox", checked: t ? t.publicLink : true });
    var save = el("button", { class: "btn primary", type: "submit", text: t ? L("Speichern", "Save") : L("Anlegen", "Add") });
    var form = el("form", { class: "item", novalidate: true }, [
      el("h3", { text: t ? L("Terminart bearbeiten", "Edit kind") : L("Neue Terminart", "New kind") }),
      field(L("Titel", "Title"), title),
      field(L("Beschreibung", "Description"), desc, L("(optional)", "(optional)")),
      el("div", { class: "grid2" }, [field(L("Dauer", "Length"), dur), field(L("Art", "Type"), mode)]),
      field(L("Link zum Videocall", "Video call link"), url, L("(optional, Gäste sehen ihn erst nach der Buchung)", "(optional, guests see it only once booked)")),
      field(L("Ort", "Place"), place, L("(optional)", "(optional)")),
      el("label", { class: "check" }, [approve, L("Ich bestätige jede Buchung selbst", "I confirm each booking myself")]),
      el("label", { class: "check" }, [pub, L("Auf /dienstleistungen und per Link buchbar", "Bookable on the services page and by link")]),
      el("div", { class: "actions" }, [save,
        t ? el("button", { class: "mini", type: "button", text: L("Löschen", "Delete"), onclick: function (ev) {
          if (!window.confirm(L("Terminart löschen? Schon gebuchte Termine bleiben.", "Delete this kind? Booked appointments stay."))) return;
          var btn = ev.currentTarget; busy(btn, true);
          call("DELETE", "/booking-types/" + encodeURIComponent(t.id)).then(function () { say(L("Gelöscht.", "Deleted.")); load(); }, function (e) { busy(btn, false); status(msg, errText(e), true); });
        } }) : null,
        el("button", { class: "mini", type: "button", text: L("Abbrechen", "Cancel"), onclick: function () { render(); } })]),
      msg
    ]);
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var body = {
        title: title.value.trim(), description: desc.value.trim() || null, durationMin: Number(dur.value), mode: mode.value,
        meetingUrl: url.value.trim() || null, location: place.value.trim() || null, requiresApproval: approve.checked, publicLink: pub.checked
      };
      if (!body.title) { status(msg, L("Gib der Terminart einen Titel.", "Give the kind a title."), true); title.focus(); return; }
      busy(save, true);
      (t ? call("PATCH", "/booking-types/" + encodeURIComponent(t.id), body) : call("POST", "/me/booking/types", body)).then(function () {
        say(L("Gespeichert.", "Saved.")); load();
      }, function (e) { busy(save, false); status(msg, errText(e), true); });
    });
    setTimeout(function () { title.focus(); }, 0);
    return form;
  }

  // ── Wochenzeiten ───────────────────────────────────
  function weekCard() {
    var weekly = state.settings.weekly.slice();
    var rows = el("div", { class: "week" });
    var msg = el("p", { class: "saved", role: "status" });
    function windowRow(w) {
      var from = el("input", { type: "time", step: "900", value: hhmm(w.startMin), "aria-label": L("Von", "From") });
      var to = el("input", { type: "time", step: "900", value: hhmm(w.endMin === 1440 ? 1439 : w.endMin), "aria-label": L("Bis", "To") });
      var row = el("div", { class: "win" }, [from, el("span", { text: "–" }), to,
        el("button", { class: "mini", type: "button", "aria-label": L("Zeitfenster entfernen", "Remove time window"), text: "×", onclick: function () { var box = row.parentNode; row.remove(); if (!box.children.length) box.closest(".tb-wrow").querySelector("input[type=checkbox]").checked = false; } })]);
      row._read = function () { return { startMin: minOf(from.value), endMin: minOf(to.value) }; };
      return row;
    }
    for (var d = 1; d <= 7; d++) (function (day) {
      var mine = weekly.filter(function (w) { return w.weekday === day; });
      var wins = el("div", { class: "wins" }, mine.map(windowRow));
      var on = el("input", { type: "checkbox", checked: mine.length > 0, onchange: function () {
        if (on.checked && !wins.children.length) wins.appendChild(windowRow({ startMin: 540, endMin: 1020 }));
        if (!on.checked) wins.textContent = "";
        add.hidden = !on.checked;
      } });
      var add = el("button", { class: "mini", type: "button", text: L("+ Zeitfenster", "+ Time window"), hidden: !mine.length, onclick: function () { wins.appendChild(windowRow({ startMin: 780, endMin: 1020 })); } });
      var row = el("div", { class: "wrow" }, [el("label", { class: "check" }, [on, weekdayName(day)]), el("div", {}, [wins, add])]);
      row._read = function () { return Array.prototype.map.call(wins.children, function (r) { var v = r._read(); v.weekday = day; return v; }); };
      rows.appendChild(row);
    })(d);
    var save = el("button", { class: "btn primary", type: "button", text: L("Zeiten speichern", "Save hours"), onclick: function () {
      var list = [];
      Array.prototype.forEach.call(rows.children, function (r) { list = list.concat(r._read()); });
      if (list.some(function (w) { return w.startMin === null || w.endMin === null || w.startMin >= w.endMin; })) { status(msg, L("Jedes Zeitfenster muss beginnen, bevor es endet.", "Each time window has to start before it ends."), true); return; }
      busy(save, true);
      call("PUT", "/me/booking/settings", { weekly: list }).then(function (r) { state.settings = r.settings; busy(save, false); status(msg, L("Gespeichert.", "Saved.")); }, function (e) { busy(save, false); status(msg, errText(e), true); });
    } });
    return card(L("Wann du Zeit hast", "When you're available"), [el("p", { class: "muted small", text: L("In diesen Zeitfenstern können Firmen buchen. Belegte Zeiten aus deinem Xyntal-Kalender bleiben frei.", "Companies can book within these windows. Busy times in your Xyntal calendar stay blocked.") }), rows, save, msg]);
  }

  // ── Regeln ─────────────────────────────────────────
  function rulesCard() {
    var s = state.settings;
    var msg = el("p", { class: "saved", role: "status" });
    function num(key, label, min, max, unit) {
      var input = el("input", { type: "number", inputmode: "numeric", min: String(min), max: String(max), step: "1", value: String(s[key]), id: "tm-" + key });
      input._key = key;
      return el("div", { class: "field" }, [el("label", { for: input.id }, [label, el("span", { class: "opt", text: " (" + unit + ")" })]), input]);
    }
    var tz = el("select", { id: "tm-tz" }, (ZONES.indexOf(s.timeZone) < 0 ? [s.timeZone] : []).concat(ZONES).map(function (z) { return el("option", { value: z, selected: z === s.timeZone, text: z.replace(/_/g, " ") }); }));
    var fields = [num("bufferMin", L("Pause zwischen Terminen", "Break between appointments"), 0, 120, L("Minuten", "minutes")),
      num("leadHours", L("Frühestens buchbar in", "Bookable at the earliest in"), 0, 168, L("Stunden", "hours")),
      num("maxPerDay", L("Höchstens pro Tag", "At most per day"), 1, 20, L("Termine", "appointments")),
      num("horizonDays", L("Buchbar im Voraus", "Bookable ahead"), 1, 90, L("Tage", "days")),
      num("cancelHours", L("Absagen bis", "Cancel up to"), 0, 168, L("Stunden vorher", "hours before"))];
    var save = el("button", { class: "btn primary", type: "button", text: L("Regeln speichern", "Save rules"), onclick: function () {
      var body = { timeZone: tz.value };
      var bad = false;
      root.querySelectorAll("#tm-rules input[type=number]").forEach(function (i) { var v = Number(i.value); if (!Number.isInteger(v) || v < Number(i.min) || v > Number(i.max)) bad = true; body[i._key] = v; });
      if (bad) { status(msg, L("Bitte nur ganze Zahlen im erlaubten Bereich.", "Whole numbers within the allowed range only."), true); return; }
      busy(save, true);
      call("PUT", "/me/booking/settings", body).then(function (r) { state.settings = r.settings; busy(save, false); status(msg, L("Gespeichert.", "Saved.")); }, function (e) { busy(save, false); status(msg, errText(e), true); });
    } });
    var c = card(L("Regeln", "Rules"), [el("div", { class: "field" }, [el("label", { for: "tm-tz", text: L("Zeitzone deiner Zeiten", "Time zone of your hours") }), tz]), el("div", { class: "grid2" }, fields), save, msg]);
    c.id = "tm-rules";
    return c;
  }

  // ── Freie Tage ─────────────────────────────────────
  function blockedCard() {
    var msg = el("p", { class: "saved", role: "status" });
    var date = el("input", { type: "date", min: todayIso(), id: "tm-day", "aria-label": L("Tag", "Day") });
    function put(days) {
      return call("PUT", "/me/booking/blocked-days", { days: days }).then(function (r) { state.blocked = r.blockedDays || days; render(); say(L("Gespeichert.", "Saved.")); }, function (e) { status(msg, errText(e), true); });
    }
    var chips = state.blocked.map(function (d) {
      return el("span", { class: "pill" }, [dayLabel(d), el("button", { class: "link", type: "button", "aria-label": L("Entfernen: ", "Remove: ") + dayLabel(d), text: "×", onclick: function () { put(state.blocked.filter(function (x) { return x !== d; })); } })]);
    });
    return card(L("Freie Tage", "Days off"), [
      el("p", { class: "muted small", text: L("An diesen Tagen kann niemand buchen, z. B. Urlaub oder Feiertage.", "Nobody can book on these days, e.g. vacation or holidays.") }),
      el("div", { class: "win" }, [date, el("button", { class: "mini", type: "button", text: L("Hinzufügen", "Add"), onclick: function () {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date.value)) { status(msg, L("Wähl einen Tag aus.", "Pick a day."), true); return; }
        if (state.blocked.indexOf(date.value) >= 0) return;
        put(state.blocked.concat([date.value]).sort());
      } })]),
      chips.length ? el("div", { class: "days" }, chips) : null,
      msg
    ]);
  }

  document.addEventListener("xyntal:lang", function () { location.reload(); });
  load();
})();
