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
