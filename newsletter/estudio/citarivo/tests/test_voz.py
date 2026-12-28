"""Pruebas de la voz gratis (Kokoro). Las de texto no necesitan el modelo; la de audio se salta si no está descargado."""
import json, os, sys, tempfile, unittest
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
try:
    import num2words  # noqa: F401
    import voz_kokoro as vk
except ImportError:
    vk = None


@unittest.skipIf(vk is None, "falta num2words (pip install -r requirements-voz.txt)")
class TestNumerosAPalabras(unittest.TestCase):
    def caso(self, entrada, esperado):
        self.assertEqual(vk.numeros_a_palabras(entrada), esperado)

    def test_anio(self):
        self.caso("En 1993 le quitó 3 ceros", "En mil novecientos noventa y tres le quitó tres ceros")

    def test_miles_con_coma(self):
        self.caso("unos 10,580 al mes", "unos diez mil quinientos ochenta al mes")

    def test_pesos_con_centavos(self):
        self.caso("El dólar cerró en $19.91.", "El dólar cerró en diecinueve pesos con noventa y un centavos.")

    def test_un_peso(self):
        self.caso("$1", "un peso")

    def test_dolares(self):
        self.caso("Recarga desde US$5", "Recarga desde cinco dólares")
        self.caso("cuesta 5 USD", "cuesta cinco dólares")

    def test_porcentaje_decimal(self):
        self.caso("la tasa quedó en 6.25%", "la tasa quedó en seis punto veinticinco por ciento")
        self.caso("sube 7.05 %", "sube siete punto cero cinco por ciento")

    def test_porcentaje_entero(self):
        self.caso("un 10% más", "un diez por ciento más")

    def test_fecha(self):
        self.caso("el FIX del 24/12", "el FIX del veinticuatro de diciembre")
        self.caso("desde el 1/1/2027", "desde el primero de enero de dos mil veintisiete")

    def test_apocope(self):
        self.caso("31000 personas", "treinta y un mil personas")
        self.caso("21 pesos", "veintiún pesos")
        self.caso("1000000 de pesos", "un millón de pesos")

    def test_sin_numeros_no_cambia(self):
        self.caso("Cuéntame en los comentarios.", "Cuéntame en los comentarios.")


MODELO = vk is not None and all(os.path.exists(os.path.join(vk.CACHE, n)) for n in vk.ARCHIVOS)


@unittest.skipUnless(MODELO, "el modelo Kokoro no está descargado (se baja solo la primera vez que se usa)")
class TestAudio(unittest.TestCase):
    def test_reel_deja_una_voz_por_escena(self):
        with tempfile.TemporaryDirectory() as d:
            reel = os.path.join(d, "r.json")
            json.dump({"id": "PRUEBA", "escenas": [{"voz": "¿Sabías que en 1993 el peso perdió tres ceros?"}, {"voz": "Cuéntame en los comentarios."}]}, open(reel, "w"))
            reg = vk.voces_de(reel, os.path.join(d, "voces"))
            self.assertEqual(reg["costo_usd"], 0)
            self.assertEqual(len(reg["duraciones_s"]), 2)
            import soundfile as sf
            for i in (1, 2):
                info = sf.info(os.path.join(d, "voces", f"voz_{i}.wav"))
                self.assertEqual((info.samplerate, info.channels), (48000, 1))
                self.assertGreater(info.duration, 1.0)
                x, _ = sf.read(os.path.join(d, "voces", f"voz_{i}.wav"))
                self.assertLess(abs(x).max(), 0.97)  # pico ≤ −0.3 dB


if __name__ == "__main__":
    unittest.main()
