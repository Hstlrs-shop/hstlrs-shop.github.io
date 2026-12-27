// Calculadora de sueldo neto: Colombia, Chile, Argentina y Perú (24/12/2026, pedido de Fraga: "comienza a editar el sitio web").
// Valores juntados el 23/12/2026 en newsletter/borradores/sueldo-neto-latam-2026.md, con la fuente de cada uno.
// Las cuentas viven en site/sueldo-latam.js (la misma copia la usan el navegador y las pruebas).
// Lo que no se pudo leer en la fuente oficial va marcado "por confirmar" en la página y se puede cambiar en el formulario
// (comisión de la AFP en Chile y Perú). Sin imports de valor al inicio para poder probarlo con node.

import type { Env } from "./env";

export interface Fuente { dato: string; texto: string; confirmado: boolean }
export interface PaisSueldo {
  id: "co" | "cl" | "ar" | "pe"; path: string; nombre: string; moneda: string; locale: string; dec: number;
  periodo: string; ejemplo: number; resumen: string; D: Record<string, unknown>;
  afps?: [string, number][]; fuentes: Fuente[]; notas: string[]; cambios: string;
}

export const SUELDO_LATAM: PaisSueldo[] = [
  {
    id: "co", path: "/sueldo-neto-colombia", nombre: "Colombia", moneda: "COP", locale: "es-CO", dec: 0, periodo: "2026", ejemplo: 3_000_000,
    resumen: "salud, pensión, Fondo de Solidaridad Pensional y retención en la fuente, más el auxilio de transporte",
    D: {
      smmlv: 1_750_905, uvt: 52_374, auxilio: 249_095, saludPct: 4, pensionPct: 4, topeIbcSmmlv: 25,
      fsp: [[0, 0], [4, 1], [16, 1.2], [17, 1.4], [18, 1.6], [19, 1.8], [20, 2]],
      exentaPct: 25, exentaTopeUvt: 790 / 12, limitePct: 40, limiteTopeUvt: 1340 / 12,
      // [desde (UVT), tarifa marginal %, impuesto fijo (UVT)] · art. 383 del Estatuto Tributario
      retencion: [[0, 0, 0], [95, 19, 0], [150, 28, 10], [360, 33, 69], [640, 35, 162], [945, 37, 268], [2300, 39, 770]],
    },
    fuentes: [
      { dato: "UVT 2026: $52.374", texto: "DIAN, Resolución 000238 del 15/12/2025", confirmado: true },
      { dato: "Salario mínimo 2026: $1.750.905", texto: "Decreto 1469 de 2025 (ratificado por el Decreto 0159 de 2026)", confirmado: true },
      { dato: "Auxilio de transporte: $249.095", texto: "Decreto 1470 del 29/12/2025; se paga a quien gana hasta 2 salarios mínimos (Ley 15 de 1959)", confirmado: true },
      { dato: "Tabla de retención en la fuente (procedimiento 1)", texto: "Estatuto Tributario, art. 383; Decreto 1625 de 2016, art. 1.2.4.1.17", confirmado: true },
      { dato: "Renta exenta de 25 % (tope 790 UVT al año) y límite de 40 % (tope 1.340 UVT al año)", texto: "Estatuto Tributario, arts. 206 y 336; Decreto 2231 de 2023", confirmado: true },
      { dato: "Salud 4 % y pensión 4 %", texto: "Ley 100 de 1993, arts. 204 y 20", confirmado: false },
      { dato: "Fondo de Solidaridad Pensional: 1 % desde 4 salarios mínimos, hasta 2 % desde 20; tope de 25 salarios mínimos", texto: "Ley 100 de 1993, art. 27 (Ley 797 de 2003)", confirmado: false },
    ],
    notas: ["La nómina suele redondear la retención a miles de pesos; aquí ves el valor exacto."],
    cambios: "El 1 de enero de 2027 cambian la UVT, el salario mínimo y el auxilio de transporte. La reforma pensional cambia el Fondo de Solidaridad desde el 1 de abril de 2027.",
  },
  {
    id: "cl", path: "/sueldo-neto-chile", nombre: "Chile", moneda: "CLP", locale: "es-CL", dec: 0, periodo: "diciembre de 2026", ejemplo: 1_500_000,
    resumen: "AFP, salud (Fonasa), seguro de cesantía e Impuesto Único de Segunda Categoría",
    D: {
      uf: 41_678.5, topeAfpUf: 89.9, topeCesantiaUf: 135.1, afpPct: 10, saludPct: 7, cesantiaPct: 0.6,
      // [más de $, factor, cantidad a rebajar] · tabla mensual de diciembre de 2026 (SII)
      tabla: [[0, 0, 0], [982_827, 0.04, 39_313.08], [2_184_060, 0.08, 126_675.48], [3_640_100, 0.135, 326_880.98],
        [5_096_140, 0.23, 811_014.28], [6_552_180, 0.304, 1_295_875.6], [8_736_240, 0.35, 1_697_742.64], [22_568_620, 0.4, 2_826_173.64]],
    },
    afps: [["Capital", 1.44], ["Cuprum", 1.44], ["Habitat", 1.27], ["Modelo", 0.58], ["PlanVital", 1.16], ["Provida", 1.45], ["Uno", 0.46]],
    fuentes: [
      { dato: "UF del 31/12/2026: $41.678,50", texto: "SII, valores de la UF 2026", confirmado: true },
      { dato: "Tabla del Impuesto Único de Segunda Categoría, diciembre 2026", texto: "SII, tabla mensual 2026", confirmado: true },
      { dato: "Tope imponible de AFP y salud: 89,9 UF; de cesantía: 135,1 UF", texto: "Resoluciones del Diario Oficial del 26/01/2026; Previred publica 90 UF y 135,2 UF, y no pudimos aclarar cuál vale", confirmado: false },
      { dato: "AFP 10 %, salud 7 % y cesantía 0,6 % (contrato indefinido)", texto: "DL 3.500, Ley 18.469 y Ley 19.728", confirmado: false },
      { dato: "Comisión de cada AFP", texto: "Publicada por AFP Habitat; no la pudimos leer en la Superintendencia de Pensiones. Revisa la tuya en tu liquidación y cámbiala en el formulario", confirmado: false },
    ],
    notas: ["Con Isapre tu plan puede costar más de 7 %; aquí se usa el 7 % legal.", "Con contrato a plazo fijo no pagas seguro de cesantía."],
    cambios: "La tabla del impuesto cambia cada mes con la UTM, y el tope en pesos cambia con la UF.",
  },
  {
    id: "ar", path: "/sueldo-neto-argentina", nombre: "Argentina", moneda: "ARS", locale: "es-AR", dec: 2, periodo: "julio a diciembre de 2026", ejemplo: 2_000_000,
    resumen: "jubilación, PAMI, obra social e impuesto a las Ganancias",
    D: {
      topeAportes: 4_967_183.95, aportesPct: 17,
      gni: 6_019_671.36, especial: 28_894_422.56, conyuge: 5_669_323.06, hijo: 2_859_060.31,
      // [más de $ (anual), pagarán $ (anual), % sobre el excedente] · escala del art. 94, anual 2026 (ARCA)
      escala: [[0, 0, 5], [2_336_953.69, 116_847.68, 9], [4_673_907.36, 327_173.52, 12], [7_010_861.05, 607_607.96, 15],
        [10_516_291.59, 1_133_422.54, 19], [21_032_583.18, 3_131_517.94, 23], [31_548_874.77, 5_550_265.01, 27],
        [47_323_312.16, 9_809_363.1, 31], [70_984_968.25, 17_144_476.49, 35]],
    },
    fuentes: [
      { dato: "Deducciones personales 2026 (ganancia no imponible, cónyuge, hijos y deducción especial)", texto: "ARCA, deducciones del art. 30 de la Ley de Ganancias, liquidación anual 2026", confirmado: true },
      { dato: "Escala del art. 94, anual 2026", texto: "ARCA, tabla del art. 94 para la liquidación anual 2026", confirmado: true },
      { dato: "Base imponible máxima de aportes: $4.967.183,95 (diciembre 2026)", texto: "ANSES, Resolución 327/2026, art. 3 (Boletín Oficial, 01/12/2026)", confirmado: true },
      { dato: "Aportes: jubilación 11 %, PAMI 3 % y obra social 3 %", texto: "Leyes 24.241, 19.032 y 23.660", confirmado: false },
      { dato: "Deducción especial de empleados en relación de dependencia (apartado 2)", texto: "Art. 30 de la Ley de Ganancias; ARCA no rotula el apartado en su tabla", confirmado: false },
    ],
    notas: ["Es un mes típico de julio a diciembre: en junio y diciembre el aguinaldo cambia la retención.", "No incluye cuota sindical ni deducciones como alquiler, prepaga o servicio doméstico."],
    cambios: "En enero de 2027 ARCA publica las tablas del primer semestre, y el tope de ANSES cambia cada mes.",
  },
  {
    id: "pe", path: "/sueldo-neto-peru", nombre: "Perú", moneda: "PEN", locale: "es-PE", dec: 2, periodo: "2026", ejemplo: 3_000,
    resumen: "ONP o AFP y el impuesto a la renta de quinta categoría",
    D: {
      uit: 5_500, deduccionUit: 7, onpPct: 13, afpPct: 10, primaPct: 1.37, topePrima: 12_598.91,
      sueldosAlAnio: 14, gratificaciones: 2, bonificacionPct: 9,
      tramosUit: [[0, 8], [5, 14], [20, 17], [35, 20], [45, 30]],
    },
    afps: [["Habitat", 1.47], ["Integra", 1.55], ["Prima", 1.6], ["Profuturo", 1.69], ["Comisión sobre saldo", 0]],
    fuentes: [
      { dato: "UIT 2026: S/ 5.500", texto: "Decreto Supremo 301-2025-EF (El Peruano, 17/12/2025)", confirmado: true },
      { dato: "Tasas de 8 %, 14 %, 17 %, 20 % y 30 % y deducción de 7 UIT", texto: "Ley del Impuesto a la Renta, art. 53; SUNAT", confirmado: true },
      { dato: "ONP 13 % y prima de seguros AFP 1,37 % en 2026", texto: "El Peruano (notas de la ONP y del 12/11/2026)", confirmado: true },
      { dato: "Aporte AFP 10 %", texto: "TUO de la Ley del Sistema Privado de Pensiones (D.S. 054-97-EF), art. 30", confirmado: false },
      { dato: "Comisión sobre flujo de cada AFP", texto: "Al cierre del 1.er semestre de 2026, según modelo.pe citando a la SBS; no la pudimos leer en la SBS. Revisa la tuya en tu boleta y cámbiala en el formulario", confirmado: false },
      { dato: "Tope de la prima de seguros: S/ 12.598,91", texto: "Remuneración máxima asegurable de abril a junio de 2026 (la de octubre a diciembre no la encontramos)", confirmado: false },
      { dato: "2 gratificaciones al año más la bonificación de 9 %", texto: "Leyes 27735 y 30334", confirmado: false },
    ],
    notas: ["La retención mensual usa la cuenta de enero a marzo (impuesto anual entre 12); de abril en adelante la empresa la reparte de otra forma, pero el total del año es el mismo.", "No incluye la deducción adicional de hasta 3 UIT, que solo se aplica en la declaración anual."],
    cambios: "En 2027 cambian la UIT y la prima de seguros de la AFP (1,12 % desde el 1 de enero).",
  },
];

/** Fuera de línea hasta confirmar en la fuente oficial las tasas de cada país (regla del plan de calculadoras).
 *  El 25/12/2026 no se pudieron leer en DIAN/Ley 797, Superintendencia de Pensiones, ARCA/ANSES/Infoleg ni SBS/SUNAT. */
export const LATAM_PUBLICADO = true; // 27/12/2026, decisión de Fraga: «Publicar por confirmar», con aviso visible en cada cifra sin fuente oficial

export const sueldoLatamDePath = (p: string) => SUELDO_LATAM.find((x) => x.path === p);

const h = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Selector de país de las calculadoras de sueldo neto (México incluido). Cambiarlo lleva a la página de ese país. */
export function selectorPaises(actual: string): string {
  if (!LATAM_PUBLICADO) return "";
  const ops = [["/sueldo-neto", "México · MXN"], ...SUELDO_LATAM.map((p) => [p.path, `${p.nombre} · ${p.moneda}`])];
  return `<label>País<select id="pais" onchange="if(this.value!==location.pathname)location.href=this.value">${ops.map(([v, t]) => `<option value="${v}"${v === actual ? " selected" : ""}>${h(t)}</option>`).join("")}</select></label>`;
}

function campos(p: PaisSueldo): string {
  const afp = (p.afps ?? []).map(([n, c]) => `<option value="${c}">${h(n)} · ${String(c).replace(".", ",")} %</option>`).join("");
  if (p.id === "cl") return `<label>Tu AFP<select id="afp">${afp}</select></label>
<label>Comisión de tu AFP (%)<input id="com" type="number" inputmode="decimal" min="0" max="5" step="0.01"></label>
<label>Tipo de contrato<select id="contrato"><option value="1">Indefinido</option><option value="0">A plazo fijo</option></select></label>`;
  if (p.id === "pe") return `<label>Sistema de pensiones<select id="sis"><option value="onp">ONP (13 %)</option><option value="afp">AFP</option></select></label>
<label>Tu AFP<select id="afp">${afp}</select></label>
<label>Comisión de tu AFP (%)<input id="com" type="number" inputmode="decimal" min="0" max="5" step="0.01"></label>`;
  if (p.id === "ar") return `<label>Cónyuge a cargo<select id="cony"><option value="0">No</option><option value="1">Sí</option></select></label>
<label>Hijos a cargo<input id="hijos" type="number" inputmode="numeric" min="0" max="10" step="1" value="0"></label>`;
  return "";
}

// Renglones del resultado que dependen de un dato sin confirmar en la fuente oficial (llevan la marca «por confirmar»)
const POR_CONFIRMAR: Record<PaisSueldo["id"], string[]> = {
  co: ["salud", "pension", "fsp"], cl: ["afp", "salud", "cesantia"], ar: ["aportes", "ganancias"], pe: ["pension", "retencion"],
};
const RESULTADO: Record<PaisSueldo["id"], [string, string][]> = {
  co: [["salud", "Salud (4 %)"], ["pension", "Pensión (4 %)"], ["fsp", "Fondo de Solidaridad Pensional"], ["retencion", "Retención en la fuente"], ["auxilio", "Auxilio de transporte (se suma)"]],
  cl: [["afp", "AFP (10 % + comisión)"], ["salud", "Salud (7 %)"], ["cesantia", "Seguro de cesantía"], ["impuesto", "Impuesto Único"]],
  ar: [["aportes", "Jubilación, PAMI y obra social (17 %)"], ["ganancias", "Impuesto a las Ganancias"]],
  pe: [["pension", "Pensión (ONP o AFP)"], ["retencion", "Renta de quinta categoría"]],
};

export async function sueldoLatamPage(env: Env, p: PaisSueldo): Promise<Response> {
  const [{ layout }, { SN_CSS }] = await Promise.all([import("./pages"), import("./sueldo")]);
  const url = `${env.SITE_URL}${p.path}`;
  const filas = RESULTADO[p.id].map(([k, t]) => `<p class="k">${h(t)}${POR_CONFIRMAR[p.id].includes(k) ? ' <span class="pc">· por confirmar</span>' : ""}: <b id="r-${k}">—</b></p>`).join("");
  const aviso = p.fuentes.some((f) => !f.confirmado)
    ? `<p class="pc" id="aviso-pc">⚠️ Cálculo por confirmar: algunas cifras no las pudimos verificar en la fuente oficial. Van marcadas «por confirmar» aquí y en «Datos que usamos».</p>` : "";
  const fuentes = p.fuentes.map((f) => `<li><b>${h(f.dato)}.</b> ${h(f.texto)}.${f.confirmado ? "" : ` <span class="pc">Por confirmar en la fuente oficial.</span>`}</li>`).join("");
  const conf = { id: p.id, D: p.D, moneda: p.moneda, locale: p.locale, dec: p.dec };
  const body = `<main class="sn"><style>${SN_CSS}.sn .pc{color:#E2B33C;font-weight:600}.sn ul.f{margin:0;padding-left:18px;color:var(--mu);font-size:14px}.sn ul.f li{margin:6px 0}</style><div class="in">
<nav class="crumbs"><a href="/">Inicio</a> › <a href="/herramientas">Herramientas</a> › <a href="/sueldo-neto">Sueldo neto</a> › ${h(p.nombre)}</nav>
<p class="eyebrow">Calculadora gratis · ${h(p.nombre)} · ${h(p.periodo)}</p>
<h1>Calculadora de sueldo neto en ${h(p.nombre)}</h1>
<p class="lead">Escribe tu sueldo bruto del mes y mira cuánto te llega después de ${h(p.resumen)}.</p>
<div class="grid">
<form class="card" id="snf" data-c='${h(JSON.stringify(conf))}' onsubmit="return false">
${selectorPaises(p.path)}
<label>Sueldo bruto mensual (${h(p.moneda)})<input id="bruto" type="number" inputmode="decimal" min="0" step="any" value="${p.ejemplo}"></label>
${campos(p)}
</form>
<div class="card" aria-live="polite">
${aviso}<p class="k">Te llega al mes (aprox.)</p><p class="v" id="neto">—</p>
${filas}
<p class="src" id="nota"></p>
</div></div>
<div class="card" style="margin-top:18px"><p class="k">📲 Tu dinero, explicado cada mañana en Telegram</p>
<p style="margin:6px 0 0">Gratis: impuestos, tasas y el dólar de Latinoamérica, en 1 minuto con el primer café.</p>
<a class="btn" data-link="TELEGRAM_FREE" data-s="sueldo-${p.id}" href="/go/canal?s=sueldo-${p.id}">Recibir las noticias en Telegram</a></div>
<div class="ad" id="ad-sueldo-${p.id}" aria-label="Publicidad">Publicidad</div>
<h2>Datos que usamos (${h(p.nombre)}, ${h(p.periodo)})</h2>
<div class="card"><ul class="f">${fuentes}</ul></div>
<h2>Preguntas frecuentes</h2>
<details><summary>¿Por qué es aproximado?</summary><p>Usamos un sueldo fijo cada mes, un solo empleador y sin horas extra, bonos ni deducciones opcionales. ${p.notas.map(h).join(" ")}</p></details>
<details><summary>¿Qué cambia en 2027?</summary><p>${h(p.cambios)} Actualizaremos la calculadora cuando salgan los datos oficiales.</p></details>
<p class="pie">Información con fines educativos. No es asesoría financiera ni fiscal. El resultado es una estimación; tu recibo de sueldo puede variar. Valores de ${h(p.periodo)}.</p>
</div></main>
<script type="module">import { netoCO, netoCL, netoAR, netoPE } from "/sueldo-latam.js";
var F=document.getElementById("snf"),C=JSON.parse(F.dataset.c),$=function(i){return document.getElementById(i)};
var fm=function(n){return new Intl.NumberFormat(C.locale,{style:"currency",currency:C.moneda,minimumFractionDigits:C.dec,maximumFractionDigits:C.dec}).format(n)};
if($("afp")){$("com").value=$("afp").value;$("afp").addEventListener("change",function(){$("com").value=$("afp").value})}
function calc(){var b=parseFloat($("bruto").value)||0,r;
 if(C.id==="co")r=netoCO(C.D,b);else if(C.id==="cl")r=netoCL(C.D,b,parseFloat($("com").value),$("contrato").value==="1");
 else if(C.id==="ar")r=netoAR(C.D,b,$("cony").value==="1",parseInt($("hijos").value,10)||0);else r=netoPE(C.D,b,$("sis").value,parseFloat($("com").value));
 if($("sis")){var afp=$("sis").value==="afp";$("afp").disabled=!afp;$("com").disabled=!afp}
 $("neto").textContent=fm(r.neto);document.querySelectorAll("[id^=r-]").forEach(function(e){var k=e.id.slice(2);e.textContent=(k==="auxilio"?"+":"−")+fm(r[k]||0)});
 $("nota").textContent=C.id==="co"&&r.fspPct?"Ganas 4 salarios mínimos o más: aportas "+String(r.fspPct).replace(".",",")+" % al Fondo de Solidaridad Pensional.":(C.id==="ar"&&r.ganancias===0&&b>0?"Con este sueldo no pagas Ganancias.":"")}
F.addEventListener("input",calc);F.addEventListener("change",calc);calc();</script>`;
  const html = layout(env, {
    title: `Calculadora de sueldo neto ${p.nombre} ${p.periodo.match(/\d{4}/)?.[0] ?? ""} · ${env.BRAND}`,
    description: `Calcula tu sueldo neto mensual en ${p.nombre}: ${p.resumen}. Gratis, con la fuente de cada dato.`,
    image: `${env.SITE_URL}/assets/og-home.jpg`, url, body,
  });
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
