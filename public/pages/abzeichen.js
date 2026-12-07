// Abzeichen (/abzeichen): Menü, Filter, Tooltips und Bestenlisten. Daten und Regeln: pages/abzeichen-data.js.
(function () {
  'use strict';
  var A = window.XyntalAbzeichen;
  if (!A) return;

  // Bestenlisten lesen erst, wenn supabase/migrations/20261217120000_abzeichen_bestenlisten.sql
  // auf der Datenbank läuft und der App-Server member_badges füllt. Bis dahin: „Bestenlisten starten bald“.
  var LEADERBOARD_LIVE = false;
  var DB = 'https://db.xyntal.de';
  var KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIiwiaWF0IjoxNzk0MTc3MzEwLCJleHAiOjE5NTE4NTczMTB9.1H1nAG_eqZLMIsCvkNDqdCGDluTM0p3zhdx5aWLvToQ';

  function $(s, c) { return (c || document).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); }
  var esc = A.esc;

  // ---------- Kopfzeile: Menü auf dem Handy (wie js/neu.js) ----------
  (function () {
    var top = $('[data-top]'), btn = $('[data-top-menu]'), nav = $('#top-nav');
    if (!top || !btn || !nav) return;
    function setOpen(open) { top.classList.toggle('is-menu', open); btn.setAttribute('aria-expanded', String(open)); }
    btn.addEventListener('click', function () { setOpen(!top.classList.contains('is-menu')); });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) setOpen(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && top.classList.contains('is-menu')) { setOpen(false); btn.focus(); }
    });
    document.addEventListener('click', function (e) { if (top.classList.contains('is-menu') && !top.contains(e.target)) setOpen(false); });
    matchMedia('(min-width: 1001px)').addEventListener('change', function (m) { if (m.matches) setOpen(false); });
  })();

  // ---------- Filter: Alle / Live / Zähl ----------
  (function () {
    var group = $('[data-filter]'), status = $('[data-filter-status]');
    if (!group) return;
    var cards = $$('.bc');
    group.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-kind]'); if (!b) return;
      var kind = b.dataset.kind, shown = 0;
      $$('button', group).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      cards.forEach(function (c) { var on = kind === 'alle' || c.dataset.kind === kind; c.hidden = !on; if (on) shown++; });
      if (status) status.textContent = shown + ' Abzeichen angezeigt';
    });
  })();

  // ---------- Tooltips: Hover und Fokus zeigen, Klick hält offen, Esc schließt ----------
  // Auf Englisch übersetzen (Tooltips und Bildbeschriftungen entstehen erst hier, nicht im Seitentext)
  function tr(s) { return window.XyntalI18n && typeof window.XyntalI18n.t === 'function' ? window.XyntalI18n.t(s) : s; }
  var tip = $('#abz-tip'), tipFor = null, pinned = false;
  function placeTip(el) {
    var r = el.getBoundingClientRect();
    tip.hidden = false;
    var w = tip.offsetWidth, h = tip.offsetHeight;
    var x = Math.max(8, Math.min(document.documentElement.clientWidth - w - 8, r.left + r.width / 2 - w / 2));
    var y = r.top - h - 8;
    if (y < 72) y = r.bottom + 8;
    tip.style.left = x + window.scrollX + 'px';
    tip.style.top = y + window.scrollY + 'px';
  }
  function showTip(el, pin) {
    if (!tip) return;
    if (tipFor && tipFor !== el) hideTip(true);
    tipFor = el; pinned = !!pin;
    tip.textContent = tr(el.dataset.tip);
    tip.classList.toggle('is-pinned', pinned);
    el.setAttribute('aria-describedby', 'abz-tip');
    el.setAttribute('aria-expanded', String(pinned));
    placeTip(el);
  }
  function hideTip(force) {
    if (!tip || !tipFor || (pinned && !force)) return;
    tipFor.removeAttribute('aria-describedby');
    tipFor.setAttribute('aria-expanded', 'false');
    tipFor = null; pinned = false; tip.hidden = true;
  }
  if (tip) {
    document.addEventListener('mouseover', function (e) {
      var el = e.target.closest && e.target.closest('[data-tip]');
      if (el && !pinned && el !== tipFor) showTip(el, false);   // nicht bei jedem Wechsel zwischen SVG-Teilen neu messen
    });
    document.addEventListener('mouseout', function (e) {
      var el = e.target.closest && e.target.closest('[data-tip]');
      if (el && el === tipFor && !el.contains(e.relatedTarget)) hideTip(false);
    });
    document.addEventListener('focusin', function (e) {
      var el = e.target.closest && e.target.closest('[data-tip]');
      if (el) showTip(el, false); else hideTip(true);
    });
    document.addEventListener('focusout', function (e) {
      if (e.target === tipFor && !pinned) hideTip(false);
    });
    document.addEventListener('click', function (e) {
      var el = e.target.closest && e.target.closest('[data-tip]');
      if (el) { if (el === tipFor && pinned) hideTip(true); else showTip(el, true); return; }
      hideTip(true);
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && tipFor) hideTip(true); });
    window.addEventListener('resize', function () { if (tipFor) placeTip(tipFor); });
  }

  // ---------- Bestenlisten ----------
  var tabs = $('[data-tabs]'), periodGroup = $('[data-period]'), panel = $('[data-board]'), info = $('[data-board-info]'), body = $('[data-board-body]'),
    emb = $('[data-board-emb]'), bname = $('[data-board-name]'), bkind = $('[data-board-kind]');
  if (!tabs || !periodGroup || !panel || !body) return;
  var state = { badge: 'gesamt', period: 'monat' }, seq = 0;

  function token() {
    try {
      var s = JSON.parse(localStorage.getItem('sb-db-auth-token') || 'null');
      if (s && s.access_token && (!s.expires_at || s.expires_at * 1000 > Date.now())) return s.access_token;
    } catch (e) { /* keine Sitzung */ }
    return null;
  }
  function rpc(name, args, auth) {
    return fetch(DB + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: { apikey: KEY, Authorization: 'Bearer ' + (auth || KEY), 'Content-Type': 'application/json' },
      body: JSON.stringify(args)
    }).then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); });
  }

  function infoText() {
    if (state.badge === 'gesamt') {
      return 'Gesamt: Punkte aus allen Abzeichen. Bronze 1, Silber 2, Gold 4, Platin 7, Mythisch 12.' +
        (state.period === 'monat' ? ' Diesen Monat: nur dazugewonnene Stufen bei Zähl-Abzeichen.' : '');
    }
    var b = A.badge(state.badge);
    var t = b.name + ': ' + b.measure + '.';
    if (b.kind === 'live') t = '<span class="live">Live</span> · ' + esc(t) + ' Es gilt immer der aktuelle Wert.';
    else t = esc(t) + (state.period === 'monat' ? ' Diesen Monat: Zuwachs im laufenden Monat.' : ' Allzeit: Gesamtstand.');
    if (b.minSample) t += ' Zählt ab ' + b.minSample + ' ' + b.sampleLabel + '.';
    return t;
  }

  // Leerer Zustand: Podest mit freien Plätzen und angedeuteten Zeilen, darüber der Hinweis
  function empty(title, text) {
    var slot = function (p) {
      return '<div class="pod pod--' + p + '"><span class="av av--ghost">?</span><span class="pod__who">Platz frei</span><span class="pod__base mono">' + p + '</span></div>';
    };
    var ghost = [4, 5, 6].map(function (p) {
      return '<li class="row row--ghost"><span class="place">' + p + '</span><span class="av av--ghost"></span><span class="bar"></span><span class="bar bar--s"></span></li>';
    }).join('');
    return '<div class="board__preview" aria-hidden="true"><div class="podium">' + slot(2) + slot(1) + slot(3) + '</div><ol class="rows">' + ghost + '</ol></div>' +
      '<div class="empty"><p class="empty__h">' + esc(title) + '</p><p>' + esc(text) + '</p>' +
      '<a class="pill pill--sm" href="#abzeichen">So bekommst du Abzeichen</a></div>';
  }


  function initials(name) {
    var p = String(name || '?').trim().split(/\s+/);
    return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
  }

  function row(r, me) {
    var gesamt = state.badge === 'gesamt';
    var place = Number(r.place) || 0;
    var url = A.profileUrl(r.handle);
    var name = esc(r.name || r.handle || 'Mitglied');
    var link = url ? '<a href="' + esc(url) + '">' + name + '</a>' : name;
    var handle = url ? '<small>@' + esc(r.handle) + '</small>' : '';
    var av = '<span class="av" aria-hidden="true"' + (/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/.test(r.avatar_path || '') ? ' data-av="' + esc(r.avatar_path) + '"' : '') + '>' + esc(initials(r.name || r.handle)) + '</span>';
    var badges, val;
    if (gesamt) {
      badges = (Array.isArray(r.top_badges) ? r.top_badges : []).slice(0, 3).map(function (x) {
        var b = A.badge(x && x.badge), T = A.TIERS[x && x.tier];
        return b && T ? A.svg(b.key, T.n, 28, tr(b.name) + ' ' + tr(T.name)) : '';
      }).join('');
      val = (Number(r.points) || 0) + ' P.';
    } else {
      var T = A.TIERS[r.tier], b = A.badge(state.badge);
      badges = T ? A.svg(b.key, T.n, 28, tr(b.name) + ' ' + tr(T.name)) : '';
      val = A.formatValue(state.badge, Number(r.value));
    }
    var cls = 'row' + (gesamt ? ' row--gesamt' : '') + (place >= 1 && place <= 3 ? ' row--p' + place : '') + (me ? ' row--me' : '');
    return '<li class="' + cls + '"><span class="place" aria-label="Platz ' + place + '">' + place + '</span>' + av +
      '<span class="row__who">' + link + handle + '</span><span class="bdgs">' + badges + '</span><span class="val">' + esc(val) + '</span></li>';
  }

  // Profilbilder liegen im privaten Speicher; Gäste dürfen sie mit dem anon-Schlüssel laden (wie avatars.js).
  var avObserver = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (!e.isIntersecting) return;
      avObserver.unobserve(e.target);
      var el = e.target, p = el.dataset.av;
      fetch(DB + '/storage/v1/object/authenticated/avatars/' + p, { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY } })
        .then(function (r) { if (!r.ok) throw new Error(); return r.blob(); })
        .then(function (blob) { var img = new Image(); img.alt = ''; img.src = URL.createObjectURL(blob); el.textContent = ''; el.appendChild(img); })
        .catch(function () { /* Initialen bleiben */ });
    });
  }, { rootMargin: '200px' }) : null;

  // Podest für die ersten drei (die Liste darunter bleibt vollständig, für Screenreader zählt nur sie)
  function pod(r) {
    var place = Number(r.place) || 0, url = A.profileUrl(r.handle), name = esc(r.name || r.handle || 'Mitglied');
    var gesamt = state.badge === 'gesamt';
    var val = gesamt ? (Number(r.points) || 0) + ' P.' : A.formatValue(state.badge, Number(r.value));
    var av = '<span class="av"' + (/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/.test(r.avatar_path || '') ? ' data-av="' + esc(r.avatar_path) + '"' : '') + '>' + esc(initials(r.name || r.handle)) + '</span>';
    return '<div class="pod pod--' + place + '">' + av + '<span class="pod__who">' + (url ? '<a href="' + esc(url) + '" tabindex="-1">' + name + '</a>' : name) + '</span>' +
      '<span class="pod__val mono">' + esc(val) + '</span><span class="pod__base mono">' + place + '</span></div>';
  }

  var KIND = { live: 'Live', count: 'Zähl' };
  function head() {
    var g = state.badge === 'gesamt', b = g ? null : A.badge(state.badge);
    if (emb) emb.innerHTML = g ? '<svg class="bdg bdg--t3" viewBox="0 0 40 40" width="56" height="56" aria-hidden="true" focusable="false"><use href="#t3" class="bdg__f"/><use href="#i-pokal" x="10" y="10" width="20" height="20" class="bdg__i"/></svg>' : A.svg(b.key, 5, 56);
    if (bname) bname.textContent = g ? 'Gesamt' : b.name;
    if (bkind) { bkind.textContent = g ? 'Punkte' : KIND[b.kind]; bkind.classList.toggle('board__kind--live', !g && b.kind === 'live'); }
  }

  function render() {
    head();
    var live = A.isLive(state.badge);
    $$('button', periodGroup).forEach(function (b) {
      b.disabled = live;
      b.setAttribute('aria-pressed', String(!live && b.dataset.periodValue === state.period));
    });
    periodGroup.title = live ? 'Live-Abzeichen: Es gilt immer der aktuelle Wert.' : '';
    if (info) info.innerHTML = infoText();
    if (!LEADERBOARD_LIVE) {
      var name = state.badge === 'gesamt' ? 'Die Gesamt-Bestenliste' : 'Die Bestenliste für ' + A.badge(state.badge).name;
      body.innerHTML = empty('Bestenlisten starten bald', name + ' erscheint hier, sobald die ersten Abzeichen vergeben sind. Dann siehst du die Top 50.');
      return;
    }
    var my = ++seq, period = live ? 'allzeit' : state.period, auth = token();
    body.setAttribute('aria-busy', 'true');
    Promise.all([
      rpc('badge_leaderboard', { p_badge: state.badge, p_period: period }),
      auth ? rpc('badge_my_rank', { p_badge: state.badge, p_period: period }, auth).catch(function () { return []; }) : Promise.resolve([])
    ]).then(function (res) {
      if (my !== seq) return;
      var rows = Array.isArray(res[0]) ? res[0] : [], me = Array.isArray(res[1]) ? res[1][0] : null;
      if (!rows.length) { body.innerHTML = empty('Bestenlisten starten bald', 'Hier hat noch niemand eine Stufe erreicht. Du könntest die erste Person sein.'); return; }
      var top = rows.slice(0, 50), html = '';
      if (top.length >= 3) {
        html += '<div class="podium" aria-hidden="true">' + [1, 0, 2].map(function (i) { return pod(top[i]); }).join('') + '</div>';
      }
      html += '<ol class="rows" aria-label="Top ' + top.length + '">' + top.map(function (r) { return row(r, false); }).join('') + '</ol>';
      if (me && Number(me.place) > 0) html += '<p class="board__sep">Dein Platz</p><ol class="rows">' + row(me, true) + '</ol>';
      body.innerHTML = html;
      if (avObserver) $$('[data-av]', body).forEach(function (el) { avObserver.observe(el); });
    }).catch(function () {
      if (my === seq) body.innerHTML = empty('Bestenlisten starten bald', 'Die Listen sind gerade nicht erreichbar. Versuch es später noch einmal.');
    }).then(function () { if (my === seq) body.removeAttribute('aria-busy'); });
  }

  function select(btn, focus) {
    $$('[role="tab"]', tabs).forEach(function (t) {
      var on = t === btn;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    });
    panel.setAttribute('aria-labelledby', btn.id);
    if (focus) { btn.focus(); btn.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    state.badge = btn.dataset.tab;
    render();
  }
  tabs.addEventListener('click', function (e) { var b = e.target.closest('[role="tab"]'); if (b) select(b, false); });
  tabs.addEventListener('keydown', function (e) {
    var list = $$('[role="tab"]', tabs), i = list.indexOf(document.activeElement);
    if (i < 0) return;
    var n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: list.length - 1 }[e.key];
    if (n === undefined) return;
    e.preventDefault();
    select(list[(n + list.length) % list.length], true);
  });
  periodGroup.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-period-value]');
    if (!b || b.disabled) return;
    state.period = b.dataset.periodValue;
    render();
  });
  render();
})();
