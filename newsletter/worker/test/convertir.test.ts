import { test } from "node:test";
import assert from "node:assert/strict";
import { MONEDAS, PARES, parDePath, parPath, tasaCruzada, convertir, montosTabla } from "../src/convertir.ts";
import { HERRAMIENTAS, herramientaDePath, CONVERTIR_CODES } from "../src/herramientas.ts";

// Datos oficiales reales del 10–12/12/2026 (los mismos de /api/latam), moneda por 1 dólar.
// Resultados calculados aparte (Python) para revisarlos a mano.
const V = { USD: 1, MXN: 19.9222, COP: 3507.07, ARS: 1629, PEN: 3.47642857142857, CLP: 1029.09 };
const c = (m: number, a: keyof typeof V, b: keyof typeof V) => convertir(m, V[a], V[b]);

test("México (FIX Banxico 19.9222): 5 casos", () => {
  assert.equal(c(100, "MXN", "COP"), 17603.83);
  assert.equal(c(100000, "COP", "MXN"), 568.06);
  assert.equal(c(1000, "MXN", "USD"), 50.2);
  assert.equal(c(500, "MXN", "ARS"), 40884.04);
  assert.equal(c(10000, "CLP", "MXN"), 193.59);
});

test("Colombia (TRM 3,507.07): 5 casos", () => {
  assert.equal(c(100000, "COP", "PEN"), 99.13);
  assert.equal(c(50000, "COP", "CLP"), 14671.65);
  assert.equal(c(50, "USD", "COP"), 175353.5);
  assert.equal(c(10000, "ARS", "COP"), 21528.97);
  assert.equal(Math.round(tasaCruzada(V.MXN, V.COP) * 10000) / 10000, 176.0383);
});

test("Argentina (oficial BCRA 1,629): 5 casos", () => {
  assert.equal(c(100000, "ARS", "USD"), 61.39);
  assert.equal(c(20000, "ARS", "CLP"), 12634.62);
  assert.equal(c(100, "PEN", "ARS"), 46858.43);
  assert.equal(c(50000, "ARS", "PEN"), 106.7);
  assert.equal(c(1000, "CLP", "ARS"), 1582.95);
});

test("Perú (BCRP 3.4764): 5 casos", () => {
  assert.equal(c(100, "PEN", "USD"), 28.77);
  assert.equal(c(100, "PEN", "CLP"), 29601.93);
  assert.equal(c(250, "USD", "PEN"), 869.11);
  assert.equal(c(100000, "CLP", "PEN"), 337.82);
  assert.deepEqual(montosTabla(V.PEN), [1, 5, 10, 20, 50, 100, 500, 1000]);
});

test("Chile (dólar observado 1,029.09): 5 casos", () => {
  assert.equal(c(100000, "CLP", "USD"), 97.17);
  assert.equal(c(75, "USD", "CLP"), 77181.75);
  assert.deepEqual(montosTabla(V.CLP), [1000, 5000, 10000, 20000, 50000, 100000, 500000, 1000000]);
  assert.equal(convertir(100, 0, V.CLP), 0); // sin dato oficial no inventa nada
  assert.equal(c(0, "CLP", "MXN"), 0);
});

test("ida y vuelta da el mismo monto (salvo el redondeo a centavos, < 0.1 %)", () => {
  for (const [a, b] of [["MXN", "COP"], ["ARS", "PEN"], ["CLP", "USD"]] as const) {
    const ida = 1_000_000;
    assert.ok(Math.abs(c(c(ida, a, b), b, a) - ida) / ida < 0.001, `${a}→${b}`);
  }
});

test("30 páginas de pares: direcciones limpias, únicas y contadas en el panel", () => {
  assert.equal(PARES.length, 30);
  assert.deepEqual(MONEDAS.map((m) => m.code.toLowerCase()), CONVERTIR_CODES);
  assert.equal(new Set(PARES.map((p) => p.path)).size, 30);
  for (const p of PARES) {
    assert.match(p.path, /^\/convertir-[a-z]{3}-a-[a-z]{3}$/);
    assert.equal(parDePath(p.path), p);
    assert.equal(herramientaDePath(p.path)?.slug, "convertir");
  }
  assert.equal(parPath("MXN", "COP"), "/convertir-mxn-a-cop");
  assert.equal(parDePath("/convertir-mxn-a-mxn"), undefined);
  assert.ok(HERRAMIENTAS.some((t) => t.path === "/convertir"));
});
