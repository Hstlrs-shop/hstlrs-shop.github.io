// Qué páginas pueden aparecer en Google (noindex y sitemap).
/** Palabras del texto propio de una nota (sin contar el titular). */
export function palabras(t: unknown): number { return String(t ?? "").split(/\s+/).filter(Boolean).length; }
/** Notas con menos de 250 palabras propias no se indexan (SEO, aprobado 17/12/2026). */
export const MIN_PALABRAS_NOTA = 250;
export function notaIndexable(n: { brief_es?: string | null; summary?: string | null }): boolean {
  return palabras(n.brief_es ?? n.summary ?? "") >= MIN_PALABRAS_NOTA;
}
/** Solo /convertir y los pares con dólar (USD) se indexan. */
export function conversorIndexable(r: string): boolean {
  return r === "/convertir" || !/^\/convertir-[a-z]{3}-a-[a-z]{3}$/.test(r) || /^\/convertir-(usd-a-[a-z]{3}|[a-z]{3}-a-usd)$/.test(r);
}
