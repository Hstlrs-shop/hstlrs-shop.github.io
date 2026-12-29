# Motor Citarivo (v0.4): motor oficial de los Reels de Lana con Café desde el 7/12/2026

Decisión del dueño del 7/12/2026: **todos** los videos de Lana con Café (dato curioso, educativo, noticia del día,
cierre de semana, "IA y tu dinero" y el video largo del domingo) se hacen con este motor. "La historia del día" (`../historia/motor.html`) y
`../scripts/motor_video.py` quedan **solo de respaldo**: úsalos únicamente si este motor falla, y dilo en el resumen.

Estilo: editorial premium. Papel cálido y escenas oscuras color café, titulares en **Fraunces** (incluida, licencia OFL),
cifras en 3D, cubos isométricos, barras 3D, retícula, luz volumétrica, subtítulos automáticos, aviso legal al cierre.
La voz es **Valeria** (Speko, desde el 29/12/2026); si Speko no tiene saldo, **Dora** (Kokoro, gratis). Va con música de Mixkit bajo la voz, con ducking.

**Regla fija (Fraga, 26/12/2026): todo video sale con voz.** Desde el 29/12/2026 la voz es **Valeria de Speko** (Fraga: «Valeria de Speko»; Dora le sonaba robótica y la prioridad es retener audiencia). Antes de grabar, revisa el saldo con Speko `credits_balance_get`: si alcanza para el guion (~0.022 USD por minuto), graba con Valeria. Si no alcanza, graba con **Kokoro «Dora»** (`citarivo/voz_kokoro.py`, gratis) y dile a Fraga en una línea que el video salió con Dora porque Speko no tiene saldo. Recargar Speko es de Fraga. Si ninguna de las dos voces funciona, el video se arma pero **no se sube ni se publica**, y se avisa a Fraga.

**Formato nuevo (Fraga, 26/12/2026, desde el 27/12):** de lunes a viernes, «5 noticias de hoy» (máximo 45 s) a las 10:00 y «Dato curioso» (máximo 30 s) a las 20:00; sábado y domingo, solo el dato curioso a las 20:00. Desde el primer segundo, la voz dice la cifra más fuerte, en una oración corta (el motor la pone gigante desde el primer instante). Sin saludo ni logo al inicio (`sin_intro`, activo por defecto), y la portada va solo como miniatura, no como primer cuadro (`portada_al_inicio: true` la regresa). Todos cierran con una pregunta concreta.

## Pasos (una pieza)

1. **Datos.** Igual que siempre (ver `../MANUAL.md`): noticias de `https://lanaconcafe.com/api/news?limit=40` y
   `https://lanaconcafe.com/api/kit`, o fuentes oficiales para educativos (Banxico, INEGI, CONDUSEF, CNBV, IPAB, CONSAR, SAT).
   **Cada cifra se lee en su fuente**: guarda el nombre, la URL `https://`, la frase citada y la fecha de consulta.
2. **Guion.** De 5 a 7 escenas (el motor acepta de 4 a 9) y de 45 a 60 s. Una idea por escena, en tono humano:
   como una amiga que te cuenta el chisme del día. Escribe las cifras como se dicen.
   - Nunca digas "compra" ni "vende": el motor bloquea el video si aparecen.
   - La última escena termina con "Información, no asesoría financiera" y lleva el componente `firma`.
3. **Reel JSON.** Copia `demos/REEL-EJEMPLO.json` (es CIT-001, aprobado) y cámbialo:
   - `id`: `LCC-AAAA-MM-DD-HHMM`. `marca`: `"lana-con-cafe"`. `portada`: `{"titular", "etiqueta"}`.
   - `fuentes`: cada una con `nombre`, `url`, `cita`, `consultada`. Para que se vea en pantalla, agrega
     `escena` (empieza en 1), `texto` (corto: "Fuente: Banxico · FIX 7/12/2026") y `y` (por defecto 1180).
   - `escenas`: cada una con:
     - `voz`: lo que dice Daniela;
     - `intencion`: ver la tabla de abajo;
     - `comp`: los componentes. Su `at` cuenta los segundos desde el inicio de la escena; si la voz dura más, la escena se estira.
4. **Revisa antes de gastar voz:** `python3 engine.py validar-reel <reel.json>`. Si dice BLOQUEADO, corrige lo que indica.
5. **Voz: Valeria de Speko (elegida por Fraga el 29/12/2026), con Dora de respaldo.**
   - Primero `credits_balance_get` de Speko. Con saldo: Speko `audio_synthesize`, una llamada por escena, con
     `voice` `es-MX-Valeria:MAI-Voice-2.1`, `model` `MAI-Voice-2.1`, `speed` 1.1, `constraints.allowedProviders.tts` `["azure"]`,
     `intent.language` `es-MX` e instrucciones de locutora de radio financiera (cálida, segura, pausas naturales, énfasis en cifras).
     Junta las voces con `python3 ../historia/voces.py voces/<id> <resultado_1> … <resultado_N>` (deja `voces/<id>/voz_N.wav`)
     y escribe `voces/<id>/REGISTRO.json` con `proveedor` «Speko, Valeria (MAI-Voice-2.1)» y `costo_usd`.
     Cuesta unos 0.022 USD por minuto de voz (precio de Speko del 29/12/2026).
   - Sin saldo: `python3 voz_kokoro.py <reel.json>` (Dora, gratis; `pip install -r requirements-voz.txt` la primera vez) y avisa a Fraga en una línea.
   - La carpeta `voces/` no se sube al repositorio. Revisa que el video quede dentro de su duración máxima después de grabar.
6. **Render + auditoría:** el comando es

   ```bash
   python3 engine.py reel <reel.json> --musica <pista.mp3> --inicio <seg>
   ```

   Las pistas de Mixkit ya revisadas están en `../MANUAL.md`, y la pista se descarga de `https://assets.mixkit.co/music/<id>/<id>.mp3`.

   El comando deja en `salida/<id>/` el mp4 1080x1920, el `.srt`, la portada, la miniatura, la `hoja_cuadros.jpg` (un cuadro por escena) e `informe.json`. Además audita el video solo:
   - determinismo;
   - zona segura;
   - textos cortados, tapados por el subtítulo o encimados;
   - errores;
   - audio a 48 kHz y `max_volume` ≤ −0.3 dB;
   - duración.

   Resultados:
   - **Código 0** = `listo_para_aprobacion: true`.
   - **Código 3** = hay `bloqueos` en el informe: corrígelos y vuelve a grabar. **Nunca mandes a aprobación un reel con bloqueos.**
   - **Código 2** = el JSON no pasó la validación.
7. **Mira la hoja de cuadros** (una sola) antes de subir. Si un cuadro se ve mal aunque la auditoría pase, corrígelo.
8. **Subida, borrador de vidIQ y aprobación:** como siempre (`../MANUAL.md`, pasos 9–11). Nada sale sin el ✅ del dueño en Telegram.
   Puedes comprimir para subir: `ffmpeg -i in.mp4 -c:v libx264 -crf 26 -preset slow -c:a aac -b:a 128k -movflags +faststart out.mp4`.

## Video largo del domingo: "La semana en tu bolsillo" (formato `largo`, desde el 7/12/2026)

Mismo motor, mismos candados y mismo estilo, en **horizontal 1920x1080, de 8 a 12 minutos, solo para YouTube**.

1. **Partir del ejemplo.** Copia `demos/LARGO-EJEMPLO.json` y pon `"formato": "largo"` e `id` `LCC-AAAA-MM-DD-1200`.
   El ejemplo es CIT-001 acomodado en horizontal: textos en la columna izquierda y gráficos en la derecha.
2. **Zona segura en horizontal:**
   - x de 120 a 1800 y y de 90 a 1000;
   - textos en `x: 150`, con `w` de 760 a 860;
   - gráficos (`iso`, `barras3d`, `ilustracion`, `recibo`) centrados hacia x ≈ 1380;
   - kicker en `y: 200` y títulos desde `y: 260`.
   - **No pongas nada debajo de y ≈ 830**: ahí va el subtítulo, que en horizontal es una caja centrada de 1100 px que empieza en y = 850.
3. **Estructura (de 40 a 70 escenas de 8 a 12 s):**
   - intro;
   - las 5 noticias de la semana para México, cada una con su cifra y su «¿y eso a ti qué?»;
   - CETES y dólar con la cifra oficial y la fecha;
   - el bloque «IA y tu dinero»;
   - lo que viene la próxima semana, con fechas;
   - cierre con `firma`.
4. **Capítulos.** Pon `"capitulo": "Título"` en la primera escena de cada bloque. Se necesitan al menos 3, y el primero va en la escena 1.
   - El motor escribe `<id>_capitulos.txt` (`00:00 Título…`): pégalo en la descripción de YouTube.
   - Cada capítulo debe durar 10 s o más, porque así lo pide YouTube.
5. **Voz.** Igual que en los Reels: Valeria de Speko con saldo, Dora (`voz_kokoro.py`) sin saldo.
6. **Render.** El comando es

   ```bash
   python3 engine.py reel <largo.json> --musica <pista> --inicio <seg>
   ```

   Tarda unas **4–5 veces la duración del video**: unos 45 minutos para 10 minutos de video.
   Empieza a grabar a más tardar a las 9:30 para tenerlo antes de la aprobación de las 11:30.
   La auditoría revisa cada 0.5 s. El informe bloquea el video si no dura de 8 a 12 minutos o si no mide 1920x1080.
7. **Miniatura y subida.** Sale una miniatura de 1280x720; YouTube pide 2 MB máximo. Súbela con el borrador.
   El destino es solo YouTube, en un borrador de vidIQ.
   La aprobación por Telegram es igual que siempre: id `AAAA-MM-DD-1200`, kind `"educativo"`.

## Intenciones (fijan el look, la cámara, la atmósfera y la transición)

| intencion | look | úsala para |
|---|---|---|
| `pregunta_inicial` | oscuro | el gancho (escena 1): pregunta o cifra en grande |
| `titular_impacto` | papel | la noticia en una frase grande |
| `explicacion_conceptual` | oscuro | explicar cómo funciona algo |
| `visualizacion_cifras` | canela | la cifra protagonista (cifra 3D, barras 3D, cubos) |
| `desarrollo_narrativo` | papel | "¿y eso a ti qué?", pasos, consecuencias |
| `comparacion` | oscuro | A frente a B (cajas iso, barras) |
| `contexto_historico` | papel | años y antecedentes |
| `conclusion` | oscuro | cierre con `firma` y "Información, no asesoría financiera" |

## Componentes más útiles (ejemplos completos en `demos/`)

Zona segura: x de 96 a 900 y y de 180 a 1440. Abajo van los subtítulos: no pongas texto debajo de y ≈ 1440.
Usa siempre `x: 120` y `w: 756` para los textos.
Los colores son **roles de la marca** (`tinta`, `tenue`, `acento`, `enfasis`, `claro:fondo2`…), nunca `#hex`: el motor lo bloquea.
`capa`: `fondo` | `medio` | `frente`.

- `kicker` `{num:"01", texto:"Dólar hoy", x, y:300, at}`: el antetítulo numerado.
- `texto` `{texto, fuente:"serif"|"display", size, x, y, w, fit, enfasis:[palabras], color, peso, at}`: cualquier texto.
  `fit` es la altura máxima, y el tamaño se ajusta solo para caber.
- `titular` `{lineas:[...], size:[...], x, y, w, enfasis, at}`: titular en varias líneas.
- `cifra3d` `{valor | secuencia:[{valor, at}], prefijo:"$", sufijo:"%", decimales:2, x, y, w, size, etiqueta, at}`: la cifra en 3D.
  Ejemplos: `$17.85` (`decimales: 2`) y `7.00%` (`prefijo: ""`, `sufijo: "%"`).
- `barras3d` `{items:[{etiqueta, valor, prefijo, destacado}], x:498, y, escala, yaw:[a,b], elev:[a,b], alto, at}`: comparar valores. Las barras salen proporcionales.
- `barras` `{items:[{etiqueta, valor, sufijo, decimales}], x, y, w, paso, at}`: barras planas.
- `linea` `{serie:[...valores reales], x, y, w, h, at, dur}`: gráfica de línea. **Solo con datos reales.**
- `iso` `{cajas:[{x, y, w, d, h, etiqueta, luz, encenderEn}], x:498, y, escala, yaw, elev, modo:"crecer", at}`: cubos isométricos.
- `ilustracion` `{objetos:[...], etiquetas, cols, x, y, w, h, tam, at}`: objetos dibujados.
  Hay: `casa`, `comida`, `foco`, `autobus`, `frasco`, `auto`, `fabrica`, `barco`, `billete` y `barril`.
  Un nombre que no existe se dibuja como `casa`: revisa la hoja de cuadros.
  - **Regla del dueño (7/12/2026): cada video lleva al menos un dibujo de su tema**, de preferencia en la escena 1.
  - Ejemplos:
    - autos o armadoras: `auto`;
    - industria o empleo en plantas: `fabrica`;
    - exportaciones, aranceles o comercio: `barco`;
    - dólar, peso o remesas: `billete`;
    - petróleo, gasolina o Pemex: `barril`;
    - vivienda: `casa`;
    - inflación o precios de la comida: `comida`.
  - Si el tema no tiene dibujo, usa una foto de Mixkit (componente `foto`).
  - Si el tema se repite, agrega el dibujo nuevo a `OBJ` en `cine/motion.js`, con el mismo estilo de figuras planas y colores de rol.
- `monedas`, `recibo`, `reticula`, `luzvol`, `plano`, `enfoque`: ambientación (ver `demos/`).
- `nota` `{texto, x, y, size:28, at}`: una pastilla corta ("Ejemplo ficticio", "Fuente: …"). No hace saltos de línea: si el texto es largo, se sale de la pantalla y la auditoría lo marca.
- `foto` `{src:"file://…/newsletter/site/assets/<foto>.jpg", credito:"Foto: Mixkit"}`: foto de fondo, virada a color café. Solo fotos de Mixkit de `site/assets`.
- `firma` `{y:740, at:3.4}`: el cierre de marca, con el logo, lanaconcafe.com y el aviso obligatorio.

Si quieres partir de una composición automática, `python3 engine.py plantilla piezas/<pieza>.json` convierte una pieza
del director (solo voz y elementos simples) en un reel editable.

## Pruebas

```bash
python3 -m unittest discover tests     # 75 pruebas, sin render (rápidas)
node tests/render_check.js salida/<id>/_trabajo/_build.json $PWD/cine/cine.html /tmp/auditoria.json
```

## Licencias

- Fraunces: SIL OFL 1.1 (`cine/fuentes/OFL-Fraunces.txt`).
- Música y fotos: Mixkit (licencia libre de Mixkit).
- Voz: Valeria de Speko (Azure MAI-Voice-2.1), pagada por uso. Respaldo: Kokoro-82M (Apache 2.0, uso comercial permitido), local y gratis.
- Sin servicios de IA de imagen ni de video.

## Estilo futurista (estilo por defecto desde el 19/12/2026, aprobado por el dueño)

- Con los colores del sitio nuevo: fondo azul noche, texto claro, acento cian `#73F7FF` y violeta `#B299FF`. Está en `marcas/lana-con-cafe.json` → `v02.estilos.futurista`.
- Es el estilo por defecto (`v02.estilo_defecto` en la marca). Para el estilo anterior, pon `"estilo": "clasico"` en el reel.
- **Gancho automático** (`gancho_auto` en `engine.py`): si el reel no trae `gancho`, se arma solo con la primera oración de la voz de la escena 1 (máximo 5 trozos, que terminen antes de 6.5 s).
- El motor agrega una capa HUD (`hud()` en `cine/runtime.js`): retícula, piso en perspectiva, línea de horizonte, barrido de luz y esquinas de pantalla. No dibuja texto.
- En este estilo los planos de acento claro (`"claro:acento"`) se oscurecen solos para que el texto claro mantenga el contraste (`C.plano` en `cine/motion.js`).
- **Letra:** Space Grotesk, la misma de los titulares del sitio (desde el 24/12/2026; antes D-DIN). Licencia libre (SIL OFL 1.1): `cine/fuentes/space-grotesk-*.woff2` y `OFL-Space-Grotesk.txt`. Se carga local, sin red. D-DIN sigue en `cine/fuentes/` por si se quiere volver.
- **La taza protagonista** (`taza()` en `cine/runtime.js`): taza de vidrio oscuro con borde cian-violeta, vapor en movimiento y la gráfica verde que se traza.
  - **Apertura** (`apertura()`, primer 1.2 s): fondo negro; la taza nace de la luz y vuela al sello de la marca mientras se abre la escena 1.
  - **Sello:** la taza va arriba a la izquierda en todo el video.
  - **Cierre:** la taza grande flota sobre el nombre y el aviso.
- **Transiciones estilo comercial** (solo en este estilo, en orden): `apple` (la escena se acerca y se desenfoca; la nueva llega a foco), `corte` (corte seco con una línea de luz) y `taza` (la escena nueva aparece dentro de la silueta de la taza, que crece hasta llenar la pantalla).
- La animación de apertura se quita del todo al terminar (`display:none`). Así cada cuadro sale idéntico en la prueba de repetición.
- **Versión 3 (19/12):**
  - **Gancho:** frases gigantes al ritmo de la voz, después de la apertura. Van en el campo `"gancho": {"items": [{"texto", "at"}], "fin"}` del reel.
  - **Taza que reacciona:** cada escena puede llevar `"taza": "sube"` (el sello late y la flecha verde se vuelve a trazar) o `"taza": "baja"` (flecha roja hacia abajo). Úsalo solo si el dato de la escena de verdad sube o baja.
  - **Cifra con golpe de luz:** cada vez que la cifra llega a su valor hay un destello, y luego una pausa dramática que oscurece el resto un momento.
  - **Transición `cafe`:** una ola de café con borde de crema.
  - **Tacita en la barra de progreso:** avanza con el video.
  - **Cafecito en el cierre,** con borde de luz y su etiqueta «Imagen hecha con IA».
  - **Portada con la taza grande.**
  - **Sonidos de edición** (`SFX` y `eventos_sonido` en `engine.py`): whoosh, clic, golpe, café y el sello sonoro de dos notas al abrir y al cerrar. Se generan con ffmpeg, sin derechos de terceros ni costo.
  - **Música:** `--musica` con una pista de Mixkit, por ejemplo la 623 «Deep Urban», con `--inicio 6`.
- Publicar sigue necesitando el ✅ del dueño en Telegram.
