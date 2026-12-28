import { test } from "node:test";
import assert from "node:assert/strict";
import { PAISES_DOLAR, aLocal, aDolares, cambioPct, brecha, tabla, paisDolarDePath } from "../src/dolarpais.ts";
import { HERRAMIENTAS } from "../src/herramientas.ts";

// Datos oficiales reales del 10–12/12/2026 (los mismos de /api/latam), para que el resultado se pueda revisar a mano.

test("Colombia (TRM 3,507.07; anterior 3,530.93): 5 casos", () => {
  const t = 3507.07;
  assert.equal(aLocal(100, t), 350707);          // 100 USD → 350,707 COP
  assert.equal(aLocal(1, t), 3507.07);
  assert.equal(aDolares(1_000_000, t), 285.14);   // 1 millón de COP → 285.14 USD
  assert.equal(cambioPct(t, 3530.93), -0.68);    // bajó 0.68 %
  assert.deepEqual(tabla(t, [20]), [[20, 70141.4]]);
});

test("Argentina (oficial BCRA 1,629; anterior 1,628; blue 1,680): 5 casos", () => {
  const t = 1629;
  assert.equal(aLocal(100, t), 162900);
  assert.equal(aDolares(500000, t), 306.94);
  assert.equal(cambioPct(t, 1628), 0.06);
  assert.equal(brecha(1680, t), 3.1);            // el blue está 3.1 % arriba del oficial
  assert.equal(brecha(1629, t), 0);
});

test("Perú (BCRP 3.47642857; anterior 3.46792857): 5 casos", () => {
  const t = 3.47642857142857;
  assert.equal(aLocal(100, t), 347.64);
  assert.equal(aLocal(1000, t), 3476.43);
  assert.equal(aDolares(1000, t), 287.65);
  assert.equal(cambioPct(t, 3.46792857142857), 0.25);
  assert.deepEqual(tabla(t, [5, 50]), [[5, 17.38], [50, 173.82]]);
});

test("Chile (dólar observado 1,029.09; anterior 1,024.18): 5 casos", () => {
  const t = 1029.09;
  assert.equal(aLocal(100, t), 102909);
  assert.equal(aDolares(1_000_000, t), 971.73);
  assert.equal(cambioPct(t, 1024.18), 0.48);
  assert.equal(cambioPct(t, undefined), null);   // sin dato anterior no se inventa un cambio
  assert.equal(aDolares(1000, 0), 0);            // sin tasa no divide entre cero
});

test("Dólar por país: direcciones limpias, en el catálogo (sitemap, /herramientas y panel)", () => {
  assert.deepEqual(PAISES_DOLAR.map((p) => p.id), ["CO", "AR", "PE", "CL"]);
  for (const p of PAISES_DOLAR) {
    assert.equal(paisDolarDePath(p.path), p);
    const t = HERRAMIENTAS.find((x) => x.path === p.path);
    assert.ok(t, `${p.path} falta en HERRAMIENTAS`);
    assert.equal(t!.slug, p.slug);
  }
  assert.equal(paisDolarDePath("/dolar-hoy"), undefined);
});

test("Revisión 27/12/2026: brecha con fechas distintas y FIX en /dolar-hoy", async () => {
  const { notaBrecha, notaFix } = await import("../src/dolarpais.ts");
  assert.equal(notaBrecha("2026-12-27", "2026-12-24"), "Compara el blue del 27 dic 2026 con el último oficial publicado, del 24 dic 2026.");
  assert.equal(notaBrecha("2026-12-24", "2026-12-24"), "");
  assert.equal(notaBrecha("", "2026-12-24"), "");
  assert.match(notaFix({ valor: 19.851, fecha: "2026-12-24" }), /FIX de Banxico \$19\.8510 \(24 dic 2026\)/);
  assert.equal(notaFix(null), "");
  assert.equal(notaFix({ valor: 0, fecha: "2026-12-24" }), "");
});
