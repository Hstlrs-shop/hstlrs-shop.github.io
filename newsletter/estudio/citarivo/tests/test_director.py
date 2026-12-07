"""Pruebas del director de arte v0.3 (sin render). python3 -m unittest discover tests"""
import copy, json, os, re, sys, unittest
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import engine, director
from engine import Bloqueo

PIEZA = json.load(open(os.path.join(engine.AQUI, "piezas", "CIT-001-LCC-01.json")))
MARCA = engine.cargar_marca("lana-con-cafe")


def lum(hexc):
    c = [int(hexc.lstrip("#")[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    c = [x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]


def contraste(a, b):
    la, lb = sorted([lum(a), lum(b)], reverse=True)
    return (la + 0.05) / (lb + 0.05)


class Director(unittest.TestCase):
    def setUp(self):
        self.plan = director.dirigir(copy.deepcopy(PIEZA), MARCA, engine.trozos)

    def test_plan_de_cit001(self):
        self.assertEqual(self.plan["plan"], ["apertura", "afirmacion", "rejilla_total", "linea_tiempo", "pasos", "comparacion", "cierre"])

    def test_gancho_en_los_primeros_3_segundos(self):
        ap = self.plan["escenas"][0]["comp"]
        self.assertTrue(any(c["tipo"] == "texto" and c["at"] <= 0 for c in ap))

    def test_cifras_salen_de_los_calculos(self):
        lt = next(e for e in self.plan["escenas"] if e["composicion"] == "linea_tiempo")
        resultados = [c["resultado"] for c in PIEZA["calculos"]]
        cifra = next(c for c in lt["comp"] if c["tipo"] == "cifra")
        self.assertEqual([s["valor"] for s in cifra["secuencia"]], resultados)
        barras = next(c for c in lt["comp"] if c["tipo"] == "barras")
        self.assertEqual([b["valor"] for b in barras["items"]], resultados)
        meses = next(c for c in lt["comp"] if c["tipo"] == "meses")
        self.assertEqual([f["hasta"] for f in meses["fases"]], [c["b"] for c in PIEZA["calculos"]])
        rj = next(e for e in self.plan["escenas"] if e["composicion"] == "rejilla_total")
        self.assertEqual(next(c for c in rj["comp"] if c["tipo"] in ("cifra", "contador"))["valor"], PIEZA["calculos"][0]["a"])

    def test_voz_identica_al_guion(self):
        self.assertEqual([e["voz"] for e in self.plan["escenas"]], [e["voz"] for e in PIEZA["escenas"]])

    def test_todo_dentro_del_ancho_seguro(self):
        for e in self.plan["escenas"]:
            for c in e["comp"]:
                if "w" in c:
                    self.assertGreaterEqual(c["x"], 60); self.assertLessEqual(c["x"] + c["w"], 960, c)

    def test_foto_es_de_la_biblioteca_con_licencia(self):
        src = self.plan["escenas"][0]["comp"][0]["src"]
        self.assertIn("/newsletter/site/assets/", src)

    def test_preset_no_permitido(self):
        with self.assertRaisesRegex(ValueError, "no permitido"):
            director.dirigir(copy.deepcopy(PIEZA), MARCA, engine.trozos, "cartoon-satire")


class Presets(unittest.TestCase):
    def test_siete_presets_con_campos(self):
        presets = {k: v for k, v in director.PRESETS.items() if not k.startswith("_")}
        self.assertEqual(len(presets), 7)
        for k, p in presets.items():
            for campo in ("fondo", "movimiento", "camara", "transiciones"):
                self.assertIn(campo, p, k)

    def test_presets_sin_colores_propios(self):
        txt = json.dumps(director.PRESETS)
        self.assertFalse(re.search(r"#[0-9a-fA-F]{6}", txt), "un preset trae colores fijos: deben venir de la marca")

    def test_roles_de_lcc_resuelven_todos_los_presets(self):
        for k in MARCA["v02"]["presets_permitidos"]:
            director.resolver(k, MARCA["v02"]["roles"])

    def test_rol_faltante_se_detiene(self):
        with self.assertRaisesRegex(ValueError, "rol que la marca no define"):
            director.resolver("economic-explainer", {})


class Marcas(unittest.TestCase):
    def test_marcas_incompletas_no_exportan(self):
        for m in ("iahora", "glitch-club"):
            p = copy.deepcopy(PIEZA); p["marca"] = m
            with self.assertRaisesRegex(Bloqueo, "sin identidad completa"):
                engine.validar(p)

    def test_contraste_texto_lcc(self):
        for roles in (MARCA["v02"]["roles"], MARCA["v02"]["rolesOscuro"]):
            if roles.get("tinta", "").startswith("#") and roles.get("fondo", "").startswith("#"):
                self.assertGreaterEqual(contraste(roles["tinta"], roles["fondo"]), 4.5)


if __name__ == "__main__":
    unittest.main()


class EscenasV03(unittest.TestCase):
    """Presets por tipo de escena: el sistema visual reutilizable de v0.3."""
    ESPERADOS = {"headline-impact", "editorial-financial", "explainer", "numeric-emphasis", "cinematic-breakdown", "comparison"}

    def setUp(self):
        self.esc = {k: v for k, v in director.ESCENAS.items() if not k.startswith("_")}
        self.plan = director.dirigir(copy.deepcopy(PIEZA), MARCA, engine.trozos)

    def test_seis_presets_con_campos(self):
        self.assertEqual(set(self.esc), self.ESPERADOS)
        for k, v in self.esc.items():
            for campo in ("look", "atmosfera", "camara", "movimiento", "transicion"):
                self.assertIn(campo, v, k)
            self.assertIn(v["look"], ("oscuro", "papel"), k)

    def test_escenas_sin_colores_propios(self):
        self.assertIsNone(re.search(r"#[0-9a-fA-F]{3,8}\b", json.dumps(self.esc)))

    def test_camara_dentro_de_zona_segura(self):
        for k, v in self.esc.items():
            self.assertLessEqual(max(v["camara"]["zoom"]), 1.04, k)
            self.assertLessEqual(v["camara"]["deriva"], 4, k)

    def test_cada_escena_tiene_preset_y_alterna_look(self):
        looks = []
        for e in self.plan["escenas"]:
            self.assertIn(e["escena_preset"], self.ESPERADOS)
            looks.append(self.esc[e["escena_preset"]]["look"])
        self.assertIn("oscuro", looks); self.assertIn("papel", looks)
        self.assertEqual(self.esc[self.plan["escenas"][0]["escena_preset"]]["look"], "oscuro")
