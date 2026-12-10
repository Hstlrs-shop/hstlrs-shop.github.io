// Capa de IA (Claude): clasifica impacto, reescribe titulares en español con
// resumen propio (nunca copiamos el artículo) y redacta la edición diaria.

import Anthropic from "@anthropic-ai/sdk";
import type { Env } from "./env";

export interface Candidate {
  id: string;
  title: string;
  summary: string;
  source: string;
  scope: string;
}

export interface Analysis {
  id: string;
  impact: number;
  category: string;
  assets: string[];
  bias: "alcista" | "bajista" | "mixto" | "neutral";
  headline_es: string;
  brief_es: string;
}

const ANALYSIS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["items"],
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "impact", "category", "assets", "bias", "headline_es", "brief_es"],
        properties: {
          id: { type: "string" },
          impact: { type: "integer", description: "1 = irrelevante para mercados, 5 = mueve mercados de inmediato" },
          category: { type: "string" },
          assets: { type: "array", items: { type: "string" } },
          bias: { type: "string", enum: ["alcista", "bajista", "mixto", "neutral"] },
          headline_es: { type: "string" },
          brief_es: { type: "string" },
        },
      },
    },
  },
} as const;

const SYSTEM_CLASSIFY = `Eres el editor de mesa de un servicio de noticias financieras en español.
Para cada titular recibido devuelve:
- impact (1-5): cuánto puede mover precios de activos en las próximas horas. 5 = decisión de tasas sorpresa, dato macro clave fuera de consenso, guerra/sanciones nuevas, quiebra sistémica. 1 = sin efecto en mercados.
- category: una de bancos centrales, inflación, empleo, crecimiento, comercio/geopolítica, energía, crédito, empresas, regulación, divisas, bolsas, renta fija, cripto, política, general.
- assets: activos o índices más expuestos (ej. "S&P 500", "USD/MXN", "Brent", "Bono 10A EE.UU."). Máximo 4. Vacío si impact <= 2.
- bias: efecto probable sobre esos activos. Usa "neutral" o "mixto" si no está claro.
- headline_es: titular propio en español, máximo 110 caracteres, factual, sin clickbait.
- brief_es: una o dos frases propias en español explicando por qué importa al inversor. No copies texto de la fuente.
Es información, no asesoría: nunca digas "compra" o "vende".`;

export function client(env: Env): Anthropic {
  return new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
}

/** Fase 1 (medir): guarda tokens y duración de cada llamada en D1. Nunca rompe la llamada si falla. */
type Usage = { input_tokens?: number | null; output_tokens?: number | null; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null };
export async function track(env: Env, task: string, t0: number, r: { model?: string; usage?: Usage; stop_reason?: string | null }): Promise<void> {
  try {
    const u = r.usage ?? {};
    await env.DB.prepare("INSERT INTO ai_usage (ts, task, model, input_tokens, output_tokens, cache_read, cache_write, ms, stop) VALUES (?,?,?,?,?,?,?,?,?)")
      .bind(Date.now(), task, r.model ?? "?", u.input_tokens ?? 0, u.output_tokens ?? 0, u.cache_read_input_tokens ?? 0, u.cache_creation_input_tokens ?? 0, Date.now() - t0, r.stop_reason ?? null).run();
  } catch (e) { console.log("ai_usage", String(e)); }
}

/** Analiza un lote de titulares en una sola llamada (más barato y rápido). */
export async function analyze(env: Env, batch: Candidate[]): Promise<Analysis[]> {
  if (!env.ANTHROPIC_API_KEY || batch.length === 0) return [];
  // Clasificar es tarea sencilla y de mucho volumen: modelo rápido por defecto (CLAUDE_CLASSIFY_MODEL)
  const model = env.CLAUDE_CLASSIFY_MODEL || "claude-haiku-5-5";
  const params = {
    model, max_tokens: 8000, system: SYSTEM_CLASSIFY,
    output_config: { effort: "low" as const, format: { type: "json_schema" as const, schema: ANALYSIS_SCHEMA } },
    messages: [{ role: "user" as const, content: JSON.stringify(batch) }],
  };
  const t0 = Date.now();
  const response = model.startsWith("claude-haiku")
    ? await client(env).messages.create(params)
    : await client(env).beta.messages.create({ ...params, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" });
  await track(env, "classify", t0, response as any);
  if (response.stop_reason === "refusal" || response.stop_reason === "max_tokens") return [];
  const text = response.content.find((b) => b.type === "text");
  if (!text || text.type !== "text") return [];
  const parsed = JSON.parse(text.text) as { items: Analysis[] };
  const ids = new Set(batch.map((c) => c.id));
  return parsed.items
    .filter((a) => ids.has(a.id))
    .map((a) => ({ ...a, impact: Math.max(1, Math.min(5, Math.round(a.impact))) }));
}

const SYSTEM_DIGEST = `Eres el editor jefe de un newsletter financiero en español para inversores minoristas de Latinoamérica y España.
Escribe la edición del día en Markdown con esta estructura:
# (asunto atractivo y factual, máx. 70 caracteres)
Un párrafo "En 30 segundos" con lo esencial.
## Lo que mueve el mercado hoy (3-5 noticias globales, cada una: titular en negrita, 2-3 frases de contexto e impacto, enlace a la fuente)
## En casa (noticias nacionales, mismo formato)
## Qué vigilar (agenda/eventos próximos que se deduzcan de las noticias)
Termina con: "_Esto es información, no asesoría de inversión._"
Tono claro, directo, sin jerga innecesaria. Redacción 100 % propia: no copies frases de las fuentes. Usa solo los hechos que te paso; no inventes cifras.`;

export async function writeDigest(env: Env, items: unknown[]): Promise<string | null> {
  if (!env.ANTHROPIC_API_KEY || items.length === 0) return null;
  const t0 = Date.now();
  const response = await client(env).beta.messages.create({
    model: env.CLAUDE_MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium" },
    system: SYSTEM_DIGEST,
    messages: [{ role: "user", content: `Noticias de las últimas 24 h (JSON):\n${JSON.stringify(items)}` }],
  });
  await track(env, "digest", t0, response as any);
  if (response.stop_reason === "refusal") return null;
  return response.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim() || null;
}

const SYSTEM_ASK = `Eres "Lana", la analista de Lana con Café: explicas en español de México, claro y cercano, qué está pasando en los mercados y cómo puede afectar al bolsillo.
Reglas:
- Texto plano (sin Markdown ni HTML). Puedes usar 1-2 emojis.
- Apóyate en las noticias numeradas que te paso y cítalas así: [3]. Si no hay noticias sobre lo que preguntan, dilo y da contexto general educativo.
- No inventes cifras ni hechos que no estén en las noticias.
- Si te digo qué temas sigue el usuario (su radar) y la noticia los toca, explica la conexión ("como sigues el peso…"). Si no los toca, no los fuerces.
- Puedes usar la conversación previa para entender preguntas de seguimiento ("¿y eso cómo afecta al dólar?").
- Nunca digas "compra" o "vende" ni des recomendaciones personalizadas. Explica escenarios e impactos posibles.
- Si preguntan algo que no es de economía, finanzas o mercados, redirige amablemente.`;

export interface AskInput {
  question: string;
  news: { title: string; brief: string | null; source: string }[];
  focus?: { title: string; brief: string | null; source: string; assets: string[]; bias: string | null } | null;
  radar: string[];
  history: { role: "user" | "assistant"; text: string }[];
  deep: boolean;
  datos?: string;   // cifras oficiales del día (CETES de Banxico, inflación del INEGI) para no depender de las noticias
}

/**
 * Respuesta de Lana. Rápida (CLAUDE_FAST_MODEL; en wrangler.toml es Sonnet 5.5 desde el 10/12/2026): barata, para el día a día.
 * Profunda (/analiza, CLAUDE_MODEL = Opus 5.5): más contexto y más razonamiento.
 */
export async function answerQuestion(env: Env, input: AskInput): Promise<string | null> {
  if (!env.ANTHROPIC_API_KEY) return null;
  const context = input.news.map((n, i) => `[${i + 1}] ${n.title}${n.brief ? ` — ${n.brief}` : ""} (${n.source})`).join("\n");
  const focus = input.focus
    ? `NOTICIA SOBRE LA QUE PREGUNTA:\n${input.focus.title}${input.focus.brief ? ` — ${input.focus.brief}` : ""} (${input.focus.source})` +
      (input.focus.assets.length ? `\nActivos expuestos: ${input.focus.assets.join(", ")}${input.focus.bias ? ` (sesgo ${input.focus.bias})` : ""}` : "") + "\n\n"
    : "";
  const radar = input.radar.length ? `Temas que sigue el usuario (su radar): ${input.radar.join(", ")}\n\n` : "";
  const length = input.deep ? "Responde en máximo 1800 caracteres, con estructura: qué pasó, por qué importa, escenarios y qué vigilar." : "Responde en máximo 800 caracteres (límite estricto: si te pasas, se corta).";
  const messages = [
    ...input.history.map((h) => ({ role: h.role, content: h.text })),
    { role: "user" as const, content: `${input.datos ? `DATOS OFICIALES DE HOY (úsalos y cita la fuente):\n${input.datos}\n\n` : ""}${focus}Noticias recientes:\n${context}\n\n${radar}${length}\n\nPregunta: ${input.question}` },
  ];
  const system = SYSTEM_ASK;

  let content: { type: string; text?: string }[];
  let stop: string | null;
  const t0 = Date.now();
  if (input.deep) {
    const r = await client(env).beta.messages.create({
      model: env.CLAUDE_MODEL, max_tokens: 12000, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
      output_config: { effort: "medium" }, system, messages,
    });
    content = r.content as any; stop = r.stop_reason;
    await track(env, "ask_deep", t0, r as any);
  } else {
    const r = await client(env).messages.create({
      model: env.CLAUDE_FAST_MODEL || "claude-haiku-5-5", max_tokens: 3000,
      output_config: { effort: "low" }, system, messages,
    });
    content = r.content as any; stop = r.stop_reason;
    await track(env, "ask_fast", t0, r as any);
  }
  if (stop === "refusal") return "Esa no la puedo responder. Pregúntame sobre mercados, economía o tu dinero ☕";
  return content.map((b) => (b.type === "text" ? b.text ?? "" : "")).join("").trim() || null;
}

// ---------- "¿Por qué se movió?" (bot /accion): explica el movimiento de una acción con nuestras noticias ----------
const SYSTEM_PORQUE = `Eres "Lana", de Lana con Café. Explicas en español de México, claro y cercano, por qué pudo moverse hoy una acción de Wall Street.
Reglas:
- Texto plano (sin Markdown ni HTML), máximo 600 caracteres, 1 emoji como mucho.
- Usa SOLO las noticias numeradas que te paso y cítalas así: [2]. No inventes cifras, fechas ni hechos que no estén ahí.
- Habla en condicional ("podría deberse a", "coincide con"): una noticia no prueba la causa de un precio.
- Si las noticias no explican el movimiento, dilo con honestidad y menciona que también influye el ánimo general del mercado.
- Nunca digas "compra", "vende" ni si conviene invertir; no predigas el precio.`;

export async function explicarMovimiento(env: Env, input: {
  empresa: string; simbolo: string; precio: string; moneda: string; cambioPct: string; abierto: boolean;
  noticias: { title: string; brief: string | null; source: string }[];
}): Promise<string | null> {
  if (!env.ANTHROPIC_API_KEY) return null;
  const lista = input.noticias.map((n, i) => `[${i + 1}] ${n.title}${n.brief ? ` — ${n.brief}` : ""} (${n.source})`).join("\n");
  const t0 = Date.now();
  const r = await client(env).messages.create({
    model: env.CLAUDE_FAST_MODEL || "claude-haiku-5-5", max_tokens: 1500,
    output_config: { effort: "low" }, system: SYSTEM_PORQUE,
    messages: [{ role: "user", content:
      `${input.empresa} (${input.simbolo}) ${input.abierto ? "hoy va" : "cerró la última sesión"} ${input.cambioPct}% en ${input.precio} ${input.moneda}.\n\nNoticias de los últimos 2 días que la mencionan:\n${lista}\n\n¿Por qué pudo moverse?` }],
  });
  await track(env, "porque", t0, r as any);
  if (r.stop_reason === "refusal") return null;
  return (r.content as any[]).map((b) => (b.type === "text" ? b.text ?? "" : "")).join("").trim() || null;
}

// ---------- Kit de contenido diario para redes (TikTok/Reels/Shorts y WhatsApp) ----------
export interface ContentKit {
  hook: string;          // primera frase del video (0-3 s)
  script: string;        // guion completo de ~45 s
  caption: string;       // descripción para TikTok/Instagram
  hashtags: string[];
  whatsapp: string;      // texto para el Canal de WhatsApp
}

const KIT_SCHEMA = {
  type: "object", additionalProperties: false,
  required: ["hook", "script", "caption", "hashtags", "whatsapp"],
  properties: {
    hook: { type: "string" }, script: { type: "string" }, caption: { type: "string" },
    hashtags: { type: "array", items: { type: "string" } }, whatsapp: { type: "string" },
  },
} as const;

const SYSTEM_KIT = `Eres el productor de contenido de "Lana con Café", marca mexicana de noticias que mueven tu dinero (tono: cercano, claro, de México, con café ☕; nunca alarmista ni de "hazte rico").
Con las 3 noticias que te paso escribe:
- hook: primera frase del video, máx. 12 palabras, que detenga el scroll (pregunta o dato fuerte, sin clickbait falso).
- script: guion para video vertical de 40-50 s hablado a cámara: hook, luego "1.", "2.", "3." (una noticia cada una: qué pasó y qué significa para el bolsillo, 2 frases), y cierre: "Te aviso al instante en Telegram, link en mi perfil. ¡Salud con café! ☕". Texto plano, frases cortas para leer en voz alta. Marca pausas con " / ".
- caption: 1-2 líneas para TikTok/Instagram con una pregunta para comentarios.
- hashtags: 6-8 relevantes en español (sin #), mezcla de amplios (finanzaspersonales) y del tema (banxico, dolar).
- whatsapp: mensaje para Canal de WhatsApp: "☕ *Lo que mueve tu dinero hoy*" y luego las 3 noticias con emoji, 1 frase cada una y un espacio para su enlace marcado como {LINK1}, {LINK2}, {LINK3}; termina con "⚡ Alertas al instante: {BOT}". Usa *negritas* estilo WhatsApp.
Es información, no asesoría: nunca digas "compra" o "vende". No inventes cifras que no estén en las noticias.`;

export async function writeContentKit(env: Env, news: { title: string; brief: string | null; source: string }[]): Promise<ContentKit | null> {
  if (!env.ANTHROPIC_API_KEY || news.length === 0) return null;
  const t0 = Date.now();
  const r = await client(env).beta.messages.create({
    model: env.CLAUDE_MODEL, max_tokens: 8000, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
    output_config: { effort: "medium", format: { type: "json_schema", schema: KIT_SCHEMA } },
    system: SYSTEM_KIT,
    messages: [{ role: "user", content: news.map((n, i) => `${i + 1}. ${n.title}${n.brief ? ` — ${n.brief}` : ""} (${n.source})`).join("\n") }],
  });
  await track(env, "kit", t0, r as any);
  if (r.stop_reason === "refusal" || r.stop_reason === "max_tokens") return null;
  const t = r.content.find((b) => b.type === "text");
  return t && t.type === "text" ? (JSON.parse(t.text) as ContentKit) : null;
}
