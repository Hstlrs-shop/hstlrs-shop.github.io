// "Pregúntale a Cafecito": globo de chat del sitio. Habla con /api/cafecito (Claude Haiku, 3 preguntas al día).
(function () {
  if (window.__cafecito) return; window.__cafecito = true;
  var css = "#cf-btn .cf-ia{position:absolute;right:0;bottom:calc(100% + 4px);white-space:nowrap;font:500 10px/1.3 Inter,system-ui,sans-serif;background:#101316e6;color:#d7dee2;border:1px solid #ffffff2b;border-radius:6px;padding:2px 6px;pointer-events:none}" +
    "#cf-btn{position:fixed;right:16px;bottom:16px;z-index:9999;width:68px;height:68px;border-radius:50%;border:0;background:#2B1A12;box-shadow:0 6px 20px #0005;cursor:pointer;padding:6px}" +
    "#cf-btn img{width:100%;height:100%;object-fit:contain}#cf-btn span{position:absolute;right:62px;bottom:46px;background:#E2B33C;color:#2B1A12;font:600 13px Inter,system-ui,sans-serif;padding:6px 10px;border-radius:12px;white-space:nowrap;box-shadow:0 3px 10px #0003}" +
    "@media(max-width:640px){#cf-btn span{display:none}#cf-btn{width:58px;height:58px}}" +
    "#cf-box{position:fixed;right:16px;bottom:96px;z-index:9999;width:min(370px,calc(100vw - 32px));height:min(540px,calc(100vh - 130px));display:none;flex-direction:column;background:#F6EFE6;border-radius:18px;box-shadow:0 12px 40px #0006;overflow:hidden;font:15px/1.45 Inter,system-ui,sans-serif;color:#2B1A12}" +
    "#cf-box.open{display:flex}#cf-head{display:flex;align-items:center;gap:10px;background:#2B1A12;color:#F6EFE6;padding:10px 12px}#cf-head img{width:40px;height:40px}#cf-head b{font:800 17px Fraunces,Georgia,serif}#cf-head small{display:block;opacity:.75;font-size:12px}" +
    "#cf-head button{margin-left:auto;background:none;border:0;color:#F6EFE6;font-size:22px;cursor:pointer}#cf-log{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px}" +
    ".cf-m{max-width:86%;padding:9px 12px;border-radius:14px;white-space:pre-wrap;word-wrap:break-word}.cf-a{background:#fff;border:1px solid #e7dccd;align-self:flex-start}.cf-u{background:#2B1A12;color:#F6EFE6;align-self:flex-end}" +
    "#cf-chips{display:flex;flex-wrap:wrap;gap:6px;padding:0 12px 8px}#cf-chips button{border:1px solid #C8742B;background:#fff;color:#2B1A12;border-radius:999px;padding:6px 10px;font:13px Inter,system-ui,sans-serif;cursor:pointer}" +
    "#cf-form{display:flex;gap:6px;padding:10px;border-top:1px solid #e7dccd;background:#fff}#cf-form input{flex:1;border:1px solid #e7dccd;border-radius:12px;padding:10px;font:15px Inter,system-ui,sans-serif}" +
    "#cf-form button{border:0;border-radius:12px;background:#E2B33C;color:#2B1A12;font-weight:700;padding:0 14px;cursor:pointer}#cf-foot{font-size:11px;color:#6F4E37;text-align:center;padding:0 10px 8px;background:#fff}#cf-foot a{color:#6F4E37}";
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
  var btn = document.createElement("button"); btn.id = "cf-btn"; btn.setAttribute("aria-label", "Pregúntale a Cafecito");
  btn.innerHTML = '<img src="/assets/cafecito.png" alt="Cafecito, imagen hecha con IA"><span>¿Dudas? Pregúntame ☕</span><small class="cf-ia">Imagen hecha con IA</small>';
  var box = document.createElement("div"); box.id = "cf-box"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Chat con Cafecito");
  box.innerHTML = '<div id="cf-head"><img src="/assets/cafecito.png" alt=""><div><b>Cafecito</b><small>Asistente con IA · Imagen hecha con IA · 3 preguntas gratis al día</small></div><button aria-label="Cerrar">×</button></div>' +
    '<div id="cf-log" aria-live="polite"></div><div id="cf-chips"></div>' +
    '<form id="cf-form"><input maxlength="400" placeholder="Escribe tu pregunta…" aria-label="Tu pregunta"><button>Enviar</button></form>' +
    '<div id="cf-foot">Cafecito es una IA y puede equivocarse. Información, no asesoría financiera. <a href="/nosotros.html">Más info</a></div>';
  document.body.appendChild(btn); document.body.appendChild(box);
  var log = box.querySelector("#cf-log"), chips = box.querySelector("#cf-chips"), form = box.querySelector("#cf-form"), input = form.querySelector("input");
  var hist = [], busy = false, started = false;
  function add(text, who) { var d = document.createElement("div"); d.className = "cf-m " + (who === "u" ? "cf-u" : "cf-a"); d.textContent = text; log.appendChild(d); log.scrollTop = log.scrollHeight; return d; }
  function ctaPro() { var a = document.createElement("a"); a.href = "/precios.html"; a.textContent = "Ver el plan Pro →"; a.className = "cf-m cf-a"; a.style.fontWeight = "700"; log.appendChild(a); }
  function ask(q) {
    if (busy || !q) return; busy = true; chips.style.display = "none"; add(q, "u"); input.value = "";
    var wait = add("Cafecito está pensando… ☕", "a");
    fetch("/api/cafecito", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ q: q, h: hist }) })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        var t = d.answer || d.error || "Algo salió mal, intenta de nuevo.";
        wait.textContent = t;
        if (d.answer && !d.limit) { hist.push({ role: "user", text: q }, { role: "assistant", text: t }); hist = hist.slice(-4); }
        if (d.limit) { ctaPro(); input.disabled = true; input.placeholder = "Vuelve mañana ☕"; }
      })
      .catch(function () { wait.textContent = "No me pude conectar. Intenta en un minuto ☕"; })
      .then(function () { busy = false; log.scrollTop = log.scrollHeight; });
  }
  function open() {
    box.classList.add("open"); btn.querySelector("span").style.display = "none";
    if (!started) {
      started = true;
      add("¡Hola! Soy Cafecito ☕ Te explico el dinero en palabras sencillas. ¿Qué quieres saber?", "a");
      ["¿Cuánto pagan los CETES hoy?", "¿Qué protege el IPAB?", "¿Cómo empiezo a invertir con poco?"].forEach(function (q) {
        var b = document.createElement("button"); b.type = "button"; b.textContent = q; b.onclick = function () { ask(q); }; chips.appendChild(b);
      });
    }
    setTimeout(function () { input.focus(); }, 50);
  }
  btn.onclick = function () { box.classList.contains("open") ? box.classList.remove("open") : open(); };
  box.querySelector("#cf-head button").onclick = function () { box.classList.remove("open"); };
  form.onsubmit = function (e) { e.preventDefault(); ask(input.value.trim()); };
})();
