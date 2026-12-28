// Preguntas frecuentes de las calculadoras: el bloque visible y sus datos estructurados FAQPage (JSON-LD).
// Las cifras de cada respuesta las arma la página con el mismo dato del día que muestra arriba; aquí no hay cifras fijas.
export type Faq = [string, string][];

const h = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Quita las preguntas vacías (cuando falta el dato del día, la respuesta queda en ""). */
export const conRespuesta = (faq: Faq): Faq => faq.filter(([q, a]) => q && a);

/** Preguntas como <details>, el formato de las páginas nuevas. */
export function faqDetails(faq: Faq): string {
  return conRespuesta(faq).map(([q, a]) => `<details><summary>${h(q)}</summary><p>${h(a)}</p></details>`).join("");
}

/** Datos estructurados FAQPage con las mismas preguntas que se ven en la página. */
export function faqLd(faq: Faq): string {
  const lista = conRespuesta(faq);
  if (!lista.length) return "";
  return `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: lista.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) }).replace(/</g, "\\u003c")}</script>`;
}
