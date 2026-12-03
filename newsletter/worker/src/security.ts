// Protecciones del sitio: encabezados de seguridad, comparación segura de claves,
// límite de tamaño de lo que mandan los visitantes y freno a quien manda demasiadas peticiones.
// Sin dependencias, para poder probarlo en Node.

/** Compara dos textos tardando lo mismo aunque difieran pronto (evita adivinar una clave midiendo tiempos). */
export function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const x = enc.encode(a), y = enc.encode(b);
  let r = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) r |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return r === 0;
}

/** true si el encabezado `authorization` es exactamente "Bearer <secret>" y el secreto existe. */
export function bearerOk(req: Request, secret: string | undefined): boolean {
  if (!secret) return false;
  return safeEqual(req.headers.get("authorization") ?? "", `Bearer ${secret}`);
}

/** true si el encabezado `name` coincide con el secreto (y el secreto existe). */
export function headerOk(req: Request, name: string, secret: string | undefined): boolean {
  if (!secret) return false;
  return safeEqual(req.headers.get(name) ?? "", secret);
}

// Qué puede cargar el navegador en las páginas del sitio.
// - Scripts: los nuestros y los widgets de TradingView ('unsafe-inline' por las páginas que generan
//   un script pequeño y por los onerror de las imágenes).
// - Imágenes: cualquier https (las fotos de las noticias vienen de muchos medios).
// - Marcos: solo TradingView y YouTube.
export const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://s3.tradingview.com https://*.tradingview.com https://*.tradingview-widget.com https://static.cloudflareinsights.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob:",
  "connect-src 'self' https://lanaconcafe.com https://cloudflareinsights.com",
  "frame-src https://*.tradingview.com https://*.tradingview-widget.com https://www.youtube.com https://www.youtube-nocookie.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

const BASE_HEADERS: Record<string, string> = {
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  "cross-origin-opener-policy": "same-origin",
};

/** Devuelve la respuesta con los encabezados de seguridad añadidos (sin pisar los que ya traiga). */
export function withSecurityHeaders(res: Response): Response {
  if (res.status === 101) return res; // websockets: no se tocan
  const h = new Headers(res.headers);
  for (const [k, v] of Object.entries(BASE_HEADERS)) if (!h.has(k)) h.set(k, v);
  const type = h.get("content-type") ?? "";
  if (type.startsWith("text/html") && !h.has("content-security-policy")) h.set("content-security-policy", CSP);
  h.delete("x-powered-by");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

/** Lee el JSON del cuerpo solo si es pequeño (por defecto 8 KB). Si es más grande o inválido, devuelve null. */
export async function readSmallJson<T = Record<string, unknown>>(req: Request, maxBytes = 8192): Promise<T | null> {
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > maxBytes) return null;
  const buf = await req.arrayBuffer().catch(() => null);
  if (!buf || buf.byteLength > maxBytes) return null;
  try {
    return JSON.parse(new TextDecoder().decode(buf)) as T;
  } catch {
    return null;
  }
}

// Freno por visitante: cuenta peticiones por IP en la memoria del servidor (se reinicia sola).
// Es un freno ligero, no una muralla: Cloudflare reparte el tráfico en varios servidores.
const hits = new Map<string, { n: number; until: number }>();

/** true si la IP ya pasó `max` peticiones de este tipo dentro de la ventana de `windowMs`. */
export function rateLimited(req: Request, bucket: string, max: number, windowMs = 60_000, now = Date.now()): boolean {
  const ip = req.headers.get("cf-connecting-ip") ?? "anon";
  const key = `${bucket}|${ip}`;
  const cur = hits.get(key);
  if (!cur || cur.until <= now) {
    hits.set(key, { n: 1, until: now + windowMs });
    if (hits.size > 5000) for (const [k, v] of hits) if (v.until <= now) hits.delete(k);
    return false;
  }
  cur.n++;
  return cur.n > max;
}
