// Abzeichen (/abzeichen): Stufen, die 12 Abzeichen (Anzeige-Namen seit 07.12.2026: Kultstatus, Chronomeister, Titan …; die Schlüssel bleiben), Punkte und Sortierung der Bestenlisten.
// Ohne DOM, damit tests/abzeichen.cjs es ohne Browser prüfen kann. Dieselben Regeln stehen in
// supabase/migrations/20261217120000_abzeichen_bestenlisten.sql (badge_board_rows).
(function (root) {
  'use strict';

  // Stufen: Name, Form (Symbol-ID in abzeichen.html), Rahmen, Füllung, Punkte in der Gesamtwertung
  var TIERS = [
    null,
    { n: 1, roman: 'I', name: 'Bronze', shape: 'Kreis', rim: '#c98a5a', fill: '#2e2017', points: 1 },
    { n: 2, roman: 'II', name: 'Silber', shape: 'Sechseck', rim: '#c3cfdf', fill: '#1e2733', points: 2 },
    { n: 3, roman: 'III', name: 'Gold', shape: 'Wappenschild', rim: '#f0c35a', fill: '#2a2412', points: 4 },
    { n: 4, roman: 'IV', name: 'Platin', shape: 'achtzackiger Stern', rim: '#7fd8d0', fill: '#123230', points: 7 },
    { n: 5, roman: 'V', name: 'Mythisch', shape: 'Raute mit doppeltem Rahmen', rim: '#b9a6ff', fill: '#231d3d', points: 12 }
  ];

  // Vertrauensstufen 0–4
  var TRUST = ['Neu', 'Aktiv', 'Verlässlich', 'Bewährt', 'Vorbild'];

  // dir: 1 = mehr ist besser, -1 = weniger ist besser (Hyperschall in Minuten, Schwelle „unter“)
  var BADGES = [
    { key: 'fan-liebling', name: 'Kultstatus', motto: 'Wer mit ihm arbeitet, kommt wieder.', kind: 'live', icon: 'herz',
      measure: 'Ø Bewertung der letzten 12 Monate', thresholds: [4.0, 4.3, 4.5, 4.7, 4.9], dir: 1, unit: 'stars', minSample: 5, sampleLabel: 'Bewertungen',
      stands: 'Qualität der Arbeit: Wer mit dir zusammengearbeitet hat, war zufrieden.',
      brings: 'Ab Gold erscheinst du im Filter „Top bewertet“ in Entdecken.',
      sinks: 'deine Ø Bewertung der letzten 12 Monate unter die Schwelle fällt, etwa weil gute Bewertungen älter als ein Jahr werden.' },
    { key: 'uhrwerk', name: 'Chronomeister', motto: 'Deadlines sind Versprechen.', kind: 'live', icon: 'uhr',
      measure: 'Anteil rechtzeitig erledigter Aufgaben, letzte 30 Aufgaben', thresholds: [75, 85, 90, 95, 98], dir: 1, unit: 'pct', minSample: 10, sampleLabel: 'Aufgaben',
      stands: 'Pünktlichkeit: Auf deine Termine kann man planen.',
      brings: 'Ab Gold steht der Hinweis „pünktlich“ an deinen Bewerbungen auf Ausschreibungen.',
      sinks: 'mehrere deiner letzten 30 Aufgaben nach der Frist erledigt wurden.' },
    { key: 'fels', name: 'Titan', motto: 'Was zugesagt ist, wird geliefert.', kind: 'live', icon: 'fels',
      measure: 'Anteil zugesagter Aufgaben, die auch erledigt wurden, letzte 90 Tage', thresholds: [80, 90, 95, 98, 100], dir: 1, unit: 'pct',
      stands: 'Verlässlichkeit: Was du übernimmst, bringst du zu Ende.',
      brings: 'Zählt am stärksten in deine Vertrauensstufe.',
      sinks: 'du in den letzten 90 Tagen zugesagte Aufgaben liegen gelassen oder abgegeben hast.' },
    { key: 'blitzantwort', name: 'Hyperschall', motto: 'Keine Nachricht bleibt liegen.', kind: 'live', icon: 'blitz',
      measure: 'Ø Antwortzeit, letzte 30 Tage', thresholds: [1440, 480, 240, 120, 30], dir: -1, unit: 'minutes',
      stands: 'Erreichbarkeit: Mit dir geht es zügig voran.',
      brings: 'Im Profil steht der Hinweis „antwortet meist in …“.',
      sinks: 'deine Ø Antwortzeit der letzten 30 Tage länger wird.' },
    { key: 'unaufhaltsam', name: 'Ewige Flamme', motto: 'Woche für Woche am Ball.', kind: 'live', icon: 'serie',
      measure: 'Wochen in Folge aktiv', thresholds: [4, 12, 26, 52, 104], dir: 1, unit: 'weeks',
      stands: 'Ausdauer: Du bleibst dran, auch wenn es zäh wird.',
      brings: 'In der Suche trägst du die Markierung „aktiv“.',
      sinks: 'du eine Woche lang nicht aktiv warst. Dann endet die Serie und zählt neu.' },
    { key: 'finisher', name: 'Endboss', motto: 'Bringt Projekte über die Ziellinie.', kind: 'count', icon: 'flagge',
      measure: 'Abgeschlossene Projekte', thresholds: [1, 5, 10, 25, 50], dir: 1, unit: 'count',
      stands: 'Erfahrung: Du hast Projekte wirklich fertig gemacht.',
      brings: 'Projektgründer bekommen dich bevorzugt vorgeschlagen.' },
    { key: 'crew-magnet', name: 'Schwerkraft', motto: 'Teams wollen ihn zurück.', kind: 'count', icon: 'magnet',
      measure: 'Wie oft „würde wieder zusammenarbeiten“ angekreuzt wurde', thresholds: [3, 10, 25, 50, 100], dir: 1, unit: 'count',
      stands: 'Teamgeist: Mit dir arbeitet man gern.',
      brings: 'Mehr Gewicht beim KI-Rollenvorschlag.' },
    { key: 'hot-pick', name: 'Supernova', motto: 'Viel bewertet, viel gefragt.', kind: 'count', icon: 'stern',
      measure: 'Erhaltene Bewertungen', thresholds: [5, 10, 25, 50, 100], dir: 1, unit: 'count',
      stands: 'Gefragtheit: Viele haben schon mit dir gearbeitet.',
      brings: 'Markierung „gefragt“ in Entdecken.' },
    { key: 'chamaeleon', name: 'Gestaltwandler', motto: 'Passt sich jeder Rolle an.', kind: 'count', icon: 'ebenen',
      measure: 'Projekte in verschiedenen Rollen', thresholds: [2, 3, 4, 5, 6], dir: 1, unit: 'roles',
      stands: 'Vielseitigkeit: Du kannst mehr als eine Rolle ausfüllen.',
      brings: 'Die KI schlägt dich für mehr Rollen vor.' },
    { key: 'echtheitssiegel', name: 'Unfälschbar', motto: 'Nachweislich echt.', kind: 'count', icon: 'haken',
      measure: 'Geprüfte Nachweise', thresholds: [1, 2, 3, 4, 5], dir: 1, unit: 'level',
      levels: ['E-Mail', 'Telefon', 'Ausweis', 'Firma', 'Bewährt verifiziert'],
      stands: 'Echtheit: Hinter deinem Profil steht nachweislich ein echter Mensch, ab Platin auch eine echte Firma.',
      brings: 'Ab Gold das blaue Siegel am Namen, ab Platin der Firmen-Chip, als Mythisch der Chip „Bewährt“.' },
    { key: 'wegbereiter', name: 'Rudelführer', motto: 'Holt neue Leute ins Spiel.', kind: 'count', icon: 'einladen',
      measure: 'Eingeladene Mitglieder, die ein Projekt abschließen', thresholds: [1, 3, 10, 25, 50], dir: 1, unit: 'count',
      stands: 'Netzwerk: Du bringst gute Leute zu Xyntal.',
      brings: 'Einlade-Bonus: zusätzliche KI-Nutzung für dich.' },
    { key: 'kritikerstimme', name: 'Richterspruch', motto: 'Gibt ehrliches Feedback zurück.', kind: 'count', icon: 'sprechblase',
      measure: 'Selbst geschriebene Bewertungen', thresholds: [3, 10, 25, 50, 100], dir: 1, unit: 'count',
      stands: 'Fairness: Du gibst anderen ehrliche Rückmeldung.',
      brings: 'Deine Bewertungen tragen die Kennzeichnung „Erfahrene Stimme“.' }
  ];

  var byKey = {};
  BADGES.forEach(function (b) { byKey[b.key] = b; });

  function badge(key) { return byKey[key] || null; }
  function isLive(key) { var b = byKey[key]; return !!b && b.kind === 'live'; }

  function points(tier) { var t = TIERS[tier]; return t ? t.points : 0; }
  // Summe über alle Abzeichen; list = [{ badge, tier }] oder [tier, …]
  function totalPoints(list) {
    var s = 0;
    (list || []).forEach(function (x) { s += points(typeof x === 'number' ? x : x && x.tier); });
    return s;
  }

  // Stufe 0–5 zu einem Messwert. Hyperschall: Schwelle ist „unter“, also strikt kleiner.
  // sample: Anzahl Bewertungen bzw. Aufgaben; unter dem Mindestwert gibt es (noch) keine Stufe.
  function tierFor(key, value, sample) {
    var b = byKey[key];
    if (!b || typeof value !== 'number' || !isFinite(value)) return 0;
    if (b.minSample && !(sample >= b.minSample)) return 0;
    var t = 0;
    for (var i = 0; i < 5; i++) {
      var ok = b.dir < 0 ? value < b.thresholds[i] : value >= b.thresholds[i];
      if (ok) t = i + 1; else break;
    }
    return t;
  }

  function de(n, digits) {
    return Number(n).toLocaleString('de-DE', { minimumFractionDigits: digits || 0, maximumFractionDigits: digits || 0 });
  }
  function duration(min) {
    if (min < 60) return de(min) + ' Min.';
    var h = min / 60;
    return (h === Math.floor(h) ? de(h) : de(h, 1)) + ' Std.';
  }
  // Schwelle als Text („4,0“, „75 %“, „< 24 Std.“, „Ausweis“)
  function thresholdLabel(key, i) {
    var b = byKey[key], v = b.thresholds[i];
    switch (b.unit) {
      case 'stars': return de(v, 1);
      case 'pct': return de(v) + ' %';
      case 'minutes': return '< ' + duration(v);
      case 'weeks': return de(v) + ' Wochen';
      case 'roles': return de(v) + ' Rollen';
      case 'level': return b.levels[i];
      default: return de(v);
    }
  }
  // Messwert in der Bestenliste
  function formatValue(key, value) {
    var b = byKey[key];
    if (!b || typeof value !== 'number' || !isFinite(value)) return '–';
    switch (b.unit) {
      case 'stars': return de(value, 2) + ' ★';
      case 'pct': return de(value) + ' %';
      case 'minutes': return duration(Math.round(value));
      case 'weeks': return de(value) + (value === 1 ? ' Woche' : ' Wochen');
      case 'roles': return de(value) + (value === 1 ? ' Rolle' : ' Rollen');
      case 'level': return b.levels[Math.max(0, Math.min(4, Math.round(value) - 1))];
      default: return de(value);
    }
  }

  // Sortierung wie in der Datenbank: Stufe, Messwert (Hyperschall: kleiner ist besser), Vertrauensstufe, Ø Bewertung.
  // Gesamt: Punkte, Vertrauensstufe, Ø Bewertung.
  function compare(key, a, b) {
    if (key === 'gesamt') return (b.points - a.points) || (b.trust - a.trust) || (b.avgRating - a.avgRating);
    var d = byKey[key] ? byKey[key].dir : 1;
    return (b.tier - a.tier) || d * (b.value - a.value) || (b.trust - a.trust) || (b.avgRating - a.avgRating);
  }

  // Nur sichere Profil-Links: xyntal.com/@name
  function profileUrl(handle) {
    return /^[a-z0-9][a-z0-9_-]{1,29}$/i.test(String(handle || '')) ? 'https://xyntal.com/@' + handle : null;
  }

  // Abzeichen als geprägte Medaille: ein Bild je Abzeichen und Stufe (/assets/img/abzeichen/<key>-<stufe>.webp).
  // Die Form der Stufe (Kreis, Sechseck, Schild, Stern, Raute) steckt im Bild selbst.
  function art(key, tier) {
    return byKey[key] && TIERS[tier] ? '/assets/img/abzeichen/' + key + '-' + tier + '.webp' : '';
  }
  // Name bleibt „svg“, weil Seiten und Tests ihn so aufrufen; geliefert wird ein <img>.
  function svg(key, tier, size, label) {
    var src = art(key, tier);
    if (!src) return '';
    var s = size || 40;
    return '<img class="bdg bdg--t' + tier + '" src="' + src + '" width="' + s + '" height="' + s + '" alt="' + (label ? esc(label) : '') + '"' +
      (label ? '' : ' aria-hidden="true"') + ' decoding="async" loading="lazy">';
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }

  root.XyntalAbzeichen = {
    TIERS: TIERS, TRUST: TRUST, BADGES: BADGES, badge: badge, isLive: isLive,
    points: points, totalPoints: totalPoints, tierFor: tierFor, thresholdLabel: thresholdLabel,
    formatValue: formatValue, compare: compare, profileUrl: profileUrl, art: art, svg: svg, esc: esc
  };
})(typeof window !== 'undefined' ? window : this);
