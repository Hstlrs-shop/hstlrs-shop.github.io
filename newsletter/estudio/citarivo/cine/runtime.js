// Citarivo Cine · runtime de motion graphics v0.4 (Citarivo Motion: base v0.3 + extensiones de cine/motion.js)
// Render determinista: el estado de cada cuadro es una función pura del tiempo t (segundos).
// Sin Date, sin Math.random, sin animaciones CSS, sin red. Interfaz compatible con historia/build.py:
//   window.DATA (escenas con t=[inicio, fin], base, total) · window.seek(t) · window.done
"use strict";
(() => {
  // ---------- utilidades ----------
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, p) => a + (b - a) * p;
  const prog = (t, start, dur) => (dur <= 0 ? (t >= start ? 1 : 0) : clamp((t - start) / dur));
  const E = {
    linear: (x) => x,
    outCubic: (x) => 1 - (1 - x) ** 3,
    outQuart: (x) => 1 - (1 - x) ** 4,
    outQuint: (x) => 1 - (1 - x) ** 5,
    inOutCubic: (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2),
    inOutQuart: (x) => (x < 0.5 ? 8 * x ** 4 : 1 - (-2 * x + 2) ** 4 / 2),
    inOutSine: (x) => -(Math.cos(Math.PI * x) - 1) / 2,
    outExpo: (x) => (x >= 1 ? 1 : 1 - 2 ** (-10 * x)),
    outBack: (x) => { const c1 = 1.2, c3 = c1 + 1; return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2; },
    spring: (x) => (x >= 1 ? 1 : 1 - Math.exp(-6.5 * x) * Math.cos(10 * x)),
  };
  function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const fmt = (v, dec = 0) => v.toLocaleString("es-MX", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  const NS = "http://www.w3.org/2000/svg";
  function h(tag, cls, css, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (css) e.style.cssText = css; if (html != null) e.innerHTML = html; return e; }
  function s(tag, attrs) { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; }
  const union = (rs) => { const v = rs.filter((r) => r.width); if (!v.length) return { left: 0, right: 0, top: 0, bottom: 0, width: 0 };
    const l = Math.min(...v.map((r) => r.left)), t = Math.min(...v.map((r) => r.top)), r = Math.max(...v.map((r) => r.right)), b = Math.max(...v.map((r) => r.bottom)); return { left: l, top: t, right: r, bottom: b, width: r - l }; };
  const esc = (x) => String(x).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

  const DATA = window.DATA;
  const W = DATA.w || 1080, H = DATA.h || 1920;
  const R0 = DATA.marca.roles;           // paleta por rol (fondo, tinta, acento…), definida por la marca
  const RO = Object.assign({}, R0, DATA.marca.rolesOscuro || {}); // variante para escenas oscuras
  const R = R0;
  const P = DATA.preset;                  // preset de dirección artística del video
  const FONT = DATA.marca.tipografia;     // {titulares, texto, display}
  const SAFE = DATA.seguro || { x0: 60, x1: 960, y0: 140, y1: 1440 };
  const root = document.getElementById("stage");
  root.style.cssText = `position:relative;width:${W}px;height:${H}px;overflow:hidden;background:${R.fondoProfundo || R.fondoOscuro}`;
  document.documentElement.style.setProperty("--serif", FONT.titulares);
  document.documentElement.style.setProperty("--sans", FONT.texto);
  document.documentElement.style.setProperty("--display", FONT.display || FONT.texto);
  const UPD = [];                         // funciones de actualización: f(t)
  const FOTOS = [];                       // imágenes que deben estar decodificadas antes de grabar
  const TEXTOS = [];                      // nodos de texto auditables {el, vis: () => opacidad efectiva}
  const escenasCapa = h("div", "", "position:absolute;inset:0"); root.appendChild(escenasCapa);

  // ---------- fondo global (debajo de todo) ----------
  function fondo(cfg, destino = root) {
    const capa = h("div", "", `position:absolute;inset:0;overflow:hidden`); destino.appendChild(capa);
    const base = h("div", "", `position:absolute;inset:-5%;background:${cfg.gradiente}`); capa.appendChild(base);
    const orbes = (cfg.orbes || []).map((o, i) => {
      const e = h("div", "", `position:absolute;width:${o.r * 2}px;height:${o.r * 2}px;border-radius:50%;background:radial-gradient(circle, ${o.color} 0%, transparent 68%);opacity:${o.op}`);
      capa.appendChild(e); return { e, o, i };
    });
    UPD.push((t) => {
      for (const { e, o, i } of orbes) e.style.transform = `translate(${o.x + Math.sin(t * o.v + i * 2.1) * o.a - o.r}px, ${o.y + Math.cos(t * o.v * 0.8 + i * 1.3) * o.a * 0.7 - o.r}px)`;
    });
    return capa;
  }

  // ---------- película: grano y viñeta encima de las escenas (textura sutil, determinista) ----------
  function pelicula(cfg) {
    const capa = h("div", "", "position:absolute;inset:0;pointer-events:none"); root.appendChild(capa);
    if (cfg.grano) {
      const rnd = mulberry32(20261207), tiles = [];
      for (let k = 0; k < 4; k++) {
        const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d"); const im = x.createImageData(256, 256);
        for (let p = 0; p < im.data.length; p += 4) { const v = rnd() * 255; im.data[p] = im.data[p + 1] = im.data[p + 2] = v; im.data[p + 3] = 255; }
        x.putImageData(im, 0, 0); tiles.push(c);
      }
      const gc = document.createElement("canvas"); gc.width = W / 2; gc.height = H / 2;
      gc.style.cssText = `position:absolute;inset:0;width:${W}px;height:${H}px;mix-blend-mode:overlay;opacity:${cfg.grano}`;
      capa.appendChild(gc); const g = gc.getContext("2d", { willReadFrequently: true });
      UPD.push((t) => { g.fillStyle = g.createPattern(tiles[Math.floor(t * 12) % 4], "repeat"); g.fillRect(0, 0, W / 2, H / 2); });
    }
    capa.appendChild(h("div", "", `position:absolute;inset:0;background:radial-gradient(ellipse at 50% 42%, transparent 55%, ${cfg.vineta || "rgba(0,0,0,.35)"} 100%)`));
  }

  // ---------- componentes ----------
  // Cada componente recibe (escena, spec) y agrega nodos a la capa indicada por spec.capa (fondo|medio|frente).
  const C = {};
  const MOV = (S) => S.mov || P.movimiento;

  // Atmósfera de escena: luz principal, rejilla que se desvanece, halo que respira. Da contraste entre escenas.
  C.atmosfera = (S, o) => { const R = S.R;
    const capa = S.capa("fondo"), [lx, ly] = o.luz || [50, 30];
    const base = S.oscuro
      ? `radial-gradient(ellipse 120% 80% at ${lx}% ${ly}%, ${R.fondoOscuro2} 0%, ${R.fondoOscuro} 42%, ${R.fondoProfundo} 100%)`
      : `radial-gradient(ellipse 120% 80% at ${lx}% ${ly}%, ${R.fondo2} 0%, ${R.fondo} 50%, ${R.papelSombra} 100%)`;
    capa.appendChild(h("div", "", `position:absolute;inset:-8%;background:${base}`));
    if (o.rejilla) {
      const g = h("div", "", `position:absolute;inset:-8%;opacity:${S.oscuro ? 0.5 : 0.7};background-image:linear-gradient(${R.linea} 1px, transparent 1px),linear-gradient(90deg, ${R.linea} 1px, transparent 1px);background-size:90px 90px;background-position:30px 40px;-webkit-mask-image:radial-gradient(ellipse 70% 55% at ${lx}% ${ly}%, #000 0%, transparent 100%)`);
      capa.appendChild(g);
    }
    const halo = h("div", "", `position:absolute;left:${(lx / 100) * W - 520}px;top:${(ly / 100) * H - 520}px;width:1040px;height:1040px;border-radius:50%;background:radial-gradient(circle, ${R.brillo} 0%, transparent 62%);opacity:${S.oscuro ? 0.42 : 0.2}`);
    capa.appendChild(halo);
    UPD.push((t) => { halo.style.transform = `translate(${Math.sin(t * 0.21) * 40}px, ${Math.cos(t * 0.17) * 30}px) scale(${1 + 0.05 * Math.sin(t * 0.33)})`; });
    if (o.polvo) C.polvo(S, { n: o.polvo });
    if (o.marco) C.marco(S, {});
  };

  // Polvo en suspensión: partículas cálidas que suben despacio (semilla fija por escena).
  C.polvo = (S, o) => { const R = S.R;
    const rnd = mulberry32(977 + S.i * 131), capa = S.capa("fondo"), ps = [];
    for (let k = 0; k < (o.n || 20); k++) {
      const r = 2 + rnd() * 5, e = h("div", "", `position:absolute;left:0;top:0;width:${r * 2}px;height:${r * 2}px;border-radius:50%;background:${R.brillo};${r > 5 ? "filter:blur(2px);" : ""}`);
      capa.appendChild(e); ps.push({ e, x: rnd() * W, y: rnd() * H, v: 8 + rnd() * 22, f: rnd() * 6.28, r });
    }
    UPD.push((t) => { for (const p of ps) {
      const y = ((p.y - t * p.v) % (H + 80) + H + 80) % (H + 80) - 40, x = p.x + Math.sin(t * 0.4 + p.f) * 18;
      p.e.style.transform = `translate(${x}px, ${y}px)`; p.e.style.opacity = (0.25 + 0.3 * Math.sin(t * 0.9 + p.f) ** 2).toFixed(3);
    } });
  };

  // Marco editorial: esquinas finas que se trazan al entrar.
  C.marco = (S, o) => { const R = S.R;
    const capa = S.capa("medio"), m = 44, top = 118, bot = 1250, L = 70, col = S.oscuro ? "rgba(255,248,238,.28)" : R.linea, t0 = S.at(o.at ?? 0.2);
    const esquinas = [[m, top, 1, 1], [W - m, top, -1, 1], [m, bot, 1, -1], [W - m, bot, -1, -1]].map(([x, y, sx, sy]) => {
      const a = h("div", "", `position:absolute;left:${sx > 0 ? x : x - L}px;top:${y - 1}px;width:${L}px;height:2px;background:${col};transform-origin:${sx > 0 ? "left" : "right"}`);
      const b = h("div", "", `position:absolute;left:${x - 1}px;top:${sy > 0 ? y : y - L}px;width:2px;height:${L}px;background:${col};transform-origin:${sy > 0 ? "top" : "bottom"}`);
      capa.append(a, b); return [a, b];
    });
    UPD.push((t) => { const p = E.outQuint(prog(t, t0, 0.9)); for (const [a, b] of esquinas) { a.style.transform = `scaleX(${p})`; b.style.transform = `scaleY(${p})`; } });
  };

  // Glifo fantasma: carácter gigante solo en contorno, al fondo, con deriva lenta (profundidad).
  C.fantasma = (S, o) => { const R = S.R;
    const e = h("div", "", `position:absolute;left:${o.x}px;top:${o.y}px;font-family:${o.fuente === "serif" ? "var(--serif)" : "var(--display)"};font-style:${o.italica ? "italic" : "normal"};font-weight:${o.peso || 700};font-size:${o.size}px;line-height:.8;color:transparent;-webkit-text-stroke:${o.trazo || 2}px ${S.oscuro ? "rgba(255,248,238,.16)" : R.linea};white-space:nowrap`, esc(o.texto));
    S.capa(o.capa || "fondo").appendChild(e); const t0 = S.at(o.at ?? 0);
    UPD.push((t) => { const p = E.outQuint(prog(t, t0, 1.6)); e.style.opacity = p; e.style.transform = `translate(${Math.round(Math.sin(t * 0.18) * 20)}px, ${Math.round((1 - p) * 80 + Math.cos(t * 0.15) * 16)}px)`; });
  };

  // Barrido de luz: banda cálida diagonal que cruza la escena una vez.
  C.luz = (S, o) => {
    const e = h("div", "", `position:absolute;left:-40%;top:-30%;width:45%;height:160%;background:linear-gradient(90deg, transparent, rgba(255,236,210,${o.fuerza || 0.16}), transparent);mix-blend-mode:screen;transform-origin:center`);
    S.capa(o.capa || "frente").appendChild(e); const t0 = S.at(o.at ?? 0.6), d = o.dur || 1.6;
    UPD.push((t) => { const p = E.inOutSine(prog(t, t0, d)); e.style.opacity = p > 0 && p < 1 ? 1 : 0; e.style.transform = `translateX(${p * W * 1.9}px) rotate(18deg)`; });
  };

  // Etiqueta editorial (kicker): número de sección, filete que se traza y texto en versalitas.
  C.kicker = (S, o) => { const R = S.R;
    const e = h("div", "txt", `position:absolute;left:${o.x}px;top:${o.y}px;display:flex;align-items:center;gap:18px;font-family:var(--display);font-weight:600;font-size:${o.size || 28}px;letter-spacing:5px;text-transform:uppercase;color:${R.tenue};white-space:nowrap`);
    const num = o.num ? h("span", "", `color:${R.enfasis};font-weight:800;letter-spacing:2px`, esc(o.num)) : null;
    const ln = h("span", "", `display:inline-block;width:64px;height:2px;background:${R.enfasis};transform-origin:left`);
    const lb = o.texto ? h("span", "", "", esc(o.texto)) : null;
    [num, ln, lb].forEach((x) => x && e.appendChild(x)); S.capa(o.capa || "frente").appendChild(e);
    const t0 = S.at(o.at ?? 0);
    TEXTOS.push({ el: e, vis: () => +e.style.opacity * S.vis() });
    UPD.push((t) => {
      const p = E.outQuint(prog(t, t0, 0.8)); e.style.opacity = clamp(p * 2); ln.style.transform = `scaleX(${p})`;
      if (lb) { lb.style.opacity = clamp((p - 0.25) * 2); lb.style.transform = `translateX(${(1 - p) * -24}px)`; }
    });
  };

  // Tipografía cinética editorial: cada palabra sube desde una máscara; las palabras clave van en itálica de acento con brillo.
  C.texto = (S, o) => { const R = S.R, M = MOV(S);
    const serif = o.fuente === "serif", fam = serif ? "var(--serif)" : o.fuente === "display" ? "var(--display)" : "var(--sans)";
    const box = h("div", "txt", `position:absolute;left:${o.x}px;top:${o.y}px;width:${o.w}px;font-family:${fam};font-weight:${o.peso || 700};font-size:${o.size}px;line-height:${o.lh || (serif ? 1.04 : 1.2)};color:${R[o.color || "tinta"] || o.color};text-align:${o.align || "left"};letter-spacing:${o.tracking ?? (serif ? -0.022 * o.size : -0.4)}px`);
    const enf = new Set((o.enfasis || []).map((w) => w.toLowerCase()));
    const palabras = String(o.texto).split(/(\s+|\n)/).filter((x) => x.length), spans = [];
    for (const p of palabras) {
      if (p === "\n") { box.appendChild(document.createElement("br")); continue; }
      if (/^\s+$/.test(p)) { box.appendChild(document.createTextNode(" ")); continue; }
      const k = enf.has(p.toLowerCase().replace(/[¿?¡!.,:;]/g, ""));
      const wrap = h("span", "", "display:inline-block;overflow:hidden;vertical-align:top;padding:0 .09em .16em;margin:0 -.09em -.16em");
      const inn = h("span", "", `display:inline-block;${k ? `font-style:italic;color:${R.enfasis};${S.oscuro ? `text-shadow:0 0 ${Math.round(o.size * 0.35)}px ${R.brillo};` : ""}` : ""}`, esc(p));
      wrap.appendChild(inn); box.appendChild(wrap); spans.push({ inn, k });
    }
    if (o.fit) box.dataset.fit = o.fit;
    S.capa(o.capa).appendChild(box);
    const st = o.stagger ?? M.stagger, dur = o.entrada ?? M.entrada, ease = E[M.curva] || E.outQuint, t0 = S.at(o.at), n = spans.length;
    TEXTOS.push({ el: box, medir: () => union(spans.map((x) => x.inn.getBoundingClientRect())), vis: () => (n ? clamp(+spans[n - 1].inn.style.opacity) : 1) * S.vis() });
    UPD.push((t) => spans.forEach(({ inn, k }, i) => {
      const p = ease(prog(t, t0 + i * st, dur));
      inn.style.opacity = clamp(p * 4); inn.style.transform = p >= 1 ? "none" : `translateY(${(1 - p) * 110}%)`;
      if (k && S.oscuro) { const g = 0.55 + 0.45 * Math.sin(t * 1.6 + i) ** 2; inn.style.textShadow = `0 0 ${Math.round(o.size * 0.35 * g)}px ${R.brillo}`; }
    }));
    return box;
  };

  // Cifra protagonista: número enorme con degradado, halo de luz y conteo; puede pasar por varios valores (secuencia).
  C.cifra = (S, o) => { const R = S.R;
    const seq = o.secuencia || [{ valor: o.valor, at: o.at ?? 0 }], pre = o.prefijo ?? "$";
    const maxTxt = fmt(Math.max(...seq.map((x) => x.valor)), o.decimales || 0);
    const box = h("div", "txt", `position:absolute;left:${o.x}px;top:${o.y}px;width:${o.w}px;font-family:var(--display);font-weight:900;font-size:${o.size}px;line-height:1;letter-spacing:${-0.03 * o.size}px;font-variant-numeric:tabular-nums;white-space:nowrap;text-align:${o.align || "left"}`);
    const pref = `<span style="font-size:.46em;vertical-align:.86em;margin-right:.06em;letter-spacing:0">${esc(pre)}</span>`;
    const glow = h("div", "", `position:absolute;left:0;right:0;top:0;color:${R.enfasis};filter:blur(${Math.round(o.size * 0.16)}px);opacity:${S.oscuro ? 0.5 : 0.22}`);
    const num = h("div", "", `position:relative;background:linear-gradient(180deg, ${R.cifraA} 10%, ${R.cifraB} 95%);-webkit-background-clip:text;background-clip:text;color:transparent;padding-bottom:.06em`);
    box.append(glow, num); glow.innerHTML = num.innerHTML = pref + maxTxt;
    box.dataset.fit = Math.round(o.size * 1.15);
    S.capa(o.capa || "frente").appendChild(box);
    let lbl = null;
    if (o.etiqueta) { lbl = h("div", "txt", `position:absolute;left:${o.x}px;width:${o.w}px;top:${o.y + o.size * 1.08}px;font-family:var(--display);font-weight:600;font-size:${o.etiquetaSize || 42}px;color:${R.tenue};text-align:${o.align || "left"}`, esc(o.etiqueta)); S.capa(o.capa || "frente").appendChild(lbl); TEXTOS.push({ el: lbl, vis: () => +lbl.style.opacity * S.vis() }); }
    const fases = seq.map((x) => ({ ...x, t: S.at(x.at) })), d = o.dur || 1.3;
    TEXTOS.push({ el: box, medir: () => { const rg = document.createRange(); rg.selectNodeContents(num); return rg.getBoundingClientRect(); }, vis: () => +box.style.opacity * S.vis() });
    UPD.push((t) => {
      let v = 0, last = fases[0];
      for (let i = 0; i < fases.length; i++) { const f = fases[i], prev = i ? fases[i - 1].valor : 0; if (t >= f.t - 0.001 || i === 0) { v = lerp(prev, f.valor, E.outExpo(prog(t, f.t, d))); last = f; } }
      const html = pref + fmt(Math.round(v), o.decimales || 0); if (num.innerHTML !== html) { num.innerHTML = html; glow.innerHTML = html; }
      const p = E.outQuint(prog(t, fases[0].t, 0.9)), pop = Math.sin(Math.PI * prog(t, last.t + d * 0.55, 0.5)) * 0.025;
      box.style.opacity = clamp(p * 2); box.style.transform = `translateY(${(1 - p) * 60}px) scale(${1 + pop})`; box.style.transformOrigin = "left center";
      glow.style.opacity = ((S.oscuro ? 0.42 : 0.18) + (S.oscuro ? 0.25 : 0.1) * Math.sin(Math.PI * prog(t, last.t, d + 0.4))).toFixed(3);
      if (lbl) { const q = E.outQuint(prog(t, fases[0].t + 0.35, 0.8)); lbl.style.opacity = q; lbl.style.transform = `translateY(${(1 - q) * 24}px)`; }
    });
  };

  // Contador compacto (compatibilidad con presets anteriores).
  C.contador = (S, o) => C.cifra(S, { ...o, secuencia: [{ valor: o.valor, at: o.at }], size: Math.round(o.size * 1.2) });

  // Línea de acento que se traza (sumas, divisiones).
  C.regla = (S, o) => { const R = S.R;
    const e = h("div", "", `position:absolute;left:${o.x}px;top:${o.y}px;width:${o.w}px;height:${o.grosor || 3}px;border-radius:2px;background:linear-gradient(90deg, ${R.enfasis}, ${R.acento2} 60%, transparent);transform-origin:left`);
    S.capa(o.capa || "medio").appendChild(e); const t0 = S.at(o.at ?? 0);
    UPD.push((t) => { e.style.transform = `scaleX(${E.inOutQuart(prog(t, t0, o.dur || 0.9))})`; });
  };

  // Icono SVG que se dibuja trazo a trazo.
  function icono(nombre, size, color, grosor = 5) {
    const svg = s("svg", { viewBox: "0 0 100 100", width: size, height: size, fill: "none", stroke: color, "stroke-width": grosor, "stroke-linecap": "round", "stroke-linejoin": "round" });
    const paths = (window.ICONOS[nombre] || window.ICONOS.pregunta).map((d) => { const p = s("path", { d, pathLength: 1, "stroke-dasharray": 1, "stroke-dashoffset": 1 }); svg.appendChild(p); return p; });
    return { svg, dibujar: (p) => paths.forEach((x, i) => x.setAttribute("stroke-dashoffset", 1 - E.inOutCubic(clamp(p * paths.length - i * 0.6)))) };
  }
  C.icono = (S, o) => { const R = S.R;
    const ic = icono(o.icono, o.size || 220, R[o.color || "acento"], o.grosor || 4);
    ic.svg.style.cssText = `position:absolute;left:${o.x}px;top:${o.y}px;overflow:visible`;
    S.capa(o.capa).appendChild(ic.svg); const t0 = S.at(o.at);
    UPD.push((t) => { ic.dibujar(prog(t, t0, o.dur || 1.1)); ic.svg.style.transform = `rotate(${Math.sin(t * 1.3) * (o.balanceo || 0)}deg)`; });
  };

  // Tarjeta: cristal en escenas oscuras, papel con sombra suave en escenas claras.
  function tarjeta(S, x, y, w, hgt, destacado) { const R = S.R;
    const css = S.oscuro
      ? `background:linear-gradient(180deg, rgba(255,248,238,.11), rgba(255,248,238,.035));box-shadow:0 30px 60px rgba(0,0,0,.38), inset 0 1px 0 rgba(255,255,255,.14), inset 0 0 0 1.5px ${destacado ? R.enfasis : "rgba(255,248,238,.12)"}`
      : `background:${R.superficieFuerte};box-shadow:0 24px 50px ${R.sombra}, 0 2px 6px ${R.sombra}, inset 0 0 0 ${destacado ? 3 : 1.5}px ${destacado ? R.acento : R.linea}`;
    return h("div", "", `position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${hgt}px;border-radius:30px;${css}`);
  }
  const brilloIcono = (S) => (S.oscuro ? `filter:drop-shadow(0 0 16px ${S.R.brillo})` : "");

  // Rejilla de tarjetas con ícono, índice y etiqueta; entran con profundidad (giro en X) y escalonadas.
  C.rejilla = (S, o) => { const R = S.R;
    const cols = o.cols || 2, cw = (o.w - (cols - 1) * 28) / cols, ch = o.alto || 230;
    o.items.forEach((it, i) => {
      const x = o.x + (i % cols) * (cw + 28), y = o.y + Math.floor(i / cols) * (ch + 28);
      const card = tarjeta(S, x, y, cw, ch); S.capa(o.capa).appendChild(card);
      const ic = icono(it.icono, 104, S.oscuro ? R.enfasis : R.acento, 5); ic.svg.style.cssText = `position:absolute;left:32px;top:30px;overflow:visible;${brilloIcono(S)}`; card.appendChild(ic.svg);
      const idx = h("div", "", `position:absolute;right:30px;top:30px;font-family:var(--display);font-weight:700;font-size:26px;letter-spacing:2px;color:${R.tenue};opacity:.7`, String(i + 1).padStart(2, "0")); card.appendChild(idx);
      const lb = h("div", "txt", `position:absolute;left:34px;bottom:28px;right:20px;font-family:var(--display);font-weight:700;font-size:48px;color:${R.tinta};letter-spacing:-.8px`, esc(it.texto)); card.appendChild(lb);
      const t0 = S.at(o.at) + i * (o.stagger || 0.32);
      TEXTOS.push({ el: lb, vis: () => +card.style.opacity * S.vis() });
      UPD.push((t) => {
        const p = E.outQuint(prog(t, t0, 0.8));
        card.style.opacity = clamp(p * 1.6); card.style.transform = `perspective(1400px) translateY(${(1 - p) * 70}px) rotateX(${(1 - p) * 16}deg) scale(${0.96 + 0.04 * p})`;
        ic.dibujar(prog(t, t0 + 0.15, 0.9));
      });
    });
  };

  // Meses como bloques que se encienden por fases (3 y luego 6), con corchete y multiplicador.
  C.meses = (S, o) => { const R = S.R;
    const n = o.meses, gap = 16, tw = (o.w - gap * (n - 1)) / n, th = o.alto || 150, capa = S.capa(o.capa || "medio");
    const fases = o.fases.map((f) => ({ ...f, t: S.at(f.at) }));
    const tiles = [];
    for (let i = 0; i < n; i++) {
      const x = o.x + i * (tw + gap);
      const tile = h("div", "", `position:absolute;left:${x}px;top:${o.y}px;width:${tw}px;height:${th}px;border-radius:24px;overflow:hidden;background:rgba(255,248,238,.05);box-shadow:inset 0 0 0 1.5px rgba(255,248,238,.14)`);
      const fill = h("div", "", `position:absolute;inset:0;background:linear-gradient(160deg, ${R.acento2}, ${R.acento});opacity:0`); tile.appendChild(fill);
      const cap = h("div", "txt", `position:absolute;left:0;right:0;top:20px;text-align:center;font-family:var(--display);font-weight:700;font-size:22px;letter-spacing:4px;color:${R.tenue}`, "MES");
      const nm = h("div", "txt", `position:absolute;left:0;right:0;top:52px;text-align:center;font-family:var(--display);font-weight:800;font-size:64px;color:${R.tinta}`, String(i + 1));
      tile.append(cap, nm); capa.appendChild(tile); tiles.push({ tile, fill, cap, nm, i });
      TEXTOS.push({ el: nm, vis: () => +tile.style.opacity * S.vis() });
    }
    const brk = h("div", "", `position:absolute;left:${o.x}px;top:${o.y + th + 18}px;height:22px;border:3px solid ${R.enfasis};border-top:none;border-radius:0 0 12px 12px;box-sizing:border-box`); capa.appendChild(brk);
    const mul = h("div", "txt", `position:absolute;top:${o.y + th + 52}px;width:200px;text-align:center;font-family:var(--display);font-weight:800;font-size:46px;color:${R.enfasis}`); capa.appendChild(mul);
    TEXTOS.push({ el: mul, vis: () => +mul.style.opacity * S.vis() });
    const t0 = S.at(o.at ?? 0);
    UPD.push((t) => {
      let f0 = null;
      for (const f of fases) if (t >= f.t) { f0 = f; }
      tiles.forEach(({ tile, fill, cap, nm, i }) => {
        const p = E.outQuint(prog(t, t0 + i * 0.07, 0.7)); tile.style.opacity = clamp(p * 1.5); tile.style.transform = `translateY(${(1 - p) * 40}px)`;
        const j = fases.findIndex((f) => i < f.hasta), prevN = j > 0 ? fases[j - 1].hasta : 0;
        const on = j < 0 ? 0 : E.outQuint(prog(t, fases[j].t + (i - prevN) * 0.16, 0.5));
        fill.style.opacity = on; nm.style.color = on > 0.5 ? R.fondoProfundo : R.tinta; cap.style.color = on > 0.5 ? "rgba(20,11,7,.65)" : R.tenue;
        tile.style.boxShadow = on > 0 ? `inset 0 0 0 1.5px rgba(255,248,238,.14), 0 0 ${Math.round(40 * on)}px ${R.brillo}` : "inset 0 0 0 1.5px rgba(255,248,238,.14)";
      });
      const target = f0 ? f0.hasta : 0, pw = f0 ? E.inOutCubic(prog(t, f0.t, 0.7)) : 0;
      const prevW = (() => { const k = f0 ? fases.indexOf(f0) : -1; return k > 0 ? fases[k - 1].hasta : 0; })();
      const cov = lerp(prevW, target, pw), wpx = cov > 0 ? cov * tw + (cov - 1) * gap : 0;
      brk.style.width = `${Math.max(0, wpx)}px`; brk.style.opacity = cov > 0.2 ? 1 : 0;
      mul.textContent = f0 ? `× ${f0.hasta}` : ""; mul.style.left = `${o.x + Math.max(0, wpx) / 2 - 100}px`; mul.style.opacity = f0 ? E.outCubic(prog(t, f0.t + 0.2, 0.4)) : 0;
    });
  };

  // Barras horizontales proporcionales (comparar cifras de la pieza).
  C.barras = (S, o) => { const R = S.R;
    const max = Math.max(...o.items.map((x) => Math.abs(x.valor))), capa = S.capa(o.capa), lw = o.etiquetaW || 190, vw = 250, bw = o.w - lw - vw;
    o.items.forEach((it, i) => {
      const y = o.y + i * (o.paso || 90), t0 = S.at(it.at ?? o.at + i * 0.35), ww = (Math.abs(it.valor) / max) * bw;
      const lb = h("div", "txt", `position:absolute;left:${o.x}px;top:${y + 4}px;width:${lw - 16}px;font-family:var(--display);font-weight:600;font-size:36px;color:${R.tenue};white-space:nowrap`, esc(it.etiqueta)); capa.appendChild(lb);
      const track = h("div", "", `position:absolute;left:${o.x + lw}px;top:${y + 8}px;width:${bw}px;height:40px;border-radius:20px;background:${S.oscuro ? "rgba(255,248,238,.06)" : R.linea}`); capa.appendChild(track);
      const bar = h("div", "", `position:absolute;left:0;top:0;height:40px;width:${ww}px;border-radius:20px;background:linear-gradient(90deg, ${R.acento}, ${R.acento2});box-shadow:0 0 30px ${S.oscuro ? R.brillo : "transparent"};transform-origin:left`); track.appendChild(bar);
      const val = h("div", "txt", `position:absolute;top:${y}px;font-family:var(--display);font-weight:800;font-size:44px;color:${R.tinta};font-variant-numeric:tabular-nums;white-space:nowrap`); capa.appendChild(val);
      TEXTOS.push({ el: lb, vis: () => +lb.style.opacity * S.vis() }, { el: val, vis: () => +val.style.opacity * S.vis() });
      UPD.push((t) => {
        const p = E.outQuint(prog(t, t0, 1.0)); lb.style.opacity = track.style.opacity = val.style.opacity = clamp(p * 2); bar.style.transform = `scaleX(${p})`;
        val.style.left = `${o.x + lw + ww * p + 22}px`; val.textContent = (it.prefijo || "") + fmt(+(it.valor * p).toFixed(it.decimales || 0), it.decimales || 0) + (it.sufijo || "");
      });
    });
  };

  // Gráfica de línea progresiva (serie real provista por la pieza).
  C.linea = (S, o) => { const R = S.R;
    const svg = s("svg", { width: o.w, height: o.h, viewBox: `0 0 ${o.w} ${o.h}` }); svg.style.cssText = `position:absolute;left:${o.x}px;top:${o.y}px;overflow:visible`;
    const v = o.serie, mn = Math.min(...v), mx = Math.max(...v), X = (i) => (i / (v.length - 1)) * o.w, Y = (x) => o.h - ((x - mn) / (mx - mn || 1)) * o.h;
    for (let g = 0; g <= 4; g++) svg.appendChild(s("line", { x1: 0, x2: o.w, y1: (g / 4) * o.h, y2: (g / 4) * o.h, stroke: R.linea, "stroke-width": 2 }));
    const d = v.map((x, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(x).toFixed(1)}`).join(" ");
    const area = s("path", { d: `${d} L${o.w} ${o.h} L0 ${o.h} Z`, fill: R.acento, opacity: 0 });
    const path = s("path", { d, fill: "none", stroke: R.acento, "stroke-width": 7, "stroke-linecap": "round", "stroke-linejoin": "round", pathLength: 1, "stroke-dasharray": 1 });
    const dot = s("circle", { r: 12, fill: R.enfasis }); svg.append(area, path, dot); S.capa(o.capa).appendChild(svg);
    const t0 = S.at(o.at);
    UPD.push((t) => {
      const p = E.inOutCubic(prog(t, t0, o.dur || 2.2)); path.setAttribute("stroke-dashoffset", 1 - p); area.setAttribute("opacity", 0.14 * p);
      const fi = p * (v.length - 1), i = Math.min(v.length - 2, Math.floor(fi)), f = fi - i;
      dot.setAttribute("cx", lerp(X(i), X(i + 1), f)); dot.setAttribute("cy", lerp(Y(v[i]), Y(v[i + 1]), f)); dot.setAttribute("opacity", p > 0 ? 1 : 0);
    });
  };

  // Ilustración editorial: un recibo que se escribe solo (renglones con íconos) y cuyo total es una pregunta.
  C.recibo = (S, o) => { const R = S.R;
    const capa = S.capa(o.capa || "medio"), w = o.w || 470, hh = o.h || 400, t0 = S.at(o.at ?? 0);
    const zig = Array.from({ length: 13 }, (_, k) => `${(k / 12) * 100}% ${k % 2 ? 100 : 96}%`).join(",");
    const wrap = h("div", "", `position:absolute;left:${o.x}px;top:${o.y}px;width:${w}px;height:${hh}px;filter:drop-shadow(0 26px 34px ${R.sombra})`);
    const paper = h("div", "", `position:absolute;inset:0;background:${R.superficieFuerte};clip-path:polygon(0 0,100% 0,${zig.split(",").reverse().join(",")})`);
    wrap.appendChild(paper); capa.appendChild(wrap);
    const filas = (o.iconos || ["casa", "comida", "foco", "autobus"]).map((ic, i) => {
      const y = 34 + i * 62, g = icono(ic, 46, R.acento, 7); g.svg.style.cssText = `position:absolute;left:34px;top:${y}px`; paper.appendChild(g.svg);
      const ln = h("div", "", `position:absolute;left:100px;top:${y + 22}px;width:${w - 250}px;height:0;border-top:3px dotted ${R.linea};transform-origin:left`); paper.appendChild(ln);
      const bar = h("div", "", `position:absolute;right:34px;top:${y + 12}px;width:${90 + ((i * 37) % 50)}px;height:22px;border-radius:11px;background:${R.linea};transform-origin:right`); paper.appendChild(bar);
      return { g, ln, bar, i };
    });
    const tot = h("div", "", `position:absolute;left:34px;right:34px;top:${34 + filas.length * 62 + 6}px;height:4px;background:${R.tinta};transform-origin:left`); paper.appendChild(tot);
    const q = h("div", "txt", `position:absolute;right:30px;top:${34 + filas.length * 62 + 4}px;font-family:var(--serif);font-style:italic;font-weight:700;font-size:118px;line-height:1;color:${R.enfasis}`, "?"); paper.appendChild(q);
    TEXTOS.push({ el: q, vis: () => +q.style.opacity * S.vis() });
    UPD.push((t) => {
      const p = E.outQuint(prog(t, t0, 1.0));
      wrap.style.opacity = clamp(p * 2); wrap.style.transform = `translateY(${(1 - p) * 120}px) rotate(${lerp(6, -3, p) + Math.sin(t * 0.8) * 0.6}deg)`;
      for (const f of filas) { const a = t0 + 0.5 + f.i * 0.28; f.g.dibujar(prog(t, a, 0.6)); f.ln.style.transform = `scaleX(${E.outQuint(prog(t, a + 0.15, 0.6))})`; f.bar.style.transform = `scaleX(${E.outQuint(prog(t, a + 0.3, 0.5))})`; }
      const a2 = t0 + 0.5 + filas.length * 0.28 + 0.2;
      tot.style.transform = `scaleX(${E.inOutQuart(prog(t, a2, 0.6))})`;
      const qp = E.outBack(prog(t, a2 + 0.4, 0.6)); q.style.opacity = clamp(qp); q.style.transform = `scale(${0.6 + 0.4 * qp + 0.04 * Math.sin(t * 3) * clamp(qp)}) rotate(${(1 - qp) * -20}deg)`;
    });
  };

  // Escalera de metas: barras ascendentes, línea que une las cimas y bandera al final.
  C.escalera = (S, o) => { const R = S.R;
    const capa = S.capa(o.capa || "medio"), n = o.pasos || 5, gap = 22, bw = (o.w - gap * (n - 1)) / n, t0 = S.at(o.at ?? 0), ritmo = o.ritmo || 0.45;
    const alto = (i) => o.h * (0.2 + 0.8 * (i / (n - 1)));
    const svg = s("svg", { width: o.w, height: o.h + 160, viewBox: `0 -160 ${o.w} ${o.h + 160}` }); svg.style.cssText = `position:absolute;left:${o.x}px;top:${o.y - 160}px;overflow:visible`;
    const pts = []; const bars = [];
    for (let i = 0; i < n; i++) {
      const x = i * (bw + gap), hgt = alto(i);
      const b = h("div", "", `position:absolute;left:${o.x + x}px;top:${o.y + o.h - hgt}px;width:${bw}px;height:${hgt}px;border-radius:22px 22px 8px 8px;background:linear-gradient(180deg, ${R.acento2}, ${R.acento} 70%, ${R.enfasis});box-shadow:0 20px 40px ${S.oscuro ? "rgba(0,0,0,.4)" : R.sombra}, inset 0 2px 0 rgba(255,255,255,.35);transform-origin:bottom`);
      capa.appendChild(b); bars.push(b); pts.push([x + bw / 2, o.h - hgt - 34]);
    }
    const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
    const path = s("path", { d, fill: "none", stroke: R.tinta, "stroke-width": 4, "stroke-dasharray": "2 12", "stroke-linecap": "round", opacity: 0.55 });
    const mask = s("path", { d, fill: "none", stroke: "#fff", "stroke-width": 10, pathLength: 1, "stroke-dasharray": 1 });
    const defs = s("defs", {}), m = s("mask", { id: `esc${S.i}` }); m.appendChild(mask); defs.appendChild(m); svg.appendChild(defs); path.setAttribute("mask", `url(#esc${S.i})`); svg.appendChild(path);
    const dots = pts.map(([x, y]) => { const c = s("circle", { cx: x, cy: y, r: 11, fill: R.enfasis }); svg.appendChild(c); return c; });
    capa.appendChild(svg);
    const flag = icono("bandera", 120, R.enfasis, 6); const [fx, fy] = pts[n - 1]; flag.svg.style.cssText = `position:absolute;left:${o.x + fx - 36}px;top:${o.y + fy - 150}px;overflow:visible`; capa.appendChild(flag.svg);
    UPD.push((t) => {
      bars.forEach((b, i) => { const p = E.outQuint(prog(t, t0 + i * ritmo, 0.8)); b.style.transform = `scaleY(${p})`; b.style.opacity = clamp(p * 3); });
      mask.setAttribute("stroke-dashoffset", 1 - E.inOutCubic(prog(t, t0 + 0.3, n * ritmo)));
      dots.forEach((c, i) => { const p = E.outBack(prog(t, t0 + i * ritmo + 0.45, 0.45)); c.setAttribute("r", (11 * p).toFixed(2)); });
      flag.dibujar(prog(t, t0 + n * ritmo + 0.2, 0.8));
    });
  };

  // Pasos simples (compatibilidad): delega en la escalera.
  C.pasos = (S, o) => C.escalera(S, { ...o, h: 240 });

  // Comparación: la tarjeta destacada se separa del resto (se abre un espacio con línea discontinua) y brilla.
  C.comparacion = (S, o) => { const R = S.R;
    const capa = S.capa(o.capa), t0 = S.at(o.at), tDest = S.at(o.destacarEn ?? (o.at + o.items.length * 0.4 + 0.6));
    const hD = o.altoDestacado || 190, hN = o.alto || 160, sep = o.separacion || 56;
    let yy = o.y; const filas = [];
    o.items.forEach((it, i) => { const hh = it.destacado ? hD : hN; filas.push({ it, y: yy, hh, i }); yy += hh + 22; });
    const linea = h("div", "", `position:absolute;left:${o.x + 20}px;width:${o.w - 40}px;top:${filas[0].y + hD + 11 + sep / 2}px;height:0;border-top:3px dashed ${S.oscuro ? "rgba(255,248,238,.3)" : R.linea};transform-origin:center`); capa.appendChild(linea);
    filas.forEach(({ it, y, hh, i }) => {
      const card = tarjeta(S, o.x, y, o.w, hh, false); capa.appendChild(card);
      const isz = it.destacado ? 110 : 92;
      const ic = icono(it.icono, isz, it.destacado ? R.enfasis : R.tenue, 5); ic.svg.style.cssText = `position:absolute;left:36px;top:${(hh - isz) / 2}px;overflow:visible;${it.destacado ? brilloIcono(S) : ""}`; card.appendChild(ic.svg);
      const ti = h("div", "txt", `position:absolute;left:${isz + 70}px;top:${it.destacado ? 38 : 30}px;right:30px;font-family:var(--serif);font-weight:700;font-size:${it.destacado ? 64 : 54}px;line-height:1.05;color:${R.tinta};letter-spacing:-1px`, esc(it.titulo)); card.appendChild(ti);
      const tx = h("div", "txt", `position:absolute;left:${isz + 70}px;top:${it.destacado ? 116 : 96}px;right:30px;font-family:var(--display);font-weight:600;font-size:${it.destacado ? 36 : 32}px;color:${it.destacado ? R.enfasis : R.tenue}`, esc(it.texto)); card.appendChild(tx);
      TEXTOS.push({ el: ti, vis: () => +card.style.opacity * S.vis() }, { el: tx, vis: () => +card.style.opacity * S.vis() });
      const ti0 = t0 + i * 0.35;
      UPD.push((t) => {
        const p = E.outQuint(prog(t, ti0, 0.8)), d = E.inOutCubic(prog(t, tDest, 0.8));
        card.style.opacity = clamp(p * 1.6) * (it.destacado ? 1 : 1 - 0.42 * d);
        const dy = it.destacado ? 0 : sep * d;
        card.style.transform = `translate(${(1 - p) * 90}px, ${dy}px) scale(${it.destacado ? 1 + 0.02 * d : 1 - 0.02 * d})`;
        if (it.destacado) card.style.boxShadow = S.oscuro
          ? `0 30px 60px rgba(0,0,0,.38), inset 0 1px 0 rgba(255,255,255,.14), inset 0 0 0 ${1.5 + 1.5 * d}px ${R.enfasis}, 0 0 ${Math.round(70 * d)}px ${R.brillo}`
          : `0 24px 50px ${R.sombra}, inset 0 0 0 ${1.5 + 1.5 * d}px ${R.acento}`;
        ic.dibujar(prog(t, ti0 + 0.2, 0.9));
      });
    });
    UPD.push((t) => { const d = E.inOutCubic(prog(t, tDest + 0.3, 0.7)); linea.style.opacity = d; linea.style.transform = `scaleX(${d})`; });
  };

  // Fotografía con Ken Burns, viraje cálido y crédito. Se pinta en canvas cada cuadro: síncrono y determinista.
  C.foto = (S, o) => {
    const w = o.w ?? W, hh = o.h ?? H;
    const wrap = h("div", "", `position:absolute;left:${o.x ?? 0}px;top:${o.y ?? 0}px;width:${w}px;height:${hh}px;overflow:hidden;border-radius:${o.radio || 0}px`);
    const cv = document.createElement("canvas"); cv.width = w; cv.height = hh; cv.style.cssText = `position:absolute;inset:0;filter:saturate(.55) contrast(1.08)`; wrap.appendChild(cv);
    const ctx = cv.getContext("2d", { willReadFrequently: true }); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    const img = new Image(); img.src = o.src; FOTOS.push(img);
    wrap.appendChild(h("div", "", `position:absolute;inset:0;background:${RO.fondoOscuro2};mix-blend-mode:color;opacity:.55`)); // viraje a café
    wrap.appendChild(h("div", "", `position:absolute;inset:0;background:${o.velo || "linear-gradient(180deg, rgba(20,11,7,.82), rgba(20,11,7,.55) 40%, rgba(20,11,7,.95))"}`));
    S.capa(o.capa || "fondo").appendChild(wrap);
    if (o.credito) { const cr = h("div", "txt", `position:absolute;left:${SAFE.x0 + 24}px;top:${o.creditoY || SAFE.y1 - 218}px;font-family:var(--display);font-weight:600;font-size:22px;letter-spacing:1px;color:rgba(255,248,238,.6)`, esc(o.credito)); S.capa("frente").appendChild(cr); TEXTOS.push({ el: cr, vis: () => S.vis(), menor: true }); }
    const t0 = S.at(0), t1 = S.fin;
    UPD.push((t) => {
      if (!img.naturalWidth) return;
      const p = E.inOutSine(prog(t, t0 - 0.3, t1 - t0 + 0.6));
      const z = lerp(o.zoom?.[0] ?? 1.18, o.zoom?.[1] ?? 1.04, p), base = Math.max(w / img.naturalWidth, hh / img.naturalHeight) * z;
      const dw = img.naturalWidth * base, dh = img.naturalHeight * base;
      ctx.clearRect(0, 0, w, hh); ctx.drawImage(img, (w - dw) / 2 + lerp(-16, 16, p), (hh - dh) / 2 + lerp(12, -12, p), dw, dh);
    });
  };

  // Chip de nota (p. ej. "Ejemplo ficticio").
  C.nota = (S, o) => { const R = S.R;
    const e = h("div", "txt", `position:absolute;left:${o.x}px;top:${o.y}px;padding:12px 26px 12px 48px;border-radius:999px;background:${S.oscuro ? "rgba(255,248,238,.07)" : R.superficie};font-family:var(--display);font-weight:600;font-size:${o.size || 32}px;color:${R.tinta};box-shadow:inset 0 0 0 1.5px ${S.oscuro ? "rgba(255,248,238,.16)" : R.linea};white-space:nowrap`, esc(o.texto));
    const dot = h("i", "", `position:absolute;left:20px;top:50%;width:14px;height:14px;margin-top:-7px;border-radius:50%;background:${R.enfasis};box-shadow:0 0 14px ${R.brillo}`); e.appendChild(dot);
    S.capa(o.capa).appendChild(e); const t0 = S.at(o.at);
    TEXTOS.push({ el: e, vis: () => +e.style.opacity * S.vis() });
    UPD.push((t) => { const p = E.outQuint(prog(t, t0, 0.7)); e.style.opacity = p; e.style.transform = `translateX(${(1 - p) * 30}px)`; dot.style.transform = `scale(${1 + 0.25 * Math.sin(t * 4)})`; });
  };

  // Cierre de marca: anillo de luz, logotipo, nombre, dirección y aviso obligatorio.
  C.firma = (S, o) => { const R = S.R;
    const capa = S.capa(o.capa), t0 = S.at(o.at);
    const anillo = h("div", "", `position:absolute;left:${W / 2 - 170}px;top:${o.y - 80}px;width:340px;height:340px;border-radius:50%;box-shadow:inset 0 0 0 2px ${S.oscuro ? "rgba(255,248,238,.18)" : R.linea}, 0 0 80px ${R.brillo}`);
    const logo = h("div", "", `position:absolute;left:${W / 2 - 90}px;top:${o.y}px;width:180px;height:180px;border-radius:46px;background:${R.marcaFondo};box-shadow:0 24px 60px rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center`, DATA.marca.logoSvg);
    logo.firstElementChild.setAttribute("width", 128); logo.firstElementChild.setAttribute("height", 128);
    const ZW = `left:${SAFE.x0 + 24}px;width:${SAFE.x1 - SAFE.x0 - 48}px;`;
    const nom = h("div", "txt", `position:absolute;${ZW}top:${o.y + 230}px;text-align:center;font-family:var(--serif);font-weight:700;font-size:76px;color:${R.tinta};letter-spacing:-1.5px`, esc(DATA.marca.nombre));
    const pie = h("div", "txt", `position:absolute;${ZW}top:${o.y + 326}px;text-align:center;font-family:var(--display);font-weight:700;font-size:38px;letter-spacing:1px;color:${R.enfasis}`, esc(DATA.marca.pie));
    const av = h("div", "txt", `position:absolute;${ZW}top:${o.y + 396}px;text-align:center;font-family:var(--display);font-weight:500;font-size:32px;color:${R.tenue}`, esc(DATA.marca.cierre));
    capa.append(anillo, logo, nom, pie, av);
    if (FUT) { // la taza grande, en vidrio y luz, es la firma del video
      logo.style.display = "none"; const tz = taza(300); tz.style.left = `${W / 2 - 150}px`; tz.style.top = `${o.y - 110}px`; capa.appendChild(tz);
      anillo.style.width = anillo.style.height = "460px"; anillo.style.left = `${W / 2 - 230}px`; anillo.style.top = `${o.y - 190}px`;
      UPD.push((t) => { const p = E.outQuint(prog(t, t0, 1.1)); tz.style.opacity = clamp(p * 1.6).toFixed(3);
        tz.style.transform = `translateY(${((1 - p) * 60 + Math.sin(t * 1.3) * 6).toFixed(1)}px) scale(${(0.7 + 0.3 * p).toFixed(4)})`;
        tz.style.filter = `blur(${((1 - p) * 12).toFixed(2)}px) drop-shadow(0 0 ${(30 + 14 * Math.sin(t * 2)).toFixed(1)}px ${R.brillo})`; animTaza(tz, t, t0 + 0.2); });
      if (DATA.marca.cafecito) { // Cafecito, la presentadora, con borde de luz y su etiqueta obligatoria
        const cf = h("img", "", `position:absolute;left:${SAFE.x0 + 34}px;top:${o.y - 70}px;width:200px;height:200px;filter:drop-shadow(0 0 3px ${R.acento}) drop-shadow(0 0 22px ${R.brillo})`); cf.src = DATA.marca.cafecito; capa.appendChild(cf); FOTOS.push(cf);
        const et = h("div", "txt", `position:absolute;left:${SAFE.x0 + 22}px;width:280px;top:${o.y + 136}px;text-align:left;white-space:nowrap;font-family:var(--display);font-weight:400;font-size:28px;color:${R.tenue}`, "Imagen hecha con IA"); capa.appendChild(et);
        TEXTOS.push({ el: et, vis: () => +et.style.opacity * S.vis() });
        UPD.push((t) => { const q = E.outQuint(prog(t, t0 + 0.6, 0.8)); cf.style.opacity = et.style.opacity = q.toFixed(3); cf.style.transform = `translateY(${((1 - q) * 50 + Math.sin(t * 1.6) * 5).toFixed(1)}px)`; });
      } }
    [nom, pie, av].forEach((e) => TEXTOS.push({ el: e, vis: () => +e.style.opacity * S.vis() }));
    UPD.push((t) => {
      const p = E.outQuint(prog(t, t0, 0.9)); logo.style.opacity = clamp(p * 2); logo.style.transform = `translateY(${(1 - p) * 40}px) scale(${0.85 + 0.15 * p})`;
      const a = E.outQuint(prog(t, t0 + 0.15, 1.4)); anillo.style.opacity = a * (0.75 + 0.25 * Math.sin(t * 1.4)); anillo.style.transform = `scale(${0.6 + 0.4 * a})`;
      [nom, pie, av].forEach((e, i) => { const q = E.outQuint(prog(t, t0 + 0.4 + i * 0.18, 0.8)); e.style.opacity = q; e.style.transform = `translateY(${(1 - q) * 30}px)`; });
    });
  };

  // ---------- escenas, cámara y transiciones ----------
  const ESC = [];
  function escena(sc, i) {
    const [a, b] = sc.t, k = (b - a - 0.8) / (sc.base ?? (b - a - 0.8));
    const d = h("div", "escena", `position:absolute;inset:0;visibility:hidden;overflow:hidden`); escenasCapa.appendChild(d);
    if (sc.panel) d.appendChild(h("div", "", `position:absolute;inset:0;background:${R0[sc.panel] || sc.panel}`));
    const capas = {};
    for (const [nombre, prof] of [["fondo", 0.35], ["medio", 0.7], ["frente", 1]]) {
      const c = h("div", "", `position:absolute;inset:0;transform-origin:${W / 2}px ${Math.round(H * 0.4)}px`); d.appendChild(c); capas[nombre] = { c, prof };
    }
    const oscuro = sc.tono === "oscuro";
    // roles por escena: solo nombres de roles de la marca ("claro:x" / "oscuro:x" eligen la variante), nunca colores sueltos
    const base = oscuro ? RO : R0, rr = (v) => (v.startsWith("claro:") ? R0[v.slice(6)] : v.startsWith("oscuro:") ? RO[v.slice(7)] : base[v]);
    const Rs = sc.roles ? Object.assign({}, base, Object.fromEntries(Object.entries(sc.roles).map(([k, v]) => { if (!rr(v)) throw new Error(`rol desconocido: ${v}`); return [k, rr(v)]; }))) : base;
    const S = { i, R: Rs, oscuro, mov: sc.movimiento, a, b, fin: b, d, k, capa: (n) => (capas[n] || capas.medio).c, at: (x) => a + 0.3 + (x || 0) * k, op: 0, vis: () => S.op };
    if (sc.atmosfera) C.atmosfera(S, sc.atmosfera);
    for (const comp of sc.comp || []) { if (!C[comp.tipo]) throw new Error(`componente desconocido: ${comp.tipo} (escena ${i + 1})`); C[comp.tipo](S, comp); }
    ESC.push({ S, d, capas, ultima: i === DATA.escenas.length - 1, cam: sc.camara || P.camara, trans: FUT ? (FUTTR.includes(sc.transicion) ? sc.transicion : FUTTR[(i - 1) % FUTTR.length]) : sc.transicion || P.transiciones[i % P.transiciones.length] });
  }

  // Cámara: empuje lento + deriva; cada capa se mueve según su profundidad (parallax). Salida escalonada: el frente se va primero.
  function aplicarCamara(e, t) {
    const { a, b } = e.S, p = E.inOutSine(prog(t, a - 0.4, b - a + 0.8));
    const z = lerp(e.cam.zoom?.[0] ?? 1, e.cam.zoom?.[1] ?? 1.05, p), dx = Math.sin((t - a) * 0.5) * (e.cam.deriva || 6), dy = lerp(e.cam.subida || 12, -(e.cam.subida || 12), p);
    const sal = e.ultima ? 0 : E.inOutCubic(prog(t, b - 0.45, 0.55));
    for (const n in e.capas) {
      const { c, prof } = e.capas[n], ex = n === "frente" ? sal : n === "medio" ? sal * 0.6 : 0;
      c.style.transform = `translate(${dx * prof}px, ${dy * prof - 46 * ex}px) scale(${1 + (z - 1) * prof})`;
      c.style.opacity = (1 - ex * 0.85).toFixed(3);
    }
  }

  const TR = 0.4; // mitad de la duración de cada transición (s)
  let FX = null;  // capa de efectos de transición (cortina y destello), encima de las escenas
  function transicion(prev, next, t) {
    const T = next.S.a, p = E.inOutQuart(prog(t, T - TR, 2 * TR));
    const nd = next.d.style, pd = prev.d.style;
    nd.visibility = p > 0 ? "visible" : "hidden"; pd.visibility = p < 1 ? "visible" : "hidden";
    nd.clipPath = pd.clipPath = nd.webkitMaskImage = pd.webkitMaskImage = ""; pd.filter = nd.filter = "none"; nd.transform = pd.transform = "";
    switch (next.trans) {
      case "cortina": { // un paño del color de acento cubre y descubre, de abajo hacia arriba
        const y = p < 0.5 ? lerp(100, 0, E.inOutCubic(p * 2)) : lerp(0, -100, E.inOutCubic((p - 0.5) * 2));
        FX.cortina.style.visibility = p > 0 && p < 1 ? "visible" : "hidden"; FX.cortina.style.transform = `translateY(${y}%)`;
        pd.opacity = p < 0.5 ? 1 : 0; nd.opacity = p >= 0.5 ? 1 : 0; pd.transform = `translateY(${-60 * p}px)`; nd.transform = `translateY(${60 * (1 - p)}px)`;
        return p; }
      case "deslizar": // la escena anterior se hunde y oscurece; la nueva sube revelándose
        pd.transform = `translateY(${-110 * p}px) scale(${1 - 0.05 * p})`; pd.filter = p > 0 && p < 1 ? `brightness(${1 - 0.5 * p})` : "none"; pd.opacity = 1;
        nd.clipPath = `inset(${(100 * (1 - p)).toFixed(2)}% 0 0 0 round 40px 40px 0 0)`; nd.transform = `translateY(${90 * (1 - p)}px)`; nd.opacity = 1; break;
      case "zoom": pd.transform = `scale(${1 + 0.04 * p})`; pd.opacity = 1 - p; pd.filter = p > 0 && p < 1 ? `blur(${10 * p}px)` : "none"; nd.transform = `scale(${0.94 + 0.06 * p})`; nd.opacity = p; nd.filter = p > 0 && p < 1 ? `blur(${6 * (1 - p)}px)` : "none"; break;
      case "luz": { // fundido a través de un destello cálido
        FX.destello.style.visibility = p > 0 && p < 1 ? "visible" : "hidden"; FX.destello.style.opacity = (Math.sin(Math.PI * p) * 0.75).toFixed(3);
        pd.opacity = 1 - p; nd.opacity = p; nd.transform = `scale(${1.04 - 0.04 * p})`; break; }
      case "iris": { const r = lerp(0, 120, p); nd.clipPath = `circle(${r}% at 50% 45%)`; nd.opacity = 1; pd.opacity = 1; break; }
      case "empuje": pd.transform = `translateY(${-140 * p}px)`; pd.opacity = 1 - p; nd.transform = `translateY(${140 * (1 - p)}px)`; nd.opacity = p; break;
      default:
        if (TRX[next.trans]) { TRX[next.trans](pd, nd, p, FX); break; }
        pd.opacity = 1 - p; nd.opacity = p;
    }
    return p;
  }
  function efectos() {
    const fx = h("div", "", "position:absolute;inset:0;pointer-events:none;overflow:hidden"); root.appendChild(fx);
    const cortina = h("div", "", `position:absolute;inset:0;visibility:hidden;background:linear-gradient(180deg, ${R.acento2}, ${R.acento} 40%, ${R.enfasis})`);
    cortina.appendChild(h("div", "", `position:absolute;left:0;right:0;top:0;height:6px;background:${R.fondo2};opacity:.6`));
    const destello = h("div", "", `position:absolute;inset:0;visibility:hidden;background:radial-gradient(ellipse at 50% 40%, rgba(255,226,190,.95), ${R.acento} 55%, transparent 100%);mix-blend-mode:screen`);
    const linea = h("div", "", `position:absolute;left:0;right:0;top:0;height:4px;visibility:hidden;background:${R.acento};box-shadow:0 0 24px 6px ${R.brillo}`);
    const borde = h("div", "", `position:absolute;left:0;top:0;visibility:hidden;filter:drop-shadow(0 0 18px ${R.brillo})`);
    borde.innerHTML = `<svg viewBox="0 0 64 64" width="100%" height="100%" style="overflow:visible;display:block"><g fill="none" stroke="${R.acento}" stroke-width="7" vector-effect="non-scaling-stroke" stroke-linecap="round"><path vector-effect="non-scaling-stroke" d="M9 24h40v15c0 9.4-7.6 17-17 17h-6C16.6 56 9 48.4 9 39z"/><path vector-effect="non-scaling-stroke" d="M49 26h3.5a9.5 9.5 0 0 1 0 19H48"/></g></svg>`;
    const ola = h("div", "", `position:absolute;left:-4%;width:108%;top:0;height:${Math.round(H * 1.5)}px;visibility:hidden`);
    ola.innerHTML = `<svg viewBox="0 0 100 150" preserveAspectRatio="none" width="100%" height="100%" style="display:block"><path d="M0 8 C12 0 25 0 37 6 S62 14 75 7 S92 0 100 5 V145 C88 150 75 150 63 144 S38 136 25 143 S8 150 0 145 Z" fill="${R.cafe || R.fondoOscuro2}"/><path d="M0 8 C12 0 25 0 37 6 S62 14 75 7 S92 0 100 5" fill="none" stroke="${R.crema || R.acento}" vector-effect="non-scaling-stroke" style="stroke-width:10px"/></svg>`;
    fx.append(cortina, destello, linea, borde, ola); FX = { cortina, destello, linea, borde, ola };
  }

  // ---------- interfaz fija: progreso por capítulos, marca, contador de escena y subtítulos ----------
  function interfaz() {
    const ui = h("div", "", "position:absolute;inset:0;pointer-events:none"); root.appendChild(ui);
    const n = ESC.length, gap = 8, sw = (W - 2 * SAFE.x0 - gap * (n - 1)) / n;
    const segs = ESC.map(({ S }, i) => { // sw en px enteros: sin bordes fraccionarios
      const tr = h("div", "", `position:absolute;left:${SAFE.x0 + i * (sw + gap)}px;top:${SAFE.y0 - 40}px;width:${sw}px;height:5px;background:rgba(128,100,80,.25)`);
      const fl = h("div", "", `position:absolute;left:0;top:0;bottom:0;width:0;background:${R.acento}`); tr.appendChild(fl); ui.appendChild(tr); return { fl, S };
    });
    const marca = h("div", "", `position:absolute;left:${SAFE.x0 + 12}px;top:${SAFE.y0 + 10}px;display:flex;align-items:center;gap:16px`);
    const lg = h("div", "", `width:60px;height:60px;border-radius:17px;background:${R.marcaFondo};display:flex;align-items:center;justify-content:center`, DATA.marca.logoSvg);
    lg.firstElementChild.setAttribute("width", 44); lg.firstElementChild.setAttribute("height", 44);
    const nm = h("div", "txt", `font-family:var(--display);font-weight:800;font-size:28px;letter-spacing:4px;color:${R.marcaTexto}`, esc(DATA.marca.encabezado));
    if (FUT) { lg.innerHTML = ""; lg.style.background = R.fondoProfundo; lg.style.boxShadow = `inset 0 0 0 1.5px ${R.acento}`; const tz = taza(48); tz.style.position = "relative"; lg.appendChild(tz);
      UPD.push((t) => {
        lg.style.visibility = t < ATERRIZA ? "hidden" : "visible";
        const k = ESC.findIndex((e) => t >= e.S.a && t < e.S.b), tend = k >= 0 ? DATA.escenas[k].taza : null, a = k >= 0 ? ESC[k].S.a : 0;
        animTaza(tz, t, tend ? a + 0.2 : -5); const baja = tend === "baja";
        tz._baja.setAttribute("opacity", baja ? 1 : 0); tz._graf.forEach((g) => g.forEach((x) => (x.style.opacity = baja ? 0 : 1)));
        const pulso = tend && t > a + 0.2 ? Math.exp(-(t - a - 0.2) * 3.5) : 0;
        lg.style.transform = `scale(${(1 + 0.22 * pulso).toFixed(4)})`; lg.style.boxShadow = `inset 0 0 0 1.5px ${baja ? R.negativo : R.acento}`;
      }); }
    marca.append(lg, nm); ui.appendChild(marca);
    if (FUT) { const tc = taza(34); tc.style.top = `${SAFE.y0 - 40 - 36}px`; ui.appendChild(tc); const x0 = SAFE.x0, x1 = W - SAFE.x0 - 34;
      UPD.push((t) => { const f = clamp(t / DATA.total); tc.style.left = `${(x0 + (x1 - x0) * f).toFixed(1)}px`; tc.style.visibility = t < ATERRIZA ? "hidden" : "visible"; animTaza(tc, t, -5); }); } TEXTOS.push({ el: nm, vis: () => 1 });
    const cnt = h("div", "txt", `position:absolute;right:${W - SAFE.x1 + 12}px;top:${SAFE.y0 + 26}px;font-family:var(--display);font-weight:700;font-size:26px;letter-spacing:3px;font-variant-numeric:tabular-nums`); ui.appendChild(cnt);
    TEXTOS.push({ el: cnt, vis: () => 1 });
    // subtítulos dinámicos: cristal oscuro con la palabra actual resaltada
    const SUBX = DATA.subtitulosX ?? SAFE.x0, SUBW = DATA.subtitulosW ?? SAFE.x1 - SAFE.x0;  // en horizontal: caja centrada más angosta
    const sub = window.__SUB = h("div", "txt", `position:absolute;left:${SUBX}px;width:${SUBW}px;top:${DATA.subtitulosY || 1272}px;min-height:140px;box-sizing:border-box;padding:22px 34px;border-radius:30px;background:${R.subFondo};font-family:var(--display);font-weight:600;font-size:44px;line-height:1.22;letter-spacing:-.2px;color:${R.subTexto};text-align:center;box-shadow:0 20px 50px rgba(0,0,0,.35), inset 0 0 0 1.5px rgba(255,248,238,.1)`);
    ui.appendChild(sub);
    const tarjetas = [];
    ESC.forEach(({ S }, i) => {
      const cards = (DATA.escenas[i].subs || []); const ini = S.a + 0.3, fin = S.b - 0.5;
      const tot = cards.reduce((x, c) => x + c.length, 0); let tt = ini;
      for (const c of cards) {
        const d = ((fin - ini) * c.length) / tot, pal = c.split(/(\s+)/); let acc = 0; const pals = [];
        for (const w of pal) { if (!w.trim()) { pals.push({ w, br: w.includes("\n") }); continue; } pals.push({ w, a: tt + (d * acc) / c.length }); acc += w.length + 1; }
        tarjetas.push({ a: tt, b: tt + d, pals }); tt += d;
      }
    });
    let actual = null;
    TEXTOS.push({ el: sub, caja: true, vis: () => +sub.style.opacity });
    UPD.push((t) => {
      segs.forEach(({ fl, S }) => { fl.style.width = `${Math.round(sw * clamp((t - S.a) / (S.b - S.a)))}px`; });
      const act = ESC.reduce((m, e) => (e.S.op > (m ? m.S.op : 0) ? e : m), null);
      const osc = act && act.S.oscuro; nm.style.color = osc ? RO.marcaTexto : R0.marcaTexto; lg.style.background = osc ? RO.marcaFondo : R0.marcaFondo;
      cnt.style.color = osc ? RO.tenue : R0.tenue; cnt.textContent = act ? `${String(act.S.i + 1).padStart(2, "0")} / ${String(n).padStart(2, "0")}` : "";
      const c = tarjetas.find((x) => t >= x.a && t < x.b + 0.05) || null;
      sub.style.opacity = c ? 1 : 0;
      if (!c) return;
      if (c !== actual) { sub.innerHTML = c.pals.map((p) => (p.br ? "<br>" : p.a == null ? " " : `<span>${esc(p.w)}</span>`)).join(""); actual = c;
        // si la tarjeta ocupa más líneas, sube lo necesario para no salir de la zona segura (determinista: depende del texto)
        sub.style.top = `${Math.min(DATA.subtitulosY || 1272, SAFE.y1 - 16 - sub.offsetHeight)}px`; } // 16 px: margen para la entrada (sube 14 px)
      const spans = sub.querySelectorAll("span"); let j = 0;
      for (const p of c.pals) { if (p.a == null) continue; const sp = spans[j++]; const on = t >= p.a; sp.style.opacity = on ? 1 : 0.4; sp.style.color = on && t < p.a + 0.45 ? R.subActivo : ""; }
      const q = E.outQuint(prog(t, c.a, 0.3)); sub.style.transform = `translateY(${(1 - q) * 14}px)`;
    });
  }

  // ---------- ajuste de texto (mide y reduce hasta caber; determinista) ----------
  function ajustar() {
    document.querySelectorAll("[data-fit]").forEach((e) => {
      const maxH = +e.dataset.fit; let fs = parseFloat(e.style.fontSize);
      while ((e.scrollHeight > maxH || e.scrollWidth > e.clientWidth + 1) && fs > 30) { fs -= 4; e.style.fontSize = fs + "px"; }
    });
  }

  // ---------- póster (portada / miniatura) ----------
  function poster(o) {
    root.innerHTML = "";
    const vertical = H > W, m = Math.round(W * 0.065);
    const S = { i: 0, R: RO, oscuro: true, a: 0, b: 1, fin: 1, capa: () => root, at: () => -10, vis: () => 1, op: 1 };
    root.appendChild(h("div", "", `position:absolute;inset:0;background:radial-gradient(ellipse 120% 80% at ${vertical ? "70% 20%" : "80% 30%"}, ${RO.fondoOscuro2} 0%, ${RO.fondoOscuro} 45%, ${RO.fondoProfundo} 100%)`));
    if (o.foto) C.foto(S, { src: o.foto, x: vertical ? 0 : Math.round(W * 0.42), w: vertical ? W : Math.round(W * 0.58), h: vertical ? Math.round(H * 0.72) : H, velo: vertical ? "linear-gradient(180deg, rgba(20,11,7,.55), rgba(20,11,7,.35) 40%, #140B07 100%)" : "linear-gradient(90deg, #140B07 0%, rgba(20,11,7,.55) 45%, rgba(20,11,7,.25))", zoom: [1.06, 1.06] });
    const halo = h("div", "", `position:absolute;left:${vertical ? W * 0.55 - 500 : W * 0.75 - 400}px;top:${vertical ? H * 0.3 - 500 : H * 0.5 - 400}px;width:${vertical ? 1000 : 800}px;height:${vertical ? 1000 : 800}px;border-radius:50%;background:radial-gradient(circle, ${RO.brillo} 0%, transparent 62%);opacity:.45`); root.appendChild(halo);
    // v0.4: en lugar de foto, la estructura isométrica de la pieza (los compartimentos, con el protagonista encendido)
    if (FUT) { const tz = taza(380); tz.style.left = `${(vertical ? W / 2 : W * 0.78) - 190}px`; // miniatura: la taza a la derecha, sin tapar el titular
      tz.style.top = `${vertical ? 470 : H * 0.5 - 190}px`; tz.style.filter = `drop-shadow(0 0 44px ${RO.brillo})`; root.appendChild(tz); animTaza(tz, 1.2, -5); o.iso = null; }
    if (o.iso && C.iso) C.iso(S, Object.assign({}, o.iso, vertical ? { x: W * 0.56, y: 760, escala: 150 } : { x: W * 0.76, y: 470, escala: 96 }, { capa: "medio", at: -10, etiquetaSize: vertical ? 40 : 26 }));
    const gq = o.iso || FUT ? null : h("div", "", `position:absolute;${vertical ? "right:-40px;top:180px;font-size:1000px" : "right:40px;top:-40px;font-size:820px"};font-family:var(--serif);font-style:italic;font-weight:700;line-height:.8;color:transparent;-webkit-text-stroke:3px rgba(255,248,238,.22)`, "?"); if (gq) root.appendChild(gq);
    const lg = h("div", "", `position:absolute;left:${m}px;top:${vertical ? 150 : 48}px;display:flex;align-items:center;gap:18px;font-family:var(--display);font-weight:800;font-size:${vertical ? 32 : 26}px;letter-spacing:4px;color:${RO.marcaTexto}`);
    const lgi = h("div", "", `width:${vertical ? 72 : 56}px;height:${vertical ? 72 : 56}px;border-radius:20px;background:${RO.marcaFondo};display:flex;align-items:center;justify-content:center`, DATA.marca.logoSvg);
    lgi.firstElementChild.setAttribute("width", vertical ? 52 : 40); lgi.firstElementChild.setAttribute("height", vertical ? 52 : 40);
    if (FUT) { lgi.innerHTML = ""; lgi.style.background = RO.fondoProfundo; lgi.style.boxShadow = `inset 0 0 0 1.5px ${RO.acento}`; const tz = taza(vertical ? 54 : 42); tz.style.position = "relative"; lgi.appendChild(tz); animTaza(tz, 1.2, -5); }
    lg.append(lgi, h("span", "", "", esc(DATA.marca.encabezado))); root.appendChild(lg);
    const kick = h("div", "", `position:absolute;left:${m}px;top:${vertical ? 1010 : 150}px;display:flex;align-items:center;gap:18px;font-family:var(--display);font-weight:700;font-size:${vertical ? 34 : 26}px;letter-spacing:6px;text-transform:uppercase;color:${RO.enfasis}`, `<span style="display:inline-block;width:70px;height:3px;background:${RO.enfasis}"></span>${esc(o.etiqueta)}`); root.appendChild(kick);
    const tit = h("div", "", `position:absolute;left:${m}px;${vertical ? `width:${W - 2 * m - 60}px;top:1090px` : `top:210px;width:${Math.round(W * 0.56)}px`};font-family:var(--serif);font-weight:700;font-size:${vertical ? 168 : 100}px;line-height:.98;letter-spacing:${vertical ? -4 : -2.5}px;color:${RO.tinta}`);
    tit.dataset.fit = vertical ? 470 : 400;
    tit.innerHTML = esc(o.titular).replace(new RegExp(`(${(o.enfasis || []).join("|") || "$^"})`, "gi"), `<span style="font-style:italic;color:${RO.enfasis};text-shadow:0 0 50px ${RO.brillo}">$1</span>`); root.appendChild(tit);
    const rule = h("div", "", `position:absolute;left:${m}px;right:${m}px;${vertical ? "top:1560px" : "bottom:96px"};height:2px;background:linear-gradient(90deg, ${RO.enfasis}, rgba(255,248,238,.15))`); root.appendChild(rule);
    const pie = h("div", "", `position:absolute;left:${m}px;${vertical ? "top:1590px" : "bottom:44px"};font-family:var(--display);font-weight:700;font-size:${vertical ? 36 : 26}px;letter-spacing:1px;color:${RO.tinta}`, esc(DATA.marca.pie)); root.appendChild(pie);
    if (o.credito) root.appendChild(h("div", "", `position:absolute;right:${m}px;${vertical ? "top:1596px" : "bottom:48px"};font-family:var(--display);font-size:${vertical ? 22 : 16}px;color:rgba(255,248,238,.55)`, esc(o.credito)));
    pelicula({ grano: 0.05, vineta: "rgba(0,0,0,.5)" });
    return Promise.all(FOTOS.map((i) => i.decode().catch(() => {}))).then(() => { UPD.forEach((f) => f(0)); ajustar(); });
  }

  // ---------- auditoría (pruebas): textos fuera de zona segura o cortados ----------
  window.auditar = (t) => {
    window.seek(t); const malos = [], vistos = [];
    for (const x of TEXTOS) {
      // opacidad efectiva real: la del texto por la de todos sus contenedores (escena, cámara, transición)
      let ef = x.vis(); for (let n = x.el; n && ef >= 0.6; n = n.parentElement) ef *= +getComputedStyle(n).opacity;
      if (ef < 0.6) continue; // en transición o entrando: se audita cuando ya es legible
      // mide la tinta del texto (rango), no la caja: una caja ancha y vacía no es texto fuera de zona
      const rg = document.createRange(); rg.selectNodeContents(x.el); const caja = x.el.getBoundingClientRect(), tinta = rg.getBoundingClientRect();
      const r = x.medir ? x.medir() : x.caja || !tinta.width ? caja : tinta; if (!r.width) continue;
      const fuera = r.left < SAFE.x0 - 1 || r.right > SAFE.x1 + 1 || r.top < SAFE.y0 - 1 || r.bottom > SAFE.y1 + 1;
      const cortado = x.el.scrollWidth > x.el.clientWidth + 2;
      // tapado: un texto visible que queda debajo de la caja de subtítulos (no se lee)
      const sb = window.__SUB, sr = sb && sb !== x.el && +getComputedStyle(sb).opacity > 0.3 && sb.textContent.trim() ? sb.getBoundingClientRect() : null;
      const tapado = !!sr && r.bottom > sr.top + 2 && r.top < sr.bottom - 2 && r.right > sr.left + 2 && r.left < sr.right - 2;
      // encimado: su tinta se cruza con la de otro texto ya revisado (más del 25 % del menor)
      const otro = vistos.find((v) => { const ix = Math.min(r.right, v.r.right) - Math.max(r.left, v.r.left), iy = Math.min(r.bottom, v.r.bottom) - Math.max(r.top, v.r.top); return ix > 0 && iy > 0 && ix * iy > 0.25 * Math.min(r.width * r.height, v.r.width * v.r.height); });
      const encimado = otro ? otro.el.textContent.slice(0, 30) : false; vistos.push({ r, el: x.el });
      if (fuera || cortado || tapado || encimado) malos.push({ encimado, texto: x.el.textContent.slice(0, 40), fuera, cortado, tapado, caja: [r.left, r.top, r.right, r.bottom].map(Math.round) });
    }
    return malos;
  };

  // ---------- API para extensiones (cine/motion.js registra componentes y transiciones aquí) ----------
  const TRX = {};
  window.CINE = { C, E, TRX, h, s, UPD, TEXTOS, FOTOS, W, H, R0, RO, SAFE, DATA, FONT, clamp, lerp, prog, fmt, esc, union, mulberry32, icono, tarjeta, MOV };

  // ---------- estilo «futurista» (sitio nuevo, 18/12/2026): retícula, horizonte en perspectiva, barrido de luz y esquinas HUD ----------
  // Solo decoración: sin textos (no entra en la auditoría de textos) y determinista (depende solo de t).
  // ---------- estilo futurista: la taza de Lana con Café como protagonista ----------
  const FUT = DATA.marca.estilo === "futurista";
  // si hay gancho, la taza se queda arriba durante las frases y vuela al sello al terminar; sin gancho vuela de inmediato
  const GFIN = FUT && DATA.gancho?.items?.length ? DATA.gancho.fin ?? DATA.gancho.items[DATA.gancho.items.length - 1].at + 1.0 : null;
  // formato nuevo (Fraga, 26/12/2026): sin logo al inicio, la cifra abre el video; la taza ya está en el sello desde t=0
  const ATERRIZA = DATA.sinIntro ? 0 : GFIN ? GFIN + 0.5 : 1.15;
  const FUTTR = ["apple", "corte", "cafe", "apple", "taza", "cafe"];
  let NTZ = 0;
  // Taza en vidrio oscuro con borde de luz, vapor vivo y la gráfica verde que sube: café + mercados.
  function taza(size) {
    const u = "tz" + NTZ++, V = R.tazaGrafica || R.positivo || R.acento, CU = R.tazaCuerpo, RE = R.tazaRelleno, BA = R.tazaBase, VA = R.tazaVapor || R.tinta, fino = size < 100, F = (x) => (fino ? "" : x), w = h("div", "", `position:absolute;width:${size}px;height:${size}px`);
    const graf = (sw, op, f) => `<g class="graf" fill="none" stroke="${V}" stroke-width="${sw}" opacity="${op}" stroke-linecap="round" stroke-linejoin="round"${f}><path pathLength="1" stroke-dasharray="1" d="M15 46l7.5-7 5.5 4 10-11"/><path pathLength="1" stroke-dasharray="1" d="M33 31.5h6.5V38"/></g>`;
    w.innerHTML = `<svg viewBox="0 0 64 64" width="${size}" height="${size}" style="overflow:visible;display:block"><defs>
<linearGradient id="${u}c" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="${R.fondoOscuro2}"/><stop offset="1" stop-color="${R.fondoProfundo}"/></linearGradient>
<linearGradient id="${u}b" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${R.acento}"/><stop offset="1" stop-color="${R.acento2}"/></linearGradient>
<filter id="${u}g" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="1.4"/></filter></defs>
<g class="vapor" fill="none" stroke="${VA}" stroke-width="2.6" stroke-linecap="round"><path d="M20 19c-3-4 3-6 0-11"/><path d="M30 19c-3-4 3-6 0-11"/><path d="M40 19c-3-4 3-6 0-11"/></g>
<path d="M49 28h3.5a7.5 7.5 0 0 1 0 15H48" fill="none" stroke="${CU || `url(#${u}b)`}" stroke-width="${RE ? 4 : CU ? 2.6 : 3.4}" stroke-linecap="round"/>
<path d="M9 24h40v15c0 9.4-7.6 17-17 17h-6C16.6 56 9 48.4 9 39z" fill="${RE || `url(#${u}c)`}" stroke="${RE ? "none" : CU || `url(#${u}b)`}" stroke-width="${CU ? 2.6 : 1.5}" stroke-linejoin="round"/>
${RE ? "" : F(`<path d="M10 24.6h38" stroke="${R.acento}" stroke-width="2" filter="url(#${u}g)"/>`)}
${F(graf(6, 0.55, ` filter="url(#${u}g)"`))}${graf(3.4, 1, "")}<g class="baja" fill="none" stroke="${R.negativo}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" opacity="0"><path d="M15 33l7.5 7 5.5-4 10 11"/><path d="M33 47.5h6.5V41"/></g>
<rect x="5" y="58" width="48" height="3.5" rx="1.75" fill="${BA || `url(#${u}b)`}"/>${F(`<rect x="5" y="58" width="48" height="3.5" rx="1.75" fill="${BA || R.acento}" filter="url(#${u}g)" opacity=".7"/>`)}</svg>`;
    w._vap = [...w.querySelectorAll(".vapor path")]; w._baja = w.querySelector(".baja"); w._graf = [...w.querySelectorAll(".graf")].map((g) => [...g.children]);
    return w;
  }
  // vapor que sube y se desvanece en bucle; la gráfica se traza a partir de t0 (todo depende solo de t)
  function animTaza(w, t, t0) {
    w._vap.forEach((p, i) => { const f = (t * 0.55 + i * 0.33) % 1; p.setAttribute("transform", `translate(${(Math.sin((t + i) * 2.2) * 0.8).toFixed(2)} ${(-f * 5).toFixed(2)})`); p.setAttribute("opacity", (Math.sin(Math.PI * f) * 0.9).toFixed(3)); });
    const q = E.outQuint(prog(t, t0, 0.9)), q2 = E.outQuint(prog(t, t0 + 0.55, 0.45));
    w._graf.forEach(([a, b]) => { a.setAttribute("stroke-dashoffset", (1 - q).toFixed(4)); b.setAttribute("stroke-dashoffset", (1 - q2).toFixed(4)); });
  }
  // Apertura tipo comercial: negro, la taza nace de la luz y vuela al sello de la marca mientras se abre la escena 1.
  function apertura() {
    if (!FUT || DATA.sinIntro) return;
    const capa = h("div", "", `position:absolute;inset:0;pointer-events:none;background:${R.fondoProfundo}`); root.appendChild(capa);
    const cy0 = H * 0.42, halo = h("div", "", `position:absolute;left:${W / 2 - 480}px;top:${cy0 - 480}px;width:960px;height:960px;border-radius:50%;background:radial-gradient(circle, ${R.brillo} 0%, transparent 62%)`); capa.appendChild(halo);
    const barra = h("div", "", `position:absolute;left:0;right:0;top:${cy0 + 230}px;height:2px;background:linear-gradient(90deg, transparent, ${R.acento}, ${R.acento2}, transparent)`); capa.appendChild(barra);
    const S0 = 420, tz = taza(S0); tz.style.left = `${W / 2 - S0 / 2}px`; tz.style.top = `${cy0 - S0 / 2}px`; tz.style.transformOrigin = "50% 50%"; root.appendChild(tz);
    const dx = SAFE.x0 + 12 + 30, dy = SAFE.y0 + 10 + 30;
    UPD.push((t) => {
      const ap = E.outQuint(prog(t, 0, 0.55)), sube = GFIN ? E.inOutCubic(prog(t, 0.75, 0.45)) : 0, vu = E.inOutCubic(prog(t, GFIN ? GFIN - 0.05 : 0.62, 0.55));
      const sc0 = lerp(0.86 + 0.14 * ap, 0.42, sube), cy1 = lerp(cy0, H * 0.22, sube);
      const sc = lerp(sc0, 48 / S0, vu), x = lerp(W / 2, dx, vu) - W / 2, y = lerp(cy1, dy, vu) - cy0;
      tz.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${sc.toFixed(4)})`;
      tz.style.opacity = (t >= ATERRIZA + 0.02 ? 0 : clamp(ap * 1.6)).toFixed(3);
      tz.style.filter = `blur(${((1 - ap) * 14).toFixed(2)}px) drop-shadow(0 0 ${Math.round(40 * (1 - vu) + 6)}px ${R.brillo})`;
      capa.style.opacity = (1 - E.inOutCubic(GFIN ? prog(t, 0.75, 0.4) : prog(t, 0.6, 0.5))).toFixed(3);
      halo.style.transform = `scale(${(0.5 + 0.5 * ap).toFixed(3)})`; barra.style.transform = `scaleX(${ap.toFixed(3)})`;
      capa.style.display = t > (GFIN ? 1.2 : 1.2) ? "none" : "block"; tz.style.display = t > ATERRIZA + 0.05 ? "none" : "block"; if (t > ATERRIZA + 0.05) tz.style.filter = "none";
      animTaza(tz, t, 0.1);
    });
  }
  // Gancho: frases gigantes palabra por palabra sobre negro, al ritmo de la voz (DATA.gancho = {items: [{texto, at}], fin}).
  function gancho() {
    const G = DATA.gancho; if (!FUT || !G || !G.items?.length) return;
    const fin = G.fin ?? G.items[G.items.length - 1].at + 1.0, t0 = G.items[0].at;
    const capa = h("div", "", `position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse 90% 60% at 50% 45%, ${R.fondoOscuro2} 0%, ${R.fondoProfundo} 70%)`); root.appendChild(capa);
    const ancho = W - 2 * (SAFE.x0 + 20), med = h("span", "", "position:absolute;visibility:hidden;white-space:nowrap;font-family:var(--display);font-weight:700;font-size:100px;letter-spacing:2px"); document.body.appendChild(med);
    const els = G.items.map((it, i) => {
      med.textContent = it.texto.toUpperCase(); const fs = Math.min(230, Math.floor((100 * ancho) / med.getBoundingClientRect().width));
      const ult = i === G.items.length - 1, e = h("div", "", `position:absolute;left:0;right:0;top:${Math.round(H * 0.44 - fs * 0.55)}px;text-align:center;white-space:nowrap;font-family:var(--display);font-weight:700;font-size:${fs}px;letter-spacing:2px;line-height:1.1;color:${ult ? R.acento : R.tinta};${ult ? `text-shadow:0 0 40px ${R.brillo}` : ""}`, esc(it.texto.toUpperCase()));
      capa.appendChild(e); return { e, a: it.at, b: G.items[i + 1]?.at ?? fin };
    }); med.remove();
    const barra = h("div", "", `position:absolute;left:${SAFE.x0 + 20}px;right:${SAFE.x0 + 20}px;top:${Math.round(H * 0.6)}px;height:3px;background:linear-gradient(90deg, ${R.acento}, ${R.acento2});transform-origin:left`); capa.appendChild(barra);
    UPD.push((t) => {
      const vis = t < fin + 0.35; capa.style.display = vis ? "block" : "none"; if (!vis) return;
      capa.style.opacity = (1 - E.inOutCubic(prog(t, fin, 0.3))).toFixed(3);
      els.forEach(({ e, a, b }) => { const p = E.outQuint(prog(t, a, 0.35)), q = b >= fin ? 0 : prog(t, b - 0.06, 0.14);
        e.style.opacity = (t < a ? 0 : (1 - q) * clamp(p * 1.5)).toFixed(3); e.style.filter = p < 1 ? `blur(${((1 - p) * 16).toFixed(2)}px)` : "none";
        e.style.transform = `scale(${(1.18 - 0.18 * p - 0.06 * q).toFixed(4)}) translateY(${(-40 * q).toFixed(1)}px)`; });
      barra.style.transform = `scaleX(${prog(t, t0, fin - t0).toFixed(4)})`;
    });
  }
  // silueta de la taza como máscara (para la transición "taza")
  const MASCARA_TAZA = `url("data:image/svg+xml,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><path d='M9 24h40v15c0 9.4-7.6 17-17 17h-6C16.6 56 9 48.4 9 39z'/><path d='M49 28h3.5a7.5 7.5 0 0 1 0 15H48' fill='none' stroke='black' stroke-width='4'/></svg>")}")`;
  // Transiciones estilo comercial: empuje con foco (apple), revelado por la silueta de la taza (taza) y corte de señal (corte).
  TRX.apple = (pd, nd, p) => {
    const a = E.inOutCubic(clamp(p / 0.6)), b = E.outQuint(clamp((p - 0.4) / 0.6)), en = p > 0 && p < 1;
    pd.opacity = (1 - a).toFixed(3); pd.transform = `scale(${(1 + 0.22 * a).toFixed(4)})`; pd.filter = en ? `blur(${(16 * a).toFixed(2)}px) brightness(${(1 - 0.6 * a).toFixed(3)})` : "none";
    nd.opacity = b.toFixed(3); nd.transform = `scale(${(0.88 + 0.12 * b).toFixed(4)})`; nd.filter = en ? `blur(${(14 * (1 - b)).toFixed(2)}px) brightness(${(0.5 + 0.5 * b).toFixed(3)})` : "none";
  };
  TRX.taza = (pd, nd, p, fx) => {
    const q = E.inOutCubic(p), sz = Math.round(150 * Math.pow(60, q)), b = fx.borde.style; // de 150 px a 9000 px: acercamiento exponencial a través de la taza
    b.visibility = p > 0.02 && p < 0.97 ? "visible" : "hidden"; b.width = b.height = `${sz}px`; b.opacity = clamp(2.5 - 2.5 * q).toFixed(3);
    b.transform = `translate(${(W / 2 - sz * 0.453).toFixed(1)}px, ${(H / 2 - sz * 0.625).toFixed(1)}px)`;
    nd.opacity = 1;
    if (p < 1) { nd.webkitMaskImage = MASCARA_TAZA; nd.webkitMaskRepeat = "no-repeat"; nd.webkitMaskSize = `${sz}px ${sz}px`; nd.webkitMaskPosition = `${(W / 2 - sz * 0.453).toFixed(1)}px ${(H / 2 - sz * 0.625).toFixed(1)}px`; }
    pd.opacity = 1; pd.transform = `scale(${(1 + 0.08 * q).toFixed(4)})`; pd.filter = p > 0 && p < 1 ? `brightness(${(1 - 0.7 * Math.min(1, q * 3)).toFixed(3)})` : "none";
  };
  // Ola de café: una ola oscura con borde de crema sube y cubre; detrás ya está la escena nueva.
  TRX.cafe = (pd, nd, p, fx) => {
    const q = E.inOutCubic(p), o = fx.ola.style, on = p >= 0.5;
    o.visibility = p > 0 && p < 1 ? "visible" : "hidden"; o.transform = `translateY(${lerp(H, -1.6 * H, q).toFixed(1)}px)`;
    pd.opacity = on ? 0 : 1; nd.opacity = on ? 1 : 0; pd.transform = `translateY(${(-70 * q).toFixed(1)}px)`; nd.transform = `translateY(${(70 * (1 - q)).toFixed(1)}px)`;
  };
  TRX.corte = (pd, nd, p, fx) => {
    const on = p >= 0.5, k = 1 - Math.abs(p - 0.5) * 2, d = on ? nd : pd;
    pd.opacity = on ? 0 : 1; nd.opacity = on ? 1 : 0;
    d.transform = `scale(${(1 + 0.05 * k).toFixed(4)}) translateX(${((on ? 1 : -1) * 26 * k).toFixed(1)}px)`;
    d.filter = p > 0 && p < 1 ? `brightness(${(1 + 0.8 * k).toFixed(3)}) saturate(${(1 + 0.4 * k).toFixed(3)})` : "none";
    fx.linea.style.visibility = p > 0 && p < 1 ? "visible" : "hidden"; fx.linea.style.top = `${lerp(-10, H, E.inOutCubic(p)).toFixed(1)}px`; fx.linea.style.opacity = k.toFixed(3);
  };

  function hud() {
    if (DATA.marca.estilo !== "futurista") return;
    const A = R.acento, A2 = R.acento2, capa = h("div", "", "position:absolute;inset:0;pointer-events:none;overflow:hidden"); root.appendChild(capa);
    capa.appendChild(h("div", "", `position:absolute;inset:0;opacity:.5;background-image:linear-gradient(${R.linea} 1px,transparent 1px),linear-gradient(90deg,${R.linea} 1px,transparent 1px);background-size:72px 72px;-webkit-mask-image:radial-gradient(ellipse 85% 70% at 50% 40%,#000 0%,transparent 78%);mask-image:radial-gradient(ellipse 85% 70% at 50% 40%,#000 0%,transparent 78%);opacity:.22`));
    const piso = h("div", "", `position:absolute;left:-50%;width:200%;top:${H * 0.66}px;height:${H * 0.6}px;transform-origin:50% 0;transform:perspective(${H * 0.5}px) rotateX(72deg);background-image:linear-gradient(${A}55 2px,transparent 2px),linear-gradient(90deg,${A}44 2px,transparent 2px);background-size:120px 120px;-webkit-mask-image:linear-gradient(#0000,#000 30%,#0000 95%);mask-image:linear-gradient(#0000,#000 30%,#0000 95%);opacity:.32`);
    capa.appendChild(piso);
    capa.appendChild(h("div", "", `position:absolute;left:0;right:0;top:${H * 0.66 - 2}px;height:3px;background:linear-gradient(90deg,transparent,${A},${A2},transparent);opacity:.55;filter:blur(1px)`));
    const barrido = h("div", "", `position:absolute;left:0;right:0;height:220px;background:linear-gradient(transparent,${A}14 45%,${A}38 50%,${A}14 55%,transparent);mix-blend-mode:screen`);
    capa.appendChild(barrido);
    const L = 54, g = 3, m = 36, esq = [[m, m, "top", "left"], [W - m - L, m, "top", "right"], [m, H - m - L, "bottom", "left"], [W - m - L, H - m - L, "bottom", "right"]];
    for (const [x, y, v, hz] of esq) capa.appendChild(h("div", "", `position:absolute;left:${x}px;top:${y}px;width:${L}px;height:${L}px;border-${v}:${g}px solid ${A};border-${hz}:${g}px solid ${A};opacity:.7;filter:drop-shadow(0 0 6px ${A})`));
    const punto = h("div", "", `position:absolute;left:${W - m - L - 26}px;top:${m + 6}px;width:12px;height:12px;border-radius:50%;background:${A2};box-shadow:0 0 14px ${A2}`); capa.appendChild(punto);
    UPD.push((t) => {
      piso.style.backgroundPosition = `0 ${(t * 60) % 120}px, 0 0`;
      barrido.style.top = `${((t % 6) / 6) * (H + 440) - 220}px`;
      punto.style.opacity = 0.35 + 0.65 * (0.5 + 0.5 * Math.cos(t * Math.PI));
    });
  }

  // ---------- arranque ----------
  (async () => {
    // espera a que se ejecuten todos los <script> (motion.js registra componentes) y a las fuentes
    await new Promise((r) => (document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", r) : r()));
    // carga explícita de las fuentes web locales (Fraunces) antes de medir textos: el render no depende del azar de la carga
    await Promise.all(["700 100px Fraunces", "italic 700 100px Fraunces", "400 100px Fraunces", "700 100px D-DIN", "400 100px D-DIN", "italic 400 100px D-DIN", "700 100px 'Space Grotesk'", "500 100px 'Space Grotesk'", "400 100px 'Space Grotesk'"].map((f) => document.fonts.load(f, "Aá¿?$0").catch(() => {})));
    await document.fonts.ready;
    if (DATA.poster) { await poster(DATA.poster); hud(); UPD.forEach((f) => f(1.2)); window.seek = () => {}; window.done = true; return; }
    fondo(P.fondo, escenasCapa);
    DATA.escenas.forEach(escena);
    efectos();
    pelicula(P.fondo);
    hud();
    interfaz();
    gancho();
    apertura();
    await Promise.all(FOTOS.map((i) => i.decode().catch(() => {})));
    ajustar();
    window.seek = (t) => {
      ESC.forEach((e) => { const st = e.d.style; st.visibility = "hidden"; st.transform = st.clipPath = st.webkitMaskImage = ""; st.filter = "none"; st.opacity = 1; e.S.op = 0; });
      FX.cortina.style.visibility = FX.destello.style.visibility = FX.linea.style.visibility = FX.borde.style.visibility = FX.ola.style.visibility = "hidden";
      for (let i = 0; i < ESC.length; i++) {
        const e = ESC[i], nx = ESC[i + 1];
        if (t >= e.S.a - TR && t < e.S.b + TR) {
          e.d.style.visibility = "visible"; e.d.style.opacity = 1; e.S.op = 1; aplicarCamara(e, t);
          if (nx && t >= nx.S.a - TR) { const p = transicion(e, nx, t), op = (d) => { const v = parseFloat(d.style.opacity); return isNaN(v) ? 1 : v; }; e.S.op = Math.min(1 - p, op(e.d)); nx.S.op = Math.min(p, op(nx.d)); aplicarCamara(nx, t); break; }
          if (i === 0 && t < e.S.a + 0.3) { e.d.style.opacity = E.outCubic(prog(t, 0, 0.3)); }
        }
      }
      UPD.forEach((f) => f(t));
    };
    window.seek(0); window.TOTAL = DATA.total; window.done = true;
  })();
})();
