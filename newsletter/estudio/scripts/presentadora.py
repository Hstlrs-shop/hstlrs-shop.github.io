# Cafecito, la presentadora de Lana con Café (aprobada por el dueño el 28/11/2026).
# Es una imagen hecha con IA (vidIQ), por eso siempre va con la etiqueta "Imagen hecha con IA".
#
# Está "armada" como un títere a partir de una sola imagen (presentadora.png):
#   · la boca se abre y se cierra con cada sílaba de la voz (volumen cuadro por cuadro),
#   · parpadea cada 2–5 s, respira, se estira un poquito al hablar fuerte
#   · y mueve el brazo al ritmo de lo que dice.
#
#   python3 presentadora.py demo <video.mp4> <voz.wav> <salida.mp4>   → prueba encima de un video ya hecho
#
# motor_video.py la dibuja en cada cuadro (PRESENTADORA=0 para quitarla): abajo a la derecha, DEBAJO de los textos
# y tarjetas de la escena (nunca tapa un dato), y se despide al entrar la última escena (QR).
import os, subprocess, sys, wave
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

D = os.path.dirname(os.path.abspath(__file__))
ASSET = os.path.join(D, "presentadora.png")
FPS = 30
BW, BH = 300, 330            # caja de la presentadora (personaje + etiqueta)
BX, BY = 960 - BW, 1630 - BH # abajo a la derecha: deja libres los 120 px de los botones de Instagram/TikTok
PW = 290                     # ancho del personaje en pantalla
MUT = (207, 198, 186)
# Puntos de la imagen original (640×604)
OJOS = [(234, 233), (356, 255)]; OJO_R = (29, 33)
BOCA = (289, 311); BOCA_CAJA = (240, 287, 338, 334)
HOMBRO = (150, 232)
DARK = (58, 28, 16, 255); LENGUA = (226, 118, 110, 255); DIENTES = (250, 246, 238, 255)

def _font():
    try:
        f = ImageFont.truetype(os.environ.get("FONT", os.path.join(D, "font", "bg.ttf")), 28); f.set_variation_by_name("SemiBold"); return f
    except Exception: return ImageFont.load_default()

def _envelopes(wav, n):
    """Por cuadro: 'boca' (rápida, sigue las sílabas) y 'cuerpo' (lenta, sigue la energía de la frase). 0..1"""
    with wave.open(wav) as f:
        sr, ch = f.getframerate(), f.getnchannels(); x = np.frombuffer(f.readframes(f.getnframes()), np.int16).astype(np.float32)
    if ch > 1: x = x.reshape(-1, ch).mean(1)
    hop = sr / FPS
    e = np.array([np.sqrt(np.mean(x[int(i * hop):int((i + 1) * hop)] ** 2)) if int((i + 1) * hop) <= len(x) else 0.0 for i in range(n)])
    ref = np.percentile(e[e > 0], 90) if (e > 0).any() else 1.0; e = np.clip(e / ref, 0, 1.2)
    boca, cuerpo = np.zeros(n), np.zeros(n); b = c = 0.0
    for i in range(n):
        tgt = np.clip((e[i] - 0.10) / 0.75, 0, 1)
        b += (tgt - b) * (0.75 if tgt > b else 0.55); boca[i] = b      # abre rápido, cierra rápido: se ven las sílabas
        c += (e[i] - c) * 0.08; cuerpo[i] = min(c, 1)                 # energía lenta de la frase
    return boca, cuerpo

class Presentadora:
    def __init__(s):
        import cv2
        im = Image.open(ASSET).convert("RGBA"); s.W, s.H = im.size; s.font = _font(); s.env = {}
        a = np.array(im)
        # 1) brazo en su propia capa (todo lo que está a la izquierda del cuerpo, arriba del plato)
        yy, xx = np.mgrid[0:s.H, 0:s.W]; edge = np.where(yy < 190, 148, 148 + (yy - 190) * 0.2)
        arm = (xx < edge) & (yy < 255); s.arm = Image.fromarray(np.where(arm[..., None], a, 0).astype(np.uint8))
        body = a.copy(); body[arm] = 0
        # 2) borrar la sonrisa pintada (se rellena con la cerámica de alrededor) para dibujar la boca que habla
        x0, y0, x1, y1 = BOCA_CAJA; rgb = cv2.cvtColor(np.ascontiguousarray(body[:, :, :3]), cv2.COLOR_RGB2BGR)
        hsv = cv2.cvtColor(rgb, cv2.COLOR_BGR2HSV); m = np.zeros((s.H, s.W), np.uint8)
        m[y0:y1, x0:x1] = (hsv[y0:y1, x0:x1, 2] < 170).astype(np.uint8) * 255
        m = cv2.dilate(m, np.ones((7, 7), np.uint8)); rgb = cv2.inpaint(rgb, m, 9, cv2.INPAINT_TELEA)
        body[:, :, :3] = cv2.cvtColor(rgb, cv2.COLOR_BGR2RGB); s.body = Image.fromarray(body)
        # 3) ojos en su propia capa: el cuerpo queda "sin ojos" (rellenado) y al parpadear el ojo se aplasta hacia abajo
        s.ojos = []
        for x, y in OJOS:
            rx, ry = OJO_R[0] + 5, OJO_R[1] + 5
            em = Image.new("L", (s.W, s.H)); ImageDraw.Draw(em).ellipse((x - rx, y - ry, x + rx, y + ry), fill=255)
            patch = s.body.crop((x - rx, y - ry, x + rx, y + ry)); pm = em.crop((x - rx, y - ry, x + rx, y + ry)).filter(ImageFilter.GaussianBlur(1.5))
            patch.putalpha(pm); s.ojos.append((x, y, rx, ry, patch))
            m = cv2.dilate(np.array(em), np.ones((5, 5), np.uint8)); rgb = cv2.inpaint(rgb, m, 15, cv2.INPAINT_TELEA)
        s.sin_ojos = Image.fromarray(np.dstack([cv2.cvtColor(rgb, cv2.COLOR_BGR2RGB), body[:, :, 3]]))
        s.blinks = s._blinks()

    def _blinks(s):  # parpadeos a intervalos naturales (2–5 s), a veces dobles
        rng = np.random.default_rng(7); t, out = 0.8, []
        while t < 600:
            out.append(t)
            if rng.random() < 0.18: out.append(t + 0.32)
            t += rng.uniform(2.0, 5.0)
        return np.array(out)

    def _cierre(s, t):
        k = np.searchsorted(s.blinks, t) - 1
        if k < 0: return 0.0
        d = t - s.blinks[k]; return float(np.clip(1 - abs(d - 0.08) / 0.08, 0, 1)) if d < 0.16 else 0.0

    def _boca(s, d, o, var):
        cx, cy = BOCA
        if o < 0.08:  # boca cerrada: la sonrisa de siempre
            d.arc((cx - 42, cy - 34, cx + 42, cy + 18), 25, 155, fill=DARK, width=10); return
        w = 70 - 16 * var * o; h = 8 + 34 * o
        top = [(cx - w / 2 + w * i / 20, cy - 6 + 5 * np.sin(np.pi * i / 20)) for i in range(21)]
        bot = [(cx + w / 2 - w * i / 20, cy - 6 + h * np.sin(np.pi * i / 20) ** 0.8) for i in range(21)]
        d.polygon(top + bot, fill=DARK)
        if o > 0.35: d.ellipse((cx - w * 0.28, cy - 6 + h * 0.55, cx + w * 0.28, cy - 6 + h * 1.02), fill=LENGUA)
        if o > 0.5: d.polygon([(x, y + 1) for x, y in top] + [(x, y + 6) for x, y in reversed(top)], fill=DIENTES)
        d.line(top + bot + [top[0]], fill=DARK, width=4, joint="curve")

    def _ojos(s, im, c):
        if c <= 0: return
        base = s.sin_ojos; d = ImageDraw.Draw(im)
        for x, y, rx, ry, patch in s.ojos:
            im.paste(base.crop((x - rx, y - ry, x + rx, y + ry)), (x - rx, y - ry))          # quita el ojo abierto
            if c < 0.75:                                                                     # se aplasta hacia abajo
                h = max(2, int(patch.height * (1 - c))); sq = patch.resize((patch.width, h), Image.BICUBIC)
                im.alpha_composite(sq, (x - rx, y + ry - h - int(ry * 0.35 * c)))
            else:                                                                            # ojito cerrado
                d.arc((x - rx + 8, y - 6, x + rx - 8, y + 22), 200, 340, fill=DARK, width=5)

    def pose(s, t, o, e):
        """Personaje (640×604) en el instante t con boca o (0..1) y energía e (0..1)."""
        im = s.body.copy(); d = ImageDraw.Draw(im)
        var = 0.5 + 0.5 * np.sin(t * 7.3) * np.sin(t * 3.1)            # la forma de la boca cambia entre sílabas
        s._boca(d, o, var); s._ojos(im, s._cierre(t))
        ang = 9 * np.sin(t * 2.4) * (0.35 + 0.65 * e) + 6 * o * np.sin(t * 5.0)   # el brazo acompaña lo que dice
        out = Image.new("RGBA", (s.W, s.H)); out.alpha_composite(s.arm.rotate(ang, Image.BICUBIC, center=HOMBRO)); out.alpha_composite(im)
        return out

    def caja(s, t, o, e, vis):
        box = Image.new("RGBA", (BW, BH))
        if vis <= 0: return box
        p = s.pose(t, o, e)
        resp = 0.012 * np.sin(t * 2 * np.pi / 3.2)                     # respira
        sx = PW / s.W * (1 - 0.6 * resp); sy = PW / s.W * (1 + resp + 0.025 * e)
        p = p.resize((int(s.W * sx), int(s.H * sy)), Image.LANCZOS)
        box.alpha_composite(p, ((BW - p.width) // 2, max(0, BH - 40 - p.height - int(4 * e))))
        dd = ImageDraw.Draw(box); tw = dd.textlength("Imagen hecha con IA", font=s.font)
        dd.text(((BW - tw) / 2, BH - 34), "Imagen hecha con IA", font=s.font, fill=MUT, stroke_width=2, stroke_fill=(18, 11, 7))
        if vis < 1: box.putalpha(Image.eval(box.getchannel("A"), lambda v: int(v * vis)))
        return box

    def draw(s, im, wav, key, t, vis, delay=0.25):
        if key not in s.env:
            with wave.open(wav) as f: n = int(f.getnframes() / f.getframerate() * FPS) + FPS
            s.env[key] = _envelopes(wav, n)
        boca, cuerpo = s.env[key]; i = int(round((t - delay) * FPS))
        o, e = (boca[i], cuerpo[i]) if 0 <= i < len(boca) else (0.0, 0.0)
        im.alpha_composite(s.caja(t + 1.7 * (key % 5), o, e, vis), (BX, BY))

def demo(video, wav, out, hide_from):
    P = Presentadora(); T = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", video]))
    n = int(T * FPS); boca, cuerpo = _envelopes(wav, n)
    p = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", f"{BW}x{BH}", "-r", str(FPS), "-i", "-", "-c:v", "qtrle", out + ".mov"], stdin=subprocess.PIPE)
    for i in range(n):
        t = i / FPS; vis = min(1, t / 0.4) * (1 - min(1, max(0, (t - hide_from) / 0.4)))
        p.stdin.write(P.caja(t, boca[i], cuerpo[i], vis).tobytes())
    p.stdin.close(); p.wait()
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", video, "-i", out + ".mov", "-filter_complex", f"[0:v][1:v]overlay={BX}:{BY}:shortest=1[v]",
                    "-map", "[v]", "-c:v", "libx264", "-crf", "16", "-preset", "veryfast", "-pix_fmt", "yuv420p", out], check=True)

if __name__ == "__main__":
    if sys.argv[1] == "demo": demo(sys.argv[2], sys.argv[3], sys.argv[4], float(os.environ.get("HIDE", "1e9")))
