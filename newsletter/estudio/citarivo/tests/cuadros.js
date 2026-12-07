// Guarda cuadros de un _build.json: node tests/cuadros.js <datos.json> <cine.html> <prefijo> <t1> <t2> …
const { chromium } = require("playwright"); const fs = require("fs");
(async () => {
  const [datos, motor, out, ...ts] = process.argv.slice(2); const data = JSON.parse(fs.readFileSync(datos, "utf8"));
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: data.w || 1080, height: data.h || 1920 } });
  const errs = []; p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); }); p.on("pageerror", (e) => errs.push(String(e)));
  await p.addInitScript((d) => { window.DATA = d; }, data);
  await p.goto("file://" + motor, { waitUntil: "networkidle" }); await p.waitForFunction("window.done", null, { timeout: 60000 });
  for (const t of ts) { await p.evaluate((x) => seek(x), +t); await p.screenshot({ path: `${out}_${t}.png` }); }
  console.log("errores:", errs.length, errs.slice(0, 3)); await b.close();
})();
