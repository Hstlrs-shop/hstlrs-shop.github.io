const CDMX = 6 * 3600_000; // Ciudad de México, UTC-6 (sin horario de verano)

// La tarea que publica corre a las 6:30, 8:30, 11:30, 12:30, 16:30 y 19:30 (hora de CDMX; cambio del dueño el 28/11/2026).
// La hora límite para aprobar es la última corrida a la hora del video o antes (8:30 → 8:30, 13:30 → 12:30, 20:00 → 19:30).
export const REVIEW_TIMES_CDMX = [[6, 30], [8, 30], [11, 30], [12, 30], [16, 30], [19, 30]] as const;
export function approvalDeadline(publishAt: number): number {
  const local = new Date(publishAt - CDMX);
  const day = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  for (let d = 0; d < 2; d++) {
    for (let i = REVIEW_TIMES_CDMX.length - 1; i >= 0; i--) {
      const [h, m] = REVIEW_TIMES_CDMX[i];
      const t = day - d * 86400_000 + (h * 60 + m) * 60_000 + CDMX;
      if (t <= publishAt) return t;
    }
  }
  return publishAt;
}
