// Datos de Latinoamérica para la portada nueva (vista previa del 12/12/2026).
// Solo fuentes oficiales (bancos centrales y gobiernos). El dólar blue de Argentina no tiene fuente oficial:
// se muestra como "referencia de mercado" con su fuente (DolarApi).
// Todo se guarda 30 minutos en la caché de Cloudflare: no se llama a los bancos en cada visita.

import type { Env } from "./env";

export interface Dato { valor: number; previo?: number; fecha: string; fuente: string; url: string }
export interface Pais {
  id: string; nombre: string; moneda: string;
  dolar?: Dato; blue?: Dato; tasa?: Dato; inflacion?: Dato;
  /** El país usa el dólar estadounidense como moneda (no tiene tipo de cambio propio). */
  usd?: boolean;
  /** El dólar vino del último dato guardado en KV porque su fuente falló en este cálculo. */
  respaldo?: boolean;
}

const UA = { "user-agent": "Mozilla/5.0 lanaconcafe", accept: "application/json, text/html" };
async function get(url: string, tipo: "json" | "text" = "json"): Promise<any> {
  // Solo se guardan 30 min las respuestas buenas: un error de la fuente no se queda guardado.
  // Cada falla se anota en el registro del Worker con su host y su causa, para saber por qué un país sale vacío.
  try {
    const r = await fetch(url, { headers: UA, cf: { cacheTtlByStatus: { "200-299": 1800, "300-599": -1 }, cacheEverything: true }, signal: AbortSignal.timeout(7000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await (tipo === "json" ? r.json() : r.text());
  } catch (e) {
    console.warn(`latam: falló ${new URL(url).host}: ${e instanceof Error ? e.message : String(e)}`);
    throw e;
  }
}

const MESES: Record<string, string> = { Ene: "01", Feb: "02", Mar: "03", Abr: "04", May: "05", Jun: "06", Jul: "07", Ago: "08", Sep: "09", Oct: "10", Nov: "11", Dic: "12" };

/** BCRP (Perú): "07.Dic.26" → "2026-12-07"; "Nov.2026" → "2026-11". Ignora los "n.d.". Devuelve los 2 últimos valores. */
export function parseBcrp(j: any): { valor: number; previo?: number; fecha: string } | null {
  const ps = (j?.periods ?? []).map((p: any) => ({ n: String(p.name), v: parseFloat(p.values?.[0]) })).filter((p: any) => isFinite(p.v));
  if (!ps.length) return null;
  const fecha = (n: string) => {
    let m = n.match(/^(\d{2})\.(\w{3})\.(\d{2})$/); if (m) return `20${m[3]}-${MESES[m[2]] ?? "??"}-${m[1]}`;
    m = n.match(/^(\w{3})\.(\d{4})$/); if (m) return `${m[2]}-${MESES[m[1]] ?? "??"}`;
    return n;
  };
  const u = ps[ps.length - 1], a = ps[ps.length - 2];
  return { valor: u.v, previo: a?.v, fecha: fecha(u.n) };
}

/** TRM de Colombia (datos.gov.co, Superfinanciera), ordenada de la más nueva a la más vieja. */
export function parseTrm(j: any): { valor: number; previo?: number; fecha: string } | null {
  const v = (j ?? []).map((x: any) => ({ v: parseFloat(x.valor), f: String(x.vigenciadesde ?? "").slice(0, 10) })).filter((x: any) => isFinite(x.v));
  if (!v.length) return null;
  return { valor: v[0].v, previo: v[1]?.v, fecha: v[0].f };
}

/** BCRA (Argentina): cotización oficial del dólar del día. */
export function parseBcra(j: any): { valor: number; fecha: string } | null {
  const usd = (j?.results?.detalle ?? []).find((x: any) => x.codigoMoneda === "USD");
  const v = parseFloat(usd?.tipoCotizacion);
  return isFinite(v) && v > 0 ? { valor: v, fecha: String(j.results.fecha ?? "") } : null;
}

/** Banxico FIX: respuesta de datosieajax. "N/E" (día sin dato, fin de semana) → null. */
export function parseFix(j: any): number | null {
  const m = j?.body?.[0]?.mensaje; const v = parseFloat(m);
  return j?.header?.exito && isFinite(v) && v > 0 ? v : null;
}

/** BCB (Brasil, SGS): [{ data: "DD/MM/AAAA", valor: "5.4321" }, …], del más viejo al más nuevo.
 * Ignora fechas posteriores a "hoy" (la serie 432 de la Selic publica la meta hasta la próxima reunión del Copom). */
export function parseSgs(j: any, hoy = new Date().toISOString().slice(0, 10)): { v: number; f: string }[] {
  return (Array.isArray(j) ? j : [])
    .map((x: any) => { const m = String(x?.data ?? "").match(/^(\d{2})\/(\d{2})\/(\d{4})$/); return { v: parseFloat(x?.valor), f: m ? `${m[3]}-${m[2]}-${m[1]}` : "" }; })
    .filter((x: { v: number; f: string }) => isFinite(x.v) && x.f && x.f <= hoy);
}

/** Inflación de 12 meses a partir de la variación mensual del IPCA (serie 433), compuesta: [Π(1 + vᵢ/100) − 1] × 100.
 * Con 13 meses da también la de 12 meses del mes anterior. Fecha: AAAA-MM del último mes. */
export function ipca12m(meses: { v: number; f: string }[]): { valor: number; previo?: number; fecha: string } | null {
  if (meses.length < 12) return null;
  const comp = (xs: { v: number }[]) => Math.round((xs.reduce((a, x) => a * (1 + x.v / 100), 1) - 1) * 10000) / 100;
  const n = meses.length;
  return { valor: comp(meses.slice(n - 12)), previo: n >= 13 ? comp(meses.slice(n - 13, n - 1)) : undefined, fecha: meses[n - 1].f.slice(0, 7) };
}

const iso = (ms: number) => new Date(ms - 6 * 3600_000).toISOString().slice(0, 10);
const dmy = (ms: number) => { const [y, m, d] = iso(ms).split("-"); return `${d}/${m}/${y}`; };

async function mexico(env: Env, ctx: ExecutionContext): Promise<Pais> {
  const p: Pais = { id: "MX", nombre: "México", moneda: "MXN" };
  const url = "https://www.banxico.org.mx/tipo-cambio/";
  const vals: { v: number; f: string }[] = [];
  for (let i = 0; i < 8 && vals.length < 2; i++) {
    const ms = Date.now() - i * 86400_000;
    const v = parseFix(await get(`https://www.banxico.org.mx/tipcamb/datosieajax?accion=dato&idSeries=SF43718&decimales=4&fecha=${dmy(ms)}`).catch(() => null));
    if (v) vals.push({ v, f: iso(ms) });
  }
  if (vals[0]) p.dolar = { valor: vals[0].v, previo: vals[1]?.v, fecha: vals[0].f, fuente: "Banxico (FIX)", url };
  // Import dinámico: así las pruebas pueden leer este archivo sin cargar todo tools.ts
  const { getRates } = await import("./tools");
  const r = await getRates(env, ctx).catch(() => null);
  if (r && isFinite(r.target)) p.tasa = { valor: r.target, fecha: r.date, fuente: "Banxico", url: "https://www.banxico.org.mx/" };
  const inf = parseFloat(env.INFLATION_PCT ?? "");
  if (isFinite(inf)) p.inflacion = { valor: inf, fecha: env.INFLATION_PERIOD ?? "", fuente: "INEGI", url: "https://www.inegi.org.mx/temas/inpc/" };
  return p;
}

async function colombia(): Promise<Pais> {
  const p: Pais = { id: "CO", nombre: "Colombia", moneda: "COP" };
  const t = parseTrm(await get("https://www.datos.gov.co/resource/32sa-8pi3.json?$limit=2&$order=vigenciadesde%20DESC").catch(() => null));
  if (t) p.dolar = { ...t, fuente: "Superfinanciera (TRM)", url: "https://www.datos.gov.co/" };
  return p;
}

async function argentina(): Promise<Pais> {
  const p: Pais = { id: "AR", nombre: "Argentina", moneda: "ARS" };
  const hoy = parseBcra(await get("https://api.bcra.gob.ar/estadisticascambiarias/v1.0/Cotizaciones").catch(() => null));
  if (hoy) {
    let previo: number | undefined;
    for (let i = 1; i < 6 && previo === undefined; i++) {
      const f = new Date(Date.parse(hoy.fecha) - i * 86400_000).toISOString().slice(0, 10);
      const a = parseBcra(await get(`https://api.bcra.gob.ar/estadisticascambiarias/v1.0/Cotizaciones?fecha=${f}`).catch(() => null));
      if (a && a.fecha !== hoy.fecha) previo = a.valor;
    }
    p.dolar = { valor: hoy.valor, previo, fecha: hoy.fecha, fuente: "BCRA (oficial)", url: "https://www.bcra.gob.ar/" };
  }
  const d = await get("https://dolarapi.com/v1/dolares/blue").catch(() => null);
  const v = parseFloat(d?.venta);
  if (isFinite(v)) p.blue = { valor: v, fecha: String(d.fechaActualizacion ?? "").slice(0, 10), fuente: "DolarApi (referencia de mercado, no oficial)", url: "https://dolarapi.com/" };
  return p;
}

async function peru(): Promise<Pais> {
  const p: Pais = { id: "PE", nombre: "Perú", moneda: "PEN" };
  const base = "https://estadisticas.bcrp.gob.pe/estadisticas/series/api";
  const hoy = iso(Date.now()), hace = iso(Date.now() - 20 * 86400_000);
  const ym = (ms: number) => { const d = new Date(ms); return `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}`; };
  const [fx, tasa, inf] = await Promise.all([
    get(`${base}/PD04638PD/json/${hace}/${hoy}`).catch(() => null),
    get(`${base}/PD04722MM/json/${ym(Date.now() - 300 * 86400_000)}/${ym(Date.now())}`).catch(() => null),
    get(`${base}/PN01273PM/json/${ym(Date.now() - 300 * 86400_000)}/${ym(Date.now())}`).catch(() => null),
  ]);
  const src = { fuente: "BCRP", url: "https://estadisticas.bcrp.gob.pe/" };
  const a = parseBcrp(fx), b = parseBcrp(tasa), c = parseBcrp(inf);
  if (a) p.dolar = { ...a, ...src };
  if (b) p.tasa = { ...b, ...src };
  if (c) p.inflacion = { ...c, valor: Math.round(c.valor * 100) / 100, previo: c.previo === undefined ? undefined : Math.round(c.previo * 100) / 100, fuente: "BCRP (Lima Metropolitana)", url: src.url };
  return p;
}

async function chile(): Promise<Pais> {
  const p: Pais = { id: "CL", nombre: "Chile", moneda: "CLP" };
  const [d, t] = await Promise.all([get("https://mindicador.cl/api/dolar").catch(() => null), get("https://mindicador.cl/api/tpm").catch(() => null)]);
  const s = { fuente: "Banco Central de Chile (vía mindicador.cl)", url: "https://si3.bcentral.cl/" };
  if (d?.serie?.[0]) p.dolar = { valor: d.serie[0].valor, previo: d.serie[1]?.valor, fecha: String(d.serie[0].fecha).slice(0, 10), ...s };
  if (t?.serie?.[0]) p.tasa = { valor: t.serie[0].valor, previo: t.serie[1]?.valor, fecha: String(t.serie[0].fecha).slice(0, 10), ...s };
  return p;
}

/** Llave de KV donde se guarda 1 vez al día el dólar PTAX de Brasil, traído desde fuera de Cloudflare (scripts/ptax-kv.mjs). */
export const PTAX_KV = "brasil:ptax";

/** Lee el PTAX guardado en KV: { valor, previo?, fecha: "AAAA-MM-DD" }. Devuelve null si falta o no es válido. */
export function ptaxGuardado(x: any): { valor: number; previo?: number; fecha: string } | null {
  const v = Number(x?.valor), pv = x?.previo == null ? undefined : Number(x.previo);
  if (!isFinite(v) || v <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(String(x?.fecha ?? ""))) return null;
  return { valor: v, previo: pv !== undefined && isFinite(pv) && pv > 0 ? pv : undefined, fecha: x.fecha };
}

async function brasil(env?: Env): Promise<Pais> {
  const p: Pais = { id: "BR", nombre: "Brasil", moneda: "BRL" };
  // API pública del Banco Central do Brasil (SGS). /ultimos/N acepta hasta 20.
  const sgs = (n: number, k: number) => get(`https://api.bcb.gov.br/dados/serie/bcdata.sgs.${n}/dados/ultimos/${k}?formato=json`).catch(() => null);
  const [fx, selic, ipca] = await Promise.all([sgs(1, 5), sgs(432, 5), sgs(433, 13)]);
  const src = { fuente: "Banco Central do Brasil", url: "https://www.bcb.gov.br/" };
  const d = parseSgs(fx), t = parseSgs(selic), i = ipca12m(parseSgs(ipca));
  if (d.length) p.dolar = { valor: d[d.length - 1].v, previo: d[d.length - 2]?.v, fecha: d[d.length - 1].f, fuente: "Banco Central do Brasil (PTAX)", url: src.url };
  else {
    // El BCB responde 403 a Cloudflare (registro del 28/12/2026). Fraga eligió traer el PTAX 1 vez al día desde fuera y guardarlo en KV.
    const k = ptaxGuardado(await env?.BOT_KV?.get(PTAX_KV, "json").catch(() => null));
    if (k) p.dolar = { ...k, fuente: "Banco Central do Brasil (PTAX)", url: src.url };
  }
  // La meta Selic se repite cada día: sin "previo" (comparar con ayer no dice nada).
  if (t.length) { const u = t[t.length - 1]; p.tasa = { valor: u.v, fecha: u.f, ...src, fuente: "Banco Central do Brasil (meta Selic)" }; }
  if (i) p.inflacion = { ...i, fuente: "IBGE (IPCA), vía Banco Central do Brasil", url: "https://www.ibge.gov.br/explica/inflacao.php" };
  return p;
}

// Países que usan el dólar estadounidense como moneda: no tienen tipo de cambio propio que mostrar.
export const DOLARIZADOS = [
  { id: "EC", nombre: "Ecuador" }, { id: "SV", nombre: "El Salvador" }, { id: "PA", nombre: "Panamá" },
];

const CACHE_LATAM = "https://lanaconcafe.com/__cache/latam-v2";

async function calcularLatam(env: Env, ctx: ExecutionContext): Promise<{ actualizado: number; paises: Pais[] }> {
  const vacio = (id: string, nombre: string, moneda: string): Pais => ({ id, nombre, moneda });
  const r = await Promise.allSettled([mexico(env, ctx), colombia(), argentina(), peru(), chile(), brasil(env)]);
  const base = [vacio("MX", "México", "MXN"), vacio("CO", "Colombia", "COP"), vacio("AR", "Argentina", "ARS"), vacio("PE", "Perú", "PEN"), vacio("CL", "Chile", "CLP"), vacio("BR", "Brasil", "BRL")];
  const usd: Pais[] = DOLARIZADOS.map((x) => ({ id: x.id, nombre: x.nombre, moneda: "USD", usd: true }));
  return { actualizado: Date.now(), paises: [...r.map((x, i) => (x.status === "fulfilled" ? x.value : base[i])), ...usd] };
}

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (x: unknown) => String(x ?? "").replace(/[&<>"']/g, (c) => ESC[c]);
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
/** Igual que fe() del navegador: "2026-12-28" → "28 dic 2026"; "22/12/2026" → "22 dic 2026"; "2026-11" → "nov 2026"; texto libre tal cual. */
export function fechaCorta(f: string): string {
  const b = String(f).split("/");
  if (b.length === 3 && !isNaN(+b[1])) return `${+b[0]} ${MESES_CORTOS[+b[1] - 1]} ${b[2]}`;
  const q = String(f).split("-");
  if (q.length < 2 || isNaN(+q[1])) return String(f);
  return q.length > 2 ? `${+q[2]} ${MESES_CORTOS[+q[1] - 1]} ${q[0]}` : `${MESES_CORTOS[+q[1] - 1]} ${q[0]}`;
}
const numMx = (v: number, d: number) => v.toLocaleString("es-MX", { minimumFractionDigits: d, maximumFractionDigits: d });
const decs = (v: number) => (v < 100 ? 4 : 2);

/** Franja "México hoy" de la portada, con el dato que haya en el servidor (el navegador no hace falta). */
export function mexicoHoyHtml(mx: Pais | undefined): string {
  const celda = (t: string, x: Dato | undefined, dec: number, suf: string) => x
    ? `<div><small>${t}</small><b>${suf === "$" ? "$" : ""}${numMx(x.valor, dec)}${suf === "%" ? " %" : ""}</b><span><a href="${esc(x.url)}" rel="noopener">${esc(x.fuente.split(" (")[0])}</a> · ${esc(fechaCorta(x.fecha))}</span></div>`
    : `<div><small>${t}</small><b>—</b><span>Sin dato en este momento</span></div>`;
  return `<div class="mxhoy in d3" aria-label="México hoy">${celda("Dólar oficial (FIX)", mx?.dolar, 4, "$")}${celda("Tasa de Banxico", mx?.tasa, 2, "%")}${celda("Inflación anual", mx?.inflacion, 2, "%")}</div>`;
}

/** Filas del tablero "Dólar hoy en la región", con el mismo marcado que pinta el navegador. */
export function filasRegionHtml(paises: Pais[]): string {
  const cu: Record<string, number> = {};
  for (const x of paises) if (x.dolar) { const f = x.dolar.fecha.slice(0, 10); cu[f] = (cu[f] ?? 0) + 1; }
  const maxf = Object.keys(cu).sort((a, b) => cu[b] - cu[a] || (b > a ? 1 : -1))[0] ?? "";
  const filas = paises.filter((x) => x.dolar).map((x) => {
    const d = x.dolar!, viejo = maxf && d.fecha.slice(0, 10) < maxf ? "último dato publicado · " : "";
    return `<div class="br" data-id="${esc(x.id)}"><span class="f">${BANDERA[x.id] ?? ""}</span><span class="n">${esc(x.nombre)}${x.id === "AR" ? " (oficial)" : ""}<small>${esc(x.moneda)}<span class="src"> · ${esc(d.fuente.split(" (")[0])}</span> · ${viejo}${esc(fechaCorta(d.fecha))}</small></span><span><span class="v">${numMx(d.valor, decs(d.valor))}</span><span class="c">&nbsp;</span></span><span class="bar"><i></i></span></div>`;
  });
  return filas.length ? filas.join("") : `<p class="soon">Sin datos oficiales en este momento.</p>`;
}

/** Ficha de México (columna central) en el servidor; el navegador la reemplaza al cargar. */
export function fichaMexicoHtml(mx: Pais | undefined): string {
  if (!mx) return `<p class="soon">Sin datos oficiales en este momento.</p>`;
  const fila = (t: string, x: Dato | undefined, dec: number, suf: string) => x
    ? `<div class="row"><div class="k"><span>${t}</span></div><div class="v">${numMx(x.valor, dec)}${suf}</div><div class="s"><a href="${esc(x.url)}" rel="noopener">${esc(x.fuente)}</a> · ${esc(fechaCorta(x.fecha))}</div></div>`
    : `<div class="row"><div class="k"><span>${t}</span></div><div class="soon">Pronto</div></div>`;
  return `<div class="flag">🇲🇽</div><h2>México</h2><div class="sub">Pesos por dólar · MXN</div>${fila("Dólar oficial (FIX)", mx.dolar, 4, "")}${fila("Tasa del banco central", mx.tasa, 2, " %")}${fila("Inflación anual", mx.inflacion, 2, " %")}`;
}

/** Últimos videos en el HTML, con el mismo marcado que arma app.js. */
export function videosHtml(videos: { id: string; title: string; short: boolean }[]): string {
  const ok = videos.filter((v) => /^[\w-]{11}$/.test(v.id)).slice(0, 3);
  if (!ok.length) return "Todavía no hay videos publicados.";
  return ok.map((v) => `<a href="https://www.youtube.com/watch?v=${v.id}" target="_blank" rel="noopener noreferrer"><div><img src="https://i.ytimg.com/vi/${v.id}/mqdefault.jpg" alt="" width="320" height="180" loading="lazy"><i aria-hidden="true"></i></div><small>${v.short ? "Short" : "Video"}</small><strong>${esc(v.title)}</strong></a>`).join("");
}

const KV_ULTIMO = "latam:ultimo";
/** Si un país llega sin dólar, usa el último dato bueno guardado en KV (con su fecha real). Guarda en KV solo cuando algo cambió. */
async function conRespaldo(env: Env, d: { actualizado: number; paises: Pais[] }): Promise<{ actualizado: number; paises: Pais[] }> {
  if (!env.BOT_KV) return d;
  const guardado: Record<string, Dato> = ((await env.BOT_KV.get(KV_ULTIMO, "json").catch(() => null)) as Record<string, Dato> | null) ?? {};
  const nuevo: Record<string, Dato> = { ...guardado };
  const paises = d.paises.map((x) => {
    if (x.usd) return x;
    if (x.dolar) { nuevo[x.id] = x.dolar; return x; }
    return guardado[x.id] ? { ...x, dolar: guardado[x.id], respaldo: true } : x;
  });
  if (JSON.stringify(nuevo) !== JSON.stringify(guardado)) await env.BOT_KV.put(KV_ULTIMO, JSON.stringify(nuevo)).catch(() => {});
  return { ...d, paises };
}

/** Segundos de caché para /api/latam: 30 min si los 6 países con fuente trajeron su dólar; 2 min si falló alguno. */
export function maxAgeLatam(paises: Pais[]): number {
  return paises.filter((p) => !p.usd).every((p) => p.dolar && !p.respaldo) ? 1800 : 120;
}

/** Los mismos datos de /api/latam, para otras páginas (dólar por país). Usa la misma caché de 30 min. */
export async function datosLatam(env: Env, ctx: ExecutionContext): Promise<{ actualizado: number; paises: Pais[] }> {
  const hit = await caches.default.match(new Request(CACHE_LATAM));
  if (hit) return hit.json();
  const d = await conRespaldo(env, await calcularLatam(env, ctx));
  // Si algún país con fuente no trajo su dólar (falla pasajera de su API), se guarda solo 2 min y no 30, para que el tablero no se quede sin él.
  const ttl = maxAgeLatam(d.paises);
  ctx.waitUntil(caches.default.put(new Request(CACHE_LATAM), new Response(JSON.stringify(d), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": `public, max-age=${ttl}` } })));
  return d;
}

/** /api/latam: México, Colombia, Argentina, Perú, Chile y Brasil, más los países que usan el dólar. Un país que falla sale sin datos, no rompe a los demás. */
export async function latamApi(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const d = await datosLatam(env, ctx);
  return new Response(JSON.stringify(d), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": `public, max-age=${Math.min(900, maxAgeLatam(d.paises))}` },
  });
}

// ---------- /vista-portada: vista previa de la portada futurista (no se indexa) ----------
// Mapa en mosaico (cada país es una casilla en su lugar aproximado): ligero y rápido en el celular.
export const MAPA: { id: string; n: string; c: number; r: number }[] = [
  { id: "MX", n: "México", c: 0, r: 0 }, { id: "GT", n: "Guatemala", c: 1, r: 1 }, { id: "HN", n: "Honduras", c: 2, r: 1 },
  { id: "DO", n: "Rep. Dominicana", c: 4, r: 1 }, { id: "SV", n: "El Salvador", c: 1, r: 2 }, { id: "NI", n: "Nicaragua", c: 2, r: 2 },
  { id: "CR", n: "Costa Rica", c: 2, r: 3 }, { id: "PA", n: "Panamá", c: 3, r: 3 }, { id: "VE", n: "Venezuela", c: 4, r: 3 },
  { id: "CO", n: "Colombia", c: 3, r: 4 }, { id: "EC", n: "Ecuador", c: 2, r: 4 }, { id: "PE", n: "Perú", c: 3, r: 5 },
  { id: "BR", n: "Brasil", c: 5, r: 5 }, { id: "BO", n: "Bolivia", c: 4, r: 6 }, { id: "PY", n: "Paraguay", c: 5, r: 7 },
  { id: "CL", n: "Chile", c: 3, r: 7 }, { id: "AR", n: "Argentina", c: 4, r: 8 }, { id: "UY", n: "Uruguay", c: 5, r: 8 },
];

// Índices con TradingView (ya permitido en la CSP). Probados el 12/12/2026: BMV:ME y SP:IMV salen "solo en TradingView";
// INDEX:ME e INDEX:IAR sí se ven. Perú (S&P/BVL) no está en los datos gratuitos de los widgets (lista "Available markets" de
// TradingView, revisada el 24/12/2026): se sigue con el ETF EPU de iShares, que cotiza en EE. UU. en dólares (Cboe, con retraso).
// TradingView muestra sus propios datos con el retraso de cada bolsa.
export const INDICES = [
  { proName: "INDEX:ME", title: "S&P/BMV IPC (México)" }, { proName: "BMFBOVESPA:IBOV", title: "Ibovespa (Brasil)" },
  { proName: "INDEX:IAR", title: "S&P Merval (Argentina)" }, { proName: "BVC:ICAP", title: "MSCI COLCAP (Colombia)" },
  { proName: "BCS:MXIPSAPC", title: "MSCI IPSA (Chile)" }, { proName: "AMEX:EPU", title: "Perú · ETF EPU (en dólares)" },
  { proName: "FX_IDC:USDMXN", title: "Dólar / peso MX (mercado)" },
];

const BANDERA: Record<string, string> = { MX: "🇲🇽", CO: "🇨🇴", AR: "🇦🇷", PE: "🇵🇪", CL: "🇨🇱", BR: "🇧🇷", EC: "🇪🇨", SV: "🇸🇻", PA: "🇵🇦" };
// Nombre de la moneda en "… por dólar" (si no está, "Pesos").
const MONEDA_NOM: Record<string, string> = { PE: "Soles", BR: "Reales" };


// Diseño v3 (12/12/2026, segundo comentario de Fraga): colores de la marca (café oscuro, dorado, crema),
// tablero del dólar a la derecha del título, cifras que cuentan desde 0 (nunca negativas),
// tasas e inflación con cambio en puntos (no en %), y cada cambio dice contra qué periodo se compara.
// Desde el 12/12/2026 (aprobado por Fraga) es la portada real en "/". Con real=false sirve la vista previa sin indexar.
export async function vistaPortada(env: Env, real = false, ctx?: ExecutionContext, nueva = !real): Promise<Response> {
  // Portada con México primero y datos ya puestos en el HTML (pedido de Fraga, 28/12/2026). Mientras no la apruebe, solo sale en /vista-portada.
  const datos = nueva && ctx ? await datosLatam(env, ctx).catch(() => null) : null;
  const mx = datos?.paises.find((x) => x.id === "MX");
  const { latestVideos } = await import("./youtube");
  const vids = nueva ? await latestVideos(env).catch(() => []) : [];
  const conDolar = datos ? datos.paises.filter((x) => x.dolar).length : 5;
  // Import dinámico: las pruebas leen este archivo sin cargar el mapa (70 KB)
  const { MAPA_H, MAPA_PATHS, MAPA_W } = await import("./latam-map");
  const nombres: Record<string, string> = Object.fromEntries(MAPA.map((t) => [t.id, t.n]));
  const extra: Record<string, string> = { BZ: "Belice", CU: "Cuba", HT: "Haití", JM: "Jamaica", PR: "Puerto Rico", GY: "Guyana", SR: "Surinam" };
  const paths = Object.entries(MAPA_PATHS).map(([id, d]) =>
    `<path id="p-${id}" data-id="${id}" d="${d}" tabindex="0" role="button" aria-label="${nombres[id] ?? extra[id] ?? id}"/>`).join("");
  // Mapa v2 (12/12/2026): retícula de latitud/longitud, capitales y arcos animados. Misma proyección Mercator que latam-map.ts.
  const K = MAPA_W / 85, merc = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180 / Math.PI, Y0 = merc(33.5);
  const P = (lon: number, lat: number) => [Math.round((lon + 118.5) * K * 10) / 10, Math.round((Y0 - merc(lat)) * K * 10) / 10];
  let grat = "";
  for (let lon = -110; lon <= -40; lon += 10) { const x = P(lon, 0)[0]; grat += `M${x} 0V${MAPA_H}`; }
  for (let lat = 30; lat >= -50; lat -= 10) { const y = P(0, lat)[1]; grat += `M0 ${y}H${MAPA_W}`; }
  const CAP: Record<string, number[]> = { MX: P(-99.13, 19.43), CO: P(-74.07, 4.71), AR: P(-58.38, -34.6), PE: P(-77.04, -12.05), CL: P(-70.67, -33.45), BR: P(-47.88, -15.79) };
  const tv = JSON.stringify({ symbols: INDICES, showSymbolLogo: false, isTransparent: true, displayMode: "regular", colorTheme: "dark", locale: "es" });
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
${real || nueva ? `<title>${nueva ? "Lana con Café · Dólar hoy, Banxico e inflación en México" : "Lana con Café · El pulso del dinero en Latinoamérica"}</title>
<meta name="description" content="Dólar, tasas de los bancos centrales e inflación de México y Latinoamérica con fuente oficial, bolsas de la región y las noticias que mueven tu dinero, explicadas en 1 minuto.">
<link rel="canonical" href="https://lanaconcafe.com/"><meta property="og:site_name" content="Lana con Café"><meta property="og:type" content="website">
<meta property="og:title" content="${nueva ? "Lana con Café · Dólar hoy, Banxico e inflación en México" : "Lana con Café · El pulso del dinero en Latinoamérica"}"><meta property="og:description" content="Dólar, tasas e inflación de Latinoamérica con fuente oficial y las noticias que mueven tu dinero.">
<meta property="og:image" content="https://lanaconcafe.com/assets/og-home.jpg"><meta property="og:url" content="https://lanaconcafe.com/"><meta name="twitter:card" content="summary_large_image">
<link rel="alternate" type="application/rss+xml" title="Lana con Café" href="/rss.xml">${real ? "" : `<meta name="robots" content="noindex,nofollow">`}` : `<title>Vista previa · Portada · ${env.BRAND}</title><meta name="robots" content="noindex,nofollow">`}<meta name="theme-color" content="#040506">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,800&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;700&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet">
<style>
:root {
  color-scheme:dark;
  --bg:#040506; --bg2:#0d1012; --gl:linear-gradient(145deg,#14181be6,#090b0de6);
  --bd:#e1f4ff22; --bd2:#8eeaf75e; --tx:#f4f8fa; --mu:#c1c9cf; --mu2:#99a6af;
  --gd:#8cf6ff; --cn:#b9a6ff; --ink:#051416; --up:#78eabd; --dn:#ff988e;
  --serif:"Fraunces",Georgia,serif; --sans:"Inter",system-ui,sans-serif; --mono:"JetBrains Mono",ui-monospace,monospace;
}
*{box-sizing:border-box}
html{background:var(--bg);scrollbar-color:#30373b var(--bg)}
body{margin:0;color:var(--tx);font:16px/1.55 var(--sans);-webkit-font-smoothing:antialiased}
a{color:inherit}
:focus-visible{outline:2px solid var(--gd);outline-offset:3px}
a,button,.chip,.br{touch-action:manipulation;-webkit-tap-highlight-color:#92f8ff30}
.glass{background:var(--gl);border:1px solid var(--bd);border-radius:12px;box-shadow:inset 0 1px #fbfaff08}
header{position:sticky;top:0;z-index:10;background:#040506f5;border-bottom:1px solid var(--bd)}
@media(min-width:900px){header{backdrop-filter:blur(12px);background:#040506d9}}
.nav,.wrap,footer{max-width:1440px;padding-inline:clamp(20px,5.5vw,80px);margin:auto}
.nav,.logo,.nav nav,.actions,.pill,.pro,.kick,.ctas,.trust,.btn,.mh,.tabs,.bh,.board h2,.news h3,.mapbox h3{display:flex;align-items:center}
.nav{min-height:72px;gap:24px;justify-content:space-between}
.logo{gap:9px;font:800 22px var(--serif);text-decoration:none;letter-spacing:-.03em;white-space:nowrap}
.logo img{width:36px;height:36px}
.logo em{color:var(--gd)}
.nav nav{gap:clamp(16px,3vw,44px)}
.nav nav a{text-decoration:none;color:var(--mu);font-weight:500;font-size:14px;padding-block:10px;transition:color .2s}
.nav nav a:hover,.pill:hover{color:var(--gd)}
.actions{gap:22px}
.pill,.pro{gap:8px;min-height:40px;text-decoration:none}
.pill{font:500 12px var(--mono);letter-spacing:.08em;color:var(--mu)}
a.pill:before{content:"";width:14px;height:13px;background:currentColor;clip-path:polygon(0 44%,100% 0,81% 100%,49% 75%,31% 89%,31% 65%,79% 22%,22% 55%)}
.pro{padding:0 16px;background:#b7a4ff12;border:1px solid #c4b6ff57;border-radius:7px;font:600 14px var(--sans);transition:background .2s,border-color .2s}
.pro:before{content:"";width:15px;height:15px;background:var(--cn);clip-path:polygon(50% 0,64% 36%,100% 50%,64% 64%,50% 100%,36% 64%,0 50%,36% 36%)}
.pro:hover{background:#c1adff25;border-color:var(--cn)}
.tape{color-scheme:normal;position:relative;border-block:1px solid var(--bd);margin-bottom:32px;padding:2px 0 10px}
.tape .tradingview-widget-container{min-height:46px}
.tape small{display:block;color:var(--mu2);font-size:12px}
.wrap{padding-bottom:32px}
.hero{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:center;column-gap:32px;padding:34px 0 30px}
.intro{position:relative;z-index:1;padding:12px 0}
.kick{font:500 12px var(--mono);letter-spacing:.16em;color:var(--gd);gap:12px}
.kick:before{content:"";width:30px;height:12px;background:var(--gd);clip-path:polygon(0 45%,27% 45%,42% 0,55% 80%,65% 30%,76% 45%,100% 45%,100% 55%,74% 55%,67% 46%,54% 100%,41% 22%,29% 55%,0 55%)}
h1{font:500 clamp(2.8rem,5vw,4.52rem)/1.07 var(--sans);margin:26px 0 22px;letter-spacing:-.055em}
h1 span{display:block;width:fit-content;padding-right:.06em;padding-bottom:.055em;background:linear-gradient(102deg,#f5fbff,#a0f5ff 55%,#bdb8ff);background-clip:text;color:transparent}
.lead{color:var(--mu);max-width:46ch;margin:0;font-size:clamp(16px,1.31vw,18px);line-height:1.7;letter-spacing:-.012em}
.ctas{gap:12px;flex-wrap:wrap;margin:32px 0 28px}
.mxhoy{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:0 0 10px;max-width:560px}
.mxhoy>div{border:1px solid var(--bd2,#ffffff22);border-radius:10px;padding:12px 14px;background:#0b1014cc;display:flex;flex-direction:column;gap:4px;min-width:0}
.mxhoy small{font:500 11px var(--mono);letter-spacing:.08em;color:var(--mu);text-transform:uppercase}
.mxhoy b{font:600 clamp(20px,2vw,26px)/1.1 var(--sans);color:#a0f5ff;letter-spacing:-.02em}
.mxhoy span{font-size:12px;color:var(--mu)}.mxhoy a{color:inherit}
.aviso{font-size:13px;color:var(--mu);margin:0 0 18px}
.btn{min-height:50px;justify-content:center;gap:8px;padding:14px 22px;border-radius:8px;font:600 15px var(--sans);text-decoration:none;transition:background .2s,transform .2s,box-shadow .2s}
.btn:active,.pro:active,.mas a:active{transform:scale(.98)}
.btn.s{background:var(--gd);color:var(--ink);box-shadow:inset 0 1px #e4ffffbd}
.btn.s:hover,.btn.s:focus-visible{background:#c9fcff;box-shadow:0 0 30px #62f7ff29}
.btn.p{border:1px solid #e2f4ff3d;background:#e2f4ff06;font-weight:500}
.btn.p:hover{background:#e2f4ff16}
.trust{gap:8px 16px;flex-wrap:wrap;color:var(--mu2);font:400 12px/1.6 var(--sans)}
.trust span{white-space:nowrap}
.trust span+span{border-left:1px solid var(--bd);padding-left:16px}
.trust b{color:var(--tx);font-weight:500;font-variant-numeric:tabular-nums}

.grid{display:grid;grid-template-columns:minmax(0,1.17fr) minmax(0,.93fr) minmax(0,1fr);gap:20px;align-items:start}
.board,.card,.news{padding:22px}
.board h2,.news h3,.mapbox h3{gap:10px;font:600 19px/1.3 var(--sans);letter-spacing:-.03em;margin:0}
.bh{justify-content:space-between;gap:6px 12px;flex-wrap:wrap;margin-bottom:15px}
.bh small{color:var(--mu2);font:500 11px var(--mono)}
.br{display:grid;grid-template-columns:30px minmax(0,1fr) auto;gap:4px 10px;align-items:center;padding:13px 10px;border-top:1px solid var(--bd);cursor:pointer;border-radius:5px;transition:background .2s}
.br:hover,.br:focus-visible{background:#59f0ff0d}
.br.sel{background:linear-gradient(90deg,#1bd6fa25,#50d9ff08);border-color:transparent;box-shadow:inset 2px 0 var(--gd)}
.br .f{font-size:23px;line-height:1}.br .n{font-weight:600;font-size:15px}
.br .n small{display:block;color:var(--mu2);font:500 11px/1.55 var(--mono);margin-top:3px}
.br .v{text-align:right;font:700 clamp(17px,1.55vw,21px) var(--mono);font-variant-numeric:tabular-nums}
.br .c{display:block;text-align:right;font:600 12px var(--mono);margin-top:2px}
.br .bar{grid-column:2/-1;height:2px;border-radius:3px;background:#94a9ff16;overflow:hidden}
.br .bar i{display:block;height:100%;border-radius:3px;width:0;transition:width .75s cubic-bezier(.2,.8,.2,1)}
.board .note{margin:12px 4px 0}
/* La esfera es decorativa. La proyección y los controles siguen en el mapa original. */
.mapbox{position:relative;isolation:isolate;min-width:0}
.mapbox:before{content:"";position:absolute;inset:0;pointer-events:none;z-index:-1;mask-image:radial-gradient(ellipse,#000 42%,transparent 72%);background:radial-gradient(ellipse at 40% 40%,#18445366,transparent 63%),radial-gradient(ellipse at 58% 62%,#5945af40,transparent 57%)}
.mh{justify-content:space-between;gap:10px;flex-wrap:wrap;position:relative;z-index:1}
.mapbox h3{font:500 12px var(--mono);letter-spacing:.04em;color:var(--mu);gap:9px}
.tabs{gap:4px}
.tabs button{position:relative;cursor:pointer;color:var(--mu2);background:transparent;font:500 14px var(--sans);border:0;padding:12px 16px;min-height:44px;transition:color .2s}
.tabs button.on,.tabs button:hover{color:var(--gd)}
.tabs button:after{content:"";position:absolute;inset:auto 20% 3px;height:2px;transform:scaleX(0);background:var(--gd);box-shadow:0 0 12px #61eaff9c;transition:transform .26s}
.tabs button.on:after{transform:scaleX(1)}
[hidden]{display:none!important}
.mapwrap{position:relative;overflow:hidden;aspect-ratio:1;max-height:596px;isolation:isolate}
.orb{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:100%;height:100%;pointer-events:none;z-index:-1;transition:opacity .45s}
.mapwrap:has(.reset:not([hidden])) .orb{opacity:.22}
svg.map{display:block;position:absolute;width:100%;height:77%;top:13.5%;left:6.6%;overflow:hidden}
svg.map #paises path{vector-effect:non-scaling-stroke;fill:url(#land);stroke:#9eaaf7;stroke-width:.9;transition:fill .2s,stroke .2s;cursor:pointer}
svg.map #paises path.live{stroke:#84efff;stroke-width:1.35}
svg.map #paises path.sel{stroke:#bdfcff;stroke-width:2;filter:drop-shadow(0 0 5px #40ddfcaa)}
svg.map #paises path:is(:hover,:focus-visible){fill:#6abfd899!important;stroke:white;stroke-width:2}
.grat{vector-effect:non-scaling-stroke;fill:none;stroke:#9aefff2b;stroke-width:.65;stroke-dasharray:2 5;pointer-events:none;opacity:0;transition:opacity .3s}
.mapwrap:has(.reset:not([hidden])) .grat{opacity:1}
.arc{vector-effect:non-scaling-stroke;fill:none;stroke:url(#arcg);stroke-width:1.15;stroke-dasharray:4 5;pointer-events:none;opacity:.85}

.ping,.pkt{fill:#f6ffff;pointer-events:none;filter:drop-shadow(0 0 4px #12edff)}
.ring{fill:none;stroke:var(--gd);stroke-width:1.6;pointer-events:none;transform-box:fill-box;transform-origin:center;animation:ping 2.8s ease-out infinite}
@keyframes ping{0%{transform:scale(.55);opacity:1}100%{transform:scale(3.2);opacity:0}}
.chip{position:absolute;transform:translateY(-50%);padding:5px 9px;border-radius:5px;background:#080c0ff7;border:1px solid #abd5ef59;font:500 12px var(--mono);white-space:nowrap;cursor:pointer;box-shadow:0 4px 14px #0006;transition:opacity .3s}
.chip b{color:var(--gd);margin-right:6px}.chip:hover{border-color:var(--gd);background:#112328}.chip:active{scale:.98}
.tip{position:absolute;z-index:3;pointer-events:none;min-width:170px;max-width:min(240px,100%);padding:10px 12px;border-radius:12px;background:#0b1013fa;border:1px solid var(--bd2);box-shadow:0 10px 30px rgba(0,0,0,.5);font-size:13px}
.tip b{font:700 15px var(--sans)}.tip .tv{font:700 18px var(--mono);margin:2px 0}.tip small{display:block;color:var(--mu2);font-size:11px}
.reset{position:absolute;top:8px;left:8px;z-index:2;border:1px solid var(--bd2);background:#0b1013fa;color:var(--tx);font:600 12px var(--sans);padding:6px 10px;border-radius:7px;cursor:pointer}
.legend i.lgbar{display:inline-block;width:90px;height:8px;border-radius:4px;vertical-align:0;margin:0 6px}
.legend{display:flex;gap:14px;flex-wrap:wrap;color:var(--mu);font-size:12px;padding:6px 6px 2px}.legend i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;vertical-align:-1px}
.card{scroll-margin-top:90px}.card .flag{float:left;margin-right:14px;font-size:30px}.card h2{font:700 26px/1.2 var(--sans);margin:0;letter-spacing:-.04em}.card .sub{color:var(--mu);font-size:13px;margin-bottom:16px}
.row{padding:14px 0;border-top:1px solid var(--bd)}.row .k{display:flex;justify-content:space-between;align-items:baseline;gap:10px;color:var(--mu);font-size:13px}
.row .k .c{font:600 12px var(--mono);text-align:right}.row .k .c small{display:block;color:var(--mu2);font:500 11px var(--mono)}
.row .v{font:700 clamp(26px,2.4vw,34px) var(--mono);font-variant-numeric:tabular-nums;letter-spacing:-.02em;margin:2px 0;color:var(--gd)}
.row .s{font-size:12px;color:var(--mu2)}.row .s a{color:var(--mu);text-decoration:underline dotted;text-underline-offset:3px}
.u{color:var(--up)}.d{color:var(--dn)}.eq{color:var(--mu)}.soon{color:var(--mu);font:500 14px var(--mono)}
.dot{width:8px;height:8px;border-radius:50%;background:var(--gd);box-shadow:0 0 12px #56f0ff99;animation:blink 3s infinite}@keyframes blink{50%{opacity:.25}}
.news ul{list-style:none;margin:0;padding:0 6px 0 0;max-height:416px;overflow:auto;scrollbar-width:thin;scrollbar-color:rgba(85,220,255,.4) transparent}
.news li{padding:14px 0;border-top:1px solid var(--bd);animation:slide .6s cubic-bezier(.2,.8,.2,1) both}
.news a{text-decoration:none;font-weight:500}.news a:hover{color:var(--gd)}.news .m{color:var(--mu2);font:500 11px var(--mono);margin-top:4px}
.lv{font:700 10px var(--mono);padding:2px 6px;border-radius:6px;margin-right:6px;color:var(--gd);border:1px solid var(--bd2)}
.note{color:var(--mu2);font-size:13px;margin:8px 0 0}
footer{color:var(--mu2);font-size:13px}.fl{display:flex;flex-wrap:wrap;gap:6px 16px;margin:8px 0 10px}.fl a{color:var(--mu);text-decoration:none}.fl a:hover{color:var(--gd)}
.mas{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;padding-top:0}.mas a{padding:20px;text-decoration:none;display:flex;flex-direction:column;gap:4px;transition:transform .2s,border-color .2s}.mas a:hover{transform:translateY(-2px);border-color:var(--bd2)}.mas b{font:600 17px var(--sans)}.mas span{color:var(--mu2);font-size:13px}@media(max-width:900px){.mas{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:420px){.mas{grid-template-columns:1fr}}
.in{animation:rise .45s cubic-bezier(.2,.8,.2,1) both}.d1{animation-delay:.08s}.d2{animation-delay:.16s}.d3{animation-delay:.24s}.d4{animation-delay:.32s}
@keyframes rise{from{opacity:.35;transform:translateY(8px)}}@keyframes slide{from{opacity:0;transform:translateX(6px)}}
.legend{justify-content:center;gap:4px 14px;color:var(--mu2);line-height:1.5}
.legend span:nth-child(3) i,.legend span:last-child i:not(.lgbar){background:#6047b5!important}
.mapbox:has(.on[data-m="tasa"]) :is(.lgbar,#paises path.live){filter:hue-rotate(140deg)}
.mapbox:has(.on[data-m="inflacion"]) :is(.lgbar,#paises path.live){filter:hue-rotate(235deg)}
.mapbox:has(.on:not([data-m="dolar"])) #paises path.live{stroke:#e4eaff}
@media(hover:hover){body #cf-btn:not(:hover,:focus-visible) span{opacity:0;pointer-events:none}}
.card{border-color:#8efaff3b;background:linear-gradient(145deg,#0e1c20,#090b0d 58%)}
.card .v{font-weight:500}
.news h3{margin-bottom:15px}
.mas a[href="/precios.html"]{border-color:#beaaff5e;background:linear-gradient(115deg,#241e34,#100f18)}
.mas a[href="/precios.html"]:hover{border-color:var(--cn)}
.mas a[href="/precios.html"] b{color:#ded1ff}
.chip:before{content:"";position:absolute;right:100%;width:10px;top:50%;height:1px;background:var(--gd)}
.chip.l:before{right:0;background:none;box-shadow:10px 0 var(--gd)}
.chip,.card .row{animation:signal .26s ease-out}
.mapwrap:has(#p-MX:is(:hover,:focus-visible)) .chip[data-id=MX],
.mapwrap:has(#p-PE:is(:hover,:focus-visible)) .chip[data-id=PE],
.mapwrap:has(#p-AR:is(:hover,:focus-visible)) .chip[data-id=AR],
.mapwrap:has(#p-CO:is(:hover,:focus-visible)) .chip[data-id=CO],
.mapwrap:has(#p-CL:is(:hover,:focus-visible)) .chip[data-id=CL]{
 border-color:var(--gd);background:#10272a;box-shadow:0 0 18px #59e5ff44
}
@keyframes signal{from{translate:0 3px;filter:brightness(1.6)}}
.news .dot{background:var(--cn);box-shadow:0 0 12px #ac8cff99}
.lv{color:#d2c0ff;border-color:#9d86f75c;background:#9967ff1a;white-space:nowrap}
.mas a:hover{background:#141b20}
footer{padding-block:10px 45px}
body #cf-btn,body #cf-head{background:#101316;color:var(--tx)}
body #cf-btn{border:1px solid #8af5ff50;box-shadow:0 6px 28px #05080e61}
body #cf-btn span{background:#16181d;color:var(--gd);border:1px solid var(--bd2)}
body #cf-box,body #cf-form{background:#0c1014;color:var(--tx);border-color:var(--bd)}
body #cf-box :is(.cf-a,#cf-form input,#cf-chips button){background:#171b1f;color:var(--tx);border-color:var(--bd)}
body #cf-box :is(.cf-u,#cf-form button){background:var(--gd);color:var(--ink)}
body #cf-box :is(#cf-foot,#cf-foot a){color:var(--mu)}
@media(max-width:1160px){
 .grid{grid-template-columns:minmax(0,1.1fr) minmax(0,1fr)}.news{grid-column:1/-1}
 .nav,.wrap,footer{padding-inline:24px}.hero{gap:16px}
 .ctas .btn{padding:13px 15px;font-size:14px}.trust{gap:6px 10px}.trust span+span{padding-left:10px}.chip{font-size:11px;padding:4px 6px}
}
@media(max-width:900px){
 .hero{grid-template-columns:minmax(0,1fr);gap:18px}
 .intro{display:contents}.intro .trust{order:1}
 .intro .lead,.intro h1,.intro .ctas{margin-block:0}
 .mapwrap{max-height:540px}
 .intro{text-align:center}
 h1{font-size:clamp(2.7rem,8.6vw,4rem);line-height:1.08}
 h1 span,.lead,.mapbox{margin-inline:auto}.kick,.ctas,.trust{justify-content:center}
 .mapbox{width:100%;max-width:640px}.nav nav{display:none}
 .board,.news,.card{padding:18px}.br .src{display:none}
 .nav{min-height:64px}.nav,.wrap,footer{padding-inline:16px}
 .logo{font-size:20px;gap:6px}.logo img{width:33px;height:33px}
 .pill{font-size:11px;gap:6px}.actions{gap:16px}.pro{padding:0 12px}.nav{gap:6px}
}
@media(max-width:740px){
 .grid{grid-template-columns:minmax(0,1fr);gap:16px}
 .mapbox .mh{justify-content:space-between}
 aside.news ul{max-height:none;overflow:visible}aside.news li:nth-child(n+9){display:none}
 .intro{text-align:left;padding:0}.kick,.ctas,.trust{justify-content:flex-start}
 .kick{font-size:11px;gap:8px;letter-spacing:.1em}.kick:before{width:24px}
 h1{font-size:clamp(2rem,9.65vw,3.6rem);margin:14px 0}h1 span,.lead{margin-inline:0}
 .lead{line-height:1.56;font-size:15px}.ctas{margin:20px 0 16px;gap:8px}
 .ctas .btn{padding:13px 10px;font-size:13px;min-height:46px}.ctas .btn.p{flex:1}.ctas .btn.s{flex:0 1 39%}
 .mxhoy{gap:6px;margin-top:2px}.mxhoy>div{padding:9px 10px}.mxhoy small{font-size:10px;letter-spacing:.04em}.mxhoy b{font-size:18px}.mxhoy span{font-size:11px}
 .aviso{font-size:12px;margin-bottom:12px}
 .trust{gap:4px 10px;font-size:12px;justify-content:center}.trust span{white-space:normal}.trust span+span{padding:0;border:0}
 .tabs button{font-size:13px;padding:10px}.mapbox h3{font-size:12px}.tabs{gap:0}
 .chip{font-size:10px;padding:4px 5px}.tape small{font-size:11px;padding-inline:4px}
 .mapbox{margin-top:6px}
 .hero{gap:16px;padding:28px 0}.legend{gap:5px 10px}
 .legend span:nth-child(4){width:100%;text-align:center}
 .card .v{font-size:30px}
}
@media(max-width:640px){
 body #cf-btn{width:46px;height:46px;right:8px;bottom:12px;padding:4px}
}
@media(max-width:500px){
 .actions{gap:12px}.pill{font-size:10px;letter-spacing:.05em}
 .pro{padding:0 10px;min-height:36px;font-size:13px;gap:6px}
 .ctas .btn{padding-inline:8px}.trust{font-size:11px}
}
@media(max-width:379px){
 .actions{gap:8px}.pill:before{display:none}.logo{font-size:17px;gap:4px}.logo img{width:27px;height:27px}
 .ctas .btn{font-size:12px;padding-inline:5px}
 .ctas .btn.s{flex:0 1 38%}.mh{gap:4px}.mapbox h3{font-size:11px;gap:5px}
 .tabs button{font-size:12px;padding:10px 7px}.br .n{font-size:14px}
 h1{font-size:9.7vw}
}
@media(prefers-reduced-motion:reduce){
 *{animation:none!important;transition:none!important}
 .pkt{display:none}
}
@media(forced-colors:active){h1 span{color:CanvasText}}
.reel-list{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:26px 18px}
.reel-list a{display:block;color:inherit!important;text-decoration:none;min-width:0}
.reel-list a>div{position:relative;overflow:hidden;border-radius:10px;border:1px solid #b9d7ff30;background:#0c1014}
.reel-list img{display:block;width:100%;height:auto;aspect-ratio:16/9;object-fit:cover;transition:transform .25s}
.reel-list a:is(:hover,:focus-visible) img{transform:scale(1.045)}
.reel-list i{display:grid;place-items:center;position:absolute;left:12px;bottom:12px;width:40px;height:40px;background:#080e12e6;border-radius:50%;color:#90f6ff;border:1px solid #91f2ff66}
.reel-list i:after{content:"";border-block:7px solid transparent;border-left:11px solid currentColor;margin-left:3px}
.reel-list small{display:block;font:500 12px/1.6 var(--mono);color:#9facb4;margin:12px 0 4px}
.reel-list strong{display:block;font:500 17px/1.4 var(--sans);letter-spacing:-.02em}
.reel-list a:hover strong{color:#8cf6ff}
.lcc-player{width:min(880px,95vw,142vh);max-width:96vw;max-height:95dvh;background:#090d10;color:#eef8ff;padding:10px 12px 12px;border:1px solid #c3f2ff40;border-radius:12px}
.lcc-player::backdrop{background:#000d}
.lcc-player>div{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:8px}
.lcc-player :is(button,a),.reel-list button{background:transparent;color:#92f2ff;border:0;cursor:pointer;font:500 14px var(--sans);min-height:40px;display:inline-flex;align-items:center}
.lcc-player iframe{display:block;border:0;width:100%;aspect-ratio:16/9;max-height:78dvh}
.lcc-player.vertical{width:min(440px,95vw,46dvh)}
.lcc-player.vertical iframe{aspect-ratio:9/16}
@media(max-width:760px){
 .reel-list{grid-template-columns:1fr;gap:16px}
 .reel-list a{display:grid;grid-template-columns:35% minmax(0,1fr);gap:2px 12px;align-items:start}
 .reel-list a>div{grid-row:1/3}.reel-list small{margin:0}.reel-list strong{font-size:15px}
 .reel-list i{width:29px;height:29px;bottom:4px;left:4px}
}

.nav .world-link{font:500 14px var(--sans);color:var(--gd);text-decoration:none;display:flex;gap:7px;align-items:center;min-height:42px}
.world-link svg{width:18px;height:18px}
.discover{display:flex;align-items:center;flex-wrap:wrap;justify-content:space-between;gap:14px;padding:16px 0 28px}
.discover a,.home-reels a[data-channel]{text-decoration:none;color:var(--gd);font-size:14px}
.discover a:hover,.home-reels a[data-channel]:hover{text-decoration:underline}
.home-reels{padding:26px 0 16px;margin:38px 0 10px;border-top:1px solid var(--bd);scroll-margin-top:72px}
.home-reels>div:first-child{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:20px}
.home-reels h2{font-size:clamp(24px,3vw,38px);letter-spacing:-.04em;font-weight:500;margin:0}
#noticias,#ediciones{scroll-margin-top:90px}
@media(max-width:1050px){.actions .pill{display:none}.nav nav{gap:16px}}
@media(max-width:500px){.nav .world-link{font-size:13px;gap:4px}.world-link svg{width:16px}.discover{display:grid;grid-template-columns:1fr 1fr}}
@media(max-width:359px){.world-link svg{display:none}.nav .pro{padding-inline:8px}}

/* Portada orbital */
:root{--display:"Space Grotesk",var(--sans);--gd:#8cf6ff;--cn:#b9a6ff;--bg:#04050a;--gl:linear-gradient(135deg,#10141ff2,#080a11ed)}
body{background:radial-gradient(ellipse 43% 485px at 76% 405px,#112c50a6,transparent),radial-gradient(ellipse 42% 400px at 76% 560px,#390b6433,transparent)}
header{background:#04050be8}
body :is(h1,h2,h3,.btn,.pro,.reel-list strong,.mas b){font-family:var(--display)}
.hero{padding:25px 0 36px;position:relative}
.hero:before,.hero:after{content:"";position:absolute;inset:0;pointer-events:none;mask-image:radial-gradient(ellipse 61% 58% at 73% 47%,black 40%,transparent)}
.hero:before{background:radial-gradient(1px 1px at 35% 17%,#ccf9ff,transparent) 0 0/101px 88px,radial-gradient(1px 1px at 74% 39%,#aaaaff,transparent) 0 0/79px 119px,radial-gradient(1.5px 1.5px at 29% 75%,#aceaff,transparent) 0 0/167px 145px}
.hero:after{background-image:linear-gradient(#8cdeff0b 1px,transparent 1px),linear-gradient(90deg,#8cdeff0b 1px,transparent 1px);background-size:64px 64px;z-index:0}
.intro h1{font:700 clamp(52px,5.92vw,86px)/.99 var(--display);letter-spacing:-.068em;margin:25px 0 24px}
.intro h1 b{font-weight:inherit}
.intro h1 span{background:none;color:inherit;display:inline;padding:0}
.intro h1 strong{display:block;font-weight:inherit;width:fit-content;padding:0 .07em .09em 0;background:linear-gradient(103deg,#89ffff 4%,#55deff 40%,#909aff 74%,#d390ff);background-clip:text;color:transparent}
.kick{font-size:12px;letter-spacing:.14em}
.lead{max-width:45ch;color:#bbc5d5}
.btn.s{background:linear-gradient(115deg,#94ffff,#50e9ff);box-shadow:0 5px 32px #19d2ff20,inset 0 1px #dcffff}
.btn{font-size:16px;letter-spacing:-.015em}
.btn.p{background:linear-gradient(130deg,#b2c1ff0f,#b2c1ff03);border-color:#b2caff4a}
.nav .pro{color:#efe7ff;background:linear-gradient(120deg,#bd86ff29,#5733b51a);border-color:#b595ff7a}
.mapbox{z-index:1}
.mapwrap{width:min(100%,596px);margin:auto}
.mapbox:before{content:"";position:absolute;inset:3%;border-radius:50%;background:radial-gradient(circle at 45% 40%,#07bcff33,transparent 66%);z-index:-2}
.mapbox .mh{padding-inline:3%;min-height:45px}
.clock-label,.is-markets .tabs{display:none}
.is-markets .clock-label{display:block;font:500 13px var(--display);color:#c1b3ff}
.quote.market{border-color:#af9cffb0;background:linear-gradient(120deg,#13152af7,#150f29ef);text-decoration:none}
.quote.market small{display:block;color:#d6c6ff}
.quote.market:hover{border-color:#fff}
@media(max-width:540px){.quote.market small{letter-spacing:0;font-size:9px}.is-markets .clock-label{font-size:11px}}
@media(min-width:901px) and (max-width:1140px){.globe-controls>span{display:none}}
.tabs{border-bottom:1px solid #92b2ff27}
.mapbox.is-globe :is(.orb,.map,#chips,#tip,#reset,.legend){visibility:hidden;pointer-events:none}
.mapbox.is-globe .legend{display:none}
#planet{position:absolute;inset:0;user-select:none;-webkit-user-select:none}
.sphere{position:absolute;inset:7.2%;border-radius:50%;box-shadow:-4px -6px 16px #48f7ff66,-14px -8px 68px #008aff40,8px 8px 32px #9545ff85,0 0 80px #1b9efd26}
.sphere canvas{display:block;border-radius:inherit;width:100%;height:100%;cursor:grab;touch-action:pan-y pinch-zoom}
.sphere canvas:active{cursor:grabbing}
.sphere:after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;box-shadow:inset 2px 2px 3px #86ffff,inset -3px -4px 9px #6337ee,inset 9px 7px 26px #00ccff70;mix-blend-mode:screen}
.orbit{position:absolute;width:100%;height:100%;inset:0;pointer-events:none}
.spark{filter:drop-shadow(0 0 5px #6cffff)}
.quote{position:absolute;left:0;top:0;border-radius:8px;border:1px solid #8de4ff6e;box-shadow:0 6px 16px #0005,inset 0 1px #c8fcff12;background:linear-gradient(110deg,#0c1b2afc,#0a101df0);color:#fff;font:500 13px/1.45 var(--mono);white-space:nowrap;cursor:pointer;text-align:left;padding:7px 11px}
.quote small{display:block;color:#b7faff;text-transform:uppercase;letter-spacing:.12em;font-size:10px;margin-bottom:1px}
.quote b{display:none}
.quote span{font-size:.88em}
.quote:is(:hover,:focus-visible){background:#0b2637;border-color:var(--gd);box-shadow:0 0 22px #65ebff3b;z-index:2}
.quote:before,.quote:after{content:"";position:absolute;top:var(--py);left:var(--px);pointer-events:none;background:#8bffff}
.quote:before{height:1px;width:var(--length);transform:rotate(var(--angle));transform-origin:left center}
.quote:after{width:6px;height:6px;border-radius:50%;box-shadow:0 0 0 4px #68faff47,0 0 10px 3px #00eaff;transform:translate(-50%,-50%)}
.globe-controls:not([hidden]),.globe-controls>div,.globe-controls button{display:flex;align-items:center;justify-content:center}
.globe-controls{gap:18px;color:#adb9d2;font:400 12px var(--sans)}
.globe-controls>div{padding:3px;background:#060c17;border:1px solid #9cc9ff36;border-radius:9px}
.globe-controls button{min-height:32px;cursor:pointer;font:500 13px var(--display);background:transparent;color:#c1ccde;border:none;border-radius:6px;padding:0 12px;gap:6px}
.globe-controls button[aria-pressed=true]{color:var(--gd);background:#61eaff1f}
.globe-controls button:hover{color:var(--gd)}
.globe-controls svg{width:17px}
.mapbox:not(.is-globe) .globe-controls :is(span,#center-earth){display:none}
nav.discover{display:grid;grid-template-columns:repeat(4,1fr);padding:0;margin-bottom:28px;border:1px solid #9bc3fd36;border-radius:14px;background:linear-gradient(115deg,#0c1822,#0a0e19 48%,#110e20);gap:0;overflow:hidden}
nav.discover a{display:flex;align-items:center;position:relative;gap:14px;font:500 clamp(14px,1.2vw,17px) var(--display);color:#eaf1ff;padding:26px clamp(12px,2vw,28px);letter-spacing:-.02em;height:100%;outline-offset:-4px}
nav.discover a+a:before{content:"";position:absolute;inset:25% auto 25% 0;width:1px;background:#93aedd38}
nav.discover a:hover{background:#75eeff0a;text-decoration:none;color:var(--gd)}
nav.discover svg{width:26px;color:var(--gd);flex:none}
nav.discover a:nth-child(even) svg{color:#b8a0ff}
nav.discover span{margin-left:auto;color:#95a6c5;transition:transform .2s}
nav.discover a:hover span{transform:translateX(4px);color:var(--gd)}
@media(min-width:901px){
 .intro h1 b:before{content:"";display:block}
}
@media(max-width:1100px){
 .quote{padding:5px 7px;font-size:11px}
 .hero .btn{font-size:14px}
 nav.discover a{padding:22px 12px;gap:9px}
 nav.discover svg{width:22px}
}
@media(max-width:900px){
 .hero:after,.hero:before{mask-image:radial-gradient(ellipse 74% 47% at 50% 65%,black 40%,transparent)}
 .hero{padding:34px 0 28px}
 .hero .intro h1{margin:0;font-size:clamp(32px,9.22vw,64px);line-height:1.04}
 .intro h1 b,.intro h1 span,.intro h1 strong{display:inline;margin:0}
 .intro h1 span{display:block}
 .mapwrap{max-width:540px}
 nav.discover{grid-template-columns:1fr 1fr}
 nav.discover a:nth-child(3):before{display:none}
 nav.discover a:nth-child(n+3){border-top:1px solid #93aedd2b}
 .mapbox .mh{padding-inline:0}
 .hero .lead{max-width:52ch}
 .hero .kick{font-size:11px;letter-spacing:.1em}
}
@media(max-width:740px){
 .hero{padding-top:26px}
 .hero .intro h1{font-size:clamp(28px,9.6vw,60px)}
 .hero .btn{font-size:13px}
 nav.discover a{padding:17px 12px;gap:10px;line-height:1.25}
 .globe-controls{gap:10px;font-size:11px}
 .globe-controls button{font-size:12px;padding:0 8px}
 .globe-controls button#center-earth{padding-inline:2px}
}
@media(max-width:500px), (min-width:901px) and (max-width:1020px){
 .quote small{display:none}
 .quote b{display:inline;color:var(--gd);margin-right:4px}
 .quote{font-size:10px;padding:7px 5px;border-radius:6px}
 .quote:after{height:4px;width:4px}
}
@media(max-width:380px){
 .globe-controls>span{display:none}
 .quote{padding:6px 4px;font-size:9px}
 nav.discover a{font-size:13px;gap:6px}
 .hero .btn{font-size:12px}
}
@media(forced-colors:active){.intro h1 strong{color:CanvasText}}
@media(prefers-reduced-motion:no-preference){
 .orbit{animation:orbit-arrive .9s cubic-bezier(.2,.8,.2,1) both}
 .spark{animation:starlight 3.2s ease-in-out infinite alternate}
 .spark+.spark{animation-delay:-2s}
 @keyframes orbit-arrive{from{opacity:0;transform:scale(.92) rotate(-9deg)}}
 @keyframes starlight{from{opacity:.48}to{opacity:1}}
}
/* Atajos, ficha personal y actualidad */
.finder,#find button,.favorite,.country-menu button,.filters button{background:#9fbcff09;border:1px solid #bdd5ff35;border-radius:7px;color:#dcecff;font:500 13px var(--display);cursor:pointer}
.finder{display:flex;align-items:center;gap:10px;padding:7px 9px;min-height:38px}
.finder svg{width:19px}
.finder kbd{font:11px var(--mono);color:var(--mu)}
.finder:hover,.country-menu button:hover,.filters button:hover{color:var(--gd);border-color:var(--gd)}
#find{width:min(93%,540px);margin:12vh auto;color:var(--tx);padding:0;border-radius:16px;border:1px solid #81e4ff66;background:#090d18;box-shadow:0 18px 90px #000b}
#find::backdrop{background:#02050bcf;backdrop-filter:blur(7px)}
#find>div{display:flex;gap:12px;padding:14px 20px;border-bottom:1px solid var(--bd)}
#find input{font:500 17px var(--display);background:none;border:0;color:white;width:100%;min-width:0;outline:none}
#find input:focus{box-shadow:0 1px var(--gd)}
#find button{font-size:24px;width:40px;height:40px}
#find nav{max-height:50dvh;overflow-y:auto;padding:10px}
#find nav a{font-size:15px;color:#e0eafa;text-decoration:none;display:flex;justify-content:space-between;padding:13px 12px;border-radius:8px;outline-offset:-2px}
#find nav a:is(:hover,:focus-visible){background:#78dcff10;color:var(--gd)}
#find a span{color:var(--gd)}
#find p{padding:8px;margin:0}
.country-menu{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:14px}
.country-menu button,.filters button,.favorite{padding:8px 12px;min-height:36px}
.country-menu button[aria-pressed=true],.favorite{color:#ddc7ff;background:#b594ff1c;border-color:#c49aff66}
.favorite{margin-top:6px}
.country-menu a,.trending>a,.pro-note{display:inline-block;color:var(--gd);font:500 15px/1.3 var(--display);text-decoration:none;padding:8px 0}
.country-menu a:hover,.trending>a:hover,.pro-note:hover{text-decoration:underline}
.country-menu output{width:100%;font-size:12px;color:var(--mu)}
.country-menu output:empty{display:none}
.country-menu textarea{background:var(--bg);color:var(--tx);width:100%;height:120px}
.radar{display:grid;grid-template-columns:1fr 1fr;gap:20px;scroll-margin-top:92px;margin-top:28px}
.radar>div{min-width:0;padding:clamp(18px,2.4vw,32px)}
.report{background:radial-gradient(ellipse at 85% 0,#19447544,transparent 58%),linear-gradient(155deg,#0d131e,#080a12)}
.overline{color:var(--gd);font:500 11px var(--mono);text-transform:uppercase;letter-spacing:.12em;margin-bottom:9px}
.trending .overline{color:#c1a4ff}
.radar h2,.join h2{font:600 clamp(25px,2.3vw,36px)/1.12 var(--display);letter-spacing:-.05em;margin:0}
.report-bar,.filters,.hours{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
.report-bar{margin-block:22px}
#story-count{font:500 clamp(16px,1.5vw,21px) var(--display);letter-spacing:-.025em}
.filters button[aria-pressed=true]{color:var(--gd);background:#67eaff14;border-color:#67eaff70}
.plot{position:relative;height:150px;margin:0 5px 0 30px}
.axis-max,.axis-min{position:absolute;right:calc(100% + 10px);font:11px var(--mono);color:var(--mu2)}
.axis-max{top:3px}.axis-min{bottom:3px}
.plot svg,.plot input{position:absolute;inset:0;width:100%;height:100%;margin:0}
.plot input{opacity:0;cursor:crosshair}
.plot:focus-within{outline:1px solid var(--gd);outline-offset:7px}
.crosshair{position:absolute;top:0;bottom:0;border-left:1px dashed #86ecff99}
.crosshair:before{content:"";position:absolute;top:var(--offset);transform:translate(-55%,-50%);width:8px;height:8px;border:2px solid #a3ffff;box-shadow:0 0 12px #75ffff;background:#132135;border-radius:50%}
.hours{margin:8px 0 16px 16px;font:11px var(--mono);color:var(--mu2)}
#interval{color:#a4faff;font:500 14px var(--mono)}
.pro-note{margin-top:12px;color:#c7acff}
#highlights{margin:14px 0}
#highlights a{display:grid;grid-template-columns:112px minmax(0,1fr);align-items:center;gap:18px;padding:16px 0;color:#e2ebff;text-decoration:none;font:500 17px/1.35 var(--display);letter-spacing:-.01em;overflow-wrap:anywhere}
#highlights a+a{border-top:1px solid var(--bd)}
#highlights img{width:100%;height:78px;object-fit:cover;border-radius:7px;background:var(--bg)}
#highlights small{display:block;font:500 11px/1.5 var(--mono);color:var(--mu2);margin-bottom:5px}
#highlights a:hover{color:var(--gd)}
.join{display:flex;align-items:center;gap:12px;padding:clamp(20px,3.25vw,48px);border-radius:15px;background:radial-gradient(ellipse 66% 125% at 100% 0,#643b984a,transparent),linear-gradient(108deg,#0c2331,#0a0c1a 65%);border:1px solid #a3d4ff42}
.join>div{flex:1}.join p{color:var(--mu);margin:12px 0 0}
.join h2{max-width:21ch}
@media(max-width:1220px){
 .finder kbd{display:none}.actions{gap:14px}
 .nav nav{gap:16px}
 #highlights a{grid-template-columns:90px minmax(0,1fr);gap:13px;font-size:16px}
}
@media(max-width:900px){
 .radar{grid-template-columns:1fr}
 .join{flex-wrap:wrap}.join>div{flex:1 1 100%;margin-bottom:10px}
 .join h2{max-width:none}
}
@media(max-width:600px){
 .nav .actions{gap:10px}
 .finder{border:0;background:none;min-width:32px;min-height:42px;padding:6px}
 .finder svg{width:20px}
 .globe-controls>span{display:none}
 .globe-controls{padding-right:22px}
 #highlights a{grid-template-columns:75px minmax(0,1fr);font-size:15px}
 #highlights img{height:70px}
 .join .btn{font-size:14px;padding:12px 14px;width:100%}
 .report-bar{gap:10px}
 .hours{font-size:10px}
 .filters button{font-size:12px}
}
@media(max-width:410px){
 .nav .actions{gap:5px}
 .nav .logo{font-size:18px;gap:6px}.nav .logo img{width:28px}
}
@media(max-width:360px){
 .nav .logo{font-size:16px;gap:4px}.nav .logo img{width:24px}
 .nav .actions{gap:4px}
 .nav .pro{padding:0 8px}.nav .pro:before{display:none}
}
/* Vista orbital. Las animaciones acompañan el movimiento de la página. */
:root{--bg:#020307;--ease:cubic-bezier(.19,1,.22,1)}
body{background:radial-gradient(ellipse 46% 530px at 80% 420px,#12355777,transparent),radial-gradient(ellipse 52% 460px at 71% 590px,#4824803b,transparent)}
header{background:#020409cf}
header:after{content:"";position:absolute;bottom:-1px;height:2px;left:0;right:0;transform:scaleX(var(--progress,0));transform-origin:left;background:linear-gradient(90deg,#72ffff,#aca2ff)}
.nav nav{gap:clamp(11px,1.66vw,25px)}
.hero{min-height:clamp(710px,calc(97svh - 120px),900px);padding:32px 0 24px;column-gap:18px}
.hero:before{transform:translate3d(0,var(--sky,0px),0)}
.hero:after{opacity:.52}
.intro h1{font-size:clamp(52px,6vw,91px);letter-spacing:-.067em;line-height:1;margin:24px 0 20px}
.intro h1 strong{background:linear-gradient(105deg,#bfffff,#79ebff 40%,#9faaff 78%,#c7aeff);background-clip:text}
.intro .lead{max-width:46ch;font-size:clamp(16px,1.24vw,18px)}
.mapwrap{width:min(100%,640px);max-height:640px}
.mapbox .mh{padding-inline:4%}
.sphere{inset:6.9%;box-shadow:-6px -8px 19px #54faff50,-24px -16px 83px #068fff55,12px 10px 40px #854cff61,0 0 100px #2e64ff20}
.sphere:before{content:"";position:absolute;z-index:1;pointer-events:none;inset:-2%;background:radial-gradient(ellipse 17% 2% at 50% 2%,#fff9,#76fdff3b 40%,transparent 90%);transform:rotate(-32deg);mix-blend-mode:screen}
#pins{position:absolute;inset:0;pointer-events:none;z-index:2}
#pins button,#pins a{pointer-events:auto}
.launch{margin-top:28px}
.launch a,.chapter,.chapter a,.ax-tools,.ax-select,.ax-tabs,.ax-links,.ax-actions,.ax-orbit,.ax-orbit>div,#ax-votes,#ax-follow{display:flex;align-items:center}
.launch a{position:relative;overflow:hidden;gap:13px;justify-content:flex-start;width:fit-content;background:#eafaff;color:#050c13;font:700 17px var(--display);letter-spacing:-.025em;border:1px solid #fff;text-decoration:none;border-radius:6px;padding:15px 21px;min-height:55px;transition:background .45s var(--ease),box-shadow .4s}
.launch a:hover{background:#99faff;box-shadow:0 0 42px #74eeff38}
.launch span{margin-left:12px;font-size:22px;transition:transform .45s var(--ease)}
.launch a:hover span{transform:translateX(6px)}
.launch svg{width:22px}
.ctas{gap:14px;margin:17px 0 20px}
.ctas .btn{min-height:40px;font:500 15px var(--display);border:0;box-shadow:none;padding:0;background:none;color:#def7ff;flex:none}
.ctas .btn.s{color:#77f8ff}
.ctas .btn.p:before{content:"";height:16px;width:1px;background:#7f9ebc6b;margin-right:6px}
.ctas .btn:hover,.ctas .btn:focus-visible{color:white;text-decoration:underline;text-underline-offset:6px}
.chapter{gap:24px;padding:0 0 25px}
.chapter i{height:1px;background:linear-gradient(90deg,#abe8ff57,#8aacff24);flex:1}
.chapter a{color:#adb6cb;gap:12px;font:500 11px var(--mono);letter-spacing:.1em;text-decoration:none;text-transform:uppercase;min-height:35px}
.chapter a:first-child,.chapter a:hover{color:var(--gd)}
.chapter span{font:500 18px var(--display)}
nav.discover{border-radius:6px}
nav.discover a:after{content:"";position:absolute;left:0;right:0;bottom:0;height:2px;transform:scaleX(0);transform-origin:left;background:linear-gradient(90deg,var(--gd),var(--cn));transition:transform .5s var(--ease)}
nav.discover a:is(:hover,:focus-visible):after{transform:scaleX(1)}
#board,#reto{scroll-margin-top:90px}
#reto{position:relative;isolation:isolate;min-height:480px;display:flex;align-items:center;margin:55px 0;padding:54px 5%;overflow:hidden;border-block:1px solid #acddff33;background:#03060b}
#reto:before,#reto:after{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none}
#reto:before{inset:-11% 0;background:url('/assets/iss040e090540.jpg') center 40%/cover no-repeat;transform:translate3d(0,var(--parallax,0px),0)}
#reto:after{background:linear-gradient(90deg,#02040afc,#030610db 34%,#04051136 77%,transparent),linear-gradient(0deg,#0006,transparent)}
.ax-daily{max-width:550px}
.ax-daily h2{font:700 clamp(36px,4.4vw,64px)/1.03 var(--display);letter-spacing:-.057em;margin:20px 0 16px;text-wrap:balance}
.ax-daily p,.ax-daily small{color:#c9d4df}
.ax-daily small{display:block;font-size:12px;margin-top:20px}
#ax-votes,#ax-follow{gap:12px;flex-wrap:wrap}
#ax-votes button{font:600 16px var(--display);background:#050810b3;color:#fff;border:1px solid #aac9db75;border-radius:6px;padding:14px 22px;cursor:pointer;transition:background .45s var(--ease)}
#ax-votes button:not(:disabled):hover,#ax-votes .wins{color:#001219;background:var(--gd)}
#ax-votes button:disabled{cursor:default}
#ax-follow a{font:600 15px var(--display);text-decoration:none;color:var(--gd)}
#ax-follow a:hover{text-decoration:underline}
#ax-answer:not(:empty){margin:16px 0;font-size:15px}
#ax-date{color:#c0ceec}
#atlas{z-index:1;min-width:0;width:100%;max-width:570px;padding-block:12px}
.ax-orbit,.in-atlas :is(.intro,.globe-controls,.mapbox .mh,.legend),.in-atlas .mapbox:not(.is-globe){display:none!important}
.in-atlas .ax-orbit{display:flex!important;justify-content:center;gap:16px;flex-wrap:wrap}
.ax-orbit span{font-size:12px;color:var(--mu2)}
.ax-orbit>div{gap:6px}
#atlas button,#ax-picker button,.ax-orbit button,#ax-market{padding:9px 12px;min-height:39px;color:#d9e6ff;border:1px solid #cae5ff38;font:500 14px var(--display);cursor:pointer;background:#99beff08;border-radius:6px}
#atlas button:hover,#atlas button[aria-pressed=true],#ax-picker button:hover,.ax-orbit button:hover,.ax-orbit button:focus-visible,#ax-market:hover{color:var(--gd);border-color:#8cfaff7a;background:#6fbfff14}
.ax-tools{gap:10px}
.ax-exit{font:500 14px var(--display);text-decoration:none;color:var(--mu);margin-right:auto}
.ax-choose span{display:none}
#ax-meta{margin:24px 0 9px}
#ax-name{font:700 clamp(44px,5.7vw,84px)/1.02 var(--display);margin:0;letter-spacing:-.062em;text-wrap:balance;overflow-wrap:anywhere}
#ax-name.long{font-size:clamp(30px,3.6vw,52px)}
#ax-money{font:500 14px/1.6 var(--mono);color:#bccee4;margin-top:10px}
#ax-money select,#ax-region{font:500 14px var(--display);padding:9px;background:#0a111d;color:#eff7ff;border:1px solid var(--bd);border-radius:6px;max-width:100%}
.ax-tabs{gap:6px;margin:24px 0 14px}
#ax-figures{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px}
#ax-figures small{display:block;color:#cdf4ff;font-size:12px;line-height:1.3}
#ax-figures strong{display:block;color:var(--gd);font:600 clamp(21px,2.4vw,34px)/1.4 var(--display);letter-spacing:-.035em;font-variant-numeric:tabular-nums}
#ax-figures>div+div :is(strong,small){color:#c9afff}
#ax-plot{position:relative;margin:12px 0 0 64px}
#ax-plot small{position:absolute;right:calc(100% + 6px);color:var(--mu2);font:11px var(--mono);white-space:nowrap}
#ax-top{top:0}#ax-bottom{bottom:18px}
@media(max-width:590px){#ax-plot{margin-left:54px}#ax-plot small{font-size:10px}}
#ax-plot svg{display:block;width:100%;height:clamp(90px,12vh,147px);background:repeating-linear-gradient(180deg,#9fcfff1d 0 1px,transparent 1px 25%)}
#ax-plot input{position:absolute;inset:0;margin:0;opacity:0;width:100%;height:100%;cursor:crosshair}
#ax-plot>div{display:flex;justify-content:space-between;color:var(--mu2);font:11px var(--mono);margin-top:4px}
#ax-plot:focus-within{outline:1px solid var(--gd);outline-offset:3px}
#ax-note,.ax-source,#ax-status{font:400 12px/1.6 var(--sans);color:#a0b1c6}
.ax-source{display:block;margin-top:13px}
.ax-links,.ax-actions{flex-wrap:wrap;gap:9px}
#ax-market{text-decoration:none}
.ax-actions{margin-top:18px}
#ax-status{color:#c6f3ff}
#ax-status input{width:100%}
#ax-picker{padding:24px;width:min(540px,94vw);margin:auto;border:1px solid #9fe8ff52;background:linear-gradient(150deg,#101a2a,#070a12 70%);color:white;border-radius:15px;max-height:94dvh}
#ax-picker::backdrop{background:#01050be3;backdrop-filter:blur(8px)}
#ax-picker .ax-tools,#ax-picker .ax-select{justify-content:space-between}
#ax-picker h2{font:600 27px/1.1 var(--display);letter-spacing:-.04em;margin:0}
#ax-picker #ax-close{font-size:25px;padding:0 12px}
#ax-filter{width:100%;font:500 17px var(--display);padding:15px;background:#060a12;color:white;border:1px solid #bfeaff46;border-radius:7px;margin:20px 0 14px}
#ax-count,#ax-picker small{font:12px/1.5 var(--sans);color:#adc2db}
#ax-results{margin:12px 0;overflow:auto;height:min(43dvh,410px);overscroll-behavior:contain;scrollbar-width:thin}
#ax-results button{width:100%;padding:12px;display:flex;text-align:left;align-items:center;gap:14px;border:0;border-bottom:1px solid #728baa30;background:transparent;font-size:16px;outline-offset:-3px}
#ax-results button>span:first-child{font-size:22px}
#ax-results button small{margin-left:auto;white-space:nowrap;font:11px var(--mono)}
#ax-results button:hover{background:#98f7ff0d}
#ax-picker>small{display:block}
@media(max-width:1160px){.nav nav{gap:12px}.nav nav a{font-size:13px}.nav{gap:12px}.nav .actions{gap:11px}.nav .pill{display:none}}
@media(max-width:960px){.nav nav{display:none}}
@media(max-width:900px){
 .hero{min-height:0;padding:28px 0}
 .hero:before{transform:none}
 .launch,.hero .intro .ctas{margin:0}
 .launch a,#atlas{margin:auto}
 .in-atlas .mapbox{max-width:480px}
 .hero .mapwrap{max-height:none}
 .chapter{gap:12px;flex-wrap:wrap}
 .chapter a{font-size:10px;letter-spacing:.03em}
 #reto{min-height:420px}
}
@media(max-width:740px){
 .hero{padding:22px 0;gap:14px}
 .hero .intro h1{font-size:clamp(28px,10.5vw,64px)}
 .intro .lead{font-size:15px}
 .launch a{margin:0;font-size:15px;gap:10px;padding:10px 14px;min-height:46px}
 .launch svg{width:19px}
 .hero .intro .ctas{gap:10px;margin-top:-8px}
 .ctas .btn{font-size:14px;min-height:36px}
 .ctas .btn.p:before{margin-right:2px}
 .mapbox{margin:0 auto}
 #atlas{padding:0}
 #ax-name{font-size:clamp(32px,10.5vw,48px)}
 #ax-name.long{font-size:32px}
 #ax-meta{margin-top:18px}
 #ax-plot svg{height:96px}
 #atlas button,#ax-market,.ax-orbit button{font-size:13px;padding:8px}
 .ax-tools,.ax-actions,.ax-links{gap:6px}
 .ax-actions .btn{font-size:14px;min-height:44px;padding:10px 14px}
 .ax-tabs{margin:15px 0}
 .in-atlas .ax-orbit{gap:8px;padding-right:35px}
 #ax-picker{padding:17px}
 #ax-results button{padding:10px 4px;gap:8px}
 #ax-results button small{font-size:10px}
 #reto{padding:110px 20px 35px;min-height:430px;margin:32px 0}
 #reto:after{background:linear-gradient(0deg,#030710 2%,#040914e6 50%,#04091422)}
 #reto:before{background-position:center 70%;background-size:cover}
 #ax-votes button{padding:11px;font-size:14px}
 .chapter a:nth-last-child(2),.chapter a:last-child{display:none}
 .chapter{padding-right:38px}
 .hero .intro .ctas{justify-content:flex-start}
 .ax-actions .btn{white-space:nowrap}
}
@media(max-width:379px){
 .nav .actions{gap:4px}
 .launch a{font-size:14px;padding:8px 11px;gap:7px}
 .launch span{margin-left:3px}
 .ctas .btn{font-size:13px}
 .hero .intro .ctas{gap:6px}
 #atlas button,.ax-exit,#ax-market{font-size:12px}
 .ax-actions .btn{font-size:13px;padding:9px 11px}
}
@media(prefers-reduced-motion:no-preference){
 .intro h1.in{animation:cinema-title 1.08s var(--ease) both}
 .hero .mapbox.in{animation:cinema-earth 1.3s var(--ease) both}
 .hero .orbit{animation:cinema-orbit 1.6s var(--ease) both}
 .hero .lead.in,.hero .launch.in,.hero .ctas.in{animation-duration:.75s}
 .chapter span{animation:descend 2.3s ease-in-out infinite}
 #ax-plot path[fill="none"]{animation:line-draw .65s var(--ease) both}
 @keyframes line-draw{from{stroke-dasharray:1000;stroke-dashoffset:1000}to{stroke-dasharray:1000;stroke-dashoffset:0}}
 @keyframes cinema-title{from{opacity:.2;transform:translateY(25px);clip-path:inset(0 0 45% 0)}to{opacity:1;transform:none;clip-path:inset(-4%)}}
 @keyframes cinema-earth{from{opacity:.3;transform:translateY(18px) scale(.96)}to{opacity:1;transform:none}}
 @keyframes cinema-orbit{from{opacity:0;transform:rotate(-19deg) scale(.85)}to{opacity:1;transform:none}}
 @keyframes descend{50%{transform:translateY(5px)}}
}
@media(forced-colors:active){.intro h1 strong{color:CanvasText}}
/* Exportar una comparación o un duelo */
#post{color:#f4f7ff;background:linear-gradient(145deg,#111a2c,#080b12 60%);border:1px solid #85dfff50;border-radius:18px;width:min(812px,95vw);max-height:94dvh;overscroll-behavior:contain;padding:24px}
#post::backdrop{background:#020309dc;backdrop-filter:blur(12px)}
.post-bar,.post-pick,.post-buttons,#post-quiz,#post button,#post-save{display:flex;align-items:center;justify-content:center;gap:10px}
.post-bar{justify-content:space-between;margin-bottom:18px}
.post-bar h2{font:600 clamp(21px,3vw,30px)/1.12 var(--display);letter-spacing:-.045em;margin:0}
#post button,#post-save,#ax-invite{font:500 15px var(--display);cursor:pointer;color:#ecf7ff;text-decoration:none;border:1px solid #b1ccff41;background:#bbccff06;border-radius:8px;min-height:45px;padding:10px 13px}
#post #post-close{font:400 26px var(--sans);border:0;min-height:36px;padding:0 10px}
.post-layout{display:grid;grid-template-columns:1.08fr 1fr;align-items:center;gap:28px}
.post-preview{height:min(56dvh,482px);background:#040711;border-radius:9px;overflow:hidden;display:grid;place-items:center;border:1px solid #92aee52b}
.post-preview canvas{width:100%;height:100%;min-height:0;object-fit:contain;display:block}
.post-options small{font:500 11px var(--mono);letter-spacing:.13em;color:var(--mu2)}
.post-pick{margin-top:8px}
#post .post-pick button{flex:1;flex-wrap:wrap;font-size:14px;gap:4px 8px}
#post .post-pick span{font:11px var(--mono);opacity:.8}
#post :is(button,a):hover,#post button[aria-pressed=true],#ax-invite:hover{background:#72f1ff10;color:var(--gd);border-color:#72f1ff80}
#post-quiz{justify-content:flex-start;margin:14px 0;font:500 15px var(--display);cursor:pointer}
#post-quiz input{width:18px;height:18px;accent-color:var(--gd);margin:0}
#post-desc{color:#c4d2e5;font-size:14px;overflow-wrap:anywhere}
.post-buttons{flex-wrap:wrap}
.post-buttons :is(button,a){flex:1 1 132px;white-space:nowrap}
#post #post-save{background:var(--gd);color:#061119;font-weight:700}
#post #post-save:not([href]){opacity:.55;pointer-events:none}
#post #post-file{flex-basis:100%}
#post-result{display:block;margin-top:12px;font-size:13px;color:var(--gd)}
#post-result input{width:100%;color:white;background:#0b1320;border:1px solid var(--bd);padding:9px}
.post-credit{font-size:12px;color:var(--mu2);margin:0}
#ax-invite{margin-top:18px;color:#9ffaff;min-height:40px}
#ax-image{color:var(--gd)!important}
#ax-actual{color:var(--gd);font:500 14px var(--display);margin-left:16px}
@media(max-width:690px){
 #post{padding:16px;width:min(95vw,435px)}
 .post-layout{grid-template-columns:minmax(0,1fr);gap:12px}
 .post-preview{height:clamp(185px,37dvh,350px)}
 .post-bar{margin-bottom:12px}
 #post-quiz,#post-desc{margin:9px 0;font-size:13px}
 #post button,#post-save{font-size:13px;min-height:40px;padding:8px}
 .post-pick{margin-top:4px}
 .post-options>small{display:none}
 .post-buttons{gap:6px}
}
@media(max-width:375px) and (max-height:700px){
 #post{padding:12px}
 #post .post-pick button{gap:2px 5px;padding:5px}
 .post-preview{height:clamp(144px,29dvh,196px)}
 .post-layout{gap:7px}
 .post-buttons :is(button,a){flex-basis:116px}
}
@media(prefers-reduced-motion:no-preference){
 #post[open]{animation:rise .32s var(--ease)}
}

/* Portada México (28/12/2026): el botón de Telegram es un botón lleno, visible sin bajar en el celular. */
.ctas .btn.tg{background:var(--gd);color:var(--ink);padding:12px 20px;border-radius:8px;min-height:46px;font:600 15px var(--sans);box-shadow:inset 0 1px #e4ffffbd}
.ctas .btn.tg:hover,.ctas .btn.tg:focus-visible{background:#c9fcff;color:var(--ink);text-decoration:none}
@media(max-width:740px){.hero .intro .ctas{flex-wrap:wrap;gap:10px;margin:2px 0 4px}.ctas .btn.tg{flex:1 1 100%;justify-content:center;font-size:15px}.ctas .btn.tg+.btn.p:before{display:none}}
</style></head><body id="inicio">
<header><div class="nav"><a class="logo" href="/"><img src="/assets/logo-mark-light.svg" alt="" width="30" height="30"><span>Lana <em>con</em> Café</span></a>
<nav><a href="#paises-del-mundo">Países</a><a href="/dolar-hoy">Dólar hoy</a><a href="/cetes-hoy">CETES hoy</a><a href="/herramientas">Herramientas</a></nav><div class="actions"><button class="finder" hidden aria-label="Buscar en Lana con Café" aria-haspopup="dialog" aria-keyshortcuts="Control+k Meta+k"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg><kbd>⌘ K</kbd></button><a class="world-link" href="/mundo.html"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4" ry="10"/><path d="M2 12H22"/></svg>Mundo</a>${real ? `<a class="pill" href="/go/canal?s=portada" rel="noopener">TELEGRAM</a>` : `<span class="pill">VISTA PREVIA</span>`}<a class="pro" href="/precios.html">Pro</a></div></div></header>
<dialog id="find" aria-label="Buscar en Lana con Café">
 <div><input type="search" aria-label="Buscar una herramienta o sección" placeholder="Buscar dólar, retiro, noticias…" autocomplete="off"><button aria-label="Cerrar buscador">×</button></div>
 <nav aria-label="Resultados de búsqueda"></nav>
</dialog>
<dialog id="post" aria-labelledby="post-title">
 <div class="post-bar"><h2 id="post-title">Comparte la gráfica</h2><button id="post-close" aria-label="Cerrar">×</button></div>
 <div class="post-layout">
  <div class="post-preview"><canvas aria-label="Vista previa de la publicación" role="img"></canvas></div>
  <div class="post-options">
   <small>FORMATO</small>
   <div class="post-pick"><button data-size="feed" aria-pressed="true">Publicación <span>4:5</span></button><button data-size="story" aria-pressed="false">Historia <span>9:16</span></button></div>
   <label id="post-quiz"><input type="checkbox"> Publicar como reto</label>
   <p id="post-desc"></p>
   <div class="post-buttons">
    <button id="post-file" hidden>Compartir imagen</button>
    <a id="post-save" download>Descargar PNG</a>
    <button id="post-copy">Copiar enlace</button>
   </div>
   <output id="post-result" aria-live="polite"></output>
   <p class="post-credit"><a href="/assets/atlas-licenses.txt" rel="noopener" target="_blank">Datos y licencias</a> · Generado en tu dispositivo.</p>
  </div>
 </div>
</dialog>
<main class="wrap">
<section class="hero"><div class="intro">${nueva ? `<div class="kick in">MÉXICO · DATOS OFICIALES</div>
<h1 class="in d1">El pulso de tu <b>dinero</b> <span>en <strong>México</strong></span></h1>
<p class="lead in d2">El dólar, la tasa de Banxico y la inflación del INEGI, cada dato con su fuente oficial y su fecha. Explicado con el primer café.</p>
<div class="ctas in d3"><a class="btn s tg" href="/go/canal?s=portada" rel="noopener">☕ Únete gratis en Telegram</a><a class="btn p" href="/herramientas">Calculadoras →</a></div>
${mexicoHoyHtml(mx)}
<p class="aviso in d3">Información, no asesoría financiera.</p>` : `<div class="kick in">LATINOAMÉRICA · DATOS OFICIALES</div>
<h1 class="in d1">El pulso del <b>dinero</b> <span>en <strong>Latinoamérica</strong></span></h1>
<p class="lead in d2">Dólar, tasas de los bancos centrales e inflación de la región en un solo lugar, cada dato con su fuente oficial y su fecha. Explicado con el primer café.</p>`}
<div class="launch in d3"><a href="#paises-del-mundo" id="ax-open"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4.6" ry="10"/><path d="M2 12h20M4 6q8 4 16 0M4 18q8-4 16 0"/></svg>Explorar 250 países y territorios <span>→</span></a></div>
${nueva ? "" : `<div class="ctas in d3"><a class="btn s" href="/herramientas">Calculadoras →</a><a class="btn p" href="/go/canal?s=portada" rel="noopener">☕ Únete gratis en Telegram</a></div>`}
<div class="trust in d4"><span><b>${nueva && datos ? conDolar : 5}</b> ${nueva ? "países de la región con dólar oficial" : "países con dólar oficial"}</span><span><b>100 %</b> fuentes oficiales</span><span>Se revisa cada <b>30 min</b></span></div></div>
<section id="atlas" hidden aria-label="Atlas económico internacional">
 <div class="ax-tools"><a class="ax-exit" href="#inicio">← Portada</a><button class="ax-choose" type="button">Buscar país <span>⌕</span></button><button type="button" class="ax-pin" aria-pressed="false">Guardar</button></div>
 <div id="ax-card">
  <p id="ax-meta" class="overline"></p>
  <h2 id="ax-name" aria-live="polite"></h2>
  <div id="ax-money"></div>
  <div class="ax-tabs">
   <button data-indicator="gdp" aria-pressed="true">Crecimiento del PIB</button>
   <button data-indicator="cpi" aria-pressed="false">Inflación</button>
  </div>
  <div id="ax-figures"></div>
  <div id="ax-plot" hidden>
   <small id="ax-top"></small><small id="ax-bottom"></small>
   <svg viewBox="0 0 500 118" preserveAspectRatio="none" aria-hidden="true"></svg>
   <input type="range" min="0" max="10" value="10" aria-label="Año de referencia">
   <div><span>2015</span><span>2020</span><span>2025</span></div>
  </div>
  <p id="ax-note"></p>
  <div class="ax-links">
   <button class="ax-compare" type="button">+ Comparar</button>
   <button type="button" id="ax-remove" hidden>Quitar</button>
   <button type="button" id="ax-share">Compartir →</button>
   <button type="button" id="ax-image" hidden>Crear imagen</button>
   <a id="ax-market" hidden></a>
  </div>
  <output id="ax-status"></output>
  <div class="ax-actions"><a class="btn s" id="ax-calc" href="/mundo.html#cuentas">Calculadoras →</a><a class="btn p" href="/precios.html">Conocer Pro</a></div>
  <small class="ax-source">Tasas anuales · <a id="ax-source" href="https://datos.bancomundial.org/" rel="noopener" target="_blank">Banco Mundial</a> · <a href="/assets/atlas-licenses.txt" target="_blank" rel="noopener">Fuentes y licencias</a></small>
 </div>
</section>
<dialog id="ax-picker" aria-labelledby="ax-title">
 <div class="ax-tools"><h2 id="ax-title">Explora el mundo</h2><button aria-label="Cerrar" id="ax-close" type="button">×</button></div>
 <input type="search" id="ax-filter" placeholder="País, territorio o moneda" aria-label="País, territorio o moneda" autocomplete="off">
 <div class="ax-select"><select id="ax-region" aria-label="Filtrar por continente"><option value="">Todo el mundo</option></select><output id="ax-count"></output></div>
 <div id="ax-results"></div>
 <small>249 códigos ISO 3166-1 y Kosovo (XK). La cobertura de los indicadores varía según la fuente.</small>
</dialog>
<div class="mapbox in d2"><div class="mh"><h3><span class="dot"></span>Mapa en vivo</h3><span class="clock-label">Hora local · Elige una ciudad</span><div class="tabs" role="tablist" aria-label="Qué dato ver en el mapa"><button role="tab" data-m="dolar" class="on" aria-selected="true">Dólar</button><button role="tab" data-m="tasa" aria-selected="false">Tasa</button><button role="tab" data-m="inflacion" aria-selected="false">Inflación</button></div></div>
<div class="mapwrap" id="mapwrap">
<div id="planet" hidden>
 <div class="sphere"><canvas tabindex="0" role="img" aria-label="Tierra de noche. Arrastra o usa las flechas izquierda y derecha para girar. Inicio para centrar."></canvas></div>
 <svg class="orbit" viewBox="0 0 600 600" fill="none" aria-hidden="true">
  <defs><linearGradient id="trail"><stop stop-color="#78faff"/><stop offset=".55" stop-color="#749eff" stop-opacity=".45"/><stop offset="1" stop-color="#cc96ff"/></linearGradient></defs>
  <g stroke="url(#trail)"><circle cx="300" cy="300" r="270" opacity=".34" stroke-dasharray="270 14 53 5 3 5 70 160"/>
   <circle cx="300" cy="300" r="282" opacity=".6" stroke-dasharray="1 12" stroke-width="4"/>
   <path d="M51 346C-95 491 208 476 435 336S576 139 541 150" transform="rotate(-5 300 300)" opacity=".6"/>
   <path d="M33 349C-25 453 192 466 416 342S601 153 531 145" transform="rotate(-5 300 300)" opacity=".28"/>
  </g>
  <g fill="white"><circle class="spark" cx="114" cy="462" r="3.5"/><circle class="spark" cx="528" cy="154" r="2.6"/></g>
 </svg>
 <div id="pins"></div>
</div><svg class="orb" viewBox="0 0 600 600" aria-hidden="true" focusable="false" fill="none">
 <defs>
  <radialGradient id="night" cx=".57" cy=".57" r=".58">
   <stop stop-color="#030408"/><stop offset=".59" stop-color="#090d16"/>
   <stop offset=".86" stop-color="#0d1a28"/><stop offset=".972" stop-color="#1b4351"/><stop offset="1" stop-color="#76dce7"/>
  </radialGradient>
  <linearGradient id="rim" x2=".82" y2="1">
   <stop stop-color="#efffff"/><stop offset=".24" stop-color="#70f3ff"/>
   <stop offset=".53" stop-color="#5478a9" stop-opacity=".27"/><stop offset="1" stop-color="#b595ff" stop-opacity=".86"/>
  </linearGradient>
  <pattern id="matrix" patternUnits="userSpaceOnUse" width="7" height="7"><circle cx="3" cy="3" r=".85" fill="#a2d8ff" opacity=".3"/></pattern>
 </defs>
 <circle cx="300" cy="300" r="265" fill="url(#night)"/>
 <circle cx="300" cy="300" r="265" fill="url(#matrix)" stroke="url(#rim)" stroke-width="1.8"/>
 <g stroke="#97d6fa" stroke-opacity=".19" stroke-width=".85" transform="rotate(-20 300 300)">
  <ellipse cx="300" cy="300" rx="68" ry="265"/><ellipse cx="300" cy="300" rx="133" ry="265"/>
  <ellipse cx="300" cy="300" rx="190" ry="265"/><ellipse cx="300" cy="300" rx="233" ry="265"/>
  <ellipse cx="300" cy="300" rx="257" ry="265"/>
  <path d="M35 300H565M43 235Q300 263 557 235M43 365Q300 393 557 365M68 172Q300 215 532 172M68 428Q300 471 532 428M111 115Q300 167 489 115M111 485Q300 537 489 485M168 71Q300 116 432 71M168 529Q300 574 432 529"/>
 </g>
 <circle cx="300" cy="300" r="275" stroke="url(#rim)" opacity=".7" stroke-dasharray="1 7" stroke-width="5"/>
 <circle cx="300" cy="300" r="283" stroke="url(#rim)" opacity=".38" stroke-dasharray="268 150 410 50"/>
 <g stroke="#9cf8ff" opacity=".75"><path d="M5 300H26M574 300H595M300 5V26M300 574V595"/></g>
</svg>
<svg class="map" id="map" viewBox="0 0 ${MAPA_W} ${MAPA_H}" aria-label="Mapa de Latinoamérica"><defs><linearGradient id="arcg" x1="0" x2="1"><stop offset="0" stop-color="#70ffff" stop-opacity=".9"/><stop offset="1" stop-color="#ba8aff" stop-opacity=".95"/></linearGradient>
<pattern id="land" width="6" height="6" patternUnits="userSpaceOnUse">
  <rect width="6" height="6" fill="#26254c" fill-opacity=".82"/><circle cx="3" cy="3" r="1.15" fill="#b0aeff" fill-opacity=".72"/>
</pattern></defs><path class="grat" d="${grat}"/><g id="paises">${paths}</g><g id="arcs"></g><g id="pings"></g></svg>
<div id="chips"></div><div id="tip" class="tip" hidden></div><button id="reset" class="reset" hidden>← Toda la región</button></div>
<div class="globe-controls" hidden>
 <div><button data-mode="globe" aria-pressed="true">Globo 3D</button><button data-mode="markets" aria-pressed="false">Bolsas</button><button data-mode="atlas" aria-pressed="false">Mapa</button></div>
 <span>↔ Arrastra para girar</span>
 <button id="center-earth" aria-label="Centrar en Latinoamérica"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/><path d="M12 0v5m0 14v5M0 12h5m14 0h5"/></svg>Centrar</button>
</div>
<div class="ax-orbit"><div><button id="ax-prev" aria-label="País anterior">←</button><button id="ax-center">Centrar</button><button id="ax-next" aria-label="País siguiente">→</button></div><span>Toca un punto o gira la Tierra</span></div>
<div class="legend" id="legend"></div></div>
</section>
<div class="chapter"><a href="#reto">Reto del día <span>↓</span></a><i></i><a href="#board">Dólar hoy</a><a href="#pulso">Actualidad</a><a href="#videos">Videos</a></div>
<nav class="discover" aria-label="Explorar"><a href="/mundo.html#mercados"><svg viewBox="0 0 30 30" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 25h24M6 20v-7m6 7V9m6 11v-4m6 4V8M3 9l9-5 6 6 9-7"/></svg>Mercados mundiales <span>→</span></a><a href="/mundo.html#noticias"><svg viewBox="0 0 30 30" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 5h21v20H5a3 3 0 0 1-3-3V10h4v12m5-12h11m-11 5h11m-11 5h6"/></svg>Noticias globales <span>→</span></a><a href="/mundo.html#cuentas"><svg viewBox="0 0 30 30" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3h16a2 2 0 0 1 2 2v20a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM10 9h10m-10 6h1m4 0h1m4 0h1m-11 6h1m4 0h1m4 0h1"/></svg>Calculadoras globales <span>→</span></a><a href="#videos"><svg viewBox="0 0 30 30" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 4h14q6 0 6 6v10q0 6-6 6H8q-6 0-6-6V10q0-6 6-6Zm4 6 8 5-8 5Z"/></svg>Videos <span>↓</span></a></nav>
<div class="tape"><div class="tradingview-widget-container"><div class="tradingview-widget-container__widget"></div>
<script src="https://s3.tradingview.com/external-embedding/embed-widget-ticker-tape.js" async>${tv}</script></div>
<small>Índices de TradingView: cambio en el día con el retraso de cada bolsa (no es tiempo real). El dólar de esta cinta es el precio de mercado; el del tablero es el tipo de cambio oficial que publica cada banco central, por eso pueden no coincidir.</small></div>
<section class="grid">
<div class="glass board in d2" id="board"><div class="bh"><h2><span class="dot"></span>Dólar hoy en la región</h2><small id="act">${datos ? "Revisado " + new Date(datos.actualizado - 6 * 3600_000).toISOString().slice(11, 16) + " h (CDMX)" : "Cargando…"}</small></div>
<div id="rows">${datos ? filasRegionHtml(datos.paises) : `<p class="soon">Cargando datos oficiales…</p>`}</div>
<p class="note">Cambio contra el día hábil anterior, con el dato oficial de cada banco central. La cinta de arriba mide el mercado durante el día, por eso a veces va en otra dirección.</p></div>
<div class="glass card in d3" id="det" aria-live="polite">${datos ? fichaMexicoHtml(mx) : `<p class="soon">Cargando datos oficiales…</p>`}</div>
<aside id="noticias" class="glass news in d4" aria-live="polite"><h3><span class="dot"></span>Noticias</h3><ul id="news"></ul><p class="note">Con 15 minutos de retraso. Al instante en el canal de Telegram.</p></aside>
</section>
<section id="reto" aria-labelledby="reto-title" hidden>
 <div class="ax-daily">
  <div class="overline"><span id="ax-kind">Reto del día</span> <span id="ax-date"></span></div>
  <h2 id="reto-title">¿Qué economía creció más?</h2>
  <p id="ax-question"></p>
  <div id="ax-votes"></div>
  <div id="ax-answer" aria-live="polite"></div>
  <div id="ax-follow" hidden>
   <a id="ax-review">Compara los dos países →</a>
   <a href="/go/canal?s=portada" rel="noopener">Sigue el canal gratis →</a>
  </div>
  <div><button type="button" id="ax-invite">Retar a alguien →</button><a id="ax-actual" href="#reto" hidden>Reto de hoy</a></div>
  <small>Fuente: <a id="quiz-source" href="https://datos.bancomundial.org/indicador/NY.GDP.MKTP.KD.ZG" rel="noopener" target="_blank">Banco Mundial</a><span id="ax-timer"> · Nuevo reto cada día a las 00:00 UTC.</span></small>
 </div>
</section>
<section class="radar" id="pulso" aria-label="Actualidad financiera">
 <div class="report glass">
  <div class="overline">Cobertura · Últimas 24 h</div>
  <h2>Ritmo de las noticias</h2>
  <div id="chart-message" class="note">Cargando actividad…</div>
  <div id="activity" hidden>
   <div class="report-bar"><strong id="story-count"></strong><div class="filters">
    <button data-series="n" aria-pressed="true">Todas</button><button data-series="hot" aria-pressed="false">Alto impacto</button>
   </div></div>
   <div class="plot">
    <svg viewBox="0 0 460 140" preserveAspectRatio="none" aria-hidden="true">
     <defs>
      <linearGradient id="series-stroke"><stop stop-color="#bc99ff"/><stop offset="1" stop-color="#58faff"/></linearGradient>
      <linearGradient id="series-area" x2="0" y2="1"><stop stop-color="#56e7ff" stop-opacity=".37"/><stop offset="1" stop-color="#816bff" stop-opacity=".025"/></linearGradient>
     </defs>
     <path d="M0 10H460M0 50H460M0 90H460M0 130H460" stroke="#acc9fa30" stroke-dasharray="3 5"/>
     <path id="area" fill="url(#series-area)"/>
     <path id="trace" stroke="url(#series-stroke)" fill="none" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    </svg>
    <div class="axis-max" aria-hidden="true"></div><div class="axis-min" aria-hidden="true">0</div><div class="crosshair"></div>
    <input type="range" aria-label="Hora de las noticias" min="0" max="23" value="23" step="1">
   </div>
   <div class="hours"></div><output id="interval"></output>
   <p class="note">Noticias por hora en tu zona horaria. «Todas» incluye impacto 2 a 5. «Alto impacto» incluye 4 y 5.</p>
  </div>
  <a class="pro-note" href="/precios.html">Recibe alertas con Pro →</a>
 </div>
 <div class="trending glass"><div class="overline">Últimos 3 días</div><h2>Lo más leído</h2>
  <div id="highlights"></div><a href="/mundo.html#noticias">Más noticias del mundo →</a>
 </div>
</section>
<section id="videos" data-world-videos="3" class="home-reels">
 <div><h2>Lana con Café en video</h2><a data-channel target="_blank" rel="noopener" hidden>Ver el canal →</a></div>
 <div class="reel-list" aria-live="polite">${nueva ? videosHtml(vids) : "Cargando videos…"}</div>
 <div class="discover"><a href="/mundo.html#videos">Ver más videos →</a></div>
</section>
<section class="join">
 <div><h2>El café se disfruta más en compañía.</h2><p>Elige el canal gratuito o descubre las alertas personalizadas de Pro.</p></div>
 <a class="btn s" href="/go/canal?s=portada" rel="noopener">Únete gratis en Telegram</a><a class="btn p" href="/precios.html">Explora Pro →</a>
</section>
</main>
<section id="ediciones" class="wrap mas"><a class="glass" href="/edicion.html"><b>📰 Newsletter del día</b><span>La edición de hoy, lunes a viernes a las 5:17 a.m.</span></a><a class="glass" href="/guia"><b>📘 Guía gratis</b><span>Tu primera inversión en México.</span></a><a class="glass" href="/precios.html"><b>⚡ Plan Pro</b><span>Alertas al instante y radar personal.</span></a><a class="glass" href="/herramientas"><b>🧮 Calculadoras</b><span>CETES, inflación y más.</span></a></section>
<footer><nav class="fl"><a href="/go/canal?s=portada" rel="noopener">Telegram</a><a href="/mercados.html">Mercados</a><a href="/dolar-hoy">Dólar hoy</a><a href="/bitcoin-hoy">Bitcoin hoy</a><a href="/cetes-hoy">CETES hoy</a><a href="/calculadora-inflacion">Calculadora de inflación</a><a href="/herramientas">Herramientas</a><a href="/guia">Guía</a><a href="/edicion.html">Newsletter</a><a href="/nosotros.html">Quiénes somos</a><a href="/reembolsos.html">Reembolsos</a><a href="/rss.xml">RSS</a></nav>
<p>Información con fines educativos. No es asesoría financiera ni fiscal. Titulares enlazan a sus fuentes originales; resúmenes de redacción propia. Índices: TradingView. · México, Colombia, Argentina, Perú, Chile y Brasil ya tienen datos; Ecuador, El Salvador y Panamá usan el dólar; los demás países llegan pronto.</p>
<p>Textura de la Tierra nocturna de <a href="https://www.solarsystemscope.com/textures/" rel="noopener">Solar System Scope</a>, basada en datos de la NASA · <a href="https://creativecommons.org/licenses/by/4.0/" rel="license">CC BY 4.0</a> · Proyección y color adaptados. Costas de <a href="https://www.naturalearthdata.com/" rel="noopener">Natural Earth</a>. Foto de la estación espacial · <a href="https://images.nasa.gov/details/iss040e090540" rel="noopener">NASA, ISS040-E-090540</a>. <a href="/assets/atlas-licenses.txt">Fuentes del atlas</a>.</p><p><a href="#paises-del-mundo">Explorar el atlas económico mundial</a> · <a href="#reto">Reto del día</a></p></footer><script src="/config.js" defer></script><script src="/app.js?v=duelo1" defer></script>${real || nueva ? `<script src="/cafecito.js" defer></script>` : ""}
<script>
(function(){
var D={},sel="MX",CAP=${JSON.stringify(CAP)},VB0=[0,0,${MAPA_W},${MAPA_H}],vb=VB0.slice(),metric="dolar",M2=true,BAND=${JSON.stringify(BANDERA)},MNOM=${JSON.stringify(MONEDA_NOM)},NOM=${JSON.stringify({ ...nombres, ...extra })};
var fmt=function(v,d){return v.toLocaleString("es-MX",{minimumFractionDigits:d,maximumFractionDigits:d})};
var MES=["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
function fe(f){var b=String(f).split("/");if(b.length===3&&!isNaN(+b[1]))return (+b[0])+" "+MES[+b[1]-1]+" "+b[2];var p=String(f).split("-");if(p.length<2||isNaN(+p[1]))return f;return p.length>2?(+p[2])+" "+MES[+p[1]-1]+" "+p[0]:MES[+p[1]-1]+" "+p[0]}
var MAXF="";function iso(f){var b=String(f).split("/");return b.length===3?b[2]+"-"+b[1]+"-"+b[0]:String(f).slice(0,10)}
/* MAXF es la fecha más común entre los países (Colombia publica la TRM con la fecha en que rige, un día adelante). Un dólar con fecha anterior es el último que publicó su banco central (p. ej. el BCRP marca «n.d.» en días recientes). */
function viejo(x){return MAXF&&x&&iso(x.fecha)<MAXF?"último dato publicado · ":""}
function dd(v){return v<100?4:2}
function pct(x){if(!x||x.previo==null||!x.previo)return null;return (x.valor-x.previo)/x.previo*100}
/* Dólar: cambio en %. Tasas e inflación: cambio en puntos (de 5.25 % a 6.27 % son +1.02 puntos, no +19 %). */
function chg(x,pts){if(!x||x.previo==null)return"";var q=pts?x.valor-x.previo:pct(x);if(q===null)return"";var u=pts?" pts":" %";
 if(Math.abs(q)<0.005)return'<span class="eq">= sin cambio</span>';return q>0?'<span class="u">▲ +'+fmt(q,2)+u+'</span>':'<span class="d">▼ −'+fmt(-q,2)+u+'</span>'}
/* Cuenta de 0 al valor. El reloj de la animación puede marcar un poco antes del arranque: se limita a 0..1 para no pasar por negativos. */
function cuenta(el){var fin=+el.dataset.v,dec=+el.dataset.d,suf=el.dataset.s||"",t0=null;if(matchMedia("(prefers-reduced-motion:reduce)").matches){el.textContent=fmt(fin,dec)+suf;return}
 requestAnimationFrame(function f(t){if(t0===null)t0=t;var k=Math.max(0,Math.min(1,(t-t0)/900));el.textContent=fmt(fin*(1-Math.pow(1-k,4)),dec)+suf;if(k<1)requestAnimationFrame(f)})}
function fila(lbl,x,dec,suf,pts,vs){if(!x)return'<div class="row"><div class="k"><span>'+lbl+'</span></div><div class="soon">Pronto</div></div>';
 var c=chg(x,pts);return'<div class="row"><div class="k"><span>'+lbl+'</span>'+(c?'<span class="c">'+c+'<small>'+vs+'</small></span>':'')+'</div><div class="v" data-v="'+x.valor+'" data-d="'+dec+'" data-s="'+suf+'">'+fmt(x.valor,dec)+suf+'</div><div class="s"><a href="'+x.url+'" rel="noopener">'+x.fuente+'</a> · '+(lbl.indexOf("Dólar")===0?viejo(x):'')+fe(x.fecha)+'</div></div>'}
function pinta(){var p=D[sel],det=document.getElementById("det");
 document.querySelectorAll("#paises path").forEach(function(e){e.classList.toggle("sel",e.dataset.id===sel)});
 document.querySelectorAll(".br").forEach(function(e){e.classList.toggle("sel",e.dataset.id===sel)});
 if(!p){det.innerHTML='<div class="flag">🌎</div><h2>'+(NOM[sel]||sel)+'</h2><div class="sub">Llega pronto</div><p class="soon">Estamos conectando su banco central como fuente oficial.</p>';return}
 if(p.usd){det.innerHTML='<div class="flag">'+(BAND[p.id]||"🌎")+'</div><h2>'+p.nombre+'</h2><div class="sub">Moneda oficial: dólar estadounidense · USD</div><p class="soon">No tiene tipo de cambio propio: sus precios ya están en dólares. Su banco central y su inflación llegan pronto.</p>';return}
 var dol=p.dolar?dd(p.dolar.valor):2;
 det.innerHTML='<div class="flag">'+(BAND[p.id]||"")+'</div><h2>'+p.nombre+'</h2><div class="sub">'+(MNOM[p.id]||"Pesos")+' por dólar · '+p.moneda+'</div>'
  +fila(p.id==="MX"?"Dólar oficial (FIX)":"Dólar oficial",p.dolar,dol,"",false,"vs. día hábil anterior")+(p.id==="AR"?fila("Dólar blue",p.blue,2,"",false,"vs. día anterior"):"")
  +fila("Tasa del banco central",p.tasa,2," %",true,"vs. dato anterior")+fila("Inflación anual",p.inflacion,2," %",true,"vs. mes anterior");
 det.querySelectorAll(".v[data-v]").forEach(cuenta)}
function elegir(id,ir){sel=id;pinta();if(M2)zoom(id);if(ir||innerWidth<760)document.getElementById("det").scrollIntoView({behavior:"smooth",block:"start"})}
var map=document.getElementById("map");
map.addEventListener("click",function(e){var t=e.target.closest("#paises path");if(t)elegir(t.dataset.id)});
/* ---- Mapa en vivo: capas (dólar, tasa, inflación), etiquetas, arcos, ficha al pasar el ratón y acercamiento ---- */
var wrap=document.getElementById("mapwrap"),chips=document.getElementById("chips"),tip=document.getElementById("tip"),reset=document.getElementById("reset"),NS="http://www.w3.org/2000/svg";
var MET={dolar:{t:"Dólar",vs:"vs. día hábil anterior"},tasa:{t:"Tasa del banco central",vs:"vs. dato anterior"},inflacion:{t:"Inflación anual",vs:"vs. mes anterior"}};
function dato(p,m){return p?p[m]:null}
function vtxt(m,x){return m==="dolar"?fmt(x.valor,dd(x.valor)):fmt(x.valor,2)+" %"}
function ctxt(m,x){var c=chg(x,m!=="dolar");return c}
function colorea(){var ids=Object.keys(D),max=0.01,lo=1e9,hi=-1e9;
 ids.forEach(function(id){var x=dato(D[id],metric);if(!x)return;if(metric==="dolar"){var q=pct(x);if(q!==null)max=Math.max(max,Math.abs(q))}else{lo=Math.min(lo,x.valor);hi=Math.max(hi,x.valor)}});
 var base=metric==="tasa"?"226,179,60":"227,154,85";
 document.querySelectorAll("#paises path").forEach(function(e){var x=dato(D[e.dataset.id],metric);e.classList.toggle("live",!!x);e.style.fill="";if(!x)return;
  if(metric==="dolar"){var q=pct(x);if(q===null){e.style.fill="rgba(226,179,60,.16)";return}var a=M2?.16+.46*Math.min(1,Math.abs(q)/max):.17;e.style.fill=(q>=0?"rgba(90,215,140,":"rgba(255,122,107,")+a.toFixed(2)+")"}
  else{var t=hi>lo?(x.valor-lo)/(hi-lo):1;e.style.fill="rgba("+base+","+(.16+.5*t).toFixed(2)+")"}});
 var lg=document.getElementById("legend");
 if(metric==="dolar")lg.innerHTML='<span><i style="background:rgba(90,215,140,.6)"></i>▲ Dólar sube</span><span><i style="background:rgba(255,122,107,.6)"></i>▼ Dólar baja</span><span><i style="background:rgba(226,179,60,.12)"></i>Pronto</span>'+(M2?'<span>Más intenso = movimiento más grande</span>':'');
 else lg.innerHTML='<span>'+(hi>=lo?fmt(lo,2)+' %<i class="lgbar" style="background:linear-gradient(90deg,rgba('+base+',.16),rgba('+base+',.66))"></i>'+fmt(hi,2)+' %':'')+'</span><span><i style="background:rgba(226,179,60,.12)"></i>Sin dato oficial aún</span>';
 if(M2)etiquetas()}
function etiquetas(){chips.innerHTML="";Object.keys(CAP).forEach(function(id){var x=dato(D[id],metric);if(!x)return;var c=document.createElement("div");c.className="chip"+(id==="PE"||id==="CL"?" l":"");c.dataset.id=id;
  var cc=ctxt(metric,x).replace("= sin cambio","=").split(" %").join("%").split(" pts").join("pts").split("▲ +").join("▲").split("▼ −").join("▼");c.innerHTML="<b>"+id+"</b>"+vtxt(metric,x)+(cc?" "+cc:"");c.addEventListener("click",function(){elegir(id)});chips.appendChild(c)});ubica()}
function ubica(){var m=map.getScreenCTM(),w=wrap.getBoundingClientRect();if(!m)return;chips.querySelectorAll(".chip").forEach(function(c){var pt=map.createSVGPoint();pt.x=CAP[c.dataset.id][0];pt.y=CAP[c.dataset.id][1];var s=pt.matrixTransform(m),x=s.x-w.left,y=s.y-w.top,cw=c.offsetWidth+12,izq=c.dataset.id==="PE"||c.dataset.id==="CL";
  var L=izq?x-cw:x+10,L2=Math.min(Math.max(L,4),w.width-cw+8);if(L2!==L)y+=18;c.style.left=L2+"px";c.style.top=y+"px";c.style.opacity=(y<0||y>w.height||x<0||x>w.width)?"0":"1"});
 var f=vb[2]/VB0[2];document.querySelectorAll("#pings circle,#arcs circle").forEach(function(k){if(!k.dataset.r)k.dataset.r=k.getAttribute("r");k.setAttribute("r",(+k.dataset.r*Math.max(f,.45)).toFixed(2))})}
function red(){var g=document.getElementById("arcs"),pg=document.getElementById("pings"),o=CAP.MX;
 Object.keys(CAP).forEach(function(id,i){if(!D[id])return;var q=CAP[id];
  var r=document.createElementNS(NS,"circle");r.setAttribute("class","ring");r.setAttribute("cx",q[0]);r.setAttribute("cy",q[1]);r.setAttribute("r",5);r.style.animationDelay=(i*.4)+"s";pg.appendChild(r);
  var d=document.createElementNS(NS,"circle");d.setAttribute("class","ping");d.setAttribute("cx",q[0]);d.setAttribute("cy",q[1]);d.setAttribute("r",2.8);pg.appendChild(d);
  if(id==="MX"||!M2)return;var mx=(o[0]+q[0])/2,my=(o[1]+q[1])/2,dx=q[0]-o[0],dy=q[1]-o[1],L=Math.sqrt(dx*dx+dy*dy),cx=mx+dy*.22,cy=my-dx*.22;
  var a=document.createElementNS(NS,"path");a.setAttribute("class","arc");a.setAttribute("id","arc-"+id);a.setAttribute("d","M"+o[0]+" "+o[1]+"Q"+cx.toFixed(1)+" "+cy.toFixed(1)+" "+q[0]+" "+q[1]);g.appendChild(a);
  if(matchMedia("(prefers-reduced-motion:reduce)").matches)return;
  var k=document.createElementNS(NS,"circle");k.setAttribute("class","pkt");k.setAttribute("r",2.2);var am=document.createElementNS(NS,"animateMotion");am.setAttribute("dur",(2.4+L/200).toFixed(1)+"s");am.setAttribute("repeatCount","indefinite");am.setAttribute("begin",(i*.5)+"s");
  var mp=document.createElementNS(NS,"mpath");mp.setAttribute("href","#arc-"+id);am.appendChild(mp);k.appendChild(am);g.appendChild(k)})}
function verVB(b){vb=b;map.setAttribute("viewBox",b.map(function(v){return v.toFixed(1)}).join(" "));ubica()}
function animaVB(to){var from=vb.slice(),t0=null;if(matchMedia("(prefers-reduced-motion:reduce)").matches)return verVB(to);
 requestAnimationFrame(function f(t){if(t0===null)t0=t;var k=Math.max(0,Math.min(1,(t-t0)/650)),e=1-Math.pow(1-k,3);verVB(from.map(function(v,i){return v+(to[i]-v)*e}));if(k<1)requestAnimationFrame(f)})}
function zoom(id){var el=document.getElementById("p-"+id);if(!el)return;var b=el.getBBox(),R=VB0[2]/VB0[3],w=Math.max(b.width*1.5,170),h=Math.max(b.height*1.3,170/R);
 if(w/h>R)h=w/R;else w=h*R;if(w>=VB0[2]*.9){animaVB(VB0);reset.hidden=true;return}
 var x=Math.min(Math.max(b.x+b.width/2-w/2,0),VB0[2]-w),y=Math.min(Math.max(b.y+b.height/2-h/2,0),VB0[3]-h);animaVB([x,y,w,h]);reset.hidden=false}
reset.addEventListener("click",function(){animaVB(VB0);reset.hidden=true});
document.querySelectorAll(".tabs button").forEach(function(b){b.addEventListener("click",function(){metric=b.dataset.m;document.querySelectorAll(".tabs button").forEach(function(x){x.classList.toggle("on",x===b);x.setAttribute("aria-selected",x===b)});colorea()})});
map.addEventListener("pointermove",function(e){if(!M2||e.pointerType!=="mouse")return;var t=e.target.closest("#paises path");if(!t){tip.hidden=true;return}var id=t.dataset.id,p=D[id],x=dato(p,metric),w=wrap.getBoundingClientRect();
 tip.innerHTML="<b>"+(BAND[id]||"🌎")+" "+(NOM[id]||id)+"</b>"+(x?'<small>'+MET[metric].t+'</small><div class="tv">'+vtxt(metric,x)+'</div>'+(ctxt(metric,x)?ctxt(metric,x)+' <small style="display:inline">'+MET[metric].vs+'</small>':'')+'<small>'+x.fuente+' · '+fe(x.fecha)+'</small>':'<small>'+(p&&p.usd?"Usa el dólar estadounidense":p?"Sin este dato oficial aún":"Llega pronto")+'</small>');
 tip.hidden=false;var tx=e.clientX-w.left+14,ty=e.clientY-w.top+14;if(tx+tip.offsetWidth>w.width)tx=e.clientX-w.left-tip.offsetWidth-14;if(ty+tip.offsetHeight>w.height)ty=e.clientY-w.top-tip.offsetHeight-14;tip.style.left=tx+"px";tip.style.top=ty+"px"});
map.addEventListener("pointerleave",function(){tip.hidden=true});
addEventListener("resize",ubica);
map.addEventListener("keydown",function(e){if((e.key==="Enter"||e.key===" ")&&e.target.dataset.id){e.preventDefault();elegir(e.target.dataset.id)}});
fetch("/api/latam").then(function(r){return r.json()}).then(function(j){var rows=document.getElementById("rows"),g=document.getElementById("pings"),ns="http://www.w3.org/2000/svg",max=0.01,bars=[];
 rows.innerHTML="";var cu={};j.paises.forEach(function(p){if(p.dolar){var f=iso(p.dolar.fecha);cu[f]=(cu[f]||0)+1}});MAXF=Object.keys(cu).sort(function(x,y){return cu[y]-cu[x]||(y>x?1:-1)})[0]||"";document.getElementById("act").textContent="Revisado "+new Date(j.actualizado).toLocaleTimeString("es-MX",{hour:"2-digit",minute:"2-digit"});
 j.paises.forEach(function(p){if(!p.dolar&&!p.tasa&&!p.usd)return;D[p.id]=p;var q=pct(p.dolar);if(q!==null)max=Math.max(max,Math.abs(q));
  if(p.dolar){var a=document.createElement("div");a.className="br";a.tabIndex=0;a.setAttribute("role","button");a.dataset.id=p.id;
   a.innerHTML='<span class="f">'+(BAND[p.id]||"")+'</span><span class="n">'+p.nombre+(p.id==="AR"?" (oficial)":"")+'<small>'+p.moneda+'<span class="src"> · '+p.dolar.fuente.split(" (")[0]+'</span> · '+viejo(p.dolar)+fe(p.dolar.fecha)+'</small></span><span><span class="v" data-v="'+p.dolar.valor+'" data-d="'+dd(p.dolar.valor)+'">'+fmt(p.dolar.valor,dd(p.dolar.valor))+'</span><span class="c">'+(chg(p.dolar,false)||"&nbsp;")+'</span></span><span class="bar"><i></i></span>';
   a.addEventListener("click",function(){elegir(p.id,true)});a.addEventListener("keydown",function(ev){if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();elegir(p.id,true)}});
   rows.appendChild(a);cuenta(a.querySelector(".v"));bars.push([a.querySelector(".bar i"),q])}});
 setTimeout(function(){bars.forEach(function(x){if(x[1]===null)return;x[0].style.width=Math.max(4,Math.abs(x[1])/max*100)+"%";x[0].style.background=x[1]>=0?"var(--up)":"var(--dn)"})},150);red();colorea();pinta()})
 .catch(function(){document.getElementById("det").innerHTML='<p class="soon">No se pudieron cargar los datos. Intenta en un momento.</p>';document.getElementById("rows").innerHTML='<p class="soon">No se pudieron cargar los datos.</p>'});
var vistos={};function noticias(){fetch("/api/news?limit=12&min_impact=3").then(function(r){return r.json()}).then(function(j){var ul=document.getElementById("news");
 j.items.slice().reverse().forEach(function(n){if(vistos[n.id])return;vistos[n.id]=1;var li=document.createElement("li");var dt=new Date(n.detected_at),hoy=new Date(),ay=new Date(hoy-864e5),h=dt.toLocaleTimeString("es-MX",{hour:"2-digit",minute:"2-digit"});if(dt.toDateString()===ay.toDateString())h="Ayer "+h;else if(dt.toDateString()!==hoy.toDateString())h=dt.getDate()+" "+MES[dt.getMonth()]+" "+h;
 var lv=document.createElement("span");lv.className="lv";lv.textContent="IMPACTO "+n.impact;var a=document.createElement("a");a.href=n.url;a.textContent=n.title;var m=document.createElement("div");m.className="m";m.textContent=h+" · "+(n.source||"");
 li.appendChild(lv);li.appendChild(a);li.appendChild(m);ul.insertBefore(li,ul.firstChild)});while(ul.children.length>15)ul.removeChild(ul.lastChild)}).catch(function(){})}
noticias();setInterval(noticias,60000);
})();
</script></body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300", ...(real ? {} : { "x-robots-tag": "noindex" }) } });
}
