// Cuentas de la calculadora de finiquito y liquidación de México (24/12/2026), según la Ley Federal del Trabajo.
// La misma copia la usan el navegador (/liquidacion.js) y las pruebas (worker/test/liquidacion.test.ts).
// Los valores (salario mínimo, días de ley) llegan en el parámetro L desde worker/src/liquidacion.ts, con sus fuentes.
// Montos brutos, antes de ISR.

const r2 = (n) => Math.round(n * 100) / 100;
const dia = (iso) => { const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : NaN; };

/** Días de vacaciones del año de servicio n (1, 2, …), art. 76 LFT (reforma DOF 27/12/2022). */
export function diasVacaciones(L, n) {
  if (n <= 5) return L.vacBase + (n - 1) * 2;                    // 12, 14, 16, 18, 20
  return L.vacBase + 8 + Math.ceil((n - 5) / 5) * 2;              // 6-10: 22, 11-15: 24, …
}

/**
 * Finiquito (siempre) y liquidación (si hay despido injustificado).
 * o: { mensual, ingreso: "AAAA-MM-DD", salida: "AAAA-MM-DD", motivo: "renuncia" | "despido", zona: "general" | "frontera",
 *      vacPendientes (días de años anteriores sin tomar), diasPendientes (días de sueldo sin pagar), veinteDias (bool) }
 */
export function liquidacionMX(L, o) {
  const mensual = Math.max(0, +o.mensual || 0);
  const ini = dia(o.ingreso), fin = dia(o.salida);
  if (!(mensual > 0) || !isFinite(ini) || !isFinite(fin) || fin < ini) return null;
  const sd = mensual / L.diasMes;
  const dias = fin - ini + 1;                                     // días de servicio, contando el de salida
  const anios = dias / 365;
  const completos = Math.floor(anios);
  // Aguinaldo: 15 días al año, proporcional a lo trabajado en el año de la salida (art. 87)
  const y = new Date(fin * 864e5).getUTCFullYear(), enero = Date.UTC(y, 0, 1) / 864e5;
  const diasAnio = fin - Math.max(ini, enero) + 1;
  const aguinaldo = r2(sd * L.aguinaldoDias * diasAnio / 365);
  // Vacaciones del año de servicio en curso (proporcionales) más las pendientes, con prima vacacional de 25 % (arts. 76, 79 y 80)
  const enCurso = dias - completos * 365;
  const vacDias = diasVacaciones(L, completos + 1) * enCurso / 365 + Math.max(0, +o.vacPendientes || 0);
  const vacaciones = r2(sd * vacDias);
  const prima = r2(vacaciones * L.primaVacPct / 100);
  const salario = r2(sd * Math.max(0, +o.diasPendientes || 0));
  // Salario integrado para la indemnización (art. 84 y 89): sueldo diario más la parte diaria de aguinaldo y prima vacacional
  const sdi = sd * (1 + (L.aguinaldoDias + diasVacaciones(L, completos + 1) * L.primaVacPct / 100) / 365);
  const despido = o.motivo === "despido";
  const indemnizacion = despido ? r2(sdi * L.indemDias) : 0;                       // 3 meses (art. 48 y 50 fr. III)
  const veinte = despido && o.veinteDias ? r2(sdi * L.veinteDias * anios) : 0;     // 20 días por año (art. 50 fr. II)
  // Prima de antigüedad: 12 días por año con tope de 2 salarios mínimos (arts. 162, 485 y 486).
  // En renuncia solo con 15 años o más de servicio.
  const tope = 2 * L.minimo[o.zona === "frontera" ? "frontera" : "general"];
  const tienePrima = despido || anios >= L.primaAntigRenunciaAnios;
  const base = Math.min(Math.max(sd, L.minimo[o.zona === "frontera" ? "frontera" : "general"]), tope); // art. 485: nunca menos del mínimo
  const primaAntig = tienePrima ? r2(base * L.primaAntigDias * anios) : 0;
  const finiquito = r2(salario + aguinaldo + vacaciones + prima);
  const liquidacion = r2(indemnizacion + veinte + primaAntig);
  return {
    sd: r2(sd), sdi: r2(sdi), dias, anios: Math.round(anios * 100) / 100, diasAnio, vacDias: Math.round(vacDias * 100) / 100,
    salario, aguinaldo, vacaciones, prima, indemnizacion, veinte, primaAntig, finiquito, liquidacion, total: r2(finiquito + liquidacion),
  };
}
