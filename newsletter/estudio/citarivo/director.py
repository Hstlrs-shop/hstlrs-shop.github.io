"""Director de arte v0.2: elige la composición de cada escena según su contenido (reglas deterministas, sin IA de pago).

Entrada: pieza (guion, escenas v0.1, cálculos) + marca + preset. Salida: escenas declarativas para cine/runtime.js
(capas, componentes, posiciones, tiempos, curvas, transiciones, tono, subtítulos).
Regla de oro: las cifras salen de `pieza["calculos"]` y los textos de la pieza; el director no inventa datos.
"""
import json, os, re

AQUI = os.path.dirname(os.path.abspath(__file__))
PRESETS = json.load(open(os.path.join(AQUI, "cine", "presets.json")))
ESCENAS = json.load(open(os.path.join(AQUI, "cine", "escenas.json")))  # presets por tipo de escena (v0.3)
ICONOS = {"vivienda": "casa", "casa": "casa", "renta": "casa", "comida": "comida", "alimentación": "comida", "servicios": "foco",
          "luz": "foco", "transporte": "autobus", "emergencias": "salvavidas", "emergencia": "salvavidas", "inversión": "grafica",
          "inviertes": "grafica", "vacaciones": "playa", "ahorro": "alcancia", "meta": "bandera"}
VACIAS = set("para pero porque cuando donde desde hasta sobre entre tiene tienes puede puedes sabes necesitas cuánto cuanto todavía".split())
X, ANCHO = 84, 852  # margen y ancho útil: deja ~24 px dentro de la zona segura (60–960) para el movimiento de cámara


def resolver(preset_id, roles):
    """Sustituye {rol} por el color de la marca: el preset nunca trae colores propios de otra marca."""
    txt = json.dumps(PRESETS[preset_id])
    for k, v in roles.items():
        txt = txt.replace("{" + k + "}", v)
    if re.search(r"\{[a-zA-Z0-9]+\}", txt):
        raise ValueError(f"el preset {preset_id} usa un rol que la marca no define: {re.findall(r'{[a-zA-Z0-9]+}', txt)}")
    return json.loads(txt)


def enfasis(texto, n=2):
    """Palabras clave: las más largas con contenido (≥7 letras), en orden de aparición."""
    pal = [re.sub(r"[¿?¡!.,:;]", "", w) for w in texto.split()]
    cand = [w for w in pal if len(w) >= 7 and w.lower() not in VACIAS]
    top = sorted(cand, key=lambda w: -len(w))[:n]
    return [w for w in pal if w in top][:n]


def textos_v1(sc, tipo):
    return [o for o in sc.get("elementos", []) if o.get("tipo") == tipo]


def titular(sc):
    t = textos_v1(sc, "titulo")
    return t[0]["texto"] if t else sc["voz"].split(".")[0]


def lista_de(voz):
    m = re.search(r"para ([a-záéíóúñ]+(?:, [a-záéíóúñ]+)+ y [a-záéíóúñ]+)", voz.lower())
    return [x.strip() for x in re.split(r",| y ", m.group(1))] if m else None


def clasificar(sc, i, n, pieza):
    """Devuelve el nombre de la composición para la escena i (de n)."""
    voz = sc["voz"].lower()
    if i == 0 and "?" in sc["voz"]:
        return "apertura"
    if i == n - 1:
        return "cierre"
    if pieza.get("calculos") and re.search(r"\bmeses?\b", voz) and re.search(r"\bmil\b|\d", voz):
        return "linea_tiempo"
    if lista_de(voz) and re.search(r"\bmil\b|\d", voz):
        return "rejilla_total"
    if re.search(r"\bdistinguir\b|\ben lugar de\b|\bfrente a\b|\bvs\.?\b", voz):
        return "comparacion"
    if re.search(r"poco a poco|paso a paso|\bmeta\b", voz):
        return "pasos"
    return "afirmacion"


def componer(tipo, sc, pieza, marca, fotos, n_esc, i):
    """Componentes de cada composición. Tiempos 'at' en segundos de la escena (el runtime los estira a la voz).
    Las palabras en pantalla salen del guion/escenas v0.1; las cifras, de pieza["calculos"]."""
    tit = titular(sc).replace("\n", " ")
    calc = pieza.get("calculos", [])
    num = f"{i + 1:02d}"
    if tipo == "apertura":
        return {"comp": [
            {"tipo": "foto", "src": fotos["apertura"], "credito": fotos["credito"], "creditoY": 1222, "capa": "fondo"},
            {"tipo": "fantasma", "texto": "?", "fuente": "serif", "italica": True, "size": 1250, "x": 470, "y": 180, "capa": "fondo", "at": -0.3},
            {"tipo": "kicker", "num": num, "texto": pieza["portada"]["etiqueta"], "x": X, "y": 300, "at": -0.3, "capa": "frente"},
            {"tipo": "texto", "texto": tit, "fuente": "serif", "size": 138, "x": X, "y": 380, "w": ANCHO, "fit": 800, "at": -0.25, "enfasis": enfasis(tit, 1)[-1:] or [], "capa": "frente"},
            {"tipo": "luz", "at": 1.4, "dur": 1.8, "capa": "frente"},
        ]}
    if tipo == "afirmacion":
        globo = (textos_v1(sc, "globo") or [{"texto": ""}])[0]["texto"].replace("\n", " ")
        return {"comp": [
            {"tipo": "kicker", "num": num, "x": X, "y": 296, "at": 0.0, "capa": "frente"},
            {"tipo": "texto", "texto": tit, "fuente": "serif", "size": 150, "x": X, "y": 360, "w": ANCHO, "fit": 330, "at": 0.05, "enfasis": [tit.split()[-1]], "capa": "frente"},
            {"tipo": "texto", "texto": globo, "fuente": "display", "peso": 600, "size": 50, "color": "tenue", "x": X, "y": 720, "w": ANCHO, "fit": 130, "at": 1.6, "capa": "frente"},
            {"tipo": "recibo", "x": 270, "y": 870, "w": 540, "h": 360, "at": 2.2, "capa": "medio"},
        ]}
    if tipo == "rejilla_total":
        items = lista_de(sc["voz"]) or []
        total = calc[0]["a"]
        return {"comp": [
            {"tipo": "kicker", "num": num, "texto": "Ejemplo ficticio", "x": X, "y": 296, "at": 0.0, "capa": "frente"},
            {"tipo": "rejilla", "items": [{"icono": ICONOS.get(x, "pregunta"), "texto": x.capitalize()} for x in items], "x": X, "y": 372, "w": ANCHO, "cols": 2, "alto": 220, "at": 0.8, "stagger": 0.4, "capa": "medio"},
            {"tipo": "regla", "x": X, "y": 880, "w": ANCHO, "at": 2.6, "capa": "medio"},
            {"tipo": "cifra", "valor": total, "secuencia": [{"valor": total, "at": 3.0}], "etiqueta": "al mes en gastos esenciales", "size": 196, "x": X, "y": 912, "w": ANCHO, "dur": 1.4, "capa": "frente"},
        ]}
    if tipo == "linea_tiempo":
        meses = max(c["b"] for c in calc)
        base = calc[0]["a"]
        fases = [{"hasta": c["b"], "at": 0.6 + j * 3.2} for j, c in enumerate(calc)]
        return {"comp": [
            {"tipo": "kicker", "num": num, "texto": "Ejemplo ficticio · MXN", "x": X, "y": 296, "at": 0.0, "capa": "frente"},
            {"tipo": "meses", "meses": meses, "x": X, "y": 372, "w": ANCHO, "alto": 150, "at": 0.1, "fases": fases, "capa": "medio"},
            {"tipo": "texto", "texto": f"${base:,} al mes", "fuente": "display", "peso": 600, "size": 46, "color": "tenue", "x": X, "y": 640, "w": ANCHO, "at": 0.9, "capa": "frente"},
            {"tipo": "cifra", "secuencia": [{"valor": c["resultado"], "at": f["at"] + 0.5} for c, f in zip(calc, fases)], "size": 214, "x": X, "y": 700, "w": ANCHO, "dur": 1.3, "capa": "frente"},
            {"tipo": "barras", "x": X, "y": 1000, "w": ANCHO, "paso": 92, "capa": "medio", "at": 1.6,
             "items": [{"etiqueta": f"{c['b']} meses", "valor": c["resultado"], "prefijo": "$", "at": f["at"] + 1.0} for c, f in zip(calc, fases)]},
        ]}
    if tipo == "pasos":
        frases = [f.strip() for f in re.split(r"(?<=\.)\s+", sc["voz"]) if f.strip()]
        globo = (textos_v1(sc, "globo") or [{"texto": frases[-1]}])[0]["texto"]
        cuerpo = " ".join(l for l in globo.split("\n") if "?" not in l)
        return {"comp": [
            {"tipo": "kicker", "num": num, "x": X, "y": 296, "at": 0.0, "capa": "frente"},
            {"tipo": "texto", "texto": tit, "fuente": "serif", "size": 128, "x": X, "y": 360, "w": ANCHO, "fit": 300, "at": 0.05, "enfasis": enfasis(tit, 1), "capa": "frente"},
            {"tipo": "texto", "texto": cuerpo, "fuente": "display", "peso": 600, "size": 50, "color": "tenue", "x": X, "y": 680, "w": ANCHO, "fit": 130, "at": 2.6, "capa": "frente"},
            {"tipo": "escalera", "pasos": 5, "x": X + 20, "y": 960, "w": ANCHO - 40, "h": 270, "at": 3.4, "ritmo": 0.5, "capa": "medio"},
        ]}
    if tipo == "comparacion":
        lista = (textos_v1(sc, "lista") or [{"items": []}])[0]["items"]
        notas = [o["texto"] for o in textos_v1(sc, "texto")]
        items = [{"icono": ICONOS.get(t.lower(), "pregunta"), "titulo": t, "texto": d, "destacado": j == 0} for j, (_, t, d) in enumerate(lista)]
        comp = [{"tipo": "kicker", "num": num, "x": X, "y": 296, "at": 0.0, "capa": "frente"},
                {"tipo": "texto", "texto": tit, "fuente": "serif", "size": 132, "x": X, "y": 356, "w": ANCHO, "fit": 150, "at": 0.05, "enfasis": enfasis(tit, 1), "capa": "frente"},
                {"tipo": "comparacion", "items": items, "x": X, "y": 590, "w": ANCHO, "altoDestacado": 190, "alto": 156, "separacion": 56, "at": 0.9, "destacarEn": 4.0, "capa": "medio"}]
        if notas:
            comp.append({"tipo": "nota", "texto": notas[0], "x": X, "y": 516, "at": 6.0, "size": 30, "capa": "frente"})
        return {"comp": comp}
    if tipo == "cierre":
        return {"comp": [
            {"tipo": "kicker", "num": num, "x": X, "y": 296, "at": 0.0, "capa": "frente"},
            {"tipo": "texto", "texto": tit, "fuente": "serif", "size": 122, "x": X, "y": 360, "w": ANCHO, "fit": 400, "at": 0.05, "enfasis": [tit.split()[-1].strip(".")], "capa": "frente"},
            {"tipo": "luz", "at": 2.2, "dur": 1.8, "capa": "frente"},
            {"tipo": "firma", "y": 860, "at": 3.4, "capa": "frente"},
        ]}
    raise ValueError(tipo)


# Composición → preset de escena (cambia el look entre ideas: oscuro / papel / oscuro… para dar ritmo).
ESCENA_DE = {"apertura": "headline-impact", "afirmacion": "editorial-financial", "rejilla_total": "explainer",
             "linea_tiempo": "numeric-emphasis", "pasos": "cinematic-breakdown", "comparacion": "comparison", "cierre": "headline-impact"}
TRANSICION_FIJA = {"cierre": "luz"}


def dirigir(pieza, marca, trozos, preset_id=None):
    v = marca["v02"]
    preset_id = preset_id or pieza.get("preset") or v["preset_defecto"]
    if preset_id not in v["presets_permitidos"]:
        raise ValueError(f"preset {preset_id} no permitido para {marca['nombre']}")
    news = os.path.join(os.environ.get("LCC_REPO", os.path.abspath(os.path.join(AQUI, "..", "..", ".."))), "newsletter")
    fotos = {"apertura": "file://" + os.path.join(news, v["fotos"]["apertura"]), "credito": v["fotos"]["credito"]}
    n = len(pieza["escenas"]); escenas, plan = [], []
    for i, sc in enumerate(pieza["escenas"]):
        tipo = clasificar(sc, i, n, pieza)
        c = componer(tipo, sc, pieza, marca, fotos, n, i)
        ep = ESCENAS[ESCENA_DE[tipo]]
        escenas.append({"voz": sc["voz"], "elementos": [], "comp": c["comp"], "tono": "oscuro" if ep["look"] == "oscuro" else None,
                        "atmosfera": ep["atmosfera"], "camara": ep["camara"], "movimiento": ep["movimiento"],
                        "transicion": TRANSICION_FIJA.get(tipo, ep["transicion"]), "subs": trozos(sc["voz"]),
                        "composicion": tipo, "escena_preset": ESCENA_DE[tipo]})
        plan.append(tipo)
    return {"preset_id": preset_id, "preset": resolver(preset_id, v["roles"]), "escenas": escenas, "plan": plan}


# =====================================================================================================
# Citarivo Motion v0.4: dirección por INTENCIÓN NARRATIVA (la v0.3 de arriba se conserva sin cambios)
# =====================================================================================================
INTENCIONES = json.load(open(os.path.join(AQUI, "cine", "intenciones.json")))
X4, ANCHO4 = 120, 756  # zona segura conservadora 96–900: 24 px de holgura para la cámara
INTENCION_DE = {"apertura": "pregunta_inicial", "afirmacion": "titular_impacto", "rejilla_total": "explicacion_conceptual",
                "linea_tiempo": "visualizacion_cifras", "pasos": "desarrollo_narrativo", "comparacion": "comparacion",
                "contexto": "contexto_historico", "cierre": "conclusion"}


def intencion(sc, i, n, pieza):
    """Intención narrativa de la escena. Primero el contexto histórico (años en la voz), luego las reglas v0.3."""
    if 0 < i < n - 1 and re.search(r"\b(19|20)\d{2}\b|\bhistoria\b|\bhace \w+ años\b", sc["voz"].lower()):
        return "contexto", "contexto_historico"
    tipo = clasificar(sc, i, n, pieza)
    return tipo, INTENCION_DE[tipo]


def _columnas_iso():
    alt = [[2, 1, 3, 1], [1, 3, 2, 2], [3, 2, 1, 2], [1, 2, 2, 3]]  # alturas fijas (sin azar)
    out = []
    for a in range(4):
        for b in range(4):
            c = {"x": a - 2 + 0.06, "y": b - 2 + 0.06, "w": 0.88, "d": 0.88, "h": alt[a][b], "luz": 0.95, "encenderEn": round(0.3 + (a * 4 + b) * 0.035, 3)}
            if (a, b) != (2, 1):  # una sola luz queda encendida: la reserva
                c["apagarEn"] = round(2.7 + ((a * 4 + b) % 7) * 0.08, 2)
            out.append(c)
    return out


def componer_v04(tipo, sc, pieza, i):
    """Componentes por intención. Textos: guion/escenas v0.1. Cifras: pieza["calculos"]. 'at' en segundos de escena."""
    tit = titular(sc).replace("\n", " ")
    calc = pieza.get("calculos", [])
    num = f"{i + 1:02d}"
    ret = {"tipo": "reticula", "columnas": 6, "x0": 96, "x1": 900, "at": -0.3}
    if tipo == "apertura":
        return [
            dict(ret, perspectiva={"fy": 700, "piso": 1300, "n": 12}, dur=1.2),
            {"tipo": "luzvol", "x": 760, "y": -200, "haces": 4, "abanico": [8, 40], "at": -0.2},
            {"tipo": "kicker", "num": num, "texto": pieza["portada"]["etiqueta"], "x": X4, "y": 300, "at": -0.3, "capa": "frente"},
            {"tipo": "texto", "texto": tit, "fuente": "serif", "size": 104, "x": X4, "y": 360, "w": ANCHO4, "fit": 440, "at": -0.25, "enfasis": enfasis(tit, 1)[-1:], "capa": "frente"},
            {"tipo": "iso", "x": 498, "y": 1150, "escala": 76, "yaw": [38, 50], "elev": [30, 33], "cajas": _columnas_iso(), "at": 0.0, "ritmo": 0.03, "caida": 3.2, "capa": "medio"}]
    if tipo == "afirmacion":
        globo = (textos_v1(sc, "globo") or [{"texto": ""}])[0]["texto"].replace("\n", " ")
        return [
            dict(ret, horizontales=[820]),
            {"tipo": "kicker", "num": num, "x": X4, "y": 300, "at": 0.0, "capa": "frente"},
            {"tipo": "texto", "texto": tit, "fuente": "serif", "size": 140, "x": X4, "y": 350, "w": ANCHO4, "fit": 440, "at": 0.05, "enfasis": [tit.split()[-1]], "capa": "frente", "tracking": -5},
            {"tipo": "texto", "texto": globo, "fuente": "display", "peso": 600, "size": 46, "color": "tenue", "x": X4, "y": 690, "w": ANCHO4, "fit": 120, "at": 1.6, "capa": "frente"},
            {"tipo": "recibo", "x": 260, "y": 850, "w": 480, "h": 290, "at": 2.2, "capa": "medio"}]
    if tipo == "rejilla_total":
        items = lista_de(sc["voz"]) or []
        objs = {"vivienda": "casa", "comida": "comida", "servicios": "foco", "transporte": "autobus"}
        return [
            ret,
            {"tipo": "kicker", "num": num, "texto": "Ejemplo ficticio", "x": X4, "y": 300, "at": 0.0, "capa": "frente"},
            {"tipo": "ilustracion", "objetos": [objs.get(x, "casa") for x in items], "etiquetas": [x.capitalize() for x in items], "x": X4, "y": 400, "w": ANCHO4, "h": 560, "tam": 240,
             "at": 0.4, "ritmo": 0.4, "asimetria": 40, "escalon": 34, "etiquetaSize": 40,
             "fusionar": {"at": 3.0, "w": ANCHO4, "h": 340, "mini": 0.6, "etiqueta": "Gastos esenciales de 1 mes", "size": 44}, "capa": "medio"},
            {"tipo": "cifra3d", "valor": calc[0]["a"], "secuencia": [{"valor": calc[0]["a"], "at": 3.6}], "x": X4, "y": 890, "w": ANCHO4, "size": 230, "profundidad": 22,
             "etiqueta": "al mes en gastos esenciales", "capa": "frente"}]
    if tipo == "linea_tiempo":
        base, meses = calc[0]["a"], max(c["b"] for c in calc)
        fases = [0.6 + j * 3.2 for j in range(len(calc))]
        cajas, prev = [], 0
        for c, f in zip(calc, fases):
            for k in range(prev, c["b"]):
                cajas.append({"x": -meses * 0.6 + k * 1.2, "y": -0.45, "w": 0.9, "d": 0.9, "h": 0.9, "luz": 0.9, "encenderEn": round(f + (k - prev) * 0.15, 2), "color": "claro:enfasis", "etiqueta": f"Mes {k + 1}"})
            prev = c["b"]
        return [
            {"tipo": "plano", "de": "claro:acento", "a": "claro:enfasis", "luz": [30, 26]},
            dict(ret, color="linea"),
            {"tipo": "kicker", "num": num, "texto": "Ejemplo ficticio · MXN", "x": X4, "y": 300, "at": 0.0, "capa": "frente"},
            {"tipo": "texto", "texto": f"${base:,} al mes", "fuente": "serif", "size": 96, "x": X4, "y": 360, "w": ANCHO4, "at": 0.1, "capa": "frente"},
            {"tipo": "cifra3d", "secuencia": [{"valor": c["resultado"], "at": f + 0.5} for c, f in zip(calc, fases)], "x": X4, "y": 520, "w": ANCHO4, "size": 290, "profundidad": 26,
             "frente": "claro:fondo2", "frente2": "claro:superficieFuerte", "lado": "claro:enfasis", "ladoFondo": "claro:fondoProfundo",
             "etiqueta": "Pesos mexicanos · ejemplo ficticio", "etiquetaColor": "tinta", "etiquetaSize": 42, "capa": "frente"},
            {"tipo": "iso", "x": 498, "y": 1150, "escala": 92, "yaw": [-12, -6], "elev": [22, 26], "modo": "crecer", "capa": "medio", "at": 0.1, "ritmo": 0.1, "cajas": cajas, "etiquetaSize": 30}]
    if tipo == "pasos":
        frases = [f.strip() for f in re.split(r"(?<=\.)\s+", sc["voz"]) if f.strip()]
        globo = (textos_v1(sc, "globo") or [{"texto": frases[-1]}])[0]["texto"]
        cuerpo = " ".join(l for l in globo.split("\n") if "?" not in l)
        pilas = [{"n": n, "x": 200 + j * 150, "at": j * 0.7} for j, n in enumerate([1, 2, 4, 6, 9])]
        return [
            ret,
            {"tipo": "kicker", "num": num, "x": X4, "y": 300, "at": 0.0, "capa": "frente"},
            {"tipo": "texto", "texto": tit, "fuente": "serif", "size": 124, "x": X4, "y": 350, "w": ANCHO4, "fit": 300, "at": 0.05, "enfasis": enfasis(tit, 1), "capa": "frente"},
            {"tipo": "texto", "texto": cuerpo, "fuente": "display", "peso": 600, "size": 48, "color": "tenue", "x": X4, "y": 680, "w": ANCHO4, "fit": 130, "at": 2.6, "capa": "frente"},
            {"tipo": "monedas", "pilas": pilas, "y": 1170, "radio": 52, "grosor": 15, "at": 3.4, "ritmo": 0.07, "capa": "medio"},
            {"tipo": "nota", "texto": "Ilustrativo", "x": X4, "y": 840, "size": 28, "at": 3.2, "capa": "frente"}]
    if tipo == "comparacion":
        lista = (textos_v1(sc, "lista") or [{"items": []}])[0]["items"]
        notas = [o["texto"] for o in textos_v1(sc, "texto")]
        cajas = []
        for j, (_, t, d) in enumerate(lista):
            c = {"x": -2.9 + j * 2.0, "y": -0.8, "w": 1.6, "d": 1.6, "h": 1.25, "etiqueta": t, "at": 0.8 + j * 0.35}
            if j == 0:
                c.update({"luz": 0.9, "encenderEn": 4.0, "mover": {"at": 4.0, "dy": 1.3, "dur": 1.0}})
            else:
                c["atenuarEn"] = 4.2
            cajas.append(c)
        comp = [
            {"tipo": "luzvol", "x": 300, "y": -260, "haces": 4, "abanico": [-6, 26], "at": -0.3, "fuerza": 0.8},
            {"tipo": "kicker", "num": num, "x": X4, "y": 300, "at": 0.0, "capa": "frente"},
            {"tipo": "texto", "texto": tit, "fuente": "serif", "size": 120, "x": X4, "y": 350, "w": ANCHO4, "fit": 150, "at": 0.05, "enfasis": enfasis(tit, 1), "capa": "frente"},
            {"tipo": "iso", "x": 498, "y": 930, "escala": 132, "yaw": [-22, -14], "elev": [26, 30], "modo": "crecer", "cajas": cajas, "capa": "medio", "etiquetaSize": 38}]
        if lista:
            comp.append({"tipo": "texto", "texto": f"{lista[0][1]}: {lista[0][2]}", "fuente": "display", "peso": 700, "size": 40, "color": "enfasis", "x": X4, "y": 540, "w": ANCHO4, "at": 4.8, "capa": "frente"})
        if notas:
            comp.append({"tipo": "nota", "texto": notas[0], "x": X4, "y": 1150, "at": 6.0, "size": 30, "capa": "frente"})
        return comp
    if tipo == "contexto":
        anios = re.findall(r"\b(?:19|20)\d{2}\b", sc["voz"])
        return [dict(ret, indices=anios[:7], yIndices=1180),
                {"tipo": "kicker", "num": num, "texto": "Contexto", "x": X4, "y": 300, "at": 0.0, "capa": "frente"},
                {"tipo": "texto", "texto": tit, "fuente": "serif", "size": 120, "x": X4, "y": 350, "w": ANCHO4, "fit": 500, "at": 0.05, "enfasis": enfasis(tit, 1), "capa": "frente"}]
    if tipo == "cierre":
        return [
            {"tipo": "luzvol", "x": 540, "y": -260, "haces": 5, "abanico": [-14, 14], "at": 1.0, "fuerza": 0.7},
            {"tipo": "kicker", "num": num, "x": X4, "y": 300, "at": 0.0, "capa": "frente"},
            {"tipo": "texto", "texto": tit, "fuente": "serif", "size": 104, "x": X4, "y": 350, "w": ANCHO4, "fit": 340, "at": 0.05, "enfasis": [tit.split()[-1].strip(".")], "capa": "frente"},
            {"tipo": "firma", "y": 740, "at": 3.4, "capa": "frente"}]
    raise ValueError(tipo)


FUENTE_Y = {"linea_tiempo": 930}  # debajo de la etiqueta de la cifra, lejos del subtítulo


def dirigir_v04(pieza, marca, trozos, preset_id=None):
    v = marca["v02"]
    preset_id = preset_id or pieza.get("preset") or v["preset_defecto"]
    if preset_id not in v["presets_permitidos"]:
        raise ValueError(f"preset {preset_id} no permitido para {marca['nombre']}")
    n = len(pieza["escenas"]); escenas, plan = [], []
    for i, sc in enumerate(pieza["escenas"]):
        tipo, intn = intencion(sc, i, n, pieza)
        ep = INTENCIONES[intn]
        e = {"voz": sc["voz"], "elementos": [], "comp": componer_v04(tipo, sc, pieza, i), "tono": "oscuro" if ep["look"] in ("oscuro", "canela") else None,
             "atmosfera": ep["atmosfera"], "camara": ep["camara"], "movimiento": ep["movimiento"], "transicion": ep["transicion"] if i else None,
             "subs": trozos(sc["voz"]), "composicion": tipo, "intencion": intn, "look": ep["look"], "protagonista": ep["protagonista"]}
        if ep.get("roles"):
            e["roles"] = ep["roles"]
        # fuentes citadas (dato verificable en pantalla); la escena se cuenta desde 1
        for f in pieza.get("fuentes", []):
            if f.get("escena") == i + 1:
                e["comp"].append({"tipo": "nota", "texto": f["texto"], "x": X4, "y": FUENTE_Y.get(tipo, 1180), "at": f.get("at", 1.2), "size": 28, "capa": "frente"})
        escenas.append(e); plan.append(tipo)
    return {"preset_id": preset_id, "preset": resolver(preset_id, v["roles"]), "escenas": escenas, "plan": plan}
