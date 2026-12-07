import { test } from "node:test";
import assert from "node:assert/strict";
import { calcular, leerAhorro, respuestaAhorro } from "../src/ahorro.ts";

const D = { cetes28: 7.0, fechaCetes: "02/12/2026", inflacion: 3.75, periodoInflacion: "octubre de 2026", isr: 0.68, periodoIsr: "2027" };

test("lee nombre, tasa y monto en varios formatos", () => {
  assert.deepEqual(leerAhorro("Nu 8% 10000"), { nombre: "Nu", tasa: 8, monto: 10000 });
  assert.deepEqual(leerAhorro("10.5 50,000"), { nombre: "", tasa: 10.5, monto: 50000 });
  assert.deepEqual(leerAhorro("tengo $5,000 en Mercado Pago al 9%"), { nombre: "Mercado Pago", tasa: 9, monto: 5000 });
  assert.deepEqual(leerAhorro("Klar 12"), { nombre: "Klar", tasa: 12, monto: 10000 });
  assert.equal(leerAhorro("hola"), null);
  assert.equal(leerAhorro("80%"), null); // tasa fuera de rango
});

test("cálculo a 1 año con ISR e inflación", () => {
  const r = calcular(8, 10000, D);
  assert.equal(r.intereses, 800);
  assert.equal(Math.round(r.isr), 68);
  assert.equal(Math.round(r.final), 10732);
  assert.ok(Math.abs(r.realPct - (1.0732 / 1.0375 - 1) * 100) < 1e-9);
});

test("la respuesta cita fuentes, avisa y nunca dice comprar o vender", () => {
  const t = respuestaAhorro({ nombre: "Nu", tasa: 3, monto: 10000 }, D);
  assert.match(t, /Información, no asesoría financiera/);
  assert.match(t, /Banxico/);
  assert.match(t, /INEGI/);
  assert.match(t, /no alcanza a cubrir la inflación/);
  assert.doesNotMatch(t.replace(/poder de compra/g, ""), /\b(compra|vende|cámbiate|te conviene)\b/i);
  assert.match(respuestaAhorro({ nombre: "<b>x", tasa: 9, monto: 1 }, D), /&lt;b&gt;x/);
});
