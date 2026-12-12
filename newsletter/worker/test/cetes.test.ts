import { test } from "node:test";
import assert from "node:assert/strict";
import { calcCetes, CAMBIO_ISR_MS } from "../src/cetes.ts";

// Casos con resultado calculado a mano (fórmulas en src/cetes.ts). Si uno no cuadra, la calculadora no se publica.
const cdmx = (iso: string) => Date.parse(iso + "T06:00:00Z"); // medianoche en la Ciudad de México
const r2 = (n: number) => Math.round(n * 100) / 100;

test("caso 1: $10,000 a 28 días al 6.20 %, todo en 2026 (retención 0.90 %)", () => {
  const r = calcCetes(10000, 6.2, 28, cdmx("2026-11-02"), 0.9, 0.68, CAMBIO_ISR_MS);
  assert.equal(r.diasAntes, 28);
  assert.equal(r2(r.bruto), 48.22); // 10,000 × 6.20 × 28 / 36,000
  assert.equal(r2(r.isr), 6.9); // 10,000 × 0.90 % × 28 / 365
  assert.equal(r2(r.final), 10041.32);
});

test("caso 2: $10,000 a 364 días al 6.95 %, todo en 2027 (retención 0.68 %)", () => {
  const r = calcCetes(10000, 6.95, 364, cdmx("2027-01-07"), 0.9, 0.68, CAMBIO_ISR_MS);
  assert.equal(r.diasAntes, 0);
  assert.equal(r2(r.bruto), 702.72);
  assert.equal(r2(r.isr), 67.81); // 10,000 × 0.68 % × 364 / 365
  assert.equal(r2(r.neto), 634.91);
});

test("caso 3: $100,000 a 91 días al 6.49 % que cruza el año (15 días en 2026, 76 en 2027)", () => {
  const r = calcCetes(100000, 6.49, 91, cdmx("2026-12-17"), 0.9, 0.68, CAMBIO_ISR_MS);
  assert.equal(r.diasAntes, 15);
  assert.equal(r2(r.bruto), 1640.53);
  assert.equal(r2(r.isr), 178.58); // 100,000 × (15 × 0.90 + 76 × 0.68) / 36,500
  assert.equal(r2(r.final), 101461.95);
});

test("caso 4: el mínimo de Cetesdirecto, $100 a 28 días al 6.20 %", () => {
  const r = calcCetes(100, 6.2, 28, cdmx("2026-11-02"), 0.9, 0.68, CAMBIO_ISR_MS);
  assert.equal(r2(r.bruto), 0.48);
  assert.equal(r2(r.isr), 0.07);
  assert.equal(r2(r.neto), 0.41);
});

test("caso 5: montos o tasas inválidos no dan resultados negativos ni NaN", () => {
  for (const [m, t] of [[0, 6.2], [-500, 6.2], [Number.NaN, 6.2], [10000, -1], [10000, Number.NaN]]) {
    const r = calcCetes(m, t, 28, cdmx("2026-11-02"), 0.9, 0.68, CAMBIO_ISR_MS);
    assert.ok(Number.isFinite(r.final) && r.bruto >= 0, `m=${m} t=${t}`);
  }
  assert.equal(calcCetes(-500, 6.2, 28, 0, 0.9, 0.68, CAMBIO_ISR_MS).final, 0);
});

test("la función se puede inyectar en la página: no usa nada de fuera", () => {
  const f = new Function("return (" + calcCetes.toString() + ")")();
  const a = f(100000, 6.49, 91, cdmx("2026-12-17"), 0.9, 0.68, CAMBIO_ISR_MS);
  assert.deepEqual(a, calcCetes(100000, 6.49, 91, cdmx("2026-12-17"), 0.9, 0.68, CAMBIO_ISR_MS));
});
