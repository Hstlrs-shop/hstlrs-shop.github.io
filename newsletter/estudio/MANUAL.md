**Formato nuevo (Fraga, 26/12/2026, desde el 27/12):** de lunes a viernes, «5 noticias de hoy» (máximo 45 s) a las 10:00 y «Dato curioso» (máximo 30 s) a las 20:00; sábado y domingo, solo el dato curioso a las 20:00. Desde el primer segundo, la voz dice la cifra más fuerte, en una oración corta (el motor la pone gigante desde el primer instante). Sin saludo ni logo al inicio (`sin_intro`, activo por defecto), y la portada va solo como miniatura, no como primer cuadro (`portada_al_inicio: true` la regresa). Todos cierran con una pregunta concreta.

**Regla fija (Fraga, 26/12/2026): todo video sale con voz.** Desde el 29/12/2026 la voz es **Valeria de Speko** (Fraga: «Valeria de Speko»; Dora le sonaba robótica y la prioridad es retener audiencia). Antes de grabar, revisa el saldo con Speko `credits_balance_get`: si alcanza para el guion (~0.022 USD por minuto), graba con Valeria. Si no alcanza, graba con **Kokoro «Dora»** (`citarivo/voz_kokoro.py`, gratis) y dile a Fraga en una línea que el video salió con Dora porque Speko no tiene saldo. Recargar Speko es de Fraga. Si ninguna de las dos voces funciona, el video se arma pero **no se sube ni se publica**, y se avisa a Fraga.

# Estudio Lana con Café: videos diarios para Instagram y TikTok

Manual que siguen las tareas programadas de producción. Los IDs de cuentas y la carpeta de Drive
**no** están aquí (el repositorio es público): vienen en el prompt de cada tarea.

Para trabajar en la serie de duelos, lee [Atlas de Lana con Café](ATLAS.md). El piloto es un borrador. Mantén los horarios, cupos y aprobaciones de este manual.

## Calendario (hora del centro de México, America/Mexico_City)

| Hora | Pieza | Se produce en |
|---|---|---|
| 08:30 | **Dato curioso o educativo** (evergreen) | corrida de las 06:30 |
| 13:30 | **Las 5 noticias del día** (lunes a viernes): un solo video con las 5 · educativo en fin de semana | corrida de las 11:30 |
| 16:30 | **Tendencia** (todos los días): un tema que la gente está buscando hoy, explicado desde el dinero. Solo Instagram y TikTok | corrida de las 11:30 |
| 18:00 | **Carrusel** del educativo o dato curioso del día (Instagram y TikTok fotos) | corrida de las 06:30 |
| 20:00 | **Educativo** (lunes a jueves y fin de semana) · **Cierre de semana** los viernes | 06:30 · viernes 16:30 |

Una sola tarea programada corre a las 06:30, 08:30, 11:30, 12:30, 16:30 y 19:30 (horario del dueño desde el 28/11/2026) y hace lo que toque a esa hora.
El bot pide el ✅ antes de la última revisión a la hora del video o antes: 08:30 (para 08:30; sale ~08:40), 12:30 (para 13:30), 16:30 (para el carrusel de las 18:00) y 19:30 (para 20:00). El cálculo está en `newsletter/worker/src/schedule.ts`.

### Las 5 noticias del día (13:30, lunes a viernes)

Decisión del dueño (9/12/2026): las noticias van en **un solo video con las 5 noticias** que más mueven el dinero en México ese día. Nunca un video por noticia ni más de un video de noticias al día.

- Parte del kit (`/api/kit`) y de las noticias de impacto 3+ de las últimas 24 h (`/api/news?limit=40&min_impact=3`). Elige 5 de temas distintos.
- 7 escenas: gancho, una escena por noticia (qué pasó, su cifra con la fuente en pantalla y "¿y eso a ti qué?") y cierre. Dura de 60 a 75 s.
- Cada cifra se verifica en su fuente original; las cifras del día llevan su hora.

### Tendencia (16:30, todos los días)

Decisión del dueño (9/12/2026): además de las noticias, un Reel diario con un tema que **está en tendencia** en México, contado desde el dinero.

- **Cómo se elige:** revisa las búsquedas del día en Google Trends México (`https://trends.google.com/trending/rss?geo=MX`, gratis) y las noticias más leídas del sitio. Elige el tema con un ángulo real de dinero: un precio, un cobro, una tasa, un gasto de temporada o una compra de moda. Si ninguno lo tiene, usa un tema de temporada que la gente esté buscando (aguinaldo, ofertas, cuesta de enero).
- **Qué no:** tragedias, muertes, chismes de famosos ni política de partidos. Sin imágenes de figuras públicas ni marcas. No repite el tema de las 5 noticias del día.
- **Formato:** 30 a 45 s, 5 escenas, gancho en los primeros 2 segundos con la palabra que la gente busca. Cifras con su fuente en pantalla, como siempre.
- **Destinos:** solo **Instagram y TikTok** (el plan gratis de vidIQ ya usa sus 3 subidas diarias a YouTube). Id `AAAA-MM-DD-1630`, kind `tendencia`.
- **Aprobación:** la hora límite es la corrida de las 16:30. Como el video ya llegó a su hora, se publica a los ~10 minutos del ✅, igual que el de las 08:30.
- No uses herramientas de vidIQ que gasten créditos para buscar tendencias.

Cada video sale en **Instagram y TikTok** a la misma hora, desde un solo borrador de vidIQ con dos destinos.

## Reglas que no se rompen

1. **Nada se publica sin el ✅ del administrador en Telegram.** El flujo es: borrador en vidIQ → `python3 aprobaciones.py add` → el Worker le manda la vista previa al bot con ✅/❌ → la tarea de revisión publica solo lo aprobado. Sin ✅, no sale.
2. **Nunca inventar cifras.** Cada cifra sale de una fuente leída (con hora si es intradía). En educativos, fuentes oficiales: Banxico, INEGI, CONDUSEF, CNBV, IPAB, CONSAR, SAT, Cetesdirecto. Reportes no confirmados se atribuyen.
3. **No recomendar comprar ni vender.** Siempre "Información, no asesoría financiera".
4. **Captions sin "@"** (ninguna mención). CTA exacto: `Únete gratis a nuestro canal de Telegram: el link está en la bio 👆`. El "@lanaconcafe" solo puede ir dentro del video, junto al QR.
5. **Imágenes: video real de Mixkit (preferido) o fotos de Wikimedia Commons**, siempre con licencia libre y crédito en pantalla. Sin logotipos, sin figuras públicas, sin personas en inicio o cierre. Sin objetos 3D ni estética de IA: fotos reales y gráficas con datos reales. **Única excepción: Cafecito, la presentadora** (ver abajo), que siempre lleva la etiqueta "Imagen hecha con IA".
6. **Sin vida personal ni escándalos.**
7. **Duración 65–75 s** (TikTok solo paga en su programa de creadores videos de más de 1 minuto).
8. **No repetir tema** de los últimos 14 días: revisa `vidiq_social_post_list` antes de elegir.

## Ideas de contenido (rotar; nunca repetir en 14 días)

- **Dato curioso:** por qué el billete de $20 es de polímero; cuánto valía el dólar en 1994 vs hoy (Banxico); el origen de los CETES (1978); qué es una UDI; cuánto cuesta la canasta básica hoy vs hace 10 años (INEGI); por qué Banxico no "imprime" dinero para pagar deudas; la regla del 72.
- **Educativo:** fondo de emergencia; CETES paso a paso; rendimiento real vs inflación; qué protege el IPAB y el Prosofipo; GAT y CAT; ser totalero; aportaciones voluntarias a la Afore; cómo detectar fraudes (SIPRES); qué es un ETF; interés compuesto; cómo leer tu estado de cuenta.
- Cuando un educativo trata un tema de la guía, cierra con: "Esto y más está en la guía *Tu primera inversión en México*, capítulo 1 gratis en el bot" (en el video, no como promesa).

### Plan de diciembre 2026 (aprobado por el administrador el 28/11/2026; tiene prioridad sobre la rotación de arriba)

En los slots de **educativo** y **dato curioso** usa estos temas **en este orden**, uno por slot, hasta agotarlos; luego vuelve a la rotación normal. Las noticias del día (13:30) no cambian. Cada cifra con su fuente oficial; si una no está publicada todavía, ese tema espera.

| Semana | Temas (en orden) |
|---|---|
| **1–7 dic · Aguinaldo** | 1) "¿Cuánto te toca de aguinaldo?": la ley dice que se paga "antes del día 20 de diciembre" y son mínimo 15 días de salario (LFT art. 87; verifica el texto en la fuente), fórmula y un ejemplo con números. 2) "Tu aguinaldo en 3 cubetas": emergencia, deudas caras, meta 2027 (ejemplos con $8,000 y $15,000) |
| **8–14 dic · Trampas de diciembre** | 3) "Lo que no te dicen de los meses sin intereses": cómo se acumulan y por qué duelen en enero. 4) "Tarjeta vs. CETES": CAT de una tarjeta contra la tasa de CETES vigente; gancho "pagar tu tarjeta es tu mejor inversión" |
| **15–20 dic · Regalos y cuesta de enero** | 5) "La cuesta de enero empieza hoy": 3 cosas para hacer en diciembre. 6) "Regalos sin endeudarte": presupuesto total ÷ número de personas |
| **21–31 dic · Tu dinero en 2027** | 7) "Lo que cambia para tu dinero en 2027": UMA, retención de ISR por intereses (propuesta de bajar a 0.68%: solo si ya se aprobó, con fuente) y salario mínimo 2027 (solo con la cifra oficial publicada). 8) "$100 en CETES: así se ve por dentro" (recorrido de la app, sin datos personales). 9) "Tandas: ¿sí o no?" (riesgos y alternativas reguladas, tono amable). 10) "Cafecito responde": una duda real de los comentarios |

Cierre de estos Reels: el canal gratis de Telegram, como siempre. **No anuncies la guía "Tu plan de inversión en 30 días" ni su precio hasta que el administrador confirme que el cobro funciona.**

**Carruseles e historias de diciembre** (no los produce la tarea; los hace el administrador con Claude cuando quiera): carruseles "Checklist de tu aguinaldo", "5 trampas financieras de diciembre", "Glosario de bolsillo", "Tu 2026 financiero en 6 preguntas", "Cómo leer tu estado de cuenta de la tarjeta", "Calendario de dinero 2027"; historias: encuesta del aguinaldo, quiz del IPAB, termómetro de la cuesta de enero, caja "Pregúntale a Cafecito", dato del día, cuenta regresiva al aguinaldo, reto de 7 días registrando gastos en efectivo, detrás de cámaras.

## Estilo de edición (aprobado por el administrador el 22/11/2026, para todos los videos)

Referencia: el comercial v5–v7 (comerciales de Apple, Tesla y Nvidia como **estilo**, nunca como material). **Colores, tipografía y zonas seguras:** skill `.claude/skills/estudio-video/SKILL.md` (se carga sola). Reglas:

- **Video real en movimiento**, no fotos fijas: clips de Mixkit (`scripts/clips_mixkit.py`, licencia libre, uso comercial). Temas reconocibles para México: CDMX desde arriba, Catedral, bandera, billetes y monedas en mano, manos con el celular, café (latte, espresso, taza humeante), pantallas de mercado. Commons solo cuando el tema exige una foto específica.
- **Cortes al ritmo**: en `SC` pon una **lista** de 2–4 claves de clip por escena y el motor cambia de clip cada 2 tiempos (`BEAT`, por defecto 0.968 s = 124 BPM). En el gancho, un corte por cada palabra clave.
- **Tipografía cinética**: la palabra clave en grande (130–150 px) que entra con `pop` justo cuando la voz la dice, con su cifra en una pastilla debajo. Poco texto por pantalla ("menos es más").
- **Gradación cálida** igual en todo (ya la aplica el motor), viñeta y degradado para que el texto se lea.
- **Gráficas con datos reales** en tarjeta de vidrio cuando hay cifras (dólar, CETES, inflación).
- **Música con licencia libre** debajo de la voz con ducking: `MUSIC=<ruta.mp3> python3 motor_video.py join`. Pistas ya revisadas de Mixkit (Mixkit Stock Music Free License): `623` "Deep Urban" (124 BPM, house; la del comercial), `77` "Running Out of Time" (129 BPM), `371` "Cat Walk" (129 BPM), `113` "House Fest" (123 BPM). URL: `https://assets.mixkit.co/music/<id>/<id>.mp3`. Empieza la pista unos segundos antes de su entrada fuerte para que el "drop" caiga en el momento clave del guion. Rota pistas; no inventes otras sin escucharlas por análisis (BPM/volumen).
- **Cafecito, la presentadora (aprobada por el administrador el 28/11/2026, en todos los Reels):** la taza mascota de la marca "da las noticias": aparece abajo a la derecha, rebota al ritmo de la voz de Valeria y se despide al entrar la última escena (QR). La pone el motor solo (`scripts/presentadora.py` + `scripts/presentadora.webm`); no hagas nada extra. Va **debajo** de textos y tarjetas, así que nunca tapa un dato; aun así, en la parte de abajo (y > 1320) deja libre x > 660 para textos sin fondo, o súbelos. Es una imagen hecha con IA (vidIQ): la etiqueta "Imagen hecha con IA" va pegada a ella y **no se quita**. Menciónalo en el caption: "Cafecito (nuestra presentadora) es una imagen hecha con IA." Para quitarla en un video especial: `PRESENTADORA=0`. No generes versiones nuevas del personaje sin permiso del administrador (gastan créditos).
- **Gancho en el primer segundo (29/11/2026, para subir visitas):** el cuadro 0 ya muestra la cifra o la pregunta en grande (130–150 px) y la voz arranca en 0.0 s con el gancho; nada de logo, saludo ni pantalla vacía antes. A los 2 s ya debe haber un dato concreto ("$19.72", "6.20%", "+31%"). Escribe 3 ganchos y elige el más concreto (skill hook-writer). Cambio de imagen cada 1–2 s en los primeros 5 s.
- **Música con estilo de tendencia, libre de derechos (29/11/2026):** nunca descargues ni pegues audios de TikTok, Instagram o YouTube (tienen derechos y castigan la cuenta). Rota cada día un género que esté de moda en redes: phonk suave, lo-fi/chill hop, afro house, corridos o cumbia instrumental, pop electrónico. Búscalo en Mixkit (`https://mixkit.co/free-stock-music/tag/<género>/`, licencia libre Mixkit) y revísalo por análisis (BPM, volumen, sin voces que tapen a Valeria) antes de usarlo; anota el id en `lecciones.md` para no repetir en 7 días. Volumen bajo la voz, como siempre.
- **Voz**: Valeria (Speko) desde el 29/12/2026, como en el paso 6; si Speko no tiene saldo, Dora (Kokoro, gratis) con `python3 citarivo/voz_kokoro.py --raw <carpeta> <reel.json>` y luego `bash scripts/voz.sh <carpeta>`. La voz del administrador solo con su clon aprobado (pendiente); no simules su voz con otra.
- **Ahorro de uso** (el administrador lo pidió): una sola hoja de stills por video, sin 4K, sin re-renders salvo error real, escenas en paralelo, clips de 12 s a 1080p máx. y borrados al terminar.

## ⭐⭐ Motor oficial desde el 7/12/2026: Citarivo v0.4 (decisión del dueño del 7/12/2026)

**Todos los videos de Lana con Café** (dato curioso, educativo, noticia del día, cierre de semana, IA y tu dinero y el video largo del domingo) se hacen con
`citarivo/` (lee `citarivo/LEEME.md` y síguelo al pie de la letra).

El estilo es editorial premium: titulares Fraunces, cifras y barras en 3D, cubos isométricos, luz y retícula, subtítulos automáticos y aviso legal al cierre.

**Desde el 19/12/2026 el estilo por defecto es «futurista»** (aprobado por el dueño). Usa los colores del sitio nuevo y la letra Space Grotesk, la misma del sitio (desde el 24/12/2026; antes D-DIN). El detalle está en `citarivo/LEEME.md`, sección «Estilo futurista». Sale solo, sin poner nada en el reel. Lo que tienes que cuidar:
- La taza abre y cierra cada video y queda como sello. Las frases gigantes del inicio se arman solas con la **primera oración de la escena 1**: escríbela corta y con gancho, de 4 a 12 palabras.
- Pon `"taza": "sube"` o `"taza": "baja"` en una escena **solo si su dato de verdad sube o baja**. Nunca para adornar.
- Siempre pasa `--musica` con una pista de Mixkit, como ya se hacía. Los sonidos de edición se agregan solos.
- Para el estilo anterior (raro): `"estilo": "clasico"` en el reel.
Lo demás del flujo no cambia:
- voz Daniela (Speko, Cartesia sonic-3);
- música de Mixkit con ducking;
- cada cifra con su fuente (campo `fuentes` del reel, con URL y fecha; se ve en pantalla);
- auditoría automática: no se manda a aprobación un reel con `bloqueos`;
- borrador de vidIQ y ✅ del dueño en Telegram.

"La historia del día" (sección siguiente) y `scripts/motor_video.py` quedan **solo de respaldo** si el motor Citarivo falla (dilo en el resumen).

## Estilo anterior (1/12 al 6/12/2026, ahora de respaldo): "La historia del día" (decisión del dueño del 30/11/2026)

**Todos los Reels** (dato curioso, educativo, noticia, cierre de semana, IA y tu dinero) se hacen con el motor de `historia/`
(lee `historia/LEEME.md` y síguelo al pie de la letra): caricatura que cuenta una historia, textos de máquina de escribir, stickers,
fotos polaroid de Mixkit, el sitio lanaconcafe.com en pantalla, voz **Daniela** (Cartesia vía Speko) con guion humano y música de Mixkit.
Esto **reemplaza** al motor anterior (`scripts/motor_video.py`, Cafecito 3D, clips a pantalla completa y voz Valeria), que queda solo de respaldo.
Todo lo demás de este manual sigue igual: datos verificados con fuente, temas del calendario, captions, borrador de vidIQ, aprobación con ✅,
revisión de audio. En las noticias, prefiere las de las **últimas horas** que más llamen la atención y di "¿y eso a ti qué?".

## Producción de cada Reel

Copia `scripts/` a una carpeta de trabajo nueva (el motor espera `credits.json`, `px.json`, `font/` e `img/` junto a él).

1. **Datos:** para noticias, parte de `curl -s https://lanaconcafe.com/api/kit` y verifica cada cifra en la fuente original con WebSearch (modo extended). Para educativos, fuentes oficiales.
2. **Guion:** gancho de menos de 3 s + desarrollo + cierre con QR. 165–185 palabras (≈ 70 s). Números escritos como se pronuncian.
3. **Fuente:** `curl -sL -o font/bg.ttf "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/bricolagegrotesque/BricolageGrotesque%5Bopsz,wdth,wght%5D.ttf"`.
4. **Clips:** `python3 -I scripts/clips_mixkit.py <carpeta> '{"clave":"búsqueda en inglés"}' 3` (3 clips por clave → `clave_0…2` para montar al ritmo). **Fotos** (solo si hace falta): `SSL_CERT_FILE=/root/.ccr/ca-bundle.crt python3 -I scripts/fotos_commons.py <carpeta> '{"clave":"búsqueda en inglés"}'`. Commons da 429 seguido: el script pausa y reintenta; si no alcanza, reutiliza fotos. Revisa una hoja de contacto (logos, personas).
5. **QR:** `python3 scripts/qr.py <carpeta>` (verifica que escanee a https://t.me/LanaconCafe).
6. **Voz (Speko `audio_synthesize`)**, un audio por escena: voz `es-MX-Valeria:MAI-Voice-2.1`, modelo `MAI-Voice-2.1`, speed 1.1, `constraints.allowedProviders.tts: ["azure"]`, instructions de locutora de radio financiera (cálida, segura, pausas naturales, énfasis en cifras). La ruta del wav sale del resultado con la regex `saved to ([^\s"\\]+\.wav)` → `raw0.wav…`; luego `bash scripts/voz.sh <carpeta>`.
7. **Escenas:** `scripts/motor_video.py` (Ken Burns, degradado, tarjetas de vidrio, pills, crédito, transición zoom 0.4 s). Reescribe las funciones de escena con los datos del día; ver `ejemplo_reel_actualizacion.py`. Revisa `python3 motor_video.py stills …` antes del render.
8. **Render:** escenas en paralelo y `join` → 720x1280, libx264 crf 34, AAC 64k, +faststart, **menos de 3.0 MB**. Verifica el QR del último cuadro con `cv2.wechat_qrcode`. **Sin intro en ningún Reel** (decisión del administrador del 29/11/2026: el saludo de 2.4 s retrasaba el gancho y bajaba la retención). No uses `INTRO=1`. Revisa que el último cuadro muestre "Información, no asesoría financiera" completo (el `join` ya no recorta el final). **Revisa el audio antes de registrar el video:** `ffprobe` debe decir 48000 Hz y `ffmpeg -af volumedetect` un `max_volume` de −0.3 dB o menos; si no, no lo mandes a aprobación y dilo en el resumen.
9. **Subida:** Drive `create_file` (base64Content = `sha256:<hash>:<ruta absoluta>`, `video/mp4`, `disableConversionToGoogleType: true`, carpeta del prompt) → `vidiq_video_upload` con la URL de Drive → `uploadId`.
10. **Borrador vidIQ** (`vidiq_social_post_draft_create`): media `{type: "video", id: uploadId}`, `publishAt` a la hora del slot, destinos Instagram y TikTok (IDs del prompt; TikTok con `privacyLevel: "PUBLIC_TO_EVERYONE"`, `allowComment: true`, `musicUsageConfirmed: true`, elegidos por el administrador el 20/11/2026). Guarda `postId` y `revision`.
11. **Aprobación** (requiere `export STUDIO_TOKEN=...`, que viene en el prompt de la tarea; nunca lo escribas en el repo): `python3 newsletter/estudio/aprobaciones.py add '<json>'` con id `AAAA-MM-DD-HHMM`, slot, `publish_at` (ISO con zona), kind, title, caption, `video_url` (URL directa al mp4: la que devuelve `vidiq_video_upload`, o `https://drive.google.com/uc?export=download&id=<id>`), drive_url, post_id, revision.

## Carrusel diario (aprobado por el administrador el 29/11/2026: "un video, varias publicaciones")

En la corrida de las **06:30**, después de los Reels, convierte el **educativo o dato curioso del día** en un carrusel. Mismo tema, mismas cifras ya verificadas, mismas fuentes: no investigues de nuevo.
1. `FONT=<carpeta>/font/bg.ttf python3 scripts/carrusel.py <carpeta>/carrusel '<json>'` con `titulo`, `subtitulo`, 3 a 5 `laminas` (`titulo`, `cifra` opcional, `texto` de máximo 2 frases y `fuente` con fecha) y una `pregunta` para comentarios. Sin emojis (la tipografía no los tiene). Revisa la hoja de láminas antes de seguir.
2. Sube cada JPG con `vidiq_upload_image` (sin `image`: te da un enlace para `curl -X PUT --data-binary @lamina_01.jpg`, luego llámalo otra vez con el `transferId`) y la portada a la carpeta de Drive.
3. **Un** borrador de vidIQ con las imágenes en orden: Instagram (carrusel) y TikTok (fotos: `title` de máx. 90 caracteres y los mismos `privacyLevel`, `allowComment` y `musicUsageConfirmed` de los Reels). `publishAt` a las **18:00**. Caption corto con la pregunta, "Información, no asesoría financiera" y "Cafecito (nuestra presentadora) es una imagen hecha con IA".
4. Regístralo para aprobación con id `AAAA-MM-DD-1800`, `slot` "18:00", **`kind` "carrusel"**, `video_url` = enlace directo a la **portada** en Drive (`https://drive.google.com/uc?export=view&id=<id>`), `drive_url` = la carpeta con las láminas. El bot se lo manda al administrador como foto con ✅/❌. Su hora límite es la revisión de las 16:30.
Si el día no tiene educativo ni dato curioso, o algo falla, no hagas carrusel ese día (no es obligatorio) y dilo en el resumen.

## Revisión y publicación (en cada corrida de la tarea, al final)

1. `python3 newsletter/estudio/aprobaciones.py approved`.
2. Por cada uno: `vidiq_social_post_publish` con su `post_id` y `revision`. Si `ya_paso` es true y pasaron menos de 3 horas, primero `vidiq_social_post_draft_update` con `publishAt` = ahora + 10 min (y publica con la revisión nueva); si pasaron más de 3 horas, `aprobaciones.py fail <id> tarde` y no lo publiques.
3. `aprobaciones.py done <id>` (o `fail <id> <motivo>` si vidIQ lo rechaza).
4. Un publicado nunca se publica dos veces. Los rechazados (❌) y los que no reciben respuesta no se tocan.

## Captions

```
<Gancho en una línea con emoji>

<subtítulo>:
• viñeta con cifra y fuente
• … (3–5 viñetas)

Fuentes: …  Video: Mixkit / Fotos: Wikimedia Commons (créditos en pantalla)

Únete gratis a nuestro canal de Telegram: el link está en la bio 👆

Información, no asesoría financiera.

#finanzas #inversiones #dinero #mexico #lanaconcafe + 2–4 del tema
```

Lecciones técnicas acumuladas: `lecciones.md`.

## YouTube (cuando el canal esté conectado en vidIQ)

Cada Reel diario se publica también como **YouTube Short** desde el mismo borrador (tercer destino, platformAccountId en el prompt de la tarea).

- **title** (máx. 100 caracteres, sin < ni >): el gancho del video + palabra clave de búsqueda. Ej.: `¿Los CETES le ganan a la inflación? Tasas de hoy`.
- **text** (descripción), siempre con este cierre para cerrar el ciclo YouTube → sitio → Telegram:
  ```
  <2–3 líneas con las cifras y su fuente>

  📊 Calcula tu caso: https://lanaconcafe.com/cetes-hoy   (o la página del sitio que corresponda al tema)
  📖 Guía gratis para tu primera inversión: https://lanaconcafe.com/go/guia?s=yt
  ☕ Noticias diarias en Telegram: https://lanaconcafe.com/go/canal?s=yt

  Información, no asesoría financiera.
  #finanzas #inversiones #mexico #shorts
  ```
  (Cuando exista el dominio propio, los enlaces cambian a él.)
- **privacyStatus**: el que eligió el administrador (en el prompt). **categoryId** 27 (Educación). **tags**: 5–10 del tema (cetes, inflación, dólar, banxico, ahorro…).
- En YouTube sí se permiten enlaces en la descripción: úsalos siempre hacia el sitio, nunca directo a otro perfil.

### Segmento semanal "IA y tu dinero" (domingo 20:00)
Reel de 65–75 s sobre lo que pasó en la semana (lunes a domingo) con las empresas y el dinero de la inteligencia artificial: acciones de IA y chips (Nvidia, AMD, Intel, Microsoft, Alphabet, Meta, Amazon, TSMC, Broadcom, índice SOX), resultados, inversiones en centros de datos, regulación, y **qué significa para alguien que invierte desde México** (fondos, ETFs, tipo de cambio). Gancho con el dato más sorprendente de la semana (menos de 3 s), 2–3 datos con su número y fecha, un "¿por qué?" en lenguaje simple y "lo que viene" con una fecha concreta. Tono alegre y directo. Solo cifras leídas en una fuente; nunca decir que algo va a subir ni qué comprar.

### Video largo semanal (se produce el domingo a las 06:30 y sale a las 12:00; aprobación antes de las 11:30)
**Se hace con el motor Citarivo en formato `largo`** (1920x1080; sección "Video largo del domingo" de `citarivo/LEEME.md`; desde el 7/12/2026).
"La semana en tu bolsillo" (8–12 min): las 5 noticias de la semana para México, qué significan para tu dinero, la tasa de CETES y el dólar, y lo que viene. Capítulos en la descripción (00:00 …), miniatura con una cifra grande. Mismo flujo de aprobación por Telegram.
