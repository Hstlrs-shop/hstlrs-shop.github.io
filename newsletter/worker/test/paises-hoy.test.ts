import { test } from "node:test";
import assert from "node:assert/strict";
import { PAISES_HOY, INFLACION_IDS, paginaPaisDePath, pathsPaisesHoy, costoHoy, tasaReal, fechaLarga } from "../src/paises-hoy.ts";
import { INDICES } from "../src/latam.ts";

test("páginas por país: rutas de bolsa para los 6 países e inflación solo con dato oficial", () => {
  assert.equal(paginaPaisDePath("/bolsa-chile-hoy")?.pais.id, "CL");
  assert.equal(paginaPaisDePath("/bolsa-brasil-hoy")?.tipo, "bolsa");
  assert.equal(paginaPaisDePath("/inflacion-peru-hoy")?.pais.id, "PE");
  assert.equal(paginaPaisDePath("/inflacion-chile-hoy"), undefined); // sin dato oficial en /api/latam todavía
  assert.equal(paginaPaisDePath("/bolsa-narnia-hoy"), undefined);
  assert.equal(paginaPaisDePath("/bolsa-chile"), undefined);
  const ps = pathsPaisesHoy();
  assert.equal(ps.length, PAISES_HOY.length + INFLACION_IDS.length);
  assert.equal(new Set(ps).size, ps.length);
  for (const p of ps) assert.ok(paginaPaisDePath(p), p);
});

test("páginas por país: los índices son los mismos símbolos de la cinta de la portada", () => {
  const cinta = new Set(INDICES.map((x) => x.proName));
  for (const p of PAISES_HOY) if (p.indice) assert.ok(cinta.has(p.indice.s), p.id);
  for (const p of PAISES_HOY) assert.ok(p.indice || p.etf, `${p.id} tiene algo que mostrar`);
});

test("páginas por país: cuentas y fechas", () => {
  assert.equal(costoHoy(100, 3.8), 103.8);
  assert.equal(tasaReal(7, 3.8), 3.2);
  assert.equal(tasaReal(4.25, 5), -0.75);
  assert.equal(fechaLarga("2026-11"), "noviembre de 2026");
  assert.equal(fechaLarga("2026-12-07"), "7 de diciembre de 2026");
  assert.equal(fechaLarga("dic 2026"), "dic 2026");
});
