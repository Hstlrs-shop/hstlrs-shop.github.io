# Cafecito, la presentadora de Lana con Café (aprobada por el dueño el 28/11/2026).
# Es una imagen hecha con IA (vidIQ), por eso siempre va con la etiqueta "Imagen hecha con IA".
#
#   python3 presentadora.py prep <clip.mp4>     → crea presentadora.webm (recorte con transparencia, ida y vuelta)
#   python3 presentadora.py demo <video.mp4> <voz.wav> <salida.mp4>   → prueba encima de un video ya hecho
#
# motor_video.py la dibuja en cada cuadro (PRESENTADORA=0 para quitarla): abajo a la derecha, DEBAJO de los textos
# y tarjetas de la escena (nunca tapa un dato), rebota al ritmo de la voz y se despide al entrar la última escena (QR).
import os, subprocess, sys, wave
import numpy as np
from PIL import Image, ImageDraw, ImageFont

D = os.path.dirname(os.path.abspath(__file__))
ASSET = os.path.join(D, "presentadora.webm")
FPS, W, H = 30, 1080, 1920
BW, BH = 300, 300            # caja de la presentadora (personaje + etiqueta)
BX, BY = 960 - BW, 1625 - BH # abajo a la derecha: deja libres los 120 px de los botones de Instagram/TikTok,
                             # termina arriba de los créditos (y=1640) y no tapa títulos, pastillas ni gráficas
PH = 230                     # alto del personaje en pantalla
MUT = (207, 198, 186)

def _mask(im):
    import cv2
    hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV); h, s, v = hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2]
    fondo = ((h <= 14) & (s > 150) & (v < 140)) | (v < 45)  # fondo café rojizo y el vapor encima
    a = (~fondo).astype(np.uint8) * 255
    a = cv2.morphologyEx(a, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(a); a = np.where(lab == 1 + np.argmax(st[1:, 4]), 255, 0).astype(np.uint8)
    hh, ww = a.shape; ff = a.copy(); cv2.floodFill(ff, np.zeros((hh + 2, ww + 2), np.uint8), (0, 0), 255); holes = cv2.bitwise_not(ff)
    ys, xs = np.where(a > 0); y0, y1 = ys.min(), ys.max(); area = (y1 - y0) * (xs.max() - xs.min())
    n, lab, st, cen = cv2.connectedComponentsWithStats(holes)
    for i in range(1, n):  # rellena ojos, boca y café; deja abierto el hueco del asa
        if st[i, 4] < 0.01 * area or cen[i][1] < y0 + 0.3 * (y1 - y0): a[lab == i] = 255
    a = cv2.erode(a, np.ones((3, 3), np.uint8)); return cv2.GaussianBlur(a, (5, 5), 0)

def prep(clip):
    import cv2
    cap = cv2.VideoCapture(clip); fr = []
    while True:
        ok, im = cap.read()
        if not ok: break
        r = cv2.cvtColor(im, cv2.COLOR_BGR2RGBA); r[:, :, 3] = _mask(im); fr.append(r)
    al = np.stack([f[:, :, 3] for f in fr]).max(0); ys, xs = np.where(al > 10)
    box = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
    seq = [Image.fromarray(f).crop(box) for f in fr]; seq = seq + seq[-2:0:-1]  # ida y vuelta: el bucle no brinca
    w = round(seq[0].width * PH / seq[0].height) // 2 * 2
    os.makedirs(os.path.dirname(ASSET), exist_ok=True)
    p = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", f"{w}x{PH}", "-r", "24", "-i", "-",
                          "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-b:v", "0", "-crf", "30", "-auto-alt-ref", "0", ASSET], stdin=subprocess.PIPE)
    for im in seq: p.stdin.write(im.resize((w, PH), Image.LANCZOS).tobytes())
    p.stdin.close(); p.wait(); print(ASSET, len(seq), "cuadros", f"{w}x{PH}", os.path.getsize(ASSET) // 1024, "KB")

def _frames():
    info = subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", ASSET]).decode().strip()
    w, h = map(int, info.split(","))
    raw = subprocess.check_output(["ffmpeg", "-loglevel", "error", "-c:v", "libvpx-vp9", "-i", ASSET, "-f", "rawvideo", "-pix_fmt", "rgba", "-"])
    n = len(raw) // (w * h * 4); a = np.frombuffer(raw, np.uint8)[: n * w * h * 4].reshape(n, h, w, 4)
    return [Image.fromarray(x) for x in a]

def _envelope(wav, n):  # volumen de la voz por cuadro (0..1), suavizado
    with wave.open(wav) as f:
        sr, ch = f.getframerate(), f.getnchannels(); x = np.frombuffer(f.readframes(f.getnframes()), np.int16).astype(np.float32)
    if ch > 1: x = x.reshape(-1, ch).mean(1)
    hop = sr / FPS; e = np.array([np.sqrt(np.mean(x[int(i * hop):int((i + 1) * hop)] ** 2)) if int(i * hop) < len(x) else 0 for i in range(n)])
    e = e / (np.percentile(e[e > 0], 95) if (e > 0).any() else 1); e = np.clip(e, 0, 1)
    out = np.zeros(n); k = 0.0
    for i in range(n): k = max(e[i], k * 0.75); out[i] = k  # sube rápido, baja suave
    return out

def _font():
    try:
        f = ImageFont.truetype(os.environ.get("FONT", os.path.join(D, "font", "bg.ttf")), 28); f.set_variation_by_name("SemiBold"); return f
    except Exception: return ImageFont.load_default()

def caja(fr, font, t, e, vis):
    """Imagen BW×BH con la presentadora en el instante t (s), volumen de voz e (0..1) y visibilidad vis (0..1)."""
    box = Image.new("RGBA", (BW, BH))
    if vis <= 0: return box
    m = fr[int(t * 24) % len(fr)]
    sx, sy = 1 - 0.02 * e, 1 + 0.045 * e          # se estira un poquito cuando habla
    m = m.resize((int(m.width * sx), int(m.height * sy)), Image.BILINEAR).rotate(2.5 * np.sin(t * 2.1) * (0.4 + e), Image.BICUBIC, expand=True)
    box.alpha_composite(m, ((BW - m.width) // 2, max(0, BH - 44 - m.height - int(8 * e))))
    d = ImageDraw.Draw(box); tw = d.textlength("Imagen hecha con IA", font=font)
    d.text(((BW - tw) / 2, BH - 34), "Imagen hecha con IA", font=font, fill=MUT, stroke_width=2, stroke_fill=(18, 11, 7))
    if vis < 1: box.putalpha(Image.eval(box.getchannel("A"), lambda a: int(a * vis)))
    return box

class Presentadora:  # la usa motor_video.py: se dibuja entre el fondo y el contenido de cada escena
    def __init__(s): s.fr, s.font, s.env = _frames(), _font(), {}
    def draw(s, im, wav, key, t, vis, delay=0.25):
        if key not in s.env:
            with wave.open(wav) as f: n = int(f.getnframes() / f.getframerate() * FPS) + FPS
            s.env[key] = _envelope(wav, n)
        env = s.env[key]; i = int(round((t - delay) * FPS)); e = env[i] if 0 <= i < len(env) else 0.0
        im.alpha_composite(caja(s.fr, s.font, t + 3.1 * hash(key) % 7, e, vis), (BX, BY))

def overlay(wav, total, hide_from, out):
    """Video con transparencia (caja BW×BH) de la presentadora para encimarlo en (BX, BY): solo para la demo."""
    fr, font = _frames(), _font(); n = int(round(total * FPS)); env = _envelope(wav, n)
    p = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", f"{BW}x{BH}", "-r", str(FPS), "-i", "-",
                          "-c:v", "qtrle", out], stdin=subprocess.PIPE)
    for i in range(n):
        t = i / FPS; vis = min(1, t / 0.4) * (1 - min(1, max(0, (t - hide_from) / 0.4)))
        p.stdin.write(caja(fr, font, t, env[i], vis).tobytes())
    p.stdin.close(); p.wait()

def encima(video, mov, out):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", video, "-i", mov, "-filter_complex", f"[0:v][1:v]overlay={BX}:{BY}:shortest=1[v]",
                    "-map", "[v]", "-c:v", "libx264", "-crf", "16", "-preset", "veryfast", "-pix_fmt", "yuv420p", out], check=True)

if __name__ == "__main__":
    if sys.argv[1] == "prep": prep(sys.argv[2])
    elif sys.argv[1] == "demo":
        video, wav, out = sys.argv[2:5]
        T = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", video]))
        hide = float(os.environ.get("HIDE", T - 6)); overlay(wav, T, hide, out + ".mov"); encima(video, out + ".mov", out)
