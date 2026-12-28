// "Tu yo de 65 años" (pedido de Fraga, 13/12/2026): en línea en /yo-a-los-65 desde el 14/12/2026 (aprobado por Fraga). /vista-yo65 redirige aquí.
// El visitante sube su foto y sus ahorros; la página le muestra un filtro de "envejecido" y el dinero que tendría a los 65.
// Privacidad: la foto NUNCA sale del navegador. Se procesa con <canvas> en el teléfono de la persona y no se sube al servidor.
// El filtro NO es IA: envejecer la cara con IA cuesta dinero por foto y Fraga decide el proveedor.
// Las cuentas son en "pesos de hoy" (rendimiento real = descontada la inflación) y se repiten en el navegador (MATH_JS).
// Este archivo no tiene imports al inicio para poder probar las cuentas con node (test/yo65.test.ts).

import type { Env } from "./env";

export const EDAD_RETIRO = 65; // edad de pensión por vejez en la Ley del Seguro Social de 1997
export const MESES_RENTA = 240; // supuesto: gastar el ahorro en 20 años, de los 65 a los 85

export interface Yo65 { anios: number; capital: number; aportado: number; rendimientos: number; renta: number }

/** Tasa real anual en %: rendimiento nominal menos inflación (fórmula de Fisher), 2 decimales. */
export function tasaReal(nominalPct: number, inflacionPct: number): number {
  return Math.round(((1 + nominalPct / 100) / (1 + inflacionPct / 100) - 1) * 10000) / 100;
}

// Las cuentas van en JavaScript plano para usarlas igual en el servidor y en el navegador.
export const MATH_JS = `
function tasaMensual(r){return Math.pow(1+r/100,1/12)-1}
function valorFuturo(ahorro,mensual,anios,r){var n=anios*12,i=tasaMensual(r);
  if(i===0)return ahorro+mensual*n;
  return ahorro*Math.pow(1+i,n)+mensual*(Math.pow(1+i,n)-1)/i}
function rentaMensual(capital,r,meses){var i=tasaMensual(r);
  if(i===0)return capital/meses;
  return capital*i/(1-Math.pow(1+i,-meses))}
function calcYo65(edad,ahorro,mensual,r){
  edad=Math.min(64,Math.max(18,Math.round(edad||0)));ahorro=Math.max(0,ahorro||0);mensual=Math.max(0,mensual||0);
  r=Math.min(15,Math.max(-5,isFinite(r)?r:0));
  var anios=${EDAD_RETIRO}-edad,cap=valorFuturo(ahorro,mensual,anios,r),apo=ahorro+mensual*anios*12;
  return{anios:anios,capital:Math.round(cap),aportado:Math.round(apo),rendimientos:Math.round(cap-apo),renta:Math.round(rentaMensual(cap,r,${MESES_RENTA}))}}`;

// Las mismas cuentas en TypeScript (Workers no permite evaluar texto como código).
// test/yo65.test.ts comprueba que MATH_JS y estas funciones den exactamente lo mismo.
const tasaMensual = (r: number) => Math.pow(1 + r / 100, 1 / 12) - 1;
/** Valor a futuro con aportación al final de cada mes y rendimiento real anual r (%). */
export function valorFuturo(ahorro: number, mensual: number, anios: number, r: number): number {
  const n = anios * 12, i = tasaMensual(r);
  if (i === 0) return ahorro + mensual * n;
  return ahorro * Math.pow(1 + i, n) + mensual * (Math.pow(1 + i, n) - 1) / i;
}
/** Retiro mensual que agota el capital en `meses` mientras sigue rindiendo r (%). */
export function rentaMensual(capital: number, r: number, meses: number): number {
  const i = tasaMensual(r);
  if (i === 0) return capital / meses;
  return capital * i / (1 - Math.pow(1 + i, -meses));
}
/** Ahorro a los 65 en pesos de hoy. */
export function calcYo65(edad: number, ahorro: number, mensual: number, r: number): Yo65 {
  edad = Math.min(64, Math.max(18, Math.round(edad || 0))); ahorro = Math.max(0, ahorro || 0); mensual = Math.max(0, mensual || 0);
  r = Math.min(15, Math.max(-5, isFinite(r) ? r : 0));
  const anios = EDAD_RETIRO - edad, cap = valorFuturo(ahorro, mensual, anios, r), apo = ahorro + mensual * anios * 12;
  return { anios, capital: Math.round(cap), aportado: Math.round(apo), rendimientos: Math.round(cap - apo), renta: Math.round(rentaMensual(cap, r, MESES_RENTA)) };
}

const h = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const mx = (n: number, d = 0) => n.toLocaleString("es-MX", { minimumFractionDigits: d, maximumFractionDigits: d });

/** Preguntas frecuentes de /yo-a-los-65. */
export const FAQ_YO65: [string, string][] = [
    [`¿Por qué "en pesos de hoy"?`, `Usamos el rendimiento real: lo que gana tu dinero después de descontar la inflación. Así la cifra se lee como poder de compra de hoy, no como un número inflado de dentro de 30 años.`],
    [`¿De dónde sale el rendimiento?`, `De entrada usamos la tasa de CETES a 28 días de la última subasta del Banco de México menos la inflación anual del INEGI. Puedes cambiarlo: por ejemplo, si tu AFORE o tu inversión te da otro rendimiento, escríbelo. No incluye comisiones ni impuestos.`],
    [`¿Y mi AFORE?`, `Esto es tu ahorro voluntario. Si quieres sumar tu AFORE, pon su saldo en "lo que ya tienes ahorrado" y lo que se deposita cada mes en "lo que ahorras cada mes". El saldo y los depósitos de tu AFORE salen en tu estado de cuenta o en la app AFORE Móvil. 65 años es la edad de pensión por vejez en la Ley del Seguro Social de 1997.`],
    [`¿Qué pasa con mi foto?`, `Nada sale de tu teléfono: la foto se procesa en tu navegador y no se manda a ningún servidor. Si compartes la tarjeta, tú eliges con quién.`],
  ["¿Cuánto voy a tener para mi retiro si ahorro cada mes?", "Pon tu edad, lo que ya tienes ahorrado y lo que puedes guardar al mes. La página calcula cuánto tendrías a los 65 en pesos de hoy y cuánto te alcanzaría al mes de los 65 a los 85."],
  ["¿A qué edad me puedo pensionar en México?", "La calculadora usa 65 años, la edad de pensión por vejez de la Ley del Seguro Social de 1997."],
];

export async function yo65Page(env: Env, ctx: ExecutionContext): Promise<Response> {
  const { faqDetails, faqLd } = await import("./faq");
  const [{ layout }, { getRates }] = await Promise.all([import("./pages"), import("./tools")]);
  const rates = await getRates(env, ctx).catch(() => null);
  const inf = parseFloat(env.INFLATION_PCT ?? "");
  const infOk = isFinite(inf);
  const c28 = rates?.c28 ?? NaN;
  const real = infOk && isFinite(c28) ? tasaReal(c28, inf) : 0;
  const ini = calcYo65(30, 20000, 1000, real);
  const url = `${env.SITE_URL}/yo-a-los-65`;
  const fuente = infOk && isFinite(c28)
    ? `CETES 28 días ${mx(c28, 2)}% (Banxico, subasta del ${h(rates!.date)}) menos inflación ${mx(inf, 2)}% (INEGI, ${h(env.INFLATION_PERIOD ?? "")}) = ${mx(real, 2)}% real al año`
    : "No pudimos leer la tasa de hoy; usamos 0% real (tu dinero solo empata a la inflación)";

  const body = `<main class="y6">
<style>
.y6{--bg2:var(--paper);--bd:var(--line);--tx:var(--ink);--mu:var(--muted);--gd:var(--accent);color:var(--tx);padding:30px 16px 48px}
.y6 .in{max-width:1040px;margin:0 auto}
.y6 a{color:var(--gd)}
.y6 h1{font-family:var(--sans);font-size:clamp(34px,6vw,56px);line-height:1.05;margin:.35em 0 .25em;color:var(--tx)}
.y6 h1 em{font-style:normal}
.y6 h2{font-family:var(--sans);color:var(--tx);margin:26px 0 10px;font-size:24px}
.y6 .lead{margin-bottom:24px}
.y6 .grid{display:grid;gap:20px;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr))}
.y6 .card{background:var(--glass);border:1px solid var(--bd);border-radius:var(--radius);padding:clamp(18px,2.4vw,28px);min-width:0}
.y6 .card p{display:block;-webkit-line-clamp:unset;overflow:visible}
.y6 label{display:block;font-size:14px;color:var(--mu);margin-top:10px}
.y6 input[type=number]{width:100%;box-sizing:border-box;margin-top:4px;padding:12px 14px;font:600 20px var(--mono);background:#080a0c;color:var(--tx);border:1px solid #d4e6ff36;border-radius:8px}
.y6 input:focus{outline:2px solid var(--gd);outline-offset:1px}
.y6 .foto{position:relative;aspect-ratio:1/1;max-width:340px;margin:0 auto;border-radius:10px;overflow:hidden;background:#080a0c;border:1px dashed var(--bd);display:flex;align-items:center;justify-content:center;text-align:center;cursor:pointer}
.y6 .foto canvas{width:100%;height:100%;display:block}
.y6 .foto .ph{color:var(--mu);font-size:15px;padding:20px} .y6 .foto .ph b{display:block;color:var(--tx);font-size:18px;margin-bottom:6px}
.y6 .badge{position:absolute;left:10px;bottom:10px;background:#0f1012ed;color:var(--gd);font:800 14px Inter,sans-serif;padding:5px 10px;border-radius:8px}
.y6 .priv{font-size:13px;color:var(--mu);margin:10px 0 0;line-height:1.45}
.y6 .priv b{color:var(--up)}
.y6 .big{margin:4px 0;font:500 clamp(32px,6vw,52px)/1.12 var(--sans);color:var(--gd);overflow-wrap:anywhere}
.y6 .k{margin:0;color:var(--mu);font-size:14px}
.y6 .card .fila{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,auto);align-items:baseline;gap:10px;border-bottom:1px solid var(--bd);padding:8px 0;font-size:15px} .y6 .fila b{font-family:var(--mono);white-space:nowrap}
.y6 .src{font-size:13px;color:var(--mu);margin:8px 0 0}
.y6 .btn{display:inline-block;background:var(--gd);color:var(--accent-ink);font-weight:700;padding:12px 18px;border-radius:8px;text-decoration:none;margin:10px 8px 0 0;cursor:pointer;border:0;font-size:15px}
.y6 .btn.ghost{background:transparent;color:var(--gd);border:1px solid var(--gd)}
.y6 .btn[disabled]{opacity:.5;cursor:not-allowed}
.y6 details{background:var(--bg2);border:1px solid var(--bd);border-radius:8px;padding:12px 14px;margin:8px 0} .y6 summary{cursor:pointer;font-weight:600}
.y6 .pie{font-size:13px;color:var(--mu);margin-top:28px;border-top:1px solid var(--bd);padding-top:14px}
.y6 .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}

.y6 .foto{border:1px dashed #ae90fd94;background:radial-gradient(ellipse,#483c7763,transparent 72%),#0b0b11}
.y6 .foto:has(canvas:not([hidden])){border-style:solid}
.y6 .card:has(#archivo:focus-visible) .foto{outline:2px solid var(--gd);outline-offset:4px}
.y6 .ph b{letter-spacing:-.025em}
.y6 .card:has(#edad) label:first-child{margin-top:0}
.y6 .card:has(#edad) label{margin-bottom:16px}
.y6 .card[aria-live]{background:radial-gradient(ellipse at 5% 10%,#17576040,transparent 65%),var(--glass);border-color:#58edff57}
.y6 .big{letter-spacing:-.04em}
.y6 .fila b{font-size:14px;text-align:right}
.y6 .src,.y6 .priv{line-height:1.6}
.y6 .card img#prev{aspect-ratio:auto;object-fit:contain}
@media(max-width:520px){.y6 .grid{gap:14px}.y6 .foto{max-width:250px}.y6 .fila{font-size:14px}}
</style>
<div class="in">
<span class="tag">Calculadora de retiro</span>
<h1>Tu yo de <em>65 años</em></h1>
<p class="lead">Sube tu foto y tus ahorros: te mostramos cómo te verías al retirarte y cuánto dinero tendrías, en pesos de hoy.</p>

<div class="grid">
  <div class="card">
    <label class="foto" id="zona" for="archivo" aria-label="Subir una foto de tu cara">
      <canvas id="lienzo" width="720" height="720" hidden></canvas>
      <span class="ph" id="ph"><b>📷 Toca para subir tu foto</b>De frente y con buena luz. Se queda en tu teléfono.</span>
      <span class="badge" id="badge" hidden>65 años</span>
    </label>
    <input class="sr" id="archivo" type="file" accept="image/*">
    <p class="priv">🔒 <b>Tu foto no sale de tu teléfono.</b> La procesamos aquí mismo, en tu navegador: no la subimos, no la guardamos y no la vemos. Al cerrar la página, desaparece.</p>
    <p class="src">El envejecimiento es un filtro de imagen sencillo, no inteligencia artificial.</p>
  </div>

  <div class="card">
    <label>Tu edad hoy<input id="edad" type="number" inputmode="numeric" min="18" max="64" value="30"></label>
    <label>Lo que ya tienes ahorrado (pesos)<input id="ahorro" type="number" inputmode="decimal" min="0" step="any" value="20000"></label>
    <label>Lo que ahorras cada mes (pesos)<input id="mensual" type="number" inputmode="decimal" min="0" step="any" value="1000"></label>
    <label>Rendimiento real al año (%)<input id="tasa" type="number" inputmode="decimal" min="-5" max="15" step="0.1" value="${real}"></label>
    <p class="src">Valor inicial: ${fuente}.</p>
  </div>
</div>

<h2>A los 65 tendrías</h2>
<div class="grid">
  <div class="card" aria-live="polite">
    <p class="k">Ahorro estimado a los 65, en pesos de hoy</p>
    <p class="big" id="capital">$${mx(ini.capital)}</p>
    <div class="fila"><span>Lo que tú pones</span><b id="aportado">$${mx(ini.aportado)}</b></div>
    <div class="fila"><span>Lo que gana tu dinero</span><b id="rend">$${mx(ini.rendimientos)}</b></div>
    <div class="fila"><span>Te alcanza para</span><b id="renta">$${mx(ini.renta)} al mes</b></div>
    <p class="src" id="anios">En ${ini.anios} años. La cifra mensual supone que gastas el ahorro en 20 años (de los 65 a los 85) y que sigue rindiendo lo mismo.</p>
  </div>
  <div class="card">
    <p class="k">Tu tarjeta para compartir</p>
    <p style="margin:6px 0 0">Se arma en tu teléfono con tu foto y tu cifra. Tú decides si la compartes.</p>
    <button class="btn" id="tarjeta" type="button">Crear mi tarjeta</button>
    <button class="btn ghost" id="compartir" type="button" hidden>Compartir</button>
    <a class="btn ghost" id="bajar" hidden download="mi-yo-de-65.png">Descargar imagen</a>
    <img id="prev" alt="Tu tarjeta para compartir" hidden style="width:100%;border-radius:12px;margin-top:12px;border:1px solid var(--bd)">
  </div>
</div>

<div class="card" style="margin-top:18px">
  <p class="k">📲 Empieza hoy, gratis en Telegram</p>
  <p style="margin:6px 0 0">Cada mañana, en 1 minuto, las noticias que mueven tu dinero, más el dólar y CETES del día. Para que tu yo de 65 te lo agradezca.</p>
  <a class="btn" data-link="TELEGRAM_FREE" data-s="yo65" href="/go/canal?s=yo65">Unirme gratis al canal de Telegram</a><a class="btn ghost" href="/#ediciones">Leer el newsletter</a>
</div>

<h2>Cómo lo calculamos</h2>
${faqDetails(FAQ_YO65)}

<p class="pie">Estimación con fines educativos, no asesoría financiera. Los rendimientos pasados no garantizan los futuros; el resultado real puede ser mayor o menor. Información, no asesoría financiera.</p>
</div>
</main>${faqLd(FAQ_YO65)}
<script>(function(){${MATH_JS}
var $=function(i){return document.getElementById(i)};
function mx(n){return "$"+Math.round(n).toLocaleString("es-MX")}
var foto=null,res=null;
function calc(){res=calcYo65(parseFloat($("edad").value),parseFloat($("ahorro").value),parseFloat($("mensual").value),parseFloat($("tasa").value));
  $("capital").textContent=mx(res.capital);$("aportado").textContent=mx(res.aportado);$("rend").textContent=mx(res.rendimientos);
  $("renta").textContent=mx(res.renta)+" al mes";$("anios").firstChild.textContent="En "+res.anios+" años. La cifra mensual supone que gastas el ahorro en 20 años (de los 65 a los 85) y que sigue rindiendo lo mismo."}
["edad","ahorro","mensual","tasa"].forEach(function(i){$(i).addEventListener("input",calc)});calc();
// Filtro de "envejecido" en el navegador: canas (menos color y más luz arriba), piel más apagada, grano y viñeta.
function envejecer(img){var c=$("lienzo"),x=c.getContext("2d"),S=c.width,w=img.naturalWidth,h=img.naturalHeight,m=Math.min(w,h);
  x.drawImage(img,(w-m)/2,(h-m)/2,m,m,0,0,S,S);var d=x.getImageData(0,0,S,S),p=d.data;
  for(var y=0;y<S;y++){var top=Math.max(0,1-y/(S*0.42));for(var k=0;k<S;k++){var o=(y*S+k)*4,r=p[o],g=p[o+1],b=p[o+2],l=0.299*r+0.587*g+0.114*b;
    var des=0.7+0.3*top;r=r+(l-r)*des;g=g+(l-g)*des;b=b+(l-b)*des;
    var lift=top*(l>70?0.5:0.62);r+= (235-r)*lift;g+=(232-g)*lift;b+=(228-b)*lift;
    r=r*0.86+26;g=g*0.84+22;b=b*0.8+16;var n=(Math.random()-0.5)*22;
    var dx=k/S-0.5,dy=y/S-0.5,v=1-Math.min(0.55,(dx*dx+dy*dy)*1.3);
    p[o]=Math.max(0,Math.min(255,(r+n)*v));p[o+1]=Math.max(0,Math.min(255,(g+n)*v));p[o+2]=Math.max(0,Math.min(255,(b+n)*v))}}
  x.putImageData(d,0,0);c.hidden=false;$("ph").hidden=true;$("badge").hidden=false;foto=c}
$("archivo").addEventListener("change",function(e){var f=e.target.files&&e.target.files[0];if(!f||!/^image\\//.test(f.type))return;
  var u=URL.createObjectURL(f),img=new Image();img.onload=function(){envejecer(img);URL.revokeObjectURL(u)};img.src=u});
function rr(x,a,b,w,h,r){x.beginPath();x.moveTo(a+r,b);x.arcTo(a+w,b,a+w,b+h,r);x.arcTo(a+w,b+h,a,b+h,r);x.arcTo(a,b+h,a,b,r);x.arcTo(a,b,a+w,b,r);x.closePath()}
function tarjeta(){var c=document.createElement("canvas");c.width=1080;c.height=1350;var x=c.getContext("2d");
  x.fillStyle="#140c08";x.fillRect(0,0,1080,1350);x.fillStyle="#E2B33C";x.font="800 40px Inter,sans-serif";x.fillText("Lana con Café",80,110);
  x.fillStyle="#F5F1EA";x.font="700 64px Fraunces,serif";x.fillText("Mi yo de 65 años",80,200);
  x.save();rr(x,80,250,920,620,36);x.clip();if(foto){x.drawImage(foto,0,(720-720*620/920)*0.25,720,720*620/920,80,250,920,620)}else{x.fillStyle="#1f140e";x.fillRect(80,250,920,620);x.fillStyle="#CFC6BA";x.font="600 44px Inter,sans-serif";x.fillText("(sin foto)",420,580)}x.restore();
  x.fillStyle="#CFC6BA";x.font="500 38px Inter,sans-serif";x.fillText("tendría ahorrado, en pesos de hoy:",80,950);
  x.fillStyle="#E2B33C";x.font="800 104px ui-monospace,monospace";x.fillText(mx(res.capital),80,1070);
  x.fillStyle="#F5F1EA";x.font="600 40px Inter,sans-serif";x.fillText("≈ "+mx(res.renta)+" al mes por 20 años",80,1140);
  x.fillStyle="#CFC6BA";x.font="400 28px Inter,sans-serif";x.fillText("Estimación educativa. Información, no asesoría financiera.",80,1220);
  x.fillText("Calcula el tuyo en lanaconcafe.com",80,1270);
  if(foto){x.font="400 22px Inter,sans-serif";x.fillText("Foto con filtro de envejecimiento",80,900)}
  return c}
$("tarjeta").addEventListener("click",function(){var c=tarjeta();c.toBlob(function(b){if(!b)return;var u=URL.createObjectURL(b);
  $("prev").src=u;$("prev").hidden=false;$("bajar").href=u;$("bajar").hidden=false;
  var f=new File([b],"mi-yo-de-65.png",{type:"image/png"});
  if(navigator.canShare&&navigator.canShare({files:[f]})){$("compartir").hidden=false;$("compartir").onclick=function(){navigator.share({files:[f],text:"Mi yo de 65 años 👴💰 Calcula el tuyo en lanaconcafe.com"}).catch(function(){})}}},"image/png")});
})();</script>`;

  const html = layout(env, {
    title: `Tu yo de 65 años: cómo te verías y cuánto tendrías al retirarte · ${env.BRAND}`,
    description: "Sube tu foto y tus ahorros y descubre cómo te verías a los 65 y cuánto dinero tendrías al retirarte, en pesos de hoy.",
    image: `${env.SITE_URL}/assets/cat-general.jpg`, url, body,
  });
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=900" } });
}
