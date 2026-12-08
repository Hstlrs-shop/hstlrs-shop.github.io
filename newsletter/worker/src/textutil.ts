// Utilidades puras (sin dependencias) para el radar y la agenda.

const CDMX_OFFSET = 6 * 3600_000;

export function normalize(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
}

export function validTerm(raw: string): string | null {
  const t = normalize(raw.replace(/^[$#]/, ""));
  if (t.length < 2 || t.length > 30) return null;
  if (!/^[a-z0-9][a-z0-9 .&/-]*$/.test(t)) return null;
  return t;
}

export function matchesTerm(textNorm: string, term: string): boolean {
  const re = new RegExp(`(^|[^a-z0-9])${term.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}([^a-z0-9]|$)`);
  return re.test(textNorm);
}

/** "2026-11-24", "08:30" en hora del centro de México → epoch ms */
export function parseCdmx(date: string, time: string): number | null {
  const dm = date.match(/^(\d{4})-(\d{2})-(\d{2})$/), tm = time.match(/^(\d{1,2}):(\d{2})$/);
  if (!dm || !tm) return null;
  const ms = Date.UTC(+dm[1], +dm[2] - 1, +dm[3], +tm[1], +tm[2]) + CDMX_OFFSET;
  return Number.isFinite(ms) ? ms : null;
}


const STOP = new Set("el la los las de del en y a un una que por con para se su al es lo como mas más sus ante tras sobre entre the of to in and on for is at by with from".split(" "));
/** Palabras significativas de un titular (sin acentos ni palabras vacías). */
export function keywords(title: string): Set<string> {
  // raíz de 5 letras: "riesgo"/"riesgos", "inflación"/"inflacionario" cuentan como la misma palabra
  return new Set(normalize(title).replace(/[^a-z0-9 ]/g, " ").split(" ").filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.slice(0, 5)));
}
/** ¿Cuentan la misma historia? (palabras en común sobre el titular más corto) */
export function sameStory(a: string, b: string, threshold = 0.34): boolean {
  const A = keywords(a), B = keywords(b);
  if (!A.size || !B.size) return false;
  let common = 0;
  for (const w of A) if (B.has(w)) common++;
  return common / Math.min(A.size, B.size) >= threshold;
}

// ---------- "Mi resumen del domingo": cada domingo, a quien tiene temas en su radar, le llegan
// las noticias de la semana que tocaron esos temas. Sin IA: solo nuestras noticias ya clasificadas.

export interface NoticiaSemana {
  id: string;
  title: string;
  headline_es: string | null;
  summary: string | null;
  source_name: string;
  impact: number;
  detected_at: number;
}

export interface Tema { term: string; label: string }

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const titulo = (n: NoticiaSemana) => n.headline_es ?? n.title.replace(/\s+-\s+[^-]{2,40}$/, "");

/** Noticias de la semana que mencionan cada tema (máx. `porTema` por tema, las de más impacto primero). */
export function noticiasPorTema(noticias: NoticiaSemana[], temas: Tema[], porTema = 3): Map<string, NoticiaSemana[]> {
  const ordenadas = [...noticias].sort((a, b) => b.impact - a.impact || b.detected_at - a.detected_at);
  const textos = new Map(ordenadas.map((n) => [n.id, normalize(`${n.title} ${n.headline_es ?? ""} ${n.summary ?? ""}`)]));
  const vistas = new Set<string>(); // una noticia no se repite en dos temas
  const titulares = new Set<string>(); // ni la misma nota de dos medios
  const out = new Map<string, NoticiaSemana[]>();
  for (const t of temas) {
    const lista: NoticiaSemana[] = [];
    for (const n of ordenadas) {
      if (lista.length >= porTema) break;
      const clave = normalize(titulo(n)).slice(0, 60);
      if (vistas.has(n.id) || titulares.has(clave) || !matchesTerm(textos.get(n.id)!, t.term)) continue;
      lista.push(n); vistas.add(n.id); titulares.add(clave);
    }
    out.set(t.label, lista);
  }
  return out;
}

/** Arma el mensaje del domingo (HTML de Telegram). `url` convierte una noticia en su enlace del sitio. */
export function armarResumen(temas: Tema[], noticias: NoticiaSemana[], url: (n: NoticiaSemana) => string, semana: string): string {
  // Telegram corta en 4,096 caracteres: con muchos temas, menos noticias por tema y máximo 10 temas
  const porTema = noticiasPorTema(noticias, temas, temas.length <= 3 ? 3 : temas.length <= 6 ? 2 : 1);
  const todosConNoticias = [...porTema].filter(([, l]) => l.length);
  const conNoticias = todosConNoticias.slice(0, 10);
  const extra = todosConNoticias.slice(10).map(([label]) => label);
  const sinNoticias = [...porTema].filter(([, l]) => !l.length).map(([label]) => label);
  const top = [...noticias].sort((a, b) => b.impact - a.impact || b.detected_at - a.detected_at)
    .filter((n, i, arr) => arr.findIndex((m) => normalize(titulo(m)).slice(0, 60) === normalize(titulo(n)).slice(0, 60)) === i)
    .slice(0, 3);
  const linea = (n: NoticiaSemana) => `• <a href="${esc(url(n))}">${esc(titulo(n))}</a> · ${esc(n.source_name)}`;
  const partes = [`🗓️ <b>Tu resumen del domingo</b> · ${esc(semana)}`];
  if (conNoticias.length) {
    partes.push("Esto pasó esta semana con los temas que sigues:");
    for (const [label, lista] of conNoticias) partes.push(`🎯 <b>${esc(label)}</b>\n${lista.map(linea).join("\n")}`);
  } else partes.push("Esta semana no hubo noticias fuertes de los temas que sigues.");
  if (extra.length) partes.push(`También hubo noticias de: ${esc(extra.join(", "))}. Pregúntame por ellas.`);
  if (sinNoticias.length) partes.push(`Sin novedades: ${esc(sinNoticias.join(", "))}.`);
  if (top.length) partes.push(`📰 <b>Lo más fuerte de la semana</b>\n${top.map(linea).join("\n")}`);
  partes.push("🤖 ¿Quieres que te explique alguna? Reenvíamela o pregúntame.\n🎯 Cambia tus temas con /radar\n\n<i>Información, no asesoría financiera.</i>");
  return partes.join("\n\n");
}

// ---------- Cafecito en audio: utilidades puras ----------
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export function fechaHablada(id: string): string {
  const d = new Date(id + "T12:00:00Z");
  return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}`;
}

/** Filtro final: largo razonable, sin palabras prohibidas y con el aviso. Si no pasa, no hay audio. */
export function revisarGuion(txt: string): string | null {
  const limpio = txt.replace(/[*_#>`]/g, "").replace(/\s+/g, " ").trim();
  const palabras = limpio.split(" ").length;
  if (palabras < 60 || palabras > 220) return null;
  if (/\b(compra|compren|vende|vendan|invierte en)\b/i.test(limpio.replace(/poder de compra/gi, ""))) return null;
  if (!/no asesor[ií]a financiera/i.test(limpio)) return null;
  return limpio;
}

// ---------- Ritmo del canal gratis ----------
/**
 * Decide si el canal gratis puede publicar ahora. De noche (fuera de inicio–fin, en minutos del día CDMX)
 * solo pasa lo de impacto 5. De día reparte lo que queda del cupo en el tiempo que queda,
 * para que no se gaste todo en la mañana: espera = máx(espera mínima, minutos restantes ÷ publicaciones restantes).
 */
export function ritmoCanal(o: { minutoDia: number; enviadasHoy: number; maxDia: number; esperaMin: number; inicio: number; fin: number; desdeUltima: number }):
  { soloUrgentes: boolean; puedeNormal: boolean } {
  const quedan = o.maxDia - o.enviadasHoy;
  if (quedan <= 0) return { soloUrgentes: false, puedeNormal: false };
  const deDia = o.minutoDia >= o.inicio && o.minutoDia < o.fin;
  if (!deDia) return { soloUrgentes: true, puedeNormal: false };
  const espera = Math.max(o.esperaMin, Math.floor((o.fin - o.minutoDia) / quedan));
  return { soloUrgentes: false, puedeNormal: o.desdeUltima >= espera };
}
