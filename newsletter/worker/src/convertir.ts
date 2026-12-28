// Calculadora #3 (13/12/2026): convertidor de monedas de Latinoamérica.
// /convertir (elige cualquier par) y 30 páginas fijas /convertir-mxn-a-cop, etc. (6 monedas × 5 destinos).
// Datos: los mismos tipos de cambio oficiales de /api/latam (datosLatam en latam.ts, caché 30 min):
// Banxico (FIX), Superfinanciera (TRM), BCRA (oficial), BCRP (interbancario venta) y Banco Central de Chile (observado).
// Entre dos monedas que no son el dólar, el tipo de cambio es "cruzado": se calcula con el valor oficial de cada una frente al dólar.
// Este archivo no tiene imports al inicio para poder probar las cuentas con node (test/convertir.test.ts).

import type { Env } from "./env";

export interface Moneda { code: string; pais: string; id: string; nombre: string; plural: string; simbolo: string; dolarPath?: string }

// Orden de prioridad de Fraga: México, Colombia, Argentina, Perú, Chile.
export const MONEDAS: Moneda[] = [
  { code: "USD", pais: "Estados Unidos", id: "US", nombre: "dólar", plural: "dólares", simbolo: "US$" },
  { code: "MXN", pais: "México", id: "MX", nombre: "peso mexicano", plural: "pesos mexicanos", simbolo: "$", dolarPath: "/dolar-hoy" },
  { code: "COP", pais: "Colombia", id: "CO", nombre: "peso colombiano", plural: "pesos colombianos", simbolo: "$", dolarPath: "/dolar-hoy-colombia" },
  { code: "ARS", pais: "Argentina", id: "AR", nombre: "peso argentino", plural: "pesos argentinos", simbolo: "$", dolarPath: "/dolar-hoy-argentina" },
  { code: "PEN", pais: "Perú", id: "PE", nombre: "sol", plural: "soles", simbolo: "S/", dolarPath: "/dolar-hoy-peru" },
  { code: "CLP", pais: "Chile", id: "CL", nombre: "peso chileno", plural: "pesos chilenos", simbolo: "$", dolarPath: "/dolar-hoy-chile" },
];

export interface Par { de: Moneda; a: Moneda; path: string }
export const parPath = (de: string, a: string) => `/convertir-${de.toLowerCase()}-a-${a.toLowerCase()}`;
export const PARES: Par[] = MONEDAS.flatMap((de) => MONEDAS.filter((a) => a !== de).map((a) => ({ de, a, path: parPath(de.code, a.code) })));
export const parDePath = (p: string) => PARES.find((x) => x.path === p);

const r2 = (n: number) => Math.round(n * 100) / 100;
/** Unidades de B por 1 unidad de A, con los valores oficiales "moneda local por 1 dólar" (el dólar vale 1). */
export function tasaCruzada(porDolarA: number, porDolarB: number): number { return porDolarA > 0 ? porDolarB / porDolarA : 0; }
/** Convierte un monto de A a B (2 decimales). */
export function convertir(monto: number, porDolarA: number, porDolarB: number): number { return r2(monto * tasaCruzada(porDolarA, porDolarB)); }
/** Montos para la tabla: escalones que tengan sentido para el tamaño de la moneda de origen. */
export function montosTabla(porDolarA: number): number[] {
  const base = porDolarA >= 500 ? 1000 : porDolarA >= 5 ? 10 : 1;
  return [1, 5, 10, 20, 50, 100, 500, 1000].map((m) => m * base);
}
/** Decimales para mostrar una tasa: más decimales si es muy chica. */
export function decimales(t: number): number { return t >= 100 ? 2 : t >= 1 ? 4 : t >= 0.01 ? 4 : 6; }

const h = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const num = (n: number, d = 2) => n.toLocaleString("es-MX", { minimumFractionDigits: d, maximumFractionDigits: d });
const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const fecha = (f: string) => { const m = f.match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${+m[3]} ${MES[+m[2] - 1]} ${m[1]}` : f; };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

interface Oficial { valor: number; fecha: string; fuente: string; url: string }
async function oficiales(env: Env, ctx: ExecutionContext): Promise<Record<string, Oficial>> {
  const { datosLatam } = await import("./latam");
  const data = await datosLatam(env, ctx).catch(() => null);
  const out: Record<string, Oficial> = { USD: { valor: 1, fecha: "", fuente: "", url: "" } };
  for (const m of MONEDAS) {
    const d = data?.paises.find((p: any) => p.id === m.id)?.dolar;
    if (d && d.valor > 0) out[m.code] = { valor: d.valor, fecha: d.fecha, fuente: d.fuente, url: d.url };
  }
  return out;
}

const CSS = `<style>
.cv{--bg2:var(--paper);--bd:var(--line);--tx:var(--ink);--mu:var(--muted);--gd:var(--accent);color:var(--tx);padding:30px 16px 48px}
.cv .in{max-width:1040px;margin:0 auto}
.cv a{color:var(--gd)}
.cv .crumbs{font-size:13px;color:var(--mu)} .cv .crumbs a{color:var(--mu)}
.cv .eyebrow{color:var(--gd);letter-spacing:.12em;text-transform:uppercase;font-size:12px;font-weight:700;margin:14px 0 4px}
.cv h1{font-family:var(--sans);font-size:clamp(30px,4.5vw,52px);line-height:1.1;margin:.1em 0 .3em;color:var(--tx)}
.cv h2{font-family:var(--sans);color:var(--tx);margin:28px 0 10px}
.cv .grid{display:grid;gap:20px;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));margin-top:26px}
.cv .card{background:var(--glass);border:1px solid var(--bd);border-radius:var(--radius);padding:clamp(18px,2.4vw,28px);min-width:0}
.cv .card p{display:block;-webkit-line-clamp:unset;overflow:visible}
.cv .k{margin:0;color:var(--mu);font-size:14px}
.cv .v{margin:10px 0 0;letter-spacing:-.04em;font:500 clamp(28px,5.5vw,44px)/1.15 var(--sans);color:var(--gd);overflow-wrap:anywhere}
.cv .v small{font-size:15px;color:var(--mu)}
.cv .src{margin:4px 0 0;font-size:13px;color:var(--mu)}
.cv label{display:block;font-size:14px;color:var(--mu);margin-top:8px}
.cv input,.cv select{width:100%;box-sizing:border-box;margin-top:4px;padding:12px 14px;font:600 19px var(--mono);background:#080a0c;color:var(--tx);border:1px solid #d4e6ff36;border-radius:8px}
.cv select{font:600 16px Inter,sans-serif}
.cv input:focus,.cv select:focus{outline:2px solid var(--gd);outline-offset:1px}
.cv table{width:100%;border-collapse:collapse;font-size:16px} .cv td{padding:8px 4px;border-bottom:1px solid var(--bd)} .cv td+td{text-align:right}
.cv .btn{display:inline-block;background:var(--gd);color:var(--accent-ink);font-weight:700;padding:12px 18px;border-radius:8px;text-decoration:none;margin-top:10px;cursor:pointer;border:0}
.cv .otros{display:flex;flex-wrap:wrap;gap:8px} .cv .otros a{border:1px solid var(--bd);border-radius:8px;padding:6px 12px;text-decoration:none;font-size:14px}
.cv .ad{margin:24px 0;min-height:90px;border:1px dashed var(--bd);border-radius:8px;display:flex;align-items:center;justify-content:center;color:var(--mu);font-size:12px;letter-spacing:.1em;text-transform:uppercase}
.cv details{background:var(--bg2);border:1px solid var(--bd);border-radius:8px;padding:12px 14px;margin:8px 0} .cv summary{cursor:pointer;font-weight:600}
.cv .pie{font-size:13px;color:var(--mu);margin-top:28px;border-top:1px solid var(--bd);padding-top:14px}

.cv #cvf{background:radial-gradient(ellipse at 12% 0,#1f8b9729,transparent 68%),var(--glass);border-color:#52e8ff50}
.cv #cvf .k,.cv .grid .card>.k{font-weight:600;font-size:18px;color:var(--tx);letter-spacing:-.025em;margin-bottom:12px}
.cv #cvf label{margin-top:12px}
.cv #swap{margin-top:18px;background:#1b1825;color:#d0bdff;border:1px solid #b098ff63}
.cv #swap:hover{border-color:var(--gd);background:#101c1e;color:var(--gd)}
.cv #res{border-top:1px solid var(--line);padding-top:16px;margin-top:20px}
.cv .grid .card:not(#cvf) .src{font-size:15px;padding:14px 0;line-height:1.7;border-top:1px solid var(--line)}
.cv .src a{text-underline-offset:4px;text-decoration-color:#58edff65}
.cv .otros a:hover{background:#58edff14}
.cv td+td{font-variant-numeric:tabular-nums;color:var(--gd)}
.cv .btn{max-width:100%;white-space:normal}
@media(max-width:520px){
 .cv{padding-top:14px}
 .cv .grid{margin-top:16px;gap:14px}
 .cv .eyebrow{margin-top:6px}
 .cv #cvf label{margin-top:7px;line-height:1.4}
 .cv #cvf label:has(input){display:grid;grid-template-columns:3.25rem minmax(0,1fr);align-items:center}
 .cv #cvf :is(input,select){min-height:46px;margin:0;padding:10px}
 .cv #cvf select{margin-top:2px;font-size:clamp(14px,4vw,16px)}
 .cv #cvf .k{margin-bottom:6px}
 .cv #swap{margin-top:14px}
 .cv #res{margin-top:14px;padding-top:12px}
}
</style>`;

const PIE = `<p class="pie">Información con fines educativos. No es asesoría financiera ni fiscal. Cada tipo de cambio muestra su fuente oficial y su fecha; se actualiza cada 30 minutos. Entre dos monedas que no son el dólar, el tipo de cambio se calcula con el valor oficial de cada una frente al dólar.</p>`;
const TELEGRAM = `<div class="card" style="margin-top:20px"><p class="k">📲 El dólar del día en tu Telegram</p>
<p style="margin:6px 0 0;color:var(--tx)">Gratis: el tipo de cambio y las noticias que lo mueven, explicadas en 1 minuto, cada mañana en el canal de Lana con Café.</p>
<a class="btn" data-link="TELEGRAM_FREE" data-s="convertir" href="/go/canal?s=convertir">Recibir el dólar del día en Telegram</a></div>`;

function fuentesHtml(of: Record<string, Oficial>, codes: string[]): string {
  return codes.filter((c) => c !== "USD" && of[c]).map((c) => {
    const m = MONEDAS.find((x) => x.code === c)!, o = of[c];
    return `<p class="src">1 dólar = ${num(o.valor, o.valor < 100 ? 4 : 2)} ${c} · <a href="${h(o.url)}" rel="noopener" target="_blank">${h(o.fuente)}</a> · ${h(fecha(o.fecha))}${m.dolarPath ? ` · <a href="${m.dolarPath}">ver dólar en ${h(m.pais)}</a>` : ""}</p>`;
  }).join("");
}

function respuesta(html: string): Response {
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" } });
}

// Script del convertidor: tasas por dólar en data-*, sin llamadas a la red.
const SCRIPT = `<script>(function(){var c=document.getElementById("cvf");if(!c)return;var T=JSON.parse(c.dataset.t);
var a=document.getElementById("de"),b=document.getElementById("a"),m=document.getElementById("monto"),o=document.getElementById("res"),r=document.getElementById("tasa");
function f(n,d){return n.toLocaleString("es-MX",{minimumFractionDigits:d,maximumFractionDigits:d})}
function dec(t){return t>=100?2:t>=1?4:t>=0.01?4:6}
function go(){var x=T[a.value],y=T[b.value],v=parseFloat(m.value);if(!x||!y){o.textContent="—";return}var t=y/x;
o.textContent=isFinite(v)?f(Math.round(v*t*100)/100,2)+" "+b.value:"—";r.textContent="1 "+a.value+" = "+f(t,dec(t))+" "+b.value}
[a,b,m].forEach(function(e){e&&e.addEventListener("input",go)});var s=document.getElementById("swap");
s&&s.addEventListener("click",function(){var t=a.value;a.value=b.value;b.value=t;go()});go()})();</script>`;

function selector(of: Record<string, Oficial>, de: string, a: string, monto: number): string {
  const tasas: Record<string, number> = {};
  for (const m of MONEDAS) if (of[m.code]) tasas[m.code] = of[m.code].valor;
  const opts = (sel: string) => MONEDAS.filter((m) => of[m.code]).map((m) => `<option value="${m.code}"${m.code === sel ? " selected" : ""}>${m.code} · ${h(cap(m.plural))} (${h(m.pais)})</option>`).join("");
  const ok = of[de] && of[a];
  const t = ok ? tasaCruzada(of[de].valor, of[a].valor) : 0;
  return `<div class="card" id="cvf" data-t='${JSON.stringify(tasas)}'>
  <p class="k">Convertidor con datos oficiales</p>
  <label>Monto<input id="monto" type="number" inputmode="decimal" min="0" step="any" value="${monto}"></label>
  <label>De<select id="de">${opts(de)}</select></label>
  <label>A<select id="a">${opts(a)}</select></label>
  <button class="btn" id="swap" type="button" aria-label="Invertir monedas">⇅ Invertir</button>
  <p class="v" id="res" aria-live="polite">${ok ? `${num(convertir(monto, of[de].valor, of[a].valor))} ${a}` : "—"}</p>
  <p class="src" id="tasa">${ok ? `1 ${de} = ${num(t, decimales(t))} ${a}` : ""}</p>
</div>`;
}

/** Preguntas frecuentes de /convertir, con los mismos tipos de cambio oficiales del día. */
export function faqIndice(of: Record<string, { valor: number; fecha: string; fuente: string }>): [string, string][] {
  const locales = MONEDAS.filter((m) => m.code !== "USD" && of[m.code]);
  const cien = locales.map((m) => `${num(100 * of[m.code].valor, 2)} ${m.plural}`).join(", ");
  return [
    ["¿Cómo convierto pesos mexicanos a pesos colombianos?", "Elige MXN y COP y pon el monto. La conversión entre dos monedas que no son el dólar se calcula con el valor oficial de cada una frente al dólar."],
    ["¿Cuánto llega si me mandan 100 dólares desde Estados Unidos?", cien ? `Al tipo de cambio oficial más reciente, 100 dólares son ${cien}. La empresa de envío cobra una comisión y usa su propio tipo de cambio, así que te llega menos. Pregunta las dos cosas antes de enviar.` : ""],
    ["¿De dónde salen los tipos de cambio?", "De cada banco central o autoridad oficial: Banxico (FIX) para México, la Superintendencia Financiera (TRM) para Colombia, el BCRA para Argentina, el BCRP para Perú y el Banco Central de Chile. Cada dato muestra su fecha."],
    ["¿Cada cuánto se actualiza?", "Revisamos los datos oficiales cada 30 minutos. Cada banco central publica su dato una vez por día hábil."],
    ["¿Por qué mi banco me da otro precio?", "Bancos y casas de cambio agregan un margen sobre el dato oficial para cubrir sus costos y ganar."],
  ].filter(([, a]) => a) as [string, string][];
}

export async function convertirIndex(env: Env, ctx: ExecutionContext): Promise<Response> {
  const { faqDetails, faqLd } = await import("./faq");
  const { layout } = await import("./pages");
  const of = await oficiales(env, ctx);
  const url = `${env.SITE_URL}/convertir`;
  const pares = PARES.filter((p) => of[p.de.code] && of[p.a.code]);
  const faq = faqIndice(of);
  const lista = MONEDAS.map((m) => `<h2 style="font-size:20px">Desde ${h(m.plural)} (${m.code})</h2><div class="otros">${pares.filter((p) => p.de === m).map((p) => `<a href="${p.path}">${p.de.code} a ${p.a.code}</a>`).join("")}</div>`).join("");
  const body = `<main class="cv">${CSS}<div class="in">
<nav class="crumbs"><a href="/">Inicio</a> › <a href="/herramientas">Calculadoras</a> › <span>Convertir monedas</span></nav>
<p class="eyebrow">Calculadora · datos oficiales</p>
<h1>Convertidor de monedas de Latinoamérica</h1>
<p class="lead">Convierte entre dólares, pesos mexicanos, pesos colombianos, pesos argentinos, soles y pesos chilenos con el tipo de cambio oficial de cada banco central.</p>
<div class="grid">${selector(of, "USD", "MXN", 100)}<div class="card"><p class="k">Fuentes oficiales (moneda por 1 dólar)</p>${fuentesHtml(of, MONEDAS.map((m) => m.code))}</div></div>
${TELEGRAM}
<div class="ad" id="ad-convertir" aria-label="Publicidad">Publicidad</div>
${lista}
${faq.length ? `<h2>Preguntas frecuentes</h2>${faqDetails(faq)}` : ""}
${PIE}
</div></main>${SCRIPT}${faqLd(faq)}`;
  return respuesta(layout(env, {
    title: `Convertidor de monedas de Latinoamérica hoy · ${env.BRAND}`,
    description: "Convierte dólares, pesos mexicanos, colombianos, argentinos, chilenos y soles con el tipo de cambio oficial de cada banco central, con fuente y fecha.",
    image: `${env.SITE_URL}/assets/cat-divisas.jpg`, url, body,
  }));
}

export async function convertirParPage(env: Env, ctx: ExecutionContext, par: Par): Promise<Response> {
  const { layout } = await import("./pages");
  const of = await oficiales(env, ctx);
  const { de, a } = par;
  const ok = !!(of[de.code] && of[a.code]);
  const t = ok ? tasaCruzada(of[de.code].valor, of[a.code].valor) : 0;
  const url = `${env.SITE_URL}${par.path}`;
  const cruz = de.code !== "USD" && a.code !== "USD";
  const precio = ok ? `1 ${de.code} = ${num(t, decimales(t))} ${a.code}` : "";
  const title = `Convertir ${de.plural} a ${a.plural} (${de.code} a ${a.code}) hoy${ok ? `: ${precio}` : ""} · ${env.BRAND}`;
  const description = ok
    ? `${precio} con datos oficiales${cruz ? " (tipo de cambio cruzado vía dólar)" : ""}. Convierte ${de.plural} a ${a.plural} y revisa la tabla de conversión, con fuente y fecha.`
    : `Convierte ${de.plural} a ${a.plural} con el tipo de cambio oficial, con su fuente y fecha.`;
  const filas = ok ? montosTabla(of[de.code].valor).map((m) => `<tr><td>${num(m, 0)} ${de.code}</td><td><b>${num(convertir(m, of[de.code].valor, of[a.code].valor))} ${a.code}</b></td></tr>`).join("") : "";
  const inversa = PARES.find((p) => p.de === a && p.a === de)!;
  const otros = PARES.filter((p) => p !== par && (p.de === de || p.a === a)).map((p) => `<a href="${p.path}">${p.de.code} a ${p.a.code}</a>`).join("");
  const faq: [string, string][] = ok ? [
    [`¿Cuántos ${a.plural} es 1 ${de.nombre}?`, `Con los datos oficiales más recientes, ${precio}.`],
    [`¿De dónde sale este tipo de cambio?`, cruz
      ? `Es un tipo de cambio cruzado: dividimos el valor oficial del dólar en ${a.pais} (${of[a.code].fuente}, ${fecha(of[a.code].fecha)}) entre el valor oficial del dólar en ${de.pais} (${of[de.code].fuente}, ${fecha(of[de.code].fecha)}).`
      : `Del dato oficial del dólar en ${(de.code === "USD" ? a : de).pais}: ${of[de.code === "USD" ? a.code : de.code].fuente}, ${fecha(of[de.code === "USD" ? a.code : de.code].fecha)}.`],
    ["¿Por qué mi banco o casa de cambio cobra otro precio?", "Bancos, casas de cambio y apps de envío de dinero agregan un margen y comisiones sobre el dato oficial. Además, entre monedas latinoamericanas casi siempre se cambia pasando por el dólar, y cada paso cobra su margen."],
  ] : [];
  const body = `<main class="cv">${CSS}<div class="in">
<nav class="crumbs"><a href="/">Inicio</a> › <a href="/convertir">Convertir monedas</a> › <span>${de.code} a ${a.code}</span></nav>
<p class="eyebrow">Calculadora · ${cruz ? "tipo de cambio cruzado con datos oficiales" : "dato oficial"}</p>
<h1>Convertir ${h(de.plural)} a ${h(a.plural)} (${de.code} a ${a.code})</h1>
${ok ? `<p class="lead">Hoy, <b style="color:var(--gd)">${precio}</b>.${cruz ? ` Se calcula con el dólar oficial de ${h(de.pais)} y de ${h(a.pais)}.` : ""}</p>` : `<div class="card"><p>No pudimos leer el dato oficial en este momento. Vuelve a intentarlo en unos minutos.</p></div>`}
<div class="grid">${selector(of, de.code, a.code, de.code === "USD" ? 100 : montosTabla(of[de.code]?.valor ?? 1)[5])}<div class="card"><p class="k">Fuentes oficiales (moneda por 1 dólar)</p>${fuentesHtml(of, [de.code, a.code])}<p class="src"><a href="${inversa.path}">Convertir ${a.code} a ${de.code}</a></p></div></div>
${TELEGRAM}
<div class="ad" id="ad-convertir-${de.code.toLowerCase()}-${a.code.toLowerCase()}" aria-label="Publicidad">Publicidad</div>
${filas ? `<h2>Tabla de ${h(de.plural)} a ${h(a.plural)}</h2><div class="card"><table><tbody>${filas}</tbody></table><p class="src">En ventanilla o en apps el precio puede ser distinto.</p></div>` : ""}
${faq.length ? `<h2>Preguntas frecuentes</h2>${faq.map(([q, r]) => `<details><summary>${h(q)}</summary><p>${h(r)}</p></details>`).join("")}` : ""}
<h2>Otras conversiones</h2>
<div class="otros">${otros}<a href="/convertir">Todas las monedas</a><a href="/herramientas">Todas las calculadoras</a></div>
${PIE}
</div></main>${SCRIPT}
${faq.length ? `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map(([q, r]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: r } })) }).replace(/</g, "\\u003c")}</script>` : ""}`;
  return respuesta(layout(env, { title, description, image: `${env.SITE_URL}/assets/cat-divisas.jpg`, url, body, robots: (await import("./indexable")).conversorIndexable(par.path) ? undefined : "noindex, follow" }));
}
