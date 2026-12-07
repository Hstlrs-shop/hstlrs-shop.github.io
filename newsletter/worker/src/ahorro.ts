// "Compara mi ahorro" (bot /ahorro): la persona escribe dónde tiene su dinero y la tasa,
// y le respondemos cuánto le queda en 1 año después de la retención de ISR y la inflación,
// junto a CETES 28 días de la última subasta. Solo información: nunca dice "cámbiate" ni "compra".
// Cálculo puro (sin red) para poder probarlo; los datos oficiales los pasa quien llama.

export interface AhorroEntrada { nombre: string; tasa: number; monto: number }
export interface AhorroDatos {
  cetes28: number; fechaCetes: string;          // Banxico, subasta semanal
  inflacion: number; periodoInflacion: string;  // INEGI, inflación anual
  isr: number; periodoIsr: string;              // retención provisional anual sobre el capital
}

const MONTO_DEFAULT = 10_000;

// Acepta "Nu 8% 10000", "8 10,000", "$5000 al 9.5", "10.5"… El número con % (o el que vale 30 o menos) es la tasa.
export function leerAhorro(texto: string): AhorroEntrada | null {
  const limpio = texto.replace(/[,](?=\d{3}\b)/g, "").slice(0, 200);
  const nums = [...limpio.matchAll(/(\$)?\s*(\d+(?:\.\d+)?)\s*(%|k|mil)?/gi)].map((m) => ({
    v: parseFloat(m[2]) * (/^(k|mil)$/i.test(m[3] ?? "") ? 1000 : 1), pct: m[3] === "%", peso: !!m[1], txt: m[0],
  }));
  if (!nums.length) return null;
  let tasa = nums.find((n) => n.pct) ?? nums.find((n) => !n.peso && n.v > 0 && n.v <= 30);
  const monto = nums.find((n) => n !== tasa && (n.peso || n.v > 30));
  if (!tasa || !(tasa.v > 0 && tasa.v <= 30)) return null;
  const m = monto?.v ?? MONTO_DEFAULT;
  if (!(m >= 1 && m <= 1e9)) return null;
  let nombre = limpio;
  for (const n of nums) nombre = nombre.replace(n.txt, " ");
  nombre = nombre.replace(/\b(al|a|en|con|tengo|pesos|mxn|anual)\b/gi, " ").replace(/[^\p{L}\p{N} .&-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 30);
  return { nombre, tasa: tasa.v, monto: m };
}

const pesos = (v: number) => "$" + Math.round(v).toLocaleString("es-MX");
const pct = (v: number, d = 2) => v.toLocaleString("es-MX", { minimumFractionDigits: d, maximumFractionDigits: d }) + "%";
const firmado = (v: number) => (v >= 0 ? "+" : "−") + pct(Math.abs(v), 1);
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function calcular(tasa: number, monto: number, d: AhorroDatos) {
  const intereses = (monto * tasa) / 100;
  const isr = (monto * d.isr) / 100;
  const final = monto + intereses - isr;
  const netaPct = ((final - monto) / monto) * 100;
  const realPct = ((1 + netaPct / 100) / (1 + d.inflacion / 100) - 1) * 100;
  return { intereses, isr, final, netaPct, realPct };
}

export const AYUDA_AHORRO =
  "💰 <b>Compara mi ahorro</b>\nEscribe dónde tienes tu dinero, la tasa anual y cuánto tienes. Por ejemplo:\n" +
  "<code>/ahorro Nu 8% 10000</code>\n<code>/ahorro 10.5 50000</code>\n\nTe digo cuánto te quedaría en 1 año después del ISR y la inflación, junto a CETES de hoy.";

export function respuestaAhorro(e: AhorroEntrada, d: AhorroDatos): string {
  const tu = calcular(e.tasa, e.monto, d);
  const ce = calcular(d.cetes28, e.monto, d);
  const titulo = `${e.nombre ? esc(e.nombre) + " · " : ""}${pct(e.tasa)} anual · ${pesos(e.monto)}`;
  const veredicto = tu.realPct >= 0
    ? "le gana a la inflación"
    : "no alcanza a cubrir la inflación: tu dinero pierde poder de compra";
  return [
    "☕ <b>Compara mi ahorro</b>",
    titulo,
    "",
    "<b>En 1 año</b> (si la tasa no cambia):",
    `• Intereses: +${pesos(tu.intereses)}`,
    `• Retención de ISR (${pct(d.isr)} del capital, ${esc(d.periodoIsr)}): −${pesos(tu.isr)}`,
    `• Te quedarían: <b>${pesos(tu.final)}</b>`,
    `• Para no perder contra la inflación (${pct(d.inflacion)}, INEGI ${esc(d.periodoInflacion)}) necesitarías +${pesos((e.monto * d.inflacion) / 100)}`,
    `➡️ Rendimiento real aprox.: <b>${firmado(tu.realPct)}</b>, ${veredicto}.`,
    "",
    `<b>Para comparar:</b> CETES a 28 días pagan ${pct(d.cetes28)} anual (Banxico, subasta del ${esc(d.fechaCetes)}). Con el mismo dinero te quedarían ${pesos(ce.final)}, real aprox. ${firmado(ce.realPct)}.`,
    "",
    "<i>Cálculo aproximado a 1 año con tasa fija. La retención de ISR es un pago provisional (no el impuesto final) y algunas cuentas no la aplican. Revisa la GAT real y las condiciones de tu institución; los rendimientos pasados no garantizan los futuros.</i>",
    "Fuentes: Banxico, INEGI y Ley de Ingresos 2027 (DOF 13/11/2026).",
    "Información, no asesoría financiera.",
  ].join("\n");
}
