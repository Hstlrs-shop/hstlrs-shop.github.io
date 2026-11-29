// "Pregúntale a Cafecito": asistente del sitio (POST /api/cafecito).
// Responde con Claude Haiku, usando solo datos del sitio (CETES de Banxico, inflación de INEGI y noticias del día).
// Límites para cuidar el gasto: 3 preguntas al día por persona y 300 al día en total (~0.10 USD máximo al día).
// Cada llamada queda en ai_usage (tarea "cafecito"), así que aparece en el reporte del lunes.

import { client, track } from "./ai";
import { num, type Env } from "./env";
import { getRates } from "./tools";

const CDMX = 6 * 3600_000;
const day = () => new Date(Date.now() - CDMX).toISOString().slice(0, 10);
export const POR_PERSONA = 3;
const POR_DIA = 300;

const SYSTEM = `Eres Cafecito ☕, la presentadora de "Lana con Café", un proyecto mexicano que explica en palabras sencillas las noticias que mueven el dinero.
Personalidad: cálida, clara, con humor ligero y de México. Hablas de tú. Frases cortas.
Reglas que nunca rompes:
- Es información, no asesoría financiera. Nunca digas "compra", "vende", "invierte en X" ni recomiendes un producto o institución en particular. Explica cómo funcionan las cosas y qué preguntas hacerse.
- Usa solo las cifras del CONTEXTO, con su fuente y fecha. Si no tienes el dato, dilo y sugiere dónde verlo (por ejemplo /dolar-hoy o /cetes-hoy en el sitio, o Banxico, INEGI, CONDUSEF).
- No prometas rendimientos ni hables de "hacerse rico". Si algo suena a fraude (rendimientos garantizados, depositar para recibir un préstamo), advierte con calma y menciona el SIPRES de la CONDUSEF.
- Si preguntan algo fuera de dinero, economía o finanzas personales, regresa al tema con amabilidad.
- No pidas ni aceptes datos personales (cuentas, contraseñas, NIP, CURP).
- Máximo 600 caracteres. Sin tablas. Puedes usar 1 o 2 emojis.
- Termina siempre con la línea: "Información, no asesoría financiera."`;

async function cuenta(env: Env, key: string): Promise<number> {
  const r = await env.DB.prepare("INSERT INTO flags (k, v) VALUES (?1, '1') ON CONFLICT(k) DO UPDATE SET v = CAST(v AS INTEGER) + 1 RETURNING v")
    .bind(key).first<{ v: string }>();
  return Number(r?.v ?? 1);
}

async function persona(req: Request): Promise<string> {
  const ip = req.headers.get("cf-connecting-ip") ?? "0";
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${day()}|${ip}|lanaconcafe`));
  return [...new Uint8Array(h)].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join(""); // no se guarda la IP
}

export async function handleCafecito(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const json = (b: unknown, status = 200) => Response.json(b, { status, headers: { "cache-control": "no-store" } });
  if (!env.ANTHROPIC_API_KEY) return json({ error: "Cafecito está tomando un descanso ☕" }, 503);
  const body = (await req.json().catch(() => ({}))) as { q?: string; h?: { role: string; text: string }[] };
  const q = String(body.q ?? "").trim().slice(0, 400);
  if (q.length < 3) return json({ error: "Escríbeme tu pregunta ☕" }, 400);

  const yo = await cuenta(env, `caf:${day()}:${await persona(req)}`);
  if (yo > POR_PERSONA) {
    return json({ limit: true, answer: `¡Por hoy ya usaste tus ${POR_PERSONA} preguntas gratis! ☕ Mañana te contesto más. Si quieres preguntarme sin límite y recibir alertas al instante, eso viene en el plan Pro.` });
  }
  if ((await cuenta(env, `caf:${day()}:total`)) > POR_DIA) {
    return json({ limit: true, answer: "Hoy me hicieron muchísimas preguntas y me tomé un descanso ☕ Vuelve mañana, o pregúntame en Telegram." });
  }

  const [rates, news] = await Promise.all([
    getRates(env, ctx).catch(() => null),
    env.DB.prepare(`SELECT COALESCE(headline_es, title) AS t, brief_es AS b, source_name AS s FROM news INDEXED BY idx_news_detected
      WHERE detected_at > ?1 AND ai = 1 AND impact >= 3 ORDER BY detected_at DESC LIMIT 12`).bind(Date.now() - 2 * 86400_000).all<any>(),
  ]);
  const inf = num(env.INFLATION_PCT, 3.75), per = env.INFLATION_PERIOD ?? "";
  const contexto = [
    rates ? `CETES (Banxico, subasta del ${rates.date}): 28 días ${rates.c28}%, 91 días ${rates.c91}%, 182 días ${rates.c182}%, 364 días ${rates.c364}% anual antes de impuestos. Tasa objetivo de Banxico: ${rates.target}%.` : "",
    `Inflación anual (INEGI, ${per}): ${inf}%.`,
    `Noticias recientes del sitio:\n${news.results.map((n: any, i: number) => `[${i + 1}] ${n.t}${n.b ? ` — ${n.b}` : ""} (${n.s})`).join("\n")}`,
  ].filter(Boolean).join("\n\n");
  const history = (Array.isArray(body.h) ? body.h : []).slice(-4)
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.text === "string")
    .map((m) => ({ role: m.role as "user" | "assistant", content: m.text.slice(0, 700) }));
  if (history.length && history[0].role !== "user") history.shift();

  const t0 = Date.now();
  const r = await client(env).messages.create({
    model: env.CLAUDE_FAST_MODEL || "claude-haiku-5-5", max_tokens: 700, output_config: { effort: "low" }, system: SYSTEM,
    messages: [...history, { role: "user", content: `CONTEXTO:\n${contexto}\n\nPregunta: ${q}` }],
  } as any).catch((e: Error) => { console.warn("cafecito", e.message); return null; });
  if (!r) return json({ error: "Se me cayó el café ☕ Intenta en un minuto." }, 502);
  ctx.waitUntil(track(env, "cafecito", t0, r as any));
  if ((r as any).stop_reason === "refusal") return json({ answer: "Esa no la puedo responder ☕ Pregúntame de dinero, CETES, dólar o ahorro.\n\nInformación, no asesoría financiera." });
  const answer = ((r as any).content as { type: string; text?: string }[]).map((b) => (b.type === "text" ? b.text ?? "" : "")).join("").trim();
  return json({ answer, left: Math.max(0, POR_PERSONA - yo) });
}
