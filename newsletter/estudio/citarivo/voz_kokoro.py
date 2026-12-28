"""Voz gratis para los videos: Kokoro, voz «Dora» (mujer, español latino). Elegida por el dueño el 27/12/2026.

Genera voces/<id>/voz_1.wav, voz_2.wav… (una por escena, 48 kHz mono) y REGISTRO.json, que es justo lo que
`engine.py reel` y `engine.py pieza` buscan. No gasta créditos: corre en el mismo servidor (CPU), sin internet
salvo la primera vez, cuando descarga el modelo (~350 MB) de las versiones públicas de kokoro-onnx en GitHub.

Uso:
    python3 voz_kokoro.py <reel_o_pieza.json>            # deja voces/<id>/voz_N.wav
    python3 voz_kokoro.py <reel.json> --salida <carpeta>  # en otra carpeta
    python3 voz_kokoro.py <reel.json> --raw <carpeta>     # raw0.wav, raw1.wav… para scripts/voz.sh (motor_video.py)
    python3 voz_kokoro.py --texto "Hola" --salida <carpeta>

Requiere: pip install kokoro-onnx soundfile num2words   (ver requirements-voz.txt)
Licencia: código y modelo Kokoro-82M con Apache 2.0 (uso comercial permitido).
"""
import argparse, hashlib, json, os, re, subprocess, sys, tempfile, time, urllib.request

AQUI = os.path.dirname(os.path.abspath(__file__))
VOZ = "ef_dora"          # mujer; em_alex es la versión de hombre
IDIOMA = "es-419"        # pronunciación latinoamericana (seseo: "diez" suena "dies")
VELOCIDAD = 1.05         # la misma de la muestra que eligió el dueño
PICO_DB = -1.5           # el motor exige max_volume ≤ −0.3 dB en el video final
CACHE = os.environ.get("KOKORO_DIR", os.path.expanduser("~/.cache/lanaconcafe/kokoro"))
BASE = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/"
ARCHIVOS = {
    "kokoro-v1.0.onnx": "7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5",
    "voices-v1.0.bin": "bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d",
}

# ---------------------------------------------------------------- números a palabras
# Kokoro (y cualquier voz) lee mejor "mil novecientos noventa y tres" que "1993"; el MANUAL ya pide
# "números escritos como se pronuncian". Esto lo hace solo, para que un guion con cifras no salga mal leído.
MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
SUST = r"(mil|millón|millones|pesos?|dólares|dólar|centavos?|años?|meses|mes|días?|semanas?|horas?|minutos?|veces|personas|puntos?)"


def _n(x):
    from num2words import num2words
    return num2words(int(x), lang="es")


def _apocope(t):
    """num2words dice "treinta y uno mil"; en español es "treinta y un mil", "veintiún pesos", "un millón"."""
    t = re.sub(r"\bveintiuno(?= " + SUST + r"\b)", "veintiún", t)
    t = re.sub(r"\buno(?= " + SUST + r"\b)", "un", t)
    return t


def _entero(s):
    return _n(s.replace(",", ""))


def _decimal(ent, dec):
    """6.25 → "seis punto veinticinco"; 7.05 → "siete punto cero cinco"."""
    ceros = len(dec) - len(dec.lstrip("0"))
    resto = dec.lstrip("0")
    return _entero(ent) + " punto " + " ".join(["cero"] * ceros + ([_n(resto)] if resto else []))


def _dinero(ent, dec, moneda):
    sing, plur = {"pesos": ("peso", "pesos"), "dólares": ("dólar", "dólares")}[moneda]
    e = int(ent.replace(",", ""))
    txt = f"{_entero(ent)} {sing if e == 1 else plur}"
    if dec and int(dec.ljust(2, "0")[:2]):
        c = int(dec.ljust(2, "0")[:2])
        txt += f" con {_n(c)} centavo" + ("" if c == 1 else "s")
    return txt


NUM = r"\d{1,3}(?:,\d{3})+|\d+"


def numeros_a_palabras(texto):
    t = texto
    # fechas 24/12/2026 o 24/12
    def fecha(m):
        d, mes, a = int(m.group(1)), int(m.group(2)), m.group(3)
        if not (1 <= mes <= 12 and 1 <= d <= 31):
            return m.group(0)
        s = f"{'primero' if d == 1 else _n(d)} de {MESES[mes - 1]}"
        return s + (f" de {_n(a)}" if a else "")
    t = re.sub(r"\b(\d{1,2})/(\d{1,2})(?:/(\d{4}))?\b", fecha, t)
    # dinero: US$1,234.50 / USD 5 / $19.91 (pesos por defecto: la audiencia es de México)
    t = re.sub(r"(?:US\$|USD\s?)\s?(" + NUM + r")(?:\.(\d+))?", lambda m: _dinero(m.group(1), m.group(2), "dólares"), t)
    t = re.sub(r"\$\s?(" + NUM + r")(?:\.(\d+))?(?:\s?(?:MXN|pesos))?", lambda m: _dinero(m.group(1), m.group(2), "pesos"), t)
    t = re.sub(r"(" + NUM + r")(?:\.(\d+))?\s?(?:USD|dólares)\b", lambda m: _dinero(m.group(1), m.group(2), "dólares"), t)
    # porcentajes y decimales
    t = re.sub(r"(" + NUM + r")\.(\d+)\s?%", lambda m: _decimal(m.group(1), m.group(2)) + " por ciento", t)
    t = re.sub(r"(" + NUM + r")\s?%", lambda m: _entero(m.group(1)) + " por ciento", t)
    t = re.sub(r"(?<![\d.])(" + NUM + r")\.(\d+)(?![\d.])", lambda m: _decimal(m.group(1), m.group(2)), t)
    # enteros que quedan (1993, 10,580, 3)
    t = re.sub(r"(?<![\d.])(" + NUM + r")(?![\d.])", lambda m: _entero(m.group(1)), t)
    return _apocope(t)


# ---------------------------------------------------------------- modelo
def asegurar_modelo(carpeta=CACHE):
    """Descarga los 2 archivos del modelo una sola vez y verifica su huella (sha256)."""
    os.makedirs(carpeta, exist_ok=True)
    for nombre, huella in ARCHIVOS.items():
        ruta = os.path.join(carpeta, nombre)
        if not (os.path.exists(ruta) and _sha256(ruta) == huella):
            tmp = ruta + ".parcial"
            print(f"descargando {nombre}…", file=sys.stderr)
            urllib.request.urlretrieve(BASE + nombre, tmp)
            if _sha256(tmp) != huella:
                os.remove(tmp)
                raise SystemExit(f"{nombre}: la huella no coincide; no se usa el archivo")
            os.replace(tmp, ruta)
    return os.path.join(carpeta, "kokoro-v1.0.onnx"), os.path.join(carpeta, "voices-v1.0.bin")


def _sha256(ruta):
    h = hashlib.sha256()
    with open(ruta, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


_KOKORO = None


def sintetizar(texto, destino, voz=VOZ, velocidad=VELOCIDAD):
    """Escribe `destino` (wav 48 kHz mono, pico a −1.5 dB) y devuelve su duración en segundos."""
    global _KOKORO
    import numpy as np, soundfile as sf
    if _KOKORO is None:
        from kokoro_onnx import Kokoro
        _KOKORO = Kokoro(*asegurar_modelo())
    audio, sr = _KOKORO.create(numeros_a_palabras(texto), voice=voz, speed=velocidad, lang=IDIOMA)
    audio = np.asarray(audio, dtype="float32")
    pico = float(np.abs(audio).max() or 1.0)
    audio = audio * (10 ** (PICO_DB / 20) / pico)
    with tempfile.TemporaryDirectory() as d:
        crudo = os.path.join(d, "crudo.wav")
        sf.write(crudo, audio, sr)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", crudo, "-ar", "48000", "-ac", "1", destino], check=True)
    return round(len(audio) / sr, 2)


def voces_de(ruta_json, salida=None, raw=False, voz=VOZ):
    """Una voz por escena del reel o pieza. Devuelve el registro que también se guarda en REGISTRO.json."""
    obra = json.load(open(ruta_json))
    salida = salida or os.path.join(AQUI, "voces", obra["id"])
    os.makedirs(salida, exist_ok=True)
    t0, durs = time.time(), []
    for i, sc in enumerate(obra["escenas"]):
        nombre = f"raw{i}.wav" if raw else f"voz_{i + 1}.wav"
        durs.append(sintetizar(sc["voz"], os.path.join(salida, nombre), voz=voz))
    reg = {"proveedor": "Kokoro-82M (local, gratis)", "voz": voz, "idioma": IDIOMA, "velocidad": VELOCIDAD,
           "costo_usd": 0, "duraciones_s": durs, "segundos_de_maquina": round(time.time() - t0, 1),
           "autorizacion": "Voz elegida por el dueño el 27/12/2026 (Kokoro mujer)."}
    json.dump(reg, open(os.path.join(salida, "REGISTRO.json"), "w"), ensure_ascii=False, indent=1)
    return reg


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("json", nargs="?", help="reel o pieza (.json) con escenas[].voz")
    ap.add_argument("--salida"); ap.add_argument("--raw", metavar="CARPETA")
    ap.add_argument("--texto"); ap.add_argument("--voz", default=VOZ)
    a = ap.parse_args()
    if a.texto:
        os.makedirs(a.salida or ".", exist_ok=True)
        print(sintetizar(a.texto, os.path.join(a.salida or ".", "voz.wav"), voz=a.voz), "s")
    elif a.json:
        print(json.dumps(voces_de(a.json, a.raw or a.salida, raw=bool(a.raw), voz=a.voz), ensure_ascii=False, indent=1))
    else:
        ap.print_help()
