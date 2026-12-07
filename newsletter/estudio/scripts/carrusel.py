# Carrusel de Instagram (1080x1350) a partir del mismo guion del Reel. Estilo aprobado (skill estudio-video).
#   python3 carrusel.py <carpeta_salida> '<json>'
# json = {"titulo": "...", "subtitulo": "...", "laminas": [{"titulo": "...", "cifra": "6.20%", "texto": "...", "fuente": "Banxico, 24/11/2026"}], "pregunta": "¿Tú ya…?"}
# Sin emojis en el texto: la tipografía de la marca no los tiene y salen como cuadritos.
# Salida: lamina_01.jpg … lamina_NN.jpg (portada + 3 a 7 láminas + cierre). Máximo 10 en total (límite de Instagram).
import json, os, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter

D = os.path.dirname(os.path.abspath(__file__))
W, H, X = 1080, 1350, 84
INK = (43, 29, 22); CAF = (226, 179, 60); CRE = (245, 241, 234); MUT = (207, 198, 186); BG = (30, 20, 15)
_c = {}
def F(sz, wt="Bold"):
    k = (sz, wt)
    if k not in _c:
        f = ImageFont.truetype(os.environ.get("FONT", D + "/font/bg.ttf"), sz)
        try: f.set_variation_by_name(wt)
        except Exception: pass
        _c[k] = f
    return _c[k]

def wrap(d, xy, s, f, fill, maxw, lh, max_lines=99):
    x, y = xy; line = ""; n = 0
    for w in str(s).split():
        t = (line + " " + w).strip()
        if d.textlength(t, font=f) > maxw and line:
            d.text((x, y), line, font=f, fill=fill); y += lh; line = w; n += 1
            if n >= max_lines: return y
        else: line = t
    if line: d.text((x, y), line, font=f, fill=fill); y += lh
    return y

def fondo():
    im = Image.new("RGB", (W, H), BG); g = Image.new("RGBA", (W, H)); d = ImageDraw.Draw(g)
    d.ellipse([W - 520, -380, W + 360, 500], fill=CAF + (34,)); d.ellipse([-420, H - 360, 420, H + 420], fill=(111, 78, 55, 60))
    im.paste(g.filter(ImageFilter.GaussianBlur(60)), (0, 0), g.filter(ImageFilter.GaussianBlur(60)))
    return im  # RGB: así los rellenos semitransparentes se mezclan con el fondo

def cafecito(h):
    p = D + "/presentadora.png"
    if not MARCA["mascota"] or not os.path.exists(p): return None
    im = Image.open(p).convert("RGBA"); return im.resize((int(im.width * h / im.height), h), Image.LANCZOS)

# Identidad por marca (Citarivo Content Engine). Por defecto, Lana con Café; el JSON puede traer "marca" con estos campos.
MARCA = {"nombre": "LANA CON CAFÉ", "cta_arriba": "Cada mañana, gratis en Telegram", "cta": "@LanaconCafe",
         "cta_abajo": "Guarda este carrusel", "aviso": "Información, no asesoría financiera.", "mascota": True}

def marca(d, n, total):
    d.text((X, 72), MARCA["nombre"], font=F(30, "Bold"), fill=CAF)
    d.text((W - X, 72), f"{n}/{total}", font=F(30, "SemiBold"), fill=MUT, anchor="ra")

def portada(s, total):
    im = fondo(); d = ImageDraw.Draw(im, "RGBA"); marca(d, 1, total)
    y = wrap(d, (X, 240), s["titulo"], F(92, "ExtraBold"), CRE, W - 2 * X, 104, 5)
    if s.get("subtitulo"): wrap(d, (X, y + 24), s["subtitulo"], F(40, "Medium"), MUT, W - 2 * X, 54, 3)
    c = cafecito(380)
    if c: im.paste(c, (W - c.width - 40, H - c.height - 120), c)
    d.text((X, H - 150), "Desliza →", font=F(44, "Bold"), fill=CAF)
    if MARCA["mascota"]: d.text((X, H - 84), "Cafecito: imagen hecha con IA", font=F(28, "Medium"), fill=MUT)
    return im

def lamina(l, n, total):
    im = fondo(); d = ImageDraw.Draw(im, "RGBA"); marca(d, n, total)
    y = wrap(d, (X, 230), l["titulo"], F(78, "ExtraBold"), CRE, W - 2 * X, 90, 3) + 40
    if l.get("cifra"):
        d.rounded_rectangle([X, y, W - X, y + 260], 40, fill=(255, 255, 255, 16), outline=CAF + (140,), width=3)
        d.text((W // 2, y + 130), str(l["cifra"]), font=F(150, "ExtraBold"), fill=CAF, anchor="mm"); y += 320
    wrap(d, (X, y), l.get("texto", ""), F(50, "Medium"), CRE, W - 2 * X, 70, 8)
    if l.get("fuente"): wrap(d, (X, H - 150), "Fuente: " + l["fuente"], F(28, "Medium"), MUT, W - 2 * X, 36, 2)
    if n < total: d.text((W - X, H - 72), "→", font=F(44, "Bold"), fill=CAF, anchor="ra")
    return im

def cierre(s, total):
    im = fondo(); d = ImageDraw.Draw(im, "RGBA"); marca(d, total, total)
    y = 220
    if s.get("pregunta"): y = wrap(d, (X, y), s["pregunta"], F(60, "ExtraBold"), CRE, W - 2 * X, 72, 3) + 10; d.text((X, y), "Te leo en los comentarios", font=F(38, "Medium"), fill=MUT); y += 90
    d.rounded_rectangle([X, y + 20, W - X, y + 330], 44, fill=CRE)
    d.text((W // 2, y + 95), MARCA["cta_arriba"], font=F(40, "SemiBold"), fill=INK, anchor="mm")
    d.text((W // 2, y + 180), MARCA["cta"], font=F(76, "ExtraBold"), fill=INK, anchor="mm")
    d.text((W // 2, y + 265), MARCA["cta_abajo"], font=F(36, "SemiBold"), fill=(150, 104, 30), anchor="mm")
    c = cafecito(300)
    if c: im.paste(c, (W - c.width - 50, H - c.height - 150), c)
    d.text((X, H - 130), MARCA["aviso"], font=F(32, "SemiBold"), fill=CRE)
    if MARCA["mascota"]: d.text((X, H - 80), "Cafecito: imagen hecha con IA", font=F(28, "Medium"), fill=MUT)
    return im

if __name__ == "__main__":
    out, s = sys.argv[1], json.loads(sys.argv[2])
    MARCA.update(s.pop("marca", {}))  # Citarivo Content Engine: identidad por pieza; sin "marca" queda Lana con Café
    import re; s = json.loads(re.sub(r"[\U0001F300-\U0001FAFF\u2600-\u27BF\uFE0F]", "", json.dumps(s, ensure_ascii=False)))  # quita emojis
    lam = s["laminas"][:7]; total = len(lam) + 2; os.makedirs(out, exist_ok=True)
    pages = [portada(s, total)] + [lamina(l, i + 2, total) for i, l in enumerate(lam)] + [cierre(s, total)]
    for i, p in enumerate(pages, 1): p.convert("RGB").save(f"{out}/lamina_{i:02d}.jpg", quality=92)  # JPEG: lo que pide Instagram
    print(total, "láminas en", out)
