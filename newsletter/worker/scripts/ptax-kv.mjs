// Dólar PTAX de Brasil, 1 vez al día, desde fuera de Cloudflare (el Banco Central de Brasil responde 403 a Cloudflare).
// Uso:  node scripts/ptax-kv.mjs          → imprime el dato que se guardaría
//       node scripts/ptax-kv.mjs --put    → además lo guarda en KV (BOT_KV, llave brasil:ptax) con wrangler
// No usa claves: wrangler usa la sesión que ya tiene iniciada.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

/** Respuesta de Olinda (CotacaoDolarPeriodo) → { valor, previo, fecha } con el último día y el anterior; null si no hay datos. */
export function ptaxDesdeOlinda(j) {
  const v = (Array.isArray(j?.value) ? j.value : [])
    .map((x) => { const t = String(x?.dataHoraCotacao ?? ""); return { v: Number(x?.cotacaoVenda), t, f: t.slice(0, 10) }; })
    .filter((x) => Number.isFinite(x.v) && x.v > 0 && /^\d{4}-\d{2}-\d{2}/.test(x.t))
    .sort((a, b) => (a.t < b.t ? -1 : a.t > b.t ? 1 : 0));
  // Si un día trae varias cotizaciones (boletines intermedios), vale la última de ese día.
  const porDia = new Map();
  for (const x of v) porDia.set(x.f, x.v);
  const dias = [...porDia.entries()];
  if (!dias.length) return null;
  const [f, valor] = dias[dias.length - 1];
  return { valor, previo: dias.length > 1 ? dias[dias.length - 2][1] : undefined, fecha: f };
}

const mdy = (d) => `${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}-${d.getUTCFullYear()}`;

async function main() {
  const hoy = new Date(), ini = new Date(hoy.getTime() - 10 * 86400_000);
  const url = `https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoDolarPeriodo(dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)?@dataInicial='${mdy(ini)}'&@dataFinalCotacao='${mdy(hoy)}'&$format=json&$select=cotacaoVenda,dataHoraCotacao`;
  const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`Olinda respondió HTTP ${r.status}`);
  const dato = ptaxDesdeOlinda(await r.json());
  if (!dato) throw new Error("Olinda no trajo cotizaciones en los últimos 10 días");
  const json = JSON.stringify(dato);
  console.log(json);
  if (process.argv.includes("--put")) {
    execFileSync("npx", ["wrangler", "kv", "key", "put", "brasil:ptax", json, "--binding", "BOT_KV", "--remote"], { stdio: "inherit" });
    console.log("Guardado en KV: brasil:ptax");
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e.message); process.exit(1); });
