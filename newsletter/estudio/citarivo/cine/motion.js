// Citarivo Motion v0.4 · extensiones del runtime Cine (se cargan después de runtime.js).
// Geometría editorial, ilustración vectorial, tipografía con volumen y datos cinematográficos.
// Todo es SVG/HTML/CSS generado por código, sin dependencias ni red. Estado = función pura de t.
"use strict";
(() => {
  const K = window.CINE;
  const { C, E, TRX, h, s, UPD, TEXTOS, W, H, clamp, lerp, prog, fmt, esc, union, mulberry32 } = K;

  // ---------- lenguaje de movimiento Citarivo ----------
  // Curva base: bezier(.16,1,.3,1) = arranque decidido, llegada muy suave (nada lineal).
  function bezier(x1, y1, x2, y2) {
    const A = (a, b) => 1 - 3 * b + 3 * a, B = (a, b) => 3 * b - 6 * a, Cc = (a) => 3 * a;
    const f = (t, a, b) => ((A(a, b) * t + B(a, b)) * t + Cc(a)) * t, df = (t, a, b) => 3 * A(a, b) * t * t + 2 * B(a, b) * t + Cc(a);
    return (x) => { if (x <= 0) return 0; if (x >= 1) return 1; let t = x; for (let i = 0; i < 8; i++) { const d = df(t, x1, x2); if (Math.abs(d) < 1e-6) break; t -= (f(t, x1, x2) - x) / d; } return f(clamp(t), y1, y2); };
  }
  E.citarivo = bezier(0.16, 1, 0.3, 1);
  // Anticipación: retrocede un poco (5 %) antes de salir. Para entradas con peso.
  E.anticipa = (x) => (x <= 0 ? 0 : x < 0.16 ? -0.05 * Math.sin((Math.PI * x) / 0.16) : E.citarivo((x - 0.16) / 0.84));
  // Asentar: llega, se pasa apenas y se acomoda (movimiento secundario de objetos que "aterrizan").
  E.asentar = (x) => (x >= 1 ? 1 : 1 - Math.exp(-7.5 * x) * Math.cos(8.5 * x));
  const EASE = (n) => E[n] || E.citarivo;

  // ---------- color ----------
  function rgb(c) {
    if (!c) return [0, 0, 0, 1];
    if (c[0] === "#") { const v = c.length === 4 ? c.slice(1).split("").map((x) => x + x).join("") : c.slice(1, 7); return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16)).concat(1); }
    const m = c.match(/[\d.]+/g).map(Number); return [m[0], m[1], m[2], m[3] ?? 1];
  }
  const mezcla = (a, b, t) => { const x = rgb(a), y = rgb(b); return `rgb(${[0, 1, 2].map((i) => Math.round(lerp(x[i], y[i], clamp(t)))).join(",")})`; };
  // Un color siempre es un rol de la marca: "acento", "claro:enfasis" (variante clara) u "oscuro:tinta" (variante oscura).
  const rol = (S, n, def) => (!n ? def : n.startsWith("claro:") ? K.R0[n.slice(6)] || def : n.startsWith("oscuro:") ? K.RO[n.slice(7)] || def : S.R[n] || def);
  let UID = 0; const uid = (p) => `${p}${++UID}`;

  // ---------- proyector 3D (axonométrico con giro y elevación) ----------
  // Mundo: x a la derecha, y hacia el espectador, z hacia arriba. Unidades → px con "escala".
  function proyector(o) {
    const yaw = (o.yaw * Math.PI) / 180, el = (o.elev * Math.PI) / 180, cy = Math.cos(yaw), sy = Math.sin(yaw), se = Math.sin(el), ce = Math.cos(el), k = o.escala;
    const f = (x, y, z) => { const xr = x * cy - y * sy, yr = x * sy + y * cy; return [o.ox + xr * k, o.oy + (yr * se - z * ce) * k, yr * ce + z * se]; };
    f.rot = (nx, ny) => [nx * cy - ny * sy, nx * sy + ny * cy];
    return f;
  }
  const LUZ = [-0.5, 0.42, 0.76]; // luz fija respecto a la cámara (arriba a la izquierda, al frente)

  // Escenario 3D: cajas con caras sombreadas, aristas, luz interior y halo. Lo usan iso, barras3d y compartimentos.
  function escenario3d(S, svg, opts = {}) {
    const defs = s("defs", {}); svg.appendChild(defs);
    const capaRef = s("g", { opacity: opts.reflejo || 0 }), capaHalo = s("g", {}), capa = s("g", {});
    svg.append(capaRef, capaHalo, capa);
    if (opts.reflejo) { // reflejo que se desvanece hacia abajo
      const mid = uid("mr"), gid = uid("gr"), lg = s("linearGradient", { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 });
      lg.append(s("stop", { offset: "0", "stop-color": "#fff", "stop-opacity": 1 }), s("stop", { offset: "1", "stop-color": "#fff", "stop-opacity": 0 }));
      const m = s("mask", { id: mid, maskUnits: "userSpaceOnUse", x: -2000, y: -2000, width: 6000, height: 6000 });
      const r = s("rect", { x: -2000, y: 0, width: 6000, height: 600, fill: `url(#${gid})` }); m.appendChild(r); defs.append(lg, m); capaRef.setAttribute("mask", `url(#${mid})`); capaRef._maskRect = r;
    }
    const halo = uid("hl"), rg = s("radialGradient", { id: halo });
    rg.append(s("stop", { offset: "0", "stop-color": S.R.acento2, "stop-opacity": 0.85 }), s("stop", { offset: "0.35", "stop-color": S.R.acento, "stop-opacity": 0.35 }), s("stop", { offset: "1", "stop-color": S.R.acento, "stop-opacity": 0 }));
    defs.appendChild(rg);
    const cajas = [];
    const CARAS = [ // [normal, índices de esquinas]
      [[0, 0, 1], [4, 5, 6, 7]], [[0, 1, 0], [3, 2, 6, 7]], [[0, -1, 0], [0, 1, 5, 4]], [[1, 0, 0], [1, 2, 6, 5]], [[-1, 0, 0], [0, 3, 7, 4]],
    ];
    function agregar(c) {
      const g = s("g", {}), polys = CARAS.map(() => s("polygon", { "stroke-linejoin": "round", pathLength: 1 }));
      const vent = CARAS.map(() => s("polygon", {})); polys.forEach((p, i) => g.append(p, vent[i]));
      const hc = s("ellipse", { fill: `url(#${halo})` }); capaHalo.appendChild(hc);
      let ref = null; if (opts.reflejo) { ref = s("g", {}); const rp = CARAS.slice(1).map(() => s("polygon", {})); ref.append(...rp); ref._p = rp; capaRef.appendChild(ref); }
      const caja = Object.assign({ w: 1, d: 1, h: 1, x: 0, y: 0, z: 0, op: 1, trazo: 1, relleno: 1, luz: 0, color: S.R.fondoOscuro2 }, c, { g, polys, vent, hc, ref });
      capa.appendChild(g); cajas.push(caja); return caja;
    }
    function dibujar(P, piso = 0) {
      const orden = [];
      for (const c of cajas) {
        const v = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]].map(([a, b, d]) => P(c.x + a * c.w, c.y + b * c.d, c.z + d * c.h));
        const cen = P(c.x + c.w / 2, c.y + c.d / 2, c.z + c.h / 2); orden.push([cen[2], c]);
        const vis = c.op > 0.002 && c.h > 0.001;
        c.g.setAttribute("opacity", vis ? c.op.toFixed(3) : 0);
        CARAS.forEach(([n, idx], fi) => {
          const p = c.polys[fi], w = c.vent[fi];
          const [nx, ny] = P.rot(n[0], n[1]), nz = n[2], frente = fi === 0 || ny > 0.0001;
          if (!vis || !frente) { p.setAttribute("display", "none"); w.setAttribute("display", "none"); return; }
          p.removeAttribute("display");
          const pts = idx.map((j) => v[j]); p.setAttribute("points", pts.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(" "));
          const b = Math.max(0, nx * LUZ[0] + ny * LUZ[1] + nz * LUZ[2]);
          const base = c.luz > 0 ? mezcla(c.color, c.colorLuz || S.R.acento2, c.luz * (fi === 0 ? 0.9 : 0.6)) : c.color;
          p.setAttribute("fill", mezcla(opts.sombra || "#000", base, 0.42 + 0.58 * b));
          p.setAttribute("fill-opacity", c.relleno.toFixed(3));
          p.setAttribute("stroke", c.arista || (S.oscuro ? "rgba(255,248,238,.34)" : "rgba(43,26,18,.28)"));
          p.setAttribute("stroke-width", c.grosor || 1.6);
          p.setAttribute("stroke-dasharray", 1); p.setAttribute("stroke-dashoffset", (1 - c.trazo).toFixed(3));
          // luz interior: ventana encendida en caras laterales
          if (c.luz > 0.01 && fi > 0 && c.ventana !== false) {
            const cx = pts.reduce((a, q) => a + q[0], 0) / 4, cyy = pts.reduce((a, q) => a + q[1], 0) / 4, f = 0.56;
            w.removeAttribute("display");
            w.setAttribute("points", pts.map((q) => `${(cx + (q[0] - cx) * f).toFixed(1)},${(cyy + (q[1] - cyy) * f).toFixed(1)}`).join(" "));
            w.setAttribute("fill", S.R.acento2); w.setAttribute("opacity", (c.luz * (0.55 + 0.45 * b)).toFixed(3));
          } else w.setAttribute("display", "none");
        });
        // halo de luz interior (iluminación que se derrama)
        const lr = c.luz * c.op;
        if (lr > 0.01) { c.hc.removeAttribute("display"); c.hc.setAttribute("cx", cen[0].toFixed(1)); c.hc.setAttribute("cy", cen[1].toFixed(1)); c.hc.setAttribute("rx", (P.k * 1.7 * Math.max(c.w, c.d)).toFixed(1)); c.hc.setAttribute("ry", (P.k * 1.2 * Math.max(c.w, c.d, c.h)).toFixed(1)); c.hc.setAttribute("opacity", lr.toFixed(3)); }
        else c.hc.setAttribute("display", "none");
        if (c.ref) { // reflejo: caras laterales de la caja reflejada bajo el piso
          const vr = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]].map(([a, b, d]) => P(c.x + a * c.w, c.y + b * c.d, 2 * piso - (c.z + d * c.h)));
          CARAS.slice(1).forEach(([n, idx], fi) => {
            const rp = c.ref._p[fi], [nx, ny] = P.rot(n[0], n[1]);
            if (!vis || ny <= 0.0001) { rp.setAttribute("display", "none"); return; }
            rp.removeAttribute("display"); rp.setAttribute("points", idx.map((j) => `${vr[j][0].toFixed(1)},${vr[j][1].toFixed(1)}`).join(" "));
            const b = Math.max(0, nx * LUZ[0] + ny * LUZ[1]); rp.setAttribute("fill", mezcla("#000", c.luz > 0 ? mezcla(c.color, S.R.acento2, c.luz * 0.6) : c.color, 0.4 + 0.6 * b));
          });
          c.ref.setAttribute("opacity", vis ? c.op.toFixed(3) : 0);
        }
      }
      orden.sort((a, b) => a[0] - b[0] || cajas.indexOf(a[1]) - cajas.indexOf(b[1]));
      let ok = true; orden.forEach(([, c], i) => { if (capa.childNodes[i] !== c.g) ok = false; });
      if (!ok) orden.forEach(([, c]) => capa.appendChild(c.g));
    }
    return { agregar, dibujar, cajas, capaRef };
  }

  // Cámara del componente: giro y elevación que derivan suavemente durante la escena (cámara digital).
  function camara3d(S, o) {
    const t0 = S.a, t1 = S.b, yaw = o.yaw ?? [40, 50], el = o.elev ?? 30;
    return (t) => { const p = E.inOutSine(prog(t, t0 - 0.3, t1 - t0 + 0.6)); const P = proyector({ yaw: Array.isArray(yaw) ? lerp(yaw[0], yaw[1], p) : yaw, elev: Array.isArray(el) ? lerp(el[0], el[1], p) : el, escala: o.escala || 80, ox: o.x, oy: o.y }); P.k = o.escala || 80; return P; };
  }
  function lienzoSVG(S, o) {
    const svg = s("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}` }); svg.style.cssText = "position:absolute;left:0;top:0;overflow:visible";
    S.capa(o.capa || "medio").appendChild(svg); return svg;
  }
  function etiquetaHTML(S, o, txt, estilo) {
    const e = h("div", "txt", `position:absolute;left:0;top:0;white-space:nowrap;font-family:var(--display);${estilo}`, txt);
    S.capa(o.capa || "frente").appendChild(e); TEXTOS.push({ el: e, vis: () => +e.style.opacity * S.vis() }); return e;
  }
  const colocar = (e, x, y, ax = 0.5, ay = 1) => { e.style.transform = `translate(${Math.round(x - e.offsetWidth * ax)}px, ${Math.round(y - e.offsetHeight * ay)}px)`; };

  // Plano de color de la marca (p. ej. canela) con degradado y viñeta interna: fondo para tipografía monumental.
  C.plano = (S, o) => {
    const R = S.R, capa = S.capa(o.capa || "fondo");
    let a = rol(S, o.de, R.acento), b = rol(S, o.a, R.enfasis);
    // estilo futurista: el texto es claro, así que un plano de acento se vuelve un brillo oscuro (contraste ≥ 4.5:1)
    if (window.DATA?.marca?.estilo === "futurista") { a = mezcla(a, R.fondo, 0.8); b = mezcla(b, R.fondoProfundo || R.fondo, 0.92); }
    capa.appendChild(h("div", "", `position:absolute;inset:-8%;background:radial-gradient(ellipse 110% 75% at ${o.luz?.[0] ?? 35}% ${o.luz?.[1] ?? 30}%, ${mezcla(a, "#fff", 0.12)} 0%, ${a} 45%, ${b} 100%)`));
    const tex = h("div", "", `position:absolute;inset:-8%;opacity:${o.textura ?? 0.5};background-image:repeating-linear-gradient(115deg, rgba(255,255,255,.035) 0 2px, transparent 2px 22px)`); capa.appendChild(tex);
  };

  // ---------- 1. EDITORIAL GEOMETRY ----------
  // Estructura isométrica de cajas: se traza en líneas, se rellena, aterriza y enciende su luz interior.
  // cajas: [{x,y,z,w,d,h, luz:0..1, apagarEn, encenderEn, color(rol), etiqueta, at}]
  C.iso = (S, o) => {
    const svg = lienzoSVG(S, o), esc3 = escenario3d(S, svg, { reflejo: o.reflejo, sombra: S.oscuro ? S.R.fondoProfundo : S.R.tenue });
    const cam = camara3d(S, o), t0 = S.at(o.at ?? 0), ritmo = o.ritmo ?? 0.07, caida = o.caida ?? 3;
    const items = (o.cajas || []).map((c, i) => {
      const caja = esc3.agregar({ ...c, color: rol(S, c.color, S.oscuro ? S.R.fondoOscuro2 : S.R.superficieFuerte), colorLuz: rol(S, c.colorLuz, S.R.acento2), luz: 0 });
      const ta = c.at != null ? S.at(c.at) : t0 + i * ritmo, lb = c.etiqueta ? etiquetaHTML(S, o, esc(c.etiqueta), `font-weight:700;font-size:${o.etiquetaSize || 34}px;color:${S.R.tinta};letter-spacing:.5px`) : null;
      return { c, caja, ta, lb, z0: c.z || 0, h0: c.h ?? 1, x0: c.x || 0, y0: c.y || 0 };
    });
    UPD.push((t) => {
      const P = cam(t);
      for (const it of items) {
        const { c, caja, ta } = it;
        const pl = prog(t, ta, 0.55), pf = prog(t, ta + 0.25, 0.6), pz = prog(t, ta, o.modo === "crecer" ? 0.9 : 0.75);
        caja.trazo = E.inOutCubic(pl); caja.relleno = E.citarivo(pf); caja.op = clamp(pl * 3);
        if (o.modo === "crecer") { caja.h = it.h0 * E.anticipa(pz); caja.z = it.z0; }
        else { caja.z = it.z0 + caida * (1 - E.asentar(pz)); caja.h = it.h0; }
        let luz = c.luz ? c.luz * E.citarivo(prog(t, S.at(c.encenderEn ?? (c.at ?? 0) + 0.5), 0.6)) : 0;
        if (c.apagarEn != null) luz *= 1 - E.inOutCubic(prog(t, S.at(c.apagarEn), 0.35));
        caja.luz = luz + (luz > 0 ? 0.06 * Math.sin(t * 2.2 + it.x0) : 0);
        if (c.mover) { const pm = E.citarivo(prog(t, S.at(c.mover.at), c.mover.dur || 0.9)); caja.x = it.x0 + (c.mover.dx || 0) * pm; caja.y = it.y0 + (c.mover.dy || 0) * pm; caja.z = caja.z + (c.mover.dz || 0) * pm; }
        if (it.lb) { const [px, py] = P(caja.x + caja.w / 2, caja.y + caja.d / 2, caja.z + caja.h); const q = E.citarivo(prog(t, ta + 0.6, 0.6)); it.lb.style.opacity = q * (c.atenuarEn != null ? 1 - 0.55 * E.inOutCubic(prog(t, S.at(c.atenuarEn), 0.6)) : 1); colocar(it.lb, px, py - 18 - (1 - q) * 20); }
        if (c.atenuarEn != null) caja.op *= 1 - 0.55 * E.inOutCubic(prog(t, S.at(c.atenuarEn), 0.6));
      }
      esc3.dibujar(P);
    });
  };

  // Retícula editorial y líneas arquitectónicas: columnas que se trazan, línea base y piso en perspectiva.
  C.reticula = (S, o) => {
    const svg = lienzoSVG(S, { capa: o.capa || "fondo" }), t0 = S.at(o.at ?? 0), col = o.color || (S.oscuro ? "rgba(255,248,238,.13)" : "rgba(43,26,18,.12)");
    const lineas = [];
    const L = (x1, y1, x2, y2, w = 1.5, c = col) => { const l = s("line", { x1, y1, x2, y2, stroke: c, "stroke-width": w, pathLength: 1, "stroke-dasharray": 1, "stroke-dashoffset": 1 }); svg.appendChild(l); lineas.push(l); return l; };
    const n = o.columnas ?? 6, x0 = o.x0 ?? 96, x1 = o.x1 ?? 984;
    if (n) for (let i = 0; i <= n; i++) L(x0 + ((x1 - x0) * i) / n, o.y0 ?? 0, x0 + ((x1 - x0) * i) / n, o.y1 ?? H);
    (o.horizontales || []).forEach((y) => L(0, y, W, y, 1.5));
    if (o.perspectiva) { // piso con punto de fuga: líneas que convergen y transversales que se acercan
      const { fx = W / 2, fy = 760, piso = 1500, n: m = 14 } = o.perspectiva;
      for (let i = 0; i <= m; i++) L(fx, fy, lerp(-900, W + 900, i / m), piso + 600, 1.4);
      for (let j = 1; j <= 7; j++) { const yy = fy + (piso + 600 - fy) * (j / 7) ** 1.8; L(0, yy, W, yy, 1.2); }
    }
    const marcas = (o.indices || []).map((txt, i) => { const e = h("div", "", `position:absolute;left:${x0 + ((x1 - x0) * i) / n + 10}px;top:${(o.yIndices ?? 1460)}px;font-family:var(--display);font-weight:600;font-size:18px;letter-spacing:3px;color:${col}`, esc(txt)); S.capa(o.capa || "fondo").appendChild(e); return e; });
    UPD.push((t) => {
      lineas.forEach((l, i) => l.setAttribute("stroke-dashoffset", (1 - E.inOutCubic(prog(t, t0 + i * (o.ritmo ?? 0.04), o.dur ?? 1.1))).toFixed(4)));
      marcas.forEach((e, i) => { e.style.opacity = E.citarivo(prog(t, t0 + 0.4 + i * 0.05, 0.6)); });
    });
  };

  // Luz volumétrica simulada: haces suaves desde un foco, con deriva lenta. No es un destello: es ambiente.
  C.luzvol = (S, o) => {
    const capa = S.capa(o.capa || "fondo"), n = o.haces || 4, fx = o.x ?? W * 0.3, fy = o.y ?? -120, t0 = S.at(o.at ?? 0);
    const col = rol(S, o.color, S.R.brillo), rnd = mulberry32(331 + S.i * 17);
    const hs = Array.from({ length: n }, (_, i) => {
      const ang = lerp(o.abanico?.[0] ?? -18, o.abanico?.[1] ?? 22, n > 1 ? i / (n - 1) : 0.5), an = 90 + rnd() * 140;
      const e = h("div", "", `position:absolute;left:${fx - an / 2}px;top:${fy}px;width:${an}px;height:${o.largo || 2100}px;transform-origin:50% 0;background:linear-gradient(180deg, ${col} 0%, transparent 85%);filter:blur(${18 + rnd() * 14}px);mix-blend-mode:screen;clip-path:polygon(42% 0,58% 0,100% 100%,0 100%)`);
      capa.appendChild(e); return { e, ang, f: rnd() * 6.28, op: 0.25 + rnd() * 0.3 };
    });
    UPD.push((t) => { const p = E.citarivo(prog(t, t0, 1.4)); for (const x of hs) { x.e.style.transform = `rotate(${x.ang + Math.sin(t * 0.35 + x.f) * 2.2}deg)`; x.e.style.opacity = (p * x.op * (o.fuerza ?? 1) * (0.8 + 0.2 * Math.sin(t * 0.6 + x.f))).toFixed(3); } });
  };

  // Enfoque: desenfoca una capa al principio (o al final) de la escena: transición de foco dentro del plano.
  C.enfoque = (S, o) => {
    const c = S.capa(o.capa || "fondo"), t0 = S.at(o.at ?? 0);
    UPD.push((t) => { const p = E.inOutCubic(prog(t, t0, o.dur ?? 0.9)), b = lerp(o.desde ?? 10, o.hasta ?? 0, p); c.style.filter = b > 0.05 ? `blur(${b.toFixed(2)}px)` : "none"; });
  };

  // ---------- 2. VISUAL STORYTELLING ----------
  // Objetos modulares hechos de formas geométricas (originales). Cada uno es una lista de formas en un lienzo 200×200.
  const OBJ = {
    casa: (R) => [["path", { d: "M36 96 L100 40 L164 96 Z", fill: R.enfasis }], ["rect", { x: 50, y: 92, width: 100, height: 76, fill: R.acento }], ["rect", { x: 88, y: 120, width: 26, height: 48, rx: 3, fill: R.fondoProfundo }], ["rect", { x: 124, y: 108, width: 16, height: 16, rx: 2, fill: R.acento2 }]],
    comida: (R) => [["path", { d: "M30 104 H170 A70 66 0 0 1 30 104 Z", fill: R.acento }], ["rect", { x: 24, y: 96, width: 152, height: 12, rx: 6, fill: R.enfasis }], ["path", { d: "M78 82 C70 66 90 58 80 40", fill: "none", stroke: R.acento2, "stroke-width": 8, "stroke-linecap": "round" }], ["path", { d: "M112 82 C104 66 124 58 114 40", fill: "none", stroke: R.acento2, "stroke-width": 8, "stroke-linecap": "round" }]],
    foco: (R) => [["circle", { cx: 100, cy: 82, r: 46, fill: R.acento2 }], ["rect", { x: 80, y: 124, width: 40, height: 16, rx: 3, fill: R.acento }], ["rect", { x: 84, y: 144, width: 32, height: 14, rx: 3, fill: R.enfasis }], ["path", { d: "M100 20 V8 M48 40 L38 30 M152 40 L162 30 M30 86 H16 M170 86 H184", stroke: R.acento2, "stroke-width": 7, "stroke-linecap": "round", fill: "none" }]],
    autobus: (R) => [["rect", { x: 26, y: 50, width: 148, height: 96, rx: 18, fill: R.acento }], ["rect", { x: 40, y: 64, width: 52, height: 34, rx: 6, fill: R.acento2 }], ["rect", { x: 104, y: 64, width: 56, height: 34, rx: 6, fill: R.acento2 }], ["circle", { cx: 62, cy: 150, r: 15, fill: R.fondoProfundo }], ["circle", { cx: 140, cy: 150, r: 15, fill: R.fondoProfundo }]],
    // v0.4.1 (7/12/2026): objetos por tema de noticia
    auto: (R) => [["path", { d: "M24 130 V106 Q24 98 34 96 L58 92 L78 64 Q82 58 92 58 H128 Q138 58 144 66 L162 92 L172 96 Q180 100 180 110 V130 Z", fill: R.acento }], ["path", { d: "M86 68 H108 V92 H70 Z", fill: R.acento2 }], ["path", { d: "M116 68 H128 Q132 68 136 72 L150 92 H116 Z", fill: R.acento2 }], ["rect", { x: 168, y: 104, width: 12, height: 9, rx: 2, fill: R.acento2 }], ["circle", { cx: 62, cy: 132, r: 19, fill: R.fondoProfundo }], ["circle", { cx: 144, cy: 132, r: 19, fill: R.fondoProfundo }], ["circle", { cx: 62, cy: 132, r: 7, fill: R.enfasis }], ["circle", { cx: 144, cy: 132, r: 7, fill: R.enfasis }]],
    fabrica: (R) => [["path", { d: "M20 170 V96 L64 120 V96 L108 120 V96 L152 120 V44 H178 V170 Z", fill: R.acento }], ["rect", { x: 148, y: 36, width: 34, height: 10, rx: 3, fill: R.enfasis }], ["rect", { x: 36, y: 136, width: 24, height: 18, rx: 3, fill: R.acento2 }], ["rect", { x: 80, y: 136, width: 24, height: 18, rx: 3, fill: R.acento2 }], ["rect", { x: 124, y: 136, width: 24, height: 18, rx: 3, fill: R.acento2 }], ["path", { d: "M166 26 C156 16 176 10 166 0", fill: "none", stroke: R.acento2, "stroke-width": 8, "stroke-linecap": "round" }]],
    barco: (R) => [["rect", { x: 36, y: 90, width: 36, height: 30, rx: 3, fill: R.acento }], ["rect", { x: 74, y: 90, width: 36, height: 30, rx: 3, fill: R.acento2 }], ["rect", { x: 112, y: 66, width: 36, height: 54, rx: 3, fill: R.acento }], ["rect", { x: 152, y: 72, width: 20, height: 48, rx: 3, fill: R.fondoProfundo }], ["path", { d: "M14 120 H186 L164 160 H36 Z", fill: R.enfasis }], ["path", { d: "M10 178 C30 170 50 186 70 178 C90 170 110 186 130 178 C150 170 170 186 190 178", fill: "none", stroke: R.acento2, "stroke-width": 7, "stroke-linecap": "round" }]],
    billete: (R) => [["rect", { x: 20, y: 60, width: 160, height: 84, rx: 10, fill: R.acento }], ["circle", { cx: 100, cy: 102, r: 25, fill: R.acento2 }], ["circle", { cx: 42, cy: 80, r: 7, fill: R.enfasis }], ["circle", { cx: 158, cy: 124, r: 7, fill: R.enfasis }]],
    barril: (R) => [["path", { d: "M58 30 H142 Q156 100 142 170 H58 Q44 100 58 30 Z", fill: R.acento }], ["rect", { x: 48, y: 66, width: 104, height: 10, rx: 4, fill: R.enfasis }], ["rect", { x: 48, y: 124, width: 104, height: 10, rx: 4, fill: R.enfasis }]],
    // v0.4.2 (12/12/2026): regalo y tarjeta (regalos de temporada, crédito y pagos)
    regalo: (R) => [["rect", { x: 34, y: 82, width: 132, height: 92, rx: 8, fill: R.acento }], ["rect", { x: 26, y: 62, width: 148, height: 30, rx: 6, fill: R.enfasis }], ["rect", { x: 90, y: 62, width: 20, height: 112, fill: R.acento2 }], ["path", { d: "M100 62 C82 34 52 38 60 56 C66 66 88 64 100 62 Z", fill: R.acento2 }], ["path", { d: "M100 62 C118 34 148 38 140 56 C134 66 112 64 100 62 Z", fill: R.acento2 }]],
    tarjeta: (R) => [["rect", { x: 18, y: 50, width: 164, height: 104, rx: 14, fill: R.acento }], ["rect", { x: 18, y: 72, width: 164, height: 20, fill: R.fondoProfundo }], ["rect", { x: 34, y: 106, width: 34, height: 26, rx: 5, fill: R.acento2 }], ["rect", { x: 34, y: 140, width: 82, height: 6, rx: 3, fill: R.enfasis }], ["circle", { cx: 148, cy: 128, r: 12, fill: R.enfasis }], ["circle", { cx: 162, cy: 128, r: 12, fill: R.acento2, opacity: 0.85 }]],
    frasco: (R) => [["rect", { x: 50, y: 30, width: 100, height: 18, rx: 6, fill: R.enfasis }], ["path", { d: "M56 48 H144 V160 Q144 176 128 176 H72 Q56 176 56 160 Z", fill: "rgba(255,248,238,.10)", stroke: R.tinta, "stroke-width": 4 }]],
  };

  // Ilustración modular: los objetos aparecen por máscara, forma por forma; con "fusionar" se ordenan dentro
  // de un bloque (p. ej. 4 gastos → 1 mes), que es la transformación que explica la idea narrada.
  C.ilustracion = (S, o) => {
    const capa = S.capa(o.capa || "medio"), R = S.R, objs = o.objetos || [], n = objs.length, t0 = S.at(o.at ?? 0);
    const tam = o.tam || 220, cols = o.cols || 2, rows = Math.ceil(n / cols);
    const gx = (o.w - tam) / Math.max(1, cols - 1), gy = rows > 1 ? (o.h - tam) / (rows - 1) : 0;
    const fu = o.fusionar, tf = fu ? S.at(fu.at) : Infinity;
    let bloque = null, bloqueLb = null, bx = 0, by = 0, bw = 0, bh = 0;
    if (fu) {
      bw = fu.w || 560; bh = fu.h || 330; bx = o.x + (o.w - bw) / 2; by = o.y + (o.h - bh) / 2;
      bloque = h("div", "", `position:absolute;left:${bx}px;top:${by}px;width:${bw}px;height:${bh}px;border-radius:34px;background:${S.oscuro ? "linear-gradient(180deg, rgba(255,248,238,.12), rgba(255,248,238,.04))" : R.superficieFuerte};box-shadow:${S.oscuro ? `0 40px 80px rgba(0,0,0,.45), inset 0 0 0 2px ${R.enfasis}` : `0 30px 60px ${R.sombra}, inset 0 0 0 2px ${R.acento}`}`);
      capa.appendChild(bloque);
      if (fu.etiqueta) { bloqueLb = h("div", "txt", `position:absolute;left:${bx}px;top:${by + bh - 84}px;width:${bw}px;text-align:center;font-family:var(--display);font-weight:700;font-size:${fu.size || 40}px;color:${R.tinta}`, esc(fu.etiqueta)); capa.appendChild(bloqueLb); TEXTOS.push({ el: bloqueLb, vis: () => +bloqueLb.style.opacity * S.vis() }); }
    }
    const items = objs.map((nom, i) => {
      const svg = s("svg", { width: tam, height: tam, viewBox: "0 0 200 200" }); svg.style.cssText = `position:absolute;left:0;top:0;overflow:visible`;
      const formas = (OBJ[nom] || OBJ.casa)(R).map(([tag, at], k) => { const e = s(tag, at); svg.appendChild(e); return e; });
      // sombra de contacto: el objeto "pesa"
      const som = h("div", "", `position:absolute;left:0;top:0;width:${tam * 0.7}px;height:${tam * 0.09}px;border-radius:50%;background:radial-gradient(closest-side, ${S.oscuro ? "rgba(0,0,0,.55)" : R.sombra}, transparent)`);
      capa.append(som, svg);
      const col = i % cols, row = Math.floor(i / cols), desf = row % 2 ? (o.asimetria ?? 46) : 0; // composición asimétrica
      const x = o.x + col * gx + desf * (col ? -1 : 1), y = o.y + row * gy + (col % 2 ? (o.escalon ?? 40) : 0);
      const lb = o.etiquetas ? h("div", "txt", `position:absolute;left:0;top:0;width:${tam + 60}px;text-align:center;font-family:var(--display);font-weight:700;font-size:${o.etiquetaSize || 38}px;color:${R.tinta}`, esc(o.etiquetas[i])) : null;
      if (lb) { capa.appendChild(lb); TEXTOS.push({ el: lb, vis: () => +lb.style.opacity * S.vis() }); }
      // destino dentro del bloque
      const mini = tam * (fu?.mini || 0.5), dx = bx + 40 + (i * (bw - 80 - mini)) / Math.max(1, n - 1), dy = by + 56;
      return { svg, formas, som, lb, x, y, dx, dy, mini, ta: t0 + i * (o.ritmo ?? 0.28) };
    });
    UPD.push((t) => {
      const pf = fu ? E.citarivo(prog(t, tf, fu.dur || 1.0)) : 0;
      if (bloque) {
        const pb = E.citarivo(prog(t, tf - 0.15, 0.8));
        bloque.style.opacity = clamp(pb * 2); bloque.style.clipPath = `inset(${((1 - pb) * 50).toFixed(2)}% ${((1 - pb) * 12).toFixed(2)}% round 34px)`;
        if (bloqueLb) { const q = E.citarivo(prog(t, tf + 0.6, 0.6)); bloqueLb.style.opacity = q; bloqueLb.style.transform = `translateY(${(1 - q) * 20}px)`; }
      }
      for (const it of items) {
        const p = prog(t, it.ta, 0.9), e = E.anticipa(p);
        // revelado por máscara: cada forma crece desde su base, escalonada
        it.formas.forEach((f, k) => { const q = E.citarivo(prog(t, it.ta + 0.08 * k, 0.55)); f.style.transformBox = "fill-box"; f.style.transformOrigin = "50% 100%"; f.style.transform = `scale(${(0.2 + 0.8 * q).toFixed(3)}, ${q.toFixed(3)})`; f.style.opacity = clamp(q * 3).toFixed(3); });
        const flot = Math.sin(t * 1.3 + it.ta * 3) * 6 * (1 - pf);
        const x = lerp(it.x, it.dx, pf), y = lerp(it.y + (1 - e) * 80 + flot, it.dy, pf), sc = lerp(1, it.mini / tam, pf);
        it.svg.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${sc.toFixed(4)})`; it.svg.style.transformOrigin = "0 0";
        it.svg.style.opacity = clamp(p * 3).toFixed(3);
        it.som.style.transform = `translate(${(x + tam * sc * 0.15).toFixed(1)}px, ${(lerp(it.y, it.dy, pf) + tam * sc * 0.93).toFixed(1)}px) scale(${(sc * (1 - flot / 60)).toFixed(3)}, ${sc.toFixed(3)})`; it.som.style.opacity = (clamp(p * 2) * (1 - pf)).toFixed(3);
        if (it.lb) { const q = E.citarivo(prog(t, it.ta + 0.4, 0.6)) * (1 - clamp(pf * 3)); it.lb.style.opacity = q.toFixed(3); it.lb.style.transform = `translate(${Math.round(x - 30)}px, ${Math.round(y + tam + 6)}px)`; }
      }
    });
  };

  // Cifra 3D: la entrada de los dígitos es corta (0.35 em) para no cruzar el subtítulo.
  // Monedas procedurales: caen y se apilan (o llenan un frasco). Cada moneda puede valer una cantidad declarada,
  // y la pila es proporcional: nunca se exagera la escala.
  function moneda(S, r) {
    const R = S.R, svg = s("svg", { width: r * 2 + 4, height: r * 1.1 + 18, viewBox: `${-r - 2} ${-r * 0.55 - 2} ${r * 2 + 4} ${r * 1.1 + 18}` });
    svg.style.cssText = "position:absolute;left:0;top:0;overflow:visible";
    svg.append(
      s("rect", { x: -r, y: 0, width: r * 2, height: 12, fill: R.enfasis }), s("ellipse", { cx: 0, cy: 12, rx: r, ry: r * 0.5, fill: R.enfasis }),
      s("ellipse", { cx: 0, cy: 0, rx: r, ry: r * 0.5, fill: R.acento }), s("ellipse", { cx: 0, cy: 0, rx: r * 0.74, ry: r * 0.37, fill: "none", stroke: R.acento2, "stroke-width": 3 }),
      s("path", { d: `M${-r * 0.5} ${-r * 0.16} Q 0 ${-r * 0.42} ${r * 0.5} ${-r * 0.16}`, stroke: "rgba(255,255,255,.5)", "stroke-width": 3, fill: "none", "stroke-linecap": "round" }));
    return svg;
  }
  C.monedas = (S, o) => {
    const capa = S.capa(o.capa || "medio"), t0 = S.at(o.at ?? 0), r = o.radio || 46, alto = o.grosor || 13, rnd = mulberry32(71 + S.i * 7);
    const pilas = o.pilas || [{ n: o.n || 8, x: o.x }]; const ms = [];
    pilas.forEach((pl, j) => { for (let k = 0; k < pl.n; k++) { const e = moneda(S, r); capa.appendChild(e); ms.push({ e, x: pl.x + (rnd() - 0.5) * (o.desorden ?? 6), y: o.y - k * alto, ta: t0 + (pl.at ?? 0) + (j * (o.ritmoPila ?? 0) + k * (o.ritmo ?? 0.09)), rot: (rnd() - 0.5) * 8 }); } });
    const etqs = pilas.map((pl) => (pl.etiqueta ? etiquetaHTML(S, o, esc(pl.etiqueta), `font-weight:800;font-size:${o.etiquetaSize || 40}px;color:${S.R.tinta};font-variant-numeric:tabular-nums`) : null));
    UPD.push((t) => {
      for (const m of ms) { const p = prog(t, m.ta, 0.5), q = E.asentar(p); m.e.style.opacity = p > 0 ? 1 : 0; m.e.style.transform = `translate(${(m.x - r - 2).toFixed(1)}px, ${(m.y - (1 - q) * (o.caida ?? 700) - r * 0.55).toFixed(1)}px) rotate(${(m.rot * (1 - q)).toFixed(2)}deg)`; }
      pilas.forEach((pl, j) => { const e = etqs[j]; if (!e) return; const top = o.y - pl.n * alto - r * 0.6, q = E.citarivo(prog(t, t0 + (pl.at ?? 0) + j * (o.ritmoPila ?? 0) + pl.n * (o.ritmo ?? 0.09) + 0.2, 0.5)); e.style.opacity = q; colocar(e, pl.x, top - 14 - (1 - q) * 16); });
    });
  };

  // ---------- 3. KINETIC TYPOGRAPHY ----------
  // Cifra monumental con extrusión 3D (capas de sombra calculadas), cara frontal con degradado y cambio de cifra
  // dígito por dígito (los que cambian ruedan; los iguales se quedan). Siempre legible: la cara frontal es sólida.
  C.cifra3d = (S, o) => {
    const R = S.R, capa = S.capa(o.capa || "frente"), pre = o.prefijo ?? "$", dec = o.decimales || 0;
    const seq = (o.secuencia || [{ valor: o.valor, at: o.at ?? 0 }]).map((x) => ({ ...x, t: S.at(x.at), txt: pre + fmt(x.valor, dec) + (o.sufijo || "") }));
    const box = h("div", "txt", `position:absolute;left:${o.x}px;top:${o.y}px;width:${o.w}px;height:${o.size * 1.25}px;font-family:var(--display);font-weight:900;line-height:1;white-space:nowrap;text-align:${o.align || "left"};perspective:1600px`);
    capa.appendChild(box);
    // tamaño que cabe en el ancho (medido con la fuente real)
    const med = h("span", "", `position:absolute;visibility:hidden;font-family:var(--display);font-weight:900;font-size:${o.size}px;letter-spacing:${-0.035 * o.size}px;white-space:nowrap`, esc(seq.reduce((a, x) => (x.txt.length > a.length ? x.txt : a), "")));
    document.body.appendChild(med); const prof = o.profundidad ?? 22, extra = prof * 0.9 + 10; const fs = Math.min(o.size, Math.floor((o.size * (o.w - extra)) / med.getBoundingClientRect().width)); med.remove();
    box.style.fontSize = fs + "px"; box.style.letterSpacing = `${-0.035 * fs}px`; box.style.height = `${Math.round(fs * 1.25)}px`;
    const frente = rol(S, o.frente, S.oscuro ? R.cifraA : R.fondo2), frente2 = rol(S, o.frente2, S.oscuro ? R.cifraB : R.superficieFuerte), lado = rol(S, o.lado, R.enfasis), fondoExt = rol(S, o.ladoFondo, R.fondoProfundo);
    const capas = seq.map((x) => {
      const g = h("div", "", "position:absolute;left:0;right:0;top:0;transform-style:preserve-3d");
      const back = h("div", "", `position:absolute;left:0;right:0;top:0;color:${lado}`), front = h("div", "", "position:absolute;left:0;right:0;top:0");
      const chars = [...x.txt].map((ch) => {
        const isPre = pre && ch === pre[0] && x.txt.indexOf(ch) === 0;
        const st = isPre ? "font-size:.5em;vertical-align:.78em;margin-right:.04em;letter-spacing:0;" : "";
        const b = h("span", "", `display:inline-block;${st}`, esc(ch)), f = h("span", "", `display:inline-block;${st}background:linear-gradient(180deg, ${frente} 0%, ${frente} 45%, ${frente2} 100%);-webkit-background-clip:text;background-clip:text;color:transparent`, esc(ch));
        back.appendChild(b); front.appendChild(f); return { b, f, ch };
      });
      g.append(back, front); box.appendChild(g); return { ...x, g, back, front, chars };
    });
    const sombra = (dx, dy, n) => { const L = []; for (let k = 1; k <= n; k++) L.push(`${(dx * k).toFixed(2)}px ${(dy * k).toFixed(2)}px 0 ${mezcla(lado, fondoExt, (k / n) * 0.85)}`); L.push(`${(dx * n + 18).toFixed(1)}px ${(dy * n + 34).toFixed(1)}px 46px rgba(0,0,0,${S.oscuro ? 0.55 : 0.28})`); return L.join(","); };
    let etq = null;
    if (o.etiqueta) { etq = h("div", "txt", `position:absolute;left:${o.x}px;top:${o.y + Math.round(fs * 1.08) + prof}px;width:${o.w}px;text-align:${o.align || "left"};font-family:var(--display);font-weight:600;font-size:${o.etiquetaSize || 42}px;color:${R[o.etiquetaColor || "tenue"]}`, esc(o.etiqueta)); capa.appendChild(etq); TEXTOS.push({ el: etq, vis: () => +etq.style.opacity * S.vis() }); }
    let visible = capas[0];
    TEXTOS.push({ el: box, medir: () => union(visible.chars.map((c) => c.f.getBoundingClientRect())), vis: () => +box.style.opacity * S.vis() * (visible.ok ? 1 : 0) });
    const d = o.cambio ?? 0.7;
    UPD.push((t) => {
      const p0 = E.anticipa(prog(t, capas[0].t, 1.0)), depth = E.citarivo(prog(t, capas[0].t + 0.25, 1.1));
      box.style.opacity = clamp(prog(t, capas[0].t, 0.25) * 2);
      const ang = ((o.angulo ?? 58) + Math.sin(t * 0.5) * 5) * (Math.PI / 180), n = Math.max(1, Math.round(prof * depth)), step = 0.9;
      const tilt = o.giro ?? 7; box.firstChild && (box.style.transform = `translateY(${((1 - p0) * 40).toFixed(1)}px) rotateY(${(-tilt + Math.sin(t * 0.4) * 2).toFixed(2)}deg) rotateX(${(4 * (1 - p0)).toFixed(2)}deg)`);
      const sh = sombra(Math.cos(ang) * step, Math.sin(ang) * step, n);
      // fase activa y transición entre cifras
      let k = 0; for (let i = 0; i < capas.length; i++) if (t >= capas[i].t) k = i;
      capas.forEach((c, i) => {
        const prev = capas[i - 1], esIn = i === k, esOut = i === k - 1 && t < capas[k].t + d + 0.3;
        c.g.style.visibility = esIn || esOut ? "visible" : "hidden"; c.ok = esIn && (i === 0 || t >= capas[i].t + d * 0.8);
        if (esIn) visible = c;
        const L = c.chars.length;
        c.chars.forEach((x, j) => {
          let y = 0, op = 1;
          if (i === 0 && esIn && k === 0) { const q = E.anticipa(prog(t, c.t + j * 0.045, 0.75)); y = (1 - q) * 0.35; op = clamp(q * 3); }
          else if (esIn && prev) { const igual = prev.chars[j - (L - prev.chars.length)] && prev.chars[j - (L - prev.chars.length)].ch === x.ch && L === prev.chars.length; const q = igual ? 1 : E.citarivo(prog(t, c.t + (L - 1 - j) * 0.05, d)); y = (1 - q) * 0.8; op = igual ? 1 : clamp(q * 2.5); }
          else if (esOut) { const nx = capas[k], igual = L === nx.chars.length && nx.chars[j].ch === x.ch; const q = igual ? 0 : E.citarivo(prog(t, nx.t + (L - 1 - j) * 0.05, d * 0.8)); y = -q * 0.8; op = igual ? (t >= nx.t ? 0 : 1) : 1 - clamp(q * 2); }
          const tr = y ? `translateY(${y.toFixed(3)}em)` : "none";
          x.b.style.transform = x.f.style.transform = tr; x.b.style.opacity = x.f.style.opacity = op.toFixed(3);
        });
        c.back.style.textShadow = sh;
      });
      if (etq) { const q = E.citarivo(prog(t, capas[0].t + 0.5, 0.7)); etq.style.opacity = q; etq.style.transform = `translateY(${(1 - q) * 22}px)`; }
    });
  };

  // Titular de revista: líneas con máscara, serif monumental + bajada sans; la palabra clave sube con anticipación.
  // (Usa C.texto para cada línea: mismo motor de palabras, distinto ritmo.)
  C.titular = (S, o) => {
    let y = o.y; const lineas = o.lineas || [o.texto];
    lineas.forEach((ln, i) => {
      const sz = Array.isArray(o.size) ? o.size[i] : o.size; const serif = (o.fuentes?.[i] || "serif") === "serif";
      const caja = C.texto(S, { texto: ln, fuente: o.fuentes?.[i] || "serif", size: sz, peso: serif ? 700 : 800, x: o.x + (o.sangria?.[i] || 0), y, w: o.w - (o.sangria?.[i] || 0), at: (o.at ?? 0) + i * (o.ritmo ?? 0.22), enfasis: o.enfasis, capa: o.capa || "frente", color: o.colores?.[i], tracking: serif ? -0.03 * sz : -0.01 * sz, stagger: o.stagger ?? 0.055, entrada: 0.8 });
      // si una línea no cabe y se parte en dos (p. ej. con una fuente más ancha), la siguiente baja lo necesario: nunca se enciman
      const paso = Math.round(sz * (serif ? 1.02 : 1.15)), filas = Math.max(1, Math.round(caja.offsetHeight / (sz * (serif ? 1.04 : 1.2))));
      y += paso * filas;
    });
  };

  // ---------- 4. CINEMATIC DATA ----------
  // Barras 3D fieles: base en cero, altura proporcional al valor (sin recortar el eje). Opcionalmente cada barra
  // se arma con bloques de "unidad" (p. ej. 1 bloque = 1 mes de gastos), para que se vea de qué está hecha la cifra.
  C.barras3d = (S, o) => {
    const svg = lienzoSVG(S, o), R = S.R, esc3 = escenario3d(S, svg, { reflejo: o.reflejo ?? 0.22, sombra: R.fondoProfundo });
    const cam = camara3d(S, o), max = Math.max(...o.items.map((x) => x.valor)), alto = o.alto || 6, ancho = o.ancho || 1.3, sep = o.sep || 1.2;
    const n = o.items.length, x0 = -((n * ancho + (n - 1) * sep) / 2);
    // piso: rejilla proyectada que se traza
    const piso = s("g", {}); svg.insertBefore(piso, svg.firstChild.nextSibling);
    const rejilla = []; const ext = o.piso || 5;
    for (let i = -ext; i <= ext; i++) { rejilla.push([s("line", {}), [i, -ext, 0], [i, ext, 0]], [s("line", {}), [-ext, i, 0], [ext, i, 0]]); }
    rejilla.forEach(([l]) => { l.setAttribute("stroke", S.oscuro ? "rgba(255,248,238,.10)" : R.linea); l.setAttribute("stroke-width", 1.4); piso.appendChild(l); });
    const t0 = S.at(o.at ?? 0);
    const barras = o.items.map((it, i) => {
      const x = x0 + i * (ancho + sep), hTot = (it.valor / max) * alto, nb = o.unidad ? Math.round(it.valor / o.unidad) : 1, hb = hTot / nb;
      const bloques = Array.from({ length: nb }, (_, k) => ({ caja: esc3.agregar({ x, y: -ancho / 2, z: k * hb, w: ancho, d: ancho, h: hb * (nb > 1 ? 0.94 : 1), color: rol(S, it.color, i === n - 1 ? R.acento : R.fondoOscuro2), colorLuz: R.acento2 }), k, z: k * hb, hb: hb * (nb > 1 ? 0.94 : 1) }));
      const ta = S.at(it.at ?? (o.at ?? 0) + i * 0.6);
      const val = etiquetaHTML(S, o, "", `font-weight:900;font-size:${o.valorSize || 60}px;color:${R.tinta};font-variant-numeric:tabular-nums;letter-spacing:-1px`);
      const lb = etiquetaHTML(S, o, esc(it.etiqueta), `font-weight:600;font-size:${o.etiquetaSize || 36}px;color:${R.tenue}`);
      return { it, x, hTot, nb, bloques, ta, val, lb };
    });
    UPD.push((t) => {
      const P = cam(t);
      rejilla.forEach(([l, a, b], i) => { const A = P(...a), B = P(...b), q = E.inOutCubic(prog(t, t0 - 0.2 + i * 0.01, 0.9)); l.setAttribute("x1", A[0].toFixed(1)); l.setAttribute("y1", A[1].toFixed(1)); l.setAttribute("x2", lerp(A[0], B[0], q).toFixed(1)); l.setAttribute("y2", lerp(A[1], B[1], q).toFixed(1)); l.setAttribute("opacity", (0.4 + 0.6 * (1 - Math.abs(a[0] + b[0] + a[1] + b[1]) / (4 * ext))).toFixed(2)); });
      for (const b of barras) {
        let hv = 0; const ritmo = Math.min(0.32, 1.6 / b.nb);
        for (const bl of b.bloques) {
          const p = prog(t, b.ta + bl.k * ritmo, 0.55), q = E.asentar(p);
          bl.caja.op = clamp(p * 4); bl.caja.trazo = E.citarivo(clamp(p * 2)); bl.caja.relleno = E.citarivo(clamp(p * 1.6));
          bl.caja.z = bl.z + (1 - q) * 2.2; bl.caja.luz = (b.it.destacado ? 0.55 : 0.2) * E.citarivo(prog(t, b.ta + b.nb * ritmo, 0.8)) + 0.05 * Math.sin(t * 2 + bl.k);
          if (p > 0) hv = Math.max(hv, (bl.k + E.citarivo(clamp(p * 1.4))) / b.nb);
        }
        const paso = o.redondeo || o.unidad || 1, valor = o.unidad ? Math.floor(b.it.valor * hv / paso + 1e-6) * paso : Math.round(b.it.valor * hv / paso) * paso; // con unidad: solo bloques completos
        b.val.textContent = (b.it.prefijo ?? "$") + fmt(hv >= 0.999 ? b.it.valor : valor);
        const top = P(b.x + ancho / 2, 0, b.hTot * hv + 0.15), base = P(b.x + ancho / 2, ancho / 2 + 0.15, 0);
        b.val.style.opacity = clamp(hv * 4); colocar(b.val, top[0], top[1] - 10);
        b.lb.style.opacity = E.citarivo(prog(t, b.ta, 0.6)); colocar(b.lb, base[0], base[1] + 16, 0.5, 0);
      }
      esc3.dibujar(P, 0);
      if (esc3.capaRef._maskRect) esc3.capaRef._maskRect.setAttribute("y", (P(0, 0, 0)[1] - 60).toFixed(1));
    });
  };

  // ---------- transiciones con continuidad (sin destellos) ----------
  // Enfoque: la escena que sale se desenfoca y se aleja; la que entra llega a foco. Como un cambio de foco de lente.
  TRX.enfoque = (pd, nd, p) => {
    const a = E.inOutCubic(clamp(p * 1.25)), b = E.citarivo(clamp((p - 0.25) / 0.75));
    pd.opacity = (1 - a).toFixed(3); pd.filter = p > 0 && p < 1 ? `blur(${(14 * a).toFixed(2)}px)` : "none"; pd.transform = `scale(${(1 + 0.03 * a).toFixed(4)})`;
    nd.opacity = b.toFixed(3); nd.filter = p > 0 && p < 1 ? `blur(${(12 * (1 - b)).toFixed(2)}px)` : "none"; nd.transform = `scale(${(0.97 + 0.03 * b).toFixed(4)})`;
  };
  // Máscara geométrica: un plano diagonal descubre la escena nueva mientras la anterior se desplaza en sentido contrario.
  TRX.mascara = (pd, nd, p) => {
    const q = E.inOutQuart(p), x = lerp(130, -30, q);
    nd.clipPath = `polygon(${x}% 0, 130% 0, 130% 100%, ${(x + 30).toFixed(2)}% 100%)`; nd.opacity = 1; nd.transform = `translateX(${(60 * (1 - q)).toFixed(1)}px)`;
    pd.opacity = 1; pd.transform = `translateX(${(-80 * q).toFixed(1)}px)`; pd.filter = p > 0 && p < 1 ? `brightness(${(1 - 0.35 * q).toFixed(3)})` : "none";
  };
  // Escala: la nueva escena nace de un punto (continuidad con el objeto protagonista anterior).
  TRX.escala = (pd, nd, p) => {
    const q = E.inOutQuart(p); nd.clipPath = `circle(${(q * 120).toFixed(2)}% at 50% 52%)`; nd.opacity = 1; nd.transform = `scale(${(1.08 - 0.08 * q).toFixed(4)})`;
    pd.opacity = 1; pd.transform = `scale(${(1 + 0.06 * q).toFixed(4)})`; pd.filter = p > 0 && p < 1 ? `blur(${(6 * q).toFixed(2)}px)` : "none";
  };

  // Estilo futurista: cada vez que la cifra llega a su valor, golpe de luz y "pausa dramática" (el resto se oscurece un momento).
  const cifraBase = C.cifra3d;
  C.cifra3d = (S, o) => {
    const capa = S.capa(o.capa || "frente"), antes = capa.children.length; cifraBase(S, o);
    if (window.DATA?.marca?.estilo !== "futurista") return;
    const box = capa.children[antes], R = S.R, seq = (o.secuencia || [{ at: o.at ?? 0 }]).map((x) => S.at(x.at) + 0.35), fin = seq[seq.length - 1];
    const fs = parseFloat(box.style.fontSize) || o.size, cx = o.x + o.w / 2, cy = o.y + fs * 0.6;
    const halo = h("div", "", `position:absolute;left:${cx - 520}px;top:${cy - 320}px;width:1040px;height:640px;border-radius:50%;background:radial-gradient(ellipse, ${R.brillo} 0%, transparent 65%);opacity:0;pointer-events:none`);
    const velo = h("div", "", `position:absolute;inset:-10%;pointer-events:none;opacity:0;background:radial-gradient(ellipse 60% 26% at ${cx}px ${cy}px, transparent 0%, ${R.fondoProfundo} 100%)`);
    capa.insertBefore(halo, box); capa.insertBefore(velo, halo);
    UPD.push((t) => {
      const golpe = Math.max(0, ...seq.map((tk) => (t >= tk ? Math.exp(-(t - tk) * 4.5) : 0)));
      const pausa = t < fin ? 0 : Math.min(1, (t - fin) / 0.15) * (1 - prog(t, fin + 0.55, 0.45));
      halo.style.opacity = (0.95 * golpe).toFixed(3); velo.style.opacity = (0.7 * pausa).toFixed(3);
      box.style.transform = `${box.style.transform || ""} scale(${(1 + 0.07 * golpe).toFixed(4)})`;
    });
  };

  window.CITARIVO_MOTION = { version: "0.4", componentes: ["plano", "iso", "reticula", "luzvol", "enfoque", "ilustracion", "monedas", "cifra3d", "titular", "barras3d"], transiciones: ["enfoque", "mascara", "escala"], curvas: ["citarivo", "anticipa", "asentar"] };
})();
