// "Cafecito en audio": de lunes a viernes, después de la edición de las 5:17, Haiku la resume en un
// guion de 1 minuto, Speko lo graba con la voz de Valeria y el audio le llega al administrador con
// ✅/❌. Solo con su ✅ sale en el canal gratis; después cualquiera lo pide en el bot con /audio.
// Costo aproximado medido el 7/12/2026: 0.02 USD de voz por audio (+ centavos de Haiku).
import type { Env } from "./env";
import { client, track } from "./ai";
import { tgCall } from "./telegram";
import { fechaHablada, revisarGuion } from "./textutil";

const CDMX_OFFSET = 6 * 3600_000;
const dia = (ms = Date.now()) => new Date(ms - CDMX_OFFSET).toISOString().slice(0, 10);
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");


const SYSTEM_AUDIO = `Eres Cafecito, la locutora de Lana con Café. Conviertes la edición del día en un guion para leer en voz alta en 1 minuto, en español de México.
Reglas:
- Entre 120 y 150 palabras. Solo el texto que se lee: sin títulos, viñetas, emojis, enlaces ni acotaciones.
- Empieza exactamente con: "¡Buenos días! Soy Cafecito, de Lana con Café, y esto es lo que mueve tu dinero este {FECHA}."
- Usa SOLO datos que estén en la edición. No inventes cifras, fechas ni nombres. Si un dato no está, no lo digas.
- Escribe los números como se dicen: "1.5 por ciento", "18 pesos con 10 centavos". Siglas difíciles, explicadas: "la Reserva Federal de Estados Unidos".
- Tono cálido y tranquilo, nunca alarmista. Nunca digas "compra", "vende", "invierte en" ni des recomendaciones.
- Cierra exactamente con: "Las fuentes están en la edición de hoy, en lanaconcafe punto com. Esto es información, no asesoría financiera. ¡Buen café!"`;

/** Pide a Haiku el guion de 1 minuto a partir del markdown de la edición. */
export async function guionAudio(env: Env, id: string, markdown: string): Promise<string | null> {
  if (!env.ANTHROPIC_API_KEY) return null;
  const t0 = Date.now();
  const r = await client(env).messages.create({
    model: env.CLAUDE_FAST_MODEL || "claude-haiku-5-5", max_tokens: 1200, output_config: { effort: "low" },
    system: SYSTEM_AUDIO.replace("{FECHA}", fechaHablada(id)),
    // Sin los enlaces: no se leen y ahorran tokens
    messages: [{ role: "user", content: `Edición de hoy:\n\n${markdown.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").slice(0, 12000)}` }],
  } as any);
  await track(env, "audio", t0, r as any);
  if ((r as any).stop_reason === "refusal") return null;
  const txt = ((r as any).content as any[]).map((b) => (b.type === "text" ? b.text ?? "" : "")).join("").trim();
  return revisarGuion(txt);
}


/** Graba el guion con Speko (voz Valeria, la misma de los Reels). Devuelve el WAV. */
export async function grabar(env: Env, texto: string): Promise<{ audio: ArrayBuffer; tipo: string } | { error: string }> {
  if (!env.SPEKO_API_KEY) return { error: "falta el secreto SPEKO_API_KEY" };
  const r = await fetch("https://api.speko.dev/v1/synthesize", {
    method: "POST",
    headers: { authorization: `Bearer ${env.SPEKO_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({
      text: texto, intent: { language: "es-MX" },
      voice: "es-MX-Valeria:MAI-Voice-2.1", model: "MAI-Voice-2.1", speed: 1.1,
      instructions: "Locutora de radio financiera mexicana: cálida, segura, cercana, con pausas naturales y énfasis en las cifras.",
      constraints: { allowedProviders: { tts: ["azure"] } },
    }),
  });
  if (!r.ok) return { error: `Speko ${r.status}: ${(await r.text()).slice(0, 200)}` };
  const audio = await r.arrayBuffer();
  if (audio.byteLength < 10_000) return { error: `Speko devolvió un audio vacío (${audio.byteLength} bytes)` };
  return { audio, tipo: r.headers.get("content-type") || "audio/wav" };
}

/** Sube el archivo a Telegram a través del bot (que tiene la llave) y devuelve el file_id. */
async function subirAlAdmin(env: Env, id: string, guion: string, audio: ArrayBuffer, tipo: string): Promise<string | null> {
  if (!env.BOT || !env.INTERNAL_SECRET || !env.ADMIN_CHAT_ID) return null;
  const ext = /mpeg|mp3/.test(tipo) ? "mp3" : /ogg|opus/.test(tipo) ? "ogg" : "wav";
  const campos = {
    chat_id: env.ADMIN_CHAT_ID, parse_mode: "HTML", title: `Cafecito en audio · ${fechaHablada(id)}`, performer: "Lana con Café",
    caption: (`🎧 <b>Cafecito en audio · ${esc(fechaHablada(id))}</b>\nEscúchalo y decide. Solo con tu ✅ sale en el canal.\n\n<i>${esc(guion)}</i>`).slice(0, 1024),
    reply_markup: JSON.stringify({ inline_keyboard: [[{ text: "✅ Publicar en el canal", callback_data: `au:${id}:ok` }, { text: "❌ Descartar", callback_data: `au:${id}:no` }]] }),
  };
  const res = await env.BOT.fetch(`https://bot/internal/tgfile?method=sendAudio&field=audio&name=cafecito-${id}.${ext}&type=${encodeURIComponent(tipo)}`, {
    method: "POST", headers: { "x-internal-secret": env.INTERNAL_SECRET, "x-tg-fields": encodeURIComponent(JSON.stringify(campos)) }, body: audio,
  });
  const j = (await res.json().catch(() => ({}))) as any;
  const m = j?.result;
  return m?.audio?.file_id ?? m?.document?.file_id ?? m?.voice?.file_id ?? (console.warn("audio a Telegram", j?.description), null);
}

const guardar = (env: Env, k: string, v: string) => env.DB.prepare("INSERT OR REPLACE INTO flags (k, v) VALUES (?1, ?2)").bind(k, v).run();
const leer = async (env: Env, k: string) => ((await env.DB.prepare("SELECT v FROM flags WHERE k = ?1").bind(k).first<any>())?.v as string | undefined) ?? null;

/** Arma y manda el audio del día al admin. Cron: lunes a viernes, 5:25–5:40 CDMX. `force` = prueba manual del admin. */
export async function audioDiario(env: Env, force = false): Promise<{ ok?: true; error?: string }> {
  const now = Date.now(), local = new Date(now - CDMX_OFFSET), id = dia(now);
  if (!force) {
    const min = local.getUTCHours() * 60 + local.getUTCMinutes();
    if (local.getUTCDay() === 0 || local.getUTCDay() === 6 || min < 325 || min > 340 || !env.SPEKO_API_KEY) return {};
  }
  const ed = await env.DB.prepare("SELECT markdown FROM digests WHERE id = ?1").bind(id).first<any>();
  if (!ed) return { error: "todavía no hay edición de hoy" };
  if (!force) {
    const ya = await env.DB.prepare("INSERT OR IGNORE INTO flags (k, v) VALUES (?1, '1')").bind(`audio:${id}`).run();
    if (!ya.meta.changes) return {}; // ya se hizo hoy
  }
  const guion = await guionAudio(env, id, ed.markdown);
  if (!guion) return { error: "el guion no pasó la revisión (largo, palabras prohibidas o sin aviso)" };
  const g = await grabar(env, guion);
  if ("error" in g) return { error: g.error };
  const fileId = await subirAlAdmin(env, id, guion, g.audio, g.tipo);
  if (!fileId) return { error: "Telegram no aceptó el archivo" };
  await guardar(env, `audio_file:${id}`, fileId);
  return { ok: true };
}

/** Rutas del bot: decidir (admin), pedir el de hoy (/audio) o generarlo a mano (admin). */
export async function audioBot(env: Env, tg: number, op: string, id: string): Promise<Record<string, unknown>> {
  const admin = String(tg) === String(env.ADMIN_CHAT_ID);
  if (op === "hoy") {
    const hoy = dia();
    for (const d of [hoy, dia(Date.now() - 86_400_000), dia(Date.now() - 2 * 86_400_000), dia(Date.now() - 3 * 86_400_000)]) {
      const ok = await leer(env, `audio_ok:${d}`);
      if (ok) return { file_id: ok, fecha: fechaHablada(d), hoy: d === hoy };
    }
    return { error: "Todavía no hay audio publicado. Sale de lunes a viernes por la mañana ☕" };
  }
  if (!admin) return { error: "Solo el administrador puede hacer esto." };
  if (op === "generar") return await audioDiario(env, true);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(id)) return { error: "día inválido" };
  const fileId = await leer(env, `audio_file:${id}`);
  if (!fileId) return { error: "No encontré ese audio." };
  if (op === "no") { await guardar(env, `audio_no:${id}`, "1"); return { ok: true, status: "descartado" }; }
  if (op !== "ok") return { error: "opción inválida" };
  if (await leer(env, `audio_ok:${id}`)) return { ok: true, status: "publicado" };
  await tgCall(env, "sendAudio", {
    chat_id: env.TELEGRAM_FREE_CHAT, audio: fileId, parse_mode: "HTML", title: `Cafecito en audio · ${fechaHablada(id)}`, performer: "Lana con Café",
    caption: `🎧 <b>Cafecito en audio · ${esc(fechaHablada(id))}</b>\nLa edición de hoy en 1 minuto. Fuentes: <a href="${env.SITE_URL}/edicion.html">la edición completa</a>.\n\n<i>Información, no asesoría financiera.</i>`,
  });
  await guardar(env, `audio_ok:${id}`, fileId);
  return { ok: true, status: "publicado" };
}
