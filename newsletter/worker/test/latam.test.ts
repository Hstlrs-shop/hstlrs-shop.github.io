import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBcra, parseBcrp, parseFix, parseTrm, MAPA } from "../src/latam.ts";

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
