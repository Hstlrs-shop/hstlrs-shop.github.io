// Noticias repetidas: varias fuentes publican el mismo tema con titulares casi iguales
// (p. ej. «Banco de la República sube la tasa al 12,50%» tres veces). Se deja solo la
// primera de cada tema, que en las listas ordenadas por fecha es la más reciente.
// Módulo sin dependencias para poder probarlo con node:test.

const VACIAS = new Set(
  ("que del las los una uno unos unas por con para sus más mas ante tras sin sobre entre como pero muy hasta "
    + "dice esta está este eso esa son fue han hay sea ser the and for with from").split(" "),
);

/** Palabras con sentido del titular: sin acentos, sin palabras vacías, plural simple quitado y números normalizados (12,50 → 12.5). */
export function palabrasClave(titulo: string): Set<string> {
  const t = String(titulo ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const out = new Set<string>();
  for (const m of t.matchAll(/\d+(?:[.,]\d+)?|\p{L}{3,}/gu)) {
    let w = m[0];
    if (/^\d/.test(w)) w = String(parseFloat(w.replace(",", ".")));
    else if (VACIAS.has(w)) continue;
    else if (w.length > 4 && w.endsWith("s")) w = w.slice(0, -1);
    out.add(w);
  }
  return out;
}

/** true si los dos titulares hablan de lo mismo: comparten al menos el 55 % de las palabras clave del más corto (mínimo 3). */
export function mismoTema(a: Set<string>, b: Set<string>): boolean {
  const menor = Math.min(a.size, b.size);
  if (menor < 3) return false;
  let comun = 0;
  for (const w of a) if (b.has(w)) comun++;
  return comun >= 3 && comun / menor >= 0.55;
}

/** Quita las noticias del mismo tema y deja como máximo `limite`. Conserva el orden. */
export function sinRepetidas<T extends { title?: string | null; title_es?: string | null }>(items: T[], limite = Infinity): T[] {
  const vistas: Set<string>[] = [];
  const out: T[] = [];
  for (const n of items) {
    if (out.length >= limite) break;
    const k = palabrasClave(n.title_es ?? n.title ?? "");
    const repetida = vistas.some((v) => mismoTema(v, k));
    vistas.push(k); // también las quitadas: así un tercer titular del mismo tema se compara con todos
    if (!repetida) out.push(n);
  }
  return out;
}
