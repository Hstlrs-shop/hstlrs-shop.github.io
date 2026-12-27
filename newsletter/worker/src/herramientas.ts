// Catálogo de herramientas (calculadoras) de lanaconcafe.com. Sin imports para poder probarlo con node.
// Cada herramienta nueva se agrega aquí: aparece sola en /herramientas, en el sitemap y en el conteo de visitas del panel.

export type Herramienta = {
  slug: string;     // id corto para contar visitas (clicks: src = "vista", dest = slug)
  path: string;     // dirección pública (la canónica)
  alias?: string[]; // otras direcciones que muestran lo mismo (cuentan como la misma herramienta)
  titulo: string;
  desc: string;
  fuente: string;   // de dónde salen los datos
};

// Páginas fijas del convertidor (/convertir-mxn-a-cop, etc.): cuentan como visitas de "convertir".
// Mismas monedas que MONEDAS en src/convertir.ts (una prueba revisa que coincidan).
export const CONVERTIR_CODES = ["usd", "mxn", "cop", "ars", "pen", "clp"];
const CONVERTIR_PARES = CONVERTIR_CODES.flatMap((d) => CONVERTIR_CODES.filter((a) => a !== d).map((a) => `/convertir-${d}-a-${a}`));

export const HERRAMIENTAS: Herramienta[] = [
  { slug: "cetes", path: "/cetes-hoy", alias: ["/calculadora-cetes"], titulo: "Calculadora de CETES", desc: "Tasas de la última subasta y cuánto ganarías a 28, 91, 182 y 364 días, con la retención de ISR.", fuente: "Banco de México" },
  { slug: "inflacion", path: "/calculadora-inflacion", titulo: "Calculadora de inflación y rendimiento real", desc: "Cuánto poder de compra pierde tu dinero y si tu inversión le gana a la inflación.", fuente: "INEGI y Banco de México" },
  { slug: "dolar", path: "/dolar-hoy", alias: ["/precio-dolar-hoy"], titulo: "Dólar hoy", desc: "Tipo de cambio FIX y gráfica del peso frente al dólar.", fuente: "Banco de México" },
  { slug: "dolar-co", path: "/dolar-hoy-colombia", titulo: "Dólar hoy en Colombia", desc: "TRM oficial del día, convertidor de dólares a pesos colombianos y tabla.", fuente: "Superintendencia Financiera de Colombia" },
  { slug: "dolar-ar", path: "/dolar-hoy-argentina", titulo: "Dólar hoy en Argentina", desc: "Dólar oficial del BCRA y dólar blue (referencia no oficial), con la brecha y un convertidor.", fuente: "BCRA; blue: DolarApi (no oficial)" },
  { slug: "dolar-pe", path: "/dolar-hoy-peru", titulo: "Dólar hoy en Perú", desc: "Tipo de cambio interbancario de venta, convertidor de dólares a soles y tabla.", fuente: "Banco Central de Reserva del Perú" },
  { slug: "dolar-cl", path: "/dolar-hoy-chile", titulo: "Dólar hoy en Chile", desc: "Dólar observado del día, convertidor de dólares a pesos chilenos y tabla.", fuente: "Banco Central de Chile" },
  { slug: "convertir", path: "/convertir", alias: CONVERTIR_PARES, titulo: "Convertidor de monedas de Latinoamérica", desc: "Dólar, peso mexicano, colombiano, argentino, chileno y sol: convierte entre cualquiera con datos oficiales.", fuente: "Banxico, Superfinanciera, BCRA, BCRP y Banco Central de Chile" },
  { slug: "interes", path: "/interes-compuesto", titulo: "Calculadora de interés compuesto", desc: "Cuánto crece tu ahorro mes a mes, en pesos mexicanos, colombianos, argentinos, chilenos o soles, con la tasa y la inflación oficial de cada país.", fuente: "Bancos centrales e institutos de estadística de cada país" },
  { slug: "sueldo", path: "/sueldo-neto", alias: ["/sueldo-neto-colombia", "/sueldo-neto-chile", "/sueldo-neto-argentina", "/sueldo-neto-peru"], titulo: "Calculadora de sueldo neto", desc: "Cuánto te llega de tu sueldo en México después del ISR (con subsidio para el empleo) y tu cuota del IMSS, con las tablas 2026. También Colombia, Chile, Argentina y Perú, con cifras por confirmar.", fuente: "SAT (Anexo 8 RMF 2026), DOF, INEGI y Ley del Seguro Social" },
  { slug: "liquidacion", path: "/calculadora-liquidacion", alias: ["/calculadora-finiquito"], titulo: "Calculadora de finiquito y liquidación", desc: "Cuánto te toca en México si renuncias o te despiden: aguinaldo, vacaciones, prima vacacional, indemnización y prima de antigüedad.", fuente: "Ley Federal del Trabajo y CONASAMI" },
  { slug: "yo65", path: "/yo-a-los-65", titulo: "Tu yo de 65 años", desc: "Sube tu foto y tus ahorros: mira cómo te verías al retirarte y cuánto dinero tendrías, en pesos de hoy. Tu foto no sale de tu teléfono.", fuente: "Banco de México (CETES) e INEGI (inflación)" },
  { slug: "bitcoin", path: "/bitcoin-hoy", alias: ["/precio-bitcoin-hoy"], titulo: "Bitcoin hoy", desc: "Precio de bitcoin en dólares y pesos, con su gráfica.", fuente: "Coinbase y Bitstamp" },
];

/** Herramienta que corresponde a una dirección (canónica o alias), o undefined. */
export function herramientaDePath(p: string): Herramienta | undefined {
  return HERRAMIENTAS.find((t) => t.path === p || t.alias?.includes(p));
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Cuerpo HTML de /herramientas (tarjetas con enlace, descripción y fuente). */
export function htmlHerramientas(lista: Herramienta[] = HERRAMIENTAS): string {
  const tarjetas = lista.map((t) => `<a class="tool" href="${esc(t.path)}">
  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
    <path class="calc" d="M5 3h14v18H5zM9 7h6M9 12h.1M15 12h.1M9 16h.1M15 16h.1"/>
    <path class="chart" d="M3 18h18M5 14l5-5 4 3 6-7m-5 0h5v5"/>
    <path class="exchange" d="M3 7h18l-4-4M21 17H3l4 4"/>
    <path class="time" d="M12 3a9 9 0 1 1-9 9 9 9 0 0 1 9-9Zm0 4v5l4 2"/>
  </svg>
  <strong>${esc(t.titulo)}</strong>
  <p>${esc(t.desc)}</p>
  <small>Fuente: ${esc(t.fuente)}</small></a>`).join("\n");
  return `<main class="wrap tools">
<div class="tools-head">
<p class="eyebrow">Herramientas gratis · datos oficiales</p>
<h1>Calculadoras financieras para México y Latinoamérica</h1>
<p>Haz tus cuentas con datos oficiales y con la fecha de cada dato a la vista. Gratis y sin registro.</p>
</div>
<div class="w-route"><a href="/mundo.html">Mercados del mundo →</a><a href="/mundo.html#noticias">Noticias globales →</a><a href="/mundo.html#cuentas">12 calculadoras internacionales →</a><a href="/mundo.html#videos">Videos →</a></div>
<div class="tool-list">
${tarjetas}
</div>
<div class="tool-cta"><p style="margin:0 0 6px;font-weight:700">📲 El dólar, CETES y las noticias del día en tu Telegram</p><p style="margin:0 0 12px;opacity:.85">Gratis, cada mañana, explicados en 1 minuto.</p><a class="btn" data-link="TELEGRAM_FREE" data-s="herramientas" href="/go/canal?s=herramientas">Unirme gratis al canal de Telegram</a></div>
<p class="note">Información, no asesoría financiera. Los resultados son estimaciones; revisa siempre las condiciones de tu banco o institución.</p>
</main>`;
}
