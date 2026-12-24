// Cuentas de la calculadora de sueldo neto de Colombia, Chile, Argentina y Perú (24/12/2026).
// Es el mismo archivo para el navegador (/sueldo-latam.js) y para las pruebas (worker/test/sueldo-latam.test.ts).
// Los valores (tablas, topes, porcentajes) NO están aquí: llegan en el parámetro D desde worker/src/sueldo-latam.ts,
// donde cada uno tiene su fuente. Aquí solo van las cuentas. Supuestos: sueldo fijo mensual, un solo empleador,
// sin horas extra, bonos ni deducciones opcionales.

const r2 = (n) => Math.round(n * 100) / 100;

/** Impuesto con una tabla de tramos marginales: [[desde, tasa %], ...] (desde en orden creciente, el primero 0). */
function porTramos(base, tramos) {
  let imp = 0;
  for (let i = 0; i < tramos.length; i++) {
    const desde = tramos[i][0], hasta = i + 1 < tramos.length ? tramos[i + 1][0] : Infinity;
    if (base <= desde) break;
    imp += (Math.min(base, hasta) - desde) * tramos[i][1] / 100;
  }
  return imp;
}

/** Colombia: salud 4 %, pensión 4 %, Fondo de Solidaridad Pensional y retención en la fuente (procedimiento 1). */
export function netoCO(D, bruto) {
  bruto = Math.max(0, +bruto || 0);
  const ibc = Math.min(bruto, D.topeIbcSmmlv * D.smmlv);
  const salud = r2(ibc * D.saludPct / 100), pension = r2(ibc * D.pensionPct / 100);
  const veces = bruto / D.smmlv;
  let fspPct = 0;
  for (const [desde, pct] of D.fsp) if (veces >= desde) fspPct = pct;
  const fsp = r2(ibc * fspPct / 100);
  const subtotal = bruto - salud - pension - fsp;
  const exenta = Math.min(subtotal * D.exentaPct / 100, D.exentaTopeUvt * D.uvt, subtotal * D.limitePct / 100, D.limiteTopeUvt * D.uvt);
  const baseUvt = Math.max(0, subtotal - exenta) / D.uvt;
  let impUvt = 0;
  for (const [desde, pct, fijo] of D.retencion) if (baseUvt > desde) impUvt = (baseUvt - desde) * pct / 100 + fijo;
  const retencion = r2(impUvt * D.uvt);
  const auxilio = bruto > 0 && bruto <= 2 * D.smmlv ? D.auxilio : 0;
  return { bruto: r2(bruto), salud, pension, fsp, fspPct, retencion, auxilio, neto: r2(bruto - salud - pension - fsp - retencion + auxilio) };
}

/** Chile: AFP (10 % + comisión), salud 7 %, seguro de cesantía e Impuesto Único de Segunda Categoría. */
export function netoCL(D, bruto, comisionPct, indefinido = true) {
  bruto = Math.max(0, +bruto || 0);
  const imponible = Math.min(bruto, D.topeAfpUf * D.uf);
  const afp = r2(imponible * (D.afpPct + (+comisionPct || 0)) / 100);
  const salud = r2(imponible * D.saludPct / 100);
  const cesantia = indefinido ? r2(Math.min(bruto, D.topeCesantiaUf * D.uf) * D.cesantiaPct / 100) : 0;
  const base = bruto - afp - salud - cesantia;
  let impuesto = 0;
  for (const [desde, factor, rebaja] of D.tabla) if (base > desde) impuesto = base * factor - rebaja;
  impuesto = r2(Math.max(0, impuesto));
  return { bruto: r2(bruto), afp, salud, cesantia, impuesto, neto: r2(bruto - afp - salud - cesantia - impuesto) };
}

/** Argentina: aportes de 17 % (con tope) e impuesto a las Ganancias de un mes típico (escala anual / 12). */
export function netoAR(D, bruto, conyuge = false, hijos = 0) {
  bruto = Math.max(0, +bruto || 0);
  const aportes = r2(Math.min(bruto, D.topeAportes) * D.aportesPct / 100);
  const deducciones = (D.gni + D.especial + (conyuge ? D.conyuge : 0) + Math.max(0, Math.floor(+hijos || 0)) * D.hijo) / 12;
  const sujeta = bruto - aportes - deducciones;
  let ganancias = 0;
  if (sujeta > 0) for (const [desde, fijo, pct] of D.escala) if (sujeta > desde / 12) ganancias = fijo / 12 + (sujeta - desde / 12) * pct / 100;
  ganancias = r2(ganancias);
  return { bruto: r2(bruto), aportes, deducciones: r2(deducciones), ganancias, neto: r2(bruto - aportes - ganancias) };
}

/** Perú: ONP 13 % o AFP (10 % + prima + comisión) y retención de renta de quinta categoría de enero a marzo (anual / 12). */
export function netoPE(D, bruto, sistema = "onp", comisionPct = 0) {
  bruto = Math.max(0, +bruto || 0);
  let onp = 0, afp = 0, prima = 0, comision = 0;
  if (sistema === "onp") onp = r2(bruto * D.onpPct / 100);
  else {
    afp = r2(bruto * D.afpPct / 100);
    prima = r2(Math.min(bruto, D.topePrima) * D.primaPct / 100);
    comision = r2(bruto * (+comisionPct || 0) / 100);
  }
  const anual = bruto * D.sueldosAlAnio + D.gratificaciones * bruto * D.bonificacionPct / 100;
  const neta = Math.max(0, anual - D.deduccionUit * D.uit);
  const tramos = D.tramosUit.map(([desde, pct]) => [desde * D.uit, pct]);
  const retencion = r2(porTramos(neta, tramos) / 12);
  const pension = r2(onp + afp + prima + comision);
  return { bruto: r2(bruto), onp, afp, prima, comision, pension, retencion, neto: r2(bruto - pension - retencion) };
}
