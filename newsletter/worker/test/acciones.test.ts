import { test } from "node:test";
import assert from "node:assert/strict";
import { consultarAccion, leerSimbolo, respuestaAccion } from "../src/acciones.ts";

test("entiende nombres comunes y símbolos", () => {
  assert.equal(leerSimbolo("Apple"), "AAPL");
  assert.equal(leerSimbolo("$nvda"), "NVDA");
  assert.equal(leerSimbolo("coca-cola"), "KO");
  assert.equal(leerSimbolo("brk.b"), "BRK.B");
  assert.equal(leerSimbolo("<script>"), null);
  assert.equal(leerSimbolo("demasiadolargo"), null);
});

const Q = {
  symbol: "AAPL", name: "Apple Inc", exchange: "NASDAQ", currency: "USD", datetime: "2026-12-07",
  close: "254.43", previous_close: "254.52", change: "-0.09", percent_change: "-0.0354",
  is_market_open: true, fifty_two_week: { low: "190.10", high: "268.00" },
};

test("formatea la cotización con fuente y aviso", () => {
  const t = respuestaAccion(Q);
  assert.match(t, /\$254\.43 USD/);
  assert.match(t, /−\$0\.09 \(−0\.04%\)/);
  assert.match(t, /Rango de 52 semanas: \$190\.10 – \$268\.00/);
  assert.match(t, /Fuente: Twelve Data/);
  assert.match(t, /Información, no asesoría financiera/);
  assert.doesNotMatch(t, /\b(compra|vende)\b/i);
});

test("sin llave o sin símbolo responde con ayuda, sin llamar a la API", async () => {
  assert.match((await consultarAccion({} as any, "")).text, /Acciones de Wall Street/);
  assert.match((await consultarAccion({} as any, "apple")).text, /configurando/);
});
