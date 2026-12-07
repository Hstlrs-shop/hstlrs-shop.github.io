// "¿Y eso a mí qué?" (bot): la persona reenvía una noticia o pega un link y Lana le explica qué significa
// para su dinero. Leemos el titular, la descripción y los primeros párrafos de la página (sin guardar nada).

export interface Externo { title: string; brief: string; source: string; url?: string }

export function extraerUrl(texto: string): string | null {
  const m = texto.match(/https?:\/\/[^\s<>"']+/i);
  if (!m) return null;
  try {
    const u = new URL(m[0].replace(/[).,;!?]+$/, ""));
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch { return null; }
}

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " ", aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú", ntilde: "ñ", Aacute: "Á", Eacute: "É", Iacute: "Í", Oacute: "Ó", Uacute: "Ú", Ntilde: "Ñ", uuml: "ü", iexcl: "¡", iquest: "¿" };
const limpiar = (s: string) => s
  .replace(/&(#\d+|#x[0-9a-f]+|[a-z0-9#]+);/gi, (all, e: string) =>
    ENT[e] ?? (e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : all))
  .replace(/\s+/g, " ").trim();

function meta(html: string, nombres: string[]): string {
  for (const n of nombres) {
    const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${n}["'][^>]*content=["']([^"']+)["']`, "i");
    const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${n}["']`, "i");
    const m = html.match(re1) ?? html.match(re2);
    if (m) return limpiar(m[1]);
  }
  return "";
}

// Saca titular, fuente y un resumen (descripción + primeros párrafos) del HTML de una nota.
export function extraerPagina(html: string, url: string): Externo | null {
  const title = meta(html, ["og:title", "twitter:title"]) || limpiar(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
  if (!title) return null;
  const desc = meta(html, ["og:description", "description", "twitter:description"]);
  const cuerpo = html.replace(/<(script|style|nav|header|footer|aside|form)[\s\S]*?<\/\1>/gi, " ");
  const parrafos = [...cuerpo.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((m) => limpiar(m[1].replace(/<[^>]+>/g, " ")))
    .filter((p) => p.length > 60)
    .slice(0, 8)
    .join(" ");
  let source = meta(html, ["og:site_name", "application-name"]);
  if (!source) { try { source = new URL(url).hostname.replace(/^www\./, ""); } catch { source = "la web"; } }
  return { title: title.slice(0, 200), brief: [desc, parrafos].filter(Boolean).join(" ").slice(0, 2500), source: source.slice(0, 60), url };
}

export async function leerPagina(url: string): Promise<Externo | null> {
  try {
    const r = await fetch(url, {
      headers: { "user-agent": "Mozilla/5.0 (compatible; LanaConCafeBot/1.0; +https://lanaconcafe.com)", accept: "text/html" },
      redirect: "follow", signal: AbortSignal.timeout(7000),
    });
    if (!r.ok || !/text\/html|xhtml/i.test(r.headers.get("content-type") ?? "")) return null;
    // Solo los primeros ~400 KB: el titular y los primeros párrafos están al inicio
    const reader = r.body?.getReader();
    if (!reader) return null;
    const dec = new TextDecoder();
    let html = "";
    while (html.length < 400_000) {
      const { value, done } = await reader.read();
      if (done) break;
      html += dec.decode(value, { stream: true });
    }
    reader.cancel().catch(() => undefined);
    return extraerPagina(html, r.url || url);
  } catch {
    return null;
  }
}

// Texto reenviado sin link: el mensaje mismo es la noticia.
export function externoDeTexto(texto: string, origen = "un mensaje reenviado"): Externo {
  const t = texto.replace(/\s+/g, " ").trim();
  const primera = t.split(/(?<=[.!?])\s|\n/)[0] ?? t;
  return { title: primera.slice(0, 200), brief: t.slice(0, 2500), source: origen };
}
