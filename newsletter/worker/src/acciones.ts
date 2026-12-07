// Acciones de Wall Street en el bot (/accion AAPL) con la API oficial de Twelve Data (plan gratis:
// solo mercados de EE.UU., 8 consultas por minuto y 800 al día). La llave es el secreto TWELVE_DATA_KEY.
// Cada precio se guarda 5 minutos (memoria + caché de Cloudflare) para no gastar consultas. No usa D1.
// Solo información: muestra el precio y su cambio, nunca dice comprar ni vender.

import type { Env } from "./env";

// Nombres comunes → símbolo (la gente escribe "apple", no "AAPL").
const ALIAS: Record<string, string> = {
  apple: "AAPL", amazon: "AMZN", nvidia: "NVDA", tesla: "TSLA", microsoft: "MSFT", google: "GOOGL", alphabet: "GOOGL",
  meta: "META", facebook: "META", netflix: "NFLX", amd: "AMD", intel: "INTC", disney: "DIS", "coca-cola": "KO", cocacola: "KO",
  coca: "KO", mcdonalds: "MCD", walmart: "WMT", nike: "NKE", visa: "V", mastercard: "MA", berkshire: "BRK.B", paypal: "PYPL",
  uber: "UBER", spotify: "SPOT", boeing: "BA", pepsi: "PEP", starbucks: "SBUX", broadcom: "AVGO", oracle: "ORCL",
  "s&p": "SPY", "s&p500": "SPY", sp500: "SPY", nasdaq: "QQQ", dow: "DIA",
};
export const POPULARES = ["AAPL", "NVDA", "TSLA", "AMZN", "MSFT", "GOOGL", "META", "SPY"];

export function leerSimbolo(texto: string): string | null {
  const t = texto.trim().toLowerCase().replace(/^\$/, "").replace(/\s+/g, "");
  if (!t) return null;
  if (ALIAS[t]) return ALIAS[t];
  const s = t.toUpperCase();
  return /^[A-Z]{1,5}(\.[A-Z])?$/.test(s) ? s : null;
}

export interface Cotizacion {
  symbol: string; name: string; exchange: string; currency: string; datetime: string;
  close: string; previous_close: string; change: string; percent_change: string;
  is_market_open: boolean; fifty_two_week?: { low: string; high: string };
}

const n = (s: string | undefined) => (s === undefined ? NaN : parseFloat(s));
const dinero = (v: number) => "$" + v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = (s: string) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const AYUDA_ACCION =
  "📈 <b>Acciones de Wall Street</b>\nEscribe el nombre o el símbolo de la empresa. Por ejemplo:\n" +
  "<code>/accion apple</code>\n<code>/accion NVDA</code>\n\nPopulares: " + POPULARES.join(", ") +
  "\n<i>Por ahora solo acciones y ETFs de Estados Unidos.</i>";

export function respuestaAccion(q: Cotizacion): string {
  const precio = n(q.close), pct = n(q.percent_change), cambio = n(q.change);
  const flecha = pct > 0 ? "🟢" : pct < 0 ? "🔴" : "⚪";
  const signo = (v: number) => (v > 0 ? "+" : v < 0 ? "−" : "");
  const lineas = [
    `📈 <b>${esc(q.name)}</b> (${esc(q.symbol)} · ${esc(q.exchange)})`,
    `Precio: <b>${dinero(precio)} ${esc(q.currency)}</b>`,
    `${flecha} ${q.is_market_open ? "Hoy" : "Último cierre"}: ${signo(cambio)}${dinero(Math.abs(cambio))} (${signo(pct)}${Math.abs(pct).toFixed(2)}%) contra el cierre anterior de ${dinero(n(q.previous_close))}`,
  ];
  const lo = n(q.fifty_two_week?.low), hi = n(q.fifty_two_week?.high);
  if (lo > 0 && hi > 0) lineas.push(`Rango de 52 semanas: ${dinero(lo)} – ${dinero(hi)}`);
  lineas.push(
    `🕒 ${q.is_market_open ? "Mercado abierto" : "Mercado cerrado"} · dato de ${esc(q.datetime)} (hora de Nueva York)`,
    "",
    "Fuente: Twelve Data. Los precios pueden tener retraso.",
    "Información, no asesoría financiera.",
  );
  return lineas.join("\n");
}

type Resultado = { text: string; sym?: string };
const MEMO = new Map<string, { t: number; q: Cotizacion }>();
const TTL = 5 * 60_000;

// Precio de un símbolo, guardado 5 minutos. Devuelve un texto de error si no se pudo leer.
export async function cotizacion(env: Env, sym: string): Promise<Cotizacion | { error: string }> {
  if (!env.TWELVE_DATA_KEY) return { error: "📈 Las acciones se están configurando. Vuelve pronto ☕" };
  const memo = MEMO.get(sym);
  if (memo && Date.now() - memo.t < TTL) return memo.q;

  const cacheKey = new Request(`https://cache.lanaconcafe.internal/quote/${encodeURIComponent(sym)}`);
  const cache = (globalThis as any).caches?.default as Cache | undefined;
  const hit = await cache?.match(cacheKey).catch(() => undefined);
  if (hit) { const q = (await hit.json()) as Cotizacion; MEMO.set(sym, { t: Date.now(), q }); return q; }

  let data: any;
  try {
    const res = await fetch(`https://api.twelvedata.com/quote?symbol=${encodeURIComponent(sym)}&apikey=${env.TWELVE_DATA_KEY}`, { signal: AbortSignal.timeout(8000) });
    data = await res.json();
  } catch {
    return { error: "No pude leer el precio en este momento. Intenta de nuevo en un minuto ☕" };
  }
  if (data?.code === 429) return { error: "Muchas consultas en este minuto. Intenta de nuevo en un momento ☕" };
  if (!data || data.status === "error" || !data.close) {
    return { error: `No encontré "${esc(sym)}" en las bolsas de Estados Unidos. Revisa el símbolo o prueba con: ${POPULARES.join(", ")}` };
  }
  const q = data as Cotizacion;
  MEMO.set(sym, { t: Date.now(), q });
  await cache?.put(cacheKey, new Response(JSON.stringify(q), { headers: { "cache-control": "max-age=300" } })).catch(() => undefined);
  return q;
}

export async function consultarAccion(env: Env, texto: string): Promise<Resultado> {
  const sym = leerSimbolo(texto);
  if (!sym) return { text: AYUDA_ACCION };
  const q = await cotizacion(env, sym);
  if ("error" in q) return { text: q.error };
  return { text: respuestaAccion(q), sym };
}

// ---------- "¿Por qué se movió?": noticias de los últimos 2 días que mencionan a la empresa ----------
const quitarAcentos = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const RUIDO = /\b(inc|incorporated|corp|corporation|co|company|holdings?|group|plc|ltd|class [a-z]|the|com)\b\.?/gi;

// Empresas cuyo nombre también es una palabra común en español: se buscan por otras palabras.
const CLAVES_FIJAS: Record<string, string[]> = {
  META: ["meta platforms", "facebook", "zuckerberg"],
  KO: ["coca-cola", "coca cola"],
  V: ["visa inc"],
};

// Palabras con las que buscamos a la empresa en los titulares: su nombre, sus alias y su símbolo (si es de 3+ letras).
export function palabrasClave(sym: string, nombre: string): string[] {
  if (CLAVES_FIJAS[sym]) return CLAVES_FIJAS[sym];
  const set = new Set<string>();
  const base = quitarAcentos(nombre.replace(RUIDO, " ").replace(/[^\p{L}\p{N}&\- ]/gu, " ")).trim().split(/\s+/)[0];
  if (base && base.length >= 3) set.add(base);
  for (const [alias, s] of Object.entries(ALIAS)) if (s === sym && alias.length >= 4 && !/^(s&p|sp500|nasdaq|dow)/.test(alias)) set.add(quitarAcentos(alias));
  if (sym.replace(".", "").length >= 3) set.add(sym.toLowerCase());
  return [...set];
}

export interface FilaNoticia { id: string; title: string; headline_es: string | null; brief_es: string | null; source_name: string; assets: string | null; impact: number | null; detected_at: number }

export function noticiasRelacionadas(filas: FilaNoticia[], claves: string[], max = 6): FilaNoticia[] {
  const res = claves.map((k) => new RegExp(`(^|[^a-z0-9])${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z0-9])`));
  return filas
    .filter((f) => { const t = quitarAcentos(`${f.title.replace(/\s+-\s+[^-]+$/, "")} ${f.headline_es ?? ""} ${f.brief_es ?? ""} ${f.assets ?? ""}`); return res.some((r) => r.test(t)); })
    .sort((a, b) => (b.impact ?? 0) - (a.impact ?? 0) || b.detected_at - a.detected_at)
    .slice(0, max);
}

// ---------- Plan B: Google Noticias al momento (gratis) cuando nuestra base tiene pocas noticias de la empresa ----------
export interface NotaWeb { title: string; link: string; source: string; date: number }

const entidades = (s: string) => s.replace(/<!\[CDATA\[|\]\]>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();

export function leerRss(xml: string): NotaWeb[] {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, it]) => {
    const tag = (t: string) => entidades(it.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`))?.[1] ?? "");
    const source = tag("source");
    const title = tag("title").replace(new RegExp(`\\s+-\\s+${source.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`), "");
    return { title, link: tag("link"), source, date: Date.parse(tag("pubDate")) || 0 };
  }).filter((n) => n.title && /^https:\/\//.test(n.link));
}

// Nombre corto para buscar: "Anthropic, PBC" → "Anthropic"; "Amazon.com, Inc." → "Amazon"
export function nombreCorto(nombre: string): string {
  return nombre.replace(/\.com\b/i, "").replace(RUIDO, " ").replace(/\b(pbc|n\.?v|s\.?a|ag|se)\b\.?/gi, " ").replace(/[,]/g, " ").replace(/\s+/g, " ").trim();
}

export async function noticiasGoogle(nombre: string, max = 6, ahora = Date.now()): Promise<NotaWeb[]> {
  const q = nombreCorto(nombre);
  const urls = [
    `https://news.google.com/rss/search?q=${encodeURIComponent(`"${q}" acciones when:2d`)}&hl=es-419&gl=MX&ceid=MX:es-419`,
    `https://news.google.com/rss/search?q=${encodeURIComponent(`"${q}" stock when:2d`)}&hl=en-US&gl=US&ceid=US:en`,
  ];
  const listas = await Promise.all(urls.map(async (u) => {
    try {
      const r = await fetch(u, { headers: { "user-agent": "Mozilla/5.0 lanaconcafe" }, signal: AbortSignal.timeout(6000) });
      return r.ok ? leerRss(await r.text()) : [];
    } catch { return []; }
  }));
  const vistos = new Set<string>();
  return listas.flat()
    .filter((n) => ahora - n.date < 2.5 * 86400_000)
    .filter((n) => new RegExp(`(^|[^a-z0-9])${quitarAcentos(q).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z0-9])`).test(quitarAcentos(n.title))) // la empresa en el titular
    .filter((n) => !/\b(predicci[oó]n|prediction|price target for 20\d\d)\b/i.test(n.title)) // pronósticos de precio: fuera
    .filter((n) => { const k = quitarAcentos(n.title).slice(0, 60); if (vistos.has(k)) return false; vistos.add(k); return true; })
    .slice(0, max);
}
