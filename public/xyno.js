// Xyno, der Krake von Xyntal, begleitet durch die Website. Geladen von site-chat.js, das auch den Chat stellt.
// Er sitzt unten rechts, erklärt die Seite, führt auf Wunsch durch die Abschnitte und öffnet den Chat.
// Regeln: Er liegt in Ruhe nie über Text (sonst guckt er nur um die Ecke), schwimmt nur an freie Stellen und
// zeichnet nur, wenn man ihn sieht. Bilder: /assets/img/xyno (Quelle: tools/maskottchen).
(() => {
  if (window.XyntalXyno) return;
  const chat = window.XyntalChat;
  if (!chat) return;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const en = () => window.XyntalI18n?.get?.() === "en";
  const T = (p) => (Array.isArray(p) ? p[en() ? 1 : 0] : p);
  const merke = (k, v) => { try { v === undefined || localStorage.setItem(k, v); return localStorage.getItem(k); } catch { return null; } };
  const kurz = (k, v) => { try { v === undefined || sessionStorage.setItem(k, v); return sessionStorage.getItem(k); } catch { return null; } };

  // ---- Was er zu den Seiten sagt: [Deutsch, Englisch]. rund = Stationen des Rundgangs [Stelle, Text].
  const SEITEN = {
    "": { t: ["Hallo, ich bin Xyno. Soll ich dir zeigen, wie Xyntal funktioniert?", "Hi, I’m Xyno. Shall I show you how Xyntal works?"], rund: [
      ["#leute-title", ["Hier siehst du, wie Xyntal zwei Leute vergleicht: in zehn Bereichen. Tipp mal auf eine Blase.", "This is how Xyntal compares two people: across ten areas. Tap a bubble."]],
      ["#projekt-title", ["So arbeitet ihr zusammen: Jede Aufgabe hat eine Person und einen Termin. Mach ruhig ein X dran.", "This is how you work together: every task has a person and a date. Go on, put an X on one."]],
      ["#app-title", ["Durch das Fenster siehst du die echte App. Unten schaltest du zwischen den Bereichen um.", "Through the window you see the real app. Switch between its parts at the bottom."]],
      ["#ab-title", ["Abzeichen kann man nicht kaufen. Sie entstehen aus dem, was jemand wirklich erledigt hat.", "Badges can’t be bought. They come from what someone actually got done."]],
      ["#mehr-title", ["Und hier liegt, was sonst noch dazugehört. Mich und Lutz findest du da auch.", "And here’s everything else that comes with it. Lutz and I are in there too."]],
      ["#end-title", ["Das war’s schon. Ein Konto kostet nichts. Und wenn du Fragen hast: Ich bin unten rechts.", "That’s it. An account costs nothing. And if you have questions, I’m in the bottom right."]]] },
    preise: { t: ["Free kostet nichts, dauerhaft. Soll ich dir die Tarife zeigen?", "Free costs nothing, for good. Shall I show you the plans?"], rund: [
      ["#tarife-title", ["Hier stehen alle Tarife. Oben schaltest du zwischen Monat und Jahr um.", "All the plans are here. Switch between monthly and yearly at the top."]],
      ["#sparen-title", ["Kreuz an, welche Apps ihr heute bezahlt. Dann siehst du, was übrig bleibt.", "Tick the apps you pay for today. Then you’ll see what’s left over."]],
      ["#guthaben-title", ["KI-Guthaben wird nie automatisch abgebucht, und aufgeladenes verfällt nicht.", "AI credit is never charged automatically, and what you top up doesn’t expire."]]] },
    matching: { t: ["Hier steht die ganze Rechnung hinter der Prozentzahl. Soll ich sie dir kurz zeigen?", "This is the full maths behind the percentage. Want the short version?"], rund: [
      ["#formel", ["Am Ende steht eine Zahl von 0 bis 100. Gleiche Angaben ergeben immer dieselbe Zahl.", "It ends in a number from 0 to 100. The same details always give the same number."]],
      ["#bereiche", ["Das sind die zehn Bereiche. Unter jedem Vorschlag siehst du sie einzeln.", "These are the ten areas. You see each of them under every suggestion."]],
      ["#nie", ["Das hier ist mir wichtig: Tarif, Aussehen und Herkunft zählen nie.", "This one matters to me: plan, looks and origin never count."]],
      ["#besser", ["Und so bekommst du bessere Vorschläge.", "And this is how you get better suggestions."]]] },
    xchange: { t: ["Hier ist Lutz zu Hause, unser Otter. Soll ich dir Xchange zeigen?", "This is home to Lutz, our otter. Shall I show you Xchange?"], rund: [
      ["#xc-value", ["Darum bleiben Leute hier: Feedback mit Begründung und Team-Suche ohne Rätselraten.", "This is why people stay: feedback with reasons, and finding a team without guesswork."]],
      ["#xc-link", ["Einmal Discord verknüpfen, dann schaltet dich der Bot frei. Ein Free-Konto reicht.", "Link your Discord once and the bot lets you in. A free account is enough."]],
      ["#xc-rules", ["Die Regeln sind kurz. Lies sie trotzdem.", "The rules are short. Read them anyway."]],
      ["#xc-join", ["Und so kommst du rein, in drei Schritten.", "And this is how you get in, in three steps."]]] },
    unternehmen: { t: ["Ein fester Preis für die ganze Firma statt pro Kopf. Soll ich dir zeigen, wie das geht?", "One fixed price for the whole company instead of per head. Shall I show you how it works?"], rund: [
      ["#rechner-title", ["Hier rechnest du aus, was ihr spart. Zwei Angaben genügen.", "Work out what you’d save here. Two details are enough."]],
      ["#sicherheit-title", ["Hier steht alles zur Sicherheit.", "Everything about security is here."]],
      ["#test-title", ["Ihr könnt 60 Tage testen, ohne Zahlungsdaten. Danach wird nichts gelöscht.", "You can test for 60 days without payment details. Nothing gets deleted afterwards."]],
      ["#anfrage-title", ["Hier schreibt ihr direkt an uns.", "Write to us directly here."]]] },
    unterstuetzen: { t: ["Schön, dass du hier bist. Soll ich dir zeigen, wofür das Geld gebraucht wird?", "Good to see you here. Shall I show you what the money is for?"], rund: [
      ["#wofuer-title", ["Server, KI, die Handy-App und Kleinkram. Mehr ist es nicht.", "Servers, AI, the phone app and odds and ends. That’s all."]],
      ["#ohne-title", ["Du kannst auch ohne Geld helfen. Das hier zählt genauso.", "You can help without money too. This counts just as much."]]] },
    mitglieder: { t: ["Such nach einem Skill oder einem Namen. Gefällt dir jemand, schreib einfach.", "Search for a skill or a name. If someone sounds right, just write to them."] },
    community: { t: ["Hier liest du, was es Neues gibt, vom Team und von Mitgliedern.", "Read what’s new here, from the team and from members."] },
    demo: { t: ["Klick dich ruhig durch. Das sind Beispieldaten, du kannst nichts kaputt machen.", "Click around. It’s sample data, you can’t break anything."] },
    store: { t: ["Hier ziehst du deine Xyntal-Karte um. Ich bleib lieber bei meinen Hüten.", "This is where your Xyntal card gets dressed. I’ll stick to my hats."] },
    blog: { t: ["19 kurze Anleitungen. Suchst du etwas Bestimmtes, frag mich.", "19 short guides. Looking for something specific? Ask me."] },
    arbeitsstil: { t: ["Der Test macht deine Vorschläge besser. Es gibt keine falschen Antworten.", "This test improves your suggestions. There are no wrong answers."] },
    kooperationen: { t: ["Du hast ein Angebot für unsere Mitglieder? Hier steht, wie das geht.", "Got an offer for our members? Here’s how it works."] },
    "ueber-uns": { t: ["Hier steht, warum es Xyntal gibt. Ich komm auch noch vor, irgendwann.", "This is why Xyntal exists. I’ll be in it too, one day."] },
    "claude-verbinden": { t: ["Hier verbindest du Claude mit Xyntal. Klemmt etwas, frag mich.", "Connect Claude to Xyntal here. If you get stuck, ask me."] },
    maskottchen: { t: ["Oh, das bin ja ich. Zieh mir was an, das behalte ich dann überall.", "Oh, that’s me. Pick an outfit and I’ll wear it everywhere."] },
    login: { t: ["Klappt die Anmeldung nicht? Frag mich.", "Trouble signing in? Ask me."], still: true }
  };
  const SONST = { t: ["Brauchst du Hilfe auf dieser Seite?", "Need a hand with this page?"], still: true };
  const seite = () => {
    const l = document.querySelector('link[rel="alternate"][hreflang="de"]'); let p = location.pathname;
    try { if (l) p = new URL(l.href).pathname; } catch { /* eigene Adresse */ }
    return p.replace(/\.html$/, "").replace(/^\/+|\/+$/g, "").replace(/^index$/, "");
  };
  const S = SEITEN[seite()] || SONST;

  // ---- Kleidung: eigene Wahl, sonst nach Datum
  const KLEIDER = ["pur", "strasse", "silvester", "nord", "bau"];
  const heute = () => { const d = new Date(), m = d.getMonth(), t = d.getDate(); return (m === 11 && t >= 30) || (m === 0 && t === 1) ? "silvester" : m === 11 || m < 2 ? "nord" : "pur"; };
  let kleid = KLEIDER.includes(merke("xyno-kleid")) ? merke("xyno-kleid") : heute();

  // ---- Bühne
  const css = document.createElement("link"); css.rel = "stylesheet"; css.href = "/xyno.css?v=1"; document.head.append(css);
  const el = document.createElement("div");
  el.className = "xy"; el.setAttribute("data-no-i18n", ""); el.hidden = true;
  el.innerHTML = '<div class="xy-blase" role="status" hidden><button type="button" class="xy-zu"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg></button><p></p><div class="xy-wahl"></div></div><button type="button" class="xy-fig" aria-expanded="false"><canvas width="256" height="256" aria-hidden="true"></canvas></button>';
  document.body.append(el);
  const fig = el.querySelector(".xy-fig"), blase = el.querySelector(".xy-blase"), cv = el.querySelector("canvas"), cx = cv.getContext("2d");
  const N = { jonglage: 24 }, n = (tun) => N[tun] || 16, TAKT = 1000 / 14;
  const bilder = {};
  const lade = (tun) => new Promise((ok) => {
    const k = tun + "-" + kleid; let b = bilder[k];
    if (!b) { b = bilder[k] = new Image(); b.decoding = "async"; b.src = `/assets/img/xyno/${k}.webp?v=1`; }
    if (b.complete && b.naturalWidth) ok(b); else { b.addEventListener("load", () => ok(b), { once: true }); b.addEventListener("error", () => ok(null), { once: true }); }
  });
  let tun = "", bild = null, spiegel = false, von = 0, alt = -1, ende = null;
  async function spiele(neu, runden = 0) {
    const b = await lade(neu); if (!b) return;
    return new Promise((ok) => { ende?.(); tun = neu; bild = b; von = performance.now(); alt = -1; ende = runden && !calm ? () => { ende = null; ok(); } : null; rundenZiel = runden; if (!ende) ok(); male(0); los(); });
  }
  let rundenZiel = 0;
  function male(i) {
    if (!bild) return; alt = i;
    const g = bild.naturalWidth / 4; cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, 256, 256);
    if (spiegel) cx.setTransform(-1, 0, 0, 1, 256, 0);
    cx.drawImage(bild, i % 4 * g, Math.floor(i / 4) * g, g, g, 0, 0, 256, 256);
  }

  // ---- Ort und Bewegung. x und y sind die Mitte der Figur im Fenster.
  let G = 132, x = 0, y = 0, k = 1, weg = null, raf = 0, fort = false;
  const breit = () => document.documentElement.clientWidth, hoch = () => window.innerHeight;
  const klein = () => breit() <= 700;
  const heim = () => ({ x: breit() - G * .46 - 4, y: hoch() - G * .44 });
  function setze() { fig.style.transform = `translate3d(${(x - G / 2).toFixed(1)}px,${(y - G / 2).toFixed(1)}px,0) scale(${k.toFixed(3)})`; blase.hidden || legeBlase(); }
  function los() { if (!raf && !document.hidden && !el.hidden) raf = requestAnimationFrame(schritt); }
  let ruhe = 0;
  function schritt(t) {
    raf = 0;
    if (weg) {
      const u = Math.min(1, (t - weg.von) / weg.dauer), e = u < .5 ? 2 * u * u : 1 - (2 - 2 * u) ** 2 / 2, m = 1 - e;
      x = m * m * weg.a.x + 2 * m * e * weg.c.x + e * e * weg.b.x; y = m * m * weg.a.y + 2 * m * e * weg.c.y + e * e * weg.b.y; k = weg.k0 + (weg.k1 - weg.k0) * e; setze();
      if (u >= 1) { const f = weg.fertig; weg = null; f(); }
    }
    if (bild && !calm) {
      const lauf = Math.floor((t - von) / TAKT), i = Math.max(0, lauf) % n(tun);
      if (i !== alt) male(i);
      if (ende && lauf >= n(tun) * rundenZiel) ende();
    }
    if (weg) raf = requestAnimationFrame(schritt);
    else if (!calm) { clearTimeout(ruhe); ruhe = setTimeout(los, TAKT); } // in Ruhe reichen 14 Bilder pro Sekunde
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) los(); });
  let lauf = 0;
  async function schwimm(ziel, groesse = 1) {
    const ich = ++lauf, d = Math.hypot(ziel.x - x, ziel.y - y);
    if (calm || d < 30) { weg = null; x = ziel.x; y = ziel.y; k = groesse; setze(); return true; }
    const b = await lade("schwimmt"); if (ich !== lauf) return false;
    if (b) { spiegel = ziel.x > x; spiele("schwimmt"); }
    fig.classList.add("is-weg");
    const a = { x, y }, q = Math.min(120, d * .25);
    await new Promise((ok) => { weg?.fertig(); weg = { a, b: ziel, c: { x: (a.x + ziel.x) / 2, y: (a.y + ziel.y) / 2 - q }, von: performance.now(), dauer: Math.min(2600, 700 + d * 1.7), k0: k, k1: groesse, fertig: ok }; los(); });
    if (ich !== lauf) return false;
    spiegel = false; fig.classList.remove("is-weg");
    return true;
  }

  // ---- Freie Stellen: Liegt im Rechteck Text, ein Bild oder etwas zum Klicken?
  const TEXT = /^(A|BUTTON|INPUT|TEXTAREA|SELECT|IMG|VIDEO|IFRAME|LABEL|TEXT|TSPAN|TEXTPATH)$/i;
  const strich = document.createRange();
  function belegt(px, py) {
    const e = document.elementsFromPoint(px, py).find((o) => !el.contains(o) && !chat.root.contains(o));
    if (!e) return false;
    if (TEXT.test(e.tagName) || e.closest("a,button,label")) return true;
    for (const c of e.childNodes) {
      if (c.nodeType !== 3 || !c.data.trim()) continue;
      strich.selectNodeContents(c);
      for (const r of strich.getClientRects()) if (px > r.left - 14 && px < r.right + 14 && py > r.top - 10 && py < r.bottom + 10) return true;
    }
    return false;
  }
  function frei(l, o, r, u) {
    if (l < 0 || o < 0 || r > breit() || u > hoch() + 2) return false;
    const sx = Math.max(2, Math.ceil((r - l) / 36)), sy = Math.max(2, Math.ceil((u - o) / 22));
    for (let i = 0; i <= sx; i++) for (let j = 0; j <= sy; j++) if (belegt(l + (r - l) * i / sx, Math.min(hoch() - 1, o + (u - o) * j / sy))) return false;
    return true;
  }
  const freiUm = (p, q = .40) => frei(p.x - G * q, p.y - G * q, p.x + G * q, p.y + G * q);
  // Zu Hause: steht dort Text, guckt er nur kleiner um die Ecke
  function platz() {
    const h = heim();
    if (freiUm(h, .36)) return { p: h, k: 1 };
    return { p: { x: breit() - G * .16, y: hoch() - G * .36 }, k: .8 };
  }
  async function nachHause() {
    fort = false; const z = platz();
    if (!await schwimm(z.p, z.k)) return;
    if (!chat.isOpen()) spiele("ruhe");
  }

  // ---- Sprechblase
  let blaseWeg = 0, seiteB = "links";
  const orte4 = () => {
    const w = blase.offsetWidth, h = blase.offsetHeight, s = G * .34 * k, o = y - h * .5 - G * .18, q = Math.min(breit() - w - 12, Math.max(12, x - w * .8));
    return { links: [x - s - w, o], rechts: [x + s, o], oben: [q, y - G * .46 * k - h - 6], unten: [q, y + G * .46 * k] };
  };
  function legeBlase() {
    const [l, o] = orte4()[seiteB], w = blase.offsetWidth, h = blase.offsetHeight;
    blase.style.left = Math.round(Math.max(12, Math.min(breit() - w - 12, l))) + "px"; blase.style.top = Math.round(Math.max(12, Math.min(hoch() - h - 12, o))) + "px";
  }
  // Die Seite mit am wenigsten Text darunter gewinnt
  function waehleSeite() {
    const w = blase.offsetWidth, h = blase.offsetHeight; let best = 9;
    for (const [s, [l, o]] of Object.entries(orte4())) {
      if (l < 12 || l + w > breit() - 12 || o < 76 || o + h > hoch() - 4) continue;
      let z = 0; for (let a = 0; a <= 8; a++) for (let b = 0; b <= 5; b++) if (belegt(l + w * a / 8, o + h * b / 5)) z++;
      if (z / 54 < best - .02) { best = z / 54; seiteB = s; }
    }
    if (best === 9) seiteB = klein() ? "oben" : "links";
    if ((seiteB === "rechts") !== spiegel) { spiegel = !spiegel; male(Math.max(0, alt)); }
  }
  function sag(text, wahl = [], dauer = 0) {
    clearTimeout(blaseWeg);
    blase.querySelector("p").textContent = T(text);
    const w = blase.querySelector(".xy-wahl"); w.replaceChildren(...wahl.map(([t, f]) => { const b = document.createElement("button"); b.type = "button"; b.textContent = T(t); b.addEventListener("click", f); return b; }));
    w.hidden = !wahl.length; blase.hidden = false; waehleSeite(); fig.setAttribute("aria-expanded", "true"); legeBlase();
    if (dauer) { const zu = () => { if (blase.matches(":hover, :focus-within")) blaseWeg = setTimeout(zu, 2500); else schweig(); }; blaseWeg = setTimeout(zu, dauer); }
  }
  function schweig() { clearTimeout(blaseWeg); if (blase.hidden) return; blase.hidden = true; spiegel = false; fig.setAttribute("aria-expanded", "false"); if (tun === "zeigt" || tun === "gruss") spiele("ruhe"); }
  const fragen = () => { rund = -1; schweig(); chat.open(); };
  // Ein Ticket fürs Team, das auch auf dem Discord Xchange ankommt (site-chat.js)
  const teamFragen = () => { rund = -1; schweig(); chat.ticket(); };
  const umziehen = async () => {
    kleid = KLEIDER[(KLEIDER.indexOf(kleid) + 1) % KLEIDER.length]; merke("xyno-kleid", kleid);
    await spiele("twist", 1); spiele("ruhe");
  };
  function menue(auto) {
    const w = [];
    if (S.rund) w.push([["Zeig’s mir", "Show me"], () => rundgang(0)]);
    w.push([["Frag mich was", "Ask me something"], fragen]);
    if (!auto) w.push([["Sag dem Team Bescheid", "Tell the team"], teamFragen]);
    if (!auto) w.push([["Zieh dich um", "Change outfit"], umziehen]);
    spiele("zeigt"); sag(S.t, w, auto ? 9000 : 0);
  }

  // ---- Rundgang: scrollt zum Abschnitt und schwimmt an eine freie Stelle daneben
  let rund = -1;
  const warte = (ms) => new Promise((r) => setTimeout(r, ms));
  async function rundgang(i) {
    const st = S.rund.filter(([s]) => document.querySelector(s));
    schweig(); rund = i;
    if (i >= st.length || i < 0) { rund = -1; return nachHause(); }
    const z = document.querySelector(st[i][0]), oben = Math.min(170, hoch() * .2), ziel = z.getBoundingClientRect().top + scrollY - oben;
    if (window.__lenis && !calm) window.__lenis.scrollTo(ziel, { duration: 1.1 }); else window.scrollTo({ top: ziel, behavior: calm ? "auto" : "smooth" });
    await warte(calm ? 80 : 1250); if (rund !== i) return;
    const r = z.getBoundingClientRect(); strich.selectNodeContents(z); const tr = strich.getBoundingClientRect();
    const orte = [{ x: tr.right + G * .75, y: r.top + r.height / 2 }, { x: tr.right + G * 2.6, y: r.top + G * .3 }, { x: tr.left - G * .6, y: r.top + r.height / 2 }, { x: breit() - G * .6, y: r.top + r.height / 2 }];
    // Am liebsten dort, wo auch die Sprechblase daneben nichts verdeckt
    for (let oy = 150; oy < hoch() - G * .5; oy += 90) for (let ox = G * .6; ox < breit() - G * .5; ox += 120) orte.push({ x: ox, y: oy });
    const nah = (o) => Math.hypot(o.x - tr.right, o.y - r.top - r.height / 2);
    const da = klein() ? [] : orte.filter((o) => freiUm(o)).sort((a, b) => nah(a) - nah(b));
    const p = da.find((o) => { const oben = o.y - 85 - G * .18; return oben > 76 && (frei(o.x + G * .34, oben, o.x + G * .34 + 306, oben + 170) || frei(o.x - G * .34 - 306, oben, o.x - G * .34, oben + 170)); }) || da[0];
    if (p) { fort = true; if (!await schwimm(p)) return; } else { const h = platz(); if (!await schwimm(h.p, h.k)) return; }
    if (rund !== i) return;
    spiele("zeigt");
    const letzte = i === st.length - 1;
    sag(st[i][1], letzte ? [[["Fertig", "Done"], () => rundgang(-1)], [["Frag mich was", "Ask me something"], fragen]] : [[["Weiter", "Next"], () => rundgang(i + 1)], [["Reicht", "That’s enough"], () => rundgang(-1)]]);
  }

  // ---- Ab und zu schwimmt er von selbst eine Runde, nur am Computer und nur an eine freie Stelle
  let zuletzt = Date.now(), naechste = Date.now() + 35000;
  const stoer = () => { zuletzt = Date.now(); };
  addEventListener("pointermove", stoer, { passive: true }); addEventListener("keydown", stoer);
  async function ausflug() {
    if (calm || klein() || document.hidden || fort || weg || rund >= 0 || !blase.hidden || chat.isOpen() || Date.now() < naechste || Date.now() - zuletzt < 3500 || document.querySelector("dialog[open]")) return;
    naechste = Date.now() + 60000 + Math.random() * 60000;
    const orte = []; for (let i = 0; i < 14; i++) orte.push({ x: G * .6 + Math.random() * (breit() - G * 1.2), y: 90 + G * .5 + Math.random() * (hoch() - 90 - G * 1.1) });
    const p = orte.find((o) => Math.hypot(o.x - x, o.y - y) > 260 && freiUm(o, .5)); if (!p) { naechste = Date.now() + 15000; return; }
    fort = true; if (!await schwimm(p)) return;
    await spiele(["welle", "twist", "jonglage"][Math.floor(Math.random() * 3)], 2);
    if (fort && rund < 0) nachHause();
  }
  setInterval(ausflug, 3000);
  let scrollT = 0;
  addEventListener("scroll", () => {
    zuletzt = Date.now();
    if (el.hidden) return;
    if (rund >= 0) return;
    if (fort) { ende = null; nachHause(); } // nie über den Text halten, der gerade darunter läuft
    clearTimeout(scrollT); scrollT = setTimeout(function nach() {
      if (weg) { scrollT = setTimeout(nach, 300); return; } if (!fort && !weg && rund < 0 && !chat.isOpen()) { if (!blase.hidden && kurz("xyno-auto")) schweig(); setzeHeim(); } }, 220);
  }, { passive: true });
  function setzeHeim() { const z = platz(); if (Math.abs(z.p.x - x) < 1 && Math.abs(z.p.y - y) < 1) return; fig.classList.add("is-sanft"); x = z.p.x; y = z.p.y; k = z.k; setze(); setTimeout(() => fig.classList.remove("is-sanft"), 350); }
  function masse() { G = klein() ? 100 : 132; fig.style.width = fig.style.height = G + "px"; }
  addEventListener("resize", () => { masse(); weg = null; lauf++; fort = false; rund = -1; schweig(); if (chat.isOpen()) nebenChat(); else { const z = platz(); x = z.p.x; y = z.p.y; k = z.k; setze(); spiele("ruhe"); } });

  // ---- Chat: Am Computer steht er neben dem Fenster und jongliert, während er nachdenkt
  function nebenChat() {
    const r = chat.root.querySelector(".sc-panel").getBoundingClientRect();
    el.classList.toggle("is-chat", r.left < G); if (r.left < G) return;
    schwimm({ x: r.left - G * .42, y: hoch() - G * .44 }).then((da) => { if (da) spiele(chat.busy() ? "jonglage" : "ruhe"); });
  }
  chat.on((was) => {
    if (was === "antwort" && !chat.isOpen()) { rund = -1; spiele("gruss", 2); sag(["Das Team hat dir geantwortet.", "The team has replied to you."], [[["Lesen", "Read"], teamFragen]]); return; }
    if (was === "open") { rund = -1; fort = false; schweig(); nebenChat(); }
    if (was === "close") { el.classList.remove("is-chat"); nachHause(); fig.focus({ preventScroll: true }); }
    if (chat.isOpen() && !weg) { if (was === "busy") spiele("jonglage"); if (was === "done") spiele("welle", 1).then(() => { if (!weg) spiele("ruhe"); }); }
  });

  fig.addEventListener("click", () => { if (weg) return; if (chat.isOpen()) { umziehen(); return; } if (rund >= 0) { rundgang(-1); return; } if (blase.hidden) menue(false); else schweig(); });
  blase.querySelector(".xy-zu").addEventListener("click", () => { kurz("xyno-still", "1"); if (rund >= 0) rundgang(-1); else schweig(); fig.focus({ preventScroll: true }); });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !blase.hidden) { if (rund >= 0) rundgang(-1); else schweig(); } });
  const schilder = () => { fig.setAttribute("aria-label", T(["Xyno, dein Helfer auf Xyntal", "Xyno, your helper on Xyntal"])); blase.querySelector(".xy-zu").setAttribute("aria-label", T(["Schließen", "Close"])); };
  document.addEventListener("xyntal:lang", () => { schilder(); if (rund >= 0) rundgang(-1); else schweig(); });
  document.addEventListener("xyno:kleid", (e) => { if (KLEIDER.includes(e.detail)) { kleid = e.detail; merke("xyno-kleid", kleid); if (!weg) spiele("ruhe"); } });

  // ---- Auftritt: Beim ersten Mal schwimmt er herein und stellt sich vor. Danach ist er einfach da.
  async function auftritt() {
    masse(); schilder();
    if (!await lade("ruhe")) return; // ohne Bilder bleibt der bisherige Knopf
    chat.root.classList.add("has-xyno"); el.hidden = false;
    const neu = !kurz("xyno-da"), z = platz(); kurz("xyno-da", "1");
    if (neu && !calm && !chat.isOpen()) { x = klein() ? breit() + G : breit() * .62; y = hoch() + G; k = z.k; setze(); if (await schwimm(z.p, z.k)) await spiele("gruss", 2); if (!weg && !chat.isOpen()) spiele("ruhe"); }
    else { x = z.p.x; y = z.p.y; k = z.k; setze(); spiele("ruhe"); if (chat.isOpen()) nebenChat(); }
    if (S.still || kurz("xyno-still") || kurz("xyno-gesagt-" + seite())) return;
    // Von selbst spricht er nur, wo er nichts verdeckt. Nur die erste Begrüßung am Computer kommt immer.
    for (let i = 0; i < 20; i++) {
      await warte(i ? 3000 : neu ? 300 : 2200);
      if (weg || fort || rund >= 0 || !blase.hidden || chat.isOpen() || document.hidden || kurz("xyno-still")) { if (!blase.hidden || chat.isOpen()) return; continue; }
      const b = 306, h = 130, l = x - G * .34 - b, o = Math.max(12, Math.min(hoch() - h - 12, y - h * .5 - G * .18));
      if (!(neu && !klein() && !i) && !(!klein() && frei(l, o, l + b, o + h)) && !(klein() && frei(12, y - G * .46 - h, 12 + b, y - G * .46))) continue;
      kurz("xyno-gesagt-" + seite(), "1"); kurz("xyno-auto", "1"); menue(true); return;
    }
  }
  window.XyntalXyno = { schwimm, rundgang, spiele, frei: freiUm };
  auftritt();
})();
