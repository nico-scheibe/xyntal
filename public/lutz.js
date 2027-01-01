// Lutz, der Otter von Xyntal, hilft auf der Website. Geladen von site-chat.js, das auch den Chat stellt.
// Er ist ein ruhiger runder Knopf unten rechts: erklärt auf Klick die Seite, führt durch die Abschnitte und öffnet den Chat.
// Regel (nico, 01.01.2027): professionell. Er bewegt sich nicht und meldet sich nicht von selbst, außer das Team hat geantwortet.
(() => {
  if (window.XyntalLutz) return;
  const chat = window.XyntalChat;
  if (!chat) return;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const en = () => window.XyntalI18n?.get?.() === "en";
  const T = (p) => (Array.isArray(p) ? p[en() ? 1 : 0] : p);

  // ---- Was er zu den Seiten sagt: [Deutsch, Englisch]. rund = Stationen des Rundgangs [Stelle, Text].
  const SEITEN = {
    "": { t: ["Hallo, ich bin Lutz. Soll ich dir zeigen, wie Xyntal funktioniert?", "Hi, I’m Lutz. Shall I show you how Xyntal works?"], rund: [
      ["#app-title", ["Das ist die echte App. Unter dem Fenster schaltest du zwischen den Bereichen um.", "This is the real app. Switch between its parts below the window."]],
      ["#leute-title", ["Hier siehst du, wie Xyntal zwei Leute vergleicht: in zehn Bereichen. Wähl eine Person aus.", "This is how Xyntal compares two people: across ten areas. Pick a person."]],
      ["#projekt-title", ["So arbeitet ihr zusammen: Jede Aufgabe hat eine Person und einen Termin.", "This is how you work together: every task has a person and a date."]],
      ["#ab-title", ["Abzeichen kann man nicht kaufen. Sie entstehen aus dem, was jemand wirklich erledigt hat.", "Badges can’t be bought. They come from what someone actually got done."]],
      ["#end-title", ["Ein Konto kostet nichts. Und wenn du Fragen hast: Ich bin unten rechts.", "An account costs nothing. And if you have questions, I’m in the bottom right."]]] },
    preise: { t: ["Free kostet nichts, dauerhaft. Soll ich dir die Tarife zeigen?", "Free costs nothing, for good. Shall I show you the plans?"], rund: [
      ["#tarife-title", ["Hier stehen alle Tarife. Oben schaltest du zwischen Monat und Jahr um.", "All the plans are here. Switch between monthly and yearly at the top."]],
      ["#sparen-title", ["Kreuz an, welche Apps ihr heute bezahlt. Dann siehst du, was übrig bleibt.", "Tick the apps you pay for today. Then you’ll see what’s left over."]],
      ["#guthaben-title", ["KI-Guthaben wird nie automatisch abgebucht, und aufgeladenes verfällt nicht.", "AI credit is never charged automatically, and what you top up doesn’t expire."]]] },
    matching: { t: ["Hier steht die ganze Rechnung hinter der Prozentzahl. Soll ich sie dir kurz zeigen?", "This is the full maths behind the percentage. Want the short version?"], rund: [
      ["#formel", ["Am Ende steht eine Zahl von 0 bis 100. Gleiche Angaben ergeben immer dieselbe Zahl.", "It ends in a number from 0 to 100. The same details always give the same number."]],
      ["#bereiche", ["Das sind die zehn Bereiche. Unter jedem Vorschlag siehst du sie einzeln.", "These are the ten areas. You see each of them under every suggestion."]],
      ["#nie", ["Das hier ist mir wichtig: Tarif, Aussehen und Herkunft zählen nie.", "This one matters to me: plan, looks and origin never count."]],
      ["#besser", ["Und so bekommst du bessere Vorschläge.", "And this is how you get better suggestions."]]] },
    xchange: { t: ["Auf Xchange bin ich auch unterwegs. Soll ich es dir zeigen?", "I hang out on Xchange too. Shall I show you Xchange?"], rund: [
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
    store: { t: ["Hier ziehst du deine Xyntal-Karte um. Fragen dazu? Frag mich.", "This is where your Xyntal card gets dressed. Questions? Ask me."] },
    blog: { t: ["19 kurze Anleitungen. Suchst du etwas Bestimmtes, frag mich.", "19 short guides. Looking for something specific? Ask me."] },
    arbeitsstil: { t: ["Der Test macht deine Vorschläge besser. Es gibt keine falschen Antworten.", "This test improves your suggestions. There are no wrong answers."] },
    kooperationen: { t: ["Du hast ein Angebot für unsere Mitglieder? Hier steht, wie das geht.", "Got an offer for our members? Here’s how it works."] },
    "ueber-uns": { t: ["Hier steht, warum es Xyntal gibt. Ich komm auch noch vor, irgendwann.", "This is why Xyntal exists. I’ll be in it too, one day."] },
    "claude-verbinden": { t: ["Hier verbindest du Claude mit Xyntal. Klemmt etwas, frag mich.", "Connect Claude to Xyntal here. If you get stuck, ask me."] },
    maskottchen: { t: ["Oh, das bin ja ich. Lass mich ruhig mal tanzen.", "Oh, that’s me. Go on, make me dance."] },
    login: { t: ["Klappt die Anmeldung nicht? Frag mich.", "Trouble signing in? Ask me."], still: true }
  };
  const SONST = { t: ["Brauchst du Hilfe auf dieser Seite?", "Need a hand with this page?"], still: true };
  const seite = () => {
    const l = document.querySelector('link[rel="alternate"][hreflang="de"]'); let p = location.pathname;
    try { if (l) p = new URL(l.href).pathname; } catch { /* eigene Adresse */ }
    return p.replace(/\.html$/, "").replace(/^\/+|\/+$/g, "").replace(/^index$/, "");
  };
  const S = SEITEN[seite()] || SONST;

  // ---- Knopf und Sprechblase
  const css = document.createElement("link"); css.rel = "stylesheet"; css.href = "/lutz.css?v=2"; document.head.append(css);
  const el = document.createElement("div");
  el.className = "xy"; el.setAttribute("data-no-i18n", "");
  el.innerHTML = '<div class="xy-blase" role="status" hidden><button type="button" class="xy-zu"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg></button><p></p><div class="xy-wahl"></div></div><button type="button" class="xy-fig" aria-expanded="false"><img src="/assets/img/maskottchen/l-kopf.webp?v=1" alt="" width="56" height="56" decoding="async"></button>';
  const fig = el.querySelector(".xy-fig"), blase = el.querySelector(".xy-blase");
  function sag(text, wahl) {
    blase.querySelector("p").textContent = T(text);
    blase.querySelector(".xy-wahl").replaceChildren(...wahl.map(([t, f]) => { const b = document.createElement("button"); b.type = "button"; b.textContent = T(t); b.addEventListener("click", f); return b; }));
    blase.hidden = false; fig.setAttribute("aria-expanded", "true");
  }
  function schweig() { rund = -1; blase.hidden = true; fig.setAttribute("aria-expanded", "false"); }
  const fragen = () => { schweig(); chat.open(); };
  // Ein Ticket fürs Team, das auch auf dem Discord Xchange ankommt (site-chat.js)
  const teamFragen = () => { schweig(); chat.ticket(); };
  function menue() {
    sag(S.t, [...(S.rund ? [[["Zeig’s mir", "Show me"], () => rundgang(0)]] : []), [["Frag mich was", "Ask me something"], fragen], [["Sag dem Team Bescheid", "Tell the team"], teamFragen]]);
  }

  // ---- Rundgang: scrollt von Abschnitt zu Abschnitt, Lutz erklärt von seinem Platz aus
  let rund = -1;
  async function rundgang(i) {
    const st = S.rund.filter(([s]) => document.querySelector(s));
    if (i >= st.length) return schweig();
    rund = i;
    const ziel = document.querySelector(st[i][0]).getBoundingClientRect().top + scrollY - Math.min(170, innerHeight * .2);
    if (window.__lenis && !calm) window.__lenis.scrollTo(ziel, { duration: 1.1 }); else scrollTo({ top: ziel, behavior: calm ? "auto" : "smooth" });
    sag(st[i][1], i === st.length - 1 ? [[["Fertig", "Done"], schweig], [["Frag mich was", "Ask me something"], fragen]] : [[["Weiter", "Next"], () => rundgang(i + 1)], [["Reicht", "That’s enough"], schweig]]);
  }

  chat.on((was) => {
    if (was === "antwort" && !chat.isOpen()) sag(["Das Team hat dir geantwortet.", "The team has replied to you."], [[["Lesen", "Read"], teamFragen]]);
    if (was === "open") { schweig(); el.classList.add("is-chat"); }
    if (was === "close") { el.classList.remove("is-chat"); fig.focus({ preventScroll: true }); }
  });
  fig.addEventListener("click", () => { if (blase.hidden) menue(); else schweig(); });
  blase.querySelector(".xy-zu").addEventListener("click", () => { schweig(); fig.focus({ preventScroll: true }); });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !blase.hidden) schweig(); });
  const schilder = () => { fig.setAttribute("aria-label", T(["Lutz, dein Helfer auf Xyntal", "Lutz, your helper on Xyntal"])); blase.querySelector(".xy-zu").setAttribute("aria-label", T(["Schließen", "Close"])); };
  document.addEventListener("xyntal:lang", () => { schilder(); schweig(); });
  schilder(); el.classList.toggle("is-chat", chat.isOpen()); document.body.append(el); chat.root.classList.add("has-lutz");
  window.XyntalLutz = { rundgang };
})();
