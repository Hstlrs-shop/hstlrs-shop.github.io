"""Genera el _build.json de una demo declarativa sin grabar video (mismos tiempos que build.py).
   python3 tests/preparar_demo.py demos/<demo>.json <salida.json>"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import engine

if __name__ == "__main__":
    datos = engine.datos_demo(json.load(open(sys.argv[1])))
    t = 0
    for sc in datos["escenas"]:
        sc["t"] = [round(t, 2), round(t + sc["dur"], 2)]; sc["base"] = round(sc["dur"] - engine.PAUSA, 2); t += sc["dur"]
    datos["total"] = round(t, 2)
    json.dump(datos, open(sys.argv[2], "w"), ensure_ascii=False)
