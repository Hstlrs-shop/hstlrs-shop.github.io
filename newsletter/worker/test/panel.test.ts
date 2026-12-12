import { test } from "node:test";
import assert from "node:assert/strict";
import { armarPanel } from "../src/numeros.ts";

const base = {
  ahora: 1797000000000, canal: 1234, bot: 87,
  compras: [{ product: "plan30", n: 3, n7: 2 }, { product: "otra", n: 1, n7: null }],
  miembros: [{ status: "authorized", n: 4 }, { status: "cancelled", n: 2 }],
  pruebas: { n: 5 }, correos: { n: 40 }, vistas: { v: 900, n: 300 }, noticias24: { n: 61 },
  ia: [{ model: "claude-haiku-5-5", i: 1_000_000, o: 100_000 }, { model: "claude-sonnet-5-5", i: 100_000, o: 10_000 }],
  clics: [{ src: "ig", dest: "bot", n: 12 }],
  top: [{ titulo: "La Fed sube tasas", vistas: 50 }],
  herramientas: [{ dest: "cetes", n: 7 }],
};

test("panel: arma el JSON con todos los campos", () => {
  const p = armarPanel(base);
  assert.deepEqual(Object.keys(p).sort(), ["actualizado", "bot", "canal", "clics", "correos", "ia_usd_7d", "noticias_24h", "pro", "pruebas", "top", "ventas_7d", "vistas_7d", "herramientas"].sort());
  assert.equal(p.pro, 4);
  assert.equal(p.ventas_7d, 2);
  assert.equal(p.vistas_7d, 900);
  // Haiku: 0.10 + 0.05 ; Sonnet: 0.20 + 0.10 → 0.45 USD
  assert.equal(p.ia_usd_7d, 0.45);
  assert.deepEqual(p.clics, [{ src: "ig", dest: "bot", n: 12 }]);
  assert.deepEqual(p.top, [{ titulo: "La Fed sube tasas", vistas: 50 }]);
  assert.deepEqual(p.herramientas, [{ slug: "cetes", vistas_7d: 7 }]);
  // las visitas a herramientas no se mezclan con los clics de la bio
  assert.deepEqual(armarPanel({ ...base, clics: [...base.clics, { src: "vista", dest: "cetes", n: 3 }] }).clics, [{ src: "ig", dest: "bot", n: 12 }]);
});

test("panel: sin datos no truena (canal desconocido, tablas vacías)", () => {
  const p = armarPanel({ ...base, canal: null, compras: [], miembros: [], pruebas: null, correos: null, vistas: null, noticias24: null, ia: [], clics: [], top: [] });
  assert.equal(p.canal, null);
  assert.equal(p.pro + p.pruebas + p.correos + p.ventas_7d + p.vistas_7d + p.noticias_24h + p.ia_usd_7d, 0);
});

