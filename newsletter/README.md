# Lana con Café: cómo ejecutar el proyecto

Noticias de economía y mercados explicadas en 1 minuto (sitio, newsletter, Telegram y videos). La fuente de verdad de cómo opera todo es [`../CLAUDE.md`](../CLAUDE.md); esta guía solo explica cómo correr cada parte.

## Requisitos
- **Node.js 22** o mayor. El test runner usa `--experimental-strip-types`.
- **npm**.
- Una cuenta de **Cloudflare**. Solo hace falta para desplegar o usar D1 y KV remotos.
- **Python 3.13** con los paquetes de `requirements.txt` (`pip install -r requirements.txt`). Solo para video, carruseles y guías.
- **Playwright** (Chromium) y **ffmpeg**. Solo para video y PDF.

## 1. Worker principal (sitio + API + noticias)
```bash
cd newsletter/worker
npm install              # wrangler, typescript, @cloudflare/workers-types y @anthropic-ai/sdk
npm test                 # 30 pruebas con el test runner de Node (no necesita red)
npm run typecheck        # empaqueta site/ en src/site-files.ts y corre tsc --noEmit
npm run dev              # wrangler dev --test-scheduled: simula los crons en local
```
- `npm run dev` y `npm run typecheck` ejecutan antes `scripts/build-site.mjs`, que regenera `src/site-files.ts`.
- Para correr en local, crea `newsletter/worker/.dev.vars` con los secretos que necesites (los nombres están en `worker/src/env.ts`, sección «Secretos»). Ese archivo está en `.gitignore`.
- Para la base local: `npx wrangler d1 execute lanaconcafe-news-db --local --file schema.sql` y después cada archivo de `migrations/` en orden. ⚠️ `wrangler d1 migrations apply` no sirve: las migraciones se aplicaron a mano.
- Para simular los crons: `curl "http://localhost:8787/__scheduled?cron=*+*+*+*+*"`.

## 2. Bot de Telegram
```bash
cd newsletter/worker
npx wrangler deploy --config ../bot/wrangler.toml   # usa el wrangler de la carpeta worker
```
- **Secretos:** `BOT_TOKEN`, `WEBHOOK_SECRET`, `INTERNAL_SECRET` y `FORWARD_SECRET`.
- **Webhook:** registrarlo con `setWebhook` usando `secret_token` = `WEBHOOK_SECRET`.

## 3. Desplegar a producción (manual)
```bash
cd newsletter/worker
npm test && npm run typecheck
npm run deploy                      # empaqueta el sitio y ejecuta wrangler deploy
```
- Después de desplegar, comprueba que respondan `/`, `/dolar-hoy`, `/cetes-hoy` y `/api/kit`.
- **Secretos:** se cargan con `npx wrangler secret put NOMBRE`. Nunca en el código.
- **Seguridad:** encabezados, límites y comparación de claves en `worker/src/security.ts`. Un dominio externo nuevo en el sitio debe agregarse a la `CSP` de ese archivo.

## 4. Video "La historia del día" (motor oficial)
```bash
cd newsletter/estudio/historia
python3 voces.py <carpeta> <resultados_de_Speko...>      # crea voz_1.wav … voz_N.wav (48 kHz)
# escribe <carpeta>/escenas.json (ver ejemplo_escenas.json y LEEME.md)
python3 build.py <carpeta> <musica.mp3> <segundo_inicio>  # crea <carpeta>/final.mp4 (1080x1920)
```
- **Requisitos:** Playwright con Chromium y ffmpeg.
- **Copias locales:** `rough.js` y `caveat.ttf` vienen en la carpeta, así que no necesita internet.
- **Revisión antes de publicar:** audio a 48 kHz con `max_volume` ≤ −0.3 dB y una hoja de cuadros.

## 5. Otros scripts
| Script | Para qué |
|---|---|
| `newsletter/estudio/aprobaciones.py today` | Cola de aprobaciones. Necesita la variable `STUDIO_TOKEN` |
| `newsletter/estudio/scripts/carrusel.py` | Carrusel 1080×1350 |
| `newsletter/guia/render-guia.cjs` y `hoja-plan.py` | PDF y Excel de las guías. El texto de la guía de pago **no** está incluido |
| `newsletter/worker/scripts/backtest-scalp.ts` y `lab-*.ts` | Laboratorios de señales de BTC (descargan datos de Bitstamp) |

## 6. Mantenimiento mensual
La inflación se actualiza a mano: cambia `INFLATION_PCT` e `INFLATION_PERIOD` en `newsletter/worker/wrangler.toml` (dato de INEGI, ~día 9) y despliega.
