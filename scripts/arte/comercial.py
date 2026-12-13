"""Cuadros iniciales del comercial: cambia el estampado de la espalda por los diseños originales de la tienda.
Uso: python3 scripts/arte/comercial.py"""
import os
import cv2, numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ESC = ROOT + "/docs/comercial/escenas/"
ART = ROOT + "/assets/print/"
OUT = ROOT + "/docs/comercial/"
UP = 3  # se amplía 3x para que la IA de video tenga más detalle

# escena, diseño, caja del estampado viejo (x0,y0,x1,y1), centro y ancho del diseño nuevo, prenda clara?
SHOTS = [
    ("c1-3", "real-ajolote.png", (115, 150, 345, 360), (215, 262, 165), False, "cuadro-1-ajolote"),
    ("c2-4", "real-jaguar.png", (130, 100, 260, 300), (198, 212, 108), False, "cuadro-2-jaguar"),
    ("c1-7", "real-ola.png", (55, 135, 245, 310), (150, 228, 175), True, "cuadro-3-ola"),
]
# más fotos con modelo para Instagram (no forman parte del comercial)
EXTRA = [
    ("c2-9", "escalera-espalda.png", (150, 150, 315, 305), (232, 238, 125), False, "modelo-escalera"),
    ("c2-7-sin-logo", "real-calavera.png", (176, 136, 302, 318), (240, 236, 118), True, "modelo-calavera"),
    ("c3-4", "topografia-espalda.png", (18, 212, 228, 388), (118, 300, 150), False, "modelo-topografia"),
]


def composite(scene, art, box, place, light, name):
    """Se trabaja a la resolución original de la foto para que el diseño tenga la misma nitidez,
    se deforma con las arrugas de la tela, toma su luz y su textura, y al final se amplía todo junto."""
    im = cv2.imread(ESC + scene + ".jpg")
    x0, y0, x1, y1 = box
    g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY).astype(np.int16)
    region = g[y0:y1, x0:x1]
    base = np.median(region)
    m = np.zeros(g.shape, np.uint8)
    m[y0:y1, x0:x1] = (np.abs(region - base) > (12 if light else 22)).astype(np.uint8) * 255
    if light:  # en tela clara se rellena toda la caja desde la tela de alrededor
        m[y0:y1, x0:x1] = 255
    m = cv2.dilate(m, np.ones((3, 3), np.uint8), iterations=2)
    clean = cv2.inpaint(im, m, 5, cv2.INPAINT_TELEA)
    # luz y arrugas de la tela
    lum = cv2.cvtColor(clean, cv2.COLOR_BGR2GRAY).astype(np.float32)
    soft = cv2.GaussianBlur(lum, (0, 0), 1.2)
    ref = np.median(soft[y0:y1, x0:x1])
    shade = np.clip(soft / max(ref, 1), 0.45, 1.4)
    # diseño a la escala de la foto (un poco suave, como impreso en algodón)
    a = Image.open(ART + art).convert("RGBA"); a = a.crop(a.getbbox())
    cx, cy, w = place
    h = int(a.height * w / a.width)
    arr = cv2.resize(np.asarray(a), (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    arr = cv2.GaussianBlur(arr, (0, 0), 0.45)
    px, py = int(cx - w / 2), int(cy - h / 2)
    # deformación con las arrugas: el diseño se mueve con los pliegues de la tela
    hp = soft - cv2.GaussianBlur(lum, (0, 0), 7)
    gy, gx = np.gradient(cv2.GaussianBlur(hp, (0, 0), 2))
    gx, gy = gx[py:py + h, px:px + w], gy[py:py + h, px:px + w]
    mx, my = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32))
    arr = cv2.remap(arr, (mx + 0.9 * gx).astype(np.float32), (my + 0.9 * gy).astype(np.float32),
                    cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)
    rgb, al = arr[..., :3][..., ::-1], arr[..., 3:] * 0.9
    if art.startswith(("topografia", "escalera")):  # líneas finas: se pierden al reducir, se refuerzan
        al = np.clip(al * 1.8, 0, 0.92)
    # solo se imprime sobre la tela: el cabello, los brazos y el fondo quedan encima
    gl = lum[py:py + h, px:px + w]
    cloth = (gl > base * 0.7) if light else (gl < max(base * 1.8, 45))
    cloth = cv2.GaussianBlur(cloth.astype(np.float32), (0, 0), 0.8)
    al = al * cloth[..., None]
    out = clean.astype(np.float32) / 255
    tile = out[py:py + h, px:px + w]
    sh = shade[py:py + h, px:px + w][..., None]
    # textura del algodón y color de la luz del lugar
    rng = np.random.default_rng(7)
    weave = 1 - 0.10 * cv2.GaussianBlur(rng.random((h, w)).astype(np.float32), (0, 0), 0.6)[..., None]
    tint = np.array(cv2.mean(clean[max(0, py - 40):py + h + 40, max(0, px - 40):px + w + 40])[:3], np.float32) / 255
    gray = rgb.mean(axis=2, keepdims=True)
    rgb = gray + (rgb - gray) * 0.88          # la tinta se ve menos saturada que en pantalla
    rgb = rgb * 0.9 + tint * 0.1
    if light:  # tinta sobre tela clara: se multiplica con la tela
        ink = tile * rgb * weave
    else:      # tinta sobre tela oscura: recibe la luz y las sombras de la tela
        ink = rgb * sh * 0.86 * weave
    out[py:py + h, px:px + w] = tile * (1 - al) + ink * al
    out = (np.clip(out, 0, 1) * 255).astype(np.uint8)
    # se amplía la foto completa de una sola vez y se le pone grano parejo
    big = cv2.resize(out, None, fx=UP, fy=UP, interpolation=cv2.INTER_LANCZOS4).astype(np.float32)
    big += np.random.default_rng(1).normal(0, 3.0, big.shape[:2])[..., None]
    big = np.clip(big, 0, 255).astype(np.uint8)
    pil = Image.fromarray(big[..., ::-1]).filter(ImageFilter.UnsharpMask(1.5, 40, 2))
    pil.save(OUT + name + ".jpg", quality=94)
    print("ok", name, pil.size)


if __name__ == "__main__":
    for s in SHOTS + EXTRA:
        composite(*s)

# --- formato vertical, cierre y maqueta de 8 s ---------------------------------
import subprocess, shutil, sys
from PIL import ImageDraw, ImageFont

W, H = 1080, 1920
DARK, CREAM, RED, MUTED = (16, 15, 14), (236, 228, 212), (178, 40, 32), (150, 140, 128)


def vertical(name):
    """Recorta al centro en 9:16 y lo lleva a 1080x1920 para usarlo como cuadro inicial."""
    im = Image.open(OUT + name + ".jpg")
    w = int(im.height * 9 / 16)
    x = (im.width - w) // 2
    v = im.crop((x, 0, x + w, im.height)).resize((W, H), Image.LANCZOS).filter(ImageFilter.UnsharpMask(2, 50, 2))
    v.save(OUT + name + "-9x16.jpg", quality=94)
    return v


def end_card(fonts):
    anton = lambda s: ImageFont.truetype(fonts + "/anton-latin-400-normal.ttf", s)
    mont = lambda w, s: ImageFont.truetype(fonts + f"/montserrat-latin-{w}-normal.ttf", s)
    c = Image.new("RGB", (W, H), DARK)
    d = ImageDraw.Draw(c)
    d.ellipse((W / 2 - 150, 520, W / 2 + 150, 820), fill=RED)
    d.text((W / 2, 1050), "HSTLRS", font=anton(210), fill=CREAM, anchor="ms")
    d.text((W / 2, 1150), "ARTE QUE SE USA", font=mont(600, 46), fill=CREAM, anchor="ms")
    d.text((W / 2, 1290), "hstlrs-shop.github.io", font=mont(500, 40), fill=MUTED, anchor="ms")
    d.rounded_rectangle((W / 2 - 330, 1360, W / 2 + 330, 1460), radius=8, fill=RED)
    d.text((W / 2, 1426), "10% CON HSTLR10", font=mont(700, 40), fill=CREAM, anchor="ms")
    c.save(OUT + "cierre-9x16.png")
    return c


def clip(frames, fps, path):
    tmp = OUT + "_f/"; shutil.rmtree(tmp, ignore_errors=True); os.makedirs(tmp)
    for i, f in enumerate(frames):
        f.save(f"{tmp}{i:04d}.jpg", quality=90)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(fps), "-i", tmp + "%04d.jpg",
                    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-movflags", "+faststart", path], check=True)
    shutil.rmtree(tmp)


def push(img, t, z0=1.0, z1=1.08):
    z = z0 + (z1 - z0) * t
    w, h = int(W * z), int(H * z)
    return img.resize((w, h), Image.BILINEAR).crop(((w - W) // 2, (h - H) // 2, (w - W) // 2 + W, (h - H) // 2 + H))


def animatic(shots, card, fps=30):
    """Maqueta de 8 s para ver el ritmo antes de generar en ElevenLabs (no es el comercial final)."""
    plan = [(shots[0], 2.5), (shots[1], 2.0), (shots[2], 1.8), (card, 1.7)]
    frames = []
    for img, secs in plan:
        n = int(secs * fps)
        for f in range(n):
            fr = push(img, f / n)
            if f < 4 and frames:  # corte con destello corto
                fr = Image.blend(Image.new("RGB", (W, H), (255, 255, 255)), fr, 0.5 + f / 8)
            frames.append(fr)
    clip(frames, fps, OUT + "maqueta-8s.mp4")
    cf = [push(card, f / 60, 1.0, 1.04) for f in range(60)]
    clip(cf, fps, OUT + "cierre-2s.mp4")


if __name__ == "__main__" and len(sys.argv) > 1:
    v = [vertical(s[-1]) for s in SHOTS]
    card = end_card(sys.argv[1])
    animatic(v, card)
    print("vertical, cierre y maqueta ok")
