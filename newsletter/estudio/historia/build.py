# Arma un Reel "La historia del día" (estilo oficial desde el 30/11/2026).
#   python3 build.py <carpeta> [musica.mp3] [segundo_de_inicio_musica]
# <carpeta> contiene escenas.json y la voz de cada escena (voz_1.wav, voz_2.wav, …, una por escena, en orden).
# Cada escena dura lo que su voz + 0.8 s. Sale <carpeta>/final.mp4 (1080x1920, o el tamaño w×h de escenas.json; 30 fps, AAC 48 kHz, sin saturar).
# Elemento {"tipo": "sitio", "src": "auto"} = captura del celular de lanaconcafe.com hecha en el momento.
import json, os, subprocess, sys, shutil
D = os.path.dirname(os.path.abspath(__file__))
MOTOR = os.path.abspath(os.environ.get("MOTOR", f"{D}/motor.html"))  # otro motor HTML con la misma interfaz (window.DATA, seek, done): citarivo/cine/cine.html
work = os.path.abspath(sys.argv[1]); music = sys.argv[2] if len(sys.argv) > 2 else None; mss = sys.argv[3] if len(sys.argv) > 3 else "6"
data = json.load(open(f"{work}/escenas.json"))
dur = lambda f: float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]))
t = 0.0
for i, sc in enumerate(data["escenas"]):
    L = round(dur(f"{work}/voz_{i+1}.wav") + 0.8, 2); sc["t"] = [round(t, 2), round(t + L, 2)]; sc.setdefault("base", L - 0.8); t += L
    for o in sc["elementos"]:
        if o.get("src") and not o["src"].startswith(("file:", "http")): o["src"] = "file://" + (o["src"] if o["src"].startswith("/") else os.path.join(work, o["src"]))
data["total"] = round(t, 2)
NODE = r"""
const { chromium, devices } = require("playwright"); const fs = require("fs");
(async () => {
  const [work, motor, from, to, shot] = process.argv.slice(2); const data = JSON.parse(fs.readFileSync(work + "/_build.json"));
  const b = await chromium.launch();
  if (shot) { const c = await b.newContext({ ...devices["iPhone 13"] }); const p = await c.newPage();
    await p.goto("https://lanaconcafe.com/", { waitUntil: "networkidle", timeout: 60000 }).catch(() => {}); await p.waitForTimeout(1500);
    await p.screenshot({ path: work + "/sitio.jpg", type: "jpeg", quality: 85 }); await b.close(); return; }
  const p = await b.newPage({ viewport: { width: data.w || 1080, height: data.h || 1920 } });
  await p.addInitScript((d) => { window.DATA = d; }, data);
  await p.goto("file://" + motor, { waitUntil: "networkidle" }); await p.waitForFunction("window.done", null, { timeout: 60000 });
  // cada cuadro va directo a ffmpeg (sin guardar miles de imágenes en disco): un segmento por proceso
  const { spawn } = require("child_process"), i0 = Math.round(+from * 30);
  const ff = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-framerate", "30", "-c:v", "mjpeg", "-i", "-", "-c:v", "libx264", "-crf", "24", "-preset", "medium", "-pix_fmt", "yuv420p", `${work}/fr/seg_${String(i0).padStart(6, "0")}.mp4`], { stdio: ["pipe", "inherit", "inherit"] });
  const fin = new Promise((ok, mal) => ff.on("close", (c) => (c === 0 ? ok() : mal(new Error("ffmpeg " + c)))));
  for (let i = i0; i < Math.round(+to * 30); i++) {
    await p.evaluate((x) => seek(x), i / 30); const buf = await p.screenshot({ type: "jpeg", quality: 90 });
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
  }
  ff.stdin.end(); await fin; await b.close();
})();
"""
open(f"{work}/_render.js", "w").write(NODE)
if any(o.get("src", "").endswith("/auto") or o.get("src") == "auto" for sc in data["escenas"] for o in sc["elementos"]):
    json.dump(data, open(f"{work}/_build.json", "w"), ensure_ascii=False)
    subprocess.run(["node", f"{work}/_render.js", work, MOTOR, "0", "0", "1"], check=True, cwd=work)
    for sc in data["escenas"]:
        for o in sc["elementos"]:
            if o.get("src", "").endswith("/auto") or o.get("src") == "auto": o["src"] = f"file://{work}/sitio.jpg"
json.dump(data, open(f"{work}/_build.json", "w"), ensure_ascii=False)
shutil.rmtree(f"{work}/fr", ignore_errors=True); os.makedirs(f"{work}/fr")
cuts = [0, t / 3, 2 * t / 3, t]
ps = [subprocess.Popen(["node", f"{work}/_render.js", work, MOTOR, f"{cuts[i]:.3f}", f"{cuts[i+1]:.3f}"], cwd=work) for i in range(3)]
assert all(p.wait() == 0 for p in ps), "falló el render"
n = len(data["escenas"]); ins, f = [], []
for i, sc in enumerate(data["escenas"]):
    ins += ["-i", f"{work}/voz_{i+1}.wav"]; ms = int((sc["t"][0] + 0.3) * 1000); f.append(f"[{i+1}:a]aformat=sample_rates=48000:channel_layouts=mono,adelay={ms}|{ms},apad[v{i}]")
fc = ";".join(f) + ";" + "".join(f"[v{i}]" for i in range(n)) + f"amix=inputs={n}:normalize=0:duration=longest,atrim=0:{t:.2f}"
if music:
    ins += ["-ss", mss, "-i", music]
    fc += f",asplit=2[vo][sc];[{n+1}:a]aformat=sample_rates=48000:channel_layouts=mono,volume=0.22,afade=t=in:d=0.5,afade=t=out:st={t-1.5:.2f}:d=1.5,apad[m];[m][sc]sidechaincompress=threshold=0.03:ratio=5:attack=20:release=350[md];[vo][md]amix=inputs=2:normalize=0:duration=first"
fc += ",loudnorm=I=-14:TP=-1.5,alimiter=limit=0.79:level=false,aresample=48000[a]"
segs = sorted(x for x in os.listdir(f"{work}/fr") if x.startswith("seg_"))
open(f"{work}/fr/lista.txt", "w").write("".join(f"file '{work}/fr/{x}'\n" for x in segs))
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", f"{work}/fr/lista.txt", *ins, "-filter_complex", fc, "-map", "0:v", "-map", "[a]",
                "-c:v", "copy", "-c:a", "aac", "-b:a", "128k", "-ar", "48000",
                "-t", f"{t:.2f}", "-movflags", "+faststart", f"{work}/final.mp4"], check=True)
mv = subprocess.run(["ffmpeg", "-hide_banner", "-i", f"{work}/final.mp4", "-af", "volumedetect", "-vn", "-f", "null", "-"], capture_output=True, text=True).stderr
print("listo", f"{work}/final.mp4", f"{t:.1f} s", os.path.getsize(f"{work}/final.mp4") // 1024, "KB", [l.split("]")[-1].strip() for l in mv.splitlines() if "max_volume" in l])
