import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBcra, parseBcrp, parseFix, parseTrm, parseSgs, ipca12m, DOLARIZADOS, MAPA, maxAgeLatam, ptaxGuardado } from "../src/latam.ts";

test("Perú (BCRP): ignora n.d. y toma los 2 últimos días con dato", () => {
  const j = { periods: [{ name: "04.Dic.26", values: ["3.4767"] }, { name: "07.Dic.26", values: ["3.4679"] }, { name: "08.Dic.26", values: ["n.d."] }] };
  assert.deepEqual(parseBcrp(j), { valor: 3.4679, previo: 3.4767, fecha: "2026-12-07" });
});

test("Perú (BCRP): series mensuales (tasa, inflación) con fecha AAAA-MM", () => {
  const j = { periods: [{ name: "Oct.2026", values: ["5.251"] }, { name: "Nov.2026", values: ["6.271"] }] };
  assert.deepEqual(parseBcrp(j), { valor: 6.271, previo: 5.251, fecha: "2026-11" });
  assert.equal(parseBcrp({ periods: [] }), null);
});

test("Colombia (TRM): la primera fila es la más nueva", () => {
  const j = [{ valor: "3507.07", vigenciadesde: "2026-12-12T00:00:00.000" }, { valor: "3530.93", vigenciadesde: "2026-12-11T00:00:00.000" }];
  assert.deepEqual(parseTrm(j), { valor: 3507.07, previo: 3530.93, fecha: "2026-12-12" });
  assert.equal(parseTrm([]), null);
});

test("Argentina (BCRA): toma solo el dólar (USD)", () => {
  const j = { results: { fecha: "2026-12-11", detalle: [{ codigoMoneda: "EUR", tipoCotizacion: 1900 }, { codigoMoneda: "USD", tipoCotizacion: 1629 }] } };
  assert.deepEqual(parseBcra(j), { valor: 1629, fecha: "2026-12-11" });
  assert.equal(parseBcra({ results: { detalle: [] } }), null);
});

test("México (Banxico FIX): N/E de fin de semana no cuenta como dato", () => {
  assert.equal(parseFix({ header: { exito: true }, body: [{ exito: true, mensaje: "19.9222" }] }), 19.9222);
  assert.equal(parseFix({ header: { exito: true }, body: [{ exito: true, mensaje: "N/E" }] }), null);
  assert.equal(parseFix({ header: { exito: false }, body: [{ mensaje: "" }] }), null);
});

test("Mapa: los 5 países con datos están en el mosaico y no hay casillas repetidas", () => {
  for (const id of ["MX", "CO", "AR", "PE", "CL"]) assert.ok(MAPA.some((t) => t.id === id), id);
  const pos = new Set(MAPA.map((t) => `${t.c},${t.r}`));
  assert.equal(pos.size, MAPA.length);
});

test("Brasil (BCB, SGS): fechas DD/MM/AAAA y sin días futuros de la meta Selic", () => {
  const j = [{ data: "22/12/2026", valor: "5.4012" }, { data: "23/12/2026", valor: "5.3890" }, { data: "28/01/2027", valor: "11.75" }];
  assert.deepEqual(parseSgs(j, "2026-12-24"), [{ v: 5.4012, f: "2026-12-22" }, { v: 5.389, f: "2026-12-23" }]);
  assert.deepEqual(parseSgs(null), []);
  assert.deepEqual(parseSgs([{ data: "x", valor: "1" }, { data: "01/12/2026", valor: "n/d" }]), []);
});

test("Brasil (IPCA): inflación de 12 meses compuesta con la variación mensual", () => {
  // 12 meses de 0.5 %: (1.005^12 − 1) × 100 = 6.17 %
  const doce = Array.from({ length: 12 }, (_, i) => ({ v: 0.5, f: `2026-${String(i + 1).padStart(2, "0")}-01` }));
  assert.deepEqual(ipca12m(doce), { valor: 6.17, previo: undefined, fecha: "2026-12" });
  // 13 meses: el primero (1 %) entra solo en la del mes anterior
  const trece = [{ v: 1, f: "2025-11-01" }, ...doce.slice(0, 11), { v: 0, f: "2026-11-01" }];
  const r = ipca12m(trece)!;
  assert.equal(r.fecha, "2026-11");
  assert.equal(r.valor, 5.64);  // 11 × 0.5 % y un 0 %
  assert.equal(r.previo, 6.7);  // 1 % y 11 × 0.5 %
  assert.equal(ipca12m(doce.slice(0, 11)), null);
});

test("Países que usan el dólar: Ecuador, El Salvador y Panamá están en el mosaico", () => {
  for (const { id } of DOLARIZADOS) assert.ok(MAPA.some((t) => t.id === id), id);
  assert.ok(MAPA.some((t) => t.id === "BR"));
});

test("Revisión 28/12/2026: si un país con fuente llega sin dólar, /api/latam se guarda 2 min y no 30", () => {
  const d = { valor: 1, fecha: "2026-12-28", fuente: "x", url: "https://x" };
  const ids = ["MX", "CO", "AR", "PE", "CL", "BR"];
  const todos = [...ids.map((id) => ({ id, nombre: id, moneda: "X", dolar: d })), { id: "EC", nombre: "Ecuador", moneda: "USD", usd: true }];
  assert.equal(maxAgeLatam(todos), 1800);
  const sinCO = todos.map((p) => (p.id === "CO" ? { id: "CO", nombre: "CO", moneda: "COP" } : p));
  assert.equal(maxAgeLatam(sinCO), 120);
});

test("Portada 28/12/2026: México hoy, tablero, ficha y videos salen en el HTML del servidor", async () => {
  const { mexicoHoyHtml, filasRegionHtml, fichaMexicoHtml, videosHtml, fechaCorta } = await import("../src/latam.ts");
  assert.equal(fechaCorta("2026-12-28"), "28 dic 2026");
  assert.equal(fechaCorta("22/12/2026"), "22 dic 2026");
  assert.equal(fechaCorta("2026-11"), "nov 2026");
  assert.equal(fechaCorta("noviembre de 2026"), "noviembre de 2026");
  const mx = { id: "MX", nombre: "México", moneda: "MXN",
    dolar: { valor: 19.9152, fecha: "2026-12-28", fuente: "Banxico (FIX)", url: "https://www.banxico.org.mx/tipo-cambio/" },
    tasa: { valor: 6.25, fecha: "22/12/2026", fuente: "Banxico", url: "https://www.banxico.org.mx/" },
    inflacion: { valor: 3.88, fecha: "noviembre de 2026", fuente: "INEGI", url: "https://www.inegi.org.mx/temas/inpc/" } };
  const hoy = mexicoHoyHtml(mx);
  assert.match(hoy, /\$19\.9152/); assert.match(hoy, /6\.25 %/); assert.match(hoy, /3\.88 %/); assert.match(hoy, /28 dic 2026/); assert.match(hoy, /INEGI/);
  assert.match(mexicoHoyHtml(undefined), /Sin dato en este momento/);
  const pe = { id: "PE", nombre: "Perú", moneda: "PEN", dolar: { valor: 3.4956, fecha: "2026-12-23", fuente: "BCRP", url: "https://x" } };
  const filas = filasRegionHtml([mx, pe, { id: "BR", nombre: "Brasil", moneda: "BRL" }]);
  assert.match(filas, /19\.9152/); assert.match(filas, /último dato publicado · 23 dic 2026/); assert.doesNotMatch(filas, /Brasil/);
  assert.match(filasRegionHtml([]), /Sin datos oficiales/);
  assert.match(fichaMexicoHtml(mx), /Dólar oficial \(FIX\)/);
  const v = videosHtml([{ id: "2cUhTRk80gA", title: "ISR <2027>", short: true }, { id: "malo", title: "x", short: false }]);
  assert.match(v, /2cUhTRk80gA/); assert.match(v, /ISR &lt;2027&gt;/); assert.doesNotMatch(v, /malo/);
  assert.equal(videosHtml([]), "Todavía no hay videos publicados.");
});

test("Portada 28/12/2026: un dólar de respaldo (KV) deja la caché en 2 min", () => {
  const d = { valor: 1, fecha: "2026-12-28", fuente: "x", url: "https://x" };
  const ps = ["MX", "CO", "AR", "PE", "CL", "BR"].map((id) => ({ id, nombre: id, moneda: "X", dolar: d }));
  assert.equal(maxAgeLatam(ps), 1800);
  assert.equal(maxAgeLatam(ps.map((p) => (p.id === "BR" ? { ...p, respaldo: true } : p))), 120);
});

test("Brasil 28/12/2026: PTAX 1 vez al día desde fuera de Cloudflare, guardado en KV", async () => {
  const { ptaxDesdeOlinda } = await import("../scripts/ptax-kv.mjs");
  const r = ptaxDesdeOlinda({ value: [
    { cotacaoVenda: 5.6691, dataHoraCotacao: "2026-12-28 13:05:22.123" },
    { cotacaoVenda: 5.6512, dataHoraCotacao: "2026-12-24 13:04:11.2" },
    { cotacaoVenda: 5.6600, dataHoraCotacao: "2026-12-28 10:10:00.0" },
    { cotacaoVenda: "x", dataHoraCotacao: "2026-12-27" }] });
  assert.deepEqual(r, { valor: 5.6691, previo: 5.6512, fecha: "2026-12-28" });
  assert.equal(ptaxDesdeOlinda({ value: [] }), null);
  assert.deepEqual(ptaxGuardado(r), r);
  assert.deepEqual(ptaxGuardado({ valor: 5.6, fecha: "2026-12-28" }), { valor: 5.6, previo: undefined, fecha: "2026-12-28" });
  assert.equal(ptaxGuardado({ valor: -1, fecha: "2026-12-28" }), null);
  assert.equal(ptaxGuardado(null), null);
});
