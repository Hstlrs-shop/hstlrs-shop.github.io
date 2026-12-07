"""Muestra de identidad PROPUESTA para marcas pendientes (no exporta video ni portada, no es material publicable).
   Arma dos escenas de prueba con los roles propuestos de la marca y guarda 2 cuadros con marca de agua.
   python3 tests/muestra_marca.py <marca_id> <carpeta_salida>"""
import json, os, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import engine, director

def datos(marca_id):
    m = engine.cargar_marca(marca_id); pr = m["propuesta_v04"]
    roles = pr["roles"]; ro = dict(roles, **pr["rolesOscuro"])
    mono = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text x="50" y="66" text-anchor="middle" font-family="Inter Display, Inter" font-weight="900" font-size="46" fill="{roles["marcaTexto"]}">{"¡?" if marca_id == "iahora" else "GC"}</text></svg>'
    marca = {"nombre": m["nombre"], "encabezado": m["nombre"].upper(), "pie": "MUESTRA DE IDENTIDAD", "cierre": "Propuesta · no publicar",
             "roles": roles, "rolesOscuro": pr["rolesOscuro"], "tipografia": pr["tipografia"], "logoSvg": mono}
    preset = director.resolver("cinematic-storytelling", roles); preset["movimiento"] = pr["movimiento"]
    agua = {"tipo": "texto", "texto": "PROPUESTA · NO PUBLICAR", "fuente": "display", "peso": 800, "size": 30, "color": "enfasis", "x": 120, "y": 1380, "w": 760, "at": -0.3}
    cajas = director._columnas_iso()
    esc = [
        {"tono": "oscuro", "dur": 3.6, "atmosfera": {"luz": [62, 48], "polvo": 14}, "movimiento": pr["movimiento"], "camara": {"zoom": [1, 1.03], "deriva": 3, "subida": 8},
         "comp": [{"tipo": "reticula", "columnas": 6, "x0": 96, "x1": 900, "at": -0.3, "perspectiva": {"fy": 700, "piso": 1300, "n": 12}},
                  {"tipo": "luzvol", "x": 760, "y": -200, "haces": 4, "abanico": [8, 40], "at": -0.2},
                  {"tipo": "kicker", "num": "01", "texto": "Muestra de identidad", "x": 120, "y": 300, "at": -0.3},
                  {"tipo": "texto", "texto": "Titular de ejemplo para probar la identidad", "fuente": "serif", "size": 96, "x": 120, "y": 360, "w": 760, "fit": 420, "at": -0.25, "enfasis": ["identidad"]},
                  {"tipo": "iso", "x": 498, "y": 1150, "escala": 76, "yaw": [38, 50], "elev": [30, 33], "cajas": cajas, "at": 0, "ritmo": 0.03, "capa": "medio"}, agua]},
        {"tono": "oscuro", "dur": 3.6, "transicion": pr["transiciones"][0], "atmosfera": {"luz": [50, 62], "polvo": 10}, "movimiento": pr["movimiento"], "camara": {"zoom": [1, 1.03], "deriva": 3, "subida": 6},
         "comp": [{"tipo": "luzvol", "x": 520, "y": -260, "haces": 5, "abanico": [-16, 16], "at": -0.3},
                  {"tipo": "kicker", "num": "02", "texto": "Datos ilustrativos", "x": 120, "y": 300, "at": -0.3},
                  {"tipo": "cifra3d", "secuencia": [{"valor": 100, "at": 0}], "prefijo": "", "sufijo": "%", "x": 120, "y": 360, "w": 760, "size": 240},
                  {"tipo": "barras3d", "x": 498, "y": 1150, "escala": 64, "yaw": [-30, -22], "elev": [24, 29], "alto": 5, "ancho": 1.5, "sep": 1.5, "at": 0.1, "piso": 4,
                   "items": [{"etiqueta": "A", "valor": 50, "prefijo": ""}, {"etiqueta": "B", "valor": 100, "prefijo": "", "destacado": True, "at": 0.5}]}, agua]}]
    t = 0
    for e in esc:
        e["t"] = [round(t, 2), round(t + e["dur"], 2)]; e["base"] = e["dur"] - 0.8; e["subs"] = []; t += e["dur"]
    return {"marca": marca, "preset": preset, "seguro": {"x0": 96, "x1": 900, "y0": 180, "y1": 1440}, "escenas": esc, "total": t}

if __name__ == "__main__":
    mid, out = sys.argv[1], sys.argv[2]; os.makedirs(out, exist_ok=True)
    js = os.path.join(out, f"_{mid}.json"); json.dump(datos(mid), open(js, "w"), ensure_ascii=False)
    sh = os.path.join(os.path.dirname(os.path.abspath(__file__)), "cuadros.js")
    subprocess.run(["node", sh, js, engine.CINE, os.path.join(out, f"muestra_{mid}"), "2.8", "6.6"], check=True)
