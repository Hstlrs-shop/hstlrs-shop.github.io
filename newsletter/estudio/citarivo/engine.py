#!/usr/bin/env python3
"""Citarivo Content Engine v0.1 (local).

Capa delgada sobre el motor existente de Lana con Café (repo: newsletter/estudio). No copia su código:
lo llama. Agrega identidad de marca por pieza, validaciones, modo silencioso, subtítulos SRT,
portada vertical, miniatura 1280x720, carrusel e informe verificable.

  python3 engine.py validar  piezas/<pieza>.json
  python3 engine.py producir piezas/<pieza>.json [salida/]

Nunca llama servicios de pago, nunca publica, nunca despliega.
"""
import json, os, re, shutil, subprocess, sys, time, wave

AQUI = os.path.dirname(os.path.abspath(__file__))
REPO = os.environ.get("LCC_REPO", os.path.abspath(os.path.join(AQUI, "..", "..", "..")))
NEWS = os.path.join(REPO, "newsletter")
HISTORIA = os.path.join(NEWS, "estudio", "historia")
PALABRAS_POR_SEG = 2.4  # ritmo de lectura estimado en modo silencioso (sin voz)
PAUSA = 0.8             # build.py agrega 0.8 s a cada escena
INICIO_VOZ = 0.3        # build.py retrasa cada voz 0.3 s dentro de su escena


class Bloqueo(Exception):
    """La pieza no puede exportarse: falta un recurso o hay mezcla de marcas."""


# ---------- marca y validación ----------
def cargar_marca(marca_id):
    ruta = os.path.join(AQUI, "marcas", f"{marca_id}.json")
    if not os.path.exists(ruta):
        raise Bloqueo(f"marca '{marca_id}' no registrada")
    return json.load(open(ruta))


def textos_de(pieza):
    out = [pieza.get("tema", ""), json.dumps(pieza.get("portada", {}), ensure_ascii=False),
           json.dumps(pieza.get("carrusel", {}), ensure_ascii=False)]
    for sc in pieza["escenas"]:
        out.append(sc["voz"])
        out += [str(o.get("texto", "")) + json.dumps(o.get("items", ""), ensure_ascii=False) for o in sc["elementos"]]
    return "\n".join(out)


def recursos_de(pieza):
    return [o["src"] for sc in pieza["escenas"] for o in sc["elementos"] if o.get("src") and o["src"] != "auto"]


def validar(pieza):
    """Devuelve (marca, lista de avisos). Lanza Bloqueo si no se puede exportar."""
    if not pieza.get("marca"):
        raise Bloqueo("la pieza no declara marca (es obligatoria)")
    marca = cargar_marca(pieza["marca"])
    if marca.get("estado") != "activa":
        raise Bloqueo(f"marca '{marca['id']}' sin identidad completa: {marca.get('nota', '')}")
    for campo in ("encabezado", "pie", "cierre_obligatorio", "logo"):
        if not marca.get(campo):
            raise Bloqueo(f"marca '{marca['id']}' sin {campo}")
    if not os.path.exists(os.path.join(NEWS, marca["logo"])):
        raise Bloqueo(f"falta el logo {marca['logo']}")
    if marca["motor"].get("requiere_tema") and "data.tema" not in open(os.path.join(HISTORIA, "motor.html")).read():
        raise Bloqueo("el motor aún no admite temas por marca: aplicar parches/motor-tema.patch en una rama autorizada")
    texto = textos_de(pieza)
    for ajeno in marca.get("marcadores_ajenos", []):
        if re.search(r"(?<!\w)" + re.escape(ajeno) + r"(?!\w)", texto, re.IGNORECASE):
            raise Bloqueo(f"mezcla de marcas: aparece '{ajeno}' en una pieza de {marca['nombre']}")
    for src in recursos_de(pieza):
        rel = os.path.relpath(os.path.abspath(os.path.join(HISTORIA, src)), NEWS) if not src.startswith("/") else os.path.relpath(src, NEWS)
        if not any(rel.startswith(r) for r in marca["raices_de_recursos"]):
            raise Bloqueo(f"recurso fuera de la marca: {src}")
        if not os.path.exists(os.path.join(NEWS, rel)):
            raise Bloqueo(f"falta el recurso {src}")
    for c in pieza.get("calculos", []):
        if c["a"] * c["b"] != c["resultado"]:
            raise Bloqueo(f"cálculo incorrecto: {c['texto']} ≠ {c['resultado']}")
    avisos = []
    if pieza.get("guion_original"):
        unido = " ".join(sc["voz"] for sc in pieza["escenas"])
        if unido != pieza["guion_original"]:
            raise Bloqueo("el guion de las escenas no coincide con el guion editorial original")
    return marca, avisos


def con_cierre(pieza, marca):
    """Agrega el cierre obligatorio de la marca a la última escena (voz y pantalla), una sola vez."""
    p = json.loads(json.dumps(pieza))
    ult = p["escenas"][-1]
    if marca["cierre_obligatorio"] not in ult["voz"]:
        ult["voz"] = ult["voz"].rstrip() + " " + marca["cierre_obligatorio"]
        ult["elementos"].append({"tipo": "texto", "texto": marca["cierre_obligatorio"], "y": 1500, "size": 52,
                                 "color": "muted", "at": 3.5})
    return p


def datos_motor(pieza, marca):
    """JSON para historia/motor.html. Con el parche multimarca, el motor lee "pie" y "tema"."""
    d = {"marca": marca["encabezado"], "pie": marca["pie"], "escenas": pieza["escenas"]}
    if marca["motor"].get("tema"):
        d["tema"] = marca["motor"]["tema"]
    return d


def datos_carrusel(pieza, marca):
    car = dict(pieza["carrusel"])
    if marca.get("carrusel", {}).get("textos"):
        car["marca"] = marca["carrusel"]["textos"]
    return car


# ---------- audio (modo silencioso) y tiempos ----------
def duracion_estimada(texto):
    return round(max(2.0, len(texto.split()) / PALABRAS_POR_SEG), 2)


def escribir_silencio(ruta, seg, sr=48000):
    with wave.open(ruta, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes(b"\x00\x00" * int(seg * sr))


def duracion_wav(ruta):
    with wave.open(ruta) as w:
        return w.getnframes() / w.getframerate()


def tiempos(pieza, trabajo):
    """Replica el cálculo de build.py: escena = voz + 0.8 s."""
    t, out = 0.0, []
    for i, _ in enumerate(pieza["escenas"]):
        L = round(duracion_wav(os.path.join(trabajo, f"voz_{i+1}.wav")) + PAUSA, 2)
        out.append((round(t, 2), round(t + L, 2))); t += L
    return out


# ---------- subtítulos ----------
def _partir(palabras, n):
    """Divide la lista de palabras en n grupos de largo parecido (en caracteres)."""
    total = len(" ".join(palabras)); grupos, actual, acum = [], [], 0
    for w in palabras:
        if actual and len(grupos) < n - 1 and acum + len(w) / 2 > total * (len(grupos) + 1) / n:
            grupos.append(actual); actual = []
        actual.append(w); acum += len(w) + 1
    grupos.append(actual)
    return grupos


def _dos_lineas(palabras, ancho):
    if len(" ".join(palabras)) <= ancho: return " ".join(palabras)
    l1, l2 = _partir(palabras, 2)
    a, b = " ".join(l1), " ".join(l2)
    return a + "\n" + b if len(a) <= ancho and len(b) <= ancho else None


def trozos(texto, ancho=42):
    """Subtítulos de 1 o 2 líneas (máx. `ancho` caracteres), con tarjetas de largo parejo: sin restos sueltos."""
    palabras = texto.split()
    n = -(-len(texto) // (2 * ancho - 6))
    while True:
        tarjetas = [_dos_lineas(g, ancho) for g in _partir(palabras, n)]
        if all(tarjetas): return tarjetas
        n += 1


def ts(s):
    ms = int(round(s * 1000)); h, ms = divmod(ms, 3600000); m, ms = divmod(ms, 60000); sec, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{sec:02d},{ms:03d}"


def srt(pieza, tms):
    n, filas = 1, []
    for sc, (a, b) in zip(pieza["escenas"], tms):
        ini, fin = a + INICIO_VOZ, b - PAUSA + INICIO_VOZ
        partes = trozos(sc["voz"]); total = sum(len(x) for x in partes); t = ini
        for x in partes:
            d = (fin - ini) * len(x) / total
            filas.append(f"{n}\n{ts(t)} --> {ts(min(t + d, b))}\n{x}\n"); n += 1; t += d
    return "\n".join(filas)


# ---------- portada y miniatura ----------
PORTADA_JS = r"""
const { chromium } = require("playwright"); const fs = require("fs");
(async () => { const [html, out, w, h] = process.argv.slice(2); const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: +w, height: +h } }); await p.setContent(fs.readFileSync(html, "utf8"), { waitUntil: "load" });
  await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: out, type: "jpeg", quality: 92 }); await b.close(); })();
"""


def html_portada(pieza, marca, w, h):
    c = marca["colores"]; logo = open(os.path.join(NEWS, marca["logo"])).read()
    vertical = h > w
    fs = 150 if vertical else 104
    obj = f"""<svg viewBox="0 0 260 230" class="obj"><rect x="20" y="30" width="170" height="160" rx="18" fill="{c['crema']}" stroke="{c['espresso']}" stroke-width="8"/>
      <rect x="20" y="30" width="170" height="44" rx="18" fill="{c['canela']}" stroke="{c['espresso']}" stroke-width="8"/>
      <g fill="{c['espresso']}" opacity=".85">{''.join(f'<rect x="{42+i%4*36}" y="{92+i//4*30}" width="22" height="16" rx="4"/>' for i in range(12))}</g>
      <g stroke="{c['espresso']}" stroke-width="6"><ellipse cx="205" cy="200" rx="46" ry="16" fill="#E2B33C"/><ellipse cx="205" cy="184" rx="46" ry="16" fill="#E2B33C"/><ellipse cx="205" cy="168" rx="46" ry="16" fill="#F0C75A"/></g></svg>"""
    return f"""<!doctype html><meta charset="utf-8"><style>
    body{{margin:0;width:{w}px;height:{h}px;background:{c['espresso']};font-family:Inter,sans-serif;overflow:hidden;position:relative}}
    .glow{{position:absolute;right:-20%;top:-15%;width:80%;height:70%;background:radial-gradient({c['canela']}55,transparent 65%)}}
    .marca{{position:absolute;left:{int(w*.06)}px;top:{int(h*.05)}px;display:flex;align-items:center;gap:18px;color:{c['crema']};font-weight:800;font-size:{40 if vertical else 30}px;letter-spacing:2px}}
    .marca svg{{width:{90 if vertical else 64}px;height:{90 if vertical else 64}px;background:{c['crema']};border-radius:22px;padding:6px}}
    h1{{position:absolute;left:{int(w*.06)}px;{'top:'+str(int(h*.17))+'px;right:'+str(int(w*.06))+'px' if vertical else 'top:'+str(int(h*.2))+'px;width:'+str(int(w*.56))+'px'};margin:0;color:{c['crema']};font-weight:800;font-size:{fs}px;line-height:1.02;letter-spacing:-2px}}
    .tag{{position:absolute;left:{int(w*.06)}px;bottom:{int(h*.06)}px;background:{c['canela']};color:{c['espresso']};font-weight:800;font-size:{44 if vertical else 32}px;padding:14px 26px;border-radius:999px}}
    .obj{{position:absolute;{'left:50%;transform:translateX(-50%);bottom:'+str(int(h*.14))+'px;width:'+str(int(w*.7))+'px' if vertical else 'right:'+str(int(w*.04))+'px;top:'+str(int(h*.17))+'px;width:'+str(int(w*.36))+'px'}}}
    .pie{{position:absolute;right:{int(w*.06)}px;bottom:{int(h*.06)+12}px;color:{c['crema']};opacity:.8;font-weight:600;font-size:{36 if vertical else 26}px}}
    </style><div class="glow"></div><div class="marca">{logo}<span>{marca['encabezado']}</span></div>
    <h1>{pieza['portada']['titular']}</h1>{obj}<div class="tag">{pieza['portada']['etiqueta']}</div><div class="pie">{marca['pie']}</div>"""


def render_imagen(html, salida, w, h, trabajo):
    js = os.path.join(trabajo, "_portada.js"); open(js, "w").write(PORTADA_JS)
    hp = os.path.join(trabajo, f"_{os.path.basename(salida)}.html"); open(hp, "w").write(html)
    subprocess.run(["node", js, hp, salida, str(w), str(h)], check=True, cwd=trabajo)


# ---------- verificación ----------
def probe(ruta):
    out = subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,width,height,r_frame_rate,sample_rate:format=duration",
                                   "-of", "json", ruta])
    return json.loads(out)


def medidas_jpg(ruta):
    from PIL import Image
    with Image.open(ruta) as im:
        return im.size


# ---------- producción ----------
def producir(ruta_pieza, salida=None):
    t0 = time.time()
    pieza = json.load(open(ruta_pieza))
    marca, avisos = validar(pieza)
    pieza = con_cierre(pieza, marca)
    salida = os.path.abspath(salida or os.path.join(AQUI, "salida", pieza["id"]))
    trabajo = os.path.join(salida, "_trabajo"); shutil.rmtree(salida, ignore_errors=True); os.makedirs(trabajo)
    limitaciones = []
    # 1) audio: voz autorizada si existe en la carpeta de la pieza; si no, modo silencioso
    voces = pieza.get("voces")
    for i, sc in enumerate(pieza["escenas"]):
        destino = os.path.join(trabajo, f"voz_{i+1}.wav")
        if voces and os.path.exists(voces[i]):
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", voces[i], "-ar", "48000", "-ac", "1", destino], check=True)
        else:
            escribir_silencio(destino, duracion_estimada(sc["voz"]))
    if not voces:
        limitaciones.append("Muestra silenciosa: sin voz autorizada (Speko consume créditos). Tiempos y SRT estimados a "
                            f"{PALABRAS_POR_SEG} palabras/s; al grabar la voz real se recalculan solos.")
    # 2) escenas -> motor existente (build.py y motor.html del repo, sin modificar)
    escenas = datos_motor(pieza, marca)
    json.dump(escenas, open(os.path.join(trabajo, "escenas.json"), "w"), ensure_ascii=False, indent=1)
    subprocess.run([sys.executable, os.path.join(HISTORIA, "build.py"), trabajo], check=True)
    final = os.path.join(salida, f"{pieza['id']}_1080x1920.mp4"); shutil.move(os.path.join(trabajo, "final.mp4"), final)
    # 3) subtítulos
    tms = tiempos(pieza, trabajo)
    open(os.path.join(salida, f"{pieza['id']}.srt"), "w").write(srt(pieza, tms))
    # 4) portada vertical y miniatura
    pv = os.path.join(salida, f"{pieza['id']}_portada_1080x1920.jpg"); mi = os.path.join(salida, f"{pieza['id']}_miniatura_1280x720.jpg")
    render_imagen(html_portada(pieza, marca, 1080, 1920), pv, 1080, 1920, trabajo)
    render_imagen(html_portada(pieza, marca, 1280, 720), mi, 1280, 720, trabajo)
    # 5) carrusel con el script existente
    car = pieza.get("carrusel")
    if car:
        env = dict(os.environ, FONT=marca["carrusel"]["fuente"])
        subprocess.run([sys.executable, os.path.join(NEWS, marca["carrusel"]["script"]), os.path.join(salida, "carrusel"),
                        json.dumps(datos_carrusel(pieza, marca), ensure_ascii=False)], check=True, env=env)
        limitaciones.append("El carrusel usa Inter Bold (la fuente de marca del script, font/bg.ttf, no está en el repositorio): todos los pesos salen en negrita.")
    # 6) informe
    pr = probe(final); v = next(s for s in pr["streams"] if s["codec_type"] == "video")
    informe = {
        "pieza": pieza["id"], "marca": marca["id"], "motor": "newsletter/estudio/historia",
        "commit_repo": subprocess.run(["git", "-C", REPO, "rev-parse", "--short", "HEAD"], capture_output=True, text=True).stdout.strip(),
        "video": {"archivo": os.path.basename(final), "ancho": v["width"], "alto": v["height"], "fps": v["r_frame_rate"],
                  "duracion_s": round(float(pr["format"]["duration"]), 2), "kb": os.path.getsize(final) // 1024},
        "escenas": [{"n": i + 1, "inicio": a, "fin": b} for i, (a, b) in enumerate(tms)],
        "portada": medidas_jpg(pv), "miniatura": medidas_jpg(mi),
        "carrusel": sorted(os.listdir(os.path.join(salida, "carrusel"))) if car else [],
        "calculos_verificados": [c["texto"] + f" = {c['resultado']:,}" for c in pieza.get("calculos", [])],
        "cierre_obligatorio": marca["cierre_obligatorio"], "avisos": avisos, "limitaciones": limitaciones,
        "costo_incremental": "0 MXN (sin llamadas de pago)", "segundos_de_maquina": round(time.time() - t0, 1),
    }
    json.dump(informe, open(os.path.join(salida, "informe.json"), "w"), ensure_ascii=False, indent=1)
    shutil.rmtree(os.path.join(trabajo, "fr"), ignore_errors=True)
    return informe


# =====================  v0.2 · Citarivo Cine (motion graphics)  =====================
CINE = os.path.join(AQUI, "cine", "cine.html")

POSTER_JS = r"""
const { chromium } = require("playwright"); const fs = require("fs");
(async () => { const [motor, datos, out, w, h] = process.argv.slice(2); const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: +w, height: +h } });
  await p.addInitScript((d) => { window.DATA = d; }, JSON.parse(fs.readFileSync(datos, "utf8")));
  await p.goto("file://" + motor, { waitUntil: "networkidle" }); await p.waitForFunction("window.done", null, { timeout: 60000 });
  await p.screenshot({ path: out, type: "jpeg", quality: 92 }); await b.close(); })();
"""


def con_estilo(marca, estilo):
    """Copia de la marca con el estilo visual pedido (p. ej. "futurista") encima de sus roles y tipografía. Sin estilo, la marca tal cual."""
    if estilo is None:  # sin estilo en el reel: el estilo por defecto de la marca (Lana con Café: "futurista" desde el 19/12/2026)
        estilo = marca.get("v02", {}).get("estilo_defecto")
    if not estilo or estilo == "clasico":
        return marca
    est = marca["v02"].get("estilos", {}).get(estilo)
    if not est:
        raise Bloqueo(f"estilo desconocido para {marca['id']}: {estilo}")
    m = json.loads(json.dumps(marca)); v = m["v02"]
    v["roles"] = dict(v["roles"], **est["roles"]); v["rolesOscuro"] = dict(v["rolesOscuro"], **est["rolesOscuro"])
    v["tipografia"] = dict(v["tipografia"], **est["tipografia"]); v["estilo"] = estilo
    if est.get("logo"):  # el estilo puede traer su propio logo (Lana con Café futurista: taza en línea aprobada el 24/12/2026)
        m["logo"] = est["logo"]
    return m


def datos_marca_v2(marca):
    v = marca["v02"]
    return {"nombre": marca["nombre"], "encabezado": marca["encabezado"], "pie": marca["pie"], "cierre": marca["cierre_obligatorio"],
            "roles": v["roles"], "rolesOscuro": v["rolesOscuro"], "tipografia": v["tipografia"], "estilo": v.get("estilo"),
            "logoSvg": open(os.path.join(NEWS, marca["logo"])).read()}


def render_poster(datos, salida, w, h, trabajo):
    js = os.path.join(trabajo, "_poster.js"); open(js, "w").write(POSTER_JS)
    dj = os.path.join(trabajo, f"_{os.path.basename(salida)}.json"); json.dump(dict(datos, w=w, h=h), open(dj, "w"), ensure_ascii=False)
    subprocess.run(["node", js, CINE, dj, salida, str(w), str(h)], check=True, cwd=trabajo)


def hoja_comparativa(v01, v02, tiempos_esc, salida, etiqueta="v0.3"):
    """Cuadros del mismo segundo (mitad de cada escena) en v0.1 (arriba) y la versión nueva (abajo)."""
    from PIL import Image, ImageDraw, ImageFont
    marcas = [round((a + b) / 2, 2) for a, b in tiempos_esc]
    fw, fh = 270, 480
    hoja = Image.new("RGB", (fw * len(marcas) + 20, fh * 2 + 120), (24, 16, 12)); d = ImageDraw.Draw(hoja)
    f = ImageFont.truetype("/usr/share/fonts/opentype/inter/Inter-Bold.otf", 26)
    for fila, (video, nombre) in enumerate([(v01, "v0.1"), (v02, etiqueta)]):
        d.text((12, 12 + fila * (fh + 50)), nombre, font=f, fill=(242, 166, 90))
        for j, t in enumerate(marcas):
            png = subprocess.check_output(["ffmpeg", "-v", "error", "-ss", str(t), "-i", video, "-frames:v", "1", "-vf", f"scale={fw}:{fh}", "-f", "image2pipe", "-vcodec", "png", "-"])
            import io
            hoja.paste(Image.open(io.BytesIO(png)), (10 + j * fw, 50 + fila * (fh + 50)))
            d.text((16 + j * fw, 50 + fila * (fh + 50) + fh - 34), f"{t:.1f} s", font=f, fill=(255, 255, 255))
    hoja.save(salida, quality=90)
    return marcas


VERSION_CINE = "0.4"  # versión del lenguaje visual del motor Cine (v0.2 queda en su rama de git)


def zona_segura(marca):
    v = marca["v02"]
    return v.get("zona_segura_v04", v["zona_segura"]) if VERSION_CINE >= "0.4" else v["zona_segura"]


def producir_v2(ruta_pieza, salida=None, preset=None, referencia_v01=None):
    import director
    tag = "v" + VERSION_CINE.replace(".", "")
    t0 = time.time()
    pieza = json.load(open(ruta_pieza))
    marca, avisos = validar(pieza)
    if not marca.get("v02"):
        raise Bloqueo(f"marca '{marca['id']}' sin configuración visual v0.2")
    pieza = con_cierre(pieza, marca)
    plan = (director.dirigir_v04 if VERSION_CINE >= "0.4" else director.dirigir)(pieza, marca, trozos, preset)
    salida = os.path.abspath(salida or os.path.join(AQUI, "salida", pieza["id"] + "_" + tag))
    trabajo = os.path.join(salida, "_trabajo"); shutil.rmtree(salida, ignore_errors=True); os.makedirs(trabajo)
    # voz autorizada: voces/<id>/voz_N.wav (una por escena); si falta alguna, todo el video queda en modo silencioso
    dv = os.path.join(AQUI, "voces", pieza["id"]); con_voz = all(os.path.exists(os.path.join(dv, f"voz_{i+1}.wav")) for i in range(len(pieza["escenas"])))
    for i, sc in enumerate(pieza["escenas"]):
        destino = os.path.join(trabajo, f"voz_{i+1}.wav")
        if con_voz:
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", os.path.join(dv, f"voz_{i+1}.wav"), "-ar", "48000", "-ac", "1", destino], check=True)
        else:
            escribir_silencio(destino, duracion_estimada(sc["voz"]))
    datos = {"marca": datos_marca_v2(marca), "preset": plan["preset"], "seguro": zona_segura(marca), "escenas": plan["escenas"]}
    json.dump(datos, open(os.path.join(trabajo, "escenas.json"), "w"), ensure_ascii=False, indent=1)
    t_render = time.time()
    subprocess.run([sys.executable, os.path.join(HISTORIA, "build.py"), trabajo], check=True, env=dict(os.environ, MOTOR=CINE))
    t_render = round(time.time() - t_render, 1)
    final = os.path.join(salida, f"{pieza['id']}_{tag}_1080x1920.mp4"); shutil.move(os.path.join(trabajo, "final.mp4"), final)
    tms = tiempos(pieza, trabajo)
    open(os.path.join(salida, f"{pieza['id']}_{tag}.srt"), "w").write(srt(pieza, tms))
    pv = os.path.join(salida, f"{pieza['id']}_{tag}_portada_1080x1920.jpg"); mi = os.path.join(salida, f"{pieza['id']}_{tag}_miniatura_1280x720.jpg")
    pos = {"marca": datos["marca"], "preset": director.resolver("financial-documentary", marca["v02"]["roles"]),
           "poster": {"titular": pieza["portada"]["titular"], "etiqueta": pieza["portada"]["etiqueta"], "enfasis": ["emergencias"],
                      "foto": "file://" + os.path.join(NEWS, marca["v02"]["fotos"]["apertura"]), "credito": marca["v02"]["fotos"]["credito"]}}
    if VERSION_CINE >= "0.4":  # portada v0.4: estructura isométrica de la propia pieza, sin foto
        iso = next((c for e in plan["escenas"] for c in e["comp"] if c.get("tipo") == "iso" and e.get("intencion") == "comparacion"), None)
        if iso:
            pos["poster"].pop("foto"); pos["poster"].pop("credito")
            pos["poster"]["iso"] = {k: iso[k] for k in ("cajas", "yaw", "elev", "modo") if k in iso}
    render_poster(pos, pv, 1080, 1920, trabajo); render_poster(pos, mi, 1280, 720, trabajo)
    hoja = None
    if referencia_v01 and os.path.exists(referencia_v01):
        hoja = os.path.join(salida, f"hoja_comparativa_v01_{tag}.jpg"); hoja_comparativa(referencia_v01, final, tms, hoja, "v" + VERSION_CINE)
    pr = probe(final); v = next(x for x in pr["streams"] if x["codec_type"] == "video")
    informe = {
        "pieza": pieza["id"], "version": VERSION_CINE, "escenas_preset": [e.get("escena_preset") or e.get("intencion") for e in plan["escenas"]], "marca": marca["id"], "preset": plan["preset_id"], "composiciones": plan["plan"],
        "motor": "cine/cine.html (Citarivo) grabado con historia/build.py (MOTOR=…)",
        "video": {"archivo": os.path.basename(final), "ancho": v["width"], "alto": v["height"], "fps": v["r_frame_rate"],
                  "duracion_s": round(float(pr["format"]["duration"]), 2), "kb": os.path.getsize(final) // 1024},
        "escenas": [{"n": i + 1, "composicion": c, "inicio": a, "fin": b} for i, (c, (a, b)) in enumerate(zip(plan["plan"], tms))],
        "portada": medidas_jpg(pv), "miniatura": medidas_jpg(mi), "hoja_comparativa": os.path.basename(hoja) if hoja else None,
        "calculos_verificados": [c["texto"] + f" = {c['resultado']:,}" for c in pieza.get("calculos", [])],
        "voz": json.load(open(os.path.join(dv, "REGISTRO.json"))) if con_voz and os.path.exists(os.path.join(dv, "REGISTRO.json")) else None,
        "limitaciones": ["Sin música (solo voz)."] if con_voz else ["Muestra silenciosa: la sincronización con voz real sigue pendiente (voz no autorizada; Speko consume créditos). "
                         f"Tiempos estimados a {PALABRAS_POR_SEG} palabras/s."],
        "segundos_render_video": t_render, "segundos_totales": round(time.time() - t0, 1),
        "costo_incremental": (f"{json.load(open(os.path.join(dv, 'REGISTRO.json')))['costo_usd']} USD de voz en {json.load(open(os.path.join(dv, 'REGISTRO.json'))).get('proveedor', 'Speko')} (pagado una vez al generar las voces; volver a renderizar no cuesta)"
                              if con_voz and os.path.exists(os.path.join(dv, "REGISTRO.json")) else "0 MXN (sin llamadas de pago)"),
    }
    json.dump(informe, open(os.path.join(salida, "informe.json"), "w"), ensure_ascii=False, indent=1)
    shutil.rmtree(os.path.join(trabajo, "fr"), ignore_errors=True)
    return informe


# ---------- Citarivo Motion v0.4: demos declarativas (JSON → video) ----------
def componentes_disponibles():
    """Componentes que el runtime sabe dibujar (leídos del propio código JS: una sola fuente de verdad)."""
    import re
    txt = open(os.path.join(os.path.dirname(CINE), "runtime.js")).read() + open(os.path.join(os.path.dirname(CINE), "motion.js")).read()
    return set(re.findall(r"\bC\.(\w+)\s*=", txt))


TRANSICIONES = {"cortina", "deslizar", "zoom", "luz", "iris", "empuje", "enfoque", "mascara", "escala", "apple", "taza", "corte", "cafe", None}
HEX = __import__("re").compile(r"#[0-9a-fA-F]{3,8}\b")


def validar_demo(demo):
    """Control de errores antes de grabar: marca activa, componentes y transiciones existentes, sin colores sueltos,
    duración 12–15 s, cajas dentro del ancho seguro y aviso editorial presente."""
    marca = cargar_marca(demo.get("marca") or "")
    if marca.get("estado") != "activa":
        raise Bloqueo(f"marca '{marca['id']}' sin identidad completa")
    comps = componentes_disponibles(); seg = demo["seguro"]
    total = sum(sc["dur"] for sc in demo["escenas"])
    if not 12 <= total <= 15:
        raise Bloqueo(f"la demo dura {total:.1f} s (debe durar 12–15 s)")
    for i, sc in enumerate(demo["escenas"], 1):
        if sc.get("transicion") not in TRANSICIONES:
            raise Bloqueo(f"escena {i}: transición desconocida {sc.get('transicion')}")
        for c in sc["comp"]:
            if c["tipo"] not in comps:
                raise Bloqueo(f"escena {i}: componente desconocido {c['tipo']}")
            if "w" in c and "x" in c and c["tipo"] in ("texto", "titular", "kicker", "nota", "cifra3d", "cifra"):
                if c["x"] < seg["x0"] or c["x"] + c["w"] > seg["x1"] + 0:
                    raise Bloqueo(f"escena {i}: {c['tipo']} fuera del ancho seguro ({c['x']}–{c['x'] + c['w']})")
    if HEX.search(json.dumps(demo)):
        raise Bloqueo("la demo trae colores sueltos: usa roles de la marca")
    if marca["cierre_obligatorio"].rstrip(".") not in json.dumps(demo, ensure_ascii=False):
        raise Bloqueo(f"falta el aviso obligatorio: {marca['cierre_obligatorio']}")
    return marca


def datos_demo(demo):
    import director
    marca = validar_demo(demo)
    escenas = [dict(sc, voz="", elementos=[], subs=sc.get("subs", [])) for sc in demo["escenas"]]
    return {"marca": datos_marca_v2(marca), "preset": director.resolver(demo.get("preset", "financial-documentary"), marca["v02"]["roles"]),
            "seguro": demo["seguro"], "escenas": escenas}


def producir_demo(ruta, salida=None):
    t0 = time.time(); demo = json.load(open(ruta)); datos = datos_demo(demo)
    salida = os.path.abspath(salida or os.path.join(AQUI, "salida", demo["id"] + "_v04"))
    trabajo = os.path.join(salida, "_trabajo"); shutil.rmtree(salida, ignore_errors=True); os.makedirs(trabajo)
    for i, sc in enumerate(datos["escenas"]):
        escribir_silencio(os.path.join(trabajo, f"voz_{i+1}.wav"), sc["dur"] - PAUSA)
    json.dump(datos, open(os.path.join(trabajo, "escenas.json"), "w"), ensure_ascii=False, indent=1)
    tr = time.time()
    subprocess.run([sys.executable, os.path.join(HISTORIA, "build.py"), trabajo], check=True, env=dict(os.environ, MOTOR=CINE))
    tr = round(time.time() - tr, 1)
    final = os.path.join(salida, f"{demo['id']}_v04_1080x1920.mp4"); shutil.move(os.path.join(trabajo, "final.mp4"), final)
    tms, t = [], 0.0
    for sc in demo["escenas"]:
        tms.append((round(t, 2), round(t + sc["dur"], 2))); t += sc["dur"]
    open(os.path.join(salida, f"{demo['id']}_v04.srt"), "w").write(
        "".join(f"{i}\n{ts(a)} --> {ts(b)}\n[{sc['nombre']} · muestra silenciosa]\n\n" for i, (sc, (a, b)) in enumerate(zip(demo["escenas"], tms), 1)))
    pr = probe(final); v = next(x for x in pr["streams"] if x["codec_type"] == "video")
    inf = {"demo": demo["id"], "version": VERSION_CINE, "escenas": [{"n": i + 1, "nombre": sc["nombre"], "intencion": sc.get("intencion"), "inicio": a, "fin": b} for i, (sc, (a, b)) in enumerate(zip(demo["escenas"], tms))],
           "video": {"archivo": os.path.basename(final), "ancho": v["width"], "alto": v["height"], "fps": v["r_frame_rate"], "duracion_s": round(float(pr["format"]["duration"]), 2), "kb": os.path.getsize(final) // 1024},
           "segundos_render_video": tr, "segundos_totales": round(time.time() - t0, 1), "costo_incremental": "0 MXN (sin llamadas de pago)",
           "limitaciones": ["Muestra silenciosa: sin voz autorizada; el SRT solo marca las escenas."]}
    json.dump(inf, open(os.path.join(salida, "informe.json"), "w"), ensure_ascii=False, indent=1)
    shutil.rmtree(os.path.join(trabajo, "fr"), ignore_errors=True)
    return inf


# ---------- Reel diario (motor oficial de Lana con Café desde el 7/12/2026) ----------
# Un reel es JSON declarativo: cada escena trae su "voz" (lo que dice Daniela), su "intencion" (de cine/intenciones.json:
# fija look, cámara, atmósfera y transición) y su "comp" (componentes con "at" en segundos dentro de la escena).
# La duración de cada escena sale de su voz real (voz + 0.8 s). Sin voces → borrador silencioso (no se publica).
FUENTE_URL = __import__("re").compile(r"^https://")
# Formatos: el Reel vertical de todos los días y el video largo horizontal del domingo ("La semana en tu bolsillo", solo YouTube).
FORMATOS = {
    "vertical": {"w": 1080, "h": 1920, "escenas": (4, 9), "dur": (30, 90)},
    "largo": {"w": 1920, "h": 1080, "escenas": (6, 90), "dur": (480, 780),
              "seguro": {"x0": 120, "x1": 1800, "y0": 90, "y1": 1000}, "subtitulosY": 850, "subtitulosX": 410, "subtitulosW": 1100},
}


def formato_de(reel):
    f = reel.get("formato", "vertical")
    if f not in FORMATOS:
        raise Bloqueo(f"formato desconocido {f} (usa 'vertical' o 'largo')")
    return FORMATOS[f]


def validar_reel(reel, con_voz):
    import director
    marca = cargar_marca(reel.get("marca") or "")
    if marca.get("estado") != "activa":
        raise Bloqueo(f"marca '{marca['id']}' sin identidad completa")
    fmt = formato_de(reel); comps = componentes_disponibles(); seg = fmt.get("seguro") or zona_segura(marca)
    lo, hi = fmt["escenas"]
    if not lo <= len(reel["escenas"]) <= hi:
        raise Bloqueo(f"este formato lleva de {lo} a {hi} escenas")
    if reel.get("formato") == "largo":
        caps = [i for i, sc in enumerate(reel["escenas"]) if sc.get("capitulo")]
        if len(caps) < 3 or caps[0] != 0:
            raise Bloqueo("el video largo necesita al menos 3 capítulos ('capitulo' en la escena) y el primero en la escena 1")
    for i, sc in enumerate(reel["escenas"], 1):
        if sc.get("intencion") not in director.INTENCIONES or sc["intencion"].startswith("_"):
            raise Bloqueo(f"escena {i}: intención desconocida {sc.get('intencion')}")
        if not sc.get("voz", "").strip():
            raise Bloqueo(f"escena {i}: falta la voz")
        if not sc.get("comp"):
            raise Bloqueo(f"escena {i}: sin componentes")
        if sc.get("transicion", "x") not in TRANSICIONES and "transicion" in sc:
            raise Bloqueo(f"escena {i}: transición desconocida {sc.get('transicion')}")
        for c in sc["comp"]:
            if c.get("tipo") not in comps:
                raise Bloqueo(f"escena {i}: componente desconocido {c.get('tipo')}")
            if "w" in c and "x" in c and c["tipo"] in ("texto", "titular", "kicker", "nota", "cifra3d", "cifra"):
                if c["x"] < seg["x0"] or c["x"] + c["w"] > seg["x1"]:
                    raise Bloqueo(f"escena {i}: {c['tipo']} fuera del ancho seguro ({c['x']}–{c['x'] + c['w']})")
    if HEX.search(json.dumps(reel["escenas"])):
        raise Bloqueo("el reel trae colores sueltos: usa roles de la marca")
    texto = json.dumps(reel["escenas"], ensure_ascii=False)
    if marca["cierre_obligatorio"].rstrip(".") not in texto and not any(c["tipo"] == "firma" for c in reel["escenas"][-1]["comp"]):
        raise Bloqueo(f"falta el aviso obligatorio en la última escena: {marca['cierre_obligatorio']}")
    if __import__("re").search(r"\b(compra|compren|vende|vendan)\b", " ".join(sc["voz"].lower() for sc in reel["escenas"])):
        raise Bloqueo("la voz dice 'compra' o 'vende': prohibido (información, no asesoría)")
    if not reel.get("fuentes"):
        raise Bloqueo("sin fuentes: cada cifra necesita su fuente (campo 'fuentes')")
    for f in reel["fuentes"]:
        if not FUENTE_URL.match(f.get("url", "")) or not f.get("nombre") or not f.get("consultada"):
            raise Bloqueo(f"fuente incompleta (nombre, url https y fecha 'consultada'): {f}")
    return marca


def datos_reel(reel, marca):
    import director
    marca = con_estilo(marca, reel.get("estilo"))
    v = marca["v02"]; preset_id = reel.get("preset") or v["preset_defecto"]; fmt = formato_de(reel)
    seg = fmt.get("seguro") or zona_segura(marca)
    escenas = []
    for i, sc in enumerate(reel["escenas"]):
        ep = director.INTENCIONES[sc["intencion"]]
        e = {"voz": sc["voz"], "elementos": [], "comp": list(sc["comp"]), "tono": "oscuro" if ep["look"] in ("oscuro", "canela") else None,
             "atmosfera": sc.get("atmosfera", ep["atmosfera"]), "camara": sc.get("camara", ep["camara"]), "movimiento": sc.get("movimiento", ep["movimiento"]),
             "transicion": sc.get("transicion", ep["transicion"]) if i else None, "subs": trozos(sc.get("subtitulo", sc["voz"])),
             "intencion": sc["intencion"], "look": ep["look"], "protagonista": ep["protagonista"], "taza": sc.get("taza")}
        if ep.get("roles") and not v.get("estilo"):
            e["roles"] = ep["roles"]
        for f in reel.get("fuentes", []):  # la fuente se ve en pantalla en la escena donde aparece la cifra
            if f.get("escena") == i + 1 and f.get("texto"):
                e["comp"].append({"tipo": "nota", "texto": f["texto"], "x": seg["x0"] + 24, "y": f.get("y", seg["y1"] - 260), "at": f.get("at", 1.2), "size": 28, "capa": "frente"})
        escenas.append(e)
    d = {"marca": datos_marca_v2(marca), "preset": director.resolver(preset_id, v["roles"]), "seguro": seg, "escenas": escenas, "w": fmt["w"], "h": fmt["h"]}
    for k in ("subtitulosY", "subtitulosX", "subtitulosW"):
        if fmt.get(k):
            d[k] = fmt[k]
    if v.get("estilo") == "futurista":
        if reel.get("gancho"):
            d["gancho"] = reel["gancho"]
        d["sinIntro"] = reel.get("sin_intro", True)  # formato nuevo del 26/12/2026: sin logo al inicio
        import base64  # Cafecito (imagen hecha con IA, aprobada el 28/11/2026) va incrustada: el motor no lee archivos sueltos
        d["marca"]["cafecito"] = "data:image/png;base64," + base64.b64encode(open(os.path.join(NEWS, "site/assets/cafecito.png"), "rb").read()).decode()
    return d


def auditar_build(trabajo):
    """Determinismo, zona segura, textos tapados/encimados y errores de consola (tests/render_check.js)."""
    out = os.path.join(trabajo, "_auditoria.json")
    subprocess.run(["node", os.path.join(AQUI, "tests", "render_check.js"), os.path.join(trabajo, "_build.json"), CINE, out], check=True, capture_output=True)
    r = json.load(open(out))
    return {"deterministas": all(x["igual"] for x in r["determinismo"]), "cuadros_revisados": r["zona_segura"]["revisados"],
            "problemas": r["zona_segura"]["problemas"][:20], "n_problemas": len(r["zona_segura"]["problemas"]), "errores_consola": r["errores_consola"][:5]}


# ---------- estilo futurista: sonidos de edición (generados aquí con ffmpeg: sin derechos de terceros, $0) ----------
FUT_TRANS = ["apple", "corte", "cafe", "apple", "taza", "cafe"]  # mismo orden que FUTTR en cine/runtime.js
SFX = {  # cada sonido: cadena de filtros de ffmpeg (fuente + forma), mono 48 kHz
    "whoosh": "anoisesrc=d=0.7:c=pink:r=48000:a=0.6,highpass=f=250,lowpass=f=3800,afade=t=in:d=0.5:curve=exp,afade=t=out:st=0.5:d=0.2,volume=0.55",
    "clic": "sine=f=1900:d=0.035:r=48000,volume=0.45",
    "golpe": "sine=f=62:d=0.32:r=48000,afade=t=out:d=0.32:curve=exp,volume=1.1",
    "cafe": "anoisesrc=d=0.9:c=brown:r=48000:a=0.7,lowpass=f=650,tremolo=f=8:d=0.7,afade=t=in:d=0.35,afade=t=out:st=0.55:d=0.35,volume=0.8",
    "brillo": "sine=f=1318.5:d=0.7:r=48000,afade=t=out:st=0.02:d=0.68:curve=exp,volume=0.12",
    "nota1": "sine=f=659.25:d=1.0:r=48000,afade=t=out:st=0.02:d=0.98:curve=exp,volume=0.28,aecho=0.8:0.6:180:0.25",
    "nota2": "sine=f=987.77:d=1.1:r=48000,afade=t=out:st=0.02:d=1.08:curve=exp,volume=0.24,aecho=0.8:0.6:180:0.25",
}


def gancho_auto(voz, dur, inicio=1.2):
    """Frases gigantes del inicio a partir de la primera oración de la voz de la escena 1. Cada trozo cierra en una
    palabra con peso (5+ letras o una cifra); las palabras cortas se pegan a la siguiente. El tiempo de cada trozo sale
    de su posición en el texto (la voz habla a ritmo parejo). Sin oración corta al inicio, no hay gancho."""
    import re
    m = re.match(r"\s*[¿¡]?((?:[^.?!]|(?<=\d)\.(?=\d)){8,90}?)(?<!\d)[.?!](?!\d)", voz)
    if not m or dur <= 0:
        return None
    pal = m.group(1).split()
    if len(pal) < 3:
        return None
    trozos, cur = [], []
    for w in pal:
        cur.append(w)
        if len(w.strip(",;:")) >= 5 or any(c.isdigit() for c in w):
            trozos.append(cur); cur = []
    if cur:
        trozos[-1:] = [trozos[-1] + cur] if trozos else [cur]
    if len(trozos) > 1 and len(" ".join(trozos[-1])) < 7:  # que no quede un trozo corto al final
        trozos[-2:] = [trozos[-2] + trozos[-1]]
    while len(trozos) > 5:  # máximo 5: se juntan los dos vecinos más cortos
        k = min(range(len(trozos) - 1), key=lambda i: len(" ".join(trozos[i] + trozos[i + 1])))
        trozos[k:k + 2] = [trozos[k] + trozos[k + 1]]
    cps = dur / max(1, len(voz)); ini = voz.find(m.group(1)); items, n = [], 0
    for t in trozos:
        items.append({"texto": " ".join(t).strip(",;:"), "at": round(max(inicio, (ini + len(" ".join(pal[:n])) + (1 if n else 0)) * cps), 2)}); n += len(t)
    for x, y in zip(items, items[1:]):  # al menos 0.45 s por trozo
        y["at"] = max(y["at"], round(x["at"] + 0.45, 2))
    fin = round(max(items[-1]["at"] + 0.7, (ini + len(m.group(1))) * cps + 0.25), 2)
    return {"items": items, "fin": fin} if fin < 6.5 else None


def eventos_sonido(reel, build):
    """Lista (segundo, sonido): sello sonoro al abrir y al cerrar, golpes del gancho y un sonido por transición."""
    g = (reel.get("gancho") or {}).get("items", [])
    vuelo = ((reel["gancho"].get("fin") or g[-1]["at"] + 1.0) - 0.1) if g else 0.62  # la taza vuela al sello
    ev = [(0.12, "nota1"), (0.28, "nota2"), (vuelo, "whoosh")]
    for it in g:
        ev += [(it["at"], "golpe"), (it["at"], "clic")]
    esc = build["escenas"]
    for i in range(1, len(esc)):
        T = esc[i]["t"][0]; tr = FUT_TRANS[(i - 1) % len(FUT_TRANS)]
        ev += {"apple": [(T - 0.5, "whoosh")], "corte": [(T, "clic"), (T, "golpe")], "cafe": [(T - 0.45, "cafe")],
               "taza": [(T - 0.45, "whoosh"), (T - 0.1, "brillo")]}[tr]
    firma = next((c for c in reel["escenas"][-1]["comp"] if c.get("tipo") == "firma"), None)
    if firma:
        t = esc[-1]["t"][0] + 0.3 + firma.get("at", 0); ev += [(t, "nota1"), (t + 0.16, "nota2")]
    return [(max(0.0, round(t, 3)), n) for t, n in ev]


def mezclar_sonidos(final, eventos):
    """Agrega los sonidos de edición a la pista del video (el video no se vuelve a codificar)."""
    partes = [f"{SFX[n]},adelay={int(t * 1000)}:all=1[s{k}]" for k, (t, n) in enumerate(eventos)]
    fc = ";".join(partes) + ";[0:a]aformat=sample_rates=48000[v];[v]" + "".join(f"[s{k}]" for k in range(len(eventos))) + f"amix=inputs={len(eventos) + 1}:normalize=0:duration=first[a]"
    tmp = final + ".sfx.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", final, "-filter_complex", fc, "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", tmp], check=True)
    os.replace(tmp, final)


def producir_reel(ruta, salida=None, voces=None, musica=None, musica_inicio="6"):
    t0 = time.time(); reel = json.load(open(ruta))
    n = len(reel["escenas"])
    voces = voces or os.path.join(AQUI, "voces", reel["id"])
    con_voz = all(os.path.exists(os.path.join(voces, f"voz_{i+1}.wav")) for i in range(n))
    marca = validar_reel(reel, con_voz)
    datos = datos_reel(reel, marca)
    if datos["marca"].get("estilo") == "futurista" and not datos.get("gancho") and con_voz:
        dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", os.path.join(voces, "voz_1.wav")], capture_output=True, text=True).stdout or 0)
        g = gancho_auto(reel["escenas"][0]["voz"], dur, 0.05 if reel.get("sin_intro", True) else 1.2)  # sin intro: la cifra sale desde el primer instante
        if g:
            datos["gancho"] = g
    salida = os.path.abspath(salida or os.path.join(AQUI, "salida", reel["id"]))
    trabajo = os.path.join(salida, "_trabajo"); shutil.rmtree(salida, ignore_errors=True); os.makedirs(trabajo)
    for i, sc in enumerate(reel["escenas"]):
        destino = os.path.join(trabajo, f"voz_{i+1}.wav")
        if con_voz:
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", os.path.join(voces, f"voz_{i+1}.wav"), "-ar", "48000", "-ac", "1", destino], check=True)
        else:
            escribir_silencio(destino, duracion_estimada(sc["voz"]))
    json.dump(datos, open(os.path.join(trabajo, "escenas.json"), "w"), ensure_ascii=False, indent=1)
    tr = time.time()
    cmd = [sys.executable, os.path.join(HISTORIA, "build.py"), trabajo] + ([musica, str(musica_inicio)] if musica else [])
    subprocess.run(cmd, check=True, env=dict(os.environ, MOTOR=CINE))
    tr = round(time.time() - tr, 1)
    final = os.path.join(salida, f"{reel['id']}_{formato_de(reel)['w']}x{formato_de(reel)['h']}.mp4"); shutil.move(os.path.join(trabajo, "final.mp4"), final)
    tms = tiempos(reel, trabajo)
    if datos["marca"].get("estilo") == "futurista" and con_voz:
        mezclar_sonidos(final, eventos_sonido(dict(reel, gancho=datos.get("gancho")), json.load(open(os.path.join(trabajo, "_build.json")))))
    open(os.path.join(salida, f"{reel['id']}.srt"), "w").write(srt(reel, tms))
    port = reel.get("portada") or {}
    pos = {"marca": datos["marca"], "preset": datos["preset"],
           "poster": {"titular": port.get("titular") or reel["escenas"][0]["voz"], "etiqueta": port.get("etiqueta", ""), "enfasis": port.get("enfasis", [])}}
    iso = next((c for e in reel["escenas"] for c in e["comp"] if c.get("tipo") == "iso"), None)
    if iso:
        pos["poster"]["iso"] = {k: iso[k] for k in ("cajas", "yaw", "elev", "modo") if k in iso}
    fmt = formato_de(reel); largo = reel.get("formato") == "largo"
    mi = os.path.join(salida, f"{reel['id']}_miniatura_1280x720.jpg"); render_poster(pos, mi, 1280, 720, trabajo)
    pv = None
    if not largo:
        pv = os.path.join(salida, f"{reel['id']}_portada_1080x1920.jpg"); render_poster(pos, pv, 1080, 1920, trabajo)
        if reel.get("portada_al_inicio", False):  # desde el 26/12/2026 la portada va solo como miniatura, no como primer cuadro
            portada_al_inicio(final, pv)
    audit = auditar_build(trabajo)
    hoja = os.path.join(salida, f"{reel['id']}_hoja_cuadros.jpg")  # un cuadro a la mitad de cada escena, para revisar de un vistazo
    for k, (x, y) in enumerate(tms):
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{(x + y) / 2:.2f}", "-i", final, "-frames:v", "1", "-vf", "scale=384:216" if largo else "scale=360:640", os.path.join(trabajo, f"_h{k:02d}.jpg")], check=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", os.path.join(trabajo, "_h%02d.jpg"), "-vf", f"tile={min(len(tms), 6 if largo else 5)}x{(len(tms) + (5 if largo else 4)) // (6 if largo else 5)}:padding=6", "-frames:v", "1", hoja], check=True)
    pr = probe(final); v = next(x for x in pr["streams"] if x["codec_type"] == "video")
    a = next((x for x in pr["streams"] if x["codec_type"] == "audio"), {})
    vol = subprocess.run(["ffmpeg", "-i", final, "-af", "volumedetect", "-f", "null", "-"], capture_output=True, text=True).stderr
    maxv = float((__import__("re").search(r"max_volume: (-?[\d.]+) dB", vol) or [0, "0"])[1])
    dur = round(float(pr["format"]["duration"]), 2)
    bloqueos = []
    if not con_voz: bloqueos.append("sin voz: borrador silencioso, no se manda a aprobación")
    if audit["n_problemas"] or audit["errores_consola"] or not audit["deterministas"]: bloqueos.append("la auditoría encontró problemas (ver 'auditoria')")
    if a.get("sample_rate") != "48000": bloqueos.append(f"audio a {a.get('sample_rate')} Hz (debe ser 48000)")
    if maxv > -0.3: bloqueos.append(f"audio muy alto: max_volume {maxv} dB (debe ser ≤ −0.3)")
    lo, hi = fmt["dur"]
    if not lo <= dur <= hi: bloqueos.append(f"dura {dur} s (este formato debe durar {lo}–{hi} s)")
    if v["width"] != fmt["w"] or v["height"] != fmt["h"]: bloqueos.append(f"tamaño {v['width']}x{v['height']} (debe ser {fmt['w']}x{fmt['h']})")
    capitulos = None
    if largo:  # capítulos para la descripción de YouTube (00:00 Título)
        mmss = lambda x: f"{int(x) // 60:02d}:{int(x) % 60:02d}"
        capitulos = [f"{mmss(a)} {sc['capitulo']}" for sc, (a, _) in zip(reel["escenas"], tms) if sc.get("capitulo")]
        open(os.path.join(salida, f"{reel['id']}_capitulos.txt"), "w").write("\n".join(capitulos) + "\n")
    inf = {"reel": reel["id"], "formato": reel.get("formato", "vertical"), "estilo": datos["marca"].get("estilo") or "clasico", "capitulos": capitulos, "motor": "Citarivo Motion v0.4 (citarivo/cine/cine.html) grabado con historia/build.py",
           "video": {"archivo": os.path.basename(final), "ancho": v["width"], "alto": v["height"], "duracion_s": dur, "kb": os.path.getsize(final) // 1024,
                     "audio_hz": a.get("sample_rate"), "max_volume_db": maxv},
           "escenas": [{"n": i + 1, "intencion": sc["intencion"], "inicio": x, "fin": y} for i, (sc, (x, y)) in enumerate(zip(reel["escenas"], tms))],
           "hoja_cuadros": os.path.basename(hoja), "fuentes": reel.get("fuentes", []), "musica": musica and os.path.basename(musica), "auditoria": audit,
           "listo_para_aprobacion": not bloqueos, "bloqueos": bloqueos,
           "segundos_render_video": tr, "segundos_totales": round(time.time() - t0, 1)}
    json.dump(inf, open(os.path.join(salida, "informe.json"), "w"), ensure_ascii=False, indent=1)
    shutil.rmtree(os.path.join(trabajo, "fr"), ignore_errors=True)
    return inf


PORTADA_SEG = 0.5  # pedido del dueño (24/12/2026): la portada es el primer cuadro del Reel


def portada_al_inicio(video, portada, seg=PORTADA_SEG):
    """Pone la portada encima de los primeros `seg` segundos, sin mover la voz ni los subtítulos."""
    tmp = video + ".portada.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", video, "-loop", "1", "-t", f"{seg}", "-i", portada,
                    "-filter_complex", f"[1:v]scale=1080:1920,format=yuv420p[p];[0:v][p]overlay=0:0:enable='lt(t,{seg})':eof_action=pass[v]",
                    "-map", "[v]", "-map", "0:a?", "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
                    "-c:a", "copy", "-movflags", "+faststart", tmp], check=True)
    os.replace(tmp, video)


def plantilla_reel(ruta_pieza):
    """Convierte una pieza del director (voz + elementos) en un reel declarativo editable: sirve de punto de partida."""
    import director
    pieza = json.load(open(ruta_pieza)); marca, _ = validar(pieza); pieza = con_cierre(pieza, marca)
    plan = director.dirigir_v04(pieza, marca, trozos)
    return {"id": pieza["id"] + "-REEL", "marca": pieza["marca"], "tema": pieza.get("tema"), "portada": pieza.get("portada"),
            "fuentes": [dict(f, y=director.FUENTE_Y.get(plan["plan"][f["escena"] - 1], 1180)) for f in pieza.get("fuentes", [])],
            "escenas": [{"voz": e["voz"], "intencion": e["intencion"], "comp": [c for c in e["comp"] if not (c["tipo"] == "nota" and c.get("texto", "").startswith("Fuente:"))]}
                        for e in plan["escenas"]]}


if __name__ == "__main__":
    cmd, ruta = sys.argv[1], sys.argv[2]
    try:
        if cmd == "validar":
            m, av = validar(json.load(open(ruta))); print("OK:", m["nombre"], av)
        elif cmd == "producir2":
            print(json.dumps(producir_v2(ruta, sys.argv[3] if len(sys.argv) > 3 else None, referencia_v01=os.environ.get("REFERENCIA_V01")), ensure_ascii=False, indent=1))
        elif cmd == "demo":
            print(json.dumps(producir_demo(ruta, sys.argv[3] if len(sys.argv) > 3 else None), ensure_ascii=False, indent=1))
        elif cmd == "reel":  # engine.py reel <reel.json> [--voces DIR] [--musica MP3] [--inicio SEG] [--salida DIR]
            op = dict(zip(sys.argv[3::2], sys.argv[4::2]))
            inf = producir_reel(ruta, op.get("--salida"), op.get("--voces"), op.get("--musica"), op.get("--inicio", "6"))
            print(json.dumps(inf, ensure_ascii=False, indent=1)); sys.exit(0 if inf["listo_para_aprobacion"] else 3)
        elif cmd == "validar-reel":
            m = validar_reel(json.load(open(ruta)), True); print("OK:", m["nombre"])
        elif cmd == "plantilla":
            print(json.dumps(plantilla_reel(ruta), ensure_ascii=False, indent=1))
        elif cmd == "producir":
            print(json.dumps(producir(ruta, sys.argv[3] if len(sys.argv) > 3 else None), ensure_ascii=False, indent=1))
    except Bloqueo as e:
        print("BLOQUEADO:", e); sys.exit(2)
