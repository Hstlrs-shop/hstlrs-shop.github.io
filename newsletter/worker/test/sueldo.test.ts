import { test } from "node:test";
import assert from "node:assert/strict";
import { isrMensual, sueldoNetoMX, MX_SUELDO } from "../src/sueldo.ts";
import { HERRAMIENTAS, herramientaDePath } from "../src/herramientas.ts";

// México, feb–dic 2026. Resultados calculados aparte con Python (Decimal) a partir de las tablas oficiales.
// [bruto, ISR de la tabla, subsidio, ISR retenido, IMSS, neto]
const CASOS_MX: [number, number, number, number, number, number][] = [
  [9000, 620.22, 535.65, 84.57, 0, 8915.43],          // salario mínimo o menos: IMSS lo paga el patrón
  [10000, 729.02, 535.65, 193.37, 249.21, 9557.42],   // con subsidio
  [15000, 1402.82, 0, 1402.82, 393.98, 13203.2],      // sin subsidio
  [50000, 9107.82, 0, 9107.82, 1413.13, 39479.05],
  [150000, 39770.26, 0, 39770.26, 2431.27, 107798.47], // IMSS con tope de 25 UMA
  [500000, 159513.84, 0, 159513.84, 2431.27, 338054.89], // último tramo, 35 %
];

test("sueldo neto · México: 6 casos conocidos", () => {
  for (const [b, isr, sub, isrN, imss, neto] of CASOS_MX) {
    const r = sueldoNetoMX(b);
    assert.equal(r.isr, isr, `ISR ${b}`);
    assert.equal(r.subsidio, sub, `subsidio ${b}`);
    assert.equal(r.isrNeto, isrN, `ISR neto ${b}`);
    assert.equal(r.imss, imss, `IMSS ${b}`);
    assert.equal(r.neto, neto, `neto ${b}`);
  }
});

test("sueldo neto · México: tabla del SAT en los límites", () => {
  assert.equal(isrMensual(844.59), 16.22);   // fin del 1er tramo: 1.92 % de 844.58
  assert.equal(isrMensual(844.6), 16.22);    // inicio del 2o tramo
  assert.equal(isrMensual(0), 0);
  assert.equal(MX_SUELDO.tarifa.length, 11);
});

test("sueldo neto · México: subsidio solo hasta $11,492.66 y nunca negativo", () => {
  assert.equal(sueldoNetoMX(11492.66).subsidio, 535.65);
  assert.equal(sueldoNetoMX(11492.67).subsidio, 0);
  const bajo = sueldoNetoMX(5000);
  assert.equal(bajo.isrNeto, 0);
  assert.ok(bajo.subsidio <= bajo.isr);
});

test("sueldo neto · México: salario mínimo por zona", () => {
  assert.equal(sueldoNetoMX(315.04 * 30.4).imss, 0);
  assert.ok(sueldoNetoMX(9700).imss > 0);
  assert.equal(sueldoNetoMX(12000, "frontera").imss, 0);
  assert.ok(sueldoNetoMX(12000, "general").imss > 0);
});

test("sueldo neto: está en el catálogo de herramientas", () => {
  assert.equal(herramientaDePath("/sueldo-neto")?.slug, "sueldo");
  assert.equal(HERRAMIENTAS.filter((t) => t.slug === "sueldo").length, 1);
});
