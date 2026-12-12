// Datos de Latinoamérica para la portada nueva (vista previa del 12/12/2026).
// Solo fuentes oficiales (bancos centrales y gobiernos). El dólar blue de Argentina no tiene fuente oficial:
// se muestra como "referencia de mercado" con su fuente (DolarApi).
// Todo se guarda 30 minutos en la caché de Cloudflare: no se llama a los bancos en cada visita.

import type { Env } from "./env";

export interface Dato { valor: number; previo?: number; fecha: string; fuente: string; url: string }
export interface Pais {
  id: string; nombre: string; moneda: string;
  dolar?: Dato; blue?: Dato; tasa?: Dato; inflacion?: Dato;
}

const UA = { "user-agent": "Mozilla/5.0 lanaconcafe", accept: "application/json, text/html" };
async function get(url: string, tipo: "json" | "text" = "json"): Promise<any> {
  const r = await fetch(url, { headers: UA, cf: { cacheTtl: 1800, cacheEverything: true }, signal: AbortSignal.timeout(7000) });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return tipo === "json" ? r.json() : r.text();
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

/** /api/latam: los 5 primeros países del orden aprobado. Un país que falla sale sin datos, no rompe a los demás. */
export async function latamApi(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const cache = caches.default;
  const key = new Request("https://lanaconcafe.com/__cache/latam-v1");
  const hit = await cache.match(key);
  if (hit) return hit;
  const vacio = (id: string, nombre: string, moneda: string): Pais => ({ id, nombre, moneda });
  const r = await Promise.allSettled([mexico(env, ctx), colombia(), argentina(), peru(), chile()]);
  const base = [vacio("MX", "México", "MXN"), vacio("CO", "Colombia", "COP"), vacio("AR", "Argentina", "ARS"), vacio("PE", "Perú", "PEN"), vacio("CL", "Chile", "CLP")];
  const paises = r.map((x, i) => (x.status === "fulfilled" ? x.value : base[i]));
  const res = new Response(JSON.stringify({ actualizado: Date.now(), paises }), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=900" },
  });
  ctx.waitUntil(cache.put(key, new Response(res.clone().body, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=1800" } })));
  return res;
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
// INDEX:ME e INDEX:IAR sí se ven. Perú (S&P/BVL) no tiene símbolo libre en el widget: queda fuera por ahora. TradingView muestra sus propios datos con el retraso de cada bolsa.
export const INDICES = [
  { proName: "INDEX:ME", title: "S&P/BMV IPC (México)" }, { proName: "BMFBOVESPA:IBOV", title: "Ibovespa (Brasil)" },
  { proName: "INDEX:IAR", title: "S&P Merval (Argentina)" }, { proName: "BVC:ICAP", title: "MSCI COLCAP (Colombia)" },
  { proName: "BCS:MXIPSAPC", title: "MSCI IPSA (Chile)" },
  { proName: "FX_IDC:USDMXN", title: "Dólar / peso MX" },
];

const BANDERA: Record<string, string> = { MX: "🇲🇽", CO: "🇨🇴", AR: "🇦🇷", PE: "🇵🇪", CL: "🇨🇱" };

// Diseño v2 (12/12/2026, tras el comentario de Fraga): mapa real como protagonista, paneles de vidrio, acentos neón.
export async function vistaPortada(env: Env): Promise<Response> {
  // Import dinámico: las pruebas leen este archivo sin cargar el mapa (70 KB)
  const { MAPA_H, MAPA_PATHS, MAPA_W } = await import("./latam-map");
  const nombres: Record<string, string> = Object.fromEntries(MAPA.map((t) => [t.id, t.n]));
  const extra: Record<string, string> = { BZ: "Belice", CU: "Cuba", HT: "Haití", JM: "Jamaica", PR: "Puerto Rico", GY: "Guyana", SR: "Surinam" };
  const paths = Object.entries(MAPA_PATHS).map(([id, d]) =>
    `<path id="p-${id}" data-id="${id}" d="${d}" tabindex="0" role="button" aria-label="${nombres[id] ?? extra[id] ?? id}"/>`).join("");
  const tv = JSON.stringify({ symbols: INDICES, showSymbolLogo: false, isTransparent: true, displayMode: "adaptive", colorTheme: "dark", locale: "es" });
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Vista previa · Portada · ${env.BRAND}</title><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#04050a">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;700&family=JetBrains+Mono:wght@500;700&display=swap" rel="stylesheet">
<style>
:root{--bg:#04050a;--gl:rgba(18,22,38,.55);--bd:rgba(140,160,255,.14);--tx:#eef2ff;--mu:#8b93b0;--cy:#22d3ee;--vi:#a78bfa;--up:#34d399;--dn:#fb7185;--mono:"JetBrains Mono",ui-monospace,monospace}
*{box-sizing:border-box}html{background:var(--bg)}
body{margin:0;color:var(--tx);font:15px/1.5 "Space Grotesk",system-ui,sans-serif;overflow-x:hidden;min-height:100vh;
background:radial-gradient(900px 500px at 15% -10%,rgba(34,211,238,.13),transparent 60%),radial-gradient(800px 600px at 110% 20%,rgba(167,139,250,.14),transparent 60%),radial-gradient(rgba(150,170,255,.10) 1px,transparent 1.2px) 0 0/22px 22px,var(--bg)}
a{color:inherit}
.glass{background:var(--gl);border:1px solid var(--bd);border-radius:20px;backdrop-filter:blur(14px) saturate(140%);-webkit-backdrop-filter:blur(14px) saturate(140%);box-shadow:0 10px 40px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.04)}
header{position:sticky;top:0;z-index:10;padding:10px 16px}
.nav{max-width:1320px;margin:0 auto;display:flex;align-items:center;justify-content:space-between;padding:10px 16px;border-radius:16px}
.logo{font-weight:700;text-decoration:none;letter-spacing:-.01em}.logo b{color:var(--cy)}
.pill{font:700 11px var(--mono);letter-spacing:.12em;padding:5px 10px;border-radius:99px;color:var(--vi);border:1px solid rgba(167,139,250,.45);background:rgba(167,139,250,.08)}
.tape{max-width:1288px;margin:0 16px;margin-inline:max(16px,calc((100% - 1288px)/2));padding:4px 8px 6px;border-radius:14px}.tape small{display:block;padding:0 10px;color:var(--mu);font-size:11px}
.wrap{max-width:1320px;margin:0 auto;padding:8px 16px 40px}
.hero{padding:28px 4px 18px}.kick{font:700 12px var(--mono);letter-spacing:.18em;color:var(--cy)}
h1{font-size:clamp(32px,6vw,68px);line-height:1.02;margin:10px 0 12px;letter-spacing:-.035em}
h1 span{background:linear-gradient(90deg,var(--cy),var(--vi));-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 0 22px rgba(34,211,238,.35))}
.lead{color:var(--mu);max-width:640px;margin:0;font-size:17px}
.kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:22px 0 18px}
@media(max-width:760px){.kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
.kpi{padding:14px 16px;border-radius:16px;cursor:pointer;transition:transform .25s,border-color .25s}.kpi:hover{transform:translateY(-2px);border-color:rgba(34,211,238,.4)}
.kpi .l{font-size:12px;color:var(--mu)}.kpi .v{font:700 clamp(18px,2.4vw,26px) var(--mono);font-variant-numeric:tabular-nums;margin:2px 0}.kpi .c{font:500 12px var(--mono)}
.grid{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr) 330px;gap:16px;align-items:start}
@media(max-width:1180px){.grid{grid-template-columns:minmax(0,1.2fr) minmax(0,1fr)}.news{grid-column:1/-1}}
@media(max-width:760px){.grid{grid-template-columns:1fr}}
.mapbox{padding:12px;position:relative;overflow:hidden}
.mapbox:before{content:"";position:absolute;inset:0;background:linear-gradient(transparent 49%,rgba(34,211,238,.06) 50%,transparent 51%) 0 0/100% 7px;pointer-events:none;opacity:.5}
svg.map{display:block;width:100%;height:auto;max-height:78vh}
svg.map path{fill:rgba(120,140,220,.06);stroke:rgba(150,170,255,.28);stroke-width:.8;transition:fill .3s,stroke .3s;cursor:pointer;outline:none}
svg.map path:hover,svg.map path:focus-visible{fill:rgba(167,139,250,.18);stroke:var(--vi)}
svg.map path.live{stroke:var(--cy);stroke-width:1.2;filter:drop-shadow(0 0 4px rgba(34,211,238,.7))}
svg.map path.live.up{fill:rgba(52,211,153,.16)}svg.map path.live.dn{fill:rgba(251,113,133,.16)}
svg.map path.sel{fill:rgba(167,139,250,.32)!important;stroke:#fff;stroke-width:1.6;filter:drop-shadow(0 0 10px rgba(167,139,250,.9))}
.ping{fill:var(--cy);pointer-events:none}.ring{fill:none;stroke:var(--cy);stroke-width:1.5;pointer-events:none;transform-box:fill-box;transform-origin:center;animation:ping 2.4s ease-out infinite}
@keyframes ping{0%{transform:scale(.4);opacity:.9}100%{transform:scale(3.2);opacity:0}}
.legend{display:flex;gap:14px;flex-wrap:wrap;color:var(--mu);font-size:12px;padding:6px 6px 2px}.legend i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;vertical-align:-1px}
.card{padding:22px;scroll-margin-top:90px}.card .flag{font-size:30px}.card h2{font-size:30px;margin:4px 0 2px;letter-spacing:-.02em}.card .sub{color:var(--mu);font-size:13px;margin-bottom:10px}
.row{padding:14px 0;border-top:1px solid var(--bd)}.row .k{display:flex;justify-content:space-between;align-items:baseline;gap:10px;color:var(--mu);font-size:13px}
.row .v{font:700 clamp(26px,3.4vw,38px) var(--mono);font-variant-numeric:tabular-nums;letter-spacing:-.02em;margin:2px 0}
.row .s{font-size:12px;color:var(--mu)}.row .s a{text-decoration:underline dotted;text-underline-offset:3px}
.u{color:var(--up)}.d{color:var(--dn)}.soon{color:var(--mu);font:500 14px var(--mono)}
.news{padding:18px}.news h3{margin:0 0 6px;display:flex;align-items:center;gap:10px;font-size:18px}
.dot{width:8px;height:8px;border-radius:50%;background:var(--up);box-shadow:0 0 12px var(--up);animation:blink 1.8s infinite}@keyframes blink{50%{opacity:.25}}
.news ul{list-style:none;margin:0;padding:0;max-height:72vh;overflow:auto;scrollbar-width:thin}
.news li{padding:12px 0;border-top:1px solid var(--bd);animation:slide .6s cubic-bezier(.2,.8,.2,1) both}
.news a{text-decoration:none;font-weight:500}.news a:hover{color:var(--cy)}.news .m{color:var(--mu);font:500 11px var(--mono);margin-top:4px}
.lv{font:700 10px var(--mono);padding:2px 6px;border-radius:6px;margin-right:6px;color:var(--vi);border:1px solid rgba(167,139,250,.4)}
.note{color:var(--mu);font-size:12px;margin:8px 0 0}
footer{max-width:1320px;margin:0 auto;padding:6px 20px 40px;color:var(--mu);font-size:13px}
.in{animation:rise .8s cubic-bezier(.2,.8,.2,1) both}.d1{animation-delay:.08s}.d2{animation-delay:.16s}.d3{animation-delay:.24s}.d4{animation-delay:.32s}
@keyframes rise{from{opacity:0;transform:translateY(18px)}}@keyframes slide{from{opacity:0;transform:translateX(14px)}}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
</style></head><body>
<header><div class="nav glass"><a class="logo" href="/">☕ Lana <b>con</b> Café</a><span class="pill">VISTA PREVIA</span></div></header>
<div class="tape glass"><div class="tradingview-widget-container"><div class="tradingview-widget-container__widget"></div>
<script src="https://s3.tradingview.com/external-embedding/embed-widget-ticker-tape.js" async>${tv}</script></div>
<small>Índices de TradingView con el retraso de cada bolsa: no es tiempo real.</small></div>
<main class="wrap">
<section class="hero"><div class="kick in">LATINOAMÉRICA · DATOS OFICIALES</div>
<h1 class="in d1">El pulso del <span>dinero</span><br>en Latinoamérica</h1>
<p class="lead in d2">Dólar, tasas de los bancos centrales e inflación de la región en un solo lugar, cada dato con su fuente oficial y su fecha.</p>
<div class="kpis in d3" id="kpis"></div></section>
<section class="grid">
<div class="glass mapbox in d2"><svg class="map" id="map" viewBox="0 0 ${MAPA_W} ${MAPA_H}" aria-label="Mapa de Latinoamérica">${paths}<g id="pings"></g></svg>
<div class="legend"><span><i style="background:rgba(52,211,153,.5)"></i>Dólar sube</span><span><i style="background:rgba(251,113,133,.5)"></i>Dólar baja</span><span><i style="background:rgba(120,140,220,.25)"></i>Pronto</span></div></div>
<div class="glass card in d3" id="det" aria-live="polite"><p class="soon">Cargando datos oficiales…</p></div>
<aside class="glass news in d4" aria-live="polite"><h3><span class="dot"></span>Noticias</h3><ul id="news"></ul><p class="note">Con 15 minutos de retraso. Al instante en el canal de Telegram.</p></aside>
</section></main>
<footer>Información con fines educativos. No es asesoría financiera ni fiscal. · México, Colombia, Argentina, Perú y Chile ya tienen datos; los demás países llegan pronto, en el orden aprobado.</footer>
<script>
(function(){
var D={},sel="MX",BAND=${JSON.stringify(BANDERA)},NOM=${JSON.stringify({ ...nombres, ...extra })};
var fmt=function(v,d){return v.toLocaleString("es-MX",{minimumFractionDigits:d,maximumFractionDigits:d})};
var MES=["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
function fe(f){var p=String(f).split("-");if(p.length<2||isNaN(+p[1]))return f;return p.length>2?(+p[2])+" "+MES[+p[1]-1]+" "+p[0]:MES[+p[1]-1]+" "+p[0]}
function pct(x){if(!x||x.previo==null||!x.previo)return null;return (x.valor-x.previo)/x.previo*100}
function chg(x){var p=pct(x);if(p===null)return"";if(Math.abs(p)<0.005)return'<span>= 0.00 %</span>';return p>0?'<span class="u">▲ +'+fmt(p,2)+' %</span>':'<span class="d">▼ −'+fmt(-p,2)+' %</span>'}
function cuenta(el){var fin=+el.dataset.v,dec=+el.dataset.d,suf=el.dataset.s||"",t0=performance.now();if(matchMedia("(prefers-reduced-motion:reduce)").matches){el.textContent=fmt(fin,dec)+suf;return}
 (function f(t){var k=Math.min(1,(t-t0)/900);el.textContent=fmt(fin*(1-Math.pow(1-k,4)),dec)+suf;if(k<1)requestAnimationFrame(f)})(t0)}
function fila(lbl,x,dec,suf){if(!x)return'<div class="row"><div class="k"><span>'+lbl+'</span></div><div class="soon">Pronto</div></div>';
 return'<div class="row"><div class="k"><span>'+lbl+'</span>'+chg(x)+'</div><div class="v" data-v="'+x.valor+'" data-d="'+dec+'" data-s="'+suf+'">'+fmt(x.valor,dec)+suf+'</div><div class="s"><a href="'+x.url+'" rel="noopener">'+x.fuente+'</a> · '+fe(x.fecha)+'</div></div>'}
function pinta(){var p=D[sel],det=document.getElementById("det");
 document.querySelectorAll("#map path").forEach(function(e){e.classList.toggle("sel",e.dataset.id===sel)});
 if(!p){det.innerHTML='<div class="flag">🌎</div><h2>'+(NOM[sel]||sel)+'</h2><div class="sub">Llega pronto</div><p class="soon">Estamos conectando su banco central como fuente oficial.</p>';return}
 det.innerHTML='<div class="flag">'+(BAND[p.id]||"")+'</div><h2>'+p.nombre+'</h2><div class="sub">'+(p.id==="PE"?"Soles":"Pesos")+' por dólar · '+p.moneda+'</div>'+fila(p.id==="AR"?"Dólar oficial":"Dólar",p.dolar,2,"")+(p.id==="AR"?fila("Dólar blue",p.blue,2,""):"")+fila("Tasa del banco central",p.tasa,2," %")+fila("Inflación anual",p.inflacion,2," %");
 det.querySelectorAll(".v[data-v]").forEach(cuenta)}
function elegir(id){sel=id;pinta();if(innerWidth<760)document.getElementById("det").scrollIntoView({behavior:"smooth",block:"start"})}
var map=document.getElementById("map");
map.addEventListener("click",function(e){var t=e.target.closest("path");if(t)elegir(t.dataset.id)});
map.addEventListener("keydown",function(e){if((e.key==="Enter"||e.key===" ")&&e.target.dataset.id){e.preventDefault();elegir(e.target.dataset.id)}});
fetch("/api/latam").then(function(r){return r.json()}).then(function(j){var k=document.getElementById("kpis"),g=document.getElementById("pings"),ns="http://www.w3.org/2000/svg";
 j.paises.forEach(function(p){if(!p.dolar&&!p.tasa)return;D[p.id]=p;var e=document.getElementById("p-"+p.id);if(!e)return;var q=pct(p.dolar);e.classList.add("live");if(q!==null)e.classList.add(q>=0?"up":"dn");
  var b=e.getBBox(),cx=b.x+b.width/2,cy=b.y+b.height/2;if(p.id==="CL")cx=b.x+b.width*.35;if(p.id==="MX"){cx=b.x+b.width*.45;cy=b.y+b.height*.55}
  var c=document.createElementNS(ns,"circle");c.setAttribute("class","ring");c.setAttribute("cx",cx);c.setAttribute("cy",cy);c.setAttribute("r",5);g.appendChild(c);
  var d=document.createElementNS(ns,"circle");d.setAttribute("class","ping");d.setAttribute("cx",cx);d.setAttribute("cy",cy);d.setAttribute("r",2.6);g.appendChild(d);
  if(p.dolar){var a=document.createElement("div");a.className="glass kpi";a.innerHTML='<div class="l">'+(BAND[p.id]||"")+' Dólar · '+p.nombre+'</div><div class="v" data-v="'+p.dolar.valor+'" data-d="2">'+fmt(p.dolar.valor,2)+'</div><div class="c">'+(chg(p.dolar)||"&nbsp;")+'</div>';
   a.addEventListener("click",function(){elegir(p.id)});if(k.children.length<4){k.appendChild(a);cuenta(a.querySelector(".v"))}}});pinta()})
 .catch(function(){document.getElementById("det").innerHTML='<p class="soon">No se pudieron cargar los datos. Intenta en un momento.</p>'});
var vistos={};function noticias(){fetch("/api/news?limit=12&min_impact=3").then(function(r){return r.json()}).then(function(j){var ul=document.getElementById("news");
 j.items.slice().reverse().forEach(function(n){if(vistos[n.id])return;vistos[n.id]=1;var li=document.createElement("li");var h=new Date(n.detected_at).toLocaleTimeString("es-MX",{hour:"2-digit",minute:"2-digit"});
 var lv=document.createElement("span");lv.className="lv";lv.textContent="IMPACTO "+n.impact;var a=document.createElement("a");a.href=n.url;a.textContent=n.title;var m=document.createElement("div");m.className="m";m.textContent=h+" · "+(n.source||"");
 li.appendChild(lv);li.appendChild(a);li.appendChild(m);ul.insertBefore(li,ul.firstChild)});while(ul.children.length>15)ul.removeChild(ul.lastChild)}).catch(function(){})}
noticias();setInterval(noticias,60000);
})();
</script></body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300", "x-robots-tag": "noindex" } });
}
