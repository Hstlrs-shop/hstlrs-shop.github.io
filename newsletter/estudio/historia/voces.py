# Junta las voces de Speko en <carpeta>/voz_1.wav, voz_2.wav… (una por escena, en orden).
#   python3 voces.py <carpeta> <archivo_resultado_1> <archivo_resultado_2> …
# Cada argumento es el archivo de resultado que guarda la herramienta audio_synthesize (o directamente un .wav).
import json, re, subprocess, sys
out = sys.argv[1]
for i, f in enumerate(sys.argv[2:], 1):
    wav = f
    if not f.endswith(".wav"):
        a = json.load(open(f)); wav = re.search(r"saved to (\S+\.wav)", a[0]["text"]).group(1)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-ar", "48000", "-ac", "1", f"{out}/voz_{i}.wav"], check=True)
    print(f"voz_{i}.wav ←", wav)
