// Calculadora de finiquito y liquidación en México (24/12/2026, pedido de Fraga: "comienza a editar el sitio web").
// Cuentas en site/liquidacion.js (la misma copia la usan el navegador y las pruebas). Fuente: Ley Federal del Trabajo
// (texto vigente en la Cámara de Diputados): arts. 48, 50, 76, 79, 80, 84, 87, 89, 162, 485 y 486.
// Salario mínimo 2026: CONASAMI, DOF 09/12/2025 (el mismo de src/sueldo.ts). Montos brutos, antes de ISR.
// Sin imports de valor al inicio para poder probarlo con node.

import type { Env } from "./env";

export const LIQ_MX = {
  periodo: "2026",
  diasMes: 30,              // sueldo diario = mensual / 30
  aguinaldoDias: 15,        // art. 87
  vacBase: 12,              // art. 76 (DOF 27/12/2022): 12 días el primer año, +2 por año hasta 20; luego +2 cada 5 años
  primaVacPct: 25,          // art. 80
  indemDias: 90,            // 3 meses de salario: art. 48 y 50 fr. III
  veinteDias: 20,           // 20 días por año: art. 50 fr. II
  primaAntigDias: 12,       // art. 162 fr. I
  primaAntigRenunciaAnios: 15, // art. 162 fr. III
  minimo: { general: 315.04, frontera: 440.87 },
};

const h = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const FILAS: [string, string][] = [
  ["salario", "Días de sueldo pendientes"], ["aguinaldo", "Aguinaldo proporcional"], ["vacaciones", "Vacaciones"],
  ["prima", "Prima vacacional (25 %)"], ["indemnizacion", "Indemnización de 3 meses"], ["veinte", "20 días por año"],
  ["primaAntig", "Prima de antigüedad"],
];

/** Preguntas frecuentes de /calculadora-liquidacion (Ley Federal del Trabajo). */
export const FAQ_LIQ: [string, string][] = [
    [`¿Qué diferencia hay entre finiquito y liquidación?`, `El finiquito te toca siempre que termina tu trabajo: lo que ya ganaste (sueldo pendiente, aguinaldo, vacaciones y prima vacacional). La liquidación se suma cuando te despiden sin causa justificada: la indemnización y la prima de antigüedad.`],
    [`¿Me quitan ISR?`, `Sí, en parte. La ley exenta 30 UMA del aguinaldo, 15 UMA de la prima vacacional y 90 UMA por cada año de servicio de la indemnización y la prima de antigüedad (Ley del ISR, art. 93). Aquí ves los montos antes de impuestos.`],
    [`¿Por qué es aproximado?`, `Tu contrato puede dar más que la ley (más días de aguinaldo o vacaciones) y tu salario integrado puede incluir otras prestaciones, como vales o bonos. Contamos los años de 365 días. Si hay un juicio o un convenio, el monto lo fijan el Centro de Conciliación o el tribunal laboral.`],
  ["¿Cuántos días de vacaciones me tocan?", "12 días el primer año y 2 más cada año, hasta 20 en el quinto. Desde el sexto año, 2 días más cada 5 años (art. 76 LFT, reforma DOF 27/12/2022)."],
  ["¿Cuánto es el aguinaldo proporcional si me voy antes de diciembre?", "La ley da al menos 15 días de salario por año. Si sales antes, te toca la parte proporcional a los días que trabajaste ese año (art. 87 LFT)."],
  ["¿Si renuncio me pagan prima de antigüedad?", "Solo si tienes 15 años o más. Son 12 días de salario por año, con el salario topado a dos salarios mínimos de tu zona (art. 162 LFT)."],
  ["¿Cuándo me deben pagar los 20 días por año?", "Cuando el patrón se niega a reinstalarte o cuando te vas por una falta del patrón (arts. 50 y 52 LFT). No se paga en todos los despidos."],
  ["¿A dónde voy si no me quieren pagar?", "A la PROFEDET (Procuraduría Federal de la Defensa del Trabajo), que asesora gratis."],
];

export async function liquidacionPage(env: Env): Promise<Response> {
  const { faqDetails, faqLd } = await import("./faq");
  const [{ layout }, { SN_CSS }] = await Promise.all([import("./pages"), import("./sueldo")]);
  const url = `${env.SITE_URL}/calculadora-liquidacion`;
  const filas = FILAS.map(([k, t]) => `<p class="k">${h(t)}: <b id="r-${k}">—</b></p>`).join("");
  const body = `<main class="sn"><style>${SN_CSS}.sn .tot{border-top:1px solid var(--bd);margin-top:10px;padding-top:10px}.sn .chk{display:flex;gap:8px;align-items:flex-start}.sn .chk input{width:auto;margin-top:3px}</style><div class="in">
<nav class="crumbs"><a href="/">Inicio</a> › <a href="/herramientas">Herramientas</a> › Finiquito y liquidación</nav>
<p class="eyebrow">Calculadora gratis · México · Ley Federal del Trabajo</p>
<h1>Calculadora de finiquito y liquidación</h1>
<p class="lead">Si renuncias o te despiden, mira cuánto te toca por ley: aguinaldo, vacaciones y prima vacacional (finiquito) y, si el despido es injustificado, la indemnización y la prima de antigüedad (liquidación).</p>
<div class="grid">
<form class="card" id="lqf" data-l='${h(JSON.stringify(LIQ_MX))}' onsubmit="return false">
<label>Sueldo bruto mensual (MXN)<input id="mensual" type="number" inputmode="decimal" min="0" step="any" value="15000"></label>
<label>Fecha de ingreso<input id="ingreso" type="date" value="2022-03-01"></label>
<label>Fecha de salida<input id="salida" type="date" value="2026-12-31"></label>
<label>¿Por qué terminó?<select id="motivo"><option value="renuncia">Renuncié</option><option value="despido">Me despidieron sin causa justificada</option></select></label>
<label class="chk"><input id="veinte" type="checkbox"> Incluir 20 días por año (si el patrón no te reinstala o si tú terminaste la relación por culpa del patrón)</label>
<label>Días de vacaciones de años anteriores sin tomar<input id="vacp" type="number" inputmode="numeric" min="0" step="1" value="0"></label>
<label>Días de sueldo que te deben<input id="diasp" type="number" inputmode="numeric" min="0" step="1" value="0"></label>
<label>Zona del salario mínimo<select id="zona"><option value="general">Resto del país</option><option value="frontera">Zona Libre de la Frontera Norte</option></select></label>
</form>
<div class="card" aria-live="polite">
<p class="k">Total aproximado (antes de ISR)</p><p class="v" id="total">—</p>
${filas}
<p class="k tot">Finiquito: <b id="r-finiquito">—</b> · Liquidación: <b id="r-liquidacion">—</b></p>
<p class="src" id="nota"></p>
</div></div>
<div class="card" style="margin-top:18px"><p class="k">📲 Tu dinero, explicado cada mañana en Telegram</p>
<p style="margin:6px 0 0">Gratis: salario mínimo, impuestos, tasas y el dólar, en 1 minuto con el primer café.</p>
<a class="btn" data-link="TELEGRAM_FREE" data-s="liquidacion" href="/go/canal?s=liquidacion">Recibir las noticias en Telegram</a></div>
<div class="ad" id="ad-liquidacion" aria-label="Publicidad">Publicidad</div>
<h2>Cómo se calcula (Ley Federal del Trabajo)</h2>
<div class="card">
<p class="src"><b>Sueldo diario:</b> tu sueldo mensual entre 30.</p>
<p class="src"><b>Aguinaldo:</b> 15 días de sueldo al año, en proporción a los días que trabajaste en el año en que sales (art. 87).</p>
<p class="src"><b>Vacaciones:</b> 12 días el primer año, 2 más cada año hasta 20 en el quinto, y desde el sexto 2 más cada 5 años (art. 76, reforma del DOF del 27/12/2022). Se pagan las del año en curso en proporción, más las que no tomaste (art. 79).</p>
<p class="src"><b>Prima vacacional:</b> 25 % de lo que te pagan por vacaciones (art. 80).</p>
<p class="src"><b>Indemnización:</b> 3 meses de salario si el despido es injustificado (arts. 48 y 50 fr. III). Se calcula con el salario integrado: tu sueldo diario más la parte diaria de aguinaldo y prima vacacional (arts. 84 y 89).</p>
<p class="src"><b>20 días por año:</b> si el patrón se niega a reinstalarte o si tú terminas la relación por una falta del patrón (arts. 49, 50 fr. II y 52). No se paga en todos los despidos; por eso es opcional.</p>
<p class="src"><b>Prima de antigüedad:</b> 12 días de salario por año, con un salario de al menos el mínimo y como máximo el doble del mínimo de tu zona (arts. 162, 485 y 486). Si renuncias, solo con 15 años o más. Salario mínimo 2026: $${LIQ_MX.minimo.general} diarios en general y $${LIQ_MX.minimo.frontera} en la frontera norte (CONASAMI, DOF 09/12/2025).</p>
</div>
<h2>Preguntas frecuentes</h2>
${faqDetails(FAQ_LIQ)}
<p class="pie">Información con fines educativos. No es asesoría legal, financiera ni fiscal. Para tu caso, consulta a la Procuraduría Federal de la Defensa del Trabajo (PROFEDET), que es gratuita.</p>
</div></main>${faqLd(FAQ_LIQ)}
<script type="module">import { liquidacionMX } from "/liquidacion.js";
var F=document.getElementById("lqf"),L=JSON.parse(F.dataset.l),$=function(i){return document.getElementById(i)};
var fm=function(n){return new Intl.NumberFormat("es-MX",{style:"currency",currency:"MXN"}).format(n)};
function calc(){var d=$("motivo").value==="despido";$("veinte").disabled=!d;
 var r=liquidacionMX(L,{mensual:parseFloat($("mensual").value),ingreso:$("ingreso").value,salida:$("salida").value,motivo:$("motivo").value,zona:$("zona").value,vacPendientes:parseFloat($("vacp").value),diasPendientes:parseFloat($("diasp").value),veinteDias:$("veinte").checked});
 if(!r){$("total").textContent="—";$("nota").textContent="Revisa el sueldo y que la fecha de salida sea después de la de ingreso.";return}
 $("total").textContent=fm(r.total);document.querySelectorAll("[id^=r-]").forEach(function(e){e.textContent=fm(r[e.id.slice(2)]||0)});
 $("nota").textContent="Trabajaste "+String(r.anios).replace(".",",")+" años. Sueldo diario "+fm(r.sd)+(d?", salario integrado "+fm(r.sdi):"")+". Vacaciones a pagar: "+String(r.vacDias).replace(".",",")+" días."+(!d&&r.primaAntig===0?" Al renunciar, la prima de antigüedad solo se paga con 15 años o más.":"")}
F.addEventListener("input",calc);F.addEventListener("change",calc);calc();</script>`;
  const html = layout(env, {
    title: `Calculadora de finiquito y liquidación México 2026 · ${env.BRAND}`,
    description: "Calcula tu finiquito y tu liquidación en México: aguinaldo, vacaciones, prima vacacional, indemnización de 3 meses y prima de antigüedad, según la Ley Federal del Trabajo. Gratis.",
    image: `${env.SITE_URL}/assets/og-home.jpg`, url, body,
  });
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
