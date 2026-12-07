// Pruebas de render del motor Cine: determinismo y zona segura. Uso:
//   node tests/render_check.js <ruta/_build.json> <cine.html> <salida.json>
const { chromium } = require("playwright"); const fs = require("fs"); const crypto = require("crypto");
(async () => {
  const [datos, motor, out] = process.argv.slice(2); const data = JSON.parse(fs.readFileSync(datos, "utf8"));
  const b = await chromium.launch();
  const abrir = async () => { const p = await b.newPage({ viewport: { width: data.w || 1080, height: data.h || 1920 } }); await p.addInitScript((d) => { window.DATA = d; }, data);
    await p.goto("file://" + motor, { waitUntil: "networkidle" }); await p.waitForFunction("window.done", null, { timeout: 60000 }); return p; };
  const hash = async (p, t) => { await p.evaluate((x) => seek(x), t); return crypto.createHash("sha1").update(await p.screenshot({ type: "png" })).digest("hex").slice(0, 12); };
  const res = { determinismo: [], zona_segura: { revisados: 0, problemas: [] }, errores_consola: [] };
  // 1) determinismo: mismo cuadro en dos páginas distintas y en orden inverso
  const p1 = await abrir(), p2 = await abrir();
  p1.on("console", (m) => { if (m.type() === "error") res.errores_consola.push(m.text()); }); p1.on("pageerror", (e) => res.errores_consola.push(String(e)));
  const ts = data.total > 58 ? [0.5, 3.1, 9.7, 21.4, 33.3, 44.8, 57.2] : [0.1, 0.17, 0.31, 0.46, 0.6, 0.77, 0.93].map((f) => +(f * data.total).toFixed(2));
  const h1 = []; for (const t of ts) h1.push(await hash(p1, t));
  const h2 = []; for (const t of [...ts].reverse()) h2.unshift(await hash(p2, t));
  ts.forEach((t, i) => res.determinismo.push({ t, a: h1[i], b: h2[i], igual: h1[i] === h2[i] }));
  // 2) zona segura y textos cortados: cada 0.25 s de todo el video
  const paso = data.total > 120 ? 0.5 : 0.25;  // videos largos: cada 0.5 s
  for (let t = 0; t < data.total; t += paso) {
    const malos = await p1.evaluate((x) => auditar(x), t); res.zona_segura.revisados++;
    for (const m of malos) res.zona_segura.problemas.push({ t: +t.toFixed(2), ...m });
  }
  await b.close(); fs.writeFileSync(out, JSON.stringify(res, null, 1));
  console.log(JSON.stringify({ deterministas: res.determinismo.every((x) => x.igual), cuadros_revisados: res.zona_segura.revisados, problemas: res.zona_segura.problemas.length, errores_consola: res.errores_consola.length }));
})();
