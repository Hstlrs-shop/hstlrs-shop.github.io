// Calculadora de interés compuesto (#4 de la lista, 17/12/2026). Igual en todos los países: lleva selector de moneda
// (México, Colombia, Argentina, Perú y Chile). Como referencia muestra la tasa del banco central y la inflación
// de cada país, con su fuente oficial y fecha (datos de /api/latam). La persona puede escribir su propia tasa.
// Convención: tasa anual efectiva, con aportaciones y capitalización mensual. Las cuentas se repiten en el navegador (MATH_JS).
// Sin imports de valor al inicio para poder probar las cuentas con node (test/interes.test.ts).

import type { Env } from "./env";

export interface Moneda { id: string; pais: string; code: string; locale: string }
export const MONEDAS_IC: Moneda[] = [
  { id: "mx", pais: "México", code: "MXN", locale: "es-MX" },
  { id: "co", pais: "Colombia", code: "COP", locale: "es-CO" },
  { id: "ar", pais: "Argentina", code: "ARS", locale: "es-AR" },
  { id: "pe", pais: "Perú", code: "PEN", locale: "es-PE" },
  { id: "cl", pais: "Chile", code: "CLP", locale: "es-CL" },
];

export interface ResultadoIC { final: number; aportado: number; intereses: number }

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Valor final con un monto inicial, una aportación mensual, una tasa anual efectiva (%) y un plazo en años. */
export function interesCompuesto(inicial: number, mensual: number, anualPct: number, anios: number): ResultadoIC {
  const n = Math.max(0, Math.round(anios * 12));
  const i = Math.pow(1 + anualPct / 100, 1 / 12) - 1;
  const final = i === 0 ? inicial + mensual * n : inicial * Math.pow(1 + i, n) + mensual * (Math.pow(1 + i, n) - 1) / i;
  const aportado = inicial + mensual * n;
  return { final: r2(final), aportado: r2(aportado), intereses: r2(final - aportado) };
}

/** El mismo monto en dinero de hoy, descontando una inflación anual (%) durante el plazo. */
export function enDineroDeHoy(monto: number, inflacionPct: number, anios: number): number {
  return r2(monto / Math.pow(1 + inflacionPct / 100, anios));
}

/** Monto con la moneda del país (sin decimales en COP y CLP). */
export function dinero(n: number, m: Moneda): string {
  const dec = m.code === "COP" || m.code === "CLP" ? 0 : 2;
  return new Intl.NumberFormat(m.locale, { style: "currency", currency: m.code, minimumFractionDigits: dec, maximumFractionDigits: dec }).format(n);
}

const MATH_JS = `function ic(a,m,r,y){var n=Math.max(0,Math.round(y*12)),i=Math.pow(1+r/100,1/12)-1;var f=i===0?a+m*n:a*Math.pow(1+i,n)+m*(Math.pow(1+i,n)-1)/i;var p=a+m*n;return{f:f,p:p,g:f-p}}`;

const h = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const pct = (n: number) => n.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export async function interesPage(env: Env, ctx: ExecutionContext): Promise<Response> {
  const { faqDetails, faqLd } = await import("./faq");
  const [{ datosLatam }, { layout }] = await Promise.all([import("./latam"), import("./pages")]);
  const data = await datosLatam(env, ctx).catch(() => null);
  const url = `${env.SITE_URL}/interes-compuesto`;
  // Referencias por país: solo las que trae la fuente oficial (si falta una, ese país sale sin tasa de referencia)
  const ref = MONEDAS_IC.map((m) => {
    const p = data?.paises.find((x) => x.id.toLowerCase() === m.id);
    return { ...m, tasa: p?.tasa ?? null, inflacion: p?.inflacion ?? null };
  });
  const filas = ref.map((r) => `<tr><td>${h(r.pais)} (${r.code})</td><td>${r.tasa ? `${pct(r.tasa.valor)} %<br><small>${h(r.tasa.fuente)}, ${h(r.tasa.fecha)}</small>` : "Aún sin fuente automática: escribe tu tasa"}</td><td>${r.inflacion ? `${pct(r.inflacion.valor)} %<br><small>${h(r.inflacion.fuente)}, ${h(r.inflacion.fecha)}</small>` : "Aún sin fuente automática: escribe tu tasa"}</td></tr>`).join("");
  const opciones = ref.map((r) => `<option value="${r.id}">${h(r.pais)} · ${r.code}</option>`).join("");
  const datos = JSON.stringify(Object.fromEntries(ref.map((r) => [r.id, { c: r.code, l: r.locale, t: r.tasa?.valor ?? null, tf: r.tasa ? `${r.tasa.fuente}, ${r.tasa.fecha}` : "", i: r.inflacion?.valor ?? null, f: r.inflacion ? `${r.inflacion.fuente}, ${r.inflacion.fecha}` : "" }])));
  const ej = interesCompuesto(10000, 1000, 10, 10);
  const mx = MONEDAS_IC[0];
  const mxRef = ref[0];
  const ejMx = mxRef.tasa ? interesCompuesto(10000, 1000, mxRef.tasa.valor, 10) : null;
  const faq: [string, string][] = [
    [`¿Qué es el interés compuesto?`, `Es ganar intereses sobre tus intereses: lo que ganas cada mes se suma a tu dinero y el mes siguiente también genera intereses. Por eso el plazo pesa tanto.`],
    [`¿Cómo se calcula aquí?`, `La tasa es anual efectiva. Tu ahorro y los intereses se suman cada mes, al final de cada mes. No incluye comisiones ni impuestos.`],
    [`¿Qué tasa pongo?`, `La que te ofrece tu banco o inversión. Al elegir tu país ponemos la tasa del banco central como punto de partida, pero puedes cambiarla.`],
    ["¿Cuánto tendré si ahorro 1,000 pesos al mes durante 10 años?", ejMx && mxRef.tasa ? `Con $10,000 de inicio, $1,000 al mes y la tasa de ${mxRef.tasa.fuente} de ${pct(mxRef.tasa.valor)} % (${mxRef.tasa.fecha}), en 10 años tendrías ${dinero(ejMx.final, mx)}. Tú pusiste ${dinero(ejMx.aportado, mx)} y ${dinero(ejMx.intereses, mx)} son intereses.${mxRef.inflacion ? ` Descontando una inflación de ${pct(mxRef.inflacion.valor)} % al año (${mxRef.inflacion.fuente}, ${mxRef.inflacion.fecha}), equivale a ${dinero(enDineroDeHoy(ejMx.final, mxRef.inflacion.valor, 10), mx)} de hoy.` : ""}` : ""],
    ["¿Qué tasa pongo si no sé cuánto paga mi banco?", "La página parte de la tasa del banco central de tu país, pero es solo una referencia. Lo que te paga una cuenta o inversión puede ser mayor o menor."],
    ["¿Incluye impuestos y comisiones?", "No. Los resultados son estimaciones sin comisiones ni impuestos."],
  ].filter(([, a]) => a) as [string, string][];

  const body = `<main class="ic"><style>
.ic{--bg:#140c08;--bg2:#1f140e;--bd:rgba(226,179,60,.2);--tx:#F5F1EA;--mu:#CFC6BA;--gd:#E2B33C;background:var(--bg);color:var(--tx);padding:28px 16px 48px}
.ic .in{max-width:860px;margin:0 auto} .ic a{color:var(--gd)}
.ic .crumbs{font-size:13px;color:var(--mu)} .ic .crumbs a{color:var(--mu)}
.ic .eyebrow{color:var(--gd);letter-spacing:.12em;text-transform:uppercase;font-size:12px;font-weight:700;margin:14px 0 4px}
.ic h1{font-family:Fraunces,serif;font-size:clamp(28px,5.5vw,46px);line-height:1.08;margin:.1em 0 .3em;color:var(--tx)}
.ic h2{font-family:Fraunces,serif;color:var(--tx);margin:28px 0 10px}
.ic .lead{color:var(--mu);font-size:17px}
.ic .grid{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));margin-top:18px}
.ic .card{background:var(--bg2);border:1px solid var(--bd);border-radius:16px;padding:18px;min-width:0}
.ic .k{margin:0;color:var(--mu);font-size:14px}
.ic label{display:block;font-size:14px;color:var(--mu);margin-top:10px}
.ic input,.ic select{width:100%;box-sizing:border-box;margin-top:4px;padding:10px 12px;font:600 18px Inter,system-ui,sans-serif;background:#0f0906;color:var(--tx);border:1px solid var(--bd);border-radius:10px}
.ic .v{margin:6px 0;font:700 clamp(28px,7vw,40px)/1.1 Fraunces,serif;color:var(--gd);overflow-wrap:anywhere}
.ic .src{margin:6px 0 0;font-size:13px;color:var(--mu)}
.ic table{width:100%;border-collapse:collapse;font-size:15px} .ic td{padding:8px 4px;border-bottom:1px solid var(--bd);vertical-align:top} .ic td+td{text-align:right} .ic td small{color:var(--mu)}
.ic .btn{display:inline-block;background:var(--gd);color:#2B1D16;font-weight:700;padding:12px 18px;border-radius:999px;text-decoration:none;margin-top:10px}
.ic .ad{margin:24px 0;min-height:90px;border:1px dashed var(--bd);border-radius:12px;display:flex;align-items:center;justify-content:center;color:var(--mu);font-size:12px;letter-spacing:.1em;text-transform:uppercase}
.ic details{background:var(--bg2);border:1px solid var(--bd);border-radius:12px;padding:12px 14px;margin:8px 0} .ic summary{cursor:pointer;font-weight:600}
.ic .pie{font-size:13px;color:var(--mu);margin-top:28px;border-top:1px solid var(--bd);padding-top:14px}
</style><div class="in">
<nav class="crumbs"><a href="/">Inicio</a> › <a href="/herramientas">Herramientas</a> › Interés compuesto</nav>
<p class="eyebrow">Calculadora gratis · Latinoamérica</p>
<h1>Calculadora de interés compuesto</h1>
<p class="lead">Cuánto crece tu dinero si lo dejas trabajar: pon lo que tienes hoy, lo que puedes ahorrar cada mes, la tasa y el plazo. Elige tu país para verlo en tu moneda.</p>
<div class="grid">
<form class="card" id="icf" data-d='${h(datos)}' onsubmit="return false">
<label>País y moneda<select id="pais">${opciones}</select></label>
<label>Monto inicial<input id="ini" type="number" inputmode="decimal" min="0" step="any" value="10000"></label>
<label>Ahorro cada mes<input id="men" type="number" inputmode="decimal" min="0" step="any" value="1000"></label>
<label>Tasa anual (%)<input id="tasa" type="number" inputmode="decimal" step="any" value="10"></label>
<label>Plazo (años)<input id="anios" type="number" inputmode="numeric" min="1" max="60" step="1" value="10"></label>
<p class="src" id="reft"></p>
</form>
<div class="card" aria-live="polite">
<p class="k">Tendrías al final</p><p class="v" id="fin">${h(dinero(ej.final, mx))}</p>
<p class="k">Lo que tú pusiste: <b id="apo">${h(dinero(ej.aportado, mx))}</b></p>
<p class="k">Lo que ganaste con intereses: <b id="gan">${h(dinero(ej.intereses, mx))}</b></p>
<p class="k" style="margin-top:12px">En dinero de hoy (descontando la inflación): <b id="hoy">—</b></p>
<p class="src" id="reff"></p>
</div></div>
<div class="card" style="margin-top:18px"><p class="k">📲 Tasas, dólar y noticias del día en tu Telegram</p>
<p style="margin:6px 0 0">Gratis, cada mañana: cuánto pagan CETES y los bancos, y las noticias que mueven las tasas, explicadas en 1 minuto.</p>
<a class="btn" data-link="TELEGRAM_FREE" data-s="interes" href="/go/canal?s=interes">Recibir las tasas del día en Telegram</a></div>
<div class="ad" id="ad-interes-compuesto" aria-label="Publicidad">Publicidad</div>
<h2>Tasas de referencia por país</h2>
<div class="card"><table><tr><td><b>País</b></td><td><b>Tasa del banco central</b></td><td><b>Inflación anual</b></td></tr>${filas}</table>
<p class="src">La tasa del banco central es una referencia: lo que te paga una cuenta o inversión puede ser mayor o menor. Datos oficiales, se actualizan cada 30 minutos.</p></div>
<h2>Preguntas frecuentes</h2>
${faqDetails(faq)}
<p class="pie">Información con fines educativos. No es asesoría financiera ni fiscal. Los resultados son estimaciones; no incluyen comisiones ni impuestos. Revisa siempre las condiciones de tu banco o institución.</p>
</div></main>${faqLd(faq)}
<script>(function(){var F=document.getElementById("icf");if(!F)return;var D=JSON.parse(F.dataset.d);${MATH_JS}
var $=function(i){return document.getElementById(i)};
function fm(n,d){var dec=(d.c==="COP"||d.c==="CLP")?0:2;try{return new Intl.NumberFormat(d.l,{style:"currency",currency:d.c,minimumFractionDigits:dec,maximumFractionDigits:dec}).format(n)}catch(e){return n.toFixed(dec)+" "+d.c}}
function pais(){var d=D[$("pais").value];if(d.t!==null)$("tasa").value=d.t;$("reft").textContent=d.t!==null?"Tasa de partida: banco central ("+d.tf+"). Cámbiala por la de tu banco.":"Hoy no hay tasa oficial de referencia para este país; escribe la tuya.";calc()}
function calc(){var d=D[$("pais").value],y=parseFloat($("anios").value)||0,r=ic(parseFloat($("ini").value)||0,parseFloat($("men").value)||0,parseFloat($("tasa").value)||0,y);
$("fin").textContent=fm(r.f,d);$("apo").textContent=fm(r.p,d);$("gan").textContent=fm(r.g,d);
if(d.i!==null){$("hoy").textContent=fm(r.f/Math.pow(1+d.i/100,y),d);$("reff").textContent="Suponiendo que la inflación sigue en "+d.i+" % al año ("+d.f+")."}else{$("hoy").textContent="—";$("reff").textContent="Sin dato oficial de inflación hoy."}}
$("pais").addEventListener("change",pais);F.addEventListener("input",function(e){if(e.target.id!=="pais")calc()});pais()})();</script>`;

  const html = layout(env, {
    title: `Calculadora de interés compuesto en pesos, soles y más · ${env.BRAND}`,
    description: "Calcula cuánto crece tu ahorro con interés compuesto en México, Colombia, Argentina, Perú y Chile, con la tasa del banco central y la inflación oficial de cada país.",
    image: `${env.SITE_URL}/assets/og-home.jpg`, url, body,
  });
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" } });
}
