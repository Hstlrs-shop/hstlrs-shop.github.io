# "La historia del día": motor oficial de los Reels (desde el 30/11/2026, decisión del dueño)

Video vertical tipo caricatura que cuenta las noticias como una historia: textos de **máquina de escribir**, dibujos a mano
que se trazan solos (Rough.js), **stickers**, **fotos tipo polaroid** (Mixkit, de `site/assets`), la **captura del sitio**
lanaconcafe.com en un celular dibujado, y "lanaconcafe.com" siempre abajo. Voz **Daniela** y música libre de Mixkit con ducking.

## Pasos
1. **Noticias:** las de impacto alto de las últimas horas (`https://lanaconcafe.com/api/news?limit=40`) + datos oficiales
   (FIX: `https://www.banxico.org.mx/tipcamb/tipCamMIAction.do?idioma=sp`). Cada cifra con su fuente; si una cifra no se puede
   confirmar (ej. "el peso cayó 16% en 3 meses"), no se usa. Elige las que más llamen la atención y explica "¿y a ti qué?".
2. **Guion humano** (una frase por escena, 5–7 escenas, 45–60 s): como una amiga que te cuenta el chisme del día. Reacciones
   ("¡Ay!", "o sea", "ojo"), preguntas ("¿Y eso a ti qué?"), pausas con "...", cifras dichas como se dicen ("diecinueve setenta y tres").
   Nunca "compra"/"vende". La última escena: "Todo esto, con sus fuentes, está en lana con café punto com… Información, no asesoría financiera."
3. **Voz** (Speko `audio_synthesize`, una llamada por escena): `voice` `5c5ad5e7-1020-476b-8b91-fdcbe9cc313c`, `model` `sonic-3`,
   `constraints.allowedProviders.tts` `["cartesia"]`, `intent.language` `es-MX`. Luego `python3 voces.py <carpeta> <resultados…>`.
   (ElevenLabs pide recargar Speko desde 5 USD: no se usa sin permiso del dueño.)
4. **escenas.json** (ver `ejemplo_escenas.json`): `{"escenas":[{"voz": "...", "elementos":[...]}]}`. Tipos: `titulo`, `texto`,
   `cifra`, `globo`, `fuente`, `sticker` (emoji, x, y, size, rot), `foto` (src, x, y, w, h, pie, rot), `sitio` (`"src":"auto"`),
   `cafecito`, `mar`, `barras` (items `[etiqueta, valor, texto]`, proporcionales), `lista` (items `[emoji, título, texto]`).
   `at` = segundo dentro de la escena (se estira solo a la voz). Contenido entre y≈250 y 1600; deja libres ~120 px a la derecha abajo.
5. `python3 build.py <carpeta> <musica.mp3> <segundo_inicio>` → `<carpeta>/final.mp4`. Revisa una hoja de cuadros y el audio
   (48 kHz, `max_volume` ≤ −0.3 dB).

## Reglas
- El **pie de una foto describe la foto** (ej. "Ciudad de México", "puerto de carga"), nunca la noticia: no hacer creer que una foto
  de archivo es del hecho.
- Nada de gráficas sin datos reales; barras proporcionales a sus valores.
- Stickers sin datos dibujados (📅 trae "17 de julio": no usar).
- Fotos: solo las de `site/assets` (Mixkit) o clips de Mixkit; nunca fotos de medios o de personas reales identificables.

## Varias marcas (Citarivo Content Engine, 07/12/2026)
- `motor.html` acepta en `escenas.json` dos campos **opcionales**:
  - `"pie"`: texto de abajo; si falta, sale `lanaconcafe.com`.
  - `"tema"`: `{"colores": {"ink", "gold", "muted", …}, "fondo": "#…", "fuente": "…"}`.
- `scripts/carrusel.py` acepta un campo `"marca"` opcional en su JSON: `nombre`, `cta_arriba`, `cta`, `cta_abajo`, `aviso` y `mascota`.
- **Sin esos campos, todo sale igual que antes (Lana con Café).** La tarea de videos no necesita cambios.
- Se comprobó así:
  - el carrusel sale idéntico byte por byte;
  - el video tiene la misma variación que dos renders del mismo código.
- **Revertir:** `git revert` del commit.
