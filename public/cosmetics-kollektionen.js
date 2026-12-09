/* Xyntal Cosmetics – Kollektionen (Katalog 2, Stand 09.12.2026).
 * Vier Pakete mit je sechs Teilen (Kartenthema, Banner, Kartenrahmen, Avatar-Deko, Effekt, Namensschild),
 * in zwei Kollektionen: „Nacht & Himmel“ (Mitternacht, Dämmerung) und „Natur & Elemente“ (Jade, Frost).
 * Vorlage: docs/cosmetics-referenz (Verläufe, Ringe, Funkeln), Regeln von nico (08.12.):
 *   – Rahmen liegen AUSSEN um die Karte (Streifen --cx-o-*), nie auf dem Inhalt; keine Ecken-Ornamente auf runden Rändern
 *   – keine vorgetäuschten Siegel oder Auflagennummern, Leuchten dezent
 *   – Effekte spielen einmal (cosmetics.js blendet sie nach 3 s aus)
 * Alle Teile haben status 'live' (im Store für alle). Gegenstück auf dem Server: public.cosmetic_items
 * (Migration 20270108120000_design_pakete_entwurf.sql); tests/cosmetics-katalog.cjs hält beide gleich.
 * Markup sind feste Strings ohne Nutzerwerte; Bewegung nur über Klasse cx-k-a (transform/opacity),
 * gestoppt von prefers-reduced-motion, cx-still und ctx.reduced. Aussehen: cosmetics-kollektionen.css. */
(function () {
  'use strict';

  var PRICE = 'Gestaltungspaket';
  var LOOK_AREAS = ['card', 'profile', 'publicPage'];
  var STAR4 = 'M0,-10 C0.8,-3 3,-0.8 10,0 C3,0.8 0.8,3 0,10 C-0.8,3 -3,0.8 -10,0 C-3,-0.8 -0.8,-3 0,-10Z';
  var LEAF = 'M0,-11 C6,-6 6,4 0,11 C-6,4 -6,-6 0,-11Z';
  var FLAKE = 'M0,-9 L0,9 M-7.8,-4.5 L7.8,4.5 M-7.8,4.5 L7.8,-4.5 M0,-9 L-2.2,-11.2 M0,-9 L2.2,-11.2 M0,9 L-2.2,11.2 M0,9 L2.2,11.2';

  var seq = 0;
  function uid() { seq += 1; return 'cxk' + seq.toString(36) + '-'; }
  function r1(n) { return (Math.round(n * 10) / 10).toFixed(1); }
  function anim(name, dur, timing, delay, count, fill) {
    return 'animation:cx-k-' + name + ' ' + dur + 's ' + timing + ' ' + delay + 's ' + (count || 'infinite') + (fill ? ' ' + fill : '');
  }
  function stops(list) {
    return list.map(function (s) {
      return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"' + (s[2] != null ? ' stop-opacity="' + s[2] + '"' : '') + '></stop>';
    }).join('');
  }
  function lin(id, x1, y1, x2, y2, list) {
    return '<linearGradient id="' + id + '" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '">' + stops(list) + '</linearGradient>';
  }
  function rad(id, cx, cy, r, list) {
    return '<radialGradient id="' + id + '" cx="' + cx + '" cy="' + cy + '" r="' + r + '">' + stops(list) + '</radialGradient>';
  }
  function still(ctx) { return ctx && (ctx.reduced || ctx.static) ? ' cx-k-still' : ''; }
  function svg(cls, vb, inner, extra) {
    return '<svg class="' + cls + '" viewBox="' + vb + '" aria-hidden="true" focusable="false"' + (extra || '') + '>' + inner + '</svg>';
  }
  // Punkt auf dem Kreis um (110|110), Winkel in Grad (0 = oben, im Uhrzeigersinn)
  function onRing(r, deg) {
    var a = (deg - 90) * Math.PI / 180;
    return [110 + r * Math.cos(a), 110 + r * Math.sin(a)];
  }
  function at(x, y, inner, extra) { return '<g transform="translate(' + r1(x) + ' ' + r1(y) + ')' + (extra || '') + '">' + inner + '</g>'; }

  /* ================================================================== Kartenrahmen
   * Die Rahmen-Ebene liegt auf der Karte 22 px außen herum (card-cosmetics.css: --cx-o-*), auf Profil-Kopf und Seite
   * innen am Rand. Aufbau: äußere Linie (::before), innere Haarlinie (::after) und Ornamente nur IM Streifen,
   * mittig auf den Kanten – nie in den Ecken (nico 08.12.: keine Ecken-Teile auf runden Rändern). */
  function frameMarks(kind, list, ctx) {
    return '<span class="cx-k-fr' + still(ctx) + '" aria-hidden="true">' + list.map(function (m) {
      // m: Kante (t, b, l, r), Lage auf der Kante in %, Verzögerung s
      return '<i class="cx-k-mark cx-k-mark-' + kind + ' cx-k-on-' + m[0] + '" style="--at:' + m[1] + '%">' +
        '<b class="cx-k-a" style="animation-delay:' + m[2] + 's"></b></i>';
    }).join('') + '</span>';
  }
  function renderMitternachtFrame(ctx) {
    return frameMarks('star', [['t', 24, 0], ['t', 71, 1.6], ['b', 36, 0.8], ['b', 82, 2.4], ['l', 58, 1.2], ['r', 34, 2]], ctx) +
      '<span class="cx-k-sweep cx-k-a' + still(ctx) + '" aria-hidden="true"></span>';
  }
  function renderJadeFrame(ctx) {
    return frameMarks('leaf', [['l', 50, 0], ['r', 50, 1.8]], ctx) + '<span class="cx-k-sweep cx-k-a' + still(ctx) + '" aria-hidden="true"></span>';
  }
  function renderDaemmerungFrame(ctx) {
    return '<span class="cx-k-sweep cx-k-a' + still(ctx) + '" aria-hidden="true"></span>';
  }
  function renderFrostFrame(ctx) {
    return frameMarks('flake', [['t', 30, 0], ['t', 70, 1.4], ['b', 50, 0.7], ['l', 40, 2.1], ['r', 62, 2.8]], ctx);
  }

  /* ================================================================== Avatar-Dekos
   * viewBox 220, Avatar-Radius 70 (Deko = Avatar × 1,57). Alles liegt im Ring r 72–108, das Profilbild bleibt frei.
   * Klein (< 32 px): nur der Ring, ohne Bewegung. */
  function decoSvg(name, ctx, inner) {
    var cls = 'cx-k-deko cx-k-deko-' + name + (ctx && ctx.small ? ' cx-k-small' : '') + still(ctx);
    return svg(cls, '0 0 220 220', inner, ' width="100%" height="100%"');
  }
  function twinkle(fill, scale, dur, delay) {
    return '<g transform="scale(' + scale + ')"><path class="cx-k-a cx-k-fb" d="' + STAR4 + '" fill="' + fill + '" style="' + anim('twinkle', dur, 'ease-in-out', delay) + '"></path></g>';
  }
  function renderMitternachtDeko(ctx) {
    var p = uid();
    var ring = '<defs>' + lin(p + 'r', 0, 0, 1, 1, [[0, '#E8EEFF'], [0.45, '#8FA3D9'], [1, '#3B4C86']]) +
      rad(p + 'm', 0.4, 0.35, 0.8, [[0, '#FFFFFF'], [0.6, '#DCE5FF'], [1, '#9DB0E6']]) + '</defs>' +
      '<circle cx="110" cy="110" r="77" fill="none" stroke="url(#' + p + 'r)" stroke-width="' + (ctx && ctx.small ? 12 : 2.5) + '"></circle>';
    if (ctx && ctx.small) return decoSvg('mitternacht', ctx, ring);
    var moon = '<g class="cx-k-a cx-k-o110" style="' + anim('spin', 48, 'linear', 0) + '">' +
      at(onRing(90, 38)[0], onRing(90, 38)[1], '<path d="M-3,-13 A13,13 0 1 0 11,6 A10,10 0 1 1 -3,-13Z" fill="url(#' + p + 'm)"></path>') + '</g>';
    var stars = [[90, 150, 0.7, 2.6, 0], [92, 226, 0.5, 3.2, 1.1], [88, 300, 0.6, 2.9, 0.6], [94, 96, 0.45, 3.6, 1.8]].map(function (s) {
      var q = onRing(s[0], s[1]);
      return at(q[0], q[1], twinkle('#F4F7FF', s[2], s[3], s[4]));
    }).join('');
    return decoSvg('mitternacht', ctx, ring + '<circle cx="110" cy="110" r="84" fill="none" stroke="#C9D5FF" stroke-opacity="0.22" stroke-width="1" stroke-dasharray="1 6"></circle>' + moon + stars);
  }
  function renderJadeDeko(ctx) {
    var p = uid();
    var ring = '<defs>' + lin(p + 'r', 0, 0, 1, 1, [[0, '#B9F2D6'], [0.4, '#3FBF8C'], [1, '#0E5A45']]) +
      lin(p + 'g', 0, 0, 1, 1, [[0, '#F6E3A6'], [1, '#B88A3C']]) + '</defs>' +
      '<circle cx="110" cy="110" r="77" fill="none" stroke="url(#' + p + 'r)" stroke-width="' + (ctx && ctx.small ? 12 : 4) + '"></circle>';
    if (ctx && ctx.small) return decoSvg('jade', ctx, ring);
    function sprig(deg, flip) {
      var q = onRing(86, deg);
      var leaves = [[0, -10, -28], [7, 1, 24], [-7, 9, -34], [5, 17, 30]].map(function (l) {
        return '<path d="' + LEAF + '" transform="translate(' + l[0] + ' ' + l[1] + ') rotate(' + l[2] + ') scale(.78)" fill="url(#' + p + 'r)" stroke="#0B3F31" stroke-width="0.6"></path>';
      }).join('');
      return at(q[0], q[1], '<g class="cx-k-a cx-k-sway" style="' + anim('sway', 5.5, 'ease-in-out', flip ? -2.7 : 0, 'infinite alternate') + '">' +
        '<path d="M0,-18 C2,-6 -2,8 1,22" stroke="url(#' + p + 'g)" stroke-width="1.6" fill="none" stroke-linecap="round"></path>' + leaves + '</g>',
        ' rotate(' + (deg + (flip ? 180 : 0)) + ')');
    }
    return decoSvg('jade', ctx, ring + '<circle cx="110" cy="110" r="72.5" fill="none" stroke="url(#' + p + 'g)" stroke-width="1"></circle>' + sprig(228, false) + sprig(48, true));
  }
  function renderDaemmerungDeko(ctx) {
    var p = uid();
    var ring = '<defs>' + lin(p + 'r', 0, 0, 1, 1, [[0, '#FFD59A'], [0.5, '#FF8A6B'], [1, '#9B5BD6']]) + '</defs>' +
      '<circle cx="110" cy="110" r="77" fill="none" stroke="url(#' + p + 'r)" stroke-width="' + (ctx && ctx.small ? 12 : 3.5) + '"></circle>';
    if (ctx && ctx.small) return decoSvg('daemmerung', ctx, ring);
    var rays = '';
    for (var i = 0; i < 16; i++) {
      var a = onRing(84, i * 22.5), b = onRing(i % 2 ? 92 : 98, i * 22.5);
      rays += '<line x1="' + r1(a[0]) + '" y1="' + r1(a[1]) + '" x2="' + r1(b[0]) + '" y2="' + r1(b[1]) + '" stroke="url(#' + p + 'r)" stroke-width="' + (i % 2 ? 1.6 : 2.4) + '" stroke-linecap="round"></line>';
    }
    return decoSvg('daemmerung', ctx, ring + '<g class="cx-k-a cx-k-o110" style="' + anim('spin', 90, 'linear', 0) + '">' + rays + '</g>' +
      '<circle class="cx-k-a" cx="110" cy="110" r="80" fill="none" stroke="#FFB38A" stroke-opacity="0.35" stroke-width="5" style="' + anim('glow', 4, 'ease-in-out', 0) + '"></circle>');
  }
  function renderFrostDeko(ctx) {
    var p = uid();
    var ring = '<defs>' + lin(p + 'r', 0, 0, 1, 1, [[0, '#FFFFFF'], [0.45, '#A9E3FF'], [1, '#4E8FC4']]) + '</defs>' +
      '<circle cx="110" cy="110" r="77" fill="none" stroke="url(#' + p + 'r)" stroke-width="' + (ctx && ctx.small ? 12 : 2.5) + '"></circle>';
    if (ctx && ctx.small) return decoSvg('frost', ctx, ring);
    var flakes = [[0, 1, 0], [60, 0.7, 0.9], [120, 0.85, 1.8], [180, 0.7, 0.4], [240, 0.9, 1.3], [300, 0.7, 2.2]].map(function (f) {
      var q = onRing(91, f[0]);
      return at(q[0], q[1], '<g transform="scale(' + f[1] + ')"><path class="cx-k-a cx-k-fb" d="' + FLAKE + '" stroke="#E8F7FF" stroke-width="1.8" stroke-linecap="round" fill="none" style="' + anim('glint', 3.4, 'ease-in-out', f[2]) + '"></path></g>');
    }).join('');
    return decoSvg('frost', ctx, ring + '<circle cx="110" cy="110" r="81" fill="none" stroke="#DFF4FF" stroke-opacity="0.35" stroke-width="1"></circle>' + flakes);
  }

  /* ================================================================== Profil-Effekte (einmal, ~2,5 s) */
  function fxWrap(name, ctx, inner) {
    return '<div class="cx-k-fx cx-k-fx-' + name + still(ctx) + '" aria-hidden="true">' + inner + '</div>';
  }
  function renderMitternachtFx(ctx) {
    var stars = [[18, 22, 14, 0.2], [74, 14, 10, 0.5], [62, 44, 16, 0.9], [26, 58, 10, 1.2], [84, 66, 12, 0.7], [40, 30, 8, 1.5]].map(function (s) {
      return '<span class="cx-k-dot" style="left:' + s[0] + '%;top:' + s[1] + '%;width:' + s[2] + 'px;height:' + s[2] + 'px">' +
        svg('cx-k-a cx-k-pop', '-12 -12 24 24', '<path d="' + STAR4 + '" fill="#F4F7FF"></path>', ' style="' + anim('pop', 1.6, 'ease-out', s[3], 1, 'both') + '"') + '</span>';
    }).join('');
    return fxWrap('mitternacht', ctx, stars + '<span class="cx-k-shoot cx-k-a" style="' + anim('shoot', 1.6, 'cubic-bezier(.3,.6,.3,1)', 0.3, 1, 'both') + '"></span>');
  }
  function renderJadeFx(ctx) {
    var leaves = [[12, 18, 0], [34, 14, 0.4], [58, 20, 0.15], [78, 16, 0.6], [90, 12, 0.9], [22, 12, 1.1], [68, 18, 1.3]].map(function (l) {
      return '<span class="cx-k-lane cx-k-a" style="' + anim('fall', 2.6, 'linear', l[2], 1, 'both') + '">' +
        '<span class="cx-k-dot" style="left:' + l[0] + '%;top:-24px;width:' + l[1] + 'px;height:' + l[1] + 'px">' +
        svg('cx-k-a cx-k-spin-s', '-12 -12 24 24', '<path d="' + LEAF + '" fill="#5FD3A5" stroke="#0E5A45" stroke-width="0.8"></path>', ' style="' + anim('turn', 2.6, 'linear', l[2], 1, 'both') + '"') +
        '</span></span>';
    }).join('');
    return fxWrap('jade', ctx, leaves);
  }
  function renderDaemmerungFx(ctx) {
    return fxWrap('daemmerung', ctx, '<span class="cx-k-rays cx-k-a" style="' + anim('rays', 2.6, 'ease-out', 0, 1, 'both') + '"></span>' +
      '<span class="cx-k-warm cx-k-a" style="' + anim('warm', 2.6, 'ease-out', 0, 1, 'both') + '"></span>');
  }
  function renderFrostFx(ctx) {
    var flakes = [[8, 14, 0], [22, 10, 0.5], [36, 16, 0.2], [50, 11, 0.8], [63, 14, 0.35], [76, 10, 1], [88, 15, 0.6], [44, 9, 1.2]].map(function (f) {
      return '<span class="cx-k-lane cx-k-a" style="' + anim('fall', 2.8, 'linear', f[2], 1, 'both') + '">' +
        '<span class="cx-k-dot" style="left:' + f[0] + '%;top:-20px;width:' + f[1] + 'px;height:' + f[1] + 'px">' +
        svg('cx-k-a', '-12 -12 24 24', '<path d="' + FLAKE + '" stroke="#F2FBFF" stroke-width="2" stroke-linecap="round" fill="none"></path>', ' style="' + anim('turn', 2.8, 'linear', f[2], 1, 'both') + '"') +
        '</span></span>';
    }).join('');
    return fxWrap('frost', ctx, flakes);
  }

  /* ================================================================== Banner (400 × 170, füllt die Fläche) */
  function bannerWrap(name, ctx, inner) {
    return '<div class="cx-k-banner cx-k-banner-' + name + still(ctx) + '" aria-hidden="true">' +
      svg('', '0 0 400 170', inner, ' preserveAspectRatio="xMidYMid slice"') + '<span class="cx-k-banner-shade"></span></div>';
  }
  // Feste Sternpositionen: x, y, r
  var SKY = [[22, 18, 1.1], [58, 42, 0.8], [96, 14, 1.3], [131, 36, 0.7], [170, 22, 1], [205, 52, 0.8], [238, 12, 1.2], [272, 34, 0.7],
    [306, 20, 1], [346, 46, 0.9], [380, 16, 1.2], [44, 70, 0.6], [150, 64, 0.7], [254, 72, 0.6], [362, 78, 0.7], [118, 88, 0.5], [212, 92, 0.5]];
  function sky(fill, op) {
    return SKY.map(function (s) { return '<circle cx="' + s[0] + '" cy="' + s[1] + '" r="' + s[2] + '" fill="' + fill + '" opacity="' + op + '"></circle>'; }).join('');
  }
  function renderMitternachtBanner(ctx) {
    var p = uid();
    return bannerWrap('mitternacht', ctx, '<defs>' +
      lin(p + 's', 0, 0, 0, 1, [[0, '#060A1F'], [0.6, '#122150'], [1, '#2A3B7A']]) +
      rad(p + 'h', 0.5, 0.5, 0.5, [[0, '#DCE5FF', 0.55], [1, '#DCE5FF', 0]]) +
      lin(p + 'm1', 0, 0, 0, 1, [[0, '#1B2A5E'], [1, '#0E1638']]) + lin(p + 'm2', 0, 0, 0, 1, [[0, '#0F1940'], [1, '#070B1F']]) + '</defs>' +
      '<rect width="400" height="170" fill="url(#' + p + 's)"></rect>' + sky('#FFFFFF', 0.85) +
      '<circle cx="318" cy="48" r="34" fill="url(#' + p + 'h)"></circle>' +
      '<path d="M310,30 A20,20 0 1 0 334,62 A16,16 0 1 1 310,30Z" fill="#EEF2FF"></path>' +
      at(84, 40, twinkle('#FFFFFF', 0.55, 3.2, 0)) + at(236, 28, twinkle('#FFFFFF', 0.45, 2.8, 1.2)) +
      '<path d="M0,170 L0,128 C50,112 90,124 140,110 C190,96 230,120 280,108 C330,96 370,112 400,104 L400,170Z" fill="url(#' + p + 'm1)"></path>' +
      '<path d="M0,170 L0,146 C60,134 110,150 170,138 C230,126 290,148 340,136 C370,129 390,134 400,132 L400,170Z" fill="url(#' + p + 'm2)"></path>');
  }
  function renderJadeBanner(ctx) {
    var p = uid();
    return bannerWrap('jade', ctx, '<defs>' +
      lin(p + 's', 0, 0, 0, 1, [[0, '#0B2620'], [0.55, '#1F5A49'], [1, '#6FBF9C']]) +
      rad(p + 'u', 0.5, 0.5, 0.5, [[0, '#F6E3A6', 0.9], [0.5, '#F6E3A6', 0.35], [1, '#F6E3A6', 0]]) +
      lin(p + 'f', 0, 0, 1, 0, [[0, '#DFF7EC', 0], [0.5, '#DFF7EC', 0.35], [1, '#DFF7EC', 0]]) + '</defs>' +
      '<rect width="400" height="170" fill="url(#' + p + 's)"></rect>' +
      '<circle cx="292" cy="62" r="38" fill="url(#' + p + 'u)"></circle>' +
      '<path d="M0,170 L0,96 L46,62 L80,84 L128,40 L176,90 L214,70 L262,104 L400,84 L400,170Z" fill="#14473A" opacity="0.75"></path>' +
      '<g class="cx-k-a" style="' + anim('drift', 16, 'ease-in-out', 0, 'infinite alternate') + '"><rect x="-40" y="96" width="480" height="16" fill="url(#' + p + 'f)"></rect></g>' +
      '<path d="M0,170 L0,120 L58,96 L104,118 L156,86 L210,122 L262,100 L318,126 L364,104 L400,116 L400,170Z" fill="#0E3A2F"></path>' +
      '<path d="M0,170 L0,146 C70,136 120,152 190,142 C260,132 320,150 400,140 L400,170Z" fill="#082820"></path>');
  }
  function renderDaemmerungBanner(ctx) {
    var p = uid();
    var stripes = '';
    for (var i = 0; i < 6; i++) stripes += '<rect x="' + (150 - i * 6) + '" y="' + (124 + i * 7) + '" width="' + (100 + i * 12) + '" height="2" rx="1" fill="#FFD59A" opacity="' + (0.55 - i * 0.07).toFixed(2) + '"></rect>';
    return bannerWrap('daemmerung', ctx, '<defs>' +
      lin(p + 's', 0, 0, 0, 1, [[0, '#2A1650'], [0.45, '#8E3F8C'], [0.8, '#F07A63'], [1, '#FFC27A']]) +
      lin(p + 'u', 0, 0, 0, 1, [[0, '#FFE6B3'], [1, '#FF9B6B']]) +
      lin(p + 'w', 0, 0, 0, 1, [[0, '#3B1F55'], [1, '#170C2A']]) + '</defs>' +
      '<rect width="400" height="170" fill="url(#' + p + 's)"></rect>' + sky('#FFE9F2', 0.45).split('</circle>').slice(0, 8).join('</circle>') + '</circle>' +
      '<circle cx="200" cy="122" r="40" fill="url(#' + p + 'u)"></circle>' +
      '<rect x="0" y="120" width="400" height="50" fill="url(#' + p + 'w)"></rect>' + stripes +
      '<path d="M0,120 L0,108 C40,100 70,112 104,104 C120,100 136,108 150,120Z" fill="#1F1035"></path>' +
      '<path d="M400,120 L400,102 C360,96 330,108 290,100 C270,96 258,108 246,120Z" fill="#1F1035"></path>');
  }
  function renderFrostBanner(ctx) {
    var p = uid();
    var glints = [[64, 78, 0], [188, 58, 1.1], [310, 84, 0.5], [352, 52, 1.7]].map(function (g) {
      return at(g[0], g[1], twinkle('#FFFFFF', 0.5, 3, g[2]));
    }).join('');
    return bannerWrap('frost', ctx, '<defs>' +
      lin(p + 's', 0, 0, 0, 1, [[0, '#0B1E33'], [0.55, '#24557E'], [1, '#8FC6E8']]) +
      lin(p + 'p', 0, 0, 0, 1, [[0, '#FFFFFF'], [1, '#A9D3EE']]) + lin(p + 'q', 0, 0, 0, 1, [[0, '#D8ECF8'], [1, '#6F9EC2']]) + '</defs>' +
      '<rect width="400" height="170" fill="url(#' + p + 's)"></rect>' + sky('#FFFFFF', 0.6) +
      '<path d="M0,170 L0,112 L70,52 L104,80 L150,34 L204,96 L246,62 L300,108 L344,58 L400,100 L400,170Z" fill="url(#' + p + 'q)"></path>' +
      '<path d="M70,52 L84,64 L76,66 L92,76 L104,80Z M150,34 L166,52 L156,54 L176,68 L186,76Z M344,58 L358,72 L350,74 L366,86Z" fill="#FFFFFF" opacity="0.85"></path>' +
      '<path d="M0,170 L0,138 C70,128 130,146 200,134 C270,122 330,142 400,132 L400,170Z" fill="url(#' + p + 'p)" opacity="0.92"></path>' + glints);
  }

  /* ================================================================== Namensschilder
   * Leiste hinter dem Namen: ruhiger Verlauf, Motiv rechts (läuft nach links aus). Auf der Karte zeigt
   * card-cosmetics.css nur den rechten Streifen, Name und Rolle stehen nie auf dem Motiv. */
  function plateWrap(name, ctx, motif) {
    return '<span class="cx-k-plate cx-k-plate-' + name + still(ctx) + '" aria-hidden="true">' +
      svg('cx-k-plate-art', '0 0 120 60', motif, ' preserveAspectRatio="xMaxYMid meet"') + '</span>';
  }
  function renderMitternachtPlate(ctx) {
    return plateWrap('mitternacht', ctx, '<path d="M84,14 A17,17 0 1 0 104,42 A13,13 0 1 1 84,14Z" fill="#E9EEFF"></path>' +
      at(60, 20, twinkle('#FFFFFF', 0.4, 3, 0)) + at(70, 44, twinkle('#C9D5FF', 0.3, 3.4, 1)) + at(112, 14, twinkle('#FFFFFF', 0.3, 2.8, 1.6)));
  }
  function renderJadePlate(ctx) {
    var leaves = [[96, 30, -30, 1], [106, 20, 20, 0.8], [86, 42, -50, 0.9], [104, 44, 40, 0.7]].map(function (l) {
      return '<path d="' + LEAF + '" transform="translate(' + l[0] + ' ' + l[1] + ') rotate(' + l[2] + ') scale(' + l[3] + ')" fill="#5FD3A5" stroke="#0E5A45" stroke-width="0.6"></path>';
    }).join('');
    return plateWrap('jade', ctx, '<path d="M78,52 C88,40 96,26 112,8" stroke="#D9B46A" stroke-width="1.6" fill="none" stroke-linecap="round"></path>' + leaves);
  }
  function renderDaemmerungPlate(ctx) {
    var lines = [[78, 44, 36, 0.8], [84, 49, 24, 0.6], [90, 54, 12, 0.45]].map(function (l) {
      return '<rect x="' + l[0] + '" y="' + l[1] + '" width="' + l[2] + '" height="1.8" rx=".9" fill="#FFD59A" opacity="' + l[3] + '"></rect>';
    }).join('');
    return plateWrap('daemmerung', ctx, '<path d="M78,40 A18,18 0 0 1 114,40Z" fill="#FFC27A"></path>' + lines);
  }
  function renderFrostPlate(ctx) {
    return plateWrap('frost', ctx, at(96, 30, '<g transform="scale(1.6)"><path class="cx-k-a cx-k-fb" d="' + FLAKE + '" stroke="#EAF8FF" stroke-width="1.4" stroke-linecap="round" fill="none" style="' + anim('glint', 3.4, 'ease-in-out', 0) + '"></path></g>') +
      at(70, 16, '<g transform="scale(.7)"><path d="' + FLAKE + '" stroke="#BFE6FF" stroke-width="1.6" stroke-linecap="round" fill="none"></path></g>'));
  }

  /* ================================================================== Registrierung */
  var items = [];
  function add(pack, part, type, name, extra) {
    var it = { id: 'kol.' + pack + '.' + part, packId: 'kol.' + pack, type: type, name: name, component: 'kollektionen:' + pack + '.' + part,
      source: 'code', price: PRICE, status: 'live' };
    for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) it[k] = extra[k];
    items.push(it);
  }
  function collection(pack, name, parts, vars) {
    add(pack, 'thema', 'theme', name, { areas: LOOK_AREAS.slice(), animated: false, vars: vars });
    add(pack, 'banner', 'banner', name + ' – Banner', { areas: ['banner', 'publicPage', 'nameplate'], animated: true, render: parts.banner });
    add(pack, 'rahmen', 'frame', name + ' – Rahmen', { areas: ['card', 'profile', 'publicPage'], animated: true, render: parts.frame, className: 'cx-k-f-' + pack });
    add(pack, 'deko', 'avatarDecoration', name + ' – Avatar-Deko', { areas: ['avatar'], animated: true, render: parts.deco });
    add(pack, 'effekt', 'profileEffect', name + ' – Effekt', { areas: LOOK_AREAS.slice(), animated: true, render: parts.fx });
    add(pack, 'schild', 'nameplate', name + ' – Namensschild', { areas: ['nameplate'], animated: false, render: parts.plate });
  }

  collection('mitternacht', 'Mitternacht', { banner: renderMitternachtBanner, frame: renderMitternachtFrame, deco: renderMitternachtDeko, fx: renderMitternachtFx, plate: renderMitternachtPlate }, {
    '--cx-bg': '#060A1F', '--cx-surface': '#0E1638', '--cx-accent': '#AFC1FF', '--cx-accent2': '#5B74D6',
    '--cx-name-shimmer': 'linear-gradient(90deg,#FFFFFF 0%,#DCE5FF 30%,#AFC1FF 50%,#DCE5FF 70%,#FFFFFF 100%)',
    '--cx-surface-gradient': 'linear-gradient(180deg,rgba(42,59,122,0.55) 0%,rgba(18,33,80,0.4) 45%,rgba(6,10,31,0.75) 100%)'
  });
  collection('daemmerung', 'Dämmerung', { banner: renderDaemmerungBanner, frame: renderDaemmerungFrame, deco: renderDaemmerungDeko, fx: renderDaemmerungFx, plate: renderDaemmerungPlate }, {
    '--cx-bg': '#120A1E', '--cx-surface': '#22132F', '--cx-accent': '#FF9B6B', '--cx-accent2': '#B565D9',
    '--cx-name-shimmer': 'linear-gradient(90deg,#FFF4E6 0%,#FFD59A 30%,#FF9B6B 50%,#FFD59A 70%,#FFF4E6 100%)',
    '--cx-surface-gradient': 'linear-gradient(180deg,rgba(142,63,140,0.45) 0%,rgba(60,26,72,0.4) 50%,rgba(18,10,30,0.75) 100%)'
  });
  collection('jade', 'Jade', { banner: renderJadeBanner, frame: renderJadeFrame, deco: renderJadeDeko, fx: renderJadeFx, plate: renderJadePlate }, {
    '--cx-bg': '#06130F', '--cx-surface': '#0D221C', '--cx-accent': '#5FD3A5', '--cx-accent2': '#D9B46A',
    '--cx-name-shimmer': 'linear-gradient(90deg,#F2FFF8 0%,#B9F2D6 30%,#5FD3A5 50%,#B9F2D6 70%,#F2FFF8 100%)',
    '--cx-surface-gradient': 'linear-gradient(180deg,rgba(31,90,73,0.5) 0%,rgba(14,58,47,0.4) 50%,rgba(6,19,15,0.75) 100%)'
  });
  collection('frost', 'Frost', { banner: renderFrostBanner, frame: renderFrostFrame, deco: renderFrostDeko, fx: renderFrostFx, plate: renderFrostPlate }, {
    '--cx-bg': '#07121D', '--cx-surface': '#0F2133', '--cx-accent': '#A9E3FF', '--cx-accent2': '#4E8FC4',
    '--cx-name-shimmer': 'linear-gradient(90deg,#FFFFFF 0%,#E3F5FF 30%,#A9E3FF 50%,#E3F5FF 70%,#FFFFFF 100%)',
    '--cx-surface-gradient': 'linear-gradient(180deg,rgba(36,85,126,0.5) 0%,rgba(15,33,51,0.4) 50%,rgba(7,18,29,0.75) 100%)'
  });

  var order = ['thema', 'banner', 'rahmen', 'deko', 'effekt', 'schild'];
  function pack(id, name, collectionName, blurb) {
    return { id: 'kol.' + id, name: name, collection: collectionName, blurb: blurb, status: 'live', price: PRICE,
      items: order.map(function (p) { return 'kol.' + id + '.' + p; }) };
  }
  var packs = [
    pack('mitternacht', 'Mitternacht', 'Nacht & Himmel', 'Silberner Mond, leise funkelnde Sterne, tiefes Nachtblau.'),
    pack('daemmerung', 'Dämmerung', 'Nacht & Himmel', 'Warmes Abendrot über dem Meer, Sonnenring und weiche Strahlen.'),
    pack('jade', 'Jade', 'Natur & Elemente', 'Grüner Stein, Goldranken und Nebel über den Bergen.'),
    pack('frost', 'Frost', 'Natur & Elemente', 'Eisblau, klare Kristalle und Schnee, der einmal fällt.')
  ];

  var api = window.XyntalCosmetics;
  var queue = function () {
    return (window.XyntalCosmeticsQueue = Array.isArray(window.XyntalCosmeticsQueue) ? window.XyntalCosmeticsQueue : []);
  };
  if (api && typeof api.register === 'function') items.forEach(function (it) { api.register(it); });
  else items.forEach(function (it) { it.kind = 'item'; queue().push(it); });
  if (api && typeof api.registerPack === 'function') packs.forEach(function (pk) { api.registerPack(pk); });
  else packs.forEach(function (pk) { pk.kind = 'pack'; queue().push(pk); });
})();
