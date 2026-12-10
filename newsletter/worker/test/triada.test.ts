import { test } from "node:test";
import assert from "node:assert/strict";
import { limpiarDecisiones, tecladoTriada, resumenRespuestas, fechaCdmx } from "../src/triada.ts";

test("tríada: limpia decisiones (vacías, espacios, máximo 8)", () => {
  assert.deepEqual(limpiarDecisiones(["  Publicar  ficha ", "", null, "Otra"]), ["Publicar ficha", "Otra"]);
  assert.equal(limpiarDecisiones(Array.from({ length: 12 }, (_, i) => `d${i}`)).length, 8);
  assert.deepEqual(limpiarDecisiones("no es lista"), []);
});

test("tríada: una fila Sí / No / Cambiar por decisión, callback_data corto", () => {
  const k = tecladoTriada("2026-12-11", 3);
  assert.equal(k.inline_keyboard.length, 3);
  assert.equal(k.inline_keyboard[1][2].callback_data, "td:2026-12-11:2:cx");
  for (const fila of k.inline_keyboard) for (const b of fila) assert.ok(Buffer.byteLength(b.callback_data) <= 64);
});

test("tríada: resumen legible de respuestas", () => {
  const r = resumenRespuestas({ fecha: "2026-12-11", decisiones: ["A", "B", "C"], respuestas: { "1": { r: "si", ts: 1 }, "3": { r: "cambiar", texto: "solo martes", ts: 2 } } });
  assert.deepEqual(r, ["1. A → Sí", "2. B → sin respuesta", "3. C → Cambiar: solo martes"]);
});

test("tríada: fecha en hora de la Ciudad de México", () => {
  assert.equal(fechaCdmx(Date.UTC(2026, 11, 11, 3, 0)), "2026-12-10"); // 21:00 del 10/12 en CDMX
});
