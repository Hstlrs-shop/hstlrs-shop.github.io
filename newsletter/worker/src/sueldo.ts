// Calculadora de sueldo neto (#5 de la lista, 21/12/2026). Aquí México; Colombia, Chile, Argentina y Perú están en
// src/sueldo-latam.ts (24/12/2026), con sus cuentas en site/sueldo-latam.js.
// México, febrero a diciembre de 2026 (fuentes oficiales, revisadas el 21/12/2026):
//  - ISR: tarifa mensual del art. 96 LISR, Anexo 8 de la RMF 2026, apartado B.V (SAT, DOF 28/12/2025).
//  - Subsidio para el empleo: 15.02 % de la UMA mensual si el ingreso del mes es de hasta $11,492.66
//    (Decreto DOF 31/12/2025). Se resta del ISR; si es mayor, el ISR queda en 0 (no se entrega en efectivo).
//  - UMA 2026: $117.31 diaria, $3,566.22 mensual, desde el 1/02/2026 (INEGI, DOF 09/01/2026).
//  - IMSS (cuota del trabajador, Ley del Seguro Social): 0.25 % prestaciones en dinero (art. 107),
//    0.375 % gastos médicos de pensionados (art. 25), 0.625 % invalidez y vida (art. 147),
//    1.125 % cesantía y vejez (art. 168) y 0.40 % del excedente de 3 UMA (art. 106 y 19 transitorio).
//    Tope: 25 UMA (art. 28). Si ganas el salario mínimo, tu parte la paga el patrón (art. 36).
//  - Salario mínimo 2026: $315.04 general y $440.87 frontera norte (CONASAMI, DOF 09/12/2025).
//  - Salario base de cotización: sueldo diario × 1.0493 (aguinaldo de 15 días y 12 días de vacaciones con
//    prima de 25 %, lo mínimo de ley en el primer año: (365 + 15 + 3) / 365).
// Sin imports de valor al inicio para poder probar las cuentas con node (test/sueldo.test.ts).

import type { Env } from "./env";

export const MX_SUELDO = {
  periodo: "febrero a diciembre de 2026",
  // [límite inferior, cuota fija, % sobre el excedente]
  tarifa: [
    [0.01, 0, 1.92], [844.6, 16.22, 6.4], [7168.52, 420.95, 10.88], [12598.03, 1011.68, 16],
    [14644.65, 1339.14, 17.92], [17533.65, 1856.84, 21.36], [35362.84, 5665.16, 23.52],
    [55736.69, 10457.09, 30], [106410.51, 25659.23, 32], [141880.67, 37009.69, 34], [425642, 133488.54, 35],
  ] as [number, number, number][],
  subsidioPct: 15.02,
  subsidioTope: 11492.66,
  umaDiaria: 117.31,
  umaMensual: 3566.22,
  dias: 30.4,
  integracion: 383 / 365,
  imssPct: 0.25 + 0.375 + 0.625 + 1.125, // 2.375 % sobre el salario base de cotización
  imssExcPct: 0.4, // sobre lo que pase de 3 UMA
  minimo: { general: 315.04, frontera: 440.87 },
};

const r2 = (n: number) => Math.round(n * 100) / 100;

/** ISR del mes con la tarifa del art. 96 (antes del subsidio). */
export function isrMensual(bruto: number): number {
  if (!(bruto > 0)) return 0;
  const t = MX_SUELDO.tarifa;
  let i = t.length - 1;
  while (i > 0 && bruto < t[i][0]) i--;
  const [li, cuota, pct] = t[i];
  return r2(cuota + (bruto - li) * pct / 100);
}

export interface SueldoMX { bruto: number; isr: number; subsidio: number; isrNeto: number; imss: number; neto: number; sbcDiario: number; minimo: boolean }

/** Sueldo neto mensual en México: bruto − ISR (ya con subsidio) − cuota IMSS del trabajador. */
export function sueldoNetoMX(bruto: number, zona: "general" | "frontera" = "general"): SueldoMX {
  const M = MX_SUELDO;
  bruto = Math.max(0, bruto || 0);
  const isr = isrMensual(bruto);
  const subsidio = bruto > 0 && bruto <= M.subsidioTope ? r2(M.umaMensual * M.subsidioPct / 100) : 0;
  const isrNeto = r2(Math.max(0, isr - subsidio));
  const diario = bruto / M.dias;
  const minimo = bruto > 0 && diario <= M.minimo[zona] + 0.005;
  const sbcDiario = r2(Math.min(diario * M.integracion, 25 * M.umaDiaria));
  const exc = Math.max(0, sbcDiario - 3 * M.umaDiaria);
  const imss = minimo || bruto === 0 ? 0 : r2((sbcDiario * M.imssPct / 100 + exc * M.imssExcPct / 100) * M.dias);
  return { bruto: r2(bruto), isr, subsidio: Math.min(subsidio, isr), isrNeto, imss, neto: r2(bruto - isrNeto - imss), sbcDiario, minimo };
}

/** Estilos de las calculadoras de sueldo neto (México y los demás países, src/sueldo-latam.ts). */
export const SN_CSS = `.sn{--bg:#140c08;--bg2:#1f140e;--bd:rgba(226,179,60,.2);--tx:#F5F1EA;--mu:#CFC6BA;--gd:#E2B33C;background:var(--bg);color:var(--tx);padding:28px 16px 48px}
.sn .in{max-width:860px;margin:0 auto} .sn a{color:var(--gd)}
.sn .crumbs{font-size:13px;color:var(--mu)} .sn .crumbs a{color:var(--mu)}
.sn .eyebrow{color:var(--gd);letter-spacing:.12em;text-transform:uppercase;font-size:12px;font-weight:700;margin:14px 0 4px}
.sn h1{font-family:Fraunces,serif;font-size:clamp(28px,5.5vw,46px);line-height:1.08;margin:.1em 0 .3em;color:var(--tx)}
.sn h2{font-family:Fraunces,serif;color:var(--tx);margin:28px 0 10px}
.sn .lead{color:var(--mu);font-size:17px}
.sn .grid{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));margin-top:18px}
.sn .card{background:var(--bg2);border:1px solid var(--bd);border-radius:16px;padding:18px;min-width:0}
.sn .k{margin:0;color:var(--mu);font-size:14px}
.sn label{display:block;font-size:14px;color:var(--mu);margin-top:10px}
.sn input,.sn select{width:100%;box-sizing:border-box;margin-top:4px;padding:10px 12px;font:600 18px Inter,system-ui,sans-serif;background:#0f0906;color:var(--tx);border:1px solid var(--bd);border-radius:10px}
.sn .v{margin:6px 0;font:700 clamp(28px,7vw,40px)/1.1 Fraunces,serif;color:var(--gd);overflow-wrap:anywhere}
.sn .src{margin:6px 0 0;font-size:13px;color:var(--mu)}
.sn table{width:100%;border-collapse:collapse;font-size:14px} .sn td{padding:7px 4px;border-bottom:1px solid var(--bd);vertical-align:top} .sn td+td{text-align:right}
.sn .tw{overflow-x:auto}
.sn .btn{display:inline-block;background:var(--gd);color:#2B1D16;font-weight:700;padding:12px 18px;border-radius:999px;text-decoration:none;margin-top:10px}
.sn .ad{margin:24px 0;min-height:90px;border:1px dashed var(--bd);border-radius:12px;display:flex;align-items:center;justify-content:center;color:var(--mu);font-size:12px;letter-spacing:.1em;text-transform:uppercase}
.sn details{background:var(--bg2);border:1px solid var(--bd);border-radius:12px;padding:12px 14px;margin:8px 0} .sn summary{cursor:pointer;font-weight:600}
.sn .pie{font-size:13px;color:var(--mu);margin-top:28px;border-top:1px solid var(--bd);padding-top:14px}
`;

const pesos = (n: number) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);
const h = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export async function sueldoPage(env: Env): Promise<Response> {
  const { faqDetails, faqLd } = await import("./faq");
  const [{ layout }, { selectorPaises }] = await Promise.all([import("./pages"), import("./sueldo-latam")]);
  const url = `${env.SITE_URL}/sueldo-neto`;
  const M = MX_SUELDO;
  const ej = sueldoNetoMX(15000);
  const faq: [string, string][] = [
    [`¿Por qué es aproximado?`, `Tu recibo puede incluir otros conceptos: vales, horas extra, Infonavit, Fonacot, caja de ahorro o un salario base de cotización distinto. Aquí usamos un sueldo fijo mensual y las prestaciones mínimas de ley del primer año (aguinaldo de 15 días y 12 días de vacaciones con prima de 25 %).`],
    [`¿Qué es el subsidio para el empleo?`, `Un apoyo del gobierno para quien gana poco: se descuenta del ISR. Desde 2024 no se paga en efectivo; si es mayor que tu ISR, el ISR queda en cero.`],
    [`¿Y en enero de 2027?`, `El SAT publica tablas nuevas cada año y la UMA cambia el 1 de febrero. Actualizaremos la calculadora cuando salgan los datos oficiales.`],
    ["¿Cuánto me queda si gano 15,000 pesos al mes?", `En 2026, con un sueldo bruto de $15,000 al mes te llegan aproximadamente ${pesos(ej.neto)}. Te retienen ${pesos(ej.isrNeto)} de ISR y ${pesos(ej.imss)} de IMSS.`],
    ["¿Cuánto es el salario mínimo en 2026?", `${pesos(M.minimo.general)} diarios en general y ${pesos(M.minimo.frontera)} en la Zona Libre de la Frontera Norte (CONASAMI, DOF 09/12/2025).`],
    ["¿Quién recibe el subsidio para el empleo en 2026?", `Quien gana hasta ${pesos(M.subsidioTope)} al mes. Equivale a ${pesos(r2(M.umaMensual * M.subsidioPct / 100))} y se resta del ISR (Decreto, DOF 31/12/2025).`],
    ["¿Cuánto me descuenta el IMSS?", "2.375 % de tu salario base de cotización, más 0.40 % de la parte que pase de 3 UMA, con tope de 25 UMA. Si ganas el salario mínimo, esa cuota la paga tu patrón."],
  ];
  const filas = M.tarifa.map(([li, c, p], i) => {
    const ls = i + 1 < M.tarifa.length ? pesos(r2(M.tarifa[i + 1][0] - 0.01)) : "En adelante";
    return `<tr><td>${pesos(li)}</td><td>${ls}</td><td>${pesos(c)}</td><td>${p.toFixed(2)} %</td></tr>`;
  }).join("");
  const body = `<main class="sn"><style>${SN_CSS}</style><div class="in">
<nav class="crumbs"><a href="/">Inicio</a> › <a href="/herramientas">Herramientas</a> › Sueldo neto</nav>
<p class="eyebrow">Calculadora gratis · México · ${h(M.periodo)}</p>
<h1>Calculadora de sueldo neto</h1>
<p class="lead">Escribe tu sueldo bruto del mes y mira cuánto te llega después del ISR (con el subsidio para el empleo) y de tu cuota del IMSS.</p>
<div class="grid">
<form class="card" id="snf" data-m='${h(JSON.stringify(M))}' onsubmit="return false">
${selectorPaises("/sueldo-neto")}
<label>Sueldo bruto mensual (MXN)<input id="bruto" type="number" inputmode="decimal" min="0" step="any" value="15000"></label>
<label>Zona del salario mínimo<select id="zona"><option value="general">Resto del país</option><option value="frontera">Zona Libre de la Frontera Norte</option></select></label>
${selectorPaises("/sueldo-neto") ? `<p class="src">¿Trabajas en otro país? Elige Colombia, Chile, Argentina o Perú arriba.</p>` : ""}
</form>
<div class="card" aria-live="polite">
<p class="k">Te llega al mes (aprox.)</p><p class="v" id="neto">${h(pesos(ej.neto))}</p>
<p class="k">ISR de la tabla: <b id="isr">${h(pesos(ej.isr))}</b></p>
<p class="k">Subsidio para el empleo: <b id="sub">−${h(pesos(ej.subsidio))}</b></p>
<p class="k">ISR que te retienen: <b id="isrn">${h(pesos(ej.isrNeto))}</b></p>
<p class="k">Tu cuota del IMSS: <b id="imss">${h(pesos(ej.imss))}</b></p>
<p class="src" id="nota"></p>
</div></div>
<div class="card" style="margin-top:18px"><p class="k">📲 Tu dinero, explicado cada mañana en Telegram</p>
<p style="margin:6px 0 0">Gratis: cambios de impuestos, salario mínimo, tasas y el dólar, en 1 minuto con el primer café.</p>
<a class="btn" data-link="TELEGRAM_FREE" data-s="sueldo" href="/go/canal?s=sueldo">Recibir los cambios de impuestos en Telegram</a></div>
<div class="ad" id="ad-sueldo-neto" aria-label="Publicidad">Publicidad</div>
<h2>Datos que usamos (México)</h2>
<div class="card">
<p class="k"><b>ISR:</b> tarifa mensual del artículo 96 de la Ley del ISR, Anexo 8 de la Resolución Miscelánea Fiscal 2026 (SAT, DOF 28/12/2025).</p>
<div class="tw"><table><tr><td><b>Desde</b></td><td><b>Hasta</b></td><td><b>Cuota fija</b></td><td><b>% sobre el excedente</b></td></tr>${filas}</table></div>
<p class="src"><b>Subsidio para el empleo:</b> ${M.subsidioPct} % de la UMA mensual = ${h(pesos(r2(M.umaMensual * M.subsidioPct / 100)))} si ganas hasta ${h(pesos(M.subsidioTope))} al mes (Decreto, DOF 31/12/2025). Se resta del ISR; si es mayor, el ISR queda en $0.</p>
<p class="src"><b>UMA 2026:</b> ${h(pesos(M.umaDiaria))} diaria y ${h(pesos(M.umaMensual))} mensual, vigente desde el 1/02/2026 (INEGI, DOF 09/01/2026).</p>
<p class="src"><b>IMSS, tu parte:</b> 2.375 % de tu salario base de cotización (prestaciones en dinero 0.25 %, pensionados 0.375 %, invalidez y vida 0.625 %, cesantía y vejez 1.125 %) más 0.40 % de lo que pase de 3 UMA. Tope de 25 UMA. Ley del Seguro Social, arts. 25, 28, 106, 107, 147 y 168 (última reforma DOF 15/01/2026).</p>
<p class="src"><b>Salario mínimo 2026:</b> ${h(pesos(M.minimo.general))} diarios en general y ${h(pesos(M.minimo.frontera))} en la frontera norte (CONASAMI, DOF 09/12/2025). Si ganas el mínimo, tu cuota del IMSS la paga tu patrón (art. 36 de la Ley del Seguro Social).</p>
</div>
<h2>Preguntas frecuentes</h2>
${faqDetails(faq)}
<p class="pie">Información con fines educativos. No es asesoría financiera ni fiscal. El resultado es una estimación; tu recibo de nómina puede variar. Cálculo mensual de ${h(M.periodo)}; en enero de 2026 el subsidio usó la UMA de 2025.</p>
</div></main>${faqLd(faq)}
<script>(function(){var F=document.getElementById("snf");if(!F)return;var M=JSON.parse(F.dataset.m);var $=function(i){return document.getElementById(i)};
function r2(n){return Math.round(n*100)/100}
function isr(b){if(!(b>0))return 0;var t=M.tarifa,i=t.length-1;while(i>0&&b<t[i][0])i--;return r2(t[i][1]+(b-t[i][0])*t[i][2]/100)}
function fm(n){return new Intl.NumberFormat("es-MX",{style:"currency",currency:"MXN"}).format(n)}
function calc(){var b=Math.max(0,parseFloat($("bruto").value)||0),z=$("zona").value,i=isr(b),s=b>0&&b<=M.subsidioTope?r2(M.umaMensual*M.subsidioPct/100):0,n=r2(Math.max(0,i-s)),d=b/M.dias,mn=b>0&&d<=M.minimo[z]+0.005,sbc=r2(Math.min(d*M.integracion,25*M.umaDiaria)),ex=Math.max(0,sbc-3*M.umaDiaria),im=mn||b===0?0:r2((sbc*M.imssPct/100+ex*M.imssExcPct/100)*M.dias);
$("neto").textContent=fm(r2(b-n-im));$("isr").textContent=fm(i);$("sub").textContent="−"+fm(Math.min(s,i));$("isrn").textContent=fm(n);$("imss").textContent=fm(im);
$("nota").textContent=mn?"Ganas el salario mínimo o menos: tu cuota del IMSS la paga tu patrón.":(s>0?"Ganas hasta "+fm(M.subsidioTope)+" al mes: te toca subsidio para el empleo.":"")}
F.addEventListener("input",calc);F.addEventListener("change",calc);calc()})();</script>`;
  const html = layout(env, {
    title: `Calculadora de sueldo neto México 2026 (ISR e IMSS) · ${env.BRAND}`,
    description: "Calcula tu sueldo neto mensual en México con la tabla de ISR 2026 del SAT, el subsidio para el empleo y tu cuota del IMSS. Gratis, con fuentes oficiales.",
    image: `${env.SITE_URL}/assets/og-home.jpg`, url, body,
  });
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
