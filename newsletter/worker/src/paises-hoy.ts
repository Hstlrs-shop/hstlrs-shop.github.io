// Páginas por país para búsquedas (24/12/2026, pedido de Fraga: "comienza a editar el sitio web"):
//   /bolsa-{país}-hoy      índice de la bolsa local (y un ETF en dólares) con widgets de TradingView, más el dólar oficial.
//   /inflacion-{país}-hoy  inflación anual oficial, qué significa para tu dinero y la tasa del banco central.
// Los números del servidor salen de /api/latam (datosLatam, fuentes oficiales, caché de 30 min); los de la bolsa,
// de TradingView con su propio retraso. Nada se inventa: si falta un dato, la página lo dice.
// Sin imports de valor al inicio para poder probarlo con node (test/paises-hoy.test.ts).

import type { Env } from "./env";

export interface PaisHoy {
  id: string; slug: string; nombre: string; de: string; // "de México", "de Chile"…
  bolsa: string; indice?: { s: string; n: string; que: string }; etf?: { s: string; n: string };
  dolarPath: string; nota?: string;
}

// Símbolos de índices: los mismos de la cinta de la portada (INDICES en latam.ts), probados el 12/12/2026.
export const PAISES_HOY: PaisHoy[] = [
  { id: "MX", slug: "mexico", nombre: "México", de: "de México", bolsa: "Bolsa Mexicana de Valores (BMV)", dolarPath: "/dolar-hoy",
    indice: { s: "INDEX:ME", n: "S&P/BMV IPC", que: "el índice principal de la Bolsa Mexicana de Valores: sigue a las empresas más grandes y con más operaciones" },
    etf: { s: "AMEX:EWW", n: "iShares MSCI Mexico (EWW)" } },
  { id: "CO", slug: "colombia", nombre: "Colombia", de: "de Colombia", bolsa: "Bolsa de Valores de Colombia (bvc)", dolarPath: "/dolar-hoy-colombia",
    indice: { s: "BVC:ICAP", n: "MSCI COLCAP", que: "el índice principal de la Bolsa de Valores de Colombia: sigue a las acciones más grandes y con más operaciones" } },
  { id: "AR", slug: "argentina", nombre: "Argentina", de: "de Argentina", bolsa: "Bolsas y Mercados Argentinos (BYMA)", dolarPath: "/dolar-hoy-argentina",
    indice: { s: "INDEX:IAR", n: "S&P Merval", que: "el índice más seguido de la bolsa de Buenos Aires: sigue a las acciones argentinas más negociadas" },
    etf: { s: "AMEX:ARGT", n: "Global X MSCI Argentina (ARGT)" } },
  { id: "PE", slug: "peru", nombre: "Perú", de: "de Perú", bolsa: "Bolsa de Valores de Lima (BVL)", dolarPath: "/dolar-hoy-peru",
    etf: { s: "AMEX:EPU", n: "iShares MSCI Peru and Global Exposure (EPU)" },
    nota: "El índice S&P/BVL de Lima no está en los datos gratuitos de TradingView, así que mostramos el ETF EPU: un fondo que cotiza en Estados Unidos, en dólares, con acciones peruanas y de empresas ligadas a Perú." },
  { id: "CL", slug: "chile", nombre: "Chile", de: "de Chile", bolsa: "Bolsa de Santiago", dolarPath: "/dolar-hoy-chile",
    indice: { s: "BCS:MXIPSAPC", n: "IPSA", que: "el índice principal de la Bolsa de Santiago: sigue a las acciones chilenas más grandes y con más operaciones" },
    etf: { s: "AMEX:ECH", n: "iShares MSCI Chile (ECH)" } },
  { id: "BR", slug: "brasil", nombre: "Brasil", de: "de Brasil", bolsa: "B3 (Brasil, Bolsa, Balcão)", dolarPath: "",
    indice: { s: "BMFBOVESPA:IBOV", n: "Ibovespa", que: "el índice principal de la B3, la bolsa de São Paulo: sigue a las acciones brasileñas más negociadas" },
    etf: { s: "AMEX:EWZ", n: "iShares MSCI Brazil (EWZ)" } },
];

// Inflación: solo los países con dato oficial en /api/latam hoy (México: INEGI; Perú: BCRP). Brasil entra cuando /api/latam lo traiga.
export const INFLACION_IDS = ["MX", "PE"];

// Símbolo de la moneda para los ejemplos en dinero (si no está, "$").
const SIMBOLO: Record<string, string> = { PE: "S/ ", BR: "R$ " };

export type PaginaPais = { tipo: "bolsa" | "inflacion"; pais: PaisHoy };

export function paginaPaisDePath(p: string): PaginaPais | undefined {
  const m = p.match(/^\/(bolsa|inflacion)-([a-z]+)-hoy$/);
  if (!m) return undefined;
  const pais = PAISES_HOY.find((x) => x.slug === m[2]);
  if (!pais) return undefined;
  if (m[1] === "inflacion" && !INFLACION_IDS.includes(pais.id)) return undefined;
  return { tipo: m[1] as "bolsa" | "inflacion", pais };
}

export const pathsPaisesHoy = (): string[] => [
  ...PAISES_HOY.map((x) => `/bolsa-${x.slug}-hoy`),
  ...PAISES_HOY.filter((x) => INFLACION_IDS.includes(x.id)).map((x) => `/inflacion-${x.slug}-hoy`),
];

/** Cuánto cuesta hoy lo que hace un año costaba `monto`, con una inflación anual en %. */
export const costoHoy = (monto: number, inflacionPct: number) => Math.round(monto * (1 + inflacionPct / 100) * 100) / 100;
/** Tasa real aproximada: tasa nominal menos inflación, en puntos (2 decimales). */
export const tasaReal = (tasa: number, inflacion: number) => Math.round((tasa - inflacion) * 100) / 100;

const h = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const num = (n: number, d = 2) => n.toLocaleString("es-MX", { minimumFractionDigits: d, maximumFractionDigits: d });
const MES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
/** "2026-11" → "noviembre de 2026"; "2026-12-07" → "7 de diciembre de 2026"; otro texto queda igual. */
export function fechaLarga(f: string): string {
  const d = String(f).match(/^(\d{4})-(\d{2})-(\d{2})/); if (d) return `${+d[3]} de ${MES[+d[2] - 1]} de ${d[1]}`;
  const m = String(f).match(/^(\d{4})-(\d{2})$/); if (m) return `${MES[+m[2] - 1]} de ${m[1]}`;
  return f;
}

const CSS = `.ph{--bg:#140c08;--bg2:#1f140e;--bd:rgba(226,179,60,.2);--tx:#F5F1EA;--mu:#CFC6BA;--gd:#E2B33C;--up:#5AD78C;--dn:#FF7A6B;background:var(--bg);color:var(--tx);padding:28px 16px 48px}
.ph .in{max-width:880px;margin:0 auto}.ph a{color:var(--gd)}.ph .crumbs{font-size:13px;color:var(--mu)}.ph .crumbs a{color:var(--mu)}
.ph .eyebrow{color:var(--gd);letter-spacing:.12em;text-transform:uppercase;font-size:12px;font-weight:700;margin:14px 0 4px}
.ph h1{font-family:Fraunces,serif;font-size:clamp(28px,5.5vw,46px);line-height:1.08;margin:.1em 0 .3em;color:var(--tx)}
.ph h2{font-family:Fraunces,serif;color:var(--tx);margin:28px 0 10px}.ph .lead{color:var(--mu);font-size:17px}
.ph .grid{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));margin-top:18px}
.ph .card{background:var(--bg2);border:1px solid var(--bd);border-radius:16px;padding:18px;min-width:0}
.ph .k{margin:0;color:var(--mu);font-size:14px}.ph .v{margin:6px 0;font:700 clamp(30px,7vw,42px)/1.1 "JetBrains Mono",ui-monospace,monospace;color:var(--gd)}
.ph .v small{font-size:16px;color:var(--mu)}.ph .src{margin:4px 0 0;font-size:13px;color:var(--mu)}.ph .up{color:var(--up)}.ph .dn{color:var(--dn)}
.ph .tvw{height:220px}.ph .otros{display:flex;flex-wrap:wrap;gap:8px}.ph .otros a{border:1px solid var(--bd);border-radius:999px;padding:6px 12px;text-decoration:none;font-size:14px}
.ph .btn{display:inline-block;background:var(--gd);color:#2B1D16;font-weight:700;padding:12px 18px;border-radius:999px;text-decoration:none;margin-top:10px}
.ph .ad{margin:24px 0;min-height:90px;border:1px dashed var(--bd);border-radius:12px;display:flex;align-items:center;justify-content:center;color:var(--mu);font-size:12px;letter-spacing:.1em;text-transform:uppercase}
.ph details{background:var(--bg2);border:1px solid var(--bd);border-radius:12px;padding:12px 14px;margin:8px 0}.ph summary{cursor:pointer;font-weight:600}
.ph .pie{font-size:13px;color:var(--mu);margin-top:28px;border-top:1px solid var(--bd);padding-top:14px}`;

/** Widget "mini symbol overview" de TradingView (gratuito, con atribución). */
function widget(sym: string, nombre: string): string {
  const cfg = JSON.stringify({ symbol: sym, width: "100%", height: "100%", locale: "es", dateRange: "1M", colorTheme: "dark", isTransparent: true, autosize: true, largeChartUrl: "" });
  return `<div class="card"><p class="k">${h(nombre)}</p><div class="tvw"><div class="tradingview-widget-container" style="height:100%;width:100%"><div class="tradingview-widget-container__widget"></div><script src="https://s3.tradingview.com/external-embedding/embed-widget-mini-symbol-overview.js" async>${cfg.replace(/</g, "\\u003c")}</script></div></div>
<p class="src">Datos de <a href="https://www.tradingview.com/symbols/${h(sym.replace(":", "-"))}/" rel="noopener" target="_blank">TradingView</a>, con el retraso de cada bolsa.</p></div>`;
}

function cambio(valor: number, previo: number | undefined, pts: boolean, vs: string): string {
  if (previo === undefined || previo === null) return "";
  const q = pts ? valor - previo : previo ? (valor / previo - 1) * 100 : 0;
  if (Math.abs(q) < 0.005) return `<p class="src">= sin cambio ${h(vs)}</p>`;
  return `<p class="src"><span class="${q > 0 ? "up" : "dn"}">${q > 0 ? "▲ +" : "▼ −"}${num(Math.abs(q))}${pts ? " pts" : " %"}</span> ${h(vs)}</p>`;
}

export async function paisHoyPage(env: Env, ctx: ExecutionContext, pg: PaginaPais): Promise<Response> {
  const [{ datosLatam }, { layout }] = await Promise.all([import("./latam"), import("./pages")]);
  const data = await datosLatam(env, ctx).catch(() => null);
  const P = pg.pais, d = data?.paises.find((x) => x.id === P.id);
  const url = `${env.SITE_URL}/${pg.tipo}-${P.slug}-hoy`;
  const dolar = d?.dolar ? `<div class="card"><p class="k">Dólar oficial ${h(P.de)}</p><p class="v">$${num(d.dolar.valor, d.dolar.valor < 100 ? 4 : 2)} <small>${h(d.moneda)}</small></p>
<p class="src">Fuente: <a href="${h(d.dolar.url)}" rel="noopener" target="_blank">${h(d.dolar.fuente)}</a> · ${h(fechaLarga(d.dolar.fecha))}</p>${cambio(d.dolar.valor, d.dolar.previo, false, "vs. día hábil anterior")}
${P.dolarPath ? `<p class="src"><a href="${h(P.dolarPath)}">Dólar hoy en ${h(P.nombre)} →</a></p>` : ""}</div>` : "";
  const otrosBolsa = PAISES_HOY.filter((x) => x.id !== P.id).map((x) => `<a href="/bolsa-${x.slug}-hoy">Bolsa ${h(x.de)}</a>`).join("");
  const otrosInf = PAISES_HOY.filter((x) => x.id !== P.id && INFLACION_IDS.includes(x.id)).map((x) => `<a href="/inflacion-${x.slug}-hoy">Inflación en ${h(x.nombre)}</a>`).join("");
  let title: string, description: string, main: string, faq: [string, string][];

  if (pg.tipo === "bolsa") {
    title = `Bolsa ${P.de} hoy${P.indice ? `: ${P.indice.n}` : ""} · ${env.BRAND}`;
    description = `Cómo va hoy la bolsa ${P.de}${P.indice ? ` (${P.indice.n})` : ""}: gráfica del último mes, el dólar oficial y las noticias que la mueven, explicadas en 1 minuto.`;
    main = `<p class="eyebrow">Mercados · ${h(P.nombre)}</p><h1>Bolsa ${h(P.de)} hoy</h1>
<p class="lead">${P.indice ? `El ${h(P.indice.n)} es ${h(P.indice.que)}.` : `La ${h(P.bolsa)} es la bolsa ${h(P.de)}.`} Aquí ves cómo va en el último mes.</p>
<div class="grid">${P.indice ? widget(P.indice.s, `${P.indice.n} · ${P.bolsa}`) : ""}${P.etf ? widget(P.etf.s, `${P.etf.n} · en dólares, Nueva York`) : ""}${dolar}</div>
${P.nota ? `<p class="src" style="margin-top:12px">${h(P.nota)}</p>` : ""}`;
    faq = [
      [`¿Qué es ${P.indice ? `el ${P.indice.n}` : `la ${P.bolsa}`}?`, P.indice ? `Es ${P.indice.que}. Cuando sube, en promedio esas acciones valen más que el día anterior.` : `Es la bolsa ${P.de}. ${P.nota ?? ""}`],
      ...(P.etf ? [[`¿Qué es ${P.etf.n}?`, `Es un fondo cotizado (ETF) que se compra en la bolsa de Nueva York, en dólares, y sigue a acciones ${P.de}. Su precio también se mueve con el tipo de cambio.`] as [string, string]] : []),
      ["¿Los datos son en tiempo real?", "No siempre. TradingView muestra los datos gratuitos con el retraso que fija cada bolsa."],
    ];
  } else {
    const inf = d?.inflacion, tasa = d?.tasa;
    title = `Inflación en ${P.nombre} hoy${inf ? `: ${num(inf.valor)} % anual (${fechaLarga(inf.fecha)})` : ""} · ${env.BRAND}`;
    description = inf ? `La inflación anual de ${P.nombre} es ${num(inf.valor)} % (${fechaLarga(inf.fecha)}), según ${inf.fuente}. Qué significa para tu dinero y cómo se compara con la tasa del banco central.`
      : `La inflación anual de ${P.nombre} con su fuente oficial y qué significa para tu dinero.`;
    const real = inf && tasa ? tasaReal(tasa.valor, inf.valor) : null;
    const sim = SIMBOLO[P.id] ?? "$";
    main = `<p class="eyebrow">Economía · ${h(P.nombre)}</p><h1>Inflación en ${h(P.nombre)} hoy</h1>
<p class="lead">La inflación es cuánto suben los precios en un año. Con ella sabes cuánto poder de compra pierde tu dinero si no crece.</p>
${inf ? `<div class="grid"><div class="card"><p class="k">Inflación anual</p><p class="v">${num(inf.valor)} %</p>
<p class="src">Fuente: <a href="${h(inf.url)}" rel="noopener" target="_blank">${h(inf.fuente)}</a> · ${h(fechaLarga(inf.fecha))}</p>${cambio(inf.valor, inf.previo, true, "vs. mes anterior")}</div>
<div class="card"><p class="k">Qué significa</p><p style="margin:6px 0 0">Lo que hace un año costaba <b>${sim}100</b> hoy cuesta, en promedio, <b>${sim}${num(costoHoy(100, inf.valor))}</b>.</p></div>
${tasa ? `<div class="card"><p class="k">Tasa del banco central</p><p class="v">${num(tasa.valor)} %</p><p class="src">Fuente: <a href="${h(tasa.url)}" rel="noopener" target="_blank">${h(tasa.fuente)}</a> · ${h(fechaLarga(tasa.fecha))}</p>
${real !== null ? `<p class="src">Tasa menos inflación: <b class="${real >= 0 ? "up" : "dn"}">${real >= 0 ? "+" : "−"}${num(Math.abs(real))} pts</b>. ${real >= 0 ? "Hoy la tasa le gana a la inflación." : "Hoy la tasa no le gana a la inflación."}</p>` : ""}</div>` : ""}
${dolar}</div>` : `<div class="card"><p>No pudimos leer el dato oficial en este momento. Vuelve a intentarlo en unos minutos.</p></div>`}`;
    faq = [
      ["¿Qué es la inflación anual?", "Es cuánto subieron en promedio los precios de una canasta de bienes y servicios en los últimos 12 meses."],
      ["¿Cómo protejo mi dinero de la inflación?", "Si tu ahorro crece menos que la inflación, pierde poder de compra. Compara siempre lo que te paga una inversión con este dato. Esto es información, no una recomendación."],
    ];
    if (P.id === "MX") faq.push(["¿Puedo calcular cuánto pierde mi dinero?", "Sí, con la calculadora de inflación y rendimiento real de Lana con Café: /calculadora-inflacion."]);
  }

  const body = `<main class="ph"><style>${CSS}</style><div class="in">
<nav class="crumbs"><a href="/">Inicio</a> › <a href="/mercados.html">Mercados</a> › ${pg.tipo === "bolsa" ? `Bolsa ${h(P.de)}` : `Inflación en ${h(P.nombre)}`}</nav>
${main}
<div class="ad" id="ad-${pg.tipo}-${P.slug}" aria-label="Publicidad">Publicidad</div>
<div class="card" style="margin-top:20px"><p class="k">Telegram gratis</p>
<p style="margin:6px 0 0">Las noticias que mueven tu dinero en Latinoamérica, explicadas en 1 minuto con el primer café.</p>
<a class="btn" data-link="TELEGRAM_FREE" data-s="${pg.tipo}-${P.slug}" href="/go/canal?s=${pg.tipo}-${P.slug}">Unirme al canal de Telegram</a></div>
<h2>Preguntas frecuentes</h2>${faq.filter(([, a]) => a).map(([q, a]) => `<details><summary>${h(q)}</summary><p>${h(a)}</p></details>`).join("")}
<h2>Otros países</h2><div class="otros">${pg.tipo === "bolsa" ? otrosBolsa : otrosInf}${pg.tipo === "bolsa" && INFLACION_IDS.includes(P.id) ? `<a href="/inflacion-${P.slug}-hoy">Inflación en ${h(P.nombre)}</a>` : ""}${pg.tipo === "inflacion" ? `<a href="/bolsa-${P.slug}-hoy">Bolsa ${h(P.de)}</a>` : ""}<a href="/mercados.html">Mercados</a></div>
<p class="pie">Información con fines educativos. No es asesoría financiera ni de inversión. Cada dato muestra su fuente y su fecha; los datos oficiales se revisan cada 30 minutos.</p>
</div></main>
<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.filter(([, a]) => a).map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) }).replace(/</g, "\\u003c")}</script>`;
  return new Response(layout(env, { title, description, image: `${env.SITE_URL}/assets/cat-${pg.tipo === "bolsa" ? "empresas" : "bancos-centrales"}.jpg`, url, body }), {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=600" },
  });
}
