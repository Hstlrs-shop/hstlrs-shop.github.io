import { test } from "node:test";
import assert from "node:assert/strict";
import {
  anotar, bandeja, clave, ENCABEZADO, ETIQUETA_DUENO, horaCdmx, leerTablero, limpiarNota, mensajeNovedades,
  novedades, registro, secciones, textoBloque, triadaActiva, triadaBot, triadaTick,
} from "../src/triada.ts";
import { fechaCdmx, limpiarDecisiones, resumenRespuestas, tecladoTriada } from "../src/triada.ts";
import { mensajeTriada, textoTriada } from "../../bot/worker.js";

const rt = (t: string) => ({ rich_text: [{ plain_text: t }] });
const h2 = (t: string) => ({ type: "heading_2", heading_2: rt(t) });
const li = (t: string) => ({ type: "bulleted_list_item", bulleted_list_item: rt(t) });
const p = (t: string) => ({ type: "paragraph", paragraph: rt(t) });

const TABLERO = [
  p("Creado por Claude."),
  h2("Sistema de tríada · aprobado"),
  li("09:00 · ChatGPT"),
  h2("Bandeja de decisiones (Alejandro · Sí / No / Cambiar X)"),
  li("¿Apruebas el texto de la ficha? Sí / No / Cambiar X"),
  li("¿Fusionar la rama? Sí / No"),
  h2("Registro de relevos"),
  li("2026-12-10 · Claude · Tablero creado"),
  li("2026-12-10 · Claude · Demo entregada"),
];

const ENV = (extra: Record<string, unknown> = {}) => ({ NOTION_TOKEN: "ntn_x", TRIADA_PAGE_ID: "pagina", ADMIN_CHAT_ID: "42", ...extra }) as any;

function notionFalso(bloques: any[], registroLlamadas: any[] = []) {
  return (async (url: string, init?: RequestInit) => {
    registroLlamadas.push({ url, init });
    if (init?.method === "PATCH") return new Response("{}", { status: 200 });
    return new Response(JSON.stringify({ results: bloques, has_more: false }), { status: 200 });
  }) as typeof fetch;
}

/** D1 mínima en memoria para la tabla flags. */
function dbFalsa() {
  const flags = new Map<string, string>();
  return {
    flags,
    prepare(sql: string) {
      let args: unknown[] = [];
      const st = {
        bind(...a: unknown[]) { args = a; return st; },
        async first() { const v = flags.get("triada:vistos"); return sql.startsWith("SELECT") && v ? { v } : null; },
        async run() { flags.set("triada:vistos", String(args[0])); return {}; },
      };
      return st;
    },
  };
}

test("lee texto de bloques y agrupa por encabezado", () => {
  assert.equal(textoBloque(li(" hola ")), "hola");
  assert.equal(textoBloque({ type: "divider", divider: {} }), "");
  const s = secciones(TABLERO as any);
  assert.deepEqual(s.get("Registro de relevos"), ["2026-12-10 · Claude · Tablero creado", "2026-12-10 · Claude · Demo entregada"]);
  assert.equal(s.has(""), false, "lo que va antes del primer encabezado no cuenta");
});

test("bandeja ignora «(vacía)» y registro devuelve las líneas en orden", () => {
  assert.equal(bandeja(TABLERO as any).length, 2);
  assert.deepEqual(bandeja([h2("Bandeja de decisiones"), li("(vacía)")] as any), []);
  assert.equal(registro(TABLERO as any).at(-1), "2026-12-10 · Claude · Demo entregada");
});

test("novedades: no repite, no reenvía lo que escribió el dueño y limita la memoria", () => {
  const l = registro(TABLERO as any);
  const a = novedades(l, []);
  assert.equal(a.nuevas.length, 2);
  const b = novedades(l, a.vistos);
  assert.equal(b.nuevas.length, 0);
  const c = novedades([...l, `2026-12-10 18:00 · ${ETIQUETA_DUENO}: sí`, "2026-12-11 · ChatGPT · Ficha"], b.vistos);
  assert.deepEqual(c.nuevas, ["2026-12-11 · ChatGPT · Ficha"]);
  const muchos = novedades(Array.from({ length: 400 }, (_, i) => `línea ${i}`), []);
  assert.equal(muchos.vistos.length, 300);
  assert.notEqual(clave("a"), clave("b"));
});

test("hora de CDMX y nota limpia", () => {
  assert.equal(horaCdmx(Date.UTC(2026, 11, 10, 22, 23)), "2026-12-10 16:23");
  assert.equal(limpiarNota("  1   sí\n de acuerdo "), "1 sí de acuerdo");
  assert.equal(limpiarNota("   "), null);
  assert.equal(limpiarNota("x".repeat(5000))!.length, 1000);
});

test("apagado sin secretos: no llama a Notion ni a Telegram", async () => {
  let llamadas = 0;
  const f = (async () => { llamadas++; return new Response("{}"); }) as typeof fetch;
  assert.equal(triadaActiva({} as any), false);
  assert.equal(await triadaTick({ ADMIN_CHAT_ID: "42" } as any, async () => { llamadas++; }, Date.UTC(2026, 11, 10, 16, 11), f), 0);
  assert.match(String((await triadaBot({} as any, { tg: 42, op: "ver" }, f)).error), /no está conectada/);
  assert.equal(llamadas, 0);
});

test("solo el administrador puede ver o anotar", async () => {
  const r = await triadaBot(ENV(), { tg: 7, op: "ver" }, notionFalso(TABLERO));
  assert.match(String(r.error), /Solo el administrador/);
});

test("/t ver devuelve decisiones y últimos 3 relevos; /t nota escribe una viñeta al final de la página", async () => {
  const ver = await triadaBot(ENV(), { tg: 42, op: "ver" }, notionFalso(TABLERO));
  assert.equal((ver.bandeja as string[]).length, 2);
  assert.equal((ver.ultimos as string[]).length, 2);
  const llamadas: any[] = [];
  const nota = await triadaBot(ENV(), { tg: "42", op: "nota", texto: "1 sí" }, notionFalso(TABLERO, llamadas));
  assert.ok(String(nota.linea).endsWith(`· ${ETIQUETA_DUENO}: 1 sí`));
  assert.equal(llamadas[0].init.method, "PATCH");
  assert.match(llamadas[0].url, /\/blocks\/pagina\/children$/);
  assert.equal(llamadas[0].init.headers.authorization, "Bearer ntn_x");
  const cuerpo = JSON.parse(llamadas[0].init.body);
  assert.equal(cuerpo.children[0].type, "bulleted_list_item");
  const vacia = await triadaBot(ENV(), { tg: 42, op: "nota", texto: "  " }, notionFalso(TABLERO));
  assert.match(String(vacia.error), /Escribe tu mensaje/);
});

test("errores de Notion se convierten en un mensaje claro", async () => {
  const f = (async () => new Response("no", { status: 401 })) as typeof fetch;
  const r = await triadaBot(ENV(), { tg: 42, op: "ver" }, f);
  assert.match(String(r.error), /Notion 401/);
  await assert.rejects(anotar(ENV(), "x", Date.now(), f), /Notion 401/);
});

test("leerTablero sigue la paginación de Notion", async () => {
  let n = 0;
  const f = (async (url: string) => {
    n++;
    const segunda = url.includes("start_cursor=c2");
    return new Response(JSON.stringify({ results: [li(segunda ? "b" : "a")], has_more: !segunda, next_cursor: "c2" }));
  }) as typeof fetch;
  const b = await leerTablero(ENV(), f);
  assert.deepEqual(b.map(textoBloque), ["a", "b"]);
  assert.equal(n, 2);
});

test("tick: primera vez solo memoriza; después avisa solo lo nuevo, en el minuto 11 y de 8 a 21 h", async () => {
  const db = dbFalsa();
  const enviados: any[] = [];
  const env = ENV({ DB: db });
  const enviar = async (texto: string) => { enviados.push(texto); };
  const a_las = (h: number, m: number) => Date.UTC(2026, 11, 10, h + 6, m); // hora CDMX → UTC
  assert.equal(await triadaTick(env, enviar, a_las(9, 12), notionFalso(TABLERO)), 0, "fuera del minuto 11 no hace nada");
  assert.equal(await triadaTick(env, enviar, a_las(7, 11), notionFalso(TABLERO)), 0, "antes de las 8 no hace nada");
  assert.equal(db.flags.size, 0);
  assert.equal(await triadaTick(env, enviar, a_las(9, 11), notionFalso(TABLERO)), 0, "primera vez: memoriza sin avisar");
  assert.equal(enviados.length, 0);
  const nuevo = [...TABLERO, li("2026-12-11 · ChatGPT · Texto de la ficha listo")];
  assert.equal(await triadaTick(env, enviar, a_las(9, 26), notionFalso(nuevo)), 1);
  assert.equal(enviados.length, 1);
  assert.match(enviados[0], /^🔺 Tríada · novedades\n• 2026-12-11 · ChatGPT · Texto de la ficha listo/);
  assert.match(enviados[0], /Decisiones pendientes: 2/);
  assert.equal(await triadaTick(env, enviar, a_las(9, 41), notionFalso(nuevo)), 0, "no repite");
});

test("mensaje de novedades corta en 8 líneas", () => {
  const m = mensajeNovedades(Array.from({ length: 10 }, (_, i) => `l${i}`), []);
  assert.match(m, /…y 2 más/);
  assert.ok(m.startsWith(ENCABEZADO));
});

test("bot: respuesta a un aviso de la tríada se toma como /t; comandos y otros mensajes no", () => {
  const aviso = { text: "🔺 Tríada · novedades\n• algo" };
  assert.equal(textoTriada({ text: " 1 sí ", reply_to_message: aviso }), "1 sí");
  assert.equal(textoTriada({ text: "/dolar", reply_to_message: aviso }), null);
  assert.equal(textoTriada({ text: "hola", reply_to_message: { text: "Otra cosa" } }), null);
  assert.equal(textoTriada({ text: "hola" }), null);
});

test("bot: mensajes de /t escapan HTML y numeran decisiones", () => {
  const ver = mensajeTriada({ ok: true, bandeja: ["¿A <b>?"], ultimos: ["x & y"] });
  assert.match(ver, /1\. ¿A &lt;b&gt;\?/);
  assert.match(ver, /• x &amp; y/);
  assert.match(mensajeTriada({ ok: true, bandeja: [], ultimos: [] }), /Sin decisiones pendientes/);
  assert.match(mensajeTriada({ ok: true, linea: "2026 · Dueño (Telegram): sí" }), /Anotado/);
  assert.match(mensajeTriada({ error: "<x>" }), /⚠️ &lt;x&gt;/);
});

// ─── Botones Sí / No / Cambiar del briefing ───

test("tríada: limpia decisiones (vacías, espacios, máximo 8)", () => {
  assert.deepEqual(limpiarDecisiones(["  Publicar  ficha ", "", null, "Otra"]), ["Publicar ficha", "Otra"]);
  assert.equal(limpiarDecisiones(Array.from({ length: 12 }, (_, i) => `d${i}`)).length, 8);
  assert.deepEqual(limpiarDecisiones("no es lista"), []);
});

test("tríada: una fila Sí / No / Cambiar por decisión, callback_data corto", () => {
  const k = tecladoTriada("2026-12-11", 3);
  assert.equal(k.inline_keyboard.length, 3);
  assert.equal(k.inline_keyboard[1][2].callback_data, "td:2026-12-11:2:cx");
  for (const fila of k.inline_keyboard) for (const b of fila) assert.ok(Buffer.byteLength(b.callback_data) <= 64);
});

test("tríada: resumen legible de respuestas", () => {
  const r = resumenRespuestas({ fecha: "2026-12-11", decisiones: ["A", "B", "C"], respuestas: { "1": { r: "si", ts: 1 }, "3": { r: "cambiar", texto: "solo martes", ts: 2 } } });
  assert.deepEqual(r, ["1. A → Sí", "2. B → sin respuesta", "3. C → Cambiar: solo martes"]);
});

test("tríada: fecha en hora de la Ciudad de México", () => {
  assert.equal(fechaCdmx(Date.UTC(2026, 11, 11, 3, 0)), "2026-12-10"); // 21:00 del 10/12 en CDMX
});
