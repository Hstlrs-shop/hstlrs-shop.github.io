import { test } from "node:test";
import assert from "node:assert/strict";
import { calcYo65, tasaReal, valorFuturo, rentaMensual, MATH_JS } from "../src/yo65.ts";

// Valores calculados aparte (Python) con la misma fórmula: aportación al final de cada mes, tasa mensual (1+r)^(1/12)−1,
// y retiro mensual que agota el ahorro en 240 meses (de los 65 a los 85).

test("caso base: 30 años, $20,000 ahorrados, $1,000 al mes, 2.5% real", () => {
  assert.deepEqual(calcYo65(30, 20000, 1000, 2.5), { anios: 35, capital: 714122, aportado: 440000, rendimientos: 274122, renta: 3774 });
});

test("sin rendimiento (0% real): solo suma lo que pones", () => {
  assert.deepEqual(calcYo65(40, 0, 2000, 0), { anios: 25, capital: 600000, aportado: 600000, rendimientos: 0, renta: 2500 });
});

test("25 años, $100,000 y $500 al mes al 4% real", () => {
  const r = calcYo65(25, 100000, 500, 4);
  assert.equal(r.anios, 40); assert.equal(r.capital, 1060634); assert.equal(r.aportado, 340000); assert.equal(r.renta, 6387);
});

test("límites: edad 64 da 1 año, edades fuera de rango y montos negativos se corrigen", () => {
  assert.equal(calcYo65(64, 50000, 0, 3).capital, 51500);
  assert.equal(calcYo65(70, 50000, 0, 3).anios, 1);
  assert.equal(calcYo65(10, 0, 0, 3).anios, 47);
  assert.equal(calcYo65(30, -500, -100, 3).capital, 0);
  assert.equal(calcYo65(30, 1000, 0, NaN).capital, 1000);
});

test("tasa real: CETES 6.19% con inflación 3.75% = 2.35%", () => {
  assert.equal(tasaReal(6.19, 3.75), 2.35);
  assert.equal(tasaReal(3.75, 3.75), 0);
});

test("la página usa exactamente las mismas cuentas que el servidor", () => {
  const js = new Function(`${MATH_JS}; return { calcYo65, valorFuturo, rentaMensual };`)();
  for (const [e, a, m, r] of [[30, 20000, 1000, 2.5], [40, 0, 2000, 0], [25, 100000, 500, 4], [55, 300000, 5000, -1], [18, 0, 300, 7.3]]) {
    assert.deepEqual(js.calcYo65(e, a, m, r), calcYo65(e, a, m, r));
  }
  assert.equal(js.valorFuturo(1000, 100, 10, 3), valorFuturo(1000, 100, 10, 3));
  assert.equal(js.rentaMensual(500000, 2, 240), rentaMensual(500000, 2, 240));
});
