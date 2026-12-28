// Calculadora #2 (12/12/2026, pedido de Fraga): "Dólar hoy" para Colombia, Argentina, Perú y Chile.
// México sigue en /dolar-hoy (src/seo.ts). Los datos son los mismos de /api/latam (src/latam.ts):
// solo fuentes oficiales; el dólar blue de Argentina va aparte y marcado como "no oficial".
// Este archivo no tiene imports al inicio para poder probar las cuentas con node (test/dolarpais.test.ts).

import type { Env } from "./env";

export interface PaisDolar {
  id: "CO" | "AR" | "PE" | "CL"; slug: string; path: string; nombre: string; moneda: string; unidad: string;
  queEs: string; // qué es el dato oficial, en una frase
}

export const PAISES_DOLAR: PaisDolar[] = [
  { id: "CO", slug: "dolar-co", path: "/dolar-hoy-colombia", nombre: "Colombia", moneda: "COP", unidad: "pesos colombianos",
    queEs: "La TRM (Tasa Representativa del Mercado) es el tipo de cambio oficial de Colombia. La calcula y certifica la Superintendencia Financiera con las operaciones de compra y venta de dólares del día hábil anterior." },
  { id: "AR", slug: "dolar-ar", path: "/dolar-hoy-argentina", nombre: "Argentina", moneda: "ARS", unidad: "pesos argentinos",
    queEs: "El dólar oficial es la cotización que publica el Banco Central de la República Argentina (BCRA). El dólar blue es el precio del mercado informal: no es oficial y lo mostramos solo como referencia." },
  { id: "PE", slug: "dolar-pe", path: "/dolar-hoy-peru", nombre: "Perú", moneda: "PEN", unidad: "soles",
    queEs: "Es el tipo de cambio interbancario promedio de venta (soles por dólar) que publica el Banco Central de Reserva del Perú (BCRP)." },
  { id: "CL", slug: "dolar-cl", path: "/dolar-hoy-chile", nombre: "Chile", moneda: "CLP", unidad: "pesos chilenos",
    queEs: "Es el dólar observado que publica el Banco Central de Chile cada día hábil, con las operaciones del día anterior." },
];

export const MONTOS_USD = [1, 5, 10, 20, 50, 100, 200, 500, 1000];

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Dólares → moneda local (2 decimales). */
export function aLocal(usd: number, tasa: number): number { return r2(usd * tasa); }
/** Moneda local → dólares (2 decimales). */
export function aDolares(local: number, tasa: number): number { return tasa > 0 ? r2(local / tasa) : 0; }
/** Cambio en % contra el dato anterior (2 decimales), o null si no hay dato anterior. */
export function cambioPct(valor: number, previo?: number): number | null {
  return previo && previo > 0 ? r2((valor / previo - 1) * 100) : null;
}
/** Brecha del dólar blue sobre el oficial en Argentina, en % (1 decimal). */
export function brecha(blue: number, oficial: number): number { return Math.round((blue / oficial - 1) * 1000) / 10; }

/** Línea del FIX oficial de Banxico para /dolar-hoy, que muestra el precio de mercado: así cuadra con /convertir. */
export function notaFix(fix: { valor: number; fecha: string } | null | undefined): string {
  if (!fix || !(fix.valor > 0) || !fix.fecha) return "";
  const v = fix.valor.toLocaleString("es-MX", { minimumFractionDigits: 4, maximumFractionDigits: 4 });
  return `Dato oficial: FIX de Banxico $${v} (${fecha(fix.fecha)}). Es el que usa el convertidor de monedas (/convertir). Arriba va el precio de mercado, que cambia durante el día, y con ese se hacen las cuentas de esta página.`;
}

/** Aviso cuando la brecha compara datos de días distintos (el BCRA no publica en fines de semana ni feriados). */
export function notaBrecha(fechaBlue: string, fechaOficial: string): string {
  const b = fechaBlue.slice(0, 10), o = fechaOficial.slice(0, 10);
  if (!b || !o || b === o) return "";
  return `Compara el blue del ${fecha(b)} con el último oficial publicado, del ${fecha(o)}.`;
}
/** Preguntas nuevas de cada país, con el mismo dato del día que muestra la página. */
export function faqPais(pd: PaisDolar, tasa: number, dec: number, d: { fecha: string }, blue?: { valor: number; fecha: string } | null): [string, string][] {
  const cien = `${num(100 * tasa, 2)} ${pd.unidad}`;
  if (pd.id === "CO") return [
    ["¿Cuántos pesos colombianos son 100 dólares hoy?", `Con la TRM de hoy, 100 dólares son ${cien}. En ventanilla te pagarán un poco menos por el margen.`],
    ["¿Cómo se calcula la TRM?", "La calcula y certifica la Superintendencia Financiera de Colombia con las compras y ventas de dólares del día hábil anterior."],
  ];
  if (pd.id === "AR") return [
    ["¿Cuántos pesos argentinos son 100 dólares hoy?", `Al dólar oficial del BCRA, 100 dólares son ${cien}.${blue ? ` Al blue (informal, solo de referencia) serían ${num(100 * blue.valor, 2)} ${pd.unidad}.` : ""}`],
    ["¿Qué es la brecha entre el dólar oficial y el blue?", blue ? `Es cuánto más caro está el blue que el oficial, en porcentaje. Hoy es de ${num(brecha(blue.valor, tasa), 1)}%, con el oficial del ${fecha(d.fecha)} y el blue del ${fecha(blue.fecha)}.` : ""],
  ];
  if (pd.id === "PE") return [
    ["¿Cuántos soles son 100 dólares hoy?", `Con el tipo de cambio del BCRP, 100 dólares son ${cien}. En una casa de cambio te pagarán un poco menos por el margen.`],
    ["¿Qué dato del dólar usan aquí?", "El tipo de cambio interbancario promedio de venta que publica el Banco Central de Reserva del Perú (BCRP)."],
  ];
  return [
    ["¿Cuántos pesos chilenos son 100 dólares hoy?", `Con el dólar observado de hoy, 100 dólares son ${cien}. En ventanilla te pagarán un poco menos por el margen.`],
    ["¿Cuándo cambia el dólar observado?", "El Banco Central de Chile lo publica cada día hábil, con las operaciones del día anterior. Esta página revisa el dato cada 30 minutos."],
  ];
}
/** Filas de la tabla de conversión: [dólares, moneda local]. */
export function tabla(tasa: number, montos = MONTOS_USD): [number, number][] { return montos.map((m) => [m, aLocal(m, tasa)]); }

export const paisDolarDePath = (p: string) => PAISES_DOLAR.find((x) => x.path === p);

const h = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const num = (n: number, d = 2) => n.toLocaleString("es-MX", { minimumFractionDigits: d, maximumFractionDigits: d });
const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const fecha = (f: string) => { const m = f.match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${+m[3]} ${MES[+m[2] - 1]} ${m[1]}` : f; };

function cambioHtml(c: number | null): string {
  if (c === null) return "";
  const cls = c > 0 ? "up" : c < 0 ? "dn" : "";
  return `<span class="chg ${cls}">${c > 0 ? "▲ +" : c < 0 ? "▼ −" : "= "}${num(Math.abs(c))}% <small>vs. dato anterior</small></span>`;
}

export async function dolarPaisPage(env: Env, ctx: ExecutionContext, pd: PaisDolar): Promise<Response> {
  const [{ datosLatam }, { layout }] = await Promise.all([import("./latam"), import("./pages")]);
  const data = await datosLatam(env, ctx).catch(() => null);
  const pais = data?.paises.find((x) => x.id === pd.id);
  const d = pais?.dolar, blue = pais?.blue;
  const tasa = d?.valor ?? 0;
  const dec = tasa < 100 ? 4 : 2;
  const url = `${env.SITE_URL}${pd.path}`;
  const tituloPrecio = d ? `$${num(tasa, dec)} ${pd.moneda}` : "";
  const title = `Dólar hoy en ${pd.nombre}${d ? `: ${tituloPrecio} (${fecha(d.fecha)})` : ""} · ${env.BRAND}`;
  const description = d
    ? `Precio oficial del dólar en ${pd.nombre}: 1 USD = ${tituloPrecio} al ${fecha(d.fecha)}, según ${d.fuente}. Convertidor de dólares a ${pd.unidad} y tabla de conversión.`
    : `Precio oficial del dólar en ${pd.nombre}, con su fuente y fecha. Convertidor de dólares a ${pd.unidad}.`;
  const otros = [{ path: "/dolar-hoy", nombre: "México" }, ...PAISES_DOLAR.filter((x) => x.id !== pd.id)]
    .map((x) => `<a href="${x.path}">Dólar en ${h(x.nombre)}</a>`).join("");
  const filas = d ? tabla(tasa).map(([u, l]) => `<tr><td>${num(u, 0)} USD</td><td><b>$${num(l)} ${pd.moneda}</b></td></tr>`).join("") : "";
  const blueHtml = blue && d ? `<div class="card blue">
      <p class="k">Dólar blue · referencia de mercado, <b>no oficial</b></p>
      <p class="v">$${num(blue.valor)} <small>${pd.moneda}</small></p>
      <p class="src">Fuente: <a href="${h(blue.url)}" rel="noopener" target="_blank">DolarApi</a> · ${h(fecha(blue.fecha))} · precio de venta</p>
      <p class="src">Brecha con el oficial: <b>${num(brecha(blue.valor, d.valor), 1)}%</b>${notaBrecha(blue.fecha, d.fecha) ? `<br><small>${h(notaBrecha(blue.fecha, d.fecha))}</small>` : ""}</p>
    </div>` : "";
  const faq: [string, string][] = d ? [
    [`¿A cuánto está el dólar hoy en ${pd.nombre}?`, `El dato oficial más reciente es 1 dólar = ${num(tasa, dec)} ${pd.unidad} (${d.fuente}, ${fecha(d.fecha)}).`],
    [`¿Qué es este precio del dólar?`, pd.queEs],
    [`¿Por qué mi banco o casa de cambio cobra otro precio?`, "Bancos y casas de cambio agregan un margen sobre el dato oficial para cubrir sus costos y ganar. Por eso compran un poco más barato y venden un poco más caro."],
    ...faqPais(pd, tasa, dec, d, blue),
  ].filter(([, a]) => a) as [string, string][] : [];

  const body = `<main class="dp">
<style>
.dp{--bg:#140c08;--bg2:#1f140e;--bd:rgba(226,179,60,.2);--tx:#F5F1EA;--mu:#CFC6BA;--gd:#E2B33C;--up:#5AD78C;--dn:#FF7A6B;background:var(--bg);color:var(--tx);padding:28px 16px 48px}
.dp .in{max-width:880px;margin:0 auto}
.dp a{color:var(--gd)}
.dp .crumbs{font-size:13px;color:var(--mu)} .dp .crumbs a{color:var(--mu)}
.dp .eyebrow{color:var(--gd);letter-spacing:.12em;text-transform:uppercase;font-size:12px;font-weight:700;margin:14px 0 4px}
.dp h1{font-family:Fraunces,serif;font-size:clamp(28px,5.5vw,46px);line-height:1.08;margin:.1em 0 .3em;color:var(--tx)}
.dp h2{font-family:Fraunces,serif;color:var(--tx);margin:28px 0 10px}
.dp .lead{color:var(--mu);font-size:17px}
.dp .grid{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));margin-top:18px}
.dp .card{background:var(--bg2);border:1px solid var(--bd);border-radius:16px;padding:18px;min-width:0}
.dp .k{margin:0;color:var(--mu);font-size:14px}
.dp .v{margin:6px 0;font:700 clamp(32px,7vw,44px)/1.1 "JetBrains Mono",ui-monospace,monospace;color:var(--gd)}
.dp .v small{font-size:16px;color:var(--mu)}
.dp .src{margin:4px 0 0;font-size:13px;color:var(--mu)}
.dp .chg{display:inline-block;margin-top:6px;font-weight:700} .dp .chg small{font-weight:400;color:var(--mu)}
.dp .up{color:var(--up)} .dp .dn{color:var(--dn)}
.dp label{display:block;font-size:14px;color:var(--mu);margin-top:8px}
.dp input{width:100%;box-sizing:border-box;margin-top:4px;padding:10px 12px;font:600 20px "JetBrains Mono",ui-monospace,monospace;background:#0f0906;color:var(--tx);border:1px solid var(--bd);border-radius:10px}
.dp input:focus{outline:2px solid var(--gd);outline-offset:1px}
.dp table{width:100%;border-collapse:collapse;font-size:16px} .dp td{padding:8px 4px;border-bottom:1px solid var(--bd)} .dp td+td{text-align:right}
.dp .btn{display:inline-block;background:var(--gd);color:#2B1D16;font-weight:700;padding:12px 18px;border-radius:999px;text-decoration:none;margin-top:10px;cursor:pointer}
.dp .otros{display:flex;flex-wrap:wrap;gap:8px} .dp .otros a{border:1px solid var(--bd);border-radius:999px;padding:6px 12px;text-decoration:none;font-size:14px}
.dp .ad{margin:24px 0;min-height:90px;border:1px dashed var(--bd);border-radius:12px;display:flex;align-items:center;justify-content:center;color:var(--mu);font-size:12px;letter-spacing:.1em;text-transform:uppercase}
.dp details{background:var(--bg2);border:1px solid var(--bd);border-radius:12px;padding:12px 14px;margin:8px 0} .dp summary{cursor:pointer;font-weight:600}
.dp .pie{font-size:13px;color:var(--mu);margin-top:28px;border-top:1px solid var(--bd);padding-top:14px}
</style>
<div class="in">
<nav class="crumbs"><a href="/">Inicio</a> › <a href="/herramientas">Calculadoras</a> › <span>Dólar hoy en ${h(pd.nombre)}</span></nav>
<p class="eyebrow">Calculadora · dato oficial</p>
<h1>Dólar hoy en ${h(pd.nombre)}</h1>
<p class="lead">${h(pd.queEs)}</p>
${d ? `<div class="grid">
  <div class="card">
    <p class="k">Dólar oficial${pd.id === "AR" ? " (BCRA)" : ""}</p>
    <p class="v">$${num(tasa, dec)} <small>${pd.moneda}</small></p>
    <p class="src">Fuente: <a href="${h(d.url)}" rel="noopener" target="_blank">${h(d.fuente)}</a> · ${h(fecha(d.fecha))}</p>
    ${cambioHtml(cambioPct(d.valor, d.previo))}
  </div>
  ${blueHtml}
  <div class="card" id="conv" data-tasa="${tasa}">
    <p class="k">Convertidor con el dato oficial</p>
    <label>Dólares (USD)<input id="usd" type="number" inputmode="decimal" min="0" step="any" value="100"></label>
    <label>${h(pd.unidad[0].toUpperCase() + pd.unidad.slice(1))} (${pd.moneda})<input id="loc" type="number" inputmode="decimal" min="0" step="any" value="${aLocal(100, tasa)}"></label>
  </div>
</div>` : `<div class="card"><p>No pudimos leer el dato oficial en este momento. Vuelve a intentarlo en unos minutos.</p></div>`}

<div class="ad" id="ad-${pd.slug}" aria-label="Publicidad">Publicidad</div>

${filas ? `<h2>Tabla de conversión</h2><div class="card"><table><tbody>${filas}</tbody></table>
<p class="src">Con el dato oficial del ${h(fecha(d!.fecha))}. En ventanilla el precio puede ser distinto.</p></div>` : ""}

<div class="card" style="margin-top:20px">
  <p class="k">Telegram gratis</p>
  <p style="margin:6px 0 0;color:var(--tx)">Recibe en Telegram, explicadas en 1 minuto, las noticias que mueven el dólar en Latinoamérica.</p>
  <a class="btn" data-link="TELEGRAM_FREE" data-s="dolarpais" href="/go/canal?s=dolarpais">Unirme al canal de Telegram</a>
</div>

${faq.length ? `<h2>Preguntas frecuentes</h2>${faq.map(([q, a]) => `<details><summary>${h(q)}</summary><p>${h(a)}</p></details>`).join("")}` : ""}

<h2>El dólar en otros países</h2>
<div class="otros">${otros}<a href="/herramientas">Todas las calculadoras</a></div>

<p class="pie">Información con fines educativos. No es asesoría financiera ni fiscal. Cada dato muestra su fuente oficial y su fecha; se actualiza cada 30 minutos.</p>
</div>
</main>
<script>(function(){var c=document.getElementById("conv");if(!c)return;var t=parseFloat(c.dataset.tasa),u=document.getElementById("usd"),l=document.getElementById("loc");
function r(n){return Math.round(n*100)/100}
u.addEventListener("input",function(){var v=parseFloat(u.value);l.value=isFinite(v)?r(v*t):""});
l.addEventListener("input",function(){var v=parseFloat(l.value);u.value=isFinite(v)&&t>0?r(v/t):""});})();</script>
${faq.length ? `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) }).replace(/</g, "\\u003c")}</script>` : ""}`;

  return new Response(layout(env, { title, description, image: `${env.SITE_URL}/assets/cat-divisas.jpg`, url, body }), {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" },
  });
}
