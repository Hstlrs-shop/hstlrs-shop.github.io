import { test } from "node:test";
import assert from "node:assert/strict";
import { conversorIndexable, notaIndexable, palabras } from "../src/indexable.ts";

test("SEO: indexa /convertir y solo los 10 pares con USD", () => {
  assert.equal(conversorIndexable("/convertir"), true);
  assert.equal(conversorIndexable("/convertir-usd-a-mxn"), true);
  assert.equal(conversorIndexable("/convertir-cop-a-usd"), true);
  assert.equal(conversorIndexable("/convertir-cop-a-ars"), false);
  assert.equal(conversorIndexable("/dolar-hoy"), true);
  const c = ["usd", "mxn", "cop", "ars", "pen", "clp"];
  const pares = c.flatMap((d) => c.filter((a) => a !== d).map((a) => `/convertir-${d}-a-${a}`));
  assert.equal(pares.filter(conversorIndexable).length, 10);
  assert.equal(pares.filter((p) => !conversorIndexable(p)).length, 20);
});

test("SEO: nota indexable solo con 250 palabras propias o más", () => {
  assert.equal(palabras("  hola   mundo "), 2);
  assert.equal(notaIndexable({ brief_es: "a ".repeat(249) }), false);
  assert.equal(notaIndexable({ brief_es: "a ".repeat(250) }), true);
  assert.equal(notaIndexable({ brief_es: null, summary: "b ".repeat(300) }), true);
  assert.equal(notaIndexable({}), false);
});
