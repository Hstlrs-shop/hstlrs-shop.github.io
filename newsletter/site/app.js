const C = window.LCC;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ago = (ms) => {
  const m = Math.round((Date.now() - ms) / 60000);
  return m < 1 ? "ahora" : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : new Date(ms).toLocaleDateString("es-MX", { day: "numeric", month: "short" });
};
const getJSON = (path) => fetch(`${C.API}${path}`).then((r) => r.json());

// Enlaces configurables (Telegram, Mercado Pago)
// El canal gratis pasa por /go/canal para contar el clic (con su origen en data-s)
$$("[data-link]").forEach((a) => C[a.dataset.link] && (a.href = a.dataset.link === "TELEGRAM_FREE" ? `/go/canal?s=${a.dataset.s || "web"}` : C[a.dataset.link]));

// ---------- Precio de Pro (fundadores) ----------
if ($("[data-pro-price]") || $("[data-link='PRO_LINK']")) {
  getJSON("/api/pro").then((d) => {
    if (d.link) $$("[data-link='PRO_LINK']").forEach((a) => (a.href = d.link));
    $$("[data-pro-price]").forEach((e) => (e.textContent = `$${d.price_mxn}`));
    $$("[data-pro-stars]").forEach((e) => (e.textContent = d.stars ?? ""));
    $$("[data-pro-regular]").forEach((e) => (e.hidden = !d.founder));
    $$("[data-founder-chip]").forEach((e) => (e.textContent = d.founder ? "Precio de fundador" : "Más popular"));
    $$("[data-founders]").forEach((e) => (e.innerHTML = d.founder
      ? `🔥 <b>Precio de fundador de por vida:</b> quedan <b>${d.founders_left} de ${d.founders_total}</b> lugares. Después sube a $${d.regular_mxn}.`
      : ""));
  }).catch(() => {});
}

// ---------- TradingView (widgets gratuitos con atribución) ----------
function tv(el, name, config) {
  if (!el) return;
  el.innerHTML = `<div class="tradingview-widget-container" style="height:100%;width:100%"><div class="tradingview-widget-container__widget" style="height:100%;width:100%"></div></div>`;
  const s = document.createElement("script");
  s.src = `https://s3.tradingview.com/external-embedding/embed-widget-${name}.js`;
  s.async = true;
  s.textContent = JSON.stringify({ colorTheme: "dark", isTransparent: true, locale: "es", ...config });
  el.firstChild.appendChild(s);
}
const SYM = {
  usdmxn: { proName: "FX_IDC:USDMXN", title: "Dólar / Peso" },
  eurmxn: { proName: "FX_IDC:EURMXN", title: "Euro / Peso" },
  eww: { proName: "AMEX:EWW", title: "Bolsa México (ETF)" },
  spx: { proName: "FOREXCOM:SPXUSD", title: "S&P 500" },
  ndx: { proName: "FOREXCOM:NSXUSD", title: "Nasdaq 100" },
  dji: { proName: "FOREXCOM:DJI", title: "Dow Jones" },
  btc: { proName: "BITSTAMP:BTCUSD", title: "Bitcoin" },
  oil: { proName: "TVC:USOIL", title: "Petróleo WTI" },
  gold: { proName: "TVC:GOLD", title: "Oro" },
  us10: { proName: "TVC:US10Y", title: "Bono 10A EE.UU." },
};
tv($("#ticker"), "ticker-tape", { symbols: Object.values(SYM), showSymbolLogo: true, displayMode: "adaptive" });

const OVERVIEW_TABS = [
  // Los widgets gratuitos no incluyen datos de la BMV: usamos el ETF de México y los ADR de emisoras mexicanas en Nueva York
  { title: "México", symbols: [{ s: "FX_IDC:USDMXN", d: "Dólar / Peso" }, { s: "AMEX:EWW", d: "Bolsa México (ETF EWW)" }, { s: "NYSE:AMX", d: "América Móvil (ADR)" }, { s: "NYSE:CX", d: "Cemex (ADR)" }, { s: "NYSE:FMX", d: "Femsa (ADR)" }, { s: "NYSE:KOF", d: "Coca-Cola Femsa (ADR)" }] },
  { title: "EE.UU.", symbols: [{ s: "FOREXCOM:SPXUSD", d: "S&P 500" }, { s: "FOREXCOM:NSXUSD", d: "Nasdaq 100" }, { s: "FOREXCOM:DJI", d: "Dow Jones" }, { s: "NASDAQ:NVDA", d: "Nvidia" }, { s: "NASDAQ:AAPL", d: "Apple" }, { s: "NASDAQ:TSLA", d: "Tesla" }] },
  { title: "Cripto", symbols: [{ s: "BITSTAMP:BTCUSD", d: "Bitcoin" }, { s: "BITSTAMP:ETHUSD", d: "Ethereum" }, { s: "COINBASE:SOLUSD", d: "Solana" }, { s: "BITSTAMP:XRPUSD", d: "XRP" }] },
  { title: "Materias primas", symbols: [{ s: "TVC:USOIL", d: "Petróleo WTI" }, { s: "TVC:GOLD", d: "Oro" }, { s: "TVC:SILVER", d: "Plata" }, { s: "CAPITALCOM:COPPER", d: "Cobre" }] },
];
tv($("#tv-overview"), "market-overview", { dateRange: "1D", showChart: true, width: "100%", height: "100%", showSymbolLogo: true, showFloatingTooltip: true, tabs: OVERVIEW_TABS });

function advancedChart(el, symbol) {
  tv(el, "advanced-chart", { autosize: true, symbol, interval: "60", timezone: "America/Mexico_City", theme: "dark", style: "1", allow_symbol_change: true, withdateranges: true, hide_side_toolbar: false, support_host: "https://www.tradingview.com" });
}
const chartEl = $("#tv-chart");
if (chartEl) {
  advancedChart(chartEl, chartEl.dataset.symbol || "FX_IDC:USDMXN");
  $$("[data-chart]").forEach((b) => b.addEventListener("click", () => {
    $$("[data-chart]").forEach((x) => x.setAttribute("aria-pressed", x === b));
    advancedChart(chartEl, b.dataset.chart);
  }));
}
$$("[data-tv-mini]").forEach((el) => tv(el, "mini-symbol-overview", { symbol: el.dataset.tvMini, width: "100%", height: "100%", dateRange: "1M", trendLineColor: "#58edff", underLineColor: "rgba(88,237,255,.15)", underLineBottomColor: "rgba(88,237,255,0)" }));
tv($("#tv-heatmap"), "stock-heatmap", { exchanges: [], dataSource: "SPX500", grouping: "sector", blockSize: "market_cap_basic", blockColor: "change", hasTopBar: false, isDataSetEnabled: false, isZoomEnabled: true, hasSymbolTooltip: true, width: "100%", height: "100%" });
tv($("#tv-calendar"), "events", { width: "100%", height: "100%", importanceFilter: "0,1", countryFilter: "mx,us" });

// ---------- Noticias ----------
const img = (n, cls = "") => `<img ${cls} src="${esc(n.image || n.cat_img)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='${esc(n.cat_img)}'">`;
const chip = (n) => `<span class="chip cat-${esc((n.cat_img || "").replace(/^.*cat-|(-2)?\.jpg$/g, ""))}">${esc(n.category || "mercados")}</span>`;
const card = (n) => `<a class="card" href="${esc(n.url)}">${img(n)}<div>${chip(n)}<h3>${esc(n.title)}</h3>${n.brief ? `<p>${esc(n.brief)}</p>` : ""}
  <div class="foot"><span class="dot i${n.impact}" title="Impacto ${n.impact}/5"></span>${esc(n.source)} · ${ago(n.detected_at)}${n.views > 5 ? ` · 👁 ${n.views}` : ""}</div></div></a>`;

const leadEl = $("#lead");
if (leadEl) {
  let all = [], scope = "", shown = 12, featured = new Set();
  const render = () => {
    const list = all.filter((n) => (!scope || n.scope === scope) && (scope || !featured.has(n.id)));
    $("#cards").innerHTML = list.slice(0, shown).map(card).join("") || `<p class="note">Sin noticias de alto impacto todavía.</p>`;
    $("#more").hidden = list.length <= shown;
  };
  const load = async () => {
    try {
      const d = await getJSON(`/api/news?limit=60&min_impact=2`);
      all = d.items;
      $("#delay").textContent = d.realtime ? "En vivo" : `Retraso ${d.delay_min} min · Pro: al instante`;
      // Portada: la de mayor impacto con foto; luego 3 secundarias
      const byWeight = [...all].sort((a, b) => (b.impact - a.impact) || (!!b.image - !!a.image) || (b.detected_at - a.detected_at));
      const lead = byWeight.find((n) => n.image) || byWeight[0];
      if (lead) {
        leadEl.href = lead.url;
        leadEl.innerHTML = `${img(lead)}<div class="shade"></div><div class="txt">${chip(lead)}<h2>${esc(lead.title)}</h2>${lead.brief ? `<p>${esc(lead.brief)}</p>` : ""}</div>`;
        const side = byWeight.filter((n) => n !== lead).slice(0, 4);
        featured = new Set([lead, ...side].map((n) => n.id));
        $("#side").innerHTML = side.map((n) => `<a class="mini" href="${esc(n.url)}">${img(n)}<div>${chip(n)}<h3>${esc(n.title)}</h3><small>${esc(n.source)} · ${ago(n.detected_at)}</small></div></a>`).join("");
      }
      render();
    } catch {
      $("#cards").innerHTML = `<p class="note">No se pudieron cargar las noticias.</p>`;
    }
  };
  $$("#scope button").forEach((b) => b.addEventListener("click", () => {
    $$("#scope button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    scope = b.dataset.scope; shown = 12; render();
  }));
  $("#more")?.addEventListener("click", () => { shown += 12; render(); });
  load();
  setInterval(load, 120_000);

  // Lo más leído
  getJSON("/api/videos").then((d) => {
    if (!d.videos || !d.videos.length || !$("#videos")) return;
    $("#videos").innerHTML = d.videos.slice(0, 4).map((v) => `<a href="${esc(v.url)}" target="_blank" rel="noopener" style="display:flex;gap:10px;align-items:center;text-decoration:none;color:inherit"><img src="${esc(v.thumb)}" alt="" width="120" height="68" loading="lazy" style="border-radius:8px;object-fit:cover;flex:none"><span style="font-size:14px;line-height:1.3">${esc(v.title)}<small style="display:block;opacity:.6">${ago(v.published)}</small></span></a>`).join("");
    if (d.channel) $("#yt-sub").href = d.channel; else $("#yt-sub").hidden = true;
    $("#videos-panel").hidden = false;
  }).catch(() => {});
  getJSON("/api/top").then((d) => {
    $("#top").innerHTML = d.items.map((n) => `<li><a href="${esc(n.url)}">${esc(n.title)}<small>${esc(n.source)} · ${ago(n.detected_at)}</small></a></li>`).join("") || `<li class="note">Aún sin lecturas.</li>`;
  }).catch(() => {});

  // Termómetro: noticias por hora y temas
  getJSON("/api/chart").then((d) => {
    const hours = Array.from({ length: 24 }, (_, h) => d.hours.find((x) => x.h === h) || { n: 0, hot: 0 });
    const max = Math.max(1, ...hours.map((x) => x.n));
    const hot = hours.reduce((a, x) => a + (x.hot || 0), 0);
    const level = hot >= 8 ? ["🔴", "Muy agitado"] : hot >= 4 ? ["🟠", "Agitado"] : hot >= 1 ? ["🟡", "Atento"] : ["🟢", "Tranquilo"];
    $("#level").textContent = `${level[0]} ${level[1]}`;
    $("#hot").textContent = `${hot} noticias de impacto alto en 24 h`;
    $("#bars").innerHTML = hours.map((x) => `<span style="height:${(x.n / max) * 100}%" title="${x.n} noticias"><i style="height:${x.n ? (x.hot / x.n) * 100 : 0}%"></i></span>`).join("");
    const cmax = Math.max(1, ...d.categories.map((c) => c.n));
    $("#cats").innerHTML = d.categories.map((c) => `<div class="hbar">${esc(c.c)} · ${c.n}<div><b style="width:${(c.n / cmax) * 100}%"></b></div></div>`).join("");
    const b = Object.fromEntries(d.bias.map((x) => [x.b, x.n]));
    const tot = (b.alcista || 0) + (b.bajista || 0) + (b.mixto || 0) + (b.neutral || 0);
    if (tot) {
      const pc = (k) => Math.round(((b[k] || 0) / tot) * 100);
      $("#sent").innerHTML = `<span class="u" style="width:${pc("alcista")}%"></span><span class="m" style="width:${pc("mixto") + pc("neutral")}%"></span><span class="d" style="width:${pc("bajista")}%"></span>`;
      $("#sent-legend").innerHTML = `<span>▲ Alcista ${pc("alcista")}%</span><span>↔ Mixto/neutral ${pc("mixto") + pc("neutral")}%</span><span>▼ Bajista ${pc("bajista")}%</span>`;
    } else $("#sent-wrap").hidden = true;
  }).catch(() => {});
}

// Ediciones del newsletter
const arch = $("#archive");
if (arch) getJSON("/api/digests").then((ds) => {
  arch.innerHTML = ds.slice(0, 6).map((d) => `<li><a href="/edicion.html?id=${d.id}">${esc(d.subject)}</a><div class="note">${d.id}</div></li>`).join("") || `<li class="note">La primera edición sale el próximo día hábil a las 5:17.</li>`;
}).catch(() => {});

// ---------- Suscripción por email ----------
$$("form.sub").forEach((f) => f.addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = f.querySelector("button");
  btn.disabled = true;
  try {
    const r = await fetch(`${C.API}/api/subscribe`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: f.querySelector("input").value, source: location.pathname }) });
    f.innerHTML = r.ok ? `<p class="note">✅ Listo. Mañana te llega la primera edición con el café.</p>` : `<p class="note">Revisa el email e inténtalo de nuevo.</p>`;
  } catch { btn.disabled = false; }
}));

// ---------- Convertidor (páginas Dólar hoy / Bitcoin hoy) ----------
const conv = $(".converter");
if (conv) {
  const rate = Number(conv.dataset.rate), from = $("[data-from]", conv), to = $("[data-to]", conv);
  const dec = conv.dataset.base === "BTC" ? 8 : 2;
  const fmt = (n, d) => (Number.isFinite(n) ? Number(n.toFixed(d)) : "");
  const a = () => (to.value = fmt(Number(from.value) * rate, 2));
  const b = () => (from.value = fmt(Number(to.value) / rate, dec));
  from.addEventListener("input", a); to.addEventListener("input", b); if (rate) a();
}

// ---------- Página de noticia: reacciones y copiar enlace ----------
const react = $(".react");
if (react) $$("button", react).forEach((b) => b.addEventListener("click", async () => {
  try {
    const r = await fetch(`${C.API}/api/react`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: react.dataset.id, v: Number(b.dataset.v) }) });
    const d = await r.json();
    $$("button", react)[0].querySelector("b").textContent = d.likes;
    $$("button", react)[1].querySelector("b").textContent = d.dislikes;
    b.setAttribute("aria-pressed", "true");
  } catch {}
}));
$$("button.copy").forEach((b) => b.addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(b.dataset.url); b.textContent = "¡Copiado!"; } catch { prompt("Copia el enlace:", b.dataset.url); }
}));

// ---------- Edición del newsletter ----------
const ed = $("#edition");
if (ed) {
  const id = new URLSearchParams(location.search).get("id") || "latest";
  getJSON(`/api/digest/${encodeURIComponent(id)}`).then((d) => {
    if (!d.html) throw 0;
    document.title = `${d.subject} · ${C.BRAND}`;
    ed.innerHTML = d.html;
  }).catch(() => (ed.innerHTML = "<p>Edición no encontrada.</p>"));
}

// ---------- Gracias (vuelta de Mercado Pago con ?preapproval_id=…) ----------
const acc = $("#access");
if (acc) {
  const id = new URLSearchParams(location.search).get("preapproval_id");
  let tries = 0;
  const poll = async () => {
    const r = await fetch(`${C.API}/api/acceso?preapproval_id=${encodeURIComponent(id)}`);
    const d = await r.json();
    if (r.status === 202 && tries++ < 40) {
      acc.innerHTML = "<p>Mercado Pago está confirmando tu pago… no cierres esta página.</p>";
      return setTimeout(poll, 3000);
    }
    if (!d.invite_link) return (acc.innerHTML = `<p>Aún no vemos tu suscripción como pagada (${esc(d.error || "pendiente")}). Recarga en unos minutos o escríbenos por Telegram.</p>`);
    acc.innerHTML = `
      <p><a class="btn accent" href="${esc(d.invite_link)}">Entrar al canal Pro de Telegram</a></p>
      <p class="note">El enlace es de un solo uso y caduca en 7 días. No lo compartas. Puedes volver a esta página para verlo de nuevo.</p>
      ${d.api_key ? `<p>Tu API key (guárdala):</p><code class="key">${esc(d.api_key)}</code>
      <p class="note">Uso: <code>GET ${esc(C.API)}/api/news</code> con cabecera <code>Authorization: Bearer TU_KEY</code></p>` : ""}`;
  };
  id ? poll() : (acc.innerHTML = "<p>Falta el identificador de la suscripción.</p>");
}

// Resaltar el resultado ya calculado. El importe visible y el anunciado se mantienen intactos.
if (Element.prototype.animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  $$("[data-visual-value], #res, #capital, #out, #aout, .plan .price").forEach((node) => {
    let motion;
    const reveal = () => {
      motion?.cancel();
      motion = node.animate(
        [{ opacity: .65, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }],
        { duration: 260, easing: "ease-out" }
      );
    };
    reveal();
    new MutationObserver(reveal).observe(node, { childList: true, characterData: true, subtree: true });
  });
}

// Reproductor bajo demanda. El iframe se elimina al cerrar para detener imagen y audio.
const gallery = $("[data-world-videos]");
if (gallery) {
  const list = $(".reel-list",gallery);
  const channel = $("[data-channel]",gallery);
  function playClip(video) {
    const dialog=document.createElement("dialog");
    dialog.className="lcc-player"+(video.short?" vertical":"");
    dialog.setAttribute("aria-label",video.title);
    dialog.innerHTML=`<div><a target="_blank" rel="noopener noreferrer" href="https://www.youtube.com/watch?v=${video.id}">Ver en YouTube →</a>
      <button autofocus type="button">Cerrar ×</button></div>`;
    const frame=document.createElement("iframe");
    frame.src="https://www.youtube-nocookie.com/embed/"+video.id+"?autoplay=1&playsinline=1&rel=0";
    frame.title=video.title;
    frame.allow="autoplay; encrypted-media; picture-in-picture; fullscreen";
    frame.allowFullscreen=true;
    frame.referrerPolicy="strict-origin-when-cross-origin";
    dialog.append(frame);
    $("button",dialog).onclick=()=>dialog.close();
    dialog.addEventListener("close",()=>dialog.remove(),{once:true});
    document.body.append(dialog);
    dialog.showModal();
  }
  async function loadClips(){
    try {
      const data=await getJSON("/api/videos");
      if(/^https:\/\/www\.youtube\.com\/channel\/UC[\w-]{22}(\?|$)/.test(data.channel)){
        channel.href=data.channel;
        channel.hidden=false;
      }
      const clips=data.videos.filter(v=>/^[\w-]{11}$/.test(v.id)).slice(0,Number(gallery.dataset.worldVideos)||6);
      if (!clips.length) {list.textContent="Todavía no hay videos publicados.";return}
      list.replaceChildren(...clips.map((v,i)=>{
        const link=document.createElement("a");
        link.href="https://www.youtube.com/watch?v="+v.id;
        link.target="_blank";
        link.rel="noopener noreferrer";
        link.innerHTML=`<div><img src="https://i.ytimg.com/vi/${v.id}/mqdefault.jpg" alt="" width="320" height="180" loading="lazy"><i aria-hidden="true"></i></div>
          <small>${v.short?"Short":"Video"} · ${esc(ago(v.published))}</small><strong>${esc(v.title)}</strong>`;
        const cover=$("img",link);
        cover.addEventListener("error",()=>{
          const image=["bancos-centrales","divisas","empleo","general","empresas","inflacion"][i];
          cover.src="/assets/cat-"+image+".jpg";
        },{once:true});
        if (window.HTMLDialogElement?.prototype.showModal) link.onclick=e=>{
          if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
          e.preventDefault();playClip(v);
        };
        return link;
      }));
    } catch {
      list.textContent="No pudimos cargar los videos. ";
      const retry=document.createElement("button");
      retry.textContent="Reintentar";
      retry.onclick=loadClips;
      list.append(retry);
    }
  }
  if("IntersectionObserver" in window){
    const watch=new IntersectionObserver(entries=>{
      if(entries.some(e=>e.isIntersecting)){watch.disconnect();loadClips()}
    },{rootMargin:"480px"});
    watch.observe(gallery);
  }else loadClips();
}

// Tierra nocturna. El mapa regional sigue disponible sin Canvas o en ahorro de datos.
async function initEarth(planet) {
  const load = async (url) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  };
  const [night, land] = await Promise.all([load("/assets/earth-night.jpg"), load("/assets/earth-land.svg")]);
  const canvas = $("canvas", planet), ctx = canvas.getContext("2d");
  const atlas = document.createElement("canvas");
  const w = atlas.width = night.naturalWidth, h = atlas.height = night.naturalHeight;
  const map = atlas.getContext("2d", { willReadFrequently: true });
  map.drawImage(night, 0, 0);
  map.globalCompositeOperation = "lighter";
  map.drawImage(land, 0, 0, w, h);
  const pixels = map.getImageData(0, 0, w, h).data;
  const box = planet.closest(".mapbox");
  const home = -78, radians = Math.PI / 180;
  const sin = Math.sin(-10 * radians), cos = Math.cos(-10 * radians);
  let lon = home, drag, frame, pins = [], mode = "globe";
  const capitals = {
    MX: [-99.13, 19.43], CO: [-74.07, 4.71], PE: [-77.04, -12.05],
    CL: [-70.67, -33.45], AR: [-58.38, -34.60]
  };

  // Cada símbolo abre su instrumento en Mundo. El reloj no indica si opera la bolsa.
  const markets = [
    ["SPY", "Nueva York", -74, 40.7, "America/New_York"],
    ["EWZ", "São Paulo", -46.63, -23.55, "America/Sao_Paulo"],
    ["EWU", "Londres", -.12, 51.5, "Europe/London"],
    ["EZA", "Johannesburgo", 28.04, -26.2, "Africa/Johannesburg"],
    ["EWS", "Singapur", 103.82, 1.35, "Asia/Singapore"],
    ["EWJ", "Tokio", 139.7, 35.7, "Asia/Tokyo"],
    ["EWA", "Sídney", 151.21, -33.86, "Australia/Sydney"]
  ];
  function updateClocks() {
    if (mode !== "markets" || document.hidden) return;
    for (const pin of pins) $("time", pin.el).textContent = pin.clock.format(Date.now());
  }
  function marketPins() {
    return markets.map(([id, name, lambda, phi, timeZone]) => {
      const el = document.createElement("a");
      el.href = "/mundo.html#bolsa-" + id;
      el.className = "quote market";
      el.dataset.id = id;
      const label = document.createElement("small");
      label.textContent = name;
      el.append(label, document.createElement("time"), " →");
      const clock = new Intl.DateTimeFormat("es-MX", { timeZone, hour:"2-digit", minute:"2-digit", hourCycle:"h23" });
      return { el, id, clock, coordinates: [lambda, phi] };
    });
  }

  // Inversa de la proyección ortográfica. Al girar sólo cambia la columna de origen.
  async function projection(size) {
    const image = ctx.createImageData(size, size);
    const index = new Int32Array(size * size).fill(-1);
    const light = new Float32Array(index.length);
    let slice = performance.now();
    for (let i = 0; i < index.length; i++) {
      // Dejar que el navegador atienda gestos durante el cálculo inicial.
      if (i % 8192 === 0 && performance.now() - slice > 10) {
        if (window.scheduler?.yield) await window.scheduler.yield();
        else await new Promise(resolve => setTimeout(resolve, 0));
        slice = performance.now();
      }
      const x = (i % size + .5) * 2 / size - 1;
      const y = 1 - (Math.floor(i / size) + .5) * 2 / size;
      const z2 = 1 - x * x - y * y;
      if (z2 < 0) continue;
      const z = Math.sqrt(z2);
      const u = .5 + Math.atan2(x, z * cos - y * sin) / (2 * Math.PI);
      const v = .5 - Math.asin(y * cos + z * sin) / Math.PI;
      index[i] = Math.min(h - 1, Math.floor(v * h)) * w + Math.floor(u * w) % w;
      light[i] = .8 + .34 * (y - x) + .35 * z;
      const rim = Math.pow(1 - z, 3.2), sun = Math.max(0, .55 * y - .46 * x + .42);
      const glow = Math.pow(1 - z, 11) * 230;
      const k = 4 * i;
      image.data[k] = 5 + rim * (95 - 70 * sun) + glow;
      image.data[k+1] = 9 + rim * (30 + 150 * sun) + glow;
      image.data[k+2] = 24 + rim * 205 + glow;
      image.data[k+3] = 255;
    }
    const result = ctx.createImageData(size, size);
    return (angle) => {
      const offset = (Math.round(angle / 360 * w) % w + w) % w;
      const out = result.data;
      for (let i = 0; i < index.length; i++) {
        const p = index[i];
        if (p < 0) continue;
        const k = 4 * i, j = 4 * (p + offset - (p % w + offset >= w ? w : 0));
        const lum = light[i], city = Math.max(0, pixels[j] - 15) * 1.6;
        out[k] = image.data[k] + lum * (pixels[j] - 4) + city;
        out[k+1] = image.data[k+1] + lum * (pixels[j+1] - 6) + city * .78;
        out[k+2] = image.data[k+2] + lum * (pixels[j+2] - 21) + city * .46;
        out[k+3] = 255;
      }
      ctx.putImageData(result, 0, 0);
    };
  }

  function positionPins() {
    const size = planet.clientWidth, r = canvas.clientWidth / 2;
    if (!size) return;
    const rects = [];
    for (const { el, id, coordinates } of pins) {
      const [lambda, phi] = coordinates;
      const a = (lambda - lon) * radians, b = phi * radians;
      const y = Math.sin(b), z = Math.cos(b) * Math.cos(a);
      el.hidden = sin * y + cos * z < .08;
      if (el.hidden) continue;
      const px = size / 2 + r * Math.cos(b) * Math.sin(a);
      const py = size / 2 - r * (cos * y - sin * z);
      const left = mode === "markets" ? px < size / 2 : ["MX", "PE", "CL"].includes(id);
      const bw = el.offsetWidth, bh = el.offsetHeight;
      const dx = Math.min(size - bw - 5, Math.max(5, px + (left ? -bw - .08 * size : .08 * size)));
      let dy = py - bh / 2 + (id === "MX" ? -1 : ["CL","AR"].includes(id) ? 1 : 0) * size * .048;
      // Si dos etiquetas se cruzan al girar, separarlas sin desplazar su punto geográfico.
      for (const rect of rects) {
        if (dx < rect.right && dx + bw > rect.x && dy < rect.bottom && dy + bh > rect.y)
          dy = rect.bottom + 3;
      }
      rects.push({ x: dx, y: dy, right: dx + bw, bottom: dy + bh });
      // Usar el espacio disponible (contenedor menos etiqueta) mantiene la ficha dentro
      // de la esfera incluso en el cuadro en que cambia la distribución de columnas.
      const xPct = 100 * dx / (size - bw);
      const yPct = 100 * dy / (size - bh);
      el.style.left = xPct + "%";
      el.style.top = yPct + "%";
      el.style.transform = `translate(-${xPct}%,-${yPct}%)`;
      const sx = px - dx, sy = py - dy;
      const lineX = Math.min(bw, Math.max(0, sx)) - sx;
      const lineY = bh / 2 - sy;
      el.style.setProperty("--px", sx + "px");
      el.style.setProperty("--py", sy + "px");
      el.style.setProperty("--length", Math.hypot(lineX, lineY) + "px");
      el.style.setProperty("--angle", Math.atan2(lineY, lineX) + "rad");
    }
  }
  function syncPins() {
    // Reutiliza las etiquetas oficiales de la capa elegida, incluida su precisión.
    pins = mode === "markets" ? marketPins() : $$("#chips .chip").filter(c => capitals[c.dataset.id]).map(c => {
      const id = c.dataset.id, name = $("#p-" + id).getAttribute("aria-label");
      const el = document.createElement("button");
      el.className = "quote";
      el.dataset.id = id;
      el.setAttribute("aria-label", name + " · " + c.textContent.slice(2) + " · Ver ficha");
      const title = document.createElement("small");
      title.textContent = name;
      el.append(title, ...c.cloneNode(true).childNodes);
      el.onclick = () => {
        c.click();
        if (innerWidth >= 760) $("#det").scrollIntoView({ block: "center" });
      };
      return { el, id, coordinates: capitals[id] };
    });
    updateClocks();
    $("#pins").replaceChildren(...pins.map(p => p.el));
    positionPins();
  }
  // Respuesta inmediata al arrastre. Preparar la versión nítida en segundo plano.
  const fast = await projection(340);
  let full, detail, preparing = false;
  function paint() {
    frame = 0;
    if (planet.hidden) return;
    const target = Math.min(innerWidth < 600 ? 650 : 900, Math.ceil(canvas.clientWidth * Math.min(devicePixelRatio || 1.5, 2) * 1.35));
    if (!target) return;
    if (!drag && target !== detail && !preparing) {
      preparing = true;
      projection(target).then(render => {
        detail = target;
        full = render;
        preparing = false;
        draw();
      }).catch(() => { /* Mantener la vista ligera si el dispositivo tiene poca memoria. */ });
    }
    const preview = drag || target !== detail;
    const size = preview ? 340 : target;
    if (size !== canvas.width) canvas.width = canvas.height = size;
    (preview ? fast : full)(lon);
    positionPins();
  }
  function draw() { if (!frame) frame = requestAnimationFrame(paint); }
  canvas.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return;
    drag = { x: e.clientX, lon, id: e.pointerId };
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = e => {
    if (e.pointerId !== drag?.id) return;
    lon = drag.lon - (e.clientX - drag.x) * 170 / canvas.clientWidth;
    draw();
  };
  canvas.onlostpointercapture = () => { drag = null; draw(); };
  canvas.onkeydown = e => {
    if (!["Home", "ArrowLeft", "ArrowRight"].includes(e.key)) return;
    e.preventDefault();
    lon = e.key === "Home" ? center() : lon + (e.key === "ArrowRight" ? 15 : -15);
    draw();
  };
  const center = () => mode === "markets" ? 68 : home;
  const reset = $("#center-earth");
  reset.onclick = () => { lon = center(); draw(); };
  function switchMode(next) {
    mode = next;
    planet.hidden = next === "atlas";
    box.classList.toggle("is-globe", !planet.hidden);
    box.classList.toggle("is-markets", mode === "markets");
    reset.setAttribute("aria-label", mode === "markets" ? "Centrar mercados" : "Centrar en Latinoamérica");
    $$("[data-mode]", box).forEach(el => el.setAttribute("aria-pressed", el.dataset.mode === mode));
    if (!planet.hidden) {
      lon = center();
      syncPins();
      paint();
    } else if (!$("#reset").hidden) $("#reset").click();
  }
  $$("[data-mode]", box).forEach(el => el.onclick = () => switchMode(el.dataset.mode));
  switchMode("globe");
  setInterval(updateClocks, 30000);
  document.addEventListener("visibilitychange", updateClocks);
  $(".globe-controls").hidden = false;
  new MutationObserver(syncPins).observe($("#chips"), { childList: true });
  // Reubicar las etiquetas antes de pintar el nuevo ancho. El lienzo puede esperar al siguiente cuadro.
  function align() {
    if (planet.hidden) return;
    positionPins();
    draw();
  }
  new ResizeObserver(align).observe(planet);
  document.fonts?.ready.then(align);
}
if ($("#planet") && !navigator.connection?.saveData && window.ResizeObserver) {
  initEarth($("#planet")).catch(() => {
    $("#planet").hidden = true;
    $(".mapbox").classList.remove("is-globe");
    $(".globe-controls").hidden = true;
  });
}

// Buscador local. No envía consultas ni incorpora otro servicio.
if ($("#find")?.showModal) {
  const dialog = $("#find"), trigger = $(".finder"), input = $("input", dialog), results = $("nav", dialog);
  const pages = [
    ["Mercados mundiales", "/mundo.html#mercados", "bolsas acciones índices"],
    ["Noticias del mundo", "/mundo.html#noticias", "actualidad global"],
    ["Calculadoras globales", "/mundo.html#cuentas", "hipoteca presupuesto ahorro"],
    ["Convertidor de monedas", "/convertir", "divisas dólar peso tipo de cambio"],
    ["Herramientas de Latinoamérica", "/herramientas", "calculadoras regionales"],
    ["Calculadora de CETES", "/cetes-hoy", "México tasas"],
    ["Calculadora de inflación", "/calculadora-inflacion", "precios"],
    ["Interés compuesto", "/interes-compuesto", "calculadora ahorro inversión"],
    ["Tu yo de 65 años", "/yo-a-los-65", "retiro ahorro pensión"],
    ["Dólar en México", "/dolar-hoy", "mxn"],
    ["Dólar en Colombia", "/dolar-hoy-colombia", "cop"],
    ["Dólar en Argentina", "/dolar-hoy-argentina", "ars blue"],
    ["Dólar en Perú", "/dolar-hoy-peru", "pen"],
    ["Dólar en Chile", "/dolar-hoy-chile", "clp"],
    ["Bitcoin hoy", "/bitcoin-hoy", "cripto btc"],
    ["Ritmo de las noticias", "#pulso", "impacto gráfico"],
    ["Videos", "#videos", "youtube"],
    ["Newsletter del día", "/edicion.html", "edición"],
    ["Plan Pro", "/precios.html", "alertas suscripción"]
  ];
  const normalize = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  function filterPages() {
    const words = normalize(input.value.trim()).split(/\s+/);
    const matches = pages.filter(([label,,tags]) => words.every(t => normalize(label+" "+tags).includes(t)));
    results.innerHTML = matches.map(([label,href]) => `<a href="${href}">${label}<span>→</span></a>`).join("") ||
      "<p>Sin resultados. Prueba con dólar, inflación o noticias.</p>";
  }
  function openSearch() {
    input.value = "";
    filterPages();
    dialog.showModal();
    input.focus();
  }
  trigger.hidden = false;
  trigger.onclick = openSearch;
  $("kbd", trigger).textContent = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K";
  $("button", dialog).onclick = () => dialog.close();
  input.oninput = filterPages;
  dialog.addEventListener("click", e => {
    if (e.target.closest("a") || e.target === dialog) dialog.close();
  });
  dialog.addEventListener("keydown", e => {
    if (e.key === "Escape") { e.preventDefault(); dialog.close(); return; }
    const current = document.activeElement;
    if (e.key === "Enter" && current === input) $("a", results)?.click();
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const options = [input, ...$$("a", results)];
    const step = e.key === "ArrowDown" ? 1 : -1;
    options[(options.indexOf(current) + step + options.length) % options.length].focus();
  });
  document.addEventListener("keydown", e => {
    if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey) && !$("dialog[open]")) {
      e.preventDefault();
      openSearch();
    }
  });
}

// Fichas compartibles. El favorito se conserva sólo en este navegador.
if ($("#det") && $("#planet")) {
  const det = $("#det");
  const currencies = { MX: "mxn", PE: "pen", CO: "cop", AR: "ars", CL: "clp" };
  const shortcut = document.createElement("button");
  shortcut.className = "favorite";
  shortcut.hidden = true;
  $(".trust").append(shortcut);
  let favorite = "", initial = new URLSearchParams(location.search).get("pais");
  try { favorite = localStorage.getItem("lcc-country"); } catch {}
  function valid(id) { return Object.hasOwn(currencies, id) && $("#p-" + id); }
  function selectCountry(id) {
    if (!valid(id)) return;
    $("#p-" + id).dispatchEvent(new MouseEvent("click", { bubbles: true }));
    if (innerWidth >= 760) det.scrollIntoView({ block: "center" });
  }
  shortcut.onclick = () => selectCountry(favorite);
  function renderFavorite() {
    shortcut.hidden = !valid(favorite);
    if (!shortcut.hidden) shortcut.textContent = "★ Mi país · " + $("#p-" + favorite).getAttribute("aria-label") + " →";
  }
  renderFavorite();
  function countryActions() {
    const id = $("#paises .sel")?.dataset.id;
    if (!id || $(".country-menu", det)) return;
    if (valid(initial) && initial !== id) {
      const target = initial;
      initial = null;
      selectCountry(target);
      return;
    }
    initial = null;
    if (!valid(id) || !$(".v", det)) return;
    const menu = document.createElement("div");
    menu.className = "country-menu";
    menu.innerHTML = `<button class="pin-country"></button><button class="share-country">Compartir →</button>
      <a href="/convertir-usd-a-${currencies[id]}">Convertir dólares →</a><output></output>`;
    const pin = $(".pin-country", menu), share = $(".share-country", menu), status = $("output", menu);
    const renderPin = () => {
      pin.setAttribute("aria-pressed", id === favorite);
      pin.textContent = id === favorite ? "★ Mi país" : "☆ Mi país";
    };
    renderPin();
    pin.onclick = () => {
      try {
        const next = id === favorite ? "" : id;
        if (next) localStorage.setItem("lcc-country", next);
        else localStorage.removeItem("lcc-country");
        favorite = next;
        renderFavorite();
        renderPin();
        status.textContent = next ? "Acceso guardado en la portada de este navegador." : "Acceso eliminado.";
      } catch { status.textContent = "No se pudo guardar en este navegador."; }
    };
    share.onclick = async () => {
      const url = location.origin + "/?pais=" + id + "#det";
      const title = "Lana con Café · " + $("h2", det).textContent;
      // Leer el valor final incluso si la animación todavía va en curso.
      const details = $$(".row", det).flatMap(row => {
        const value = $(".v[data-v]", row)?.dataset;
        if (!value) return [];
        const decimals = Number(value.d);
        const amount = Number(value.v).toLocaleString("es-MX", {minimumFractionDigits:decimals, maximumFractionDigits:decimals});
        return [$(".k span", row).textContent + " " + amount + value.s + " · " + $(".s", row).textContent];
      });
      const text = [title, $(".sub", det).textContent, ...details].join("\n");
      try {
        if (navigator.share) { await navigator.share({ title, text, url }); return; }
        await navigator.clipboard.writeText(text + "\n" + url);
        status.textContent = "Ficha y enlace copiados.";
      } catch (error) {
        if (error.name === "AbortError") return;
        const field = document.createElement("textarea");
        field.readOnly = true;
        field.setAttribute("aria-label", "Copia la ficha y el enlace");
        field.value = text + "\n" + url;
        status.replaceChildren(field);
        field.select();
      }
    };
    det.append(menu);
  }
  new MutationObserver(countryActions).observe(det, { childList: true });
  countryActions();
}

// Agrupaciones reales de la redacción. No interpolar precios ni inventar cotizaciones.
function renderActivity({ hours, since }) {
  if (!Number.isFinite(since) || !hours?.length) throw new Error("Sin actividad");
  const bins = Array.from({ length: 24 }, (_, h) => hours.find(b => b.h === h) || { n: 0, hot: 0 });
  const clock = new Intl.DateTimeFormat("es-MX", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const time = i => clock.format(since + i * 3600000);
  const plot = $(".plot"), slider = $("input", plot), cursor = $(".crosshair", plot);
  const fmt = n => n + (n === 1 ? " noticia" : " noticias");
  let values, height;
  function inspect(hour) {
    slider.value = hour;
    cursor.style.left = hour * 100 / 23 + "%";
    cursor.style.setProperty("--offset", height(hour) * 100 / 140 + "%");
    const label = time(hour) + " – " + time(hour + 1) + " · " + fmt(values[hour]);
    $("#interval").textContent = label;
    slider.setAttribute("aria-valuetext", label);
  }
  function drawSeries(series) {
    values = bins.map(b => b[series] || 0);
    const max = Math.max(1, ...values);
    height = i => 130 - 120 * values[i] / max;
    $(".axis-max").textContent = max;
    const path = "M" + bins.map((_, i) => i * 20 + " " + height(i)).join("L");
    $("#trace").setAttribute("d", path);
    $("#area").setAttribute("d", path + "V130H0Z");
    $("#story-count").textContent = fmt(values.reduce((a, b) => a + b, 0));
    $$("[data-series]").forEach(b => b.setAttribute("aria-pressed", b.dataset.series === series));
    inspect(Number(slider.value));
  }
  $$(".filters button").forEach(b => b.onclick = () => drawSeries(b.dataset.series));
  $(".hours").innerHTML = [0,6,12,18,23].map(i => `<span>${time(i)}</span>`).join("");
  slider.oninput = () => inspect(Number(slider.value));
  slider.onpointermove = e => {
    if (e.pointerType !== "mouse") return;
    const r = plot.getBoundingClientRect();
    inspect(Math.min(23, Math.max(0, Math.round(23 * (e.clientX - r.left) / r.width))));
  };
  drawSeries("n");
  $("#chart-message").hidden = true;
  $("#activity").hidden = false;
}
function loadRadar() {
  getJSON("/api/chart").then(renderActivity).catch(() => {
    $("#chart-message").textContent = "La actividad por hora no está disponible por ahora.";
  });
  const list = $("#highlights");
  getJSON("/api/top").then(({ items }) => {
    const usedImages = new Set();
    for (const item of items.filter(n => /^\/n\/[a-z0-9-]+$/i.test(n.url)).slice(0, 3)) {
      const a = document.createElement("a"), img = new Image();
      a.href = item.url;
      let fallback = /^\/assets\/cat-[a-z0-9-]+\.jpg$/.test(item.cat_img) ? item.cat_img : "/assets/cat-general.jpg";
      if (usedImages.has(fallback)) fallback = fallback.endsWith("-2.jpg") ? fallback.replace("-2.jpg", ".jpg") : fallback.replace(".jpg", "-2.jpg");
      usedImages.add(fallback);
      img.alt = "";
      img.loading = "lazy";
      img.referrerPolicy = "no-referrer";
      img.onerror = () => { img.onerror = null; img.src = fallback; };
      img.src = /^https:\/\//.test(item.image) ? item.image : fallback;
      const info = document.createElement("div"), meta = document.createElement("small");
      meta.textContent = item.category + " · " + ago(item.detected_at);
      info.append(meta, item.title);
      a.append(img, info);
      list.append(a);
    }
    if (!list.children.length) list.textContent = "Aún no hay lecturas.";
  }).catch(() => { list.textContent = "No se pudieron cargar las lecturas."; });
}
if ($("#pulso")) {
  if ("IntersectionObserver" in window) {
    const lazy = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      lazy.disconnect();
      loadRadar();
    }, { rootMargin: "260px" });
    lazy.observe($("#pulso"));
  } else loadRadar();
}
