// Calculadora de CETES (12/12/2026). Una sola fórmula para la página, sus pruebas y el navegador:
// la función se inyecta tal cual en la página con calcCetes.toString(), así que no puede usar nada de fuera.
//
// - Interés (tasa de rendimiento de la subasta de Banxico, base 360): monto × tasa × días / 36,000.
// - Retención provisional de ISR sobre el capital, día por día con la tasa del año en que cae cada día:
//   0.90 % anual en 2026 (LIF 2026) y la tasa de la LIF 2027 desde el 1/1/2027 (ISR_RETENCION_PCT, 0.68 %).
//   retención = monto × (días en 2026 × 0.90 % + días desde 2027 × tasa 2027) / 365.
// - cambioMs: medianoche del 1/1/2027 en la Ciudad de México (06:00 UTC).

export const CAMBIO_ISR_MS = Date.UTC(2027, 0, 1, 6, 0, 0);

export interface ResultadoCetes { bruto: number; isr: number; neto: number; final: number; diasAntes: number }

export function calcCetes(monto: number, tasa: number, dias: number, inicioMs: number, isrAntes: number, isrDespues: number, cambioMs: number): ResultadoCetes {
  var m = monto > 0 && isFinite(monto) ? monto : 0;
  var t = tasa > 0 && isFinite(tasa) ? tasa : 0;
  var d = dias > 0 ? Math.round(dias) : 0;
  var antes = Math.ceil((cambioMs - inicioMs) / 86400000);
  if (antes < 0) antes = 0;
  if (antes > d) antes = d;
  var bruto = (m * t * d) / 36000;
  var isr = (m * (antes * isrAntes + (d - antes) * isrDespues)) / 36500;
  var neto = bruto - isr;
  return { bruto: bruto, isr: isr, neto: neto, final: m + neto, diasAntes: antes };
}
