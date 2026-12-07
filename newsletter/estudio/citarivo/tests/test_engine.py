"""Pruebas del Citarivo Content Engine (sin render: rápidas). python3 -m unittest discover tests"""
import copy, json, os, re, sys, tempfile, unittest
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import engine
from engine import Bloqueo

PIEZA = json.load(open(os.path.join(engine.AQUI, "piezas", "CIT-001-LCC-01.json")))


def pieza(**cambios):
    p = copy.deepcopy(PIEZA); p.update(cambios); return p


class Validacion(unittest.TestCase):
    def test_pieza_lcc_valida(self):
        marca, _ = engine.validar(pieza())
        self.assertEqual(marca["id"], "lana-con-cafe")

    def test_marca_obligatoria(self):
        with self.assertRaisesRegex(Bloqueo, "no declara marca"):
            engine.validar(pieza(marca=None))

    def test_marca_desconocida(self):
        with self.assertRaisesRegex(Bloqueo, "no registrada"):
            engine.validar(pieza(marca="otra"))

    def test_marca_sin_identidad_se_detiene(self):
        with self.assertRaisesRegex(Bloqueo, "sin identidad completa"):
            engine.validar(pieza(marca="iahora"))

    def test_mezcla_de_marcas(self):
        p = pieza(); p["escenas"][0]["elementos"].append({"tipo": "texto", "texto": "Producido por GLITCH CLUB", "y": 900})
        with self.assertRaisesRegex(Bloqueo, "mezcla de marcas"):
            engine.validar(p)

    def test_marcador_solo_como_palabra_completa(self):
        p = pieza(); p["escenas"][0]["elementos"].append({"tipo": "texto", "texto": "una cuadrícula (grid) de gastos", "y": 900})
        # "grid" suelto cuenta como marca excluida (falso positivo aceptado); dentro de otra palabra, no
        with self.assertRaises(Bloqueo):
            engine.validar(p)
        p["escenas"][0]["elementos"][-1]["texto"] = "griddle"
        engine.validar(p)

    def test_recurso_fuera_de_la_marca(self):
        p = pieza(); p["escenas"][0]["elementos"].append({"tipo": "foto", "src": "/etc/hostname", "y": 900})
        with self.assertRaisesRegex(Bloqueo, "fuera de la marca"):
            engine.validar(p)

    def test_recurso_faltante(self):
        p = pieza(); p["escenas"][0]["elementos"].append({"tipo": "foto", "src": "../../site/assets/no-existe.jpg", "y": 900})
        with self.assertRaisesRegex(Bloqueo, "falta el recurso"):
            engine.validar(p)

    def test_calculo_incorrecto(self):
        p = pieza(); p["calculos"][0]["resultado"] = 25000
        with self.assertRaisesRegex(Bloqueo, "cálculo incorrecto"):
            engine.validar(p)

    def test_guion_igual_al_editorial(self):
        p = pieza(); p["escenas"][2]["voz"] = p["escenas"][2]["voz"].replace("ocho mil", "nueve mil")
        with self.assertRaisesRegex(Bloqueo, "no coincide"):
            engine.validar(p)


class Cierre(unittest.TestCase):
    def test_cierre_una_sola_vez(self):
        marca, _ = engine.validar(pieza())
        p1 = engine.con_cierre(pieza(), marca); p2 = engine.con_cierre(p1, marca)
        self.assertEqual(p2["escenas"][-1]["voz"].count("Información, no asesoría financiera."), 1)
        self.assertNotIn("Información", PIEZA["escenas"][-1]["voz"])  # no modifica el original


class Subtitulos(unittest.TestCase):
    def test_lineas_cortas_y_sin_perder_palabras(self):
        for sc in PIEZA["escenas"]:
            partes = engine.trozos(sc["voz"])
            for p in partes:
                self.assertLessEqual(len(p.split("\n")), 2)
                for linea in p.split("\n"): self.assertLessEqual(len(linea), 42, linea)
            self.assertEqual(" ".join(" ".join(partes).split()), sc["voz"])

    def test_srt_dentro_de_cada_escena_y_en_orden(self):
        marca, _ = engine.validar(pieza()); p = engine.con_cierre(pieza(), marca)
        with tempfile.TemporaryDirectory() as d:
            for i, sc in enumerate(p["escenas"]):
                engine.escribir_silencio(os.path.join(d, f"voz_{i+1}.wav"), engine.duracion_estimada(sc["voz"]))
            tms = engine.tiempos(p, d); texto = engine.srt(p, tms)
        def seg(x):
            h, m, s = x.replace(",", ".").split(":"); return int(h) * 3600 + int(m) * 60 + float(s)
        prev = 0
        for a, b in re.findall(r"(\d\d:\d\d:\d\d,\d{3}) --> (\d\d:\d\d:\d\d,\d{3})", texto):
            self.assertGreaterEqual(seg(a), prev - 1e-6); self.assertGreater(seg(b), seg(a)); prev = seg(b)
        self.assertLessEqual(prev, tms[-1][1])
        self.assertTrue(50 <= tms[-1][1] <= 65, tms[-1][1])  # 55–60 s pedidos, con margen por la estimación


class Multimarca(unittest.TestCase):
    def test_lcc_no_manda_tema_y_conserva_su_pie(self):
        marca, _ = engine.validar(pieza())
        d = engine.datos_motor(pieza(), marca)
        self.assertNotIn("tema", d); self.assertEqual(d["pie"], "lanaconcafe.com")
        self.assertNotIn("marca", engine.datos_carrusel(pieza(), marca))

    def test_marca_con_tema_lo_pasa_al_motor_y_al_carrusel(self):
        marca, _ = engine.validar(pieza())
        otra = json.loads(json.dumps(marca))
        otra["motor"]["tema"] = {"colores": {"ink": "#000"}, "fondo": "#fff"}
        otra["carrusel"]["textos"] = {"nombre": "OTRA", "mascota": False}
        self.assertEqual(engine.datos_motor(pieza(), otra)["tema"]["fondo"], "#fff")
        self.assertEqual(engine.datos_carrusel(pieza(), otra)["marca"]["nombre"], "OTRA")

    def test_el_motor_de_la_rama_admite_temas(self):
        self.assertIn("data.tema", open(os.path.join(engine.HISTORIA, "motor.html")).read())


class Portada(unittest.TestCase):
    def test_html_con_marca_y_titular(self):
        marca, _ = engine.validar(pieza())
        h = engine.html_portada(pieza(), marca, 1280, 720)
        self.assertIn("¿Cuánto necesitas para emergencias?", h)
        self.assertIn("lanaconcafe.com", h)
        self.assertIn(marca["colores"]["espresso"], h)


if __name__ == "__main__":
    unittest.main()


class ReelDiario(unittest.TestCase):
    """Modo reel (motor oficial de Lana con Café): candados antes de grabar."""
    REEL = json.load(open(os.path.join(engine.AQUI, "demos", "REEL-EJEMPLO.json")))

    def reel(self):
        return copy.deepcopy(self.REEL)

    def test_ejemplo_valido(self):
        self.assertEqual(engine.validar_reel(self.reel(), True)["id"], "lana-con-cafe")

    def test_sin_fuentes_bloquea(self):
        r = self.reel(); r["fuentes"] = []
        with self.assertRaisesRegex(Bloqueo, "sin fuentes"):
            engine.validar_reel(r, True)

    def test_fuente_sin_url_bloquea(self):
        r = self.reel(); r["fuentes"][0]["url"] = "condusef.gob.mx"
        with self.assertRaisesRegex(Bloqueo, "fuente incompleta"):
            engine.validar_reel(r, True)

    def test_compra_vende_bloquea(self):
        r = self.reel(); r["escenas"][2]["voz"] += " Hoy compra dólares."
        with self.assertRaisesRegex(Bloqueo, "compra"):
            engine.validar_reel(r, True)

    def test_componente_desconocido(self):
        r = self.reel(); r["escenas"][1]["comp"].append({"tipo": "holograma"})
        with self.assertRaisesRegex(Bloqueo, "componente desconocido"):
            engine.validar_reel(r, True)

    def test_color_suelto(self):
        r = self.reel(); r["escenas"][1]["comp"][0]["color"] = "#ff0000"
        with self.assertRaisesRegex(Bloqueo, "colores sueltos"):
            engine.validar_reel(r, True)

    def test_intencion_desconocida(self):
        r = self.reel(); r["escenas"][0]["intencion"] = "sorpresa"
        with self.assertRaisesRegex(Bloqueo, "intención desconocida"):
            engine.validar_reel(r, True)

    def test_sin_aviso_bloquea(self):
        r = self.reel(); r["escenas"][-1]["comp"] = [c for c in r["escenas"][-1]["comp"] if c["tipo"] != "firma"]
        r["escenas"][-1]["voz"] = "Gracias por ver."
        with self.assertRaisesRegex(Bloqueo, "aviso obligatorio"):
            engine.validar_reel(r, True)

    def test_fuente_en_pantalla(self):
        r = self.reel(); m = engine.validar_reel(r, True); d = engine.datos_reel(r, m)
        notas = [c["texto"] for c in d["escenas"][3]["comp"] if c["tipo"] == "nota"]
        self.assertTrue(any("CONDUSEF" in t for t in notas))
        self.assertIsNone(d["escenas"][0]["transicion"])


class VideoLargo(unittest.TestCase):
    """Formato 'largo' (domingo, 1920x1080, solo YouTube): tamaño, zona segura, subtítulos y capítulos."""
    LARGO = json.load(open(os.path.join(engine.AQUI, "demos", "LARGO-EJEMPLO.json")))

    def largo(self):
        return copy.deepcopy(self.LARGO)

    def test_ejemplo_valido_y_horizontal(self):
        r = self.largo(); m = engine.validar_reel(r, True); d = engine.datos_reel(r, m)
        self.assertEqual((d["w"], d["h"]), (1920, 1080))
        self.assertEqual(d["seguro"]["x1"], 1800)
        self.assertEqual(d["subtitulosY"], 850)

    def test_vertical_sigue_igual(self):
        r = copy.deepcopy(ReelDiario.REEL); m = engine.validar_reel(r, True); d = engine.datos_reel(r, m)
        self.assertEqual((d["w"], d["h"]), (1080, 1920))
        self.assertNotIn("subtitulosY", d)

    def test_capitulos_obligatorios(self):
        r = self.largo()
        for e in r["escenas"]:
            e.pop("capitulo", None)
        with self.assertRaisesRegex(Bloqueo, "capítulos"):
            engine.validar_reel(r, True)

    def test_primer_capitulo_en_escena_1(self):
        r = self.largo(); r["escenas"][0].pop("capitulo")
        with self.assertRaisesRegex(Bloqueo, "capítulos"):
            engine.validar_reel(r, True)

    def test_formato_desconocido(self):
        r = self.largo(); r["formato"] = "cuadrado"
        with self.assertRaisesRegex(Bloqueo, "formato desconocido"):
            engine.validar_reel(r, True)

    def test_texto_fuera_del_ancho(self):
        r = self.largo(); r["escenas"][1]["comp"].append({"tipo": "texto", "texto": "x", "x": 1500, "w": 500, "y": 300})
        with self.assertRaisesRegex(Bloqueo, "fuera del ancho seguro"):
            engine.validar_reel(r, True)
