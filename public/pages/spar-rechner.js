// Spar-Rechner auf /preise (#sparen): Welche Apps nutzt ihr heute, für wie viele Leute – und was
// kostet stattdessen Xyntal. Ein Community-Abo ersetzt nur den Chat; Notizen, Aufgaben, Dateien, KI
// und Automationen brauchen dazu einen Tarif (Free bis Enterprise), Anrufe und Profilseite stecken
// in jedem Konto. Der Rechner zeigt deshalb alle Pläne, die für die Auswahl nötig sind.
// Fremdpreise: Listenpreise der Anbieter bei monatlicher Abrechnung (Circle, Microsoft Teams, ClickUp und Linear bei jährlicher), Stand STAND. Dollarpreise sind
// zum EZB-Referenzkurs USD_PER_EUR umgerechnet. Xyntal-Preise: COMMUNITY in preise.js und die Tarife aus
// /billing/plans (preise.js meldet sie mit „xyntal:plans“; bis dahin gilt TEAM als Rückfall).
// Reine Rechnung: window.XySparen (tests/spar-rechner.cjs).
(() => {
  const X = window.XyTarife;
  const P = window.XyPreise;
  if (!X || !P) return;
  const { T, esc, euro, count } = X;

  const STAND = "2026-12-12";
  const USD_PER_EUR = 1.0846; // EZB-Referenzkurs vom 08.12.2026
  const usd = (dollars) => Math.round((dollars / USD_PER_EUR) * 100);
  // cents: Preis in Cent pro Monat · flat: pro Konto statt pro Person
  // need: was bei Xyntal dafür nötig ist – com = Community-Abo, team = Tarif für den Arbeitsbereich
  // (min: kleinster Tarif, der die Funktion hat), base = in jedem Konto enthalten
  const APPS = [
    { id: "slack", name: "Slack", need: "com", plan: "Pro", cents: usd(8.75), kind: () => T("Chat", "Chat") },
    { id: "notion", name: "Notion", need: "team", plan: "Plus", cents: usd(10), kind: () => T("Notizen", "Notes") },
    { id: "chatgpt", name: "ChatGPT", need: "team", min: "Plus", plan: "Plus", cents: 2300, kind: () => T("KI", "AI") },
    { id: "trello", name: "Trello", need: "team", plan: "Standard", cents: usd(6), kind: () => T("Aufgaben", "Tasks") },
    { id: "asana", name: "Asana", need: "team", plan: "Starter", cents: usd(13.49), kind: () => T("Projekte", "Projects") },
    { id: "dropbox", name: "Dropbox", need: "team", min: "Plus", plan: "Plus", cents: usd(11.99), kind: () => T("Dateien", "Files") },
    { id: "zoom", name: "Zoom", need: "base", plan: "Pro", cents: 1599, kind: () => T("Anrufe", "Calls") },
    { id: "calendly", name: "Calendly", need: "team", plan: "Standard", cents: usd(12), kind: () => T("Termine", "Scheduling") },
    { id: "zapier", name: "Zapier", need: "team", min: "Plus", plan: "Professional", cents: usd(29.99), flat: true, kind: () => T("Automationen", "Automations") },
    { id: "linktree", name: "Linktree", need: "base", plan: "Pro", cents: usd(17), flat: true, kind: () => T("Profilseite", "Profile page") },
    // Stand 12.12.2026. Circle, Teams, ClickUp und Linear: Preis bei jährlicher Zahlung (ein Monatspreis steht nicht auf der Preisseite).
    { id: "circle", name: "Circle", need: "com", plan: "Professional", cents: usd(89), flat: true, kind: () => T("Community", "Community") },
    { id: "teams", name: "Microsoft Teams", need: "com", plan: "Essentials", cents: 350, kind: () => T("Chat", "Chat") },
    { id: "clickup", name: "ClickUp", need: "team", plan: "Core", cents: usd(9), kind: () => T("Projekte", "Projects") },
    { id: "jira", name: "Jira", need: "team", plan: "Standard", cents: usd(9.05), kind: () => T("Aufgaben", "Tasks") },
    { id: "linear", name: "Linear", need: "team", plan: "Basic", cents: usd(10), kind: () => T("Aufgaben", "Tasks") },
    { id: "todoist", name: "Todoist", need: "team", plan: "Pro", cents: 700, kind: () => T("Aufgaben", "Tasks") },
    { id: "evernote", name: "Evernote", need: "team", plan: "Starter", cents: 1299, kind: () => T("Notizen", "Notes") },
    { id: "gworkspace", name: "Google Workspace", short: "Google Drive", need: "team", min: "Plus", plan: "Business Starter", cents: 810, kind: () => T("Dateien", "Files") },
    { id: "make", name: "Make", need: "team", min: "Plus", plan: "Core", cents: usd(12), flat: true, kind: () => T("Automationen", "Automations") },
  ];
  // Logos: einfarbige Marken-Glyphen aus Simple Icons (CC0), 24er-Raster, in der Original-Markenfarbe.
  // Nur Notion und ChatGPT (Original schwarz) sind weiß, weil der Rechner auf dunklem Grund steht. parts: mehrfarbiges Logo (Slack).
  const LOGOS = {
    slack: { c: "#E01E5A", d: "M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313zM8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312zM18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312zM15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z", parts: [{ c: "#E01E5A", d: "M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z" }, { c: "#36C5F0", d: "M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z" }, { c: "#2EB67D", d: "M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z" }, { c: "#ECB22E", d: "M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" }] },
    notion: { c: "#FFFFFF", d: "M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z" },
    chatgpt: { c: "#FFFFFF", d: "M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z" },
    trello: { c: "#0052CC", d: "M21.147 0H2.853A2.86 2.86 0 000 2.853v18.294A2.86 2.86 0 002.853 24h18.294A2.86 2.86 0 0024 21.147V2.853A2.86 2.86 0 0021.147 0zM10.34 17.287a.953.953 0 01-.953.953h-4a.954.954 0 01-.954-.953V5.38a.953.953 0 01.954-.953h4a.954.954 0 01.953.953zm9.233-5.467a.944.944 0 01-.953.947h-4a.947.947 0 01-.953-.947V5.38a.953.953 0 01.953-.953h4a.954.954 0 01.953.953z" },
    asana: { c: "#F06A6A", d: "M18.78 12.653c-2.882 0-5.22 2.336-5.22 5.22s2.338 5.22 5.22 5.22 5.22-2.34 5.22-5.22-2.336-5.22-5.22-5.22zm-13.56 0c-2.88 0-5.22 2.337-5.22 5.22s2.338 5.22 5.22 5.22 5.22-2.338 5.22-5.22-2.336-5.22-5.22-5.22zm12-6.525c0 2.883-2.337 5.22-5.22 5.22-2.882 0-5.22-2.337-5.22-5.22 0-2.88 2.338-5.22 5.22-5.22 2.883 0 5.22 2.34 5.22 5.22z" },
    dropbox: { c: "#0061FF", d: "M6 1.807L0 5.629l6 3.822 6.001-3.822L6 1.807zM18 1.807l-6 3.822 6 3.822 6-3.822-6-3.822zM0 13.274l6 3.822 6.001-3.822L6 9.452l-6 3.822zM18 9.452l-6 3.822 6 3.822 6-3.822-6-3.822zM6 18.371l6.001 3.822 6-3.822-6-3.822L6 18.371z" },
    zoom: { c: "#0B5CFF", d: "M5.033 14.649H.743a.74.74 0 0 1-.686-.458.74.74 0 0 1 .16-.808L3.19 10.41H1.06A1.06 1.06 0 0 1 0 9.35h3.957c.301 0 .57.18.686.458a.74.74 0 0 1-.161.808L1.51 13.59h2.464c.585 0 1.06.475 1.06 1.06zM24 11.338c0-1.14-.927-2.066-2.066-2.066-.61 0-1.158.265-1.537.686a2.061 2.061 0 0 0-1.536-.686c-1.14 0-2.066.926-2.066 2.066v3.311a1.06 1.06 0 0 0 1.06-1.06v-2.251a1.004 1.004 0 0 1 2.013 0v2.251c0 .586.474 1.06 1.06 1.06v-3.311a1.004 1.004 0 0 1 2.012 0v2.251c0 .586.475 1.06 1.06 1.06zM16.265 12a2.728 2.728 0 1 1-5.457 0 2.728 2.728 0 0 1 5.457 0zm-1.06 0a1.669 1.669 0 1 0-3.338 0 1.669 1.669 0 0 0 3.338 0zm-4.82 0a2.728 2.728 0 1 1-5.458 0 2.728 2.728 0 0 1 5.457 0zm-1.06 0a1.669 1.669 0 1 0-3.338 0 1.669 1.669 0 0 0 3.338 0z" },
    calendly: { c: "#006BFF", d: "M19.655 14.262c.281 0 .557.023.828.064 0 .005-.005.01-.005.014-.105.267-.234.534-.381.786l-1.219 2.106c-1.112 1.936-3.177 3.127-5.411 3.127h-2.432c-2.23 0-4.294-1.191-5.412-3.127l-1.218-2.106a6.251 6.251 0 0 1 0-6.252l1.218-2.106C6.736 4.832 8.8 3.641 11.035 3.641h2.432c2.23 0 4.294 1.191 5.411 3.127l1.219 2.106c.147.252.271.519.381.786 0 .004.005.009.005.014-.267.041-.543.064-.828.064-1.816 0-2.501-.607-3.291-1.306-.764-.676-1.711-1.517-3.44-1.517h-1.029c-1.251 0-2.387.455-3.2 1.278-.796.805-1.233 1.904-1.233 3.099v1.411c0 1.196.437 2.295 1.233 3.099.813.823 1.949 1.278 3.2 1.278h1.034c1.729 0 2.676-.841 3.439-1.517.791-.703 1.471-1.306 3.287-1.301Zm.005-3.237c.399 0 .794-.036 1.179-.11-.002-.004-.002-.01-.002-.014-.073-.414-.193-.823-.349-1.218.731-.12 1.407-.396 1.986-.819 0-.004-.005-.013-.005-.018-.331-1.085-.832-2.101-1.489-3.03-.649-.915-1.435-1.719-2.331-2.395-1.867-1.398-4.088-2.138-6.428-2.138-1.448 0-2.855.28-4.175.841-1.273.543-2.423 1.315-3.407 2.299S2.878 6.552 2.341 7.83c-.557 1.324-.842 2.726-.842 4.175 0 1.448.281 2.855.842 4.174.542 1.274 1.314 2.423 2.298 3.407s2.129 1.761 3.407 2.299c1.324.556 2.727.841 4.175.841 2.34 0 4.561-.74 6.428-2.137a10.815 10.815 0 0 0 2.331-2.396c.652-.929 1.158-1.949 1.489-3.03 0-.004.005-.014.005-.018-.579-.423-1.255-.699-1.986-.819.161-.395.276-.804.349-1.218.005-.009.005-.014.005-.023.869.166 1.692.506 2.404 1.035.685.505.552 1.075.446 1.416C22.184 20.437 17.619 24 12.221 24c-6.625 0-12-5.375-12-12s5.37-12 12-12c5.398 0 9.963 3.563 11.471 8.464.106.341.239.915-.446 1.421-.717.529-1.535.873-2.404 1.034.128.716.128 1.45 0 2.166-.387-.074-.782-.11-1.182-.11-4.184 0-3.968 2.823-6.736 2.823h-1.029c-1.899 0-3.15-1.357-3.15-3.095v-1.411c0-1.738 1.251-3.094 3.15-3.094h1.034c2.768 0 2.552 2.823 6.731 2.827Z" },
    zapier: { c: "#FF4F00", d: "M4.157 0A4.151 4.151 0 0 0 0 4.161v15.678A4.151 4.151 0 0 0 4.157 24h15.682A4.152 4.152 0 0 0 24 19.839V4.161A4.152 4.152 0 0 0 19.839 0H4.157Zm10.61 8.761h.03a.577.577 0 0 1 .23.038.585.585 0 0 1 .201.124.63.63 0 0 1 .162.431.612.612 0 0 1-.162.435.58.58 0 0 1-.201.128.58.58 0 0 1-.23.042.529.529 0 0 1-.235-.042.585.585 0 0 1-.332-.328.559.559 0 0 1-.038-.235.613.613 0 0 1 .17-.431.59.59 0 0 1 .405-.162Zm2.853 1.572c.03.004.061.004.095.004.325-.011.646.064.937.219.238.144.431.355.552.609.128.279.189.582.185.888v.193a2 2 0 0 1 0 .219h-2.498c.003.227.075.45.204.642a.78.78 0 0 0 .646.265.714.714 0 0 0 .484-.136.642.642 0 0 0 .23-.318l.915.257a1.398 1.398 0 0 1-.28.537c-.14.159-.321.284-.521.355a2.234 2.234 0 0 1-.836.136 1.923 1.923 0 0 1-1.001-.245 1.618 1.618 0 0 1-.665-.703 2.221 2.221 0 0 1-.227-1.036 1.95 1.95 0 0 1 .48-1.398 1.9 1.9 0 0 1 1.3-.488Zm-9.607.023c.162.004.325.026.48.079.207.065.4.174.563.314.26.302.393.692.366 1.088v2.276H8.53l-.109-.711h-.065c-.064.163-.155.31-.272.439a1.122 1.122 0 0 1-.374.264 1.023 1.023 0 0 1-.453.083 1.334 1.334 0 0 1-.866-.264.965.965 0 0 1-.329-.801.993.993 0 0 1 .076-.431 1.02 1.02 0 0 1 .242-.363 1.478 1.478 0 0 1 1.043-.303h.952v-.181a.696.696 0 0 0-.136-.454.553.553 0 0 0-.438-.154.695.695 0 0 0-.378.086.48.48 0 0 0-.193.254l-.99-.144a1.26 1.26 0 0 1 .257-.563c.14-.174.321-.302.533-.378.261-.091.54-.136.82-.129.053-.003.106-.007.163-.007Zm4.384.007c.174 0 .347.038.506.114.182.083.34.211.458.374.257.423.377.911.351 1.406a2.53 2.53 0 0 1-.355 1.448 1.148 1.148 0 0 1-1.009.517c-.204 0-.401-.045-.582-.136a1.052 1.052 0 0 1-.48-.457 1.298 1.298 0 0 1-.114-.234h-.045l.004 1.784h-1.059v-4.713h.904l.117.805h.057c.068-.208.177-.401.328-.56a1.129 1.129 0 0 1 .843-.344h.076v-.004Zm7.559.084h.903l.113.805h.053a1.37 1.37 0 0 1 .235-.484.813.813 0 0 1 .313-.242.82.82 0 0 1 .39-.076h.234v1.051h-.401a.662.662 0 0 0-.313.008.623.623 0 0 0-.272.155.663.663 0 0 0-.174.26.683.683 0 0 0-.027.314v1.875h-1.054v-3.666Zm-17.515.003h3.262v.896L3.73 13.104l.034.113h1.973l.042.9H2.4v-.9l1.931-1.754-.045-.117H2.441v-.896Zm11.815 0h1.055v3.659h-1.055V10.45Zm3.443.684.019.016a.69.69 0 0 0-.351.045.756.756 0 0 0-.287.204c-.11.155-.174.336-.189.522h1.545c-.034-.526-.257-.787-.74-.787h.003Zm-5.718.163c-.026 0-.057 0-.083.004a.78.78 0 0 0-.31.053.746.746 0 0 0-.257.189 1.016 1.016 0 0 0-.204.695v.064c-.015.257.057.507.204.711a.634.634 0 0 0 .253.196.638.638 0 0 0 .314.061.644.644 0 0 0 .578-.265c.14-.223.204-.48.189-.74a1.216 1.216 0 0 0-.181-.711.677.677 0 0 0-.503-.257Zm-4.509 1.266a.464.464 0 0 0-.268.102.373.373 0 0 0-.114.276c0 .053.008.106.027.155a.375.375 0 0 0 .087.132.576.576 0 0 0 .397.11v.004a.863.863 0 0 0 .563-.182.573.573 0 0 0 .211-.457v-.14h-.903Z" },
    linktree: { c: "#2BB84A", d: "m13.73635 5.85251 4.00467-4.11665 2.3248 2.3808-4.20064 4.00466h5.9085v3.30473h-5.9365l4.22865 4.10766-2.3248 2.3338L12.0005 12.099l-5.74052 5.76852-2.3248-2.3248 4.22864-4.10766h-5.9375V8.12132h5.9085L3.93417 4.11666l2.3248-2.3808 4.00468 4.11665V0h3.4727zm-3.4727 10.30614h3.4727V24h-3.4727z" },
    circle: { c: "#8669AE", d: "M20.788 3.832c-.101-.105-.197-.213-.301-.317-.103-.103-.211-.202-.32-.302A11.903 11.903 0 0 0 12 0a11.926 11.926 0 0 0-8.486 3.514C-1.062 8.09-1.16 15.47 3.213 20.168c.099.108.197.214.3.32.104.103.21.2.317.3A11.92 11.92 0 0 0 12 24c3.206 0 6.22-1.247 8.487-3.512 4.576-4.576 4.673-11.956.301-16.656zm-16.655.301A11.057 11.057 0 0 1 12 .874c2.825 0 5.49 1.048 7.55 2.958l-1.001 1.002A9.646 9.646 0 0 0 12 2.292a9.644 9.644 0 0 0-6.865 2.844A9.644 9.644 0 0 0 2.292 12c0 2.448.9 4.753 2.542 6.549L3.831 19.55C-.201 15.191-.101 8.367 4.133 4.133zm13.798 1.318v.002l-1.015 1.014A7.346 7.346 0 0 0 12 4.589 7.357 7.357 0 0 0 6.761 6.76 7.362 7.362 0 0 0 4.589 12a7.34 7.34 0 0 0 1.877 4.913l-1.014 1.016A8.77 8.77 0 0 1 3.167 12a8.77 8.77 0 0 1 2.588-6.245A8.771 8.771 0 0 1 12 3.167c2.213 0 4.301.809 5.931 2.284zM18.537 12c0 1.745-.681 3.387-1.916 4.622S13.746 18.538 12 18.538a6.491 6.491 0 0 1-4.296-1.621l-.001-.004c-.11-.094-.22-.188-.324-.291a6.027 6.027 0 0 1-.293-.326A6.47 6.47 0 0 1 5.466 12c0-1.746.679-3.387 1.914-4.621A6.488 6.488 0 0 1 12 5.465c1.599 0 3.105.576 4.295 1.62.111.096.224.19.326.295.104.104.2.214.295.324A6.482 6.482 0 0 1 18.537 12zM7.084 17.534h.001A7.349 7.349 0 0 0 12 19.413a7.35 7.35 0 0 0 5.239-2.174A7.354 7.354 0 0 0 19.412 12a7.364 7.364 0 0 0-1.876-4.916l1.013-1.012A8.777 8.777 0 0 1 20.834 12a8.765 8.765 0 0 1-2.589 6.246A8.764 8.764 0 0 1 12 20.834a8.782 8.782 0 0 1-5.93-2.285l1.014-1.015zm12.783 2.333A11.046 11.046 0 0 1 12 23.125a11.042 11.042 0 0 1-7.551-2.957l1.004-1.001a9.64 9.64 0 0 0 6.549 2.542 9.639 9.639 0 0 0 6.865-2.846A9.642 9.642 0 0 0 21.71 12a9.64 9.64 0 0 0-2.543-6.548l1.001-1.002c4.031 4.359 3.935 11.182-.301 15.417z" },
    teams: { c: "#6264A7", d: "M20.625 8.127q-.55 0-1.025-.205-.475-.205-.832-.563-.358-.357-.563-.832Q18 6.053 18 5.502q0-.54.205-1.02t.563-.837q.357-.358.832-.563.474-.205 1.025-.205.54 0 1.02.205t.837.563q.358.357.563.837.205.48.205 1.02 0 .55-.205 1.025-.205.475-.563.832-.357.358-.837.563-.48.205-1.02.205zm0-3.75q-.469 0-.797.328-.328.328-.328.797 0 .469.328.797.328.328.797.328.469 0 .797-.328.328-.328.328-.797 0-.469-.328-.797-.328-.328-.797-.328zM24 10.002v5.578q0 .774-.293 1.46-.293.685-.803 1.194-.51.51-1.195.803-.686.293-1.459.293-.445 0-.908-.105-.463-.106-.85-.329-.293.95-.855 1.729-.563.78-1.319 1.336-.756.557-1.67.861-.914.305-1.898.305-1.148 0-2.162-.398-1.014-.399-1.805-1.102-.79-.703-1.312-1.664t-.674-2.086h-5.8q-.411 0-.704-.293T0 16.881V6.873q0-.41.293-.703t.703-.293h8.59q-.34-.715-.34-1.5 0-.727.275-1.365.276-.639.75-1.114.475-.474 1.114-.75.638-.275 1.365-.275t1.365.275q.639.276 1.114.75.474.475.75 1.114.275.638.275 1.365t-.275 1.365q-.276.639-.75 1.113-.475.475-1.114.75-.638.276-1.365.276-.188 0-.375-.024-.188-.023-.375-.058v1.078h10.875q.469 0 .797.328.328.328.328.797zM12.75 2.373q-.41 0-.78.158-.368.158-.638.434-.27.275-.428.639-.158.363-.158.773 0 .41.158.78.159.368.428.638.27.27.639.428.369.158.779.158.41 0 .773-.158.364-.159.64-.428.274-.27.433-.639.158-.369.158-.779 0-.41-.158-.773-.159-.364-.434-.64-.275-.275-.639-.433-.363-.158-.773-.158zM6.937 9.814h2.25V7.94H2.814v1.875h2.25v6h1.875zm10.313 7.313v-6.75H12v6.504q0 .41-.293.703t-.703.293H8.309q.152.809.556 1.5.405.691.985 1.19.58.497 1.318.779.738.281 1.582.281.926 0 1.746-.352.82-.351 1.436-.966.615-.616.966-1.43.352-.815.352-1.752zm5.25-1.547v-5.203h-3.75v6.855q.305.305.691.452.387.146.809.146.469 0 .879-.176.41-.175.715-.48.304-.305.48-.715t.176-.879Z" },
    clickup: { c: "#7B68EE", d: "M2 18.439l3.69-2.828c1.961 2.56 4.044 3.739 6.363 3.739 2.307 0 4.33-1.166 6.203-3.704L22 18.405C19.298 22.065 15.941 24 12.053 24 8.178 24 4.788 22.078 2 18.439zM12.04 6.15l-6.568 5.66-3.036-3.52L12.055 0l9.543 8.296-3.05 3.509z" },
    jira: { c: "#0052CC", d: "M11.571 11.513H0a5.218 5.218 0 0 0 5.232 5.215h2.13v2.057A5.215 5.215 0 0 0 12.575 24V12.518a1.005 1.005 0 0 0-1.005-1.005zm5.723-5.756H5.736a5.215 5.215 0 0 0 5.215 5.214h2.129v2.058a5.218 5.218 0 0 0 5.215 5.214V6.758a1.001 1.001 0 0 0-1.001-1.001zM23.013 0H11.455a5.215 5.215 0 0 0 5.215 5.215h2.129v2.057A5.215 5.215 0 0 0 24 12.483V1.005A1.001 1.001 0 0 0 23.013 0Z" },
    todoist: { c: "#E44332", d: "M21 0H3C1.35 0 0 1.35 0 3v3.858s3.854 2.24 4.098 2.38c.31.18.694.177 1.004 0 .26-.147 8.02-4.608 8.136-4.675.279-.161.58-.107.748-.01.164.097.606.348.84.48.232.134.221.502.013.622l-9.712 5.59c-.346.2-.69.204-1.048.002C3.478 10.907.998 9.463 0 8.882v2.02l4.098 2.38c.31.18.694.177 1.004 0 .26-.147 8.02-4.609 8.136-4.676.279-.16.58-.106.748-.008.164.096.606.347.84.48.232.133.221.5.013.62-.208.121-9.288 5.346-9.712 5.59-.346.2-.69.205-1.048.002C3.478 14.951.998 13.506 0 12.926v2.02l4.098 2.38c.31.18.694.177 1.004 0 .26-.147 8.02-4.609 8.136-4.676.279-.16.58-.106.748-.009.164.097.606.348.84.48.232.133.221.502.013.622l-9.712 5.59c-.346.199-.69.204-1.048.001C3.478 18.994.998 17.55 0 16.97V21c0 1.65 1.35 3 3 3h18c1.65 0 3-1.35 3-3V3c0-1.65-1.35-3-3-3z" },
    gworkspace: { c: "#4285F4", d: "M12.01 1.485c-2.082 0-3.754.02-3.743.047.01.02 1.708 3.001 3.774 6.62l3.76 6.574h3.76c2.081 0 3.753-.02 3.742-.047-.005-.02-1.708-3.001-3.775-6.62l-3.76-6.574zm-4.76 1.73a789.828 789.861 0 0 0-3.63 6.319L0 15.868l1.89 3.298 1.885 3.297 3.62-6.335 3.618-6.33-1.88-3.287C8.1 4.704 7.255 3.22 7.25 3.214zm2.259 12.653-.203.348c-.114.198-.96 1.672-1.88 3.287a423.93 423.948 0 0 1-1.698 2.97c-.01.026 3.24.042 7.222.042h7.244l1.796-3.157c.992-1.734 1.85-3.23 1.906-3.323l.104-.167h-7.249z" },
    evernote: { c: "#00A82D", d: "M8.222 5.393c0 .239-.02.637-.256.895-.257.24-.652.259-.888.259H4.552c-.73 0-1.165 0-1.46.04-.159.02-.356.1-.455.14-.04.019-.04 0-.02-.02L8.38.796c.02-.02.04-.02.02.02-.04.099-.118.298-.138.457-.04.298-.04.736-.04 1.472v2.647zm5.348 17.869c-.67-.438-1.026-1.015-1.164-1.373a2.924 2.924 0 01-.217-1.095 3.007 3.007 0 013-3.004c.493 0 .888.398.888.895a.88.88 0 01-.454.776c-.099.06-.237.1-.336.12-.098.02-.473.06-.65.218-.198.16-.356.418-.356.697 0 .298.118.577.316.776.355.358.829.557 1.342.557a2.436 2.436 0 002.427-2.447c0-1.214-.809-2.29-1.875-2.766-.158-.08-.414-.14-.651-.2a8.04 8.04 0 00-.592-.1c-.829-.1-2.901-.755-3.04-2.605 0 0-.611 2.785-1.835 3.54-.118.06-.276.12-.454.16-.177.04-.374.06-.434.06-1.993.12-4.105-.517-5.565-2.03 0 0-.987-.815-1.5-3.103-.118-.558-.355-1.553-.493-2.488-.06-.338-.08-.597-.099-.836 0-.975.592-1.631 1.342-1.73h4.026c.69 0 1.086-.18 1.342-.42.336-.317.415-.775.415-1.312V1.354C9.05.617 9.703 0 10.669 0h.474c.197 0 .434.02.651.04.158.02.296.06.533.12 1.204.298 1.46 1.532 1.46 1.532s2.27.398 3.415.597c1.085.199 3.77.378 4.282 3.104 1.204 6.487.474 12.775.415 12.775-.849 6.129-5.901 5.83-5.901 5.83a4.1 4.1 0 01-2.428-.736zm4.54-13.034c-.652-.06-1.204.2-1.402.697-.04.1-.079.219-.059.278.02.06.06.08.099.1.237.12.631.179 1.204.239.572.06.967.1 1.223.06.04 0 .08-.02.119-.08.04-.06.02-.18.02-.28-.06-.536-.553-.934-1.204-1.014z" },
    make: { c: "#6D00CC", d: "M13.38 3.498c-.27 0-.511.19-.566.465L9.85 18.986a.578.578 0 0 0 .453.678l4.095.826a.58.58 0 0 0 .682-.455l2.963-15.021a.578.578 0 0 0-.453-.678l-4.096-.826a.589.589 0 0 0-.113-.012zm-5.876.098a.576.576 0 0 0-.516.318L.062 17.697a.575.575 0 0 0 .256.774l3.733 1.877a.578.578 0 0 0 .775-.258l6.926-13.781a.577.577 0 0 0-.256-.776L7.762 3.658a.571.571 0 0 0-.258-.062zm11.74.115a.576.576 0 0 0-.576.576v15.426c0 .318.258.578.576.578h4.178a.58.58 0 0 0 .578-.578V4.287a.578.578 0 0 0-.578-.576Z" },
    linear: { c: "#5E6AD2", d: "M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z" },
  };
  // Farbe als Textfarbe (currentColor): Abdunkel-Filter im Browser hellen Textfarben auf, Füllfarben dunkeln sie ab.
  const logo = (id) => (LOGOS[id] ? `<svg viewBox="0 0 24 24" aria-hidden="true">${(LOGOS[id].parts || [LOGOS[id]]).map((q) => `<path style="color:${q.c}" fill="currentColor" d="${q.d}"/>`).join("")}</svg>` : "");
  const DEFAULT_ON = ["slack", "notion", "chatgpt", "trello"];
  const MAX_PEOPLE = 500;
  const MAX_MEMBERS = 2000;

  // Tarife für Arbeitsbereiche, kleinster zuerst: Mitglieder je Arbeitsbereich (null = unbegrenzt) und
  // Jahrespreis. Rückfall, solange /billing/plans nicht geladen ist; setPlans() ersetzt ihn.
  let TEAM = [
    { id: "Free", name: "Free", members: 5, yearCents: 0 },
    { id: "Plus", name: "Plus", members: 15, yearCents: 12000 },
    { id: "Pro", name: "Pro", members: 25, yearCents: 29000 },
    { id: "Ultra", name: "Ultra", members: 100, yearCents: 79000 },
    { id: "Business", name: "Business", members: 300, yearCents: 299000 },
    { id: "Enterprise", name: "Enterprise", members: null, yearCents: 990000, from: true },
  ];
  function setPlans(plans) {
    const list = (Array.isArray(plans) ? plans : [])
      .filter((p) => p && p.limits && Number.isFinite(p.yearlyPriceCents))
      .map((p) => ({ id: String(p.id), name: String(p.name || p.id), members: p.limits.membersPerWorkspace ?? null, yearCents: p.yearlyPriceCents, from: !!p.contactSales }))
      .sort((x, y) => x.yearCents - y.yearCents);
    if (list.length) TEAM = list;
  }
  // Kleinstes Community-Abo, in das alle passen (Starter ist kostenlos bis 25 Mitglieder).
  function planFor(people) {
    const all = [...P.COMMUNITY].sort((a, b) => a.members - b.members);
    return all.find((c) => people <= c.members) || all[all.length - 1];
  }
  // Kleinster Tarif, in dessen Arbeitsbereich alle passen und der mindestens `min` ist.
  function teamFor(people, min) {
    const from = Math.max(0, TEAM.findIndex((t) => t.id === min));
    return TEAM.slice(from).find((t) => t.members === null || people <= t.members) || TEAM[TEAM.length - 1];
  }
  // Alles in Cent pro Jahr. Fremd-Apps: 12 × Monatspreis. Xyntal: Jahrespreise der nötigen Pläne.
  // people: Leute im Team (Arbeitsbereich) · members: Mitglieder der Community (ohne Angabe = people).
  // Chat-Apps (need "com") zählen pro Community-Mitglied, alle anderen pro Person im Team.
  // needs: [{ kind: "com"|"team"|"pack"|"base", name, yearCents, from, apps: [App] }] – nur was die Auswahl braucht.
  // Deckt ein Abo-Paket (P.PAKETE) Community-Abo und Tarif günstiger ab als beide einzeln, steht es an ihrer Stelle.
  function calc(ids, people, members) {
    const clamp = (v, max) => Math.min(Math.max(Math.round(Number(v) || 1), 1), max);
    const n = clamp(people, MAX_PEOPLE);
    const m = members === undefined ? n : clamp(members, MAX_MEMBERS);
    const picked = APPS.filter((a) => ids.includes(a.id));
    const rows = picked.map((a) => ({ app: a, yearCents: a.cents * 12 * (a.flat ? 1 : a.need === "com" ? m : n) }));
    const todayCents = rows.reduce((sum, r) => sum + r.yearCents, 0);
    const of = (kind) => picked.filter((a) => a.need === kind);
    let needs = [];
    let c = null, t = null;
    if (of("com").length) { c = planFor(m); needs.push({ kind: "com", id: c.id, name: c.name, yearCents: c.yearlyPriceCents, from: false, apps: of("com") }); }
    if (of("team").length) {
      const min = of("team").reduce((x, a) => Math.max(x, TEAM.findIndex((q) => q.id === a.min)), 0);
      t = teamFor(n, TEAM[min].id);
      needs.push({ kind: "team", id: t.id, name: t.name, yearCents: t.yearCents, from: !!t.from, apps: of("team") });
    }
    let pack = null;
    if (c && t && !t.from) {
      const rank = (id) => TEAM.findIndex((q) => q.id === id);
      pack = (P.PAKETE || [])
        .filter((k) => { const kc = P.COMMUNITY.find((q) => q.id === k.com); return kc && kc.members >= m && rank(k.team) >= rank(t.id) && rank(k.team) >= 0; })
        .sort((x, y) => x.yearlyPriceCents - y.yearlyPriceCents)[0] || null;
      if (pack && pack.yearlyPriceCents < c.yearlyPriceCents + t.yearCents) {
        const kc = P.COMMUNITY.find((q) => q.id === pack.com), kt = TEAM.find((q) => q.id === pack.team);
        needs = [{ kind: "pack", id: pack.id, name: pack.name(), parts: [kc.name, kt.name], yearCents: pack.yearlyPriceCents, singleCents: kc.yearlyPriceCents + kt.yearCents, from: false, apps: [...of("com"), ...of("team")] }];
      } else pack = null;
    }
    if (of("base").length) needs.push({ kind: "base", id: null, name: null, yearCents: 0, from: false, apps: of("base") });
    const xyntalCents = needs.reduce((sum, x) => sum + x.yearCents, 0);
    return { people: n, members: m, hasCom: !!c, rows, todayCents, needs, pack, xyntalCents, from: needs.some((x) => x.from), saveCents: todayCents - xyntalCents };
  }
  window.XySparen = { APPS, LOGOS, STAND, USD_PER_EUR, MAX_PEOPLE, MAX_MEMBERS, planFor, teamFor, setPlans, calc };

  const box = document.querySelector("[data-sparen]");
  if (!box) return;
  const $ = (s) => box.querySelector(s);
  let on = new Set(DEFAULT_ON);
  let people = 10;
  let members = 100;

  const whole = (cents) => euro(Math.round(cents / 100) * 100);
  function paint() {
    const s = calc([...on], people, members);
    $("[data-sp-apps]").innerHTML = APPS.map((a) => `<button type="button" class="xp-sv__app" data-app="${a.id}" aria-pressed="${on.has(a.id)}" aria-label="${esc(`${a.name} (${a.kind()})`)}" title="${esc(`${a.name} · ${a.kind()}`)}" data-no-i18n>${logo(a.id)}<span>${esc(a.short || a.name)}</span><i aria-hidden="true"></i></button>`).join("");
    $("[data-sp-n]").textContent = s.people === 1 ? T("1 Person", "1 person") : T(`${count(s.people)} Personen`, `${count(s.people)} people`);
    $("[data-sp-range]").style.setProperty("--p", String(((s.people - 1) / (MAX_PEOPLE - 1)) * 100));
    $("[data-sp-mem-box]").hidden = !s.hasCom;
    $("[data-sp-m]").textContent = s.members === 1 ? T("1 Mitglied", "1 member") : T(`${count(s.members)} Mitglieder`, `${count(s.members)} members`);
    $("[data-sp-mem]").style.setProperty("--p", String(((s.members - 1) / (MAX_MEMBERS - 1)) * 100));
    $("[data-sp-count]").textContent = s.rows.length === 1 ? T("1 App", "1 app") : T(`${s.rows.length} Apps`, `${s.rows.length} apps`);
    $("[data-sp-rows]").innerHTML = s.rows.length
      ? s.rows.map((r) => `<li><span>${esc(r.app.name)}</span><span>${esc(euro(r.app.cents, 2))} <em>${esc(r.app.flat ? T("/ Konto", "/ account") : r.app.need === "com" ? T("/ Mitglied", "/ member") : T("/ Person", "/ person"))}</em></span></li>`).join("")
      : `<li class="is-empty">${esc(T("Wähle links die Apps, die ihr heute nutzt.", "Pick the apps you use today on the left."))}</li>`;
    $("[data-sp-today]").textContent = `${whole(s.todayCents)} ${T("/ Jahr", "/ year")}`;
    // Was ihr bei Xyntal braucht: je nötigem Plan eine Zeile mit den Apps, die er ersetzt
    const names = (x) => x.apps.map((a) => a.name).join(", ");
    const label = (x) => x.kind === "pack" ? T(`${x.name}: ${x.parts[0]} + ${x.parts[1]}`, `${x.name}: ${x.parts[0]} + ${x.parts[1]}`) : x.kind === "com" ? T(`Community-Abo ${x.name}`, `Community plan ${x.name}`) : x.kind === "team" ? T(`Tarif ${x.name}`, `${x.name} plan`) : T("In jedem Konto enthalten", "Included in every account");
    const price = (x) => `${x.from ? `${T("ab", "from")} ` : ""}${whole(x.yearCents)}`;
    const was = (x) => (x.kind === "pack" ? `<s>${esc(whole(x.singleCents))}</s> ` : "");
    $("[data-sp-needs]").innerHTML = s.needs.length
      ? s.needs.map((x) => `<li${x.kind === "pack" ? ' class="is-pack"' : ""}><span><b>${esc(label(x))}</b><small>${esc(T(`ersetzt ${names(x)}`, `replaces ${names(x)}`))}</small></span><span>${was(x)}${esc(price(x))} <em>${esc(T("/ Jahr", "/ year"))}</em></span></li>`).join("")
      : `<li class="is-empty">${esc(T("Hier stehen die Xyntal-Pläne, die eure Auswahl ersetzen.", "The Xyntal plans that replace your selection show up here."))}</li>`;
    $("[data-sp-xy]").textContent = `${s.from ? `${T("ab", "from")} ` : ""}${whole(s.xyntalCents)} ${T("/ Jahr", "/ year")}`;
    const win = s.saveCents > 0;
    $("[data-sp-save-box]").classList.toggle("is-none", !win);
    $("[data-sp-save]").textContent = win ? whole(s.saveCents) : "–";
    $("[data-sp-save-p]").textContent = win
      ? T(`Mit Xyntal ${s.people === 1 && !s.hasCom ? "sparst du" : "spart ihr"} ${s.from ? "bis zu " : ""}${whole(s.saveCents)} im Jahr gegenüber den Listenpreisen ${s.rows.length === 1 ? "dieser App" : "eurer Apps"}.`,
          `Xyntal saves you ${s.from ? "up to " : ""}${whole(s.saveCents)} per year compared to the list price of ${s.rows.length === 1 ? "this app" : "your apps"}.`)
      : s.rows.length
        ? T("Mit dieser Auswahl ist Xyntal nicht günstiger. Die festen Preise lohnen sich, sobald mehr Leute oder mehr Apps dazukommen.", "With this selection Xyntal isn't cheaper. The fixed prices pay off as soon as more people or more apps come in.")
        : T("Ohne Auswahl gibt es nichts zu vergleichen.", "Nothing to compare without a selection.");
    // Community-Stufe: buchen auf /tarif (pages/tarif-community.js). Pakete gibt es weiter als Angebot.
    const com = s.needs.find((x) => x.kind === "com");
    const pk = s.needs.find((x) => x.kind === "pack");
    const offer = $("[data-sp-offer]");
    if (com && !pk && com.yearCents > 0) {
      offer.href = `/tarif?community=${encodeURIComponent(com.name)}#tf-community`;
      offer.textContent = T(`${com.name} buchen`, `Book ${com.name}`);
    } else {
      offer.href = `mailto:admin@xyntal.com?subject=${encodeURIComponent(pk ? `Xyntal ${pk.name}` : com ? `Xyntal Community ${com.name}` : "Xyntal Angebot")}`;
      offer.textContent = T("Angebot anfragen", "Request an offer");
    }
    $("[data-sp-stand]").textContent = T(
      `Listenpreise der Anbieter bei monatlicher Abrechnung (Circle, Microsoft Teams, ClickUp und Linear bei jährlicher), Stand ${new Date(STAND).toLocaleDateString("de-DE")}. Dollarpreise umgerechnet zum EZB-Referenzkurs (1 € = ${String(USD_PER_EUR).replace(".", ",")} $). Xyntal-Preise bei jährlicher Zahlung: Das Community-Abo zahlt der Besitzer für alle Mitglieder, der Tarif gilt für den Arbeitsbereich des Besitzers. Xyntal ersetzt nicht jede Funktion dieser Apps, und KI ist als Monatskontingent im Tarif enthalten. Alle Marken gehören ihren Inhabern.`,
      `Vendors' list prices with monthly billing (Circle, Microsoft Teams, ClickUp and Linear with yearly billing), as of ${new Date(STAND).toLocaleDateString("en-GB")}. Dollar prices converted at the ECB reference rate (€1 = $${USD_PER_EUR}). Xyntal prices with yearly billing: the owner pays the community plan for all members, the plan covers the owner's workspace. Xyntal doesn't replace every feature of these apps, and AI is included in the plan as a monthly allowance. All trademarks belong to their owners.`);
  }
  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-app]");
    if (!b) return;
    const id = b.dataset.app;
    if (on.has(id)) on.delete(id); else on.add(id);
    paint();
    box.querySelector(`[data-app="${id}"]`)?.focus();
  });
  $("[data-sp-range]").addEventListener("input", (e) => { people = Number(e.target.value); paint(); });
  $("[data-sp-mem]").addEventListener("input", (e) => { members = Number(e.target.value); paint(); });
  document.addEventListener("xyntal:lang", paint);
  document.addEventListener("xyntal:plans", (e) => { setPlans(e.detail); paint(); });
  if (P.plans) setPlans(P.plans);
  paint();
})();
