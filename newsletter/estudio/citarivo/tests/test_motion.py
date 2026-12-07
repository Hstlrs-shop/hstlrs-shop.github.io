"""Pruebas de Citarivo Motion v0.4 (sin render). python3 -m unittest discover tests"""
import copy, json, os, re, sys, unittest
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import engine, director
from engine import Bloqueo

AQUI = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PIEZA = json.load(open(os.path.join(AQUI, "piezas", "CIT-001-LCC-01.json")))
MARCA = engine.cargar_marca("lana-con-cafe")
DEMO = json.load(open(os.path.join(AQUI, "demos", "DEMO-MOTION-LCC.json")))
HEX = re.compile(r"#[0-9a-fA-F]{3,8}\b")


class Componentes(unittest.TestCase):
    def test_biblioteca_motion_registrada(self):
        c = engine.componentes_disponibles()
        for n in ["iso", "reticula", "luzvol", "enfoque", "ilustracion", "monedas", "cifra3d", "titular", "barras3d", "plano"]:
            self.assertIn(n, c)
        for n in ["texto", "cifra", "recibo", "comparacion", "firma"]:  # lo de v0.3 sigue ahí
            self.assertIn(n, c)

    def test_motion_sin_red_ni_azar(self):
        js = open(os.path.join(AQUI, "cine", "motion.js")).read()
        for prohibido in ["Math.random", "Date.now", "new Date", "fetch(", "XMLHttpRequest", "http://", "https://", "will-change", "@keyframes"]:
            self.assertNotIn(prohibido, js, prohibido)


class Intenciones(unittest.TestCase):
    def setUp(self):
        self.plan = director.dirigir_v04(copy.deepcopy(PIEZA), MARCA, engine.trozos)
        self.esc = self.plan["escenas"]

    def test_ocho_intenciones_declarativas_sin_colores(self):
        I = {k: v for k, v in director.INTENCIONES.items() if not k.startswith("_")}
        self.assertEqual(set(I), {"pregunta_inicial", "titular_impacto", "explicacion_conceptual", "comparacion", "visualizacion_cifras",
                                  "contexto_historico", "desarrollo_narrativo", "conclusion"})
        for k, v in I.items():
            for campo in ("look", "protagonista", "camara", "movimiento", "transicion"):
                self.assertIn(campo, v, k)
            self.assertLessEqual(max(v["camara"]["zoom"]), 1.04, k)
            self.assertNotEqual(v.get("transicion"), "luz", "sin destellos innecesarios")
        self.assertIsNone(HEX.search(json.dumps(I)))

    def test_plan_cit001_por_intencion(self):
        self.assertEqual([e["intencion"] for e in self.esc], ["pregunta_inicial", "titular_impacto", "explicacion_conceptual",
                                                              "visualizacion_cifras", "desarrollo_narrativo", "comparacion", "conclusion"])

    def test_no_repite_estructura_seguida(self):
        for a, b in zip(self.esc, self.esc[1:]):
            self.assertNotEqual(a["composicion"], b["composicion"])
            protag = lambda e: {c["tipo"] for c in e["comp"]} - {"kicker", "texto", "reticula", "luzvol", "nota", "plano"}
            self.assertNotEqual(protag(a), protag(b), (a["intencion"], b["intencion"]))

    def test_guion_intacto(self):
        self.assertEqual([e["voz"] for e in self.esc], [e["voz"] for e in PIEZA["escenas"]])

    def test_cifras_salen_de_los_calculos(self):
        vt = next(e for e in self.esc if e["intencion"] == "visualizacion_cifras")
        c3 = next(c for c in vt["comp"] if c["tipo"] == "cifra3d")
        self.assertEqual([s["valor"] for s in c3["secuencia"]], [c["resultado"] for c in PIEZA["calculos"]])
        cubos = next(c for c in vt["comp"] if c["tipo"] == "iso")["cajas"]
        self.assertEqual(len(cubos), max(c["b"] for c in PIEZA["calculos"]))  # un cubo por mes, nada más
        ex = next(e for e in self.esc if e["intencion"] == "explicacion_conceptual")
        self.assertEqual(next(c for c in ex["comp"] if c["tipo"] == "cifra3d")["valor"], PIEZA["calculos"][0]["a"])

    def test_monedas_marcadas_como_ilustrativas(self):
        dn = next(e for e in self.esc if e["intencion"] == "desarrollo_narrativo")
        self.assertTrue(any(c["tipo"] == "nota" and "lustrativo" in c["texto"] for c in dn["comp"]))

    def test_textos_en_zona_segura_v04(self):
        z = engine.zona_segura(MARCA)
        self.assertEqual((z["x0"], z["x1"]), (96, 900))
        for e in self.esc:
            for c in e["comp"]:
                if c["tipo"] in ("texto", "kicker", "cifra3d", "nota") and "w" in c:
                    self.assertGreaterEqual(c["x"], z["x0"]); self.assertLessEqual(c["x"] + c["w"], z["x1"], c)

    def test_aviso_editorial_en_cierre(self):
        self.assertIn("Información, no asesoría financiera", " ".join(e["voz"] for e in self.esc) + MARCA["cierre_obligatorio"])
        self.assertTrue(any(c["tipo"] == "firma" for c in self.esc[-1]["comp"]))

    def test_contexto_historico_detectado(self):
        p = copy.deepcopy(PIEZA); p["escenas"][2]["voz"] = "En 2008 y en 2020 muchas familias se quedaron sin ingresos de un día para otro."
        plan = director.dirigir_v04(p, MARCA, engine.trozos)
        e = plan["escenas"][2]; self.assertEqual(e["intencion"], "contexto_historico")
        self.assertEqual(next(c for c in e["comp"] if c["tipo"] == "reticula")["indices"], ["2008", "2020"])

    def test_v03_se_conserva(self):
        plan = director.dirigir(copy.deepcopy(PIEZA), MARCA, engine.trozos)
        self.assertTrue(all("escena_preset" in e for e in plan["escenas"]))


class Demo(unittest.TestCase):
    def test_demo_valida(self):
        d = engine.datos_demo(copy.deepcopy(DEMO))
        self.assertEqual(len(d["escenas"]), 4)
        self.assertTrue(12 <= sum(e["dur"] for e in DEMO["escenas"]) <= 15)

    def _bloquea(self, cambio, patron):
        d = copy.deepcopy(DEMO); cambio(d)
        with self.assertRaisesRegex(Bloqueo, patron):
            engine.validar_demo(d)

    def test_color_suelto_bloquea(self):
        self._bloquea(lambda d: d["escenas"][0]["comp"].append({"tipo": "plano", "de": "#FF0000"}), "colores sueltos")

    def test_componente_desconocido_bloquea(self):
        self._bloquea(lambda d: d["escenas"][0]["comp"].append({"tipo": "holograma"}), "componente desconocido")

    def test_duracion_fuera_de_rango_bloquea(self):
        self._bloquea(lambda d: d["escenas"].append(dict(d["escenas"][0])), "debe durar")

    def test_sin_aviso_bloquea(self):
        def quitar(d):
            d["escenas"][3]["comp"] = [c for c in d["escenas"][3]["comp"] if "asesoría" not in c.get("texto", "")]
        self._bloquea(quitar, "aviso obligatorio")

    def test_texto_fuera_de_ancho_bloquea(self):
        self._bloquea(lambda d: d["escenas"][0]["comp"].append({"tipo": "texto", "texto": "x", "x": 60, "w": 900, "size": 40, "y": 400}), "ancho seguro")

    def test_escala_honesta_en_barras(self):
        for e in DEMO["escenas"]:
            for c in e["comp"]:
                if c["tipo"] == "barras3d":
                    for it in c["items"]:
                        self.assertEqual(it["valor"] % c["unidad"], 0)  # cada bloque vale exactamente una unidad
        self.assertIn("Math.floor(b.it.valor * hv / paso", open(os.path.join(AQUI, "cine", "motion.js")).read())


class Multimarca(unittest.TestCase):
    def test_propuestas_no_heredan_lana_con_cafe(self):
        lcc = set(HEX.findall(json.dumps(MARCA["v02"]))) - {"#FFFFFF", "#000000"}  # neutros puros no son identidad
        for mid in ("iahora", "glitch-club"):
            m = engine.cargar_marca(mid); pr = m["propuesta_v04"]
            self.assertFalse(lcc & set(HEX.findall(json.dumps(pr))), mid)
            self.assertNotEqual(pr["tipografia"], MARCA["v02"]["tipografia"])

    def test_marcas_pendientes_siguen_bloqueadas(self):
        for mid in ("iahora", "glitch-club"):
            self.assertEqual(engine.cargar_marca(mid)["estado"], "pendiente")
            with self.assertRaises(Bloqueo):
                engine.validar_demo(dict(copy.deepcopy(DEMO), marca=mid))


class TestFrauncesYAuditoria(unittest.TestCase):
    """v0.4.1: Fraunces local (OFL) y auditoría que detecta textos tapados por el subtítulo o encimados."""
    RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

    def test_fraunces_local_con_licencia(self):
        f = os.path.join(self.RAIZ, "cine", "fuentes")
        for v in ("latin", "latin-ext"):
            for st in ("normal", "italic"):
                self.assertTrue(os.path.getsize(os.path.join(f, f"fraunces-{v}-standard-{st}.woff2")) > 10000)
        self.assertIn("SIL Open Font License", open(os.path.join(f, "OFL-Fraunces.txt")).read())
        html = open(os.path.join(self.RAIZ, "cine", "cine.html")).read()
        self.assertIn("font-family:'Fraunces'", html)
        self.assertNotIn("http", html.split("</style>")[0])  # sin red

    def test_marca_usa_fraunces_con_respaldo(self):
        m = json.load(open(os.path.join(self.RAIZ, "marcas", "lana-con-cafe.json")))
        self.assertTrue(m["v02"]["tipografia"]["titulares"].startswith("Fraunces,"))
        self.assertIn("Liberation Serif", m["v02"]["tipografia"]["titulares"])

    def test_auditoria_tapado_y_encimado(self):
        js = open(os.path.join(self.RAIZ, "cine", "runtime.js")).read()
        for k in ("tapado", "encimado", "window.__SUB", "getComputedStyle(n).opacity"):
            self.assertIn(k, js)

    def test_titular_no_encima_lineas(self):
        self.assertIn("caja.offsetHeight", open(os.path.join(self.RAIZ, "cine", "motion.js")).read())


VOCES_CIT001 = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "voces", "CIT-001-LCC-01")


class TestVozAutorizada(unittest.TestCase):
    @unittest.skipUnless(os.path.exists(os.path.join(VOCES_CIT001, "REGISTRO.json")), "las voces no se suben al repositorio")
    def test_voces_cit001_registradas(self):
        d = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "voces", "CIT-001-LCC-01")
        reg = json.load(open(os.path.join(d, "REGISTRO.json")))
        self.assertEqual(len(reg["synthesis_id"]), 7)
        for i in range(1, 8):
            self.assertTrue(os.path.getsize(os.path.join(d, f"voz_{i}.wav")) > 50000)
        self.assertIn("Autorizada por el dueño", reg["autorizacion"])
