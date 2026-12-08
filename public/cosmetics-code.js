/* Xyntal Cosmetics – Code-Teile (Farb-Pakete aus docs/cosmetics-referenz).
 * Registriert Avatar-Dekos, Rahmen, Profil-Effekte, Banner, Themes und Pakete
 * bei window.XyntalCosmetics. Ist die Engine noch nicht geladen, landen die
 * Einträge in window.XyntalCosmeticsQueue (Teile: Objekt mit `type`,
 * Pakete: Objekt mit `items`; beide zusätzlich mit `kind: 'item' | 'pack'`).
 * Alle Ausgaben sind feste Markup-Strings ohne Nutzerwerte. Styles: cosmetics-code.css. */
(function () {
  'use strict';

  var PRICE = 'Gestaltungspaket';
  var STAR = 'M0,-10 C0.8,-3 3,-0.8 10,0 C3,0.8 0.8,3 0,10 C-0.8,3 -3,0.8 -10,0 C-3,-0.8 -0.8,-3 0,-10Z';
  var FRAME_AREAS = ['card', 'profile', 'message', 'nameplate', 'banner', 'publicPage'];
  var LOOK_AREAS = ['card', 'profile', 'publicPage'];

  // Eindeutige Präfixe für SVG-IDs (Verläufe, Filter, Masken), damit mehrere Teile auf einer Seite nicht kollidieren.
  var seq = 0;
  function uid() { seq += 1; return 'cxc' + seq.toString(36) + '-'; }
  function r1(n) { return (Math.round(n * 10) / 10).toFixed(1); }
  function anim(name, dur, timing, delay, count, fill) {
    return 'animation:cx-c-' + name + ' ' + dur + 's ' + timing + ' ' + delay + 's ' + (count || 'infinite') + (fill ? ' ' + fill : '');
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
  function decoSvg(name, ctx, inner) {
    var cls = 'cx-c-deko cx-c-deko-' + name + (ctx && ctx.small ? ' cx-c-small' : '') + (ctx && ctx.reduced ? ' cx-c-still' : '');
    return '<svg class="' + cls + '" viewBox="0 0 220 220" width="100%" height="100%" aria-hidden="true" focusable="false">' + inner + '</svg>';
  }
  function twinkleStar(fill, dur, delay) {
    return '<path class="cx-c-a cx-c-fb" d="' + STAR + '" fill="' + fill + '" style="' + anim('twinkle', dur, 'ease-in-out', delay) + '"></path>';
  }
  function parse(str) { return str.split(' ').map(function (t) { return t.split(','); }); }

  /* ------------------------------------------------------------------ Avatar-Dekorationen */

  function orbitDefs(p) {
    return '<defs>' +
      lin(p + 'or', 0, 0, 1, 1, [[0, '#E0B8FF'], [0.35, '#B44CFF'], [0.7, '#5B6CFF'], [1, '#7FF3FF']]) +
      rad(p + 'p1', 0.35, 0.3, 0.75, [[0, '#FFFFFF'], [0.35, '#7FF3FF'], [1, '#0B6E8A']]) +
      rad(p + 'p2', 0.35, 0.3, 0.75, [[0, '#FFFFFF'], [0.35, '#D3A6FF'], [1, '#5A1E9A']]) +
      lin(p + 'tr', 0, 0, 1, 0, [[0, '#7FF3FF', 0], [1, '#7FF3FF', 0.9]]) + '</defs>';
  }
  function renderOrbit(ctx) {
    var p = uid();
    if (ctx && ctx.small) {
      return decoSvg('orbit', ctx, orbitDefs(p) +
        '<circle cx="110" cy="110" r="84" fill="none" stroke="url(#' + p + 'or)" stroke-width="12"></circle>' +
        '<circle cx="110" cy="26" r="17" fill="url(#' + p + 'p1)"></circle>');
    }
    var sparks = [['174.3 33.4', 2.0, 0.0], ['160.0 196.6', 2.4, 0.6], ['16.0 144.2', 2.8, 1.2]].map(function (s) {
      return '<g transform="translate(' + s[0] + ') scale(0.45)">' + twinkleStar('#FFFFFF', s[1].toFixed(1), s[2].toFixed(1)) + '</g>';
    }).join('');
    return decoSvg('orbit', ctx, orbitDefs(p) +
      '<circle cx="110" cy="110" r="84" fill="none" stroke="#8B6BFF" stroke-width="10" opacity="0.25" class="cx-c-blur6"></circle>' +
      '<circle cx="110" cy="110" r="84" fill="none" stroke="url(#' + p + 'or)" stroke-width="3.5"></circle>' +
      '<circle cx="110" cy="110" r="79" fill="none" stroke="#FFFFFF" stroke-opacity="0.25" stroke-width="1"></circle>' +
      '<g transform="rotate(-18 110 110)"><ellipse cx="110" cy="110" rx="106" ry="38" fill="none" stroke="#B9C4FF" stroke-opacity="0.45" stroke-width="1.2" stroke-dasharray="1 5"></ellipse></g>' +
      '<g class="cx-c-a cx-c-o110" style="' + anim('spin', 7, 'linear', 0) + '">' +
        '<path d="M37.3,68.0 A84,84 0 0 1 98.3,26.8" fill="none" stroke="url(#' + p + 'tr)" stroke-width="3" stroke-linecap="round"></path>' +
        '<circle cx="110.0" cy="26.0" r="9" fill="url(#' + p + 'p1)" style="filter:drop-shadow(0 0 8px #22D3EE)"></circle></g>' +
      '<g class="cx-c-a cx-c-o110" style="' + anim('spin-r', 13, 'linear', 0) + '">' +
        '<circle cx="110" cy="207" r="6" fill="url(#' + p + 'p2)" style="filter:drop-shadow(0 0 6px #B44CFF)"></circle>' +
        '<circle cx="12" cy="110" r="2.5" fill="#FFFFFF"></circle></g>' +
      sparks);
  }

  function renderSternenkrone(ctx) {
    var p = uid();
    var defs = '<defs>' + rad(p + 'sg', 0.5, 0.5, 0.5, [[0, '#FFFFFF'], [0.5, '#FFF1C1'], [1, '#FFC94D']]) + '</defs>';
    var topStar = function (scale) {
      return '<g transform="translate(110.0 14.0) scale(' + scale + ')"><circle r="8" fill="#FFE9A8" opacity="0.45" class="cx-c-blur4"></circle>' +
        '<path d="' + STAR + '" fill="url(#' + p + 'sg)"></path></g>';
    };
    if (ctx && ctx.small) {
      return decoSvg('sternenkrone', ctx, defs +
        '<circle cx="110" cy="110" r="78" fill="none" stroke="#FFE9A8" stroke-width="10"></circle>' + topStar(2.6));
    }
    var scales = [1.35, 0.55, 0.95, 0.5, 1.1, 0.7];
    var durs = [1.6, 1.95, 2.3, 2.65];
    var stars = '';
    for (var i = 0; i < 12; i++) {
      var odd = i % 2 === 1;
      var a = (-90 + 30 * i + (odd ? 10 : 0)) * Math.PI / 180;
      var rr = odd ? 101 : 90;
      stars += '<g transform="translate(' + r1(110 + rr * Math.cos(a)) + ' ' + r1(110 + rr * Math.sin(a)) + ') scale(' + scales[i % 6] + ')">' +
        '<circle r="7" fill="#FFE9A8" opacity="0.35" class="cx-c-blur3"></circle>' +
        twinkleStar('url(#' + p + 'sg)', durs[i % 4], (0.23 * i).toFixed(2)) + '</g>';
    }
    return decoSvg('sternenkrone', ctx, defs +
      '<circle cx="110" cy="110" r="78" fill="none" stroke="#FFE9A8" stroke-width="8" opacity="0.18" class="cx-c-blur5"></circle>' +
      '<circle cx="110" cy="110" r="78" fill="none" stroke="#FFE9A8" stroke-opacity="0.7" stroke-width="1.6"></circle>' +
      '<circle cx="110" cy="110" r="96" fill="none" stroke="#FFE9A8" stroke-opacity="0.45" stroke-width="1.4" stroke-dasharray="0.5 6" stroke-linecap="round"></circle>' +
      '<g class="cx-c-a cx-c-o110" style="' + anim('spin', 30, 'linear', 0) + '">' + stars + '</g>' +
      topStar(1.9));
  }

  // Funken des Flammenrings (aus Decorations.dc.html): cx, cy, r, Dauer, Verzögerung
  var FLAME_SPARKS = parse('64.4,51.1,2.5,2.13,1.47 126.1,40.6,1.5,1.61,1.19 81.4,25.9,2.5,2.29,1.68 149.7,56.9,1.5,1.92,1.0 153.9,48.6,1.5,2.46,0.43 163.1,53.3,2,2.25,0.75 121.0,48.3,1.5,1.69,1.97');
  function renderFlammenring(ctx) {
    var p = uid();
    var defs = '<defs>' +
      lin(p + 'fo', 0, 1, 0, 0, [[0, '#FF8A00'], [0.55, '#FF3D00'], [1, '#B3122E', 0.85]]) +
      lin(p + 'fi', 0, 1, 0, 0, [[0, '#FFFFFF'], [0.35, '#FFF1A8'], [1, '#FFB000', 0.6]]) +
      lin(p + 'fr', 0, 0, 1, 1, [[0, '#FFF1A8'], [0.5, '#FF8A00'], [1, '#FF3D00']]) + '</defs>';
    if (ctx && ctx.small) {
      return decoSvg('flammenring', ctx, defs +
        '<circle cx="110" cy="110" r="74" fill="none" stroke="#FF5A00" stroke-width="22" opacity="0.5"></circle>' +
        '<circle cx="110" cy="110" r="72" fill="none" stroke="url(#' + p + 'fr)" stroke-width="12"></circle>');
    }
    var scales = [1.05, 0.8, 1.3, 0.9, 1.15, 0.75];
    var durs = [0.65, 0.82, 0.99];
    var flames = '';
    for (var i = 0; i < 18; i++) {
      flames += '<g transform="rotate(' + (i * 20) + ' 110 110)"><g transform="translate(110 40) scale(' + scales[i % 6] + ')">' +
        '<g class="cx-c-a cx-c-fbb" style="' + anim('flame', durs[i % 3], 'ease-in-out', +(0.07 * i).toFixed(2)) + '">' +
        '<path d="M0,0 C-10,-6 -9,-19 -2,-30 C-1,-24 3,-22 4,-17 C6,-21 7,-24 6,-28 C12,-19 11,-6 0,0Z" fill="url(#' + p + 'fo)"></path>' +
        '<path d="M0,0 C-5,-4 -5,-11 0,-18 C5,-11 5,-4 0,0Z" fill="url(#' + p + 'fi)" transform="translate(0 -1)"></path></g></g></g>';
    }
    var sparks = FLAME_SPARKS.map(function (s) {
      return '<circle class="cx-c-a cx-c-hide" cx="' + s[0] + '" cy="' + s[1] + '" r="' + s[2] + '" fill="#FFD27A" style="filter:drop-shadow(0 0 3px #FF8A00);' + anim('spark', s[3], 'ease-out', s[4]) + '"></circle>';
    }).join('');
    return decoSvg('flammenring', ctx, defs +
      '<circle class="cx-c-a cx-c-blur9" cx="110" cy="110" r="74" fill="none" stroke="#FF5A00" stroke-width="16" opacity="0.55" style="' + anim('glow', 1.6, 'ease-in-out', 0) + '"></circle>' +
      flames +
      '<circle cx="110" cy="110" r="71" fill="none" stroke="url(#' + p + 'fr)" stroke-width="3"></circle>' +
      '<circle cx="110" cy="110" r="68" fill="none" stroke="#FFF1A8" stroke-opacity="0.5" stroke-width="1"></circle>' +
      sparks);
  }

  var HALO_ARCS = ['M170.8,23.2 A106,106 0 0 1 196.8,49.2', 'M196.8,170.8 A106,106 0 0 1 170.8,196.8', 'M49.2,196.8 A106,106 0 0 1 23.2,170.8', 'M23.2,49.2 A106,106 0 0 1 49.2,23.2'];
  function renderCyberHalo(ctx) {
    var p = uid();
    var defs = '<defs>' +
      lin(p + 'cy', 0, 0, 1, 1, [[0, '#7FF3FF'], [0.5, '#22D3EE'], [1, '#3A6BFF']]) +
      lin(p + 'sw', 0, 0, 1, 0, [[0, '#22D3EE', 0], [1, '#22D3EE', 0.55]]) + '</defs>';
    if (ctx && ctx.small) {
      return decoSvg('cyber-halo', ctx, defs +
        '<circle cx="110" cy="110" r="86" fill="none" stroke="url(#' + p + 'cy)" stroke-width="12"></circle>' +
        HALO_ARCS.map(function (d) { return '<path d="' + d + '" fill="none" stroke="#FF2BD6" stroke-width="12" stroke-linecap="round"></path>'; }).join(''));
    }
    var ticks = '';
    for (var i = 0; i < 72; i++) {
      var a = i * 5 * Math.PI / 180, major = i % 6 === 0, ri = major ? 92 : 95;
      ticks += '<line x1="' + r1(110 + ri * Math.sin(a)) + '" y1="' + r1(110 - ri * Math.cos(a)) + '" x2="' + r1(110 + 99 * Math.sin(a)) + '" y2="' + r1(110 - 99 * Math.cos(a)) +
        '" stroke="#7FF3FF" stroke-opacity="' + (major ? 0.9 : 0.4) + '" stroke-width="' + (major ? 1.6 : 1) + '"></line>';
    }
    var arcs = HALO_ARCS.map(function (d, k) {
      return '<path class="cx-c-a" d="' + d + '" fill="none" stroke="#FF2BD6" stroke-width="4" stroke-linecap="round" style="filter:drop-shadow(0 0 5px #FF2BD6);' + anim('glow', 1.4, 'ease-in-out', +(0.15 + 0.3 * k).toFixed(2)) + '"></path>';
    }).join('');
    var gems = [[110, 0], [220, 110], [110, 220], [0, 110]].map(function (g) {
      return '<rect x="' + (g[0] - 3).toFixed(1) + '" y="' + (g[1] - 3).toFixed(1) + '" width="6" height="6" fill="#E6FBFF" transform="rotate(45 ' + g[0].toFixed(1) + ' ' + g[1].toFixed(1) + ')" style="filter:drop-shadow(0 0 4px #22D3EE)"></rect>';
    }).join('');
    return decoSvg('cyber-halo', ctx, defs +
      '<circle cx="110" cy="110" r="86" fill="none" stroke="#22D3EE" stroke-width="10" opacity="0.18" class="cx-c-blur6"></circle>' +
      '<g class="cx-c-a cx-c-o110" style="' + anim('spin', 2.6, 'linear', 0) + '"><path d="M110,110 L110,32 A78,78 0 0 1 177.5,71 Z" fill="url(#' + p + 'sw)" opacity="0.55"></path></g>' +
      '<g class="cx-c-a cx-c-o110" style="' + anim('spin', 12, 'linear', 0) + '"><circle cx="110" cy="110" r="86" fill="none" stroke="url(#' + p + 'cy)" stroke-width="4" stroke-dasharray="40 10 6 10" style="filter:drop-shadow(0 0 4px #22D3EE)"></circle></g>' +
      '<g class="cx-c-a cx-c-o110" style="' + anim('spin-r', 40, 'linear', 0) + '">' + ticks + '</g>' +
      '<circle cx="110" cy="110" r="76" fill="none" stroke="#E6FBFF" stroke-opacity="0.35" stroke-width="1"></circle>' +
      arcs + gems);
  }

  var PETAL = 'M0,0 C-7,-6 -6,-15 0,-17 L1,-14 L2,-17 C7,-15 7,-6 0,0Z';
  var BLOSSOMS = [['141.5 196.5', 1.1], ['74.4 207.7', 0.8], ['33.7 157.7', 1.25], ['11.5 92.6', 0.9], ['33.8 66.0', 0.75]];
  var FALLING = parse('67.4,22.8,16,0.7 89.9,24.3,146,0.85 125.8,14.3,24,0.7 170.0,22.6,70,0.7 182.7,60.4,315,0.85 213.7,88.0,279,0.55 205.6,126.7,214,0.7 186.9,152.9,88,0.55 169.7,174.7,193,0.7 138.5,193.3,227,0.7');
  function blossom(p, pos, scale) {
    var s = '<g transform="translate(' + pos + ') scale(' + scale + ')">';
    for (var k = 0; k < 5; k++) s += '<path d="' + PETAL + '" fill="url(#' + p + 'pe)" transform="rotate(' + (k * 72) + ')"></path>';
    var st = [[0, -6], [4.2, -4.2], [6, 0], [4.2, 4.2], [0, 6], [-4.2, 4.2], [-6, 0], [-4.2, -4.2]];
    st.forEach(function (q) {
      s += '<line x1="0" y1="0" x2="' + q[0].toFixed(1) + '" y2="' + q[1].toFixed(1) + '" stroke="#E0457B" stroke-width="0.8"></line><circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="1.1" fill="#FFE27A"></circle>';
    });
    return s + '<circle r="2.2" fill="#FFE27A"></circle></g>';
  }
  function renderKirschbluete(ctx) {
    var p = uid();
    var defs = '<defs>' +
      rad(p + 'pe', 0.5, 0.9, 0.9, [[0, '#FFFFFF'], [0.45, '#FFD3E4'], [1, '#FF7FAE']]) +
      lin(p + 'br', 0, 1, 1, 0, [[0, '#3B1D16'], [1, '#7A4636']]) + '</defs>';
    if (ctx && ctx.small) {
      return decoSvg('kirschbluete', ctx, defs +
        '<circle cx="110" cy="110" r="78" fill="none" stroke="#FFD3E4" stroke-width="10"></circle>' +
        blossom(p, '42.0 178.0', 2.2));
    }
    var falling = FALLING.map(function (f, i) {
      return '<g transform="translate(' + f[0] + ' ' + f[1] + ') rotate(' + f[2] + ') scale(' + f[3] + ')">' +
        '<path class="cx-c-a cx-c-ftop" d="M0,-10 C6,-10 9,-3 2,9 L0,7 L-2,9 C-9,-3 -6,-10 0,-10Z" fill="url(#' + p + 'pe)" style="' + anim('sway', [2.0, 2.6, 3.2][i % 3].toFixed(1), 'ease-in-out', +(0.25 * i).toFixed(2)) + '"></path></g>';
    }).join('');
    return decoSvg('kirschbluete', ctx, defs +
      '<circle cx="110" cy="110" r="76" fill="none" stroke="#FFB7D5" stroke-width="8" opacity="0.2" class="cx-c-blur5"></circle>' +
      '<circle cx="110" cy="110" r="76" fill="none" stroke="#FFD3E4" stroke-opacity="0.6" stroke-width="1.5"></circle>' +
      '<path d="M156.0,189.7 A92,92 0 0 1 23.5,78.5" fill="none" stroke="url(#' + p + 'br)" stroke-width="6" stroke-linecap="round"></path>' +
      ['M94.0,200.6 L76.0,214.6', 'M39.5,169.1 L13.3,170.4', 'M18.4,118.0 L2.1,104.3'].map(function (d) {
        return '<path d="' + d + '" stroke="#5A3328" stroke-width="3" stroke-linecap="round"></path>';
      }).join('') +
      BLOSSOMS.map(function (b) { return blossom(p, b[0], b[1]); }).join('') +
      '<g class="cx-c-a cx-c-o110" style="' + anim('spin', 36, 'linear', 0) + '">' + falling + '</g>');
  }

  function leaf(p, x, y, rot, sc) {
    return '<g transform="translate(' + r1(x) + ' ' + r1(y) + ') rotate(' + rot + ') scale(' + sc + ')">' +
      '<path d="M0,-13 C6,-7 6,7 0,13 C-6,7 -6,-7 0,-13Z" fill="url(#' + p + 'lg)"></path>' +
      '<path d="M0,-11 L0,11" stroke="#7A5420" stroke-opacity="0.55" stroke-width="0.8"></path>' +
      '<path d="M-1.5,-9 C-3.5,-4 -3.5,2 -2,6" fill="none" stroke="#FFFBEA" stroke-opacity="0.7" stroke-width="0.9"></path></g>';
  }
  function gem(p, scale) {
    return '<g transform="translate(110 200)' + (scale ? ' scale(' + scale + ')' : '') + '"><path d="M0,-12 L10,-3 L6,10 L-6,10 L-10,-3Z" fill="url(#' + p + 'lr)" stroke="#FFD27A" stroke-width="2"></path>' +
      '<path d="M0,-12 L0,10 M-10,-3 L10,-3" stroke="#FFFFFF" stroke-opacity="0.35" stroke-width="0.8"></path></g>';
  }
  function renderGoldlorbeer(ctx) {
    var p = uid();
    var defs = '<defs>' +
      lin(p + 'lg', 0, 0, 1, 1, [[0, '#FFF6D6'], [0.4, '#F0CB7E'], [0.75, '#C08A36'], [1, '#7A5420']]) +
      lin(p + 'lr', 0, 0, 0, 1, [[0, '#FFE3EA'], [0.4, '#FF3B6B'], [1, '#7A0022']]) + '</defs>';
    if (ctx && ctx.small) {
      return decoSvg('goldlorbeer', ctx, defs +
        '<circle cx="110" cy="110" r="76" fill="none" stroke="url(#' + p + 'lg)" stroke-width="12"></circle>' + gem(p, 1.7));
    }
    var right = '', left = '';
    for (var i = 0; i < 10; i++) {
      var a = (74 - 14.5 * i) * Math.PI / 180, deg = 74 - 14.5 * i, sc = (1 - 0.03 * i).toFixed(2);
      var xi = 110 + 84 * Math.cos(a), yi = 110 + 84 * Math.sin(a), xo = 110 + 100 * Math.cos(a), yo = 110 + 100 * Math.sin(a);
      var ri = Math.round(deg + 122), ro = Math.round(deg + 58);
      right += leaf(p, xi, yi, ri, sc) + leaf(p, xo, yo, ro, sc);
      left += leaf(p, 220 - xi, yi, 360 - ri, sc) + leaf(p, 220 - xo, yo, 360 - ro, sc);
    }
    return decoSvg('goldlorbeer', ctx, defs +
      '<circle cx="110" cy="110" r="74" fill="none" stroke="#E8C27A" stroke-width="10" opacity="0.2" class="cx-c-blur6"></circle>' +
      '<circle cx="110" cy="110" r="74" fill="none" stroke="url(#' + p + 'lg)" stroke-width="4"></circle>' +
      '<circle cx="110" cy="110" r="70.5" fill="none" stroke="#FFF6D6" stroke-opacity="0.45" stroke-width="1"></circle>' +
      '<path d="M129.1,200.0 A92,92 0 0 0 144.5,24.7" fill="none" stroke="#A8792E" stroke-width="2.5"></path>' +
      '<path d="M90.9,200.0 A92,92 0 0 1 75.5,24.7" fill="none" stroke="#A8792E" stroke-width="2.5"></path>' +
      right + left + gem(p) +
      '<g transform="translate(110 15) scale(1.2)"><circle r="8" fill="#FFE9A8" opacity="0.5" class="cx-c-blur4"></circle>' + twinkleStar('#FFFBEA', 1.8, 0) + '</g>' +
      '<g transform="translate(213.4 72.4) scale(0.5)">' + twinkleStar('#FFFBEA', 2.2, 0.7) + '</g>' +
      '<g transform="translate(6.6 72.4) scale(0.5)">' + twinkleStar('#FFFBEA', 2.2, 1.5) + '</g>');
  }

  // Aurora-Verlaufsring aus Main/Cards: 4 px Ring bei 80–88 px Avatar, linear-gradient(140deg, Lila, Indigo, Cyan)
  function renderAuroraRing(ctx) {
    var p = uid();
    var w = ctx && ctx.small ? 12 : 8;
    return decoSvg('aurora-ring', ctx, '<defs>' +
      lin(p + 'ar', 0.2, 0.05, 0.8, 0.95, [[0, '#B44CFF'], [0.5, '#5B6CFF'], [1, '#22D3EE']]) + '</defs>' +
      '<circle cx="110" cy="110" r="' + (70 + w / 2) + '" fill="none" stroke="url(#' + p + 'ar)" stroke-width="' + w + '"></circle>');
  }

  /* ------------------------------------------------------------------ Profil-Effekte */

  function fxWrap(name, ctx, inner) {
    return '<div class="cx-c-fx cx-c-fx-' + name + (ctx && ctx.reduced ? ' cx-c-still' : '') + '" aria-hidden="true">' + (ctx && ctx.reduced ? '' : inner) + '</div>';
  }
  function renderAuroraWelle(ctx) {
    return fxWrap('aurora-welle', ctx, '<div class="cx-c-a cx-c-sweep" style="' + anim('sweep', 1.4, 'ease-in-out', 0, 1, 'both') + '"></div>');
  }
  function renderSternenregen(ctx) {
    var s = '';
    for (var i = 0; i < 18; i++) {
      var size = 2 + (i % 3);
      s += '<span class="cx-c-a cx-c-lane cx-c-hide" style="' + anim('fall', (1.3 + (i % 4) * 0.25).toFixed(2), 'linear', (((i * 7) % 10) * 0.09).toFixed(2), 1, 'both') + '">' +
        '<span class="cx-c-star" style="left:' + ((i * 53) % 96 + 2) + '%;width:' + size + 'px;height:' + size + 'px"></span></span>';
    }
    return fxWrap('sternenregen', ctx, s);
  }
  function renderGlitchScan(ctx) {
    return fxWrap('glitch-scan', ctx,
      '<span class="cx-c-a cx-c-lane" style="' + anim('scan', 1.1, 'linear', 0, 2, 'both') + '"><span class="cx-c-scanline"></span></span>' +
      '<span class="cx-c-a cx-c-scanlines cx-c-hide" style="' + anim('flash', 0.5, 'steps(2)', 0, 3, 'both') + '"></span>');
  }
  function renderGoldstaub(ctx) {
    var s = '';
    for (var i = 0; i < 16; i++) {
      var size = 3 + (i % 3);
      s += '<span class="cx-c-a cx-c-lane cx-c-hide" style="' + anim('rise', (1.5 + (i % 3) * 0.3).toFixed(1), 'ease-out', ((i % 8) * 0.12).toFixed(2), 1, 'both') + '">' +
        '<span class="cx-c-dust" style="left:' + (22 + (i * 37) % 56) + '%;width:' + size + 'px;height:' + size + 'px"></span></span>';
    }
    return fxWrap('goldstaub', ctx, s);
  }

  // Funkelsterne (Showcase Nordlicht): Größe px, left %, top %, Dauer, Verzögerung
  var NORD_FX = parse('19,46,62,1.4,0.0 10,86,29,1.8,0.29 10,95,85,2.2,0.58 26,30,34,2.6,0.87 19,14,42,1.4,1.16 10,36,94,1.8,1.45 10,47,67,2.2,1.74 19,7,59,2.6,2.03 19,73,56,1.4,2.32 14,65,6,1.8,2.61 10,11,57,2.2,2.9 19,25,71,2.6,3.19 26,90,20,1.4,3.48 26,22,69,1.8,3.77 10,66,77,2.2,4.06 19,31,59,2.6,4.35 14,74,84,1.4,4.64 19,69,68,1.8,4.93 26,42,88,2.2,5.22 19,81,29,2.6,5.51');
  function renderNordlichtFx(ctx) {
    var s = NORD_FX.map(function (f) {
      return '<svg viewBox="-12 -12 24 24" width="' + f[0] + '" height="' + f[0] + '" aria-hidden="true" focusable="false" class="cx-c-spark" style="left:' + f[1] + '%;top:' + f[2] + '%">' +
        '<circle r="6" fill="#C9E9FF" opacity="0.35" class="cx-c-blur3"></circle>' + twinkleStar('#FFFFFF', f[3], f[4]) + '</svg>';
    }).join('');
    // Funkeln ist dezent und statisch darstellbar: bei reduzierter Bewegung bleiben die Sterne stehen.
    return '<div class="cx-c-fx cx-c-fx-nordlicht' + (ctx && ctx.reduced ? ' cx-c-still' : '') + '" aria-hidden="true">' + s + '</div>';
  }
  // Datenregen (Showcase Neon City): left %, Höhe px, Farbe, Dauer, Verzögerung
  var NEON_RAIN = parse('1.1,52,22D3EE,3.39,0.95 6.7,52,FF2BD6,2.93,0.96 10.3,70,A5EEFA,2.16,1.93 15.6,36,7B6BFF,1.92,3.12 19.5,24,22D3EE,1.81,1.18 23.6,36,FF2BD6,3.58,1.43 27.9,52,A5EEFA,3.25,1.39 32.4,52,7B6BFF,2.3,3.29 38.9,70,22D3EE,2.83,3.29 41.4,24,FF2BD6,3.5,1.89 47.4,52,A5EEFA,2.45,2.64 51.0,70,7B6BFF,1.82,0.74 57.1,24,22D3EE,3.18,0.93 59.9,70,FF2BD6,2.52,2.81 65.8,24,A5EEFA,3.49,1.69 70.3,70,7B6BFF,2.25,3.18 72.9,36,22D3EE,2.21,1.36 78.2,52,FF2BD6,3.26,1.28 83.3,52,A5EEFA,2.36,0.23 87.9,24,7B6BFF,2.28,0.75 91.2,24,22D3EE,3.14,1.91 96.9,36,FF2BD6,2.43,0.54');
  function renderNeonCityFx(ctx) {
    var s = NEON_RAIN.map(function (r) {
      return '<span class="cx-c-a cx-c-lane cx-c-hide" style="' + anim('rain', r[3], 'linear', r[4]) + '"><span class="cx-c-drop" style="left:' + r[0] + '%;height:' + r[1] + 'px;background:linear-gradient(180deg,rgba(0,0,0,0),#' + r[2] + ');box-shadow:0 0 8px #' + r[2] + '"></span></span>';
    }).join('');
    return fxWrap('neon-city', ctx, s);
  }
  // Funkenflug (Showcase Glut): left %, Größe px, Farbe, Dauer, Verzögerung
  var GLUT_EMBERS = parse('15,4,FF5A1F,4.21,2.9 39,2,FF8A00,6.36,0.39 85,5,FFD27A,6.3,1.94 55,6,FFD27A,4.85,0.32 56,4,FF8A00,5.25,3.29 37,4,FFF1A8,5.52,1.22 55,4,FFD27A,5.28,4.33 52,5,FF8A00,4.52,4.1 78,2,FFF1A8,4.86,1.05 49,2,FF8A00,3.59,2.95 92,4,FFF1A8,5.5,0.78 12,4,FFD27A,4.89,1.58 88,6,FFF1A8,6.41,4.88 53,5,FFD27A,5.45,3.51 10,2,FF5A1F,5.47,3.95 30,6,FFD27A,4.99,4.15 68,5,FFF1A8,5.73,0.42 24,6,FF8A00,5.49,4.85 63,2,FF5A1F,4.91,0.08 49,2,FFF1A8,4.55,2.68 71,2,FFF1A8,4.4,2.54 18,2,FFD27A,3.89,0.44 68,4,FF8A00,4.56,1.23 78,5,FF5A1F,3.66,1.09 60,3,FFF1A8,4.88,4.25 16,6,FFD27A,3.93,2.82');
  function renderGlutFx(ctx) {
    var s = GLUT_EMBERS.map(function (e) {
      return '<span class="cx-c-a cx-c-lane cx-c-hide" style="' + anim('ember', e[3], 'ease-out', e[4]) + '"><span class="cx-c-ember" style="left:' + e[0] + '%;width:' + e[1] + 'px;height:' + e[1] + 'px;background:#' + e[2] + ';box-shadow:0 0 8px #' + e[2] + ',0 0 18px rgba(255,110,0,0.7)"></span></span>';
    }).join('');
    return fxWrap('glut', ctx, s);
  }

  /* ------------------------------------------------------------------ Banner (illustriert, aus Showcase.dc.html) */

  function bannerWrap(name, ctx, svg, extra) {
    return '<div class="cx-c-banner cx-c-banner-' + name + (ctx && ctx.reduced ? ' cx-c-still' : '') + '" aria-hidden="true">' +
      '<svg viewBox="0 0 400 170" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" aria-hidden="true" focusable="false">' + svg + '</svg>' +
      (extra || '') + '<div class="cx-c-banner-shade"></div></div>';
  }
  function starField(list) {
    return list.map(function (s) { return '<circle cx="' + s[0] + '" cy="' + s[1] + '" r="' + s[2] + '" fill="#FFFFFF" opacity="' + s[3] + '"></circle>'; }).join('');
  }
  function twinkleField(list) {
    return list.map(function (t) { return '<g transform="translate(' + t[0] + ' ' + t[1] + ') scale(0.42)">' + twinkleStar('#FFFFFF', t[2], t[3]) + '</g>'; }).join('');
  }

  var NORD_STARS = parse('181.0,67.2,1.1,0.62 342.0,22.8,1.1,0.73 317.2,11.3,0.8,0.44 215.5,106.8,0.4,0.71 158.5,54.4,0.6,0.72 332.7,7.6,0.4,0.46 96.8,3.6,1.1,0.55 236.4,23.4,0.6,0.73 199.9,79.5,1.1,0.74 162.7,66.2,0.4,0.77 126.1,27.6,0.8,0.37 225.3,13.0,0.4,0.86 154.6,115.0,0.4,0.48 370.8,6.3,1.1,0.94 159.0,8.8,0.6,0.82 107.9,10.5,0.8,0.36 164.0,110.7,0.6,0.50 40.4,7.2,1.1,0.46 223.7,53.7,0.6,0.94 307.8,50.3,1.1,0.42 168.3,25.5,0.8,0.87 389.9,71.1,0.4,0.48 157.7,102.5,0.4,0.38 58.5,53.0,0.4,0.81 131.6,35.6,0.4,0.39 83.5,76.4,0.4,0.71 148.7,54.4,1.1,0.85 54.3,46.3,0.6,0.54 91.4,73.3,0.6,0.45 251.6,66.5,1.1,0.88 241.4,50.6,0.4,0.42 204.9,30.6,1.1,0.50 329.5,71.6,0.8,0.66 371.7,117.3,0.6,0.49 223.7,102.3,0.4,0.52 366.9,24.5,0.4,0.39 164.6,29.9,0.4,0.46 147.5,68.7,0.6,0.41 55.4,54.0,0.8,0.74 276.5,70.1,0.6,0.70 369.4,57.0,0.8,0.77 385.1,2.6,0.4,0.64 292.2,38.3,0.4,0.40 218.4,88.4,0.6,0.83 366.0,42.2,1.1,0.89 348.4,50.1,0.4,0.87 229.1,75.0,1.1,0.58 5.0,8.7,0.4,0.73 397.3,105.6,0.8,0.58 294.0,69.7,1.1,0.63 216.5,62.2,0.4,0.54 35.1,2.7,0.4,0.65 245.8,110.5,0.8,0.89 147.2,17.2,0.6,0.66 301.5,41.1,1.1,0.65 96.6,48.6,0.8,0.47 172.4,96.7,0.6,0.88 153.8,70.0,0.8,0.48 53.8,42.1,0.4,0.78 380.0,33.2,0.6,0.42 188.5,111.1,1.1,0.58 208.0,80.7,1.1,0.54 331.5,33.4,0.4,0.76 112.4,42.5,0.4,0.73 162.1,22.8,0.8,0.49 56.3,5.6,0.4,0.62 252.0,78.6,0.8,0.93 273.8,23.9,1.1,0.50 285.7,90.6,0.4,0.46 108.9,41.5,0.6,0.59');
  var NORD_TWINKLE = parse('305.1,100.4,1.8,0.0 51.4,103.1,2.1,0.5 280.1,21.3,2.4,1.0 183.3,71.8,2.7,1.5 347.6,46.4,3.0,2.0 224.8,97.7,3.3,2.5');
  function renderNordlichtBanner(ctx) {
    var p = uid();
    var wave = function (dur, delay, path) {
      return '<g class="cx-c-a cx-c-fbb" style="' + anim('wave', dur, 'ease-in-out', delay) + '">' + path + '</g>';
    };
    return bannerWrap('nordlicht', ctx, '<defs>' +
      lin(p + 'sk', 0, 0, 0, 1, [[0, '#03051A'], [0.6, '#14124A'], [1, '#2A1F6E']]) +
      lin(p + 'a1', 0, 1, 0, 0, [[0, '#34FFBE', 0], [0.25, '#34FFBE', 0.95], [1, '#22D3EE', 0]]) +
      lin(p + 'a2', 0, 1, 0, 0, [[0, '#B44CFF', 0], [0.3, '#B44CFF', 0.85], [1, '#FF7BE5', 0]]) +
      lin(p + 'a3', 0, 1, 0, 0, [[0, '#5B6CFF', 0], [0.3, '#7FF3FF', 0.8], [1, '#5B6CFF', 0]]) +
      lin(p + 'm1', 0, 0, 0, 1, [[0, '#2B2670'], [1, '#15123F']]) +
      lin(p + 'm2', 0, 0, 0, 1, [[0, '#141038'], [1, '#0A0822']]) +
      lin(p + 'ss', 0, 0, 1, 0, [[0, '#FFFFFF', 0], [1, '#FFFFFF']]) +
      '<filter id="' + p + 'bl" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="5"></feGaussianBlur></filter></defs>' +
      '<rect width="400" height="170" fill="url(#' + p + 'sk)"></rect>' +
      starField(NORD_STARS) + twinkleField(NORD_TWINKLE) +
      '<g filter="url(#' + p + 'bl)">' +
        wave(11, 0, '<path d="M-40,120 C30,70 90,105 150,72 C210,40 270,92 330,60 C370,40 410,62 440,50 L440,0 L-40,0Z" fill="url(#' + p + 'a2)" opacity="0.8"></path>') +
        wave(8, -2, '<path d="M-40,128 C20,92 80,120 140,96 C200,72 250,112 320,84 C360,70 400,88 440,78 L440,10 C380,30 330,0 270,30 C200,60 140,20 80,48 C30,70 0,40 -40,60Z" fill="url(#' + p + 'a1)"></path>') +
        wave(14, -5, '<path d="M-40,110 C40,98 100,70 180,88 C250,104 300,66 440,92 L440,40 C330,20 260,58 190,40 C120,22 50,50 -40,40Z" fill="url(#' + p + 'a3)" opacity="0.7"></path>') +
      '</g>' +
      '<g class="cx-c-a cx-c-hide" style="' + anim('shoot', 7, 'ease-out', 1.5) + '"><line x1="30" y1="18" x2="86" y2="38" stroke="url(#' + p + 'ss)" stroke-width="1.6" stroke-linecap="round"></line></g>' +
      '<path d="M0,170 L0,128 L40,104 L72,122 L110,92 L150,118 L190,100 L232,126 L270,96 L318,120 L356,102 L400,124 L400,170Z" fill="url(#' + p + 'm1)"></path>' +
      '<path d="M110,92 L122,100 L114,99 Z M270,96 L282,104 L274,103Z" fill="#B9C4FF" opacity="0.5"></path>' +
      '<path d="M0,170 L0,146 L52,128 L96,144 L140,124 L188,146 L240,130 L292,148 L340,132 L400,150 L400,170Z" fill="url(#' + p + 'm2)"></path>' +
      '<rect x="0" y="160" width="400" height="10" fill="#060418"></rect>');
  }

  var NEON_STARS = parse('248.3,28.8,1.1,0.39 27.3,32.5,1.1,0.58 363.8,2.7,0.6,0.76 109.1,34.7,1.1,0.94 59.9,13.5,0.6,0.50 88.0,36.4,1.1,0.35 218.8,59.4,0.4,0.72 224.3,58.2,0.8,0.51 41.6,1.4,0.6,0.77 274.6,67.5,0.6,0.45 248.6,34.3,0.8,0.57 114.3,52.4,1.1,0.49 99.7,22.7,0.6,0.90 295.0,61.4,0.4,0.84 354.2,21.7,1.1,0.66 271.7,2.8,1.1,0.87 21.4,17.8,1.1,0.50 253.9,25.7,0.8,0.46 342.4,14.3,0.6,0.69 168.2,49.5,0.8,0.83 50.1,26.4,0.8,0.49 73.9,1.0,0.6,0.51 108.4,17.6,1.1,0.58 271.7,9.7,0.6,0.78 47.4,3.0,0.8,0.56 215.4,56.1,1.1,0.55 10.6,38.0,1.1,0.45 27.0,30.7,0.8,0.48 288.7,28.6,0.6,0.94 155.7,48.6,0.8,0.83');
  var NEON_TWINKLE = parse('72.9,17.1,1.8,0.0 58.6,56.5,2.1,0.5 110.5,33.4,2.4,1.0');
  var NEON_BACK = parse('10,74,40,50 60,52,30,72 130,60,36,64 200,46,34,78 268,64,40,60 330,54,30,70 372,72,30,52');
  var NEON_FRONT = parse('0,62,34,62 30,38,26,86 54,74,40,50 92,26,20,98 110,54,46,70 152,20,28,104 178,66,44,58 220,42,24,82 242,60,50,64 290,28,24,96 312,68,46,56 356,34,22,90 376,56,30,68');
  // Fenster: x, y, Farbe (c = Cyan, y = Gelb, p = Pink), optional Glüh-Dauer und Verzögerung
  var NEON_WIN = parse('10,68,c 16,82,y 4,89,c 28,89,c,2.8,0.2 4,96,p 28,96,y,1.7,1.2 28,103,c 4,110,y 28,110,y 10,117,c 52,51,p 34,58,p 46,58,p 46,79,y,1.7,1.3 46,86,p 52,100,y 70,80,p 82,80,y 70,87,c 58,94,p 64,94,y 70,94,c 88,94,y,3.1,2.7 58,101,c 64,101,y 70,101,c 76,101,p 58,108,y 82,108,p 88,108,c 58,115,y 70,115,y 82,115,p 88,115,c 102,32,y,1.3,0.8 102,39,y 102,46,c 102,53,p 108,53,c 102,74,c 96,95,p,1.4,1.7 96,102,c,1.7,2.0 102,102,p 108,109,y 102,116,y 126,60,y 132,60,p 114,67,p,2.8,1.8 144,67,y 150,67,p 114,74,c 120,74,c 144,74,y 120,81,c 126,81,y 132,81,y 144,88,p 126,109,y,2.7,2.1 150,109,c 120,116,c 126,116,c 132,116,p 138,116,c,2.0,1.8 174,47,c 156,54,c 156,61,c 162,61,c 156,68,p 162,68,c 168,68,y,2.9,1.9 156,75,y 162,75,c 168,75,p 168,82,y 156,89,c 168,89,p 162,96,p 168,103,c 174,103,p 168,110,p,2.1,2.1 174,110,y,3.0,2.6 174,117,y 188,72,p 200,72,c,2.9,1.0 194,79,c 200,79,y 206,79,p,2.3,2.1 212,79,c,1.5,1.2 218,79,p 182,86,c 212,86,p 218,86,c 188,93,p,1.9,1.3 200,93,p 218,93,y 200,100,y,3.3,3.0 182,107,y,1.4,0.7 182,114,y,3.3,1.6 200,114,y 218,114,c 230,48,y 236,48,y 224,55,c 230,62,y 224,76,p 230,76,p,2.1,1.0 236,76,c 236,83,y 236,90,p 276,66,y 270,73,p 246,80,c 258,87,y 276,87,c,2.4,2.9 282,87,c 288,87,c,3.3,2.4 264,94,c 270,94,p 246,101,p 258,101,p 276,101,y 282,101,y 258,108,p 264,108,p 270,108,y 288,108,p,2.8,0.8 258,115,p 282,115,p 288,115,c 300,34,c 300,41,y 306,48,c 294,55,y,3.0,0.5 306,62,p,1.3,2.3 294,76,p 306,83,c,2.2,2.0 300,90,y 306,90,p 306,97,c 294,111,c 316,74,c 340,74,c,2.2,2.1 352,81,p 328,88,p 352,88,y 316,95,p 328,95,p 334,95,p 340,102,c 346,102,p,1.7,0.9 322,109,c 334,109,p 316,116,p 322,116,p 328,116,p 372,47,p 366,54,y 360,75,c 366,75,p,1.8,2.5 372,75,p 360,89,y 366,89,y 372,89,c 360,96,c 360,103,y 366,103,p 372,103,c 372,110,y 360,117,p 372,117,c 386,62,y 380,69,y 386,69,p 398,69,p,2.3,1.5 386,76,y 392,76,p 398,90,y 392,97,c 398,97,p 398,104,c,1.9,1.1 380,111,y 386,118,y');
  var WIN_COLORS = { c: '#7FF3FF', y: '#FFD36E', p: '#FF7BE5' };
  function renderNeonCityBanner(ctx) {
    var p = uid();
    var back = NEON_BACK.map(function (b) { return '<rect x="' + b[0] + '" y="' + b[1] + '" width="' + b[2] + '" height="' + b[3] + '" fill="#2A0F4E"></rect>'; }).join('');
    var front = NEON_FRONT.map(function (b) {
      return '<rect x="' + b[0] + '" y="' + b[1] + '" width="' + b[2] + '" height="' + b[3] + '" fill="#0B0620"></rect><rect x="' + b[0] + '" y="' + b[1] + '" width="' + b[2] + '" height="1.5" fill="#FF2BD6" opacity="0.8"></rect>';
    }).join('');
    var win = NEON_WIN.map(function (w) {
      return '<rect x="' + w[0] + '" y="' + w[1] + '" width="2.5" height="3" fill="' + WIN_COLORS[w[2]] + '"' +
        (w[3] ? ' class="cx-c-a" style="' + anim('glow', w[3], 'ease-in-out', w[4]) + '"' : '') + '></rect>';
    }).join('');
    var mask = '<mask id="' + p + 'mk"><rect width="400" height="170" fill="#FFFFFF"></rect>' +
      [[86, 2], [94, 3], [103, 4], [113, 5]].map(function (m) { return '<rect x="0" y="' + m[0] + '" width="400" height="' + m[1] + '" fill="#000"></rect>'; }).join('') + '</mask>';
    var grid = '<div class="cx-c-grid"><div class="cx-c-grid-plane"><div class="cx-c-a cx-c-grid-lines" style="' + anim('grid', 0.9, 'linear', 0) + '"></div></div><div class="cx-c-grid-glow"></div></div>';
    return bannerWrap('neon-city', ctx, '<defs>' +
      lin(p + 'ns', 0, 0, 0, 1, [[0, '#090426'], [0.55, '#3A0F5A'], [1, '#C21E8A']]) +
      lin(p + 'su', 0, 0, 0, 1, [[0, '#FFF3A8'], [0.45, '#FFB347'], [1, '#FF2BD6']]) + mask + '</defs>' +
      '<rect width="400" height="170" fill="url(#' + p + 'ns)"></rect>' +
      starField(NEON_STARS) + twinkleField(NEON_TWINKLE) +
      '<circle class="cx-c-a cx-c-blur18" cx="200" cy="96" r="70" fill="#FF2BD6" opacity="0.5" style="' + anim('glow', 3, 'ease-in-out', 0) + '"></circle>' +
      '<circle cx="200" cy="96" r="54" fill="url(#' + p + 'su)" mask="url(#' + p + 'mk)"></circle>' +
      back + front + win, grid);
  }

  var GLUT_STARS = parse('12.9,31.4,1.1,0.52 18.5,2.7,0.8,0.44 187.5,49.6,0.8,0.46 187.6,27.6,0.4,0.87 50.7,49.5,1.1,0.42 74.8,46.2,0.6,0.85 319.1,25.6,0.8,0.39 348.0,35.6,0.8,0.66 139.5,10.4,0.4,0.87 78.4,14.0,0.6,0.39 222.0,39.4,1.1,0.88 28.9,24.8,0.4,0.81 219.7,45.3,0.6,0.84 71.4,16.7,0.8,0.92 87.8,14.4,1.1,0.46 155.5,42.5,1.1,0.89 28.8,49.4,0.6,0.67 126.6,47.9,0.6,0.69');
  var GLUT_SMOKE = parse('198,14,4.9,0.0 192,22,4.1,1.2 194,22,5.7,2.4 204,14,5.8,3.6 197,22,4.2,4.8');
  var GLUT_SPARKS = parse('214,1.4,1.7,1.9 200,1.8,2.1,1.6 188,1.4,2.1,0.6 191,1.4,1.7,0.0 206,1.8,1.6,1.3 192,1.8,1.5,0.9 206,1.4,1.7,1.1 189,1.8,1.9,0.9 205,1.4,2.0,1.0 197,1.8,1.8,1.0');
  function renderGlutBanner(ctx) {
    var p = uid();
    var smoke = GLUT_SMOKE.map(function (s) {
      return '<ellipse class="cx-c-a cx-c-fb cx-c-blur5 cx-c-hide" cx="' + s[0] + '" cy="66" rx="' + s[1] + '" ry="10" fill="#5A4A48" style="' + anim('smoke', s[2], 'ease-out', s[3]) + '"></ellipse>';
    }).join('');
    // Lava: in der Vorlage wandert stroke-dashoffset; hier pulsiert die Leuchtkraft (nur opacity).
    var lava = [['M196,76 C192,96 176,104 168,126 C162,142 150,152 140,170', 3.5, '18 6', 1.6],
      ['M206,76 C212,100 228,112 234,132 C238,148 250,158 262,170', 3, '14 8', 1.9],
      ['M201,78 C203,108 196,134 204,170', 2, '10 8', 1.3]].map(function (l) {
      return '<path class="cx-c-a" d="' + l[0] + '" fill="none" stroke="url(#' + p + 'lv)" stroke-width="' + l[1] + '" stroke-linecap="round" stroke-dasharray="' + l[2] + '" style="' + anim('lava', l[3], 'ease-in-out', 0) + '"></path>';
    }).join('');
    var sparks = GLUT_SPARKS.map(function (s) {
      return '<circle class="cx-c-a cx-c-hide" cx="' + s[0] + '" cy="70" r="' + s[1] + '" fill="#FFD27A" style="filter:drop-shadow(0 0 2px #FF8A00);' + anim('spark', s[2], 'ease-out', s[3]) + '"></circle>';
    }).join('');
    return bannerWrap('glut', ctx, '<defs>' +
      lin(p + 'gs', 0, 0, 0, 1, [[0, '#120403'], [0.55, '#4A0E05'], [1, '#C2410C']]) +
      lin(p + 'vo', 0, 0, 0, 1, [[0, '#3A0F08'], [1, '#140403']]) +
      lin(p + 'lv', 0, 0, 0, 1, [[0, '#FFF1A8'], [0.4, '#FF8A00'], [1, '#FF2E00']]) +
      rad(p + 'cr', 0.5, 0.5, 0.5, [[0, '#FFF1A8'], [0.5, '#FF8A00'], [1, '#FF2E00', 0]]) + '</defs>' +
      '<rect width="400" height="170" fill="url(#' + p + 'gs)"></rect>' +
      starField(GLUT_STARS) +
      '<circle class="cx-c-a cx-c-blur22" cx="200" cy="80" r="80" fill="#FF5A00" opacity="0.45" style="' + anim('glow', 2.4, 'ease-in-out', 0) + '"></circle>' +
      smoke +
      '<path d="M0,170 L0,120 L60,96 L110,116 L150,104 L180,118 L230,108 L280,120 L330,98 L400,114 L400,170Z" fill="#2A0905"></path>' +
      '<path d="M70,170 L178,76 Q200,66 222,76 L330,170Z" fill="url(#' + p + 'vo)"></path>' +
      '<ellipse class="cx-c-a" cx="200" cy="74" rx="22" ry="6" fill="url(#' + p + 'cr)" style="' + anim('glow', 1.6, 'ease-in-out', 0) + '"></ellipse>' +
      '<g style="filter:drop-shadow(0 0 3px #FF5A00)">' + lava + '</g>' +
      sparks +
      '<path d="M0,170 L0,150 L50,140 L100,152 L160,144 L220,156 L280,142 L340,154 L400,144 L400,170Z" fill="#0D0302"></path>');
  }

  // Aurora-Banner aus Main/Cards/Profile-Aurora: Sterne auf dem Xyntal-Verlauf (reines CSS, siehe .cx-c-banner-aurora)
  function renderAuroraBanner(ctx) {
    return '<div class="cx-c-banner cx-c-banner-aurora' + (ctx && ctx.reduced ? ' cx-c-still' : '') + '" aria-hidden="true"></div>';
  }

  /* ------------------------------------------------------------------ Pakete Schiefer, Papier, Kirschblüte, Goldader, Tiefsee */

  // Schiefer: gebürsteter Metallring mit feinen Stundenmarken (statisch, seriös)
  function renderSchieferDeko(ctx) {
    var p = uid();
    var defs = '<defs>' + lin(p + 'sl', 0, 0, 1, 1, [[0, '#E1E4E8'], [0.3, '#8C939C'], [0.55, '#3E4146'], [0.8, '#9AA1A9'], [1, '#D5D9DE']]) + '</defs>';
    if (ctx && ctx.small) {
      return decoSvg('schiefer', ctx, defs + '<circle cx="110" cy="110" r="78" fill="none" stroke="url(#' + p + 'sl)" stroke-width="10"></circle>');
    }
    var ticks = '';
    for (var i = 0; i < 12; i++) {
      var a = i * 30 * Math.PI / 180, major = i % 3 === 0, ro = i === 0 ? 96 : (major ? 94 : 92);
      ticks += '<line x1="' + r1(110 + 88 * Math.sin(a)) + '" y1="' + r1(110 - 88 * Math.cos(a)) + '" x2="' + r1(110 + ro * Math.sin(a)) + '" y2="' + r1(110 - ro * Math.cos(a)) +
        '" stroke="#C3C8CE" stroke-opacity="' + (major ? 0.8 : 0.4) + '" stroke-width="' + (i === 0 ? 1.8 : 1) + '" stroke-linecap="round"></line>';
    }
    return decoSvg('schiefer', ctx, defs +
      '<circle cx="110" cy="110" r="76" fill="none" stroke="url(#' + p + 'sl)" stroke-width="3"></circle>' +
      '<circle cx="110" cy="110" r="73" fill="none" stroke="#FFFFFF" stroke-opacity="0.14" stroke-width="0.8"></circle>' +
      '<circle cx="110" cy="110" r="83" fill="none" stroke="#8C939C" stroke-opacity="0.35" stroke-width="0.8"></circle>' + ticks);
  }

  // Papier: Passepartout – heller Kartonring mit feinen Linien und Rautenzier (statisch)
  function renderPapierDeko(ctx) {
    if (ctx && ctx.small) {
      return decoSvg('papier', ctx, '<circle cx="110" cy="110" r="78" fill="none" stroke="#F4F0E6" stroke-width="10"></circle>' +
        '<circle cx="110" cy="110" r="83.5" fill="none" stroke="#8C877C" stroke-width="2"></circle>');
    }
    var diamond = function (y, s) {
      return '<g transform="translate(110 ' + y + ') rotate(45) scale(' + s + ')"><rect x="-4.5" y="-4.5" width="9" height="9" fill="#F4F0E6" stroke="#8C877C" stroke-width="1"></rect>' +
        '<rect x="-1.6" y="-1.6" width="3.2" height="3.2" fill="#8C877C"></rect></g>';
    };
    return decoSvg('papier', ctx,
      '<circle cx="110" cy="110" r="79" fill="none" stroke="#F4F0E6" stroke-width="7"></circle>' +
      '<circle cx="110" cy="110" r="75.5" fill="none" stroke="#8C877C" stroke-width="1"></circle>' +
      '<circle cx="110" cy="110" r="82.5" fill="none" stroke="#B5AFA2" stroke-width="0.8"></circle>' +
      '<circle cx="110" cy="110" r="89" fill="none" stroke="#CFC9BC" stroke-opacity="0.85" stroke-width="1" stroke-dasharray="0.6 5.2" stroke-linecap="round"></circle>' +
      diamond(31, 1) + diamond(189, 0.7));
  }

  // Goldader: Kintsugi – feiner Goldriss in einem schwarzen Band, ein Glanzlicht wandert langsam herum
  var KINTSUGI = [-3.5, 2, -1, 3.5, -2.5, 1, 4, -3, 0.5, -4, 2.5, -1.5];
  function renderGoldaderDeko(ctx) {
    var p = uid();
    var defs = '<defs>' + lin(p + 'gd', 0, 0, 1, 1, [[0, '#6B5A2A'], [0.35, '#E9CF8A'], [0.5, '#FFF4D2'], [0.7, '#C9A54E'], [1, '#6B5A2A']]) + '</defs>';
    if (ctx && ctx.small) {
      return decoSvg('goldader', ctx, defs + '<circle cx="110" cy="110" r="80" fill="none" stroke="url(#' + p + 'gd)" stroke-width="10"></circle>');
    }
    // drei Risse (Bogenstücke von–bis in Grad), nicht rundum: wirkt wie gekittetes Porzellan
    var cracks = [[18, 142], [196, 262], [292, 336]].map(function (c) {
      var pts = [];
      for (var d = c[0], i = 0; d <= c[1]; d += 9, i++) {
        var a = d * Math.PI / 180, rr = 80 + KINTSUGI[(i + c[0]) % KINTSUGI.length] * 0.8;
        pts.push(r1(110 + rr * Math.sin(a)) + ',' + r1(110 - rr * Math.cos(a)));
      }
      return '<path d="M' + pts.join(' L') + '" fill="none" stroke="url(#' + p + 'gd)" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round"></path>';
    }).join('');
    var branches = [54, 108, 225, 315].map(function (deg, k) {
      var a = deg * Math.PI / 180, r0 = 80 + KINTSUGI[Math.round(deg / 9) % KINTSUGI.length], r2 = k % 2 ? 74 : 86;
      return '<line x1="' + r1(110 + r0 * Math.sin(a)) + '" y1="' + r1(110 - r0 * Math.cos(a)) + '" x2="' + r1(110 + r2 * Math.sin(a + 0.06)) + '" y2="' + r1(110 - r2 * Math.cos(a + 0.06)) + '" stroke="#C9A54E" stroke-width="0.8"></line>';
    }).join('');
    return decoSvg('goldader', ctx, defs +
      '<circle cx="110" cy="110" r="80" fill="none" stroke="#16120A" stroke-width="12"></circle>' +
      '<circle cx="110" cy="110" r="74" fill="none" stroke="url(#' + p + 'gd)" stroke-width="1.2"></circle>' +
      '<circle cx="110" cy="110" r="86" fill="none" stroke="url(#' + p + 'gd)" stroke-opacity="0.8" stroke-width="1.2"></circle>' +
      cracks + branches +
      '<g class="cx-c-a cx-c-o110" style="' + anim('spin', 12, 'linear', 0) + '">' +
        '<path d="M96.1,31.2 A80,80 0 0 1 123.9,31.2" fill="none" stroke="#FFE7A8" stroke-width="5" stroke-linecap="round" opacity="0.5" class="cx-c-blur3"></path>' +
        '<path d="M100.3,30.6 A80,80 0 0 1 119.7,30.6" fill="none" stroke="#FFF8E6" stroke-width="1.4" stroke-linecap="round"></path></g>' +
      '<g transform="translate(110 24) scale(0.55)">' + twinkleStar('#FFF4D2', 2.6, 0) + '</g>');
  }

  // Tiefsee: Qualle mit Schirm, Mundarmen und Tentakeln; schwebt (bob) und lässt die Tentakel schwingen
  function jelly(grad, glow, bob, delay) {
    var tent = ['M-16,1 C-18,14 -12,24 -16,40', 'M-8,3 C-10,16 -4,26 -8,44', 'M8,3 C10,16 4,26 8,44', 'M16,1 C18,14 12,24 16,40'].map(function (d) {
      return '<path d="' + d + '" fill="none" stroke="#9BE7F0" stroke-opacity="0.5" stroke-width="0.8" stroke-linecap="round"></path>';
    }).join('');
    return '<g class="cx-c-a" style="' + anim('bob', bob, 'ease-in-out', delay) + '">' +
      '<circle cy="-6" r="26" fill="' + glow + '" opacity="0.28" class="cx-c-blur6"></circle>' +
      '<g class="cx-c-a cx-c-ftop" style="' + anim('tent', (bob * 0.55).toFixed(2), 'ease-in-out', delay) + '">' + tent +
        '<path d="M-3,3 C-7,12 0,18 -4,30" fill="none" stroke="#E6FCFF" stroke-opacity="0.6" stroke-width="1.6" stroke-linecap="round"></path>' +
        '<path d="M3,3 C7,13 1,20 5,32" fill="none" stroke="#E6FCFF" stroke-opacity="0.6" stroke-width="1.6" stroke-linecap="round"></path></g>' +
      '<path d="M-20,0 C-20,-26 20,-26 20,0 C15,3.5 10,-0.5 5,2.5 C0,5 -5,0.5 -10,3 C-14,4.5 -17,1.5 -20,0Z" fill="url(#' + grad + ')"></path>' +
      '<path d="M-13,-2 C-12,-16 12,-16 13,-2" fill="none" stroke="#E6FCFF" stroke-opacity="0.45" stroke-width="0.8"></path>' +
      '<ellipse cx="-6" cy="-12" rx="5" ry="2.6" fill="#FFFFFF" opacity="0.35" transform="rotate(-24 -6 -12)"></ellipse></g>';
  }
  function jellyDefs(p) {
    return rad(p + 'jb', 0.5, 0.25, 0.8, [[0, '#F2FEFF', 0.95], [0.35, '#9BE7F0', 0.8], [1, '#2E8BA6', 0.35]]) +
      rad(p + 'jv', 0.5, 0.25, 0.8, [[0, '#F6F0FF', 0.95], [0.35, '#B9A6FF', 0.75], [1, '#4B3FA6', 0.3]]);
  }
  function renderTiefseeDeko(ctx) {
    var p = uid();
    var defs = '<defs>' + lin(p + 'tr', 0, 0, 1, 1, [[0, '#B4F5FA'], [0.4, '#3FB6C9'], [1, '#1F4A5A']]) + jellyDefs(p) + '</defs>';
    if (ctx && ctx.small) {
      return decoSvg('tiefsee', ctx, defs + '<circle cx="110" cy="110" r="78" fill="none" stroke="url(#' + p + 'tr)" stroke-width="10"></circle>');
    }
    var bubbles = [[40, 168, 2.4, 2.6, 0], [30, 150, 1.6, 2.2, 0.9], [50, 186, 1.8, 3.0, 1.6], [186, 176, 1.6, 2.8, 1.2]].map(function (b) {
      return '<circle class="cx-c-a cx-c-hide" cx="' + b[0] + '" cy="' + b[1] + '" r="' + b[2] + '" fill="none" stroke="#B4F5FA" stroke-width="0.8" style="' + anim('spark', b[3], 'ease-out', b[4]) + '"></circle>';
    }).join('');
    return decoSvg('tiefsee', ctx, defs +
      '<circle cx="110" cy="110" r="78" fill="none" stroke="#3FB6C9" stroke-width="10" opacity="0.22" class="cx-c-blur6"></circle>' +
      '<circle cx="110" cy="110" r="78" fill="none" stroke="url(#' + p + 'tr)" stroke-width="2.5"></circle>' +
      '<circle cx="110" cy="110" r="85" fill="none" stroke="#5FE3F2" stroke-opacity="0.3" stroke-width="0.8" stroke-dasharray="2 6"></circle>' +
      '<g transform="translate(178 40) scale(0.62)">' + jelly(p + 'jb', '#5FE3F2', 5.5, 0) + '</g>' + bubbles);
  }

  // Effekte der neuen Pakete: alle einmalig oder ruhig; bei reduzierter Bewegung leer (fxWrap)
  function renderSchieferFx(ctx) {
    return fxWrap('schiefer', ctx, '<div class="cx-c-a cx-c-sheen" style="' + anim('sheen', 2.6, 'ease-in-out', 0.2, 1, 'both') + '"></div>');
  }
  function renderPapierFx(ctx) {
    return fxWrap('papier', ctx,
      '<span class="cx-c-a cx-c-rule cx-c-rule-top" style="' + anim('rule', 2.6, 'ease-out', 0.1, 1, 'both') + '"></span>' +
      '<span class="cx-c-a cx-c-rule cx-c-rule-bottom" style="' + anim('rule', 2.6, 'ease-out', 0.4, 1, 'both') + '"></span>');
  }
  var PETAL_S = 'M0,-6 C4,-6 6,-1 1.5,6 L0,4.5 L-1.5,6 C-6,-1 -4,-6 0,-6Z';
  // Blütenregen: left %, Größe px, Farbe, Dauer, Verzögerung
  var BLOSSOM_FX = parse('6,22,FBD9E4,4.6,0.0 18,18,F4B6CA,5.2,0.9 29,26,FBD9E4,4.2,0.4 41,19,EFA3BC,5.0,1.5 52,24,F4B6CA,4.4,0.2 63,18,FBD9E4,5.4,1.1 74,22,EFA3BC,4.8,0.6 85,19,FBD9E4,4.3,1.8 94,24,F4B6CA,5.1,0.3 12,16,F4B6CA,4.9,2.2 36,21,FBD9E4,4.5,2.6 58,16,EFA3BC,5.3,2.0 80,21,F4B6CA,4.7,2.4 47,14,FBD9E4,5.0,3.0');
  function renderKirschblueteFx(ctx) {
    var s = BLOSSOM_FX.map(function (b) {
      return '<span class="cx-c-a cx-c-lane cx-c-hide" style="' + anim('petalfx', b[3], 'linear', b[4], 1, 'both') + '">' +
        '<svg viewBox="-8 -8 16 16" width="' + b[1] + '" height="' + b[1] + '" aria-hidden="true" focusable="false" class="cx-c-petal" style="left:' + b[0] + '%">' +
        '<path class="cx-c-a cx-c-fb" d="' + PETAL_S + '" fill="#' + b[2] + '" style="' + anim('sway', 2.4, 'ease-in-out', b[4], 3) + '"></path></svg></span>';
    }).join('');
    return fxWrap('kirschbluete', ctx, s);
  }
  // Goldglanz: Glanzstreif plus Funkeln an festen Punkten (left %, top %, Größe px, Verzögerung)
  var GOLD_FX = parse('14,22,16,0.4 82,14,12,0.9 66,48,18,1.3 24,70,12,1.7 88,78,16,2.0 44,34,10,2.4');
  function renderGoldaderFx(ctx) {
    var s = GOLD_FX.map(function (g) {
      return '<svg viewBox="-12 -12 24 24" width="' + g[2] + '" height="' + g[2] + '" aria-hidden="true" focusable="false" class="cx-c-spark" style="left:' + g[0] + '%;top:' + g[1] + '%">' +
        '<g class="cx-c-a cx-c-hide" style="' + anim('pulse', 1.4, 'ease-in-out', g[3], 2, 'both') + '"><circle r="6" fill="#E9CF8A" opacity="0.4" class="cx-c-blur3"></circle>' +
        '<path d="' + STAR + '" fill="#FFF4D2"></path></g></svg>';
    }).join('');
    return fxWrap('goldader', ctx, '<div class="cx-c-a cx-c-sheen cx-c-sheen-gold" style="' + anim('sheen', 2.8, 'ease-in-out', 0.2, 1, 'both') + '"></div>' + s);
  }
  // Leuchtplankton: left %, Größe px, Farbe, Dauer, Verzögerung
  var PLANKTON = parse('8,4,9BE7F0,7.2,0.0 19,3,5FE3F2,8.4,2.1 27,5,B9C7FF,6.6,4.0 38,3,9BE7F0,7.8,1.2 46,4,5FE3F2,9.0,3.3 55,3,B4F5FA,7.0,0.6 63,5,9BE7F0,8.2,4.6 71,3,B9C7FF,7.4,2.7 79,4,5FE3F2,8.8,1.6 88,3,9BE7F0,6.8,3.8 94,5,B4F5FA,7.6,0.9 33,2,B4F5FA,8.0,5.2 59,2,5FE3F2,7.2,5.8 84,2,B9C7FF,8.6,6.1');
  function renderTiefseeFx(ctx) {
    var s = PLANKTON.map(function (q) {
      return '<span class="cx-c-a cx-c-lane cx-c-hide" style="' + anim('plankton', q[3], 'ease-in-out', q[4]) + '"><span class="cx-c-plankton" style="left:' + q[0] + '%;width:' + q[1] + 'px;height:' + q[1] + 'px;background:#' + q[2] + ';box-shadow:0 0 6px #' + q[2] + ',0 0 14px rgba(63,182,201,0.55)"></span></span>';
    }).join('');
    return fxWrap('tiefsee', ctx, s);
  }

  // Schiefer-Banner: geschichtete Schieferplatten mit feinen Lichtkanten (statisch)
  function renderSchieferBanner(ctx) {
    var p = uid();
    var edge = function (d, op, w) { return '<path d="' + d + '" fill="none" stroke="url(#' + p + 'ln)" stroke-opacity="' + op + '" stroke-width="' + w + '"></path>'; };
    return bannerWrap('schiefer', ctx, '<defs>' +
      lin(p + 'sk', 0, 0, 0, 1, [[0, '#33363B'], [1, '#1E2023']]) +
      rad(p + 'gl', 0.82, 0.05, 0.75, [[0, '#B9C0C8', 0.2], [1, '#B9C0C8', 0]]) +
      lin(p + 's1', 0, 0, 1, 0, [[0, '#3E4146'], [1, '#2A2D31']]) +
      lin(p + 's2', 0, 0, 1, 0, [[0, '#25272B'], [1, '#33363B']]) +
      lin(p + 's3', 0, 0, 1, 0, [[0, '#1A1C1F'], [1, '#212327']]) +
      lin(p + 'ln', 0, 0, 1, 0, [[0, '#DDE1E6', 0], [0.3, '#DDE1E6', 0.6], [0.75, '#DDE1E6', 0.25], [1, '#DDE1E6', 0]]) +
      '<pattern id="' + p + 'st" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-9)"><line x1="0" y1="0.5" x2="5" y2="0.5" stroke="#FFFFFF" stroke-opacity="0.035" stroke-width="0.6"></line></pattern></defs>' +
      '<rect width="400" height="170" fill="url(#' + p + 'sk)"></rect>' +
      '<rect width="400" height="170" fill="url(#' + p + 'gl)"></rect>' +
      '<path d="M0,92 L400,58 L400,170 L0,170Z" fill="url(#' + p + 's1)"></path>' +
      '<path d="M228,72.6 L400,58 L400,112Z" fill="#000000" opacity="0.14"></path>' + edge('M0,92 L400,58', 1, 0.9) +
      '<path d="M0,124 L400,100 L400,170 L0,170Z" fill="url(#' + p + 's2)"></path>' + edge('M0,124 L400,100', 0.7, 0.7) +
      '<path d="M0,148 L400,136 L400,170 L0,170Z" fill="url(#' + p + 's3)"></path>' + edge('M0,148 L400,136', 0.45, 0.6) +
      '<rect width="400" height="170" fill="url(#' + p + 'st)"></rect>');
  }

  // Papier-Banner: geripptes Büttenpapier mit Wasserzeichen-Rosette und doppelter Linie (statisch)
  function renderPapierBanner(ctx) {
    var p = uid();
    var rosette = '';
    for (var i = 0; i < 12; i++) rosette += '<ellipse cx="0" cy="0" rx="26" ry="9" fill="none" stroke="#8C877C" stroke-opacity="0.16" stroke-width="0.6" transform="rotate(' + (i * 15) + ')"></ellipse>';
    return bannerWrap('papier', ctx, '<defs>' +
      lin(p + 'pp', 0, 0, 0, 1, [[0, '#FBF8F2'], [1, '#EEE8DB']]) +
      lin(p + 'li', 0, 0, 1, 1, [[0, '#FFFFFF', 0.55], [0.5, '#FFFFFF', 0], [1, '#8C877C', 0.06]]) +
      '<pattern id="' + p + 'lp" width="6" height="2.6" patternUnits="userSpaceOnUse"><line x1="0" y1="0.4" x2="6" y2="0.4" stroke="#8C877C" stroke-opacity="0.08" stroke-width="0.45"></line></pattern>' +
      '<pattern id="' + p + 'ch" width="36" height="170" patternUnits="userSpaceOnUse"><line x1="18" y1="0" x2="18" y2="170" stroke="#8C877C" stroke-opacity="0.07" stroke-width="0.7"></line></pattern></defs>' +
      '<rect width="400" height="170" fill="url(#' + p + 'pp)"></rect>' +
      '<rect width="400" height="170" fill="url(#' + p + 'lp)"></rect>' +
      '<rect width="400" height="170" fill="url(#' + p + 'ch)"></rect>' +
      '<rect width="400" height="170" fill="url(#' + p + 'li)"></rect>' +
      '<g transform="translate(318 70)">' + rosette +
        '<circle r="34" fill="none" stroke="#8C877C" stroke-opacity="0.18" stroke-width="0.7"></circle>' +
        '<circle r="37" fill="none" stroke="#8C877C" stroke-opacity="0.12" stroke-width="0.5"></circle></g>' +
      '<line x1="28" y1="140" x2="372" y2="140" stroke="#8C877C" stroke-opacity="0.6" stroke-width="0.8"></line>' +
      '<line x1="28" y1="143.5" x2="372" y2="143.5" stroke="#8C877C" stroke-opacity="0.32" stroke-width="0.45"></line>' +
      '<g transform="translate(200 140) rotate(45)"><rect x="-2.6" y="-2.6" width="5.2" height="5.2" fill="#FBF8F2" stroke="#8C877C" stroke-width="0.7"></rect></g>');
  }

  // Kirschblüte-Banner: Abenddämmerung, blühender Zweig, Blütenblätter fallen über das Banner
  function flower(p, x, y, s, rot) {
    var f = '<g transform="translate(' + x + ' ' + y + ') rotate(' + rot + ') scale(' + s + ')">';
    for (var k = 0; k < 5; k++) f += '<path d="' + PETAL + '" fill="url(#' + p + 'pe)" transform="rotate(' + (k * 72) + ')"></path>';
    return f + '<circle r="3.2" fill="#C2557E"></circle><circle r="1.4" fill="#FFE2EC"></circle></g>';
  }
  var KB_FLOWERS = parse('40,18,0.55,10 70,30,0.45,40 88,47,0.6,5 118,30,0.5,30 146,11,0.42,60 160,53,0.5,15 180,64,0.58,50 205,38,0.48,20 230,22,0.5,45 244,47,0.42,0 346,40,0.5,25 334,24,0.4,55 368,19,0.45,35');
  var KB_BUDS = parse('56,26 100,40 134,42 194,46 252,40 356,30');
  // fallende Blütenblätter: x, y, Größe, Dauer, Verzögerung (negativ: schon unterwegs)
  var KB_FALL = parse('30,60,1.0,9.0,-1.0 70,90,0.8,10.5,-6.0 110,70,1.1,8.5,-3.2 150,110,0.9,11.0,-8.0 190,80,1.0,9.5,-4.4 230,120,0.8,10.0,-2.0 270,66,1.1,8.8,-7.1 300,104,0.9,10.8,-0.6 340,76,1.0,9.2,-5.3 380,116,0.8,11.4,-9.0 210,40,0.7,10.2,-3.8 60,130,0.9,9.6,-6.6 250,150,0.7,10.6,-1.8 130,146,0.8,9.9,-4.9');
  function renderKirschblueteBanner(ctx) {
    var p = uid();
    var branch = [['M-8,14 C40,22 76,18 112,34', 4.5], ['M112,34 C140,46 168,46 196,40 C214,36 226,38 242,46', 2.8], ['M58,20 C64,32 72,40 86,46', 1.6],
      ['M150,44 C156,56 166,62 180,64', 1.5], ['M112,34 C118,20 132,12 148,9', 1.6], ['M196,40 C204,28 214,22 230,20', 1.4],
      ['M408,4 C380,14 360,24 334,26', 3], ['M372,16 C366,28 356,36 344,40', 1.4]].map(function (b) {
      return '<path d="' + b[0] + '" fill="none" stroke="#2A141D" stroke-width="' + b[1] + '" stroke-linecap="round"></path>';
    }).join('');
    var buds = KB_BUDS.map(function (b) { return '<circle cx="' + b[0] + '" cy="' + b[1] + '" r="2.3" fill="#F5B8CB"></circle>'; }).join('');
    var fall = KB_FALL.map(function (f) {
      return '<g transform="translate(' + f[0] + ' ' + f[1] + ') scale(' + f[2] + ')"><g class="cx-c-a" style="' + anim('petal', f[3], 'linear', f[4]) + '">' +
        '<path class="cx-c-a cx-c-fb" d="' + PETAL_S + '" fill="url(#' + p + 'pe)" style="' + anim('sway', 2.6, 'ease-in-out', f[4]) + '"></path></g></g>';
    }).join('');
    return bannerWrap('kirschbluete', ctx, '<defs>' +
      lin(p + 'ks', 0, 0, 0, 1, [[0, '#2A1820'], [0.45, '#6B3F55'], [0.8, '#B9798F'], [1, '#E3B3C2']]) +
      rad(p + 'mo', 0.4, 0.35, 0.7, [[0, '#FFF6F9', 0.85], [0.7, '#F6D3DF', 0.55], [1, '#E9B3C6', 0.25]]) +
      rad(p + 'pe', 0.5, 0.8, 0.9, [[0, '#FFFFFF'], [0.5, '#FBD3E0'], [1, '#E48AAA']]) +
      lin(p + 'h1', 0, 0, 0, 1, [[0, '#5A3247'], [1, '#3A2030']]) +
      lin(p + 'h2', 0, 0, 0, 1, [[0, '#341C28'], [1, '#1E1016']]) + '</defs>' +
      '<rect width="400" height="170" fill="url(#' + p + 'ks)"></rect>' +
      '<circle cx="312" cy="50" r="34" fill="#FFE9F0" opacity="0.22" class="cx-c-blur9"></circle>' +
      '<circle cx="312" cy="50" r="15" fill="url(#' + p + 'mo)"></circle>' +
      '<path d="M0,170 L0,128 C50,116 96,134 150,124 C210,112 262,132 320,118 C356,110 380,116 400,112 L400,170Z" fill="url(#' + p + 'h1)" opacity="0.9"></path>' +
      '<path d="M0,170 L0,150 C70,138 120,156 190,146 C260,136 320,154 400,142 L400,170Z" fill="url(#' + p + 'h2)"></path>' +
      branch + buds + KB_FLOWERS.map(function (f) { return flower(p, f[0], f[1], f[2], f[3]); }).join('') + fall);
  }

  // Goldader-Banner: Goldrisse auf tiefem Schwarz; ein Glanzlicht läuft die Adern entlang (Maske)
  var VEINS = [['M-6,104 L26,98 L48,108 L80,94 L112,101 L138,86 L170,92 L198,78 L230,84 L262,70 L296,76 L330,62 L366,68 L406,56', 1.5],
    ['M-6,40 L22,46 L50,38 L76,48 L104,42 L122,50', 0.9], ['M80,94 L74,116 L86,136 L78,160 L84,176', 1], ['M198,78 L206,58 L198,40 L212,20 L206,-4', 1],
    ['M296,76 L314,96 L308,120 L330,142 L324,176', 1.2], ['M138,86 L130,66 L142,50 L134,34', 0.7], ['M262,70 L276,52 L270,34', 0.7],
    ['M48,108 L40,128 L52,150', 0.7], ['M366,68 L374,90 L364,108', 0.7], ['M150,176 L160,156 L184,150 L210,158 L236,146 L262,152', 0.8]];
  var VEIN_NODES = parse('80,94 198,78 296,76 138,86 262,70 48,108 366,68');
  var GOLD_DUST = parse('34,22,0.6,0.35 88,64,0.5,0.25 152,20,0.7,0.4 176,128,0.5,0.3 240,112,0.6,0.35 288,30,0.5,0.3 338,120,0.7,0.4 380,30,0.5,0.25 120,148,0.5,0.3 20,140,0.6,0.3');
  function renderGoldaderBanner(ctx) {
    var p = uid();
    var veins = function (stroke, extra) {
      return VEINS.map(function (v) { return '<path d="' + v[0] + '" fill="none" stroke="' + stroke + '" stroke-width="' + (extra ? v[1] + extra : v[1]) + '" stroke-linejoin="round" stroke-linecap="round"></path>'; }).join('');
    };
    var nodes = VEIN_NODES.map(function (n, i) {
      return '<circle class="cx-c-a" cx="' + n[0] + '" cy="' + n[1] + '" r="1.6" fill="#FFF4D2" style="filter:drop-shadow(0 0 3px #E9CF8A);' + anim('glow', (2.4 + (i % 3) * 0.6).toFixed(1), 'ease-in-out', +(0.4 * i).toFixed(1)) + '"></circle>';
    }).join('');
    var dust = GOLD_DUST.map(function (d) { return '<circle cx="' + d[0] + '" cy="' + d[1] + '" r="' + d[2] + '" fill="#E9CF8A" opacity="' + d[3] + '"></circle>'; }).join('');
    return bannerWrap('goldader', ctx, '<defs>' +
      rad(p + 'bg', 0.5, 0.55, 0.75, [[0, '#2A2312'], [0.55, '#14110A'], [1, '#070604']]) +
      lin(p + 'gv', 0, 0, 1, 0, [[0, '#6B5A2A'], [0.3, '#C9A54E'], [0.5, '#F6E3A6'], [0.7, '#C9A54E'], [1, '#6B5A2A']]) +
      lin(p + 'gl', 0, 0, 1, 0, [[0, '#FFF4D2', 0], [0.5, '#FFFAEC', 1], [1, '#FFF4D2', 0]]) +
      '<mask id="' + p + 'mk"><rect width="400" height="170" fill="#000000"></rect>' + veins('#FFFFFF', 1.6) + '</mask></defs>' +
      '<rect width="400" height="170" fill="url(#' + p + 'bg)"></rect>' + dust +
      '<g class="cx-c-blur3" opacity="0.5">' + veins('#C9A54E', 2) + '</g>' +
      veins('url(#' + p + 'gv)') +
      '<g mask="url(#' + p + 'mk)"><g transform="skewX(-20)"><rect class="cx-c-a" x="-190" y="0" width="110" height="170" fill="url(#' + p + 'gl)" style="' + anim('glint', 8, 'ease-in-out', 1) + '"></rect></g></g>' +
      nodes);
  }

  // Tiefsee-Banner: Lichtstrahlen von oben, schwebende Quallen, Leuchtpartikel, dunkler Grund
  var DEEP_DOTS = parse('20,30,0.8,0.5 54,96,0.6,0.4 140,24,0.7,0.45 168,88,0.5,0.35 196,30,0.9,0.5 262,82,0.6,0.4 342,104,0.8,0.45 376,40,0.6,0.35 120,124,0.7,0.4 360,140,0.5,0.3 250,20,0.5,0.35 310,120,0.6,0.4');
  var DEEP_FLOAT = parse('66,40,1.2,6.0,-1.0 236,58,1.0,7.0,-3.0 330,90,1.1,6.5,-5.0 150,70,0.9,7.5,-2.0 384,74,1.0,6.8,-4.0');
  function renderTiefseeBanner(ctx) {
    var p = uid();
    var rays = [['M120,-10 L150,-10 L214,170 L152,170Z', 7, 0], ['M204,-10 L220,-10 L262,170 L226,170Z', 8.5, -3], ['M290,-10 L326,-10 L356,170 L298,170Z', 9.5, -6]].map(function (r) {
      return '<path class="cx-c-a" d="' + r[0] + '" fill="url(#' + p + 'ry)" style="' + anim('glow', r[1], 'ease-in-out', r[2]) + '"></path>';
    }).join('');
    var dots = DEEP_DOTS.map(function (d) { return '<circle cx="' + d[0] + '" cy="' + d[1] + '" r="' + d[2] + '" fill="#9BE7F0" opacity="' + d[3] + '"></circle>'; }).join('');
    var floaters = DEEP_FLOAT.map(function (f) {
      return '<circle class="cx-c-a" cx="' + f[0] + '" cy="' + f[1] + '" r="' + f[2] + '" fill="#B4F5FA" style="filter:drop-shadow(0 0 3px #5FE3F2);' + anim('float', f[3], 'ease-in-out', f[4]) + '"></circle>';
    }).join('');
    var weed = ['M24,170 C20,156 30,148 24,132 C20,122 26,116 24,108', 'M34,170 C38,158 30,150 36,138', 'M368,170 C372,154 362,146 368,128 C372,118 366,112 368,104', 'M380,170 C376,160 384,152 380,142'].map(function (d, i) {
      return '<path class="cx-c-a cx-c-fbb" d="' + d + '" fill="none" stroke="#0E2129" stroke-width="' + (i % 2 ? 2 : 2.6) + '" stroke-linecap="round" style="' + anim('tent', (4 + i * 0.7).toFixed(1), 'ease-in-out', -i) + '"></path>';
    }).join('');
    var jellies = [[96, 64, 1.1, 'jb', '#5FE3F2', 6, -1], [300, 46, 0.8, 'jv', '#9B8CFF', 7.5, -3], [232, 112, 0.5, 'jb', '#5FE3F2', 5.5, -2], [40, 118, 0.38, 'jv', '#9B8CFF', 6.5, -4]].map(function (j) {
      return '<g transform="translate(' + j[0] + ' ' + j[1] + ') scale(' + j[2] + ')">' + jelly(p + j[3], j[4], j[5], j[6]) + '</g>';
    }).join('');
    return bannerWrap('tiefsee', ctx, '<defs>' +
      lin(p + 'ds', 0, 0, 0, 1, [[0, '#1F4A5A'], [0.45, '#12303C'], [1, '#071118']]) +
      lin(p + 'ry', 0, 0, 0, 1, [[0, '#BFF6FF', 0.2], [1, '#BFF6FF', 0]]) + jellyDefs(p) + '</defs>' +
      '<rect width="400" height="170" fill="url(#' + p + 'ds)"></rect>' +
      '<g class="cx-c-blur5">' + rays + '</g>' + dots + jellies + floaters +
      '<path d="M0,170 L0,152 C30,146 60,156 96,150 C140,143 170,158 214,152 C260,146 300,158 340,150 C366,145 386,150 400,148 L400,170Z" fill="#050C10"></path>' + weed);
  }

  /* ------------------------------------------------------------------ Kirschblüte, Erweiterung (Sakura-Set) */
  // Vorlage: Kartenrahmen.dc.html und Rahmen.dc.html (Sakura-Set). Farben: Yoru #2A1530, Pflaume #6E2F57, Beni #C2416B,
  // Sakura #F4B6C8, Sakura hell #F9D3DE, Kin #D9A766. Die Karte schneidet ab (overflow:hidden, Radius 30): die Rahmen
  // zeichnen darum innen an der Kante statt außen. Bewegung: Klasse cx-c-a (prefers-reduced-motion, cx-still).
  var KB_PETAL5 = 'M20 20C13 14 13 6 17 3L20 6L23 3C27 6 27 14 20 20Z';   // Blütenblatt im 40er-Feld, 5× um 72°
  var KB_PETAL1 = 'M10 21C3 15 2 7 6 1L10 4L14 1C18 7 17 15 10 21Z';      // einzelnes Blatt im 20×22-Feld
  var KB_IMG = '/assets/cosmetics/kirschbluete/';
  // Fünfblättrige Blüte, Mitte (0,0), Durchmesser d
  function kbBlossom(fill, core, d, coreR) {
    var s = '<g transform="scale(' + (d / 40) + ') translate(-20 -20)"><g fill="' + fill + '">';
    for (var k = 0; k < 5; k++) s += '<path d="' + KB_PETAL5 + '"' + (k ? ' transform="rotate(' + (k * 72) + ' 20 20)"' : '') + '></path>';
    return s + '</g><circle cx="20" cy="20" r="' + (coreR || 3.4) + '" fill="' + core + '"></circle></g>';
  }
  function kbBlossomSvg(cls, fill, core) {
    return '<svg class="' + cls + '" viewBox="-20 -20 40 40" aria-hidden="true" focusable="false">' + kbBlossom(fill, core, 40) + '</svg>';
  }

  // Rahmen: Markup in der Rahmen-Ebene (cosmetics.js attachFrame), Maße und Bewegung in cosmetics-code.css.
  // Hülle ohne eigene Box (display:contents); ctx.reduced hält die Bewegung an wie bei den übrigen Teilen.
  function kbFrame(fn) {
    return function (ctx) {
      return '<span class="cx-c-kbwrap' + (ctx && ctx.reduced ? ' cx-c-still' : '') + '" aria-hidden="true" style="display:contents">' + fn() + '</span>';
    };
  }
  function renderKbGoldfaden() {
    return ['tl', 'tr', 'bl', 'br'].map(function (c) {
      return '<span class="cx-c-kb-corner cx-c-kb-' + c + '">' + kbBlossomSvg('cx-c-a cx-c-kb-breathe', '#D9A766', '#2A1530') + '</span>';
    }).join('');
  }
  function renderKbGirlande() {
    return '<span class="cx-c-a cx-c-kb-garland"></span><span class="cx-c-kb-garland-b"></span>';
  }
  function renderKbEckzweige() {
    return '<span class="cx-c-kb-branch cx-c-kb-branch-tl"></span><span class="cx-c-kb-branch cx-c-kb-branch-br"></span>';
  }
  function renderKbKamon() {
    return '<span class="cx-c-kb-seal cx-c-kb-seal-top"></span><span class="cx-c-kb-seal cx-c-kb-seal-bottom"></span>';
  }
  function renderKbBluetenkette() {
    return '<span class="cx-c-kb-chain cx-c-kb-chain-t"></span><span class="cx-c-kb-chain cx-c-kb-chain-b"></span>' +
      '<span class="cx-c-kb-chain cx-c-kb-chain-l"></span><span class="cx-c-kb-chain cx-c-kb-chain-r"></span>';
  }
  // Wehende Blätter: left %, top %, Breite px, Farbe, Dauer s, Verzögerung s
  var KB_DRIFT = parse('12,4,14,F4B6C8,7,0 74,0,11,F4B6C8,9,-3 60,40,12,F9D3DE,8,-5');
  function renderKbLeuchtrahmen() {
    var petals = KB_DRIFT.map(function (d) {
      return '<span class="cx-c-a cx-c-kb-drift" style="left:' + d[0] + '%;top:' + d[1] + '%;' + anim('kbdrift', d[4], 'linear', d[5]) + '">' +
        '<svg viewBox="0 0 20 22" width="' + d[2] + '" height="' + Math.round(d[2] * 1.1) + '" aria-hidden="true" focusable="false"><path d="' + KB_PETAL1 + '" fill="#' + d[3] + '"></path></svg></span>';
    }).join('');
    return '<span class="cx-c-kb-glow"></span><span class="cx-c-kb-ring"><i class="cx-c-a"></i></span>' + petals;
  }

  // Avatar-Dekos: viewBox 220, Avatar-Radius 70 (Deko = Avatar × 1,57) – Maße der Vorlage (Avatar 140 px) passen 1:1
  function kbRingBlossoms(r, n, d, fill, core) {
    var s = '';
    for (var i = 0; i < n; i++) {
      var a = (-90 + i * 360 / n) * Math.PI / 180;
      s += '<g transform="translate(' + r1(110 + r * Math.cos(a)) + ' ' + r1(110 + r * Math.sin(a)) + ')">' + kbBlossom(fill, core, d, 3.2) + '</g>';
    }
    return s;
  }
  function renderKbBluetenkranz(ctx) {
    if (ctx && ctx.small) {
      return decoSvg('kb-bluetenkranz', ctx, '<circle cx="110" cy="110" r="80" fill="none" stroke="#D9A766" stroke-width="10"></circle>' +
        '<g transform="translate(110 30)">' + kbBlossom('#F4B6C8', '#D9A766', 60, 3.2) + '</g>');
    }
    return decoSvg('kb-bluetenkranz', ctx,
      '<circle cx="110" cy="110" r="80" fill="none" stroke="#D9A766" stroke-width="1.5"></circle>' +
      '<g class="cx-c-a cx-c-o110" style="' + anim('spin', 40, 'linear', 0) + '">' + kbRingBlossoms(80, 5, 24, '#F4B6C8', '#D9A766') + '</g>');
  }
  function renderKbZweig(ctx) {
    var p = uid();
    var ring = '<defs>' + lin(p + 'zr', 0.18, 0.05, 0.82, 0.95, [[0, '#F4B6C8'], [1, '#C2416B']]) + '</defs>' +
      '<circle cx="110" cy="110" r="72" fill="none" stroke="url(#' + p + 'zr)" stroke-width="' + (ctx && ctx.small ? 12 : 4) + '"></circle>';
    if (ctx && ctx.small) return decoSvg('kb-zweig', ctx, ring);
    // Zweig 96 × 96 unten rechts (Vorlage: right −42, bottom −22 am 140er-Avatar), gespiegelt, Stiel unten rechts;
    // wiegt sich um den Stiel ±4° in 4,5 s hin und her
    return decoSvg('kb-zweig', ctx, ring +
      '<g class="cx-c-a cx-c-kb-sway" style="' + anim('kbsway', 4.5, 'ease-in-out', 0, 'infinite alternate') + '">' +
      '<image href="' + KB_IMG + 'zweig@2x.webp" x="126" y="106" width="96" height="96" transform="translate(348 0) scale(-1 1)"></image></g>');
  }
  function renderKbGluehen(ctx) {
    var p = uid();
    // Farbring als 48 Bogenstücke (SVG kennt keinen Conic-Verlauf): Sakura → Beni → Kin → Sakura
    var cols = [[0xF4, 0xB6, 0xC8], [0xC2, 0x41, 0x6B], [0xD9, 0xA7, 0x66], [0xF4, 0xB6, 0xC8]];
    var n = 48, R = 74.5, arcs = '';
    for (var i = 0; i < n; i++) {
      var t = i / n * 3, k = Math.floor(t), f = t - k, c0 = cols[k], c1 = cols[k + 1];
      var hex = '#' + [0, 1, 2].map(function (j) { var v = Math.round(c0[j] + (c1[j] - c0[j]) * f); return (v < 16 ? '0' : '') + v.toString(16); }).join('');
      var a0 = (-90 + i * 360 / n) * Math.PI / 180, a1 = (-90 + (i + 1.15) * 360 / n) * Math.PI / 180;
      arcs += '<path d="M' + r1(110 + R * Math.cos(a0)) + ',' + r1(110 + R * Math.sin(a0)) + ' A' + R + ',' + R + ' 0 0 1 ' + r1(110 + R * Math.cos(a1)) + ',' + r1(110 + R * Math.sin(a1)) + '" fill="none" stroke="' + hex + '" stroke-width="5"></path>';
    }
    if (ctx && ctx.small) return decoSvg('kb-gluehen', ctx, arcs.replace(/stroke-width="5"/g, 'stroke-width="12"'));
    return decoSvg('kb-gluehen', ctx, '<defs>' + rad(p + 'gl', 0.5, 0.5, 0.5, [[0, '#F4B6C8', 0], [0.77, '#F4B6C8', 0], [0.78, '#F4B6C8', 0.45], [1, '#F4B6C8', 0]]) + '</defs>' +
      '<circle class="cx-c-a" cx="110" cy="110" r="90" fill="url(#' + p + 'gl)" style="' + anim('kbpulse', 3, 'ease-in-out', 0) + '"></circle>' +
      '<g class="cx-c-a cx-c-o110" style="' + anim('spin', 6, 'linear', 0) + '">' + arcs + '</g>' +
      '<circle cx="110" cy="110" r="71" fill="none" stroke="#2A1530" stroke-width="2"></circle>');
  }
  function renderKbOrbit(ctx) {
    var ring = '<circle cx="110" cy="110" r="71" fill="none" stroke="#F4B6C8" stroke-width="' + (ctx && ctx.small ? 10 : 2) + '"></circle>';
    if (ctx && ctx.small) return decoSvg('kb-orbit', ctx, ring);
    // drei Blätter auf eigenen Bahnen: Radius, Drehung, Größe, Dauer, Richtung
    var orbits = [[83, 0, 1, 9, 'spin'], [79, 140, 1, 13, 'spin-r'], [87, 250, 0.8, 17, 'spin']].map(function (o) {
      return '<g class="cx-c-a cx-c-o110" style="' + anim(o[4], o[3], 'linear', 0) + '"><g transform="translate(110 ' + (110 - o[0]) + ') rotate(' + o[1] + ') scale(' + (0.8 * o[2]) + ') translate(-10 -11)">' +
        '<path d="' + KB_PETAL1 + '" fill="#F4B6C8"></path></g></g>';
    }).join('');
    return decoSvg('kb-orbit', ctx, ring + orbits);
  }

  /* ------------------------------------------------------------------ Registrierung */

  var items = [];
  function deco(id, name, render, animated) {
    items.push({ id: 'code.deko.' + id, packId: null, type: 'avatarDecoration', name: name, component: 'cosmetics-code:deko.' + id, source: 'code', areas: ['avatar'], animated: animated !== false, price: PRICE, render: render });
  }
  // render/areas optional: Rahmen mit eigenem Markup (Ornamente) und nur für bestimmte Flächen
  function frame(id, name, animated, render, areas) {
    var it = { id: 'code.rahmen.' + id, packId: null, type: 'frame', name: name, component: 'cosmetics-code:rahmen.' + id, source: 'code', areas: (areas || FRAME_AREAS).slice(), animated: animated, price: PRICE, className: 'cx-c-f-' + id };
    if (render) it.render = render;
    items.push(it);
  }
  function effect(id, name, render) {
    items.push({ id: 'code.effekt.' + id, packId: null, type: 'profileEffect', name: name, component: 'cosmetics-code:effekt.' + id, source: 'code', areas: LOOK_AREAS.slice(), animated: true, price: PRICE, render: render });
  }
  function banner(id, name, render, animated) {
    items.push({ id: 'code.banner.' + id, packId: null, type: 'banner', name: name, component: 'cosmetics-code:banner.' + id, source: 'code', areas: ['banner', 'publicPage', 'nameplate'], animated: animated, price: PRICE, render: render });
  }
  function theme(id, name, vars) {
    items.push({ id: 'theme.' + id, packId: null, type: 'theme', name: name, component: 'cosmetics-code:theme.' + id, source: 'code', areas: LOOK_AREAS.slice(), animated: false, price: PRICE, vars: vars });
  }

  deco('orbit', 'Orbit', renderOrbit);
  deco('sternenkrone', 'Sternenkrone', renderSternenkrone);
  deco('flammenring', 'Flammenring', renderFlammenring);
  deco('cyber-halo', 'Cyber-Halo', renderCyberHalo);
  deco('kirschbluete', 'Kirschblüte', renderKirschbluete);
  deco('goldlorbeer', 'Goldlorbeer', renderGoldlorbeer);
  deco('aurora-ring', 'Aurora-Ring', renderAuroraRing, false);
  deco('schiefer', 'Schieferring', renderSchieferDeko, false);
  deco('papier', 'Passepartout', renderPapierDeko, false);
  deco('goldader', 'Kintsugi-Ring', renderGoldaderDeko);
  deco('tiefsee', 'Qualle', renderTiefseeDeko);
  deco('kb-bluetenkranz', 'Blütenkranz', renderKbBluetenkranz);
  deco('kb-zweig', 'Zweig', renderKbZweig);
  deco('kb-gluehen', 'Hanami-Glühen', renderKbGluehen);
  deco('kb-orbit', 'Blütenblatt-Orbit', renderKbOrbit);

  frame('aurora-glow', 'Aurora Glow', true);
  frame('gold-filigran', 'Gold-Filigran', false);
  frame('neon-circuit', 'Neon Circuit', true);
  frame('prisma', 'Prisma', true);
  frame('magma', 'Magma', true);
  frame('8-bit', '8-Bit', false);
  frame('nordlicht', 'Nordlicht – Rahmen', true);
  frame('neon-city', 'Neon City – Rahmen', true);
  frame('glut', 'Glut – Rahmen', true);
  frame('schiefer', 'Schiefer – Rahmen', false);
  frame('papier', 'Papier – Rahmen', false);
  frame('kirschbluete', 'Kirschblüte – Rahmen', true);
  frame('goldader', 'Goldader – Rahmen', true);
  frame('tiefsee', 'Tiefsee – Rahmen', true);
  // Kirschblüte-Erweiterung: Kartenrahmen, nur für die Karte (Ornamente brauchen die hohe Kartenfläche)
  frame('kb-goldfaden', 'Goldfaden', true, kbFrame(renderKbGoldfaden), ['card']);
  frame('kb-girlande', 'Girlande', true, kbFrame(renderKbGirlande), ['card']);
  frame('kb-eckzweige', 'Eckzweige', false, kbFrame(renderKbEckzweige), ['card']);
  frame('kb-kamon', 'Kamon-Siegel', false, kbFrame(renderKbKamon), ['card']);
  frame('kb-bluetenkette', 'Blütenkette', false, kbFrame(renderKbBluetenkette), ['card']);
  frame('kb-leuchtrahmen', 'Leuchtrahmen', true, kbFrame(renderKbLeuchtrahmen), ['card']);

  effect('aurora-welle', 'Aurora-Welle', renderAuroraWelle);
  effect('sternenregen', 'Sternenregen', renderSternenregen);
  effect('glitch-scan', 'Glitch-Scan', renderGlitchScan);
  effect('goldstaub', 'Goldstaub', renderGoldstaub);
  effect('nordlicht', 'Nordlicht – Sternenfunkeln', renderNordlichtFx);
  effect('neon-city', 'Neon City – Datenregen', renderNeonCityFx);
  effect('glut', 'Glut – Funkenflug', renderGlutFx);
  effect('schiefer', 'Schiefer – Lichtkante', renderSchieferFx);
  effect('papier', 'Papier – Federstrich', renderPapierFx);
  effect('kirschbluete', 'Kirschblüte – Blütenregen', renderKirschblueteFx);
  effect('goldader', 'Goldader – Goldglanz', renderGoldaderFx);
  effect('tiefsee', 'Tiefsee – Leuchtplankton', renderTiefseeFx);

  banner('aurora', 'Aurora – Banner', renderAuroraBanner, false);
  banner('nordlicht', 'Nordlicht – Banner', renderNordlichtBanner, true);
  banner('neon-city', 'Neon City – Banner', renderNeonCityBanner, true);
  banner('glut', 'Glut – Banner', renderGlutBanner, true);
  banner('schiefer', 'Schiefer – Banner', renderSchieferBanner, false);
  banner('papier', 'Papier – Banner', renderPapierBanner, false);
  banner('kirschbluete', 'Kirschblüte – Banner', renderKirschblueteBanner, true);
  banner('goldader', 'Goldader – Banner', renderGoldaderBanner, true);
  banner('tiefsee', 'Tiefsee – Banner', renderTiefseeBanner, true);

  theme('aurora', 'Aurora', {
    '--cx-bg': '#0D0B1A', '--cx-surface': '#151228', '--cx-accent': '#B44CFF', '--cx-accent2': '#22D3EE',
    '--cx-name-shimmer': 'linear-gradient(90deg,#FFFFFF 0%,#E0B8FF 25%,#A5EEFA 50%,#E0B8FF 75%,#FFFFFF 100%)',
    '--cx-surface-gradient': 'linear-gradient(180deg,rgba(180,76,255,0.12) 0%,rgba(21,18,40,0) 60%)'
  });
  theme('nordlicht', 'Nordlicht', {
    '--cx-bg': '#07060F', '--cx-surface': '#0B0A24', '--cx-accent': '#B44CFF', '--cx-accent2': '#22D3EE',
    '--cx-name-shimmer': 'linear-gradient(90deg,#FFFFFF 0%,#D9C2FF 25%,#7FF3FF 50%,#D9C2FF 75%,#FFFFFF 100%)',
    '--cx-surface-gradient': 'linear-gradient(180deg,rgba(90,50,200,0.55) 0%,rgba(20,30,110,0.6) 45%,rgba(8,60,90,0.65) 100%)'
  });
  theme('neon-city', 'Neon City', {
    '--cx-bg': '#07060F', '--cx-surface': '#07061A', '--cx-accent': '#FF2BD6', '--cx-accent2': '#22D3EE',
    '--cx-name-shimmer': 'linear-gradient(90deg,#A5F6FF 0%,#FF8BEA 33%,#FFD36E 50%,#FF8BEA 66%,#A5F6FF 100%)',
    '--cx-surface-gradient': 'linear-gradient(180deg,rgba(0,160,200,0.35) 0%,rgba(50,30,180,0.45) 50%,rgba(200,20,150,0.5) 100%)'
  });
  theme('glut', 'Glut', {
    '--cx-bg': '#07060F', '--cx-surface': '#140605', '--cx-accent': '#FF8A00', '--cx-accent2': '#FF4D00',
    '--cx-name-shimmer': 'linear-gradient(90deg,#FFFBEA 0%,#FFD27A 25%,#FF8A00 50%,#FFD27A 75%,#FFFBEA 100%)',
    '--cx-surface-gradient': 'linear-gradient(180deg,rgba(200,80,10,0.5) 0%,rgba(120,20,5,0.55) 50%,rgba(40,5,3,0.7) 100%)'
  });
  theme('schiefer', 'Schiefer', {
    '--cx-bg': '#141517', '--cx-surface': '#1E2023', '--cx-accent': '#A3AAB2', '--cx-accent2': '#5C6168',
    '--cx-name-shimmer': 'linear-gradient(90deg,#FFFFFF 0%,#D9DDE2 25%,#A9B0B8 50%,#D9DDE2 75%,#FFFFFF 100%)',
    '--cx-surface-gradient': 'linear-gradient(180deg,rgba(74,77,82,0.55) 0%,rgba(42,45,49,0.35) 45%,rgba(20,21,23,0.6) 100%)'
  });
  // Helles Thema: eigene Textfarben (Kontrast WCAG AA auf #FAF7F0 … #EDE7DA), überschreiben die dunklen der Karte
  theme('papier', 'Papier', {
    '--cx-bg': '#EDE7DA', '--cx-surface': '#FAF7F0', '--cx-accent': '#6F6A60', '--cx-accent2': '#3A3833',
    '--cx-name-shimmer': 'linear-gradient(90deg,#1F1D1A 0%,#3A3833 25%,#5E594F 50%,#3A3833 75%,#1F1D1A 100%)',
    '--cx-surface-gradient': 'linear-gradient(180deg,rgba(255,255,255,0.7) 0%,rgba(250,247,240,0) 55%,rgba(140,135,124,0.1) 100%)',
    '--mc-text': '#1F1D1A', '--mc-text2': '#3A3833', '--mc-text3': '#5A554B',
    '--mc-chip': 'rgba(58,56,51,0.07)', '--mc-panel': 'rgba(58,56,51,0.05)', '--mc-line': 'rgba(58,56,51,0.14)', '--mc-track': 'rgba(58,56,51,0.12)'
  });
  theme('kirschbluete', 'Kirschblüte', {
    '--cx-bg': '#120A0E', '--cx-surface': '#2A1820', '--cx-accent': '#F2A7C0', '--cx-accent2': '#B5678A',
    '--cx-name-shimmer': 'linear-gradient(90deg,#FFFFFF 0%,#FBD9E4 25%,#F2A7C0 50%,#FBD9E4 75%,#FFFFFF 100%)',
    '--cx-surface-gradient': 'linear-gradient(180deg,rgba(107,63,85,0.6) 0%,rgba(60,32,46,0.45) 50%,rgba(26,14,20,0.7) 100%)'
  });
  theme('goldader', 'Goldader', {
    '--cx-bg': '#0A0805', '--cx-surface': '#14110A', '--cx-accent': '#E9CF8A', '--cx-accent2': '#8C7432',
    '--cx-name-shimmer': 'linear-gradient(90deg,#FFF8E6 0%,#F6E3A6 25%,#C9A54E 50%,#F6E3A6 75%,#FFF8E6 100%)',
    '--cx-surface-gradient': 'linear-gradient(180deg,rgba(107,90,42,0.35) 0%,rgba(34,29,16,0.4) 45%,rgba(8,7,4,0.7) 100%)'
  });
  theme('tiefsee', 'Tiefsee', {
    '--cx-bg': '#060D11', '--cx-surface': '#0F1E26', '--cx-accent': '#5FE3F2', '--cx-accent2': '#2E6FA6',
    '--cx-name-shimmer': 'linear-gradient(90deg,#F2FEFF 0%,#B4F5FA 25%,#5FE3F2 50%,#B4F5FA 75%,#F2FEFF 100%)',
    '--cx-surface-gradient': 'linear-gradient(180deg,rgba(31,74,90,0.6) 0%,rgba(18,48,60,0.5) 50%,rgba(6,13,17,0.7) 100%)'
  });

  var packs = [
    { id: 'pack.aurora', name: 'Aurora', items: ['theme.aurora', 'code.rahmen.aurora-glow', 'code.effekt.aurora-welle', 'code.deko.aurora-ring', 'code.banner.aurora'], price: PRICE },
    { id: 'pack.nordlicht', name: 'Nordlicht', items: ['theme.nordlicht', 'code.rahmen.nordlicht', 'code.effekt.nordlicht', 'code.deko.orbit', 'code.banner.nordlicht'], price: PRICE },
    { id: 'pack.neon-city', name: 'Neon City', items: ['theme.neon-city', 'code.rahmen.neon-city', 'code.effekt.neon-city', 'code.deko.cyber-halo', 'code.banner.neon-city'], price: PRICE },
    { id: 'pack.glut', name: 'Glut', items: ['theme.glut', 'code.rahmen.glut', 'code.effekt.glut', 'code.deko.flammenring', 'code.banner.glut'], price: PRICE },
    { id: 'pack.schiefer', name: 'Schiefer', items: ['theme.schiefer', 'code.rahmen.schiefer', 'code.effekt.schiefer', 'code.deko.schiefer', 'code.banner.schiefer'], price: PRICE },
    { id: 'pack.papier', name: 'Papier', items: ['theme.papier', 'code.rahmen.papier', 'code.effekt.papier', 'code.deko.papier', 'code.banner.papier'], price: PRICE },
    { id: 'pack.kirschbluete', name: 'Kirschblüte', items: ['theme.kirschbluete', 'code.rahmen.kirschbluete', 'code.effekt.kirschbluete', 'code.deko.kirschbluete', 'code.banner.kirschbluete',
      'code.rahmen.kb-goldfaden', 'code.rahmen.kb-girlande', 'code.rahmen.kb-eckzweige', 'code.rahmen.kb-kamon', 'code.rahmen.kb-bluetenkette', 'code.rahmen.kb-leuchtrahmen',
      'code.deko.kb-bluetenkranz', 'code.deko.kb-zweig', 'code.deko.kb-gluehen', 'code.deko.kb-orbit'], price: PRICE },
    { id: 'pack.goldader', name: 'Goldader', items: ['theme.goldader', 'code.rahmen.goldader', 'code.effekt.goldader', 'code.deko.goldader', 'code.banner.goldader'], price: PRICE },
    { id: 'pack.tiefsee', name: 'Tiefsee', items: ['theme.tiefsee', 'code.rahmen.tiefsee', 'code.effekt.tiefsee', 'code.deko.tiefsee', 'code.banner.tiefsee'], price: PRICE }
  ];
  // Teile aus einem Paket bekommen dessen packId; reine Einzelteile behalten packId null.
  packs.forEach(function (pk) {
    pk.items.forEach(function (id) {
      items.forEach(function (it) { if (it.id === id) it.packId = pk.id; });
    });
  });

  var api = window.XyntalCosmetics;
  var queue = function () {
    return (window.XyntalCosmeticsQueue = Array.isArray(window.XyntalCosmeticsQueue) ? window.XyntalCosmeticsQueue : []);
  };
  if (api && typeof api.register === 'function') items.forEach(function (it) { api.register(it); });
  else items.forEach(function (it) { it.kind = 'item'; queue().push(it); });
  // Pakete: direkt, wenn die Engine registerPack kennt, sonst über die Warteschlange
  if (api && typeof api.registerPack === 'function') packs.forEach(function (pk) { api.registerPack(pk); });
  else packs.forEach(function (pk) { pk.kind = 'pack'; queue().push(pk); });
})();
