import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-ignore: archivo JS del sitio (las mismas cuentas que usa el navegador)
import { netoCO, netoCL, netoAR, netoPE } from "../../site/sueldo-latam.js";
import { SUELDO_LATAM, sueldoLatamDePath } from "../src/sueldo-latam.ts";
import { herramientaDePath } from "../src/herramientas.ts";

// Casos calculados a mano el 23/12/2026 en newsletter/borradores/sueldo-neto-latam-2026.md.
const D = Object.fromEntries(SUELDO_LATAM.map((p) => [p.id, p.D])) as Record<string, any>;

test("sueldo neto · Colombia: 3 casos (mínimo, $8 millones y tope del 25 %)", () => {
  const a = netoCO(D.co, 1_750_905);
  assert.equal(a.salud, 70_036.2); assert.equal(a.fsp, 0); assert.equal(a.retencion, 0); assert.equal(a.auxilio, 249_095);
  assert.equal(a.neto, 1_859_927.6);
  const b = netoCO(D.co, 8_000_000);
  assert.equal(b.fspPct, 1); assert.equal(b.fsp, 80_000); assert.equal(b.auxilio, 0);
  assert.equal(b.retencion, 92_049.3);
  assert.equal(b.neto, 7_187_950.7);
  const c = netoCO(D.co, 25_000_000);
  assert.equal(c.retencion, 3_761_449.65);
  assert.equal(c.neto, 18_988_550.35);
});

test("sueldo neto · Colombia: auxilio solo hasta 2 salarios mínimos; FSP desde 4", () => {
  assert.equal(netoCO(D.co, 2 * 1_750_905).auxilio, 249_095);
  assert.equal(netoCO(D.co, 2 * 1_750_905 + 1).auxilio, 0);
  assert.equal(netoCO(D.co, 4 * 1_750_905).fspPct, 1);
  assert.equal(netoCO(D.co, 4 * 1_750_905 - 1).fspPct, 0);
  assert.equal(netoCO(D.co, 0).neto, 0);
});

test("sueldo neto · Chile: 2 casos (exento y con tope imponible)", () => {
  const a = netoCL(D.cl, 1_000_000, 0.58, true);
  assert.equal(a.afp, 105_800); assert.equal(a.salud, 70_000); assert.equal(a.cesantia, 6_000); assert.equal(a.impuesto, 0);
  assert.equal(a.neto, 818_200);
  const b = netoCL(D.cl, 4_500_000, 1.27, true);
  assert.equal(b.afp, 422_275.31); assert.equal(b.salud, 262_282.8); assert.equal(b.cesantia, 27_000);
  assert.equal(b.impuesto, 184_558.68);
  assert.equal(b.neto, 3_603_883.21); // el borrador decía ,22: su suma de las partes redondeadas da ,21
  assert.equal(netoCL(D.cl, 1_000_000, 0.58, false).cesantia, 0); // plazo fijo
});

test("sueldo neto · Argentina: 2 casos (sin Ganancias y con tope de aportes)", () => {
  const a = netoAR(D.ar, 1_500_000);
  assert.equal(a.aportes, 255_000); assert.equal(a.ganancias, 0); assert.equal(a.neto, 1_245_000);
  const b = netoAR(D.ar, 6_000_000);
  assert.equal(b.aportes, 844_421.27); assert.equal(b.deducciones, 2_909_507.83);
  assert.equal(b.ganancias, 374_431.63); // el borrador redondeó pasos intermedios y dio ,62
  assert.equal(b.neto, 4_781_147.1);
  assert.ok(netoAR(D.ar, 6_000_000, true, 2).ganancias < b.ganancias); // cónyuge e hijos bajan el impuesto
});

test("sueldo neto · Perú: 2 casos (ONP y AFP)", () => {
  const a = netoPE(D.pe, 3_000, "onp");
  assert.equal(a.onp, 390); assert.equal(a.retencion, 26.93); assert.equal(a.neto, 2_583.07);
  const b = netoPE(D.pe, 10_000, "afp", 1.55);
  assert.equal(b.pension, 1_292); assert.equal(b.retencion, 1_067.67); assert.equal(b.neto, 7_640.33);
  assert.equal(netoPE(D.pe, 20_000, "afp", 0).prima, 172.61); // prima con tope de S/ 12.598,91
  assert.equal(netoPE(D.pe, 2_000, "onp").retencion, 0); // 28.360 al año, menos de 7 UIT
});

test("sueldo neto · países: rutas, catálogo y fuentes por confirmar visibles", () => {
  for (const p of SUELDO_LATAM) {
    assert.equal(sueldoLatamDePath(p.path), p);
    assert.equal(herramientaDePath(p.path)?.slug, "sueldo");
    assert.ok(p.fuentes.length >= 4, p.id);
  }
  assert.equal(sueldoLatamDePath("/sueldo-neto-brasil"), undefined);
});
