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

export function vistaPortada(env: Env): Response {
  const tiles = MAPA.map((t) => `<button class="t" data-id="${t.id}" style="--c:${t.c};--r:${t.r}" aria-label="${t.n}"><b>${t.id}</b><i></i></button>`).join("");
  const tv = JSON.stringify({ symbols: INDICES, showSymbolLogo: false, isTransparent: true, displayMode: "adaptive", colorTheme: "dark", locale: "es" });
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Vista previa · Portada · ${env.BRAND}</title><meta name="robots" content="noindex,nofollow">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;600;700&display=swap" rel="stylesheet">
<style>
:root{--bg:#07090f;--pa:#0e1320;--ln:#1d2740;--tx:#e9eef8;--mu:#8d9ab5;--cy:#3ee6ff;--au:#E2B33C;--up:#5AD78C;--dn:#FF7A6B}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--tx);font:15px/1.45 "Space Grotesk",system-ui,sans-serif;overflow-x:hidden}
body:before{content:"";position:fixed;inset:0;background:radial-gradient(60% 40% at 20% 0%,#3ee6ff18,transparent),radial-gradient(50% 40% at 100% 30%,#E2B33C14,transparent);pointer-events:none}
.bar{position:sticky;top:0;z-index:5;background:#07090fe6;backdrop-filter:blur(8px);border-bottom:1px solid var(--ln)}
.top{display:flex;align-items:center;justify-content:space-between;padding:10px 16px;gap:10px}.top a{color:var(--tx);text-decoration:none;font-weight:700}
.tag{font-size:12px;color:var(--bg);background:var(--au);padding:2px 8px;border-radius:99px}
.tape{min-height:46px;border-top:1px solid var(--ln)}.tape small{display:block;padding:0 16px 6px;color:var(--mu);font-size:12px}
main{display:grid;grid-template-columns:1fr 340px;gap:16px;padding:16px;max-width:1240px;margin:0 auto}
@media(max-width:900px){main{grid-template-columns:1fr}}
.card{background:var(--pa);border:1px solid var(--ln);border-radius:16px;padding:16px;position:relative}
h1{font-size:clamp(24px,4vw,40px);margin:4px 0 2px;letter-spacing:-.02em}h1 em{font-style:normal;color:var(--cy);text-shadow:0 0 18px #3ee6ff66}
.sub{color:var(--mu);margin:0 0 14px}
.geo{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px}@media(max-width:640px){.geo{grid-template-columns:1fr}}
.map{position:relative;aspect-ratio:6/9.4;max-width:360px;width:100%;margin:0 auto}
.t{position:absolute;left:calc(var(--c)*16.3%);top:calc(var(--r)*10.8%);width:15.3%;aspect-ratio:1;border-radius:10px;border:1px solid var(--ln);background:#121a2b;color:var(--mu);font:inherit;cursor:pointer;transition:transform .25s,box-shadow .25s,background .25s;padding:0}
.t b{font-size:13px}.t i{display:block;font-style:normal;font-size:10px}
.t.on{color:var(--tx);border-color:#3ee6ff55}.t.up{background:#0f2a1f;box-shadow:0 0 14px #5AD78C44}.t.dn{background:#2a1414;box-shadow:0 0 14px #FF7A6B44}
.t.sel{transform:scale(1.12);border-color:var(--cy);box-shadow:0 0 22px #3ee6ff88;z-index:2}.t:focus-visible{outline:2px solid var(--cy)}
.det h2{margin:0 0 8px;font-size:22px}.row{display:flex;justify-content:space-between;gap:10px;padding:10px 0;border-bottom:1px solid var(--ln)}
.row span{color:var(--mu)}.row strong{font-size:22px;font-variant-numeric:tabular-nums}.row small{display:block;color:var(--mu);font-size:12px;text-align:right}
.u{color:var(--up)}.d{color:var(--dn)}.soon{color:var(--mu);font-size:13px}
.news h3{margin:0 0 10px;display:flex;align-items:center;gap:8px}.dot{width:8px;height:8px;border-radius:50%;background:var(--up);box-shadow:0 0 10px var(--up);animation:p 1.6s infinite}
@keyframes p{50%{opacity:.3}}
.news ul{list-style:none;margin:0;padding:0;max-height:70vh;overflow:auto}.news li{padding:10px 0;border-bottom:1px solid var(--ln);animation:in .5s both}
.news a{color:var(--tx);text-decoration:none}.news a:hover{color:var(--cy)}.news .m{color:var(--mu);font-size:12px}
@keyframes in{from{opacity:0;transform:translateY(-8px)}}
.lv{display:inline-block;min-width:16px;font-size:11px;padding:0 6px;border-radius:6px;background:#E2B33C22;color:var(--au);margin-right:6px}
footer{max-width:1240px;margin:0 auto;padding:8px 16px 40px;color:var(--mu);font-size:13px}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
</style></head><body>
<div class="bar"><div class="top"><a href="/">☕ ${env.BRAND}</a><span class="tag">VISTA PREVIA</span></div>
<div class="tape"><div class="tradingview-widget-container"><div class="tradingview-widget-container__widget"></div>
<script src="https://s3.tradingview.com/external-embedding/embed-widget-ticker-tape.js" async>${tv}</script></div>
<small>Índices de TradingView, con el retraso de cada bolsa (no es en tiempo real).</small></div></div>
<main><section>
<div class="card"><h1>El dinero de <em>Latinoamérica</em>, hoy</h1><p class="sub">Toca un país: dólar, tasa del banco central e inflación, con su fuente oficial y fecha.</p>
<div class="geo"><div class="map" id="map">${tiles}</div><div class="det" id="det"><p class="soon">Cargando datos oficiales…</p></div></div></div>
</section>
<aside class="card news" aria-live="polite"><h3><span class="dot"></span>Noticias</h3><ul id="news"></ul><p class="m">Con 15 minutos de retraso. Al instante en el canal de Telegram.</p></aside></main>
<footer>Información con fines educativos. No es asesoría financiera ni fiscal. · México, Colombia, Argentina, Perú y Chile ya tienen datos; los demás países llegan pronto, en el orden aprobado.</footer>
<script>
(function(){
var D={},sel="MX",fe=function(f){var m=String(f).match(/^(\\d{4})-(\\d{2})(?:-(\\d{2}))?$/);if(!m)return f;var M=["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"][+m[2]-1];return m[3]?(+m[3])+" "+M+" "+m[1]:M+" "+m[1]},fmt=function(v,d){return v.toLocaleString("es-MX",{minimumFractionDigits:d,maximumFractionDigits:d})};
function cambio(x){if(x.previo==null||!x.previo)return"";var p=(x.valor-x.previo)/x.previo*100;if(Math.abs(p)<0.005)return' <span>= 0.00 %</span>';return p>0?' <span class="u">▲ +'+fmt(p,2)+' %</span>':' <span class="d">▼ −'+fmt(-p,2)+' %</span>'}
function cuenta(el,fin,dec,suf){var t0=performance.now();function f(t){var k=Math.min(1,(t-t0)/700);el.textContent=fmt(fin*(1-Math.pow(1-k,3)),dec)+suf;if(k<1)requestAnimationFrame(f)}requestAnimationFrame(f)}
function fila(lbl,x,dec,suf){if(!x)return'<div class="row"><span>'+lbl+'</span><div class="soon">Pronto</div></div>';
 return'<div class="row"><span>'+lbl+cambio(x)+'</span><div><strong data-v="'+x.valor+'" data-d="'+dec+'" data-s="'+suf+'">'+fmt(x.valor,dec)+suf+'</strong><small><a href="'+x.url+'" rel="noopener" style="color:inherit">'+x.fuente+'</a> · '+fe(x.fecha)+'</small></div></div>'}
function pinta(){var p=D[sel],det=document.getElementById("det"),n=document.querySelector('.t[data-id="'+sel+'"]');
 document.querySelectorAll(".t").forEach(function(t){t.classList.toggle("sel",t.dataset.id===sel)});
 if(!p){det.innerHTML='<h2>'+(n?n.getAttribute("aria-label"):sel)+'</h2><p class="soon">Este país llega pronto, con su banco central como fuente.</p>';return}
 det.innerHTML='<h2>'+p.nombre+'</h2>'+fila(p.id==="AR"?"Dólar oficial":"Dólar",p.dolar,2,"")+(p.id==="AR"?fila("Dólar blue",p.blue,2,""):"")+fila("Tasa del banco central",p.tasa,2," %")+fila("Inflación anual",p.inflacion,2," %");
 det.querySelectorAll("strong[data-v]").forEach(function(s){cuenta(s,+s.dataset.v,+s.dataset.d,s.dataset.s)})}
document.getElementById("map").addEventListener("click",function(e){var t=e.target.closest(".t");if(t){sel=t.dataset.id;pinta()}});
fetch("/api/latam").then(function(r){return r.json()}).then(function(j){j.paises.forEach(function(p){if(!p.dolar&&!p.tasa)return;D[p.id]=p;var t=document.querySelector('.t[data-id="'+p.id+'"]');if(!t)return;t.classList.add("on");
 var x=p.dolar;if(x&&x.previo){t.classList.add(x.valor>=x.previo?"up":"dn");t.querySelector("i").textContent=(x.valor>=x.previo?"▲":"▼")}});pinta()}).catch(function(){document.getElementById("det").innerHTML='<p class="soon">No se pudieron cargar los datos. Intenta en un momento.</p>'});
var vistos={};function noticias(){fetch("/api/news?limit=12&min_impact=3").then(function(r){return r.json()}).then(function(j){var ul=document.getElementById("news");
 j.items.slice().reverse().forEach(function(n){if(vistos[n.id])return;vistos[n.id]=1;var li=document.createElement("li");var h=new Date(n.detected_at).toLocaleTimeString("es-MX",{hour:"2-digit",minute:"2-digit"});
 var a=document.createElement("a");a.href=n.url;a.textContent=n.title;var m=document.createElement("div");m.className="m";m.textContent=h+" · "+(n.source||"");
 var lv=document.createElement("span");lv.className="lv";lv.textContent=n.impact;li.appendChild(lv);li.appendChild(a);li.appendChild(m);ul.insertBefore(li,ul.firstChild)});
 while(ul.children.length>15)ul.removeChild(ul.lastChild)}).catch(function(){})}
noticias();setInterval(noticias,60000);
})();
</script></body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300", "x-robots-tag": "noindex" } });
}
