import { test } from "node:test";
import assert from "node:assert/strict";
import { MONEDAS_IC, interesCompuesto, enDineroDeHoy, dinero } from "../src/interes.ts";
import { HERRAMIENTAS, herramientaDePath } from "../src/herramientas.ts";

// 5 casos con resultado conocido (calculado a mano / con Python), iguales en todos los países
const CASOS: [number, number, number, number, number][] = [
  // inicial, mensual, tasa %, años, final esperado
  [1000, 0, 10, 1, 1100],
  [1000, 0, 10, 2, 1210],
  [0, 100, 0, 1, 1200],
  [0, 100, 12, 1, 1264.65],
  [5000, 500, 8, 3, 26481.24],
];
// Formato esperado del caso 1 (1,100) en cada moneda: símbolo/código y separador de miles de cada país
const FORMATO: Record<string, RegExp> = { MXN: /\$\s?1,100\.00/, COP: /1\.100/, ARS: /1\.100,00/, PEN: /1,100\.00/, CLP: /1\.100/ };

for (const m of MONEDAS_IC) {
  test(`interés compuesto · ${m.pais}: 5 casos conocidos en ${m.code}`, () => {
    for (const [a, men, r, y, esperado] of CASOS) {
      const res = interesCompuesto(a, men, r, y);
      assert.equal(res.final, esperado, `${m.pais} ${a}/${men}/${r}%/${y}a`);
      assert.equal(res.aportado, a + men * y * 12);
      assert.equal(res.intereses, Math.round((esperado - (a + men * y * 12)) * 100) / 100);
    }
    assert.match(dinero(1100, m), FORMATO[m.code]);
    if (m.code === "COP" || m.code === "CLP") assert.doesNotMatch(dinero(1100.4, m), /[.,]40\b/);
  });
}

test("interés compuesto: dinero de hoy descuenta la inflación", () => {
  assert.equal(enDineroDeHoy(1100, 10, 1), 1000);
  assert.equal(enDineroDeHoy(1210, 10, 2), 1000);
  assert.equal(enDineroDeHoy(500, 0, 5), 500);
});

test("interés compuesto: está en el catálogo de herramientas", () => {
  assert.equal(herramientaDePath("/interes-compuesto")?.slug, "interes");
  assert.equal(HERRAMIENTAS.filter((t) => t.slug === "interes").length, 1);
});
