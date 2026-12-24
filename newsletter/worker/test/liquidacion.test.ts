import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-ignore: archivo JS del sitio (las mismas cuentas que usa el navegador)
import { liquidacionMX, diasVacaciones } from "../../site/liquidacion.js";
import { LIQ_MX } from "../src/liquidacion.ts";
import { herramientaDePath } from "../src/herramientas.ts";

// Casos calculados aparte con Python (24/12/2026), con las mismas reglas de la Ley Federal del Trabajo.
const caso = (o: object) => liquidacionMX(LIQ_MX, { zona: "general", vacPendientes: 0, diasPendientes: 0, veinteDias: false, ...o });

test("liquidación · vacaciones por año de servicio (art. 76, reforma 2022)", () => {
  const esperado: [number, number][] = [[1, 12], [2, 14], [5, 20], [6, 22], [10, 22], [11, 24], [15, 24], [16, 26], [21, 28], [26, 30], [31, 32]];
  for (const [n, d] of esperado) assert.equal(diasVacaciones(LIQ_MX, n), d, `año ${n}`);
});

test("liquidación · renuncia con 4.8 años: solo finiquito", () => {
  const r = caso({ mensual: 15000, ingreso: "2022-03-01", salida: "2026-12-31", motivo: "renuncia" });
  assert.equal(r.dias, 1767); assert.equal(r.aguinaldo, 7500); assert.equal(r.vacaciones, 8410.96); assert.equal(r.prima, 2102.74);
  assert.equal(r.indemnizacion, 0); assert.equal(r.primaAntig, 0); assert.equal(r.total, 18013.7);
});

test("liquidación · despido injustificado con 20 días por año", () => {
  const r = caso({ mensual: 15000, ingreso: "2022-03-01", salida: "2026-12-31", motivo: "despido", veinteDias: true });
  assert.equal(r.sdi, 527.4); assert.equal(r.indemnizacion, 47465.75); assert.equal(r.veinte, 51063.61);
  assert.equal(r.primaAntig, 29046.58); // tope de 2 salarios mínimos: 630.08 diarios
  assert.equal(r.total, 145589.64);
  assert.equal(caso({ mensual: 15000, ingreso: "2022-03-01", salida: "2026-12-31", motivo: "despido" }).veinte, 0);
});

test("liquidación · menos de un año y sueldo debajo del mínimo (prima de antigüedad con el mínimo)", () => {
  const r = caso({ mensual: 9000, ingreso: "2026-06-01", salida: "2026-09-30", motivo: "despido" });
  assert.equal(r.diasAnio, 122); assert.equal(r.aguinaldo, 1504.11); assert.equal(r.indemnizacion, 28331.51);
  assert.equal(r.primaAntig, 1263.61); assert.equal(r.total, 32603.34);
});

test("liquidación · renuncia con más de 15 años: sí lleva prima de antigüedad", () => {
  const r = caso({ mensual: 40000, ingreso: "2010-01-15", salida: "2026-07-15", motivo: "renuncia", vacPendientes: 4, diasPendientes: 10 });
  assert.equal(r.salario, 13333.33); assert.equal(r.vacDias, 17.25); assert.equal(r.primaAntig, 124828.34);
  assert.equal(r.total, 177650.26);
});

test("liquidación · datos inválidos y catálogo", () => {
  assert.equal(caso({ mensual: 15000, ingreso: "2026-05-01", salida: "2026-04-01", motivo: "renuncia" }), null);
  assert.equal(caso({ mensual: 0, ingreso: "2026-01-01", salida: "2026-04-01", motivo: "renuncia" }), null);
  assert.equal(herramientaDePath("/calculadora-liquidacion")?.slug, "liquidacion");
  assert.equal(herramientaDePath("/calculadora-finiquito")?.slug, "liquidacion");
});
