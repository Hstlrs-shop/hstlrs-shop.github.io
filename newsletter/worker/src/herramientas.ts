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
  const tarjetas = lista.map((t) => `<a href="${esc(t.path)}" style="display:block;text-decoration:none;color:inherit;background:#fbf6ef;border:1px solid #e7dccd;border-radius:16px;padding:18px">
  <b style="font-size:19px;font-family:Fraunces,serif">${esc(t.titulo)}</b>
  <p style="margin:6px 0 8px">${esc(t.desc)}</p>
  <small style="opacity:.7">Fuente: ${esc(t.fuente)}</small></a>`).join("\n");
  return `<main class="wrap" style="max-width:960px;padding:32px 16px 60px">
<p class="eyebrow">Herramientas gratis · datos oficiales</p>
<h1 style="font-family:Fraunces,serif;font-size:clamp(30px,5.5vw,48px);line-height:1.05;margin:.2em 0">Calculadoras financieras para México y Latinoamérica</h1>
<p style="font-size:18px;opacity:.85">Haz tus cuentas con datos oficiales y con la fecha de cada dato a la vista. Gratis y sin registro.</p>
<div style="display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));margin-top:20px">
${tarjetas}
</div>
<div class="card" style="margin-top:22px;padding:18px;border-radius:14px;background:rgba(226,179,60,.12)"><p style="margin:0 0 6px;font-weight:700">📲 El dólar, CETES y las noticias del día en tu Telegram</p><p style="margin:0 0 12px;opacity:.85">Gratis, cada mañana, explicados en 1 minuto.</p><a class="btn" data-link="TELEGRAM_FREE" data-s="herramientas" href="/go/canal?s=herramientas">Unirme gratis al canal de Telegram</a></div>
<p style="font-size:13px;opacity:.7;margin-top:24px">Información, no asesoría financiera. Los resultados son estimaciones; revisa siempre las condiciones de tu banco o institución.</p>
</main>`;
}
