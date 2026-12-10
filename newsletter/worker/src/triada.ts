// "Tríada": el dueño, ChatGPT y Claude se coordinan en una página privada de Notion (tablero de relevos).
// Este módulo lleva esa conversación a Telegram, solo con el dueño (ADMIN_CHAT_ID):
//   · Novedades: cada 15 min (8:00–21:59 CDMX) avisa de las líneas nuevas del "Registro de relevos".
//   · /t en el bot: muestra las decisiones pendientes; "/t <texto>" anota la respuesta del dueño en el tablero.
// Apagado mientras no existan los secretos NOTION_TOKEN y TRIADA_PAGE_ID (nada cambia sin ellos).
// El repositorio es público: aquí no van IDs de páginas ni datos privados; todo llega por secretos.

import type { Env } from "./env";

const NOTION = "https://api.notion.com/v1";
const NOTION_VERSION = "2022-06-28";
const CDMX = 6 * 3600_000; // UTC-6, sin horario de verano
export const ETIQUETA_DUENO = "Dueño (Telegram)";
export const ENCABEZADO = "🔺 Tríada";
const MAX_NOTA = 1000;
const MAX_VISTOS = 300;

type Fetch = typeof fetch;
type Bloque = { id?: string; type: string; [k: string]: any };

export const triadaActiva = (env: Env) => !!(env.NOTION_TOKEN && env.TRIADA_PAGE_ID);

/** Texto plano de un bloque de Notion (párrafo, viñeta, encabezado, etc.). */
export function textoBloque(b: Bloque): string {
  const rt = b?.[b.type]?.rich_text;
  return Array.isArray(rt) ? rt.map((r: any) => r?.plain_text ?? r?.text?.content ?? "").join("").trim() : "";
}

/** Agrupa los bloques de primer nivel por encabezado: { "Bandeja de decisiones…": ["…", …] }. */
export function secciones(bloques: Bloque[]): Map<string, string[]> {
  const m = new Map<string, string[]>();
  let actual = "";
  for (const b of bloques) {
    if (/^heading_[123]$/.test(b.type)) { actual = textoBloque(b); m.set(actual, []); continue; }
    if (!actual) continue;
    const t = textoBloque(b);
    if (t) m.get(actual)!.push(t);
  }
  return m;
}

function seccion(bloques: Bloque[], prefijo: string): string[] {
  for (const [titulo, items] of secciones(bloques)) {
    if (titulo.toLowerCase().startsWith(prefijo.toLowerCase())) return items;
  }
  return [];
}

/** Decisiones que esperan al dueño (sin el marcador "(vacía)"). */
export const bandeja = (bloques: Bloque[]) => seccion(bloques, "Bandeja de decisiones").filter((t) => !/^\(vac[ií]a\)$/i.test(t));
/** Líneas del registro de relevos, en orden. */
export const registro = (bloques: Bloque[]) => seccion(bloques, "Registro de relevos");

/** Clave corta y estable de una línea (para no avisar dos veces de lo mismo). */
export function clave(linea: string): string {
  let h = 2166136261;
  for (let i = 0; i < linea.length; i++) h = Math.imul(h ^ linea.charCodeAt(i), 16777619) >>> 0;
  return h.toString(36);
}

/** Líneas nuevas que no son del propio dueño. Devuelve también la lista de vistos actualizada. */
export function novedades(lineas: string[], vistos: string[]): { nuevas: string[]; vistos: string[] } {
  const set = new Set(vistos);
  const nuevas = lineas.filter((l) => !set.has(clave(l)) && !l.includes(ETIQUETA_DUENO));
  const todos = [...vistos, ...lineas.map(clave).filter((k) => !set.has(k))];
  return { nuevas, vistos: [...new Set(todos)].slice(-MAX_VISTOS) };
}

/** Fecha y hora de CDMX "AAAA-MM-DD HH:MM". */
export const horaCdmx = (ms = Date.now()) => new Date(ms - CDMX).toISOString().slice(0, 16).replace("T", " ");

/** Limpia la nota del dueño: una sola línea razonable, sin vacíos. */
export function limpiarNota(t: string): string | null {
  const s = String(t ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_NOTA);
  return s ? s : null;
}

function cabeceras(env: Env) {
  return { authorization: `Bearer ${env.NOTION_TOKEN}`, "notion-version": NOTION_VERSION, "content-type": "application/json" };
}

/** Lee los bloques de primer nivel de la página del tablero (hasta 5 páginas de 100). */
export async function leerTablero(env: Env, f: Fetch = fetch): Promise<Bloque[]> {
  const out: Bloque[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < 5; i++) {
    const q = new URLSearchParams({ page_size: "100", ...(cursor ? { start_cursor: cursor } : {}) });
    const r = await f(`${NOTION}/blocks/${env.TRIADA_PAGE_ID}/children?${q}`, { headers: cabeceras(env) });
    if (!r.ok) throw new Error(`Notion ${r.status}`);
    const j = (await r.json()) as { results: Bloque[]; has_more?: boolean; next_cursor?: string };
    out.push(...j.results);
    if (!j.has_more || !j.next_cursor) break;
    cursor = j.next_cursor;
  }
  return out;
}

/** Anota la respuesta del dueño al final del tablero (queda bajo "Registro de relevos"). */
export async function anotar(env: Env, nota: string, ahora = Date.now(), f: Fetch = fetch): Promise<string> {
  const linea = `${horaCdmx(ahora)} · ${ETIQUETA_DUENO}: ${nota}`;
  const r = await f(`${NOTION}/blocks/${env.TRIADA_PAGE_ID}/children`, {
    method: "PATCH",
    headers: cabeceras(env),
    body: JSON.stringify({ children: [{ object: "block", type: "bulleted_list_item", bulleted_list_item: { rich_text: [{ type: "text", text: { content: linea } }] } }] }),
  });
  if (!r.ok) throw new Error(`Notion ${r.status}`);
  return linea;
}

/** Texto (plano) del aviso de novedades para Telegram. */
export function mensajeNovedades(nuevas: string[], pendientes: string[]): string {
  const l = [`${ENCABEZADO} · novedades`, ...nuevas.slice(0, 8).map((x) => `• ${x}`)];
  if (nuevas.length > 8) l.push(`…y ${nuevas.length - 8} más en el tablero.`);
  if (pendientes.length) l.push("", `Decisiones pendientes: ${pendientes.length}. Escribe /t para verlas.`);
  l.push("", "Responde con /t y tu mensaje (o respondiendo a este mensaje) y queda anotado en el tablero.");
  return l.join("\n").slice(0, 4000);
}

/** Cada 15 min, de 8:00 a 21:59 CDMX: avisa al dueño de lo nuevo en el registro. La primera vez solo memoriza.
 *  `enviar` manda el texto al chat del dueño (en producción, tgCall → bot). */
export async function triadaTick(env: Env, enviar: (texto: string) => Promise<unknown>, ahora = Date.now(), f: Fetch = fetch): Promise<number> {
  if (!triadaActiva(env) || !env.ADMIN_CHAT_ID) return 0;
  const local = new Date(ahora - CDMX);
  if (local.getUTCMinutes() % 15 !== 11 || local.getUTCHours() < 8 || local.getUTCHours() > 21) return 0;
  const bloques = await leerTablero(env, f);
  const fila = await env.DB.prepare("SELECT v FROM flags WHERE k = 'triada:vistos'").first<{ v: string }>();
  const previos: string[] | null = fila ? JSON.parse(fila.v) : null;
  const { nuevas, vistos } = novedades(registro(bloques), previos ?? []);
  await env.DB.prepare("INSERT OR REPLACE INTO flags (k, v) VALUES ('triada:vistos', ?1)").bind(JSON.stringify(vistos)).run();
  if (!previos || !nuevas.length) return 0;
  await enviar(mensajeNovedades(nuevas, bandeja(bloques)));
  return nuevas.length;
}

/** /bot/triada (solo el dueño): op "ver" = decisiones pendientes y últimos relevos; op "nota" = anotar respuesta. */
export async function triadaBot(env: Env, b: Record<string, any>, f: Fetch = fetch): Promise<Record<string, unknown>> {
  if (!triadaActiva(env)) return { error: "La tríada aún no está conectada (faltan NOTION_TOKEN y TRIADA_PAGE_ID)." };
  if (!env.ADMIN_CHAT_ID || String(b.tg) !== String(env.ADMIN_CHAT_ID)) return { error: "Solo el administrador puede usar este comando." };
  try {
    if (b.op === "nota") {
      const nota = limpiarNota(b.texto);
      if (!nota) return { error: "Escribe tu mensaje después de /t" };
      return { ok: true, linea: await anotar(env, nota, Date.now(), f) };
    }
    const bloques = await leerTablero(env, f);
    return { ok: true, bandeja: bandeja(bloques), ultimos: registro(bloques).slice(-3) };
  } catch (e) {
    return { error: `No pude leer o escribir el tablero (${(e as Error).message.slice(0, 80)}). Intenta en un minuto.` };
  }
}

// ─── Botones Sí / No / Cambiar del briefing ───
// Tríada (Claude ↔ ChatGPT ↔ dueño): el briefing de la mañana manda las decisiones del día con botones
// Sí / No / Cambiar. El bot guarda cada respuesta en su KV (`triada:<fecha>`) y el briefing del día
// siguiente las lee en GET /mente/respuestas para pasarlas al tablero de relevos en Notion.

export type Respuesta = { r: "si" | "no" | "cambiar"; texto?: string; ts: number };
export type Triada = { fecha: string; decisiones: string[]; respuestas: Record<string, Respuesta> };

export const MAX_DECISIONES = 8;

/** Deja solo textos útiles: sin vacíos, una línea, máx. 300 caracteres y 8 decisiones. */
export function limpiarDecisiones(x: unknown): string[] {
  if (!Array.isArray(x)) return [];
  return x
    .map((s) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, 300))
    .filter(Boolean)
    .slice(0, MAX_DECISIONES);
}

/** Fecha AAAA-MM-DD en la Ciudad de México. */
export function fechaCdmx(ms = Date.now()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
}

/** Una fila de botones por decisión: «1 ✅ Sí», «1 ❌ No», «1 ✏️ Cambiar». */
export function tecladoTriada(fecha: string, n: number) {
  return {
    inline_keyboard: Array.from({ length: n }, (_, i) => {
      const k = i + 1;
      return [
        { text: `${k} ✅ Sí`, callback_data: `td:${fecha}:${k}:si` },
        { text: `${k} ❌ No`, callback_data: `td:${fecha}:${k}:no` },
        { text: `${k} ✏️ Cambiar`, callback_data: `td:${fecha}:${k}:cx` },
      ];
    }),
  };
}

/** Texto legible de las respuestas, para el resumen y el tablero. */
export function resumenRespuestas(t: Triada): string[] {
  return t.decisiones.map((d, i) => {
    const r = t.respuestas[String(i + 1)];
    const v = !r ? "sin respuesta" : r.r === "si" ? "Sí" : r.r === "no" ? "No" : `Cambiar: ${r.texto ?? ""}`;
    return `${i + 1}. ${d} → ${v}`;
  });
}
