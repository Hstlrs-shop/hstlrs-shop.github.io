// Herramientas para Google: "CETES hoy" con calculadora y calculadora de rendimiento real (vs inflación).
// Tasas: página pública de Banxico (resultados de la última subasta), en caché de 3 h en D1 (flags 'rates:banxico').
// Inflación: variables INFLATION_PCT / INFLATION_PERIOD (INEGI), con su periodo visible en la página.
// Todo el cálculo se explica en la página; los valores iniciales ya van en el HTML (Google los lee sin JavaScript).

import { num, type Env } from "./env";
import { layout } from "./pages";
import { htmlHerramientas } from "./herramientas";
import { calcCetes, CAMBIO_ISR_MS } from "./cetes";
import { faqDetails, faqLd } from "./faq";

const h = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const mx = (n: number, d = 2) => n.toLocaleString("es-MX", { minimumFractionDigits: d, maximumFractionDigits: d });
const RET_ISR = 0.009; // retención anual de ISR sobre el capital, LIF 2026 (DOF 7/11/2025)

export interface Rates { date: string; target: number; c28: number; c91: number; c182: number; c364: number; fetched: number; source: string }
const FALLBACK: Rates = { date: "17/11/2026", target: 6.25, c28: 6.19, c91: 6.49, c182: 6.67, c364: 6.95, fetched: 0, source: "Banxico (respaldo)" };

export function parseBanxico(html: string): Rates | null {
  const t = html.replace(/<[^>]*>/g, " ").replace(/&iacute;/g, "í").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
  const num1 = (re: RegExp) => { const m = t.match(re); return m ? parseFloat(m[1]) : NaN; };
  const date = t.match(/subasta de valores gubernamentales\s+(\d{2}\/\d{2}\/\d{4})/)?.[1];
  const r = {
    c28: num1(/Cetes a 28 días\s+([\d.]+)/), c91: num1(/Cetes a 91 días\s+([\d.]+)/),
    c182: num1(/Cetes a 182 días\s+([\d.]+)/), c364: num1(/Cetes a 364 días\s+([\d.]+)/),
  };
  const tgt = html.match(/id="tdSF61745">\s*([\d.]+)/)?.[1];
  if (!date || Object.values(r).some((x) => !(x > 0 && x < 30))) return null;
  return { date, target: tgt ? parseFloat(tgt) : NaN, ...r, fetched: Date.now(), source: "Banco de México" };
}

export async function getRates(env: Env, ctx?: ExecutionContext): Promise<Rates> {
  const row = await env.DB.prepare("SELECT v FROM flags WHERE k = 'rates:banxico'").first<{ v: string }>();
  const cached = row ? (JSON.parse(row.v) as Rates) : null;
  const refresh = async () => {
    const res = await fetch("https://www.banxico.org.mx/tipcamb/llenarTasasInteresAction.do?idioma=sp", { headers: { "user-agent": "Mozilla/5.0 lanaconcafe" } });
    const r = res.ok ? parseBanxico(await res.text()) : null;
    if (r) await env.DB.prepare("INSERT INTO flags (k, v) VALUES ('rates:banxico', ?1) ON CONFLICT(k) DO UPDATE SET v = ?1").bind(JSON.stringify(r)).run();
    return r;
  };
  if (cached && Date.now() - cached.fetched < 3 * 3600_000) return cached;
  if (cached) { ctx?.waitUntil(refresh().catch(() => null)); return cached; }
  return (await refresh().catch(() => null)) ?? FALLBACK;
}

const inflation = (env: Env) => ({ pct: num(env.INFLATION_PCT, 3.75), period: env.INFLATION_PERIOD ?? "octubre de 2026" });
const real = (nom: number, inf: number) => ((1 + nom / 100) / (1 + inf / 100) - 1) * 100;

const cta = `<div class="panel" style="margin:28px 0;padding:20px;border-radius:16px;background:#2B1A12;color:#F6EBDD">
  <b style="font-size:18px">¿Primera vez invirtiendo?</b>
  <p style="margin:6px 0 14px;opacity:.9">Lee gratis el capítulo 1 de la guía <i>Tu primera inversión en México</i> y únete al canal de Telegram con las noticias que mueven tu dinero.</p>
  <a class="btn" style="background:#E2B33C;color:#2B1A12;border-color:#E2B33C" href="/go/pdf?s=web">Lee el capítulo 1 gratis</a> &nbsp; <a class="btn ghost" style="color:#F6EBDD" href="/go/canal?s=web">Canal de Telegram</a></div>`;

// ---------- /cetes-hoy ----------
export async function cetesPage(env: Env, ctx: ExecutionContext): Promise<Response> {
  const r = await getRates(env, ctx), inf = inflation(env);
  // "Compara tu ahorro": misma fórmula que el bot (/ahorro, src/ahorro.ts → calcular), a 1 año
  const isrSig = Number.parseFloat(env.ISR_RETENCION_PCT ?? "") || 0.68, isrPer = h(env.ISR_PERIODO ?? "2027");
  const rows = ([[28, r.c28], [91, r.c91], [182, r.c182], [364, r.c364]] as [number, number][]);
  // Misma fórmula que la calculadora (src/cetes.ts): retención de 0.90 % hasta el 31/12/2026 y la de la LIF 2027 después
  const hoy = Date.now();
  const ex = (days: number, rate: number, m = 10000) => { const c = calcCetes(m, rate, days, hoy, RET_ISR * 100, isrSig, CAMBIO_ISR_MS); return { gross: c.bruto, isr: c.isr }; };
  const e364 = ex(364, r.c364);
  const faq: [string, string][] = [
    ["¿Cuánto pagan los CETES hoy?", `En la subasta del ${r.date}, los CETES pagaron ${r.c28}% anual a 28 días, ${r.c91}% a 91 días, ${r.c182}% a 182 días y ${r.c364}% a 364 días (fuente: Banco de México). Las tasas cambian cada semana.`],
    ["¿Cuánto gano si invierto $10,000 en CETES?", `A 364 días con una tasa de ${r.c364}%, ganarías alrededor de $${mx(e364.gross)} antes de impuestos; la retención de ISR (0.90% anual sobre el capital en 2026 y ${isrSig}% desde el 1 de enero de 2027) sería de unos $${mx(e364.isr)}, así que te quedarían cerca de $${mx(e364.gross - e364.isr)}. Es un cálculo aproximado.`],
    ["¿Los CETES le ganan a la inflación?", `Con una inflación anual de ${inf.pct}% (INEGI, ${inf.period}), los CETES a 28 días dan un rendimiento real aproximado de ${mx(real(r.c28, inf.pct))}% anual: sí le ganan, aunque por poco.`],
    ["¿Cuál es el mínimo para invertir en CETES?", "En Cetesdirecto, el programa oficial del gobierno, el mínimo es de $100 y no se cobran comisiones por abrir la cuenta, invertir o retirar."],
    ["¿Por qué cambian las tasas de los CETES?", `Siguen de cerca a la tasa objetivo del Banco de México (${isFinite(r.target) ? r.target + "%" : "consulta Banxico"}). Cuando Banxico baja su tasa, los CETES suelen pagar menos en las siguientes subastas.`],
    [`¿Cuánto ISR me quitan en CETES en ${isrPer}?`, `Te retienen ${isrSig}% anual sobre tu capital por los días desde el 1 de enero de 2027, según la Ley de Ingresos ${isrPer}. Por los días de 2026 la retención es de ${mx(RET_ISR * 100)}%. El impuesto definitivo se calcula en tu declaración anual sobre el interés real.`],
    ["¿Qué plazo de CETES elijo: 28, 91, 182 o 364 días?", `Depende de cuándo vas a necesitar el dinero. La tabla de arriba muestra la tasa de cada plazo en la última subasta de Banxico (${r.date}). La calculadora supone la misma tasa todo el tiempo, pero en la realidad cambia cada semana.`],
    ["¿Me conviene más CETES o la cuenta de mi app?", "Usa el comparador de esta página: pon tu dinero y la tasa anual de tu cuenta. Te muestra, a un año, cuánto ganas después de la retención de ISR y cuánto le ganas a la inflación. Revisa la GAT de tu institución, porque algunas tasas solo aplican hasta cierto monto."],
    ["¿Cómo invierto en CETES sin ir al banco?", "En Cetesdirecto, el programa oficial del gobierno, desde $100 y sin comisiones por abrir la cuenta, invertir o retirar. Te registras en su sitio o en su app."],
  ];
  const body = `<main class="wrap" style="max-width:860px;padding:32px 16px 60px">
<div class="photo-band" style="background-image:url(/assets/cat-bancos-centrales-2.jpg)" role="img" aria-label=""><small>Foto: Mixkit</small></div>
<p class="eyebrow">Herramienta · datos oficiales</p>
<h1 style="font-family:Fraunces,serif;font-size:clamp(30px,5.5vw,48px);line-height:1.05;margin:.2em 0">CETES hoy: tasas y calculadora</h1>
<p style="font-size:18px;opacity:.85">Tasas de la última subasta (<b>${h(r.date)}</b>), según el ${h(r.source)}. Calcula cuánto ganas con tu dinero, cuánto se retiene de ISR y si le ganas a la inflación.</p>
<table style="width:100%;border-collapse:collapse;margin:18px 0;font-size:17px">
<tr style="background:#2B1A12;color:#F6EBDD"><th style="text-align:left;padding:10px">Plazo</th><th style="text-align:right;padding:10px">Tasa anual</th><th style="text-align:right;padding:10px">Real (vs. inflación ${inf.pct}%)</th><th style="text-align:right;padding:10px">$10,000 → ganas aprox.*</th></tr>
${rows.map(([d, t]) => { const e = ex(d, t); return `<tr style="border-bottom:1px solid #e7dccd"><td style="padding:10px">${d} días</td><td style="text-align:right;padding:10px"><b>${mx(t)}%</b></td><td style="text-align:right;padding:10px">${mx(real(t, inf.pct))}%</td><td style="text-align:right;padding:10px">$${mx(e.gross - e.isr)}</td></tr>`; }).join("")}
</table>
<p style="font-size:13px;opacity:.7">* Si inviertes hoy, por un solo plazo, después de la retención de ISR sobre el capital: 0.90% anual por los días de 2026 y ${isrSig}% por los días desde el 1 de enero de 2027 (Ley de Ingresos ${isrPer}). Inflación anual ${inf.pct}% (INEGI, ${h(inf.period)}). Tasa objetivo de Banxico: ${isFinite(r.target) ? r.target + "%" : "—"}.</p>

<h2 style="margin-top:32px">Calculadora de CETES</h2>
<div id="calc" style="display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));background:#fbf6ef;border:1px solid #e7dccd;border-radius:16px;padding:18px">
  <label>¿Cuánto inviertes?<br><input id="m" type="number" min="100" step="100" value="10000" inputmode="numeric" style="width:100%;padding:10px;font-size:18px;border-radius:10px;border:1px solid #d9c9b5"></label>
  <label>Plazo<br><select id="d" style="width:100%;padding:10px;font-size:18px;border-radius:10px;border:1px solid #d9c9b5">${rows.map(([d, t]) => `<option value="${d}" data-r="${t}" ${d === 364 ? "selected" : ""}>${d} días (${mx(t)}%)</option>`).join("")}</select></label>
  <label>¿Reinviertes por cuántos años?<br><select id="y" style="width:100%;padding:10px;font-size:18px;border-radius:10px;border:1px solid #d9c9b5">${[1, 2, 3, 5, 10].map((y) => `<option value="${y}">${y} año${y > 1 ? "s" : ""}</option>`).join("")}</select></label>
</div>
<div id="out" style="margin:16px 0;font-size:18px;line-height:1.7"></div>
<p style="font-size:13px;opacity:.7">Cálculo aproximado si inviertes hoy: interés = monto × tasa × días / 360; retención = monto × (días de 2026 × 0.90% + días desde 2027 × ${isrSig}%) / 365. Al reinvertir se supone la misma tasa todo el periodo, lo que en la realidad no pasa (cambia cada semana). El impuesto definitivo se calcula en la declaración anual sobre el interés real. No es asesoría financiera.</p>

<h2 id="compara" style="margin-top:32px">Compara tu ahorro contra CETES</h2>
<p>¿Tienes tu dinero en una cuenta o app que paga intereses? Escribe su tasa anual y mira cuánto te queda en 1 año, después de la retención de ISR y la inflación, junto a CETES a 28 días.</p>
<div style="display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));background:#fbf6ef;border:1px solid #e7dccd;border-radius:16px;padding:18px">
  <label>Tu dinero<br><input id="am" type="number" min="1" step="500" value="10000" inputmode="numeric" style="width:100%;padding:10px;font-size:18px;border-radius:10px;border:1px solid #d9c9b5"></label>
  <label>Tasa anual de tu cuenta (%)<br><input id="at" type="number" min="0" max="30" step="0.01" value="8" inputmode="decimal" style="width:100%;padding:10px;font-size:18px;border-radius:10px;border:1px solid #d9c9b5"></label>
</div>
<div id="aout" style="margin:16px 0;font-size:18px;line-height:1.7"></div>
<p style="font-size:13px;opacity:.7">Cálculo a 1 año con la tasa constante: intereses = dinero × tasa; retención provisional de ISR = dinero × ${isrSig}% (Ley de Ingresos ${isrPer}); rendimiento real = (1 + neto) ÷ (1 + inflación ${inf.pct}%) − 1. CETES 28 días: ${mx(r.c28)}% (Banxico, subasta del ${h(r.date)}), suponiendo que se reinvierte a la misma tasa sin capitalizar. Las tasas de las cuentas cambian y algunas solo aplican hasta cierto monto: revisa la GAT de tu institución. Información, no asesoría financiera.</p>
<p><a class="btn" href="/go/ahorro?s=cetes">Pregúntale al bot en Telegram</a> &nbsp; <a class="btn ghost" href="/go/radar?s=cetes">Avísame en Telegram cuando haya noticias de CETES</a></p>
<div id="publicidad-cetes" class="ad-slot" aria-hidden="true"></div>
${cta}
<h2>Cómo comprar CETES</h2>
<ol style="font-size:17px;line-height:1.6"><li>Entra a <b>cetesdirecto.com</b> (programa oficial del gobierno) o a su app.</li><li>Regístrate con INE, CURP y una cuenta bancaria a tu nombre con CLABE.</li><li>Deposita por SPEI desde tu banco; el mínimo es $100.</li><li>Elige el plazo y si quieres reinversión automática.</li></ol>
<h2>Preguntas frecuentes</h2>
${faq.map(([q, a]) => `<h3 style="margin-bottom:4px">${h(q)}</h3><p style="margin-top:0">${h(a)}</p>`).join("")}
<p style="font-size:13px;opacity:.7">Fuentes: Banco de México (resultados de la subasta de valores gubernamentales), INEGI (INPC), Leyes de Ingresos de la Federación 2026 y ${isrPer} (retención de ISR), Cetesdirecto.</p>
<p style="font-size:14px;font-weight:600">Información con fines educativos. No es asesoría financiera ni fiscal.</p>
</main>
<script>
(function(){var $=function(i){return document.getElementById(i)};var INF=${inf.pct},ISR0=${RET_ISR * 100},ISR1=${isrSig},CAMBIO=${CAMBIO_ISR_MS};var calcCetes=(${calcCetes.toString()});
var f=function(n){return n.toLocaleString("es-MX",{minimumFractionDigits:2,maximumFractionDigits:2})};
function calc(){var m=Math.max(0,+$("m").value||0),o=$("d").selectedOptions[0],d=+o.value,r=+o.dataset.r,y=+$("y").value;
var hoy=Date.now(),c1=calcCetes(m,r,d,hoy,ISR0,ISR1,CAMBIO),g=c1.bruto,isr=c1.isr,net=c1.neto,n=Math.max(1,Math.floor(365*y/d)),cap=m;for(var i=0;i<n;i++){cap=calcCetes(cap,r,d,hoy+i*d*86400000,ISR0,ISR1,CAMBIO).final}
var infl=m*Math.pow(1+INF/100,y);
$("out").innerHTML="En <b>"+d+" días</b> ganas <b>$"+f(g)+"</b> antes de impuestos; se retienen <b>$"+f(isr)+"</b> de ISR y recibes <b>$"+f(m+net)+"</b>.<br>"+
"Reinvirtiendo "+n+(n>1?" veces (":" vez (")+y+" año"+(y>1?"s":"")+"), tus $"+f(m)+" llegarían a <b>$"+f(cap)+"</b>. Para no perder poder de compra con una inflación de "+INF+"% necesitarías $"+f(infl)+": "+(cap>=infl?"<b style=color:#2e7d4f>le ganas a la inflación por $"+f(cap-infl)+"</b>.":"<b style=color:#b3402f>te quedas $"+f(infl-cap)+" abajo de la inflación</b>.");}
["m","d","y"].forEach(function(i){$(i).addEventListener("input",calc)});calc();})();
(function(){var $=function(i){return document.getElementById(i)};var INF=${inf.pct},ISR=${isrSig},C28=${r.c28};
var f=function(n){return "$"+Math.round(n).toLocaleString("es-MX")},p=function(n){return n.toLocaleString("es-MX",{minimumFractionDigits:1,maximumFractionDigits:1})+"%"};
function uno(m,t){var fin=m+m*t/100-m*ISR/100,net=(fin-m)/m*100;return{fin:fin,real:((1+net/100)/(1+INF/100)-1)*100}}
function calc(){var m=Math.max(0,+$("am").value||0),t=Math.min(30,Math.max(0,+$("at").value||0));if(!m){$("aout").textContent="";return}
var a=uno(m,t),c=uno(m,C28),col=function(v){return v>=0?"#2e7d4f":"#b3402f"};
$("aout").innerHTML="Tu cuenta al <b>"+p(t)+"</b>: en 1 año tendrías <b>"+f(a.fin)+"</b> (ya con la retención de ISR). Rendimiento real: <b style=color:"+col(a.real)+">"+(a.real>=0?"+":"")+p(a.real)+"</b>.<br>"+
"CETES 28 días al <b>"+p(C28)+"</b>: tendrías <b>"+f(c.fin)+"</b>. Rendimiento real: <b style=color:"+col(c.real)+">"+(c.real>=0?"+":"")+p(c.real)+"</b>.<br>"+
"Diferencia: "+(a.fin>=c.fin?"tu cuenta da <b>"+f(a.fin-c.fin)+" más</b>":"CETES da <b>"+f(c.fin-a.fin)+" más</b>")+" en un año.";}
["am","at"].forEach(function(i){$(i).addEventListener("input",calc)});calc();})();
</script>`;
  return new Response(layout(env, {
    title: `CETES hoy (${r.date}): tasas ${mx(r.c28)}% a 28 días y calculadora`,
    description: `Tasas de CETES de la subasta del ${r.date}: 28 días ${r.c28}%, 91 días ${r.c91}%, 182 días ${r.c182}%, 364 días ${r.c364}%. Calcula cuánto ganas, el ISR y si le ganas a la inflación.`,
    image: `${env.SITE_URL}/assets/og.jpg`, url: `${env.SITE_URL}/cetes-hoy`, body, extraHead: faqLd(faq),
  }), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=900" } });
}

// ---------- /calculadora-inflacion ----------
export async function inflationPage(env: Env, ctx: ExecutionContext): Promise<Response> {
  const r = await getRates(env, ctx), inf = inflation(env);
  const faq: [string, string][] = [
    ["¿Cuánto pierde mi dinero guardado por la inflación?", `Con una inflación anual de ${inf.pct}% (INEGI, ${inf.period}), $10,000 guardados sin rendimiento compran en un año lo que hoy cuestan unos $${mx(10000 / (1 + inf.pct / 100))}.`],
    ["¿Qué es el rendimiento real?", "Es lo que gana tu dinero después de descontar la inflación: (1 + rendimiento) ÷ (1 + inflación) − 1. Si es negativo, pierdes poder de compra aunque veas más pesos en tu cuenta."],
    ["¿Qué inversiones le ganan a la inflación?", `Hoy los CETES a 28 días pagan ${r.c28}% anual (subasta del ${r.date}), un rendimiento real aproximado de ${mx(real(r.c28, inf.pct))}%. Compara siempre la GAT real de cualquier cuenta o pagaré.`],
    ["¿Mi cuenta de ahorro le gana a la inflación?", "Pon la tasa de tu cuenta en «Rendimiento anual de tu inversión». Si el rendimiento real sale positivo, tu dinero gana poder de compra; si sale negativo, lo pierde. La fórmula es (1 + rendimiento) ÷ (1 + inflación) − 1."],
    ["¿De dónde sale la inflación que usan?", `Del Índice Nacional de Precios al Consumidor (INPC) de INEGI, del último mes publicado (${inf.period}).`],
    ["¿El cálculo incluye impuestos y comisiones?", "No. Supone rendimiento e inflación constantes, y no descuenta impuestos ni comisiones."],
  ];
  const body = `<main class="wrap" style="max-width:860px;padding:32px 16px 60px">
<div class="photo-band" style="background-image:url(/assets/cat-inflacion.jpg)" role="img" aria-label=""><small>Foto: Mixkit</small></div>
<p class="eyebrow">Herramienta · datos oficiales</p>
<h1 style="font-family:Fraunces,serif;font-size:clamp(30px,5.5vw,48px);line-height:1.05;margin:.2em 0">Calculadora de inflación y rendimiento real</h1>
<p style="font-size:18px;opacity:.85">Inflación anual en México: <b>${inf.pct}%</b> (INEGI, ${h(inf.period)}). Descubre cuánto pierde tu dinero guardado y si tu inversión de verdad le gana a la inflación.</p>
<div style="display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));background:#fbf6ef;border:1px solid #e7dccd;border-radius:16px;padding:18px;margin-top:18px">
  <label>Tu dinero<br><input id="m" type="number" min="0" step="500" value="10000" inputmode="numeric" style="width:100%;padding:10px;font-size:18px;border-radius:10px;border:1px solid #d9c9b5"></label>
  <label>Rendimiento anual de tu inversión (%)<br><input id="r" type="number" step="0.01" value="${r.c28}" style="width:100%;padding:10px;font-size:18px;border-radius:10px;border:1px solid #d9c9b5"></label>
  <label>Inflación anual (%)<br><input id="i" type="number" step="0.01" value="${inf.pct}" style="width:100%;padding:10px;font-size:18px;border-radius:10px;border:1px solid #d9c9b5"></label>
  <label>Años<br><input id="y" type="number" min="1" max="40" value="5" style="width:100%;padding:10px;font-size:18px;border-radius:10px;border:1px solid #d9c9b5"></label>
</div>
<div id="out" style="margin:16px 0;font-size:18px;line-height:1.7"></div>
<p style="font-size:13px;opacity:.7">Supone rendimiento e inflación constantes (en la realidad cambian) y no descuenta impuestos ni comisiones. El rendimiento inicial es el de los CETES a 28 días de la subasta del ${h(r.date)}; cámbialo por la GAT de tu cuenta. No es asesoría financiera.</p>
${cta}
<h2>Preguntas frecuentes</h2>
${faq.map(([q, a]) => `<h3 style="margin-bottom:4px">${h(q)}</h3><p style="margin-top:0">${h(a)}</p>`).join("")}
<p style="font-size:13px;opacity:.7">Fuentes: INEGI (INPC), Banco de México. Información, no asesoría financiera.</p>
</main>
<script>
(function(){var $=function(i){return document.getElementById(i)};var f=function(n){return n.toLocaleString("es-MX",{minimumFractionDigits:2,maximumFractionDigits:2})};
function calc(){var m=+$("m").value||0,r=(+$("r").value||0)/100,i=(+$("i").value||0)/100,y=Math.max(1,+$("y").value||1);
var keep=m/Math.pow(1+i,y),inv=m*Math.pow(1+r,y),realv=inv/Math.pow(1+i,y),rr=((1+r)/(1+i)-1)*100;
$("out").innerHTML="Guardados sin rendimiento, tus $"+f(m)+" en "+y+" año"+(y>1?"s":"")+" comprarían lo que hoy cuestan <b style=color:#b3402f>$"+f(keep)+"</b> (pierdes $"+f(m-keep)+" de poder de compra).<br>"+
"Invertidos al "+(r*100).toFixed(2)+"% anual llegarían a <b>$"+f(inv)+"</b>, que en pesos de hoy equivalen a <b>$"+f(realv)+"</b>.<br>Rendimiento real: <b style=color:"+(rr>=0?"#2e7d4f":"#b3402f")+">"+rr.toFixed(2)+"% anual</b> "+(rr>=0?"(le ganas a la inflación).":"(pierdes contra la inflación).");}
["m","r","i","y"].forEach(function(k){$(k).addEventListener("input",calc)});calc();})();
</script>`;
  return new Response(layout(env, {
    title: `Calculadora de inflación México ${inf.period.split(" ").pop()}: ¿cuánto pierde tu dinero?`,
    description: `Inflación anual ${inf.pct}% (INEGI, ${inf.period}). Calcula cuánto poder de compra pierde tu dinero y el rendimiento real de tus inversiones.`,
    image: `${env.SITE_URL}/assets/og.jpg`, url: `${env.SITE_URL}/calculadora-inflacion`, body, extraHead: faqLd(faq),
  }), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=900" } });
}

// ---------- /herramientas ----------
/** Preguntas frecuentes de /herramientas. */
export const FAQ_HERRAMIENTAS: [string, string][] = [
  ["¿Para qué países sirven las calculadoras?", "Dólar hoy, el convertidor de monedas, interés compuesto y sueldo neto sirven para México, Colombia, Argentina, Perú y Chile (en sueldo neto, las cifras de los otros 4 países están por confirmar). CETES, inflación, finiquito y liquidación, y Tu yo de 65 años son solo para México."],
  ["¿De dónde salen los datos?", "De bancos centrales e institutos oficiales de cada país. Cada dato muestra su fuente y su fecha."],
  ["¿Las calculadoras son asesoría financiera?", "No. Son información con fines educativos."],
];

export function herramientasPage(env: Env): Response {
  return new Response(layout(env, {
    title: `Calculadoras financieras para México · ${env.BRAND}`,
    description: "Calculadoras gratis con datos oficiales: CETES, inflación y rendimiento real, dólar y bitcoin hoy.",
    image: `${env.SITE_URL}/assets/og.jpg`, url: `${env.SITE_URL}/herramientas`, body: htmlHerramientas() + `<section class="wrap" style="max-width:860px;padding:0 16px 48px"><h2>Preguntas frecuentes</h2>${faqDetails(FAQ_HERRAMIENTAS)}<p style="font-size:14px;font-weight:600">Información con fines educativos. No es asesoría financiera ni fiscal.</p></section>${faqLd(FAQ_HERRAMIENTAS)}`,
  }), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=900" } });
}
