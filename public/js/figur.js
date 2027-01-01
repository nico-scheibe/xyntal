// Spielt Filme von Xyno und Lutz mit durchsichtigem Hintergrund in ein <canvas>.
// Jeder Film (/assets/film, Quelle: tools/maskottchen) zeigt oben das Bild und unten die Deckkraft, WebGL setzt beides zusammen.
// Alle Bewegungen beginnen und enden in derselben Ruhehaltung, deshalb passen sie ohne Sprung aneinander.
// Ohne WebGL, ohne Film oder mit „Bewegung reduzieren“ bleibt das Standbild.
(() => {
  if (window.XyntalFigur) return;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ENDE = document.createElement("video").canPlayType('video/mp4; codecs="avc1.640028"') ? "mp4" : "webm", ART = ENDE === "mp4" ? "video/mp4" : "video/webm";
  // Als Blob geladen: Der Server liefert keine Teilstücke, die Safari bei Filmen sonst verlangt.
  const dateien = new Map();
  const hole = (pfad) => {
    if (!dateien.has(pfad)) dateien.set(pfad, fetch(pfad).then((r) => { if (!r.ok) throw new Error(pfad); return r.arrayBuffer(); }).then((b) => URL.createObjectURL(new Blob([b], { type: ART }))).catch((e) => { dateien.delete(pfad); throw e; }));
    return dateien.get(pfad);
  };
  const ECKEN = "attribute vec2 p;varying vec2 u;uniform vec4 o;uniform float s;void main(){u=vec2((p.x*s+1.)*.5,(1.-p.y)*.5);gl_Position=vec4(p*o.xy+o.zw,0.,1.);}";
  const FARBE = "precision mediump float;varying vec2 u;uniform sampler2D t;uniform float film;void main(){if(film>.5){float y=clamp(u.y*.5,.0008,.4992);vec3 c=texture2D(t,vec2(u.x,y)).rgb;float a=texture2D(t,vec2(u.x,y+.5)).g;a=clamp((a-.015)/.97,0.,1.);gl_FragColor=vec4(min(c,vec3(a)),a);}else gl_FragColor=texture2D(t,u);}";

  // wurzel: Ordner der Filme. passt(name): { b, x, y } Kantenlänge und Mitte im Canvas (0 bis 1), ohne Angabe das ganze Canvas.
  window.XyntalFigur = (canvas, { wurzel = "/assets/film/", version = 1, passt = null } = {}) => {
    const gl = calm ? null : canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false, powerPreference: "low-power" });
    const zwei = gl ? null : canvas.getContext("2d");
    const quelle = (name, e) => `${wurzel}${name}.${e}?v=${version}`;
    let film = null, fertig = null, bis = 0, raf = 0, sichtbar = true, auftrag = 0, spiegel = false, letzte = null, zeit = -1, orte = null;

    function richte() {
      const bau = (art, text) => { const s = gl.createShader(art); gl.shaderSource(s, text); gl.compileShader(s); return s; };
      const p = gl.createProgram(); gl.attachShader(p, bau(gl.VERTEX_SHADER, ECKEN)); gl.attachShader(p, bau(gl.FRAGMENT_SHADER, FARBE)); gl.linkProgram(p); gl.useProgram(p);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(p, "p"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      for (const [k, w] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, w);
      orte = { o: gl.getUniformLocation(p, "o"), s: gl.getUniformLocation(p, "s"), film: gl.getUniformLocation(p, "film") };
      gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0);
    }
    function male(bild, istFilm, name) {
      const q = passt ? passt(name) : { b: 1, x: .5, y: .5 }, W = canvas.width, H = canvas.height, k = q.b * W;
      letzte = [bild, istFilm, name];
      if (zwei) { zwei.setTransform(1, 0, 0, 1, 0, 0); zwei.clearRect(0, 0, W, H); if (spiegel) zwei.setTransform(-1, 0, 0, 1, W, 0); zwei.drawImage(bild, q.x * W - k / 2, q.y * H - k / 2, k, k); return; }
      if (gl.isContextLost()) return;
      gl.viewport(0, 0, W, H); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !istFilm);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bild);
      gl.uniform1f(orte.film, istFilm ? 1 : 0); gl.uniform1f(orte.s, spiegel ? -1 : 1);
      gl.uniform4f(orte.o, k / W, k / H, q.x * 2 - 1, 1 - q.y * 2);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    if (gl) {
      richte();
      canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
      canvas.addEventListener("webglcontextrestored", () => { richte(); if (letzte) male(...letzte); });
    }

    function ende() { const f = fertig; fertig = null; f?.(true); }
    function schritt() {
      raf = 0;
      if (!film || !sichtbar || document.hidden) return;
      const v = film.v;
      if (v.readyState >= 2 && v.currentTime !== zeit) { zeit = v.currentTime; male(v, true, film.name); }
      if (bis && v.currentTime >= bis) { v.pause(); film.laeuft = false; bis = 0; ende(); return; }
      if (v.ended) { ende(); return; }
      if (!v.paused) raf = requestAnimationFrame(schritt);
    }
    function weiter() {
      if (!film || !gl) return;
      if (sichtbar && !document.hidden) { if (film.laeuft && film.v.paused && !film.v.ended) film.v.play().catch(() => {}); if (!raf) raf = requestAnimationFrame(schritt); }
      else film.v.pause();
    }
    document.addEventListener("visibilitychange", weiter);

    const figur = {
      // Standbild sofort zeigen
      bild(name) { return new Promise((ok) => { const b = new Image(), a = auftrag; b.onload = () => { if (a === auftrag && !film) male(b, false, name); ok(true); }; b.onerror = () => ok(false); b.src = quelle(name, "webp"); }); },
      // Spielt einen Film. kreis: läuft weiter. halt: bleibt an dieser Stelle (0 bis 1) stehen, bis rest() kommt.
      // Löst mit true auf, wenn er durch ist (bei kreis, sobald er läuft), mit false, wenn etwas anderes dazwischenkam.
      async spiele(name, { kreis = false, halt = 0 } = {}) {
        const a = ++auftrag; fertig?.(false); fertig = null;
        if (!gl) return true;
        if (kreis && film?.name === name && film.v.loop && !film.v.paused) return true;
        let v;
        try {
          const url = await hole(quelle(name, ENDE)); if (a !== auftrag) return false;
          v = document.createElement("video"); v.muted = true; v.playsInline = true; v.setAttribute("playsinline", ""); v.loop = kreis; v.src = url;
          await v.play();
        } catch { v?.removeAttribute("src"); return a === auftrag; }
        if (a !== auftrag) { v.pause(); v.removeAttribute("src"); v.load(); return false; }
        const alt = film; film = { v, name, laeuft: true }; zeit = -1; bis = halt ? halt * v.duration : 0;
        if (alt) { alt.v.pause(); alt.v.removeAttribute("src"); alt.v.load(); }
        weiter();
        if (kreis) return true;
        return new Promise((ok) => { fertig = ok; });
      },
      // Spielt nach halt den Rest der Bewegung
      async rest() { if (!film || !gl || film.v.ended || film.v.loop) return true; const a = auftrag; bis = 0; fertig?.(false); film.laeuft = true; try { await film.v.play(); } catch { return true; } weiter(); return new Promise((ok) => { fertig = (r) => ok(r && a === auftrag); }); },
      vorladen(...namen) { if (gl) namen.forEach((n) => hole(quelle(n, ENDE)).catch(() => {})); },
      spiegle(an) { if (spiegel === an) return; spiegel = an; if (letzte) male(...letzte); },
      zeige(an) { sichtbar = an; weiter(); },
      neu() { if (letzte) male(...letzte); },
      bewegt: !!gl
    };
    return figur;
  };
})();
