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

const CACHE_LATAM = "https://lanaconcafe.com/__cache/latam-v1";

async function calcularLatam(env: Env, ctx: ExecutionContext): Promise<{ actualizado: number; paises: Pais[] }> {
  const vacio = (id: string, nombre: string, moneda: string): Pais => ({ id, nombre, moneda });
  const r = await Promise.allSettled([mexico(env, ctx), colombia(), argentina(), peru(), chile()]);
  const base = [vacio("MX", "México", "MXN"), vacio("CO", "Colombia", "COP"), vacio("AR", "Argentina", "ARS"), vacio("PE", "Perú", "PEN"), vacio("CL", "Chile", "CLP")];
  return { actualizado: Date.now(), paises: r.map((x, i) => (x.status === "fulfilled" ? x.value : base[i])) };
}

/** Los mismos datos de /api/latam, para otras páginas (dólar por país). Usa la misma caché de 30 min. */
export async function datosLatam(env: Env, ctx: ExecutionContext): Promise<{ actualizado: number; paises: Pais[] }> {
  const hit = await caches.default.match(new Request(CACHE_LATAM));
  if (hit) return hit.json();
  const d = await calcularLatam(env, ctx);
  ctx.waitUntil(caches.default.put(new Request(CACHE_LATAM), new Response(JSON.stringify(d), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=1800" } })));
  return d;
}

/** /api/latam: los 5 primeros países del orden aprobado. Un país que falla sale sin datos, no rompe a los demás. */
export async function latamApi(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const d = await datosLatam(env, ctx);
  return new Response(JSON.stringify(d), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=900" },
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
// INDEX:ME e INDEX:IAR sí se ven. Perú (S&P/BVL) no tiene símbolo libre en el widget: queda fuera por ahora. TradingView muestra sus propios datos con el retraso de cada bolsa.
export const INDICES = [
  { proName: "INDEX:ME", title: "S&P/BMV IPC (México)" }, { proName: "BMFBOVESPA:IBOV", title: "Ibovespa (Brasil)" },
  { proName: "INDEX:IAR", title: "S&P Merval (Argentina)" }, { proName: "BVC:ICAP", title: "MSCI COLCAP (Colombia)" },
  { proName: "BCS:MXIPSAPC", title: "MSCI IPSA (Chile)" },
  { proName: "FX_IDC:USDMXN", title: "Dólar / peso MX" },
];

const BANDERA: Record<string, string> = { MX: "🇲🇽", CO: "🇨🇴", AR: "🇦🇷", PE: "🇵🇪", CL: "🇨🇱" };


// Diseño v3 (12/12/2026, segundo comentario de Fraga): colores de la marca (café oscuro, dorado, crema),
// tablero del dólar a la derecha del título, cifras que cuentan desde 0 (nunca negativas),
// tasas e inflación con cambio en puntos (no en %), y cada cambio dice contra qué periodo se compara.
// Desde el 12/12/2026 (aprobado por Fraga) es la portada real en "/". Con real=false sirve la vista previa sin indexar.
export async function vistaPortada(env: Env, real = false): Promise<Response> {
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
  const CAP: Record<string, number[]> = { MX: P(-99.13, 19.43), CO: P(-74.07, 4.71), AR: P(-58.38, -34.6), PE: P(-77.04, -12.05), CL: P(-70.67, -33.45) };
  const tv = JSON.stringify({ symbols: INDICES, showSymbolLogo: false, isTransparent: true, displayMode: "regular", colorTheme: "dark", locale: "es" });
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
${real ? `<title>Lana con Café · El pulso del dinero en Latinoamérica</title>
<meta name="description" content="Dólar, tasas de los bancos centrales e inflación de México y Latinoamérica con fuente oficial, bolsas de la región y las noticias que mueven tu dinero, explicadas en 1 minuto.">
<link rel="canonical" href="https://lanaconcafe.com/"><meta property="og:site_name" content="Lana con Café"><meta property="og:type" content="website">
<meta property="og:title" content="Lana con Café · El pulso del dinero en Latinoamérica"><meta property="og:description" content="Dólar, tasas e inflación de Latinoamérica con fuente oficial y las noticias que mueven tu dinero.">
<meta property="og:image" content="https://lanaconcafe.com/assets/og-home.jpg"><meta property="og:url" content="https://lanaconcafe.com/"><meta name="twitter:card" content="summary_large_image">
<link rel="alternate" type="application/rss+xml" title="Lana con Café" href="/rss.xml">` : `<title>Vista previa · Portada · ${env.BRAND}</title><meta name="robots" content="noindex,nofollow">`}<meta name="theme-color" content="#140c08">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,800&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;700&display=swap" rel="stylesheet">
<style>
:root{color-scheme:dark;--bg:#140c08;--bg2:#1f140e;--gl:rgba(43,26,18,.62);--bd:rgba(226,179,60,.16);--bd2:rgba(226,179,60,.38);
--tx:#F5F1EA;--mu:#CFC6BA;--mu2:#a8998a;--gd:#E2B33C;--cn:#E39A55;--up:#5AD78C;--dn:#FF7A6B;--ink:#2B1D16;
--serif:"Fraunces",Georgia,serif;--sans:"Inter",system-ui,sans-serif;--mono:"JetBrains Mono",ui-monospace,monospace}
*{box-sizing:border-box}html{background:var(--bg);scrollbar-color:#5b412c var(--bg)}
body{margin:0;color:var(--tx);font:15px/1.55 var(--sans);overflow-x:hidden;min-height:100vh;-webkit-font-smoothing:antialiased;
background:radial-gradient(900px 520px at 8% -8%,rgba(226,179,60,.16),transparent 62%),radial-gradient(760px 560px at 105% 12%,rgba(227,154,85,.13),transparent 60%),
radial-gradient(rgba(226,179,60,.09) 1px,transparent 1.2px) 0 0/24px 24px,var(--bg)}
a{color:inherit}
::-webkit-scrollbar{width:8px;height:8px}::-webkit-scrollbar-track{background:transparent}::-webkit-scrollbar-thumb{background:rgba(226,179,60,.32);border-radius:8px}::-webkit-scrollbar-thumb:hover{background:rgba(226,179,60,.55)}
.glass{background:var(--gl);border:1px solid var(--bd);border-radius:20px;backdrop-filter:blur(14px) saturate(130%);-webkit-backdrop-filter:blur(14px) saturate(130%);box-shadow:0 12px 40px rgba(0,0,0,.38),inset 0 1px 0 rgba(245,241,234,.05)}
header{position:sticky;top:0;z-index:10;padding:10px 16px}
.nav{max-width:1320px;margin:0 auto;display:flex;align-items:center;gap:14px;padding:9px 14px;border-radius:16px}
.logo{display:flex;align-items:center;gap:10px;font:700 19px var(--serif);text-decoration:none;letter-spacing:-.01em}.logo em{color:var(--gd);font-style:italic}
.nav nav{display:flex;gap:4px;margin-left:auto}.nav nav a{padding:7px 10px;border-radius:10px;text-decoration:none;color:var(--mu);font-weight:500;font-size:14px}.nav nav a:hover{color:var(--tx);background:rgba(226,179,60,.08)}
.pill{text-decoration:none;font:700 10px var(--mono);letter-spacing:.14em;padding:5px 9px;border-radius:99px;color:var(--gd);border:1px solid var(--bd2);background:rgba(226,179,60,.08);white-space:nowrap}
@media(max-width:760px){.nav nav{display:none}.pill{margin-left:auto}}
.tape{color-scheme:normal;position:relative;max-width:1288px;margin:0 16px;margin-inline:max(16px,calc((100% - 1288px)/2));padding:4px 8px 6px;border-radius:14px;background:var(--bg2)}
.tape .fade{position:absolute;top:4px;right:43px;width:96px;height:58px;background:linear-gradient(90deg,rgba(31,20,14,0),var(--bg2) 70%);pointer-events:none}.tape .fade2{position:absolute;top:4px;right:5px;width:12px;height:58px;background:var(--bg2);pointer-events:none}
.tape small{display:block;padding:0 10px;color:var(--mu2);font-size:11px}
.wrap{max-width:1320px;margin:0 auto;padding:8px 16px 40px}
.hero{display:grid;grid-template-columns:minmax(0,1.08fr) minmax(0,.92fr);gap:28px;align-items:center;padding:34px 4px 26px}
@media(max-width:980px){.hero{grid-template-columns:1fr;gap:20px;padding-top:26px}}
.kick{font:700 12px var(--mono);letter-spacing:.18em;color:var(--gd);display:flex;align-items:center;gap:8px}
.kick:before{content:"";width:22px;height:1px;background:var(--gd)}
h1{font:800 clamp(36px,5.6vw,72px)/1.02 var(--serif);margin:12px 0 14px;letter-spacing:-.03em}
h1 span{background:linear-gradient(95deg,#f3cf6a,var(--gd) 45%,var(--cn));-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 0 26px rgba(226,179,60,.28))}
.lead{color:var(--mu);max-width:560px;margin:0;font-size:17px}
.ctas{display:flex;gap:10px;flex-wrap:wrap;margin:22px 0 16px}
.btn{display:inline-flex;align-items:center;gap:8px;padding:12px 18px;border-radius:99px;font:600 15px var(--sans);text-decoration:none;transition:transform .2s,box-shadow .2s}
.btn:hover{transform:translateY(-2px)}.btn.p{background:var(--gd);color:var(--ink);box-shadow:0 8px 28px rgba(226,179,60,.28)}.btn.s{border:1px solid var(--bd2);color:var(--tx);background:rgba(226,179,60,.06)}
.trust{display:flex;gap:16px;flex-wrap:wrap;color:var(--mu2);font:500 12px var(--mono)}.trust b{color:var(--tx);font-weight:700}
.board{padding:18px 18px 12px}.board h2{font:700 20px var(--serif);margin:0;display:flex;align-items:center;gap:10px}
.board .bh{display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:6px}.board .bh small{color:var(--mu2);font:500 11px var(--mono)}
.br{display:grid;grid-template-columns:34px minmax(0,1fr) auto;gap:4px 12px;align-items:center;padding:11px 8px;border-top:1px solid var(--bd);cursor:pointer;border-radius:12px;transition:background .2s}
.br:hover,.br:focus-visible{background:rgba(226,179,60,.07);outline:none}.br.sel{background:rgba(226,179,60,.11)}
.br .f{font-size:24px;line-height:1}.br .n{font-weight:600}.br .n small{display:block;color:var(--mu2);font:500 11px var(--mono)}
.br .v{text-align:right;font:700 clamp(17px,2vw,22px) var(--mono);font-variant-numeric:tabular-nums}.br .c{display:block;text-align:right;font:600 12px var(--mono)}
.br .bar{grid-column:2/-1;height:3px;border-radius:3px;background:rgba(226,179,60,.08);overflow:hidden}.br .bar i{display:block;height:100%;border-radius:3px;width:0;transition:width 1.2s cubic-bezier(.2,.8,.2,1)}
.board .note{margin:8px 4px 2px}@media(max-width:560px){.br .src{display:none}aside.news ul{max-height:none;overflow:visible}aside.news li:nth-child(n+9){display:none}.kick{font-size:11px;letter-spacing:.12em}.kick:before{width:14px}}
.grid{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr) 330px;gap:16px;align-items:start}
@media(max-width:1180px){.grid{grid-template-columns:minmax(0,1.2fr) minmax(0,1fr)}.news{grid-column:1/-1}}
@media(max-width:760px){.grid{grid-template-columns:1fr}}
.mapbox{padding:12px;position:relative;overflow:hidden}
.mapbox:before{content:"";position:absolute;inset:0;background:linear-gradient(transparent 49%,rgba(226,179,60,.05) 50%,transparent 51%) 0 0/100% 7px;pointer-events:none;opacity:.6}
.mapbox h3,.news h3{margin:2px 6px 6px;font:700 18px var(--serif);display:flex;align-items:center;gap:10px}
svg.map{display:block;width:100%;height:auto;max-height:78vh}
svg.map #paises path{vector-effect:non-scaling-stroke;fill:rgba(226,179,60,.05);stroke:rgba(226,179,60,.24);stroke-width:.8;transition:fill .3s,stroke .3s;cursor:pointer;outline:none}
svg.map #paises path:hover,svg.map #paises path:focus-visible{fill:rgba(226,179,60,.16);stroke:var(--gd)}
svg.map #paises path.live{stroke:var(--gd);stroke-width:1.2;filter:drop-shadow(0 0 4px rgba(226,179,60,.6))}
svg.map #paises path.sel{fill:rgba(226,179,60,.34)!important;stroke:var(--tx);stroke-width:1.6;filter:drop-shadow(0 0 10px rgba(226,179,60,.85))}
.ping{fill:var(--gd);pointer-events:none}.ring{fill:none;stroke:var(--gd);stroke-width:1.5;pointer-events:none;transform-box:fill-box;transform-origin:center;animation:ping 2.4s ease-out infinite}
@keyframes ping{0%{transform:scale(.4);opacity:.9}100%{transform:scale(3.2);opacity:0}}
.mh{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin:0 4px 8px}.mh h3{margin:2px}
.tabs{display:flex;gap:4px;padding:3px;border-radius:99px;border:1px solid var(--bd);background:rgba(20,12,8,.5)}
.tabs button{border:0;background:none;color:var(--mu);font:600 12px var(--sans);padding:6px 12px;border-radius:99px;cursor:pointer}.tabs button.on{background:var(--gd);color:var(--ink)}
[hidden]{display:none!important}.mapwrap{position:relative;overflow:hidden;border-radius:14px}
.grat{vector-effect:non-scaling-stroke;fill:none;stroke:rgba(226,179,60,.09);stroke-width:.6;stroke-dasharray:2 4;pointer-events:none}
.arc{vector-effect:non-scaling-stroke;fill:none;stroke:url(#arcg);stroke-width:1.3;stroke-dasharray:3 5;animation:flow 1.4s linear infinite;pointer-events:none}@keyframes flow{to{stroke-dashoffset:-16}}
.pkt{fill:#f6d77a;pointer-events:none;filter:drop-shadow(0 0 3px #E2B33C)}
.chip{position:absolute;transform:translateY(-50%);padding:3px 8px;border-radius:8px;background:rgba(20,12,8,.86);border:1px solid var(--bd2);font:600 11px var(--mono);white-space:nowrap;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.4);transition:opacity .3s}
.chip b{color:var(--gd);margin-right:5px}.chip:hover{border-color:var(--gd)}
.tip{position:absolute;z-index:3;pointer-events:none;min-width:170px;max-width:240px;padding:10px 12px;border-radius:12px;background:rgba(31,20,14,.96);border:1px solid var(--bd2);box-shadow:0 10px 30px rgba(0,0,0,.5);font-size:13px}
.tip b{font:700 15px var(--serif)}.tip .tv{font:700 18px var(--mono);margin:2px 0}.tip small{display:block;color:var(--mu2);font-size:11px}
.reset{position:absolute;top:8px;left:8px;z-index:2;border:1px solid var(--bd2);background:rgba(20,12,8,.85);color:var(--tx);font:600 12px var(--sans);padding:6px 10px;border-radius:99px;cursor:pointer}
.legend i.lgbar{display:inline-block;width:90px;height:8px;border-radius:4px;vertical-align:0;margin:0 6px}
.legend{display:flex;gap:14px;flex-wrap:wrap;color:var(--mu);font-size:12px;padding:6px 6px 2px}.legend i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;vertical-align:-1px}
.card{padding:22px;scroll-margin-top:90px}.card .flag{font-size:30px}.card h2{font:800 32px var(--serif);margin:4px 0 2px;letter-spacing:-.02em}.card .sub{color:var(--mu);font-size:13px;margin-bottom:10px}
.row{padding:14px 0;border-top:1px solid var(--bd)}.row .k{display:flex;justify-content:space-between;align-items:baseline;gap:10px;color:var(--mu);font-size:13px}
.row .k .c{font:600 12px var(--mono);text-align:right}.row .k .c small{display:block;color:var(--mu2);font:500 10px var(--mono)}
.row .v{font:700 clamp(26px,3.4vw,38px) var(--mono);font-variant-numeric:tabular-nums;letter-spacing:-.02em;margin:2px 0;color:var(--tx)}
.row .s{font-size:12px;color:var(--mu2)}.row .s a{color:var(--mu);text-decoration:underline dotted;text-underline-offset:3px}
.u{color:var(--up)}.d{color:var(--dn)}.eq{color:var(--mu)}.soon{color:var(--mu);font:500 14px var(--mono)}
.news{padding:18px}
.dot{width:8px;height:8px;border-radius:50%;background:var(--up);box-shadow:0 0 12px var(--up);animation:blink 1.8s infinite}@keyframes blink{50%{opacity:.25}}
.news ul{list-style:none;margin:0;padding:0 6px 0 0;max-height:72vh;overflow:auto;scrollbar-width:thin;scrollbar-color:rgba(226,179,60,.4) transparent}
.news li{padding:12px 0;border-top:1px solid var(--bd);animation:slide .6s cubic-bezier(.2,.8,.2,1) both}
.news a{text-decoration:none;font-weight:500}.news a:hover{color:var(--gd)}.news .m{color:var(--mu2);font:500 11px var(--mono);margin-top:4px}
.lv{font:700 10px var(--mono);padding:2px 6px;border-radius:6px;margin-right:6px;color:var(--gd);border:1px solid var(--bd2)}
.note{color:var(--mu2);font-size:12px;margin:8px 0 0}
footer{max-width:1320px;margin:0 auto;padding:6px 20px 40px;color:var(--mu2);font-size:13px}.fl{display:flex;flex-wrap:wrap;gap:6px 16px;margin:8px 0 10px}.fl a{color:var(--mu);text-decoration:none}.fl a:hover{color:var(--gd)}
.mas{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;padding-top:0}.mas a{padding:16px;text-decoration:none;display:flex;flex-direction:column;gap:4px;transition:transform .2s,border-color .2s}.mas a:hover{transform:translateY(-2px);border-color:var(--bd2)}.mas b{font:700 16px var(--serif)}.mas span{color:var(--mu2);font-size:13px}@media(max-width:900px){.mas{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:420px){.mas{grid-template-columns:1fr}}
.in{animation:rise .8s cubic-bezier(.2,.8,.2,1) both}.d1{animation-delay:.08s}.d2{animation-delay:.16s}.d3{animation-delay:.24s}.d4{animation-delay:.32s}
@keyframes rise{from{opacity:0;transform:translateY(18px)}}@keyframes slide{from{opacity:0;transform:translateX(14px)}}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
</style></head><body>
<header><div class="nav glass"><a class="logo" href="/"><img src="/assets/logo-mark-light.svg" alt="" width="30" height="30"><span>Lana <em>con</em> Café</span></a>
<nav><a href="/dolar-hoy">Dólar hoy</a><a href="/cetes-hoy">CETES hoy</a><a href="/herramientas">Herramientas</a></nav>${real ? `<a class="pill" href="https://t.me/LanaconCafe" rel="noopener">TELEGRAM</a>` : `<span class="pill">VISTA PREVIA</span>`}</div></header>
<div class="tape glass"><div class="tradingview-widget-container"><div class="tradingview-widget-container__widget"></div>
<script src="https://s3.tradingview.com/external-embedding/embed-widget-ticker-tape.js" async>${tv}</script></div><div class="fade"></div><div class="fade2"></div>
<small>Índices de TradingView: cambio en el día con el retraso de cada bolsa (no es tiempo real).</small></div>
<main class="wrap">
<section class="hero"><div><div class="kick in">LATINOAMÉRICA · DATOS OFICIALES</div>
<h1 class="in d1">El pulso del <span>dinero</span> en Latinoamérica</h1>
<p class="lead in d2">Dólar, tasas de los bancos centrales e inflación de la región en un solo lugar, cada dato con su fuente oficial y su fecha. Explicado con el primer café.</p>
<div class="ctas in d3"><a class="btn p" href="https://t.me/LanaconCafe" rel="noopener">☕ Únete gratis en Telegram</a><a class="btn s" href="/herramientas">Calculadoras →</a></div>
<div class="trust in d4"><span><b>5</b> países con datos</span><span><b>100 %</b> fuentes oficiales</span><span>Se revisa cada <b>30 min</b></span></div></div>
<div class="glass board in d2" id="board"><div class="bh"><h2><span class="dot"></span>Dólar hoy en la región</h2><small id="act">Cargando…</small></div>
<div id="rows"><p class="soon">Cargando datos oficiales…</p></div>
<p class="note">Cambio contra el día hábil anterior, con el dato oficial de cada banco central. La cinta de arriba mide el mercado durante el día, por eso a veces va en otra dirección.</p></div></section>
<section class="grid">
<div class="glass mapbox in d2"><div class="mh"><h3><span class="dot"></span>Mapa en vivo</h3><div class="tabs" role="tablist" aria-label="Qué dato ver en el mapa"><button role="tab" data-m="dolar" class="on" aria-selected="true">Dólar</button><button role="tab" data-m="tasa" aria-selected="false">Tasa</button><button role="tab" data-m="inflacion" aria-selected="false">Inflación</button></div></div>
<div class="mapwrap" id="mapwrap"><svg class="map" id="map" viewBox="0 0 ${MAPA_W} ${MAPA_H}" aria-label="Mapa de Latinoamérica"><defs><linearGradient id="arcg" x1="0" x2="1"><stop offset="0" stop-color="#E2B33C" stop-opacity=".9"/><stop offset="1" stop-color="#E39A55" stop-opacity=".35"/></linearGradient></defs><path class="grat" d="${grat}"/><g id="paises">${paths}</g><g id="arcs"></g><g id="pings"></g></svg>
<div id="chips"></div><div id="tip" class="tip" hidden></div><button id="reset" class="reset" hidden>← Toda la región</button></div>
<div class="legend" id="legend"></div></div>
<div class="glass card in d3" id="det" aria-live="polite"><p class="soon">Cargando datos oficiales…</p></div>
<aside class="glass news in d4" aria-live="polite"><h3><span class="dot"></span>Noticias</h3><ul id="news"></ul><p class="note">Con 15 minutos de retraso. Al instante en el canal de Telegram.</p></aside>
</section></main>
<section class="wrap mas"><a class="glass" href="/edicion.html"><b>📰 Newsletter del día</b><span>La edición de hoy, lunes a viernes a las 5:17 a.m.</span></a><a class="glass" href="/guia"><b>📘 Guía gratis</b><span>Tu primera inversión en México.</span></a><a class="glass" href="/precios.html"><b>⚡ Plan Pro</b><span>Alertas al instante y radar personal.</span></a><a class="glass" href="/herramientas"><b>🧮 Calculadoras</b><span>CETES, inflación y más.</span></a></section>
<footer><nav class="fl"><a href="https://t.me/LanaconCafe" rel="noopener">Telegram</a><a href="/precios.html">Pro</a><a href="/mercados.html">Mercados</a><a href="/dolar-hoy">Dólar hoy</a><a href="/bitcoin-hoy">Bitcoin hoy</a><a href="/cetes-hoy">CETES hoy</a><a href="/calculadora-inflacion">Calculadora de inflación</a><a href="/herramientas">Herramientas</a><a href="/guia">Guía</a><a href="/edicion.html">Newsletter</a><a href="/nosotros.html">Quiénes somos</a><a href="/reembolsos.html">Reembolsos</a><a href="/rss.xml">RSS</a></nav>
<p>Información con fines educativos. No es asesoría financiera ni fiscal. Titulares enlazan a sus fuentes originales; resúmenes de redacción propia. Índices: TradingView. · México, Colombia, Argentina, Perú y Chile ya tienen datos; los demás países llegan pronto.</p></footer>${real ? `<script src="/cafecito.js" defer></script>` : ""}
<script>
(function(){
var D={},sel="MX",CAP=${JSON.stringify(CAP)},VB0=[0,0,${MAPA_W},${MAPA_H}],vb=VB0.slice(),metric="dolar",M2=true,BAND=${JSON.stringify(BANDERA)},NOM=${JSON.stringify({ ...nombres, ...extra })};
var fmt=function(v,d){return v.toLocaleString("es-MX",{minimumFractionDigits:d,maximumFractionDigits:d})};
var MES=["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
function fe(f){var b=String(f).split("/");if(b.length===3&&!isNaN(+b[1]))return (+b[0])+" "+MES[+b[1]-1]+" "+b[2];var p=String(f).split("-");if(p.length<2||isNaN(+p[1]))return f;return p.length>2?(+p[2])+" "+MES[+p[1]-1]+" "+p[0]:MES[+p[1]-1]+" "+p[0]}
function dd(v){return v<100?4:2}
function pct(x){if(!x||x.previo==null||!x.previo)return null;return (x.valor-x.previo)/x.previo*100}
/* Dólar: cambio en %. Tasas e inflación: cambio en puntos (de 5.25 % a 6.27 % son +1.02 puntos, no +19 %). */
function chg(x,pts){if(!x||x.previo==null)return"";var q=pts?x.valor-x.previo:pct(x);if(q===null)return"";var u=pts?" pts":" %";
 if(Math.abs(q)<0.005)return'<span class="eq">= sin cambio</span>';return q>0?'<span class="u">▲ +'+fmt(q,2)+u+'</span>':'<span class="d">▼ −'+fmt(-q,2)+u+'</span>'}
/* Cuenta de 0 al valor. El reloj de la animación puede marcar un poco antes del arranque: se limita a 0..1 para no pasar por negativos. */
function cuenta(el){var fin=+el.dataset.v,dec=+el.dataset.d,suf=el.dataset.s||"",t0=null;if(matchMedia("(prefers-reduced-motion:reduce)").matches){el.textContent=fmt(fin,dec)+suf;return}
 requestAnimationFrame(function f(t){if(t0===null)t0=t;var k=Math.max(0,Math.min(1,(t-t0)/900));el.textContent=fmt(fin*(1-Math.pow(1-k,4)),dec)+suf;if(k<1)requestAnimationFrame(f)})}
function fila(lbl,x,dec,suf,pts,vs){if(!x)return'<div class="row"><div class="k"><span>'+lbl+'</span></div><div class="soon">Pronto</div></div>';
 var c=chg(x,pts);return'<div class="row"><div class="k"><span>'+lbl+'</span>'+(c?'<span class="c">'+c+'<small>'+vs+'</small></span>':'')+'</div><div class="v" data-v="'+x.valor+'" data-d="'+dec+'" data-s="'+suf+'">'+fmt(x.valor,dec)+suf+'</div><div class="s"><a href="'+x.url+'" rel="noopener">'+x.fuente+'</a> · '+fe(x.fecha)+'</div></div>'}
function pinta(){var p=D[sel],det=document.getElementById("det");
 document.querySelectorAll("#paises path").forEach(function(e){e.classList.toggle("sel",e.dataset.id===sel)});
 document.querySelectorAll(".br").forEach(function(e){e.classList.toggle("sel",e.dataset.id===sel)});
 if(!p){det.innerHTML='<div class="flag">🌎</div><h2>'+(NOM[sel]||sel)+'</h2><div class="sub">Llega pronto</div><p class="soon">Estamos conectando su banco central como fuente oficial.</p>';return}
 var dol=p.dolar?dd(p.dolar.valor):2;
 det.innerHTML='<div class="flag">'+(BAND[p.id]||"")+'</div><h2>'+p.nombre+'</h2><div class="sub">'+(p.id==="PE"?"Soles":"Pesos")+' por dólar · '+p.moneda+'</div>'
  +fila(p.id==="AR"?"Dólar oficial":"Dólar",p.dolar,dol,"",false,"vs. día hábil anterior")+(p.id==="AR"?fila("Dólar blue",p.blue,2,"",false,"vs. día anterior"):"")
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
 tip.innerHTML="<b>"+(BAND[id]||"🌎")+" "+(NOM[id]||id)+"</b>"+(x?'<small>'+MET[metric].t+'</small><div class="tv">'+vtxt(metric,x)+'</div>'+(ctxt(metric,x)?ctxt(metric,x)+' <small style="display:inline">'+MET[metric].vs+'</small>':'')+'<small>'+x.fuente+' · '+fe(x.fecha)+'</small>':'<small>'+(p?"Sin este dato oficial aún":"Llega pronto")+'</small>');
 tip.hidden=false;var tx=e.clientX-w.left+14,ty=e.clientY-w.top+14;if(tx+tip.offsetWidth>w.width)tx=e.clientX-w.left-tip.offsetWidth-14;if(ty+tip.offsetHeight>w.height)ty=e.clientY-w.top-tip.offsetHeight-14;tip.style.left=tx+"px";tip.style.top=ty+"px"});
map.addEventListener("pointerleave",function(){tip.hidden=true});
addEventListener("resize",ubica);
map.addEventListener("keydown",function(e){if((e.key==="Enter"||e.key===" ")&&e.target.dataset.id){e.preventDefault();elegir(e.target.dataset.id)}});
fetch("/api/latam").then(function(r){return r.json()}).then(function(j){var rows=document.getElementById("rows"),g=document.getElementById("pings"),ns="http://www.w3.org/2000/svg",max=0.01,bars=[];
 rows.innerHTML="";document.getElementById("act").textContent="Revisado "+new Date(j.actualizado).toLocaleTimeString("es-MX",{hour:"2-digit",minute:"2-digit"});
 j.paises.forEach(function(p){if(!p.dolar&&!p.tasa)return;D[p.id]=p;var q=pct(p.dolar);if(q!==null)max=Math.max(max,Math.abs(q));
  if(p.dolar){var a=document.createElement("div");a.className="br";a.tabIndex=0;a.setAttribute("role","button");a.dataset.id=p.id;
   a.innerHTML='<span class="f">'+(BAND[p.id]||"")+'</span><span class="n">'+p.nombre+(p.id==="AR"?" (oficial)":"")+'<small>'+p.moneda+'<span class="src"> · '+p.dolar.fuente.split(" (")[0]+'</span> · '+fe(p.dolar.fecha)+'</small></span><span><span class="v" data-v="'+p.dolar.valor+'" data-d="'+dd(p.dolar.valor)+'">'+fmt(p.dolar.valor,dd(p.dolar.valor))+'</span><span class="c">'+(chg(p.dolar,false)||"&nbsp;")+'</span></span><span class="bar"><i></i></span>';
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
