"""Genera el _build.json de una pieza v0.2 sin grabar el video (mismos tiempos que build.py), para pruebas rápidas.
   python3 tests/preparar.py piezas/<pieza>.json <salida.json>"""
import json, os, sys, tempfile
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import engine, director

def preparar(ruta):
    p = json.load(open(ruta)); m, _ = engine.validar(p); p = engine.con_cierre(p, m)
    plan = (director.dirigir_v04 if engine.VERSION_CINE >= "0.4" else director.dirigir)(p, m, engine.trozos)
    with tempfile.TemporaryDirectory() as d:
        for i, sc in enumerate(p["escenas"]):
            engine.escribir_silencio(os.path.join(d, f"voz_{i+1}.wav"), engine.duracion_estimada(sc["voz"]))
        tms = engine.tiempos(p, d)
    esc = plan["escenas"]
    for sc, (a, b) in zip(esc, tms):
        sc["t"] = [a, b]; sc["base"] = round(b - a - engine.PAUSA, 2)
        for c in sc["comp"]:
            pass
    return {"marca": engine.datos_marca_v2(m), "preset": plan["preset"], "seguro": engine.zona_segura(m), "escenas": esc, "total": tms[-1][1]}

if __name__ == "__main__":
    json.dump(preparar(sys.argv[1]), open(sys.argv[2], "w"), ensure_ascii=False)
