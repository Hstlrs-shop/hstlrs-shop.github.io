# Lana con Café: guía para Claude

## Reglas de trabajo (léelas primero)

1. **El dueño no sabe programar.** Explica todo en español sencillo, sin tecnicismos. Si usas un término técnico, dilo en una frase simple la primera vez.
2. **Pasos pequeños.** Un cambio a la vez. Después de cada uno: qué cambió, cómo se probó y qué sigue.
3. **Pide permiso antes de:**
   - instalar cualquier cosa (paquetes, programas, conectores);
   - borrar archivos, datos o tablas;
   - gastar dinero o créditos: planes de pago, la API de Claude en pruebas, créditos de vidIQ o de voz (Speko), anuncios.
4. **Nunca pongas claves, tokens o contraseñas en el código** ni en este repositorio, que es **público**. Van como secretos de Cloudflare (`npx wrangler secret put NOMBRE`) o en el prompt privado de la tarea programada.
5. **Todo el contenido es información, no asesoría de inversión.**
   - Nunca digas "compra" o "vende".
   - Cada cifra sale de una fuente oficial o citada; nunca inventes datos.
   - Cada pieza publicada lleva "Información, no asesoría financiera".
6. **Nada se publica en redes sin el ✅ del dueño en Telegram.**
7. **Datos privados fuera del repositorio:** IDs de cuentas de redes, la carpeta de Drive, la llave de la cola de aprobaciones, el texto de la guía de pago y el conflicto de interés del dueño.
8. **Las señales de Bitcoin (`scalp*.ts`) no se publican ni se venden sin aprobación explícita del dueño.** Hoy son solo para el dueño. Cualquier cambio que las muestre a otras personas (canal, bot, sitio, plan de pago) necesita su permiso por escrito en el chat.

## Encargo de contenido del atlas · PR #6

Al dueño le gustaron los duelos entre países y pidió que Claude continúe la serie. Empieza por el [piloto de México y Estados Unidos](newsletter/estudio/ATLAS.md). Entrega la primera revisión y el siguiente guion en borrador. El encargo conserva la aprobación por pieza en Telegram y el trabajo en curso de sueldo neto.

El atlas, sus datos y la calculadora de sueldo neto conviven en la rama del [PR #6](https://github.com/Hstlrs-shop/hstlrs-shop.github.io/pull/6). Antes de publicar cambios del sitio comprueba que tu copia conserve las dos funciones. Una copia anterior puede quitar los duelos aunque la calculadora siga disponible.

## Qué es Lana con Café

Noticias de economía y mercados explicadas en 1 minuto, para ahorradores e inversionistas comunes en México. El tono es cercano y claro, "con el primer café". Nunca es alarmista ni de "hazte rico".

## Canales

| Canal | Qué recibe la gente | Estado |
|---|---|---|
| **Sitio web** [lanaconcafe.com](https://lanaconcafe.com) | Noticias con resumen propio, "Dólar hoy", "Bitcoin hoy", "CETES hoy", calculadora de inflación, guía gratis | En vivo |
| **Newsletter diario matutino** | La edición del día, lunes a viernes a las 5:17 a.m. (hora de México), en el sitio (`/edicion.html`) y en Telegram | En vivo; **sin envío por correo todavía** |
| **Alertas en Telegram** | Canal gratis `@LanaconCafe` (noticias fuertes con 15 min de retraso, máx. 12 al día, de 6:30 a 22:00) y bot `@LanaconcafeBot` (guías, preguntas a la IA, cobros) | En vivo |
| **YouTube, Instagram y TikTok** | 3 videos diarios (Reels y Shorts), con aprobación del dueño | En vivo |
| **Plan Pro** | Alertas al instante, radar personal, IA que responde dudas y briefing a las 7:00 | Precio $99 MXN/mes (fundadores, los primeros 100), luego $149. **El cobro con Mercado Pago aún no está configurado** |

Productos digitales en el bot, cobrados con Telegram Stars:
- Guía gratis "Tu primera inversión en México", para quien se une al canal.
- "Plan de inversión en 30 días", 875 Stars (≈ $349 MXN), con reembolso en 7 días.

## Stack técnico (con qué está hecho)

- **Lenguajes:**
  - TypeScript: el servidor.
  - JavaScript: el bot y la web.
  - Python: los videos y las guías.
- **Hosting:** Cloudflare Workers, código que corre en los servidores de Cloudflare sin un servidor propio. Son dos:
  - `lanaconcafe-news`: sitio, noticias, alertas, IA, pagos y cola de videos.
  - `lanaconcafe`: el bot de Telegram.
- **Base de datos:**
  - Cloudflare **D1** (SQL): noticias, ediciones, miembros, compras, aprobaciones y consumo de IA (`ai_usage`).
  - **KV** (almacén rápido): archivos de las guías, videos de vista previa y estado del bot.
- **IA:** API de Claude.
  - **Haiku 5.5:** clasifica cada noticia (impacto 1–5, activos, titular y resumen en español).
  - **Sonnet 5.5** (desde el 10/12/2026, `CLAUDE_FAST_MODEL`; antes Haiku): responde en el bot, Cafecito, «¿Por qué se movió?», «¿Y eso a mí qué?» y escribe el guion del audio. Recibe la tasa de CETES (Banxico) y la inflación (INEGI) del día. Ganó 4 de 5 preguntas en la prueba contra Haiku; cuesta 20 veces más por token.
  - **Opus 5.5:** redacta la edición diaria y los análisis profundos.
- **Producción de video:** una tarea programada de Claude Code (modelo Sonnet 5.5) corre 6 veces al día. Usa:
  - Voz: Valeria de Speko desde el 29/12/2026 (Fraga la eligió porque Dora sonaba robótica). Sin saldo en Speko: Kokoro «Dora», gratis (`newsletter/estudio/citarivo/voz_kokoro.py`).
  - Mixkit: video y música con licencia libre.
  - Python con ffmpeg y OpenCV: edición.
  - Playwright: render de escenas.
  - vidIQ: programación en Instagram, TikTok y YouTube.
  - Google Drive: archivos de video.
- **Servicios externos:** Telegram Bot API (mensajes y cobros con Stars), Mercado Pago (suscripción Pro, pendiente), ManyChat ("Comenta GUÍA" en Instagram), Google Search Console.
- **De dónde salen los datos de mercado:**
  - **Noticias** (RSS, revisadas cada minuto):
    - Fed, BCE, Banco de Inglaterra, SEC y Casa Blanca.
    - MarketWatch, BBC, Al Jazeera, Investing.com, El Financiero, Expansión, El Universal y Google News.
  - **CETES y UDI:** Banxico (página pública de subastas, guardada 3 horas).
  - **Inflación:** INEGI. Se actualiza **a mano** cada mes en `INFLATION_PCT` e `INFLATION_PERIOD` (worker/wrangler.toml).
  - **Bitcoin:** Coinbase y Bitstamp.
  - **Gráficas en el sitio** (dólar, bolsas): widgets de TradingView.

## Cómo está organizado el código

| Carpeta | Para qué sirve |
|---|---|
| `newsletter/worker/` | **El cerebro.** Worker principal en TypeScript |
| `newsletter/worker/src/` | Código: `ingest.ts` (lee y clasifica noticias, alertas), `digest.ts` (edición diaria), `ai.ts` (llamadas a Claude y su registro de consumo), `pro.ts` (plan Pro, radar, briefing), `studio.ts` (cola de aprobación de videos, guías, enlaces), `payments.ts` (Mercado Pago), `tools.ts` (CETES e inflación), `seo.ts` (páginas Dólar/Bitcoin hoy), `scalp*.ts` (señales de Bitcoin), `youtube*.ts` (ciclo YouTube → Telegram), `index.ts` (rutas y horarios) |
| `newsletter/worker/migrations/` | Cambios a la base de datos, numerados (001 a 010) |
| `newsletter/worker/schema.sql` | Esquema base de la base de datos |
| `newsletter/worker/test/` | Pruebas automáticas |
| `newsletter/worker/scripts/` | Empaquetado del sitio y laboratorios de backtest de Bitcoin |
| `newsletter/site/` | La web estática (portada, precios, ediciones, mercados). Se empaqueta dentro del Worker al desplegar |
| `newsletter/bot/` | Bot de Telegram (`worker.js`). Los `*.original.js`, `*.v8.js` y el `.diff` son copias viejas |
| `newsletter/estudio/` | Producción de videos: `MANUAL.md` (las reglas que sigue la tarea programada, con el plan de temas de diciembre), `lecciones.md`, `aprobaciones.py` (cola de ✅/❌) `citarivo/` (**motor oficial desde el 7/12: Citarivo v0.4**, con estilo «futurista» por defecto desde el 19/12: taza protagonista, letra Space Grotesk (antes D-DIN), transiciones tipo comercial y sonidos; `engine.py reel`, guía en `citarivo/LEEME.md`), `historia/` ("La historia del día", respaldo; su `build.py` graba ambos motores, `voces.py`) y `scripts/` (motor anterior, carrusel, QR, clips de Mixkit). Paquetes de Python en `newsletter/requirements.txt` |
| `newsletter/guia/` | Generador de las guías en PDF y de la hoja de cálculo (el texto de la guía de pago no se sube) |
| `newsletter/docs/` | Documentos: modelo de negocio, despliegue, operación diaria y señales |
| `newsletter/media/` | Render de imágenes para redes |

## Cómo se publica cada cosa

| Qué | Cuándo | Automático o manual |
|---|---|---|
| **Leer y clasificar noticias** | Cada minuto | Automático (Worker + Claude Haiku) |
| **Alertas Pro** | Al instante (impacto 3+) | Automático, pero **el canal Pro todavía no existe** (`TELEGRAM_PRO_CHAT` pendiente) |
| **Alertas del canal gratis** | 15 min después, máx. 12 al día, solo de 6:30 a 22:00 (de noche solo impacto 5) y repartidas en el día (`ritmoCanal` en `textutil.ts`). Antes del 8/12 el cupo de 8 se gastaba de madrugada y de día no salía nada | Automático |
| **Newsletter (edición diaria)** | Lunes a viernes 5:17 a.m. | Automático: Claude Opus la redacta, se guarda en el sitio y se avisa en Telegram. **Por correo no sale** hasta configurar `DIGEST_WEBHOOK_URL` (Beehiiv, Buttondown o Make) |
| **Kit de contenido** (guion y captions) | 6:30 a.m. | Automático e interno: desde el 8/12 ya no se manda al dueño; el estudio lo convierte en el Reel de noticias de la 1:30 p.m. (`/api/kit`). Con `/kit` en el bot se puede pedir a mano |
| **Videos en redes** | Producción a las 6:30, 11:30 y viernes 16:30; revisión a las 8:30, 12:30 y 19:30 (horario del dueño desde el 28/11; el ✅ del video de las 8:30 vale hasta las 8:30) | Semiautomático: la tarea produce el video y lo manda a Telegram; **el dueño aprueba con ✅** y solo entonces se publica |
| **YouTube → Telegram** | Cada 15 min | Automático: anuncia los videos nuevos del canal |
| **Inflación** | Cada mes (~día 9) | **Manual**: cambiar `INFLATION_PCT` y `INFLATION_PERIOD` y desplegar |
| **Comercial y piezas especiales** | Cuando se piden | Manual, con Claude |

## Comandos

Todo se corre desde `newsletter/worker/`. En las sesiones en la nube de Claude, Cloudflare se autentica solo con `CLOUDFLARE_API_TOKEN=proxy-injected` antes del comando.

```bash
cd newsletter/worker
npm install                 # instalar dependencias (pide permiso antes)
npm test                    # pruebas automáticas (101 pruebas, deben pasar todas)
npm run typecheck           # revisa que el código no tenga errores de tipos
npm run dev                 # correr el Worker en local (simula los horarios con --test-scheduled)
npm run deploy              # publicar el Worker y el sitio en Cloudflare (pide permiso antes)

# Bot de Telegram (usa el wrangler de la carpeta worker)
npx wrangler deploy --config ../bot/wrangler.toml

# Base de datos (D1): aplicar un cambio nuevo
npx wrangler d1 execute lanaconcafe-news-db --remote --file migrations/NNN_nombre.sql
# Ojo: `wrangler d1 migrations apply` falla porque las migraciones viejas se aplicaron a mano.

# Consultar la base (gasta lecturas del límite diario gratis)
npx wrangler d1 execute lanaconcafe-news-db --remote --command "SELECT ..."

# Cola de videos (necesita la variable STUDIO_TOKEN, que NO está en el repo)
python3 ../estudio/aprobaciones.py today
```

Antes de desplegar, siempre: `npm test` y `npm run typecheck`. Después, revisa que estas páginas respondan: `/`, `/dolar-hoy`, `/cetes-hoy`, `/api/kit`.

## Números clave (medir cada lunes)

Córrelos **una vez por semana**. Antes de correrlos, avisa al dueño cuántas lecturas de D1 gasta; la última vez, las consultas de la base gastaron **4,820 lecturas**, menos del 0.1 % del límite diario.

| Número | Dónde se mide | Cómo |
|---|---|---|
| Miembros del canal `@LanaconCafe` | Telegram | El dueño manda `/stats` al bot. No se puede leer desde la sesión de Claude porque requiere la llave del bot |
| Usuarios del bot | KV del bot (no gasta lecturas de D1) | `npx wrangler kv key list --namespace-id 8b002a988c5d49db8dc3ab2820239ed5 --remote --prefix "u:"` y contar. También sale en `/stats` |
| Compras con Stars, suscriptores Pro, clics y gasto de IA | D1 | Consultas de abajo |
| Visitas del sitio | Analítica de Cloudflare (no gasta D1) | Consulta GraphQL de abajo. **Ojo:** incluye robots y buscadores, así que es un techo, no visitas reales |

Consultas de D1 (desde `newsletter/worker/`, con `--json --command "..."`; con `--file` no devuelven resultados):

```sql
-- Compras con Stars (sin reembolsos), en total y de los últimos 7 días
SELECT product, COUNT(*) AS compras, COALESCE(SUM(stars),0) AS stars,
       SUM(created_at > (strftime('%s','now') - 7*86400) * 1000) AS compras_7d
FROM purchases WHERE refunded = 0 GROUP BY product;
SELECT COUNT(*) AS reembolsos FROM purchases WHERE refunded = 1;

-- Suscriptores Pro (pagos) y pruebas activas
SELECT plan, status, COUNT(*) AS n FROM members GROUP BY plan, status;
SELECT COUNT(*) AS pruebas_activas FROM trials WHERE until > strftime('%s','now') * 1000;

-- Clics de los enlaces por red (/ig, /tt, /yt, /x…), últimos 7 días
SELECT src, dest, SUM(n) AS clics FROM clicks
WHERE day >= date('now','-7 days') GROUP BY src, dest ORDER BY clics DESC;

-- Vistas de páginas de noticias publicadas en los últimos 7 días
SELECT COALESCE(SUM(views),0) AS vistas, COUNT(*) AS noticias FROM news
WHERE detected_at > (strftime('%s','now') - 7*86400) * 1000;

-- Gasto de IA de la semana (USD, con precios de lista de Anthropic)
SELECT task, model, COUNT(*) AS llamadas, SUM(input_tokens) AS entrada, SUM(output_tokens) AS salida,
  ROUND(SUM(
    (CASE WHEN model LIKE 'claude-haiku%' THEN 0.10 WHEN model LIKE 'claude-sonnet%' THEN 2.0 ELSE 4.0 END)
      * (input_tokens + cache_write * 1.25 + cache_read * 0.1)
  + (CASE WHEN model LIKE 'claude-haiku%' THEN 0.50 WHEN model LIKE 'claude-sonnet%' THEN 10.0 ELSE 20.0 END)
      * output_tokens) / 1000000.0, 4) AS usd
FROM ai_usage WHERE ts > (strftime('%s','now') - 7*86400) * 1000
GROUP BY task, model ORDER BY usd DESC;
```

Visitas (analítica de Cloudflare, por día; `ZONA` es el id de la zona `lanaconcafe.com`, que sale de `GET /client/v4/zones?name=lanaconcafe.com`):

```graphql
{ viewer { zones(filter: {zoneTag: "ZONA"}) {
  httpRequests1dGroups(limit: 10, filter: {date_geq: "AAAA-MM-DD", date_leq: "AAAA-MM-DD"}) {
    dimensions { date } sum { pageViews } uniq { uniques } } } } }
```

## Costos mensuales

Lo que se sabe al 26/11/2026. Donde dice "no registrado", el dueño debe anotar el monto.

| Servicio | Para qué | Costo | Notas |
|---|---|---|---|
| Cloudflare Workers, D1 y KV | Sitio, bot, base de datos | **$0** (plan gratis) | Límite de D1: 5 millones de lecturas al día. El plan de pago cuesta 5 USD al mes y da mucho más margen |
| Dominio `lanaconcafe.com` | Dirección del sitio | No registrado | Pago anual |
| API de Claude (Anthropic) | Clasificar noticias, edición diaria, IA del bot | Por uso; se mide cada semana con `ai_usage` | Haiku 5.5: 0.10 / 0.50 USD por millón de tokens (entrada / salida). Opus 5.5: 4 / 20 USD |
| Suscripción de Claude (claude.ai) | Claude Code y la tarea programada de videos | No registrado | Tiene límite semanal de uso; la tarea ya corre con Sonnet 5.5 para gastar menos |
| vidIQ | Programar videos en 3 redes | No registrado | Funciona con créditos; al 26/11 quedaban 20 y se renuevan a 150 el 8 de diciembre |
| Speko | Voz de los videos | Por uso; no registrado | |
| ManyChat | "Comenta GUÍA" en Instagram | $0 (plan gratis) | Ofrece prueba Pro de 14 días |
| Mixkit, Telegram, GitHub, Search Console, Google Drive | Video y música, bot y canal, código, SEO, archivos | $0 | Google Drive gratis hasta 15 GB |
| Telegram Stars | Cobro de guías | Comisión por venta | Revisar la comisión vigente antes de calcular ingresos |
| Mercado Pago | Cobro del plan Pro (pendiente) | Comisión por venta | Revisar la comisión vigente al configurarlo |

## Mejoras del 29/11/2026 (en vivo)

- **Cafecito en el sitio** (`worker/src/cafecito.ts` + `site/cafecito.js`): asistente con Haiku, 3 preguntas al día por persona y 300 al día en total; gasto en `ai_usage` como "cafecito".
- **Reporte semanal** (`worker/src/report.ts`): lunes 8:00 CDMX al admin; también con `/reporte` en el bot.
- **Alarma del sitio** (bot, cada 5 min): avisa si `/`, `/dolar-hoy`, `/cetes-hoy` o `/api/kit` fallan ~10 min, y cuando se recuperan. Respaldo de D1: Time Travel de Cloudflare (automático).
- **Clics sin robots** (`worker/src/robots.ts`): desde el 29/11 los clics de la bio no cuentan robots ni vistas previas; los números anteriores están inflados.
- **Capítulo 1 directo** (`/go/pdf`): se abre sin Telegram; la guía completa sigue en el bot.
- **Aprobar todos** los videos/carruseles pendientes con un botón, y **carrusel diario** a las 18:00 (`estudio/scripts/carrusel.py`, sección del MANUAL).
- **Cafecito presentadora** e **intro "¡Buenos días!"** (estilo anterior; del 1/12 al 6/12 los Reels usaron "La historia del día" en `estudio/historia/`; desde el 7/12 usan el motor Citarivo en `estudio/citarivo/`).
- **Correo** `hola@lanaconcafe.com` (Email Routing de Cloudflare, reenvía al correo personal del dueño). Páginas `nosotros.html` y `reembolsos.html` publicadas; `privacidad` espera la SAS (borrador en `newsletter/borradores/`).

## Bot: novedades del 7/12/2026

- **💰 Mi ahorro** (`/ahorro Nu 8% 10000`, `worker/src/ahorro.ts`): intereses a 1 año, retención provisional de ISR (`ISR_RETENCION_PCT`, 0.68 % en 2027 por la LIF 2027) e inflación (INEGI), junto a CETES 28 días (Banxico). Sin IA. **En vivo.**
- **📈 Acciones** (`/accion apple`, `worker/src/acciones.ts`): precio de acciones de EE.UU. con Twelve Data (plan gratis, sin Bolsa Mexicana; secreto `TWELVE_DATA_KEY`). Cada precio se guarda 5 minutos.
- **🤖 ¿Por qué se movió?** (botón bajo cada precio): Claude Haiku explica el movimiento con nuestras noticias de impacto 2+ de los últimos 2 días y, si hay menos de 2, con Google Noticias al momento (gratis); siempre las cita. Usa el cupo diario de preguntas (`LIMITS.asks`), la explicación de cada empresa se guarda 15 minutos y el gasto queda en `ai_usage` como "porque". Índice `idx_news_impact_detected` (migración 010, ~400 lecturas por consulta).

- **📰 ¿Y eso a mí qué?** (`worker/src/explica.ts`, ruta `/bot/explica`): si alguien reenvía al bot una noticia (de cualquier canal o persona) o pega un link, Haiku explica qué significa para su dinero. Lee la página (máx. 400 KB, 7 s) o usa el texto reenviado; usa el cupo diario de preguntas y cita la fuente. Para registrar el canal Pro, el admin ahora manda primero `/registrarcanal` y luego reenvía un mensaje del canal.

- **🗓️ Mi resumen del domingo** (`armarResumen` en `worker/src/textutil.ts`, `resumenDomingo` en `pro.ts`): cada domingo a las 10:00 CDMX, a quien tiene temas en su radar le llegan las noticias de la semana de esos temas (impacto 2+) y las 3 más fuertes. Sin IA; una consulta por índice (~2,000 lecturas a la semana). Cada quien lo ve cuando quiera con `/misemana`.

- **🎧 Cafecito en audio** (`worker/src/audio.ts`): lunes a viernes entre 5:25 y 5:40 CDMX, Haiku resume la edición en un guion de ~1 min (revisado: largo, sin "compra/vende", con aviso), Speko lo graba con Valeria (~0.02 USD por audio) y llega al admin con ✅/❌. **Solo con el ✅ sale en el canal gratis**; luego cualquiera lo pide con `/audio`. El admin puede generar uno a mano con `/audioprueba` (gasta otra vez). Necesita el secreto `SPEKO_API_KEY` en `lanaconcafe-news`; sin él no hace nada. El archivo sube por la ruta interna del bot `/internal/tgfile`. Gasto en `ai_usage` como "audio".

- **Sitio (7/12):** `/cetes-hoy#compara` tiene "Compara tu ahorro contra CETES" (misma fórmula que `/ahorro`, con `ISR_RETENCION_PCT`), y la portada un recuadro "🤖 Nuevo en el bot" con enlaces `/go/ahorro`, `/go/accion`, `/go/bot` y `/go/radar` (cuentan clics por red con `?s=`).

## Portada nueva (12/12/2026, aprobada por Fraga)

- `/` la arma `vistaPortada(env, true)` en `worker/src/latam.ts`: colores de la marca, tablero del dólar de 5 países (México, Colombia, Argentina, Perú, Chile) con fuente oficial, mapa de Latinoamérica, cinta de índices de TradingView y noticias. Los datos salen de `/api/latam` (caché 30 min). `/vista-portada` es la misma página sin indexar, para probar cambios. Desde el 12/12 (aprobado por Fraga) el mapa es "Mapa en vivo": pestañas Dólar/Tasa/Inflación, etiquetas por capital, ficha al pasar el ratón, arcos animados y acercamiento al país (variable `M2` en el script de la página).
- La portada anterior sigue en `site/index.html`. Para volver a ella: quitar la línea `if (p === "/" ...)` en `worker/src/index.ts` y desplegar, o regresar a la versión anterior del Worker con `npx wrangler rollback`.

## Calculadoras de Latinoamérica (desde el 12/12/2026)

- Lista y orden en `worker/src/herramientas.ts` (`HERRAMIENTAS`): cada una aparece sola en `/herramientas` y el panel cuenta sus vistas.
- **#2 Dólar hoy por país** (`worker/src/dolarpais.ts`): `/dolar-hoy-colombia`, `/dolar-hoy-argentina` (oficial BCRA + blue marcado "no oficial"), `/dolar-hoy-peru`, `/dolar-hoy-chile`. Usa los mismos datos de `/api/latam` (`datosLatam` en `latam.ts`, caché 30 min). México sigue en `/dolar-hoy`. Pruebas: `test/dolarpais.test.ts`.
- **#3 Convertidor de monedas** (`worker/src/convertir.ts`): `/convertir` (elige cualquier par) y 30 páginas fijas `/convertir-mxn-a-cop`, etc., entre USD, MXN, COP, ARS, PEN y CLP. Mismos datos oficiales de `/api/latam`; entre dos monedas latinoamericanas el tipo de cambio es cruzado vía dólar y la página lo dice. Pruebas: `test/convertir.test.ts`.
- **#4 Interés compuesto** (`worker/src/interes.ts`, `/interes-compuesto`, 17/12/2026): selector de moneda (MXN, COP, ARS, PEN, CLP); tasa del banco central e inflación de cada país como referencia, de `/api/latam`. Colombia y Argentina hoy no traen tasa ni inflación oficial en `/api/latam`: la calculadora funciona en su moneda, pero sin referencia. Pruebas: `test/interes.test.ts`.
- **#5 Sueldo neto** (`worker/src/sueldo.ts`, `/sueldo-neto`, 21/12/2026): México con fuentes oficiales; desde el 27/12/2026 también Colombia, Chile, Argentina y Perú (`sueldo-latam.ts`, `LATAM_PUBLICADO`), publicados «por confirmar» por decisión de Fraga, con aviso en cada cifra sin fuente oficial. Antes era solo México (ISR del Anexo 8 RMF 2026, subsidio para el empleo 15.02 % de la UMA hasta $11,492.66, UMA 2026 de INEGI y cuota IMSS del trabajador de la Ley del Seguro Social). Colombia, Argentina, Perú y Chile faltan hasta verificar sus tablas oficiales. **Siguiente vuelta de la calculadora: estos 4 países, antes de la #6 finiquito** (Fraga, 22/12/2026: «Sí, los 4 países»). **En enero de 2027 hay que cambiar las tablas** (`MX_SUELDO`). Pruebas: `test/sueldo.test.ts`.
- **Vista previa «Tu yo de 65 años»** (`worker/src/yo65.ts`, `/vista-yo65`, sin indexar ni enlazar): la foto se procesa solo en el navegador; espera el sí de Fraga.

## Videos diarios desde la sesión del newsletter (25/12/2026, sí de Fraga)

- A las 6:47 la rutina «LCC · Tendencias y guiones» manda a esta sesión los 2 guiones por send_message. El mensaje empieza con «GUIONES LCC · AAAA-MM-DD».
- Formato desde el 29/12/2026 (Fraga, 28/12: «Si pero aplícalo de una vez»): de lunes a viernes, 1 reel a las 10:00 (máximo 60 s). Lunes «Mito o dato»: Cafecito lee una frase que circula, la respuesta lleva fuente oficial y cierra con «¿Te lo habían dicho?». Martes, jueves y viernes «¿Y a mí qué?»: una noticia, la cifra en pesos para un sueldo de ejemplo, fuente en pantalla y cierre «¿Cuánto te tocaría a ti? Comenta tu sueldo». Miércoles, la noticia fuerte de la semana en 1 minuto. Martes y jueves, además, carrusel «La cuenta de Cafecito» a las 18:00 (la cuenta paso a paso; la última lámina lleva la calculadora del sitio). El fin de semana no hay piezas nuevas. Se dejan «5 noticias» y el dato curioso; la plantilla y la calculadora del «Reto 52 semanas» quedan en pausa. Cada pieza lleva un solo llamado, hacia Telegram (link en la bio), y voz Valeria (Dora si Speko no tiene saldo).
- Formato anterior (27/12 y 28/12/2026): «5 noticias de hoy» (máx. 45 s, 10:00) y «Dato curioso» (máx. 30 s, 20:00).
- Esta sesión arma los videos con el motor Citarivo en estilo futurista. La portada se usa solo como miniatura. Todo video sale con voz (regla de Fraga del 26/12/2026). Si Speko no tiene saldo, el video sale con Dora (Kokoro) y se avisa a Fraga para que recargue Speko.
- Cada mp4 se sube al KV `BOT_KV` con la llave `media:lcc-AAAA-MM-DD-N-<código>` y se sirve en `lanaconcafe.com/media/….mp4`. Quedan borradores sin publicar en vidIQ (YouTube y TikTok, e Instagram cuando se reconecte) en los horarios del formato.
- Al terminar, esta sesión manda a la sesión del canal (session_013DNV1jpbcWYDXgJacHucEv) un mensaje que empieza con «VIDEOS LCC · AAAA-MM-DD», con los enlaces, títulos y pies. La rutina de las 8:41 hace el borrador de Metricool y arma el paquete. Se publica solo con el ✅ de Fraga.

## Seguridad del sitio (03/12/2026)

- `worker/src/security.ts`: encabezados de seguridad en todas las respuestas (CSP, HSTS, nosniff, sin iframes ajenos), claves comparadas en tiempo constante, cuerpos de máximo 1–2 KB en `/api/react` y `/api/subscribe`, freno por IP (30 y 5 por minuto) y rechazo de métodos raros (405).
- `ADMIN_CHAT_ID`, `YT_CHANNEL_ID` (sitio) y `ADMIN_ID` (bot) ya no están en `wrangler.toml`: son secretos de Cloudflare (`npx wrangler secret put NOMBRE`). Los flujos viejos de GitHub se borraron y `src/site-files.ts` ya no se sube (se genera al desplegar).
- Si agregas un widget o servicio externo nuevo en el sitio, añade su dominio a `CSP` en `security.ts` o el navegador lo bloqueará. Prueba con Playwright que no haya "Content Security Policy" en la consola.

## Pendientes y problemas conocidos (al 26/11/2026)

1. **Límite de lecturas de D1 (plan gratis, 5 millones al día).**
   - El 26/11 se agotó y `/cetes-hoy` y `/api/kit` dieron error 500.
   - **Causa real** (medida con la analítica de D1 de Cloudflare): entre las 04:00 y las 08:00 UTC, probablemente un robot visitó 1,460 páginas de noticias. La consulta de "noticias relacionadas" leía ~3,700 filas por página: 5.4 millones de lecturas en 5 horas. En horas normales la base lee 20,000–50,000 filas por hora.
   - **Corrección** (27/11, publicada): las relacionadas leen solo las 80 noticias más recientes por el índice de fecha y se guardan 5 minutos en memoria. En prueba local hace unas 28 veces menos trabajo.
   - La cola del canal gratis también recibió un índice nuevo (migración 009), pero solo sumaba unas 75,000 lecturas: no era la causa.
   - Regla: toda consulta que corra cada minuto **o en cada visita de página** debe usar un índice por fecha y un `LIMIT`. Para ver qué consulta gasta más, usa el conjunto `d1QueriesAdaptiveGroups` de la analítica de Cloudflare.
2. **Plan Pro sin cobro.** Faltan los secretos `MP_ACCESS_TOKEN` y `MP_WEBHOOK_SECRET`, los planes `MP_PLAN_PRO` y `MP_PLAN_API` de Mercado Pago, y crear el canal Pro privado (`TELEGRAM_PRO_CHAT` y `PRO_CANAL_ID` en el bot).
3. **Newsletter sin correo.** Falta `DIGEST_WEBHOOK_URL` para mandarlo por email.
4. **Guía premium "Plan 30 días": escrita (28/11, 19 páginas, fuera del repositorio) y en pausa** hasta que el dueño configure Mercado Pago (pago único: $199 hasta el 15/01/2027, luego $299, reembolso 7 días; Stars ≈ 500). Falta: subirla al KV del bot, el botón de compra de Mercado Pago y avisar a la lista de espera. No se anuncia en videos hasta que el cobro funcione.
5. **Inflación manual** cada mes (ver arriba).
6. **Fase 2 de eficiencia en curso:** medir el costo real por tarea con la tabla `ai_usage`, revisar si la tarea de videos rinde bien con Sonnet 5.5 y quitar conectores que no se usan en claude.ai.
7. **Publicación automática en X y Threads:** en pausa.
8. **Limpieza (29/11):** README nuevo y fuera las copias viejas del bot. Quedan los dos videos del comercial (53 MB) sueltos en la raíz de la sesión (no están en el repositorio) y quitar los 11 conectores que no usa la tarea programada (lo hace el dueño en claude.ai).
9. **La rama de trabajo** es `claude/optimistic-tesla-xe9m8k`. La tarea programada clona esa rama: si cambia, hay que actualizar su prompt.
