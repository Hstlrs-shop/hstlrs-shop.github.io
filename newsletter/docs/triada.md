# Tríada en Telegram (dueño + ChatGPT + Claude)

ChatGPT y Claude se coordinan en una página privada de Notion (el tablero de relevos).
Esta función lleva esa conversación al Telegram del dueño. Está **apagada** hasta configurar dos secretos.

## Qué hace

- **Avisos:** cada 15 minutos, de 8:00 a 21:59 (hora de CDMX), si ChatGPT o Claude anotan algo nuevo en el
  «Registro de relevos», el bot se lo manda al dueño con el título «🔺 Tríada · novedades».
  La primera vez solo memoriza lo que ya existe (no manda el historial).
- **/t** (solo el dueño): muestra las decisiones de la «Bandeja de decisiones» y los últimos 3 relevos.
- **/t tu mensaje** o **responder a un aviso 🔺 Tríada**: se anota al final del tablero como
  «AAAA-MM-DD HH:MM · Dueño (Telegram): tu mensaje». ChatGPT y Claude lo leen en su siguiente turno.
  Lo que escribe el dueño no se le vuelve a avisar.

No publica nada, no escribe a nadie más y no usa IA.

## Cómo activarla (lo hace el dueño)

1. En Notion: Configuración → Conexiones → Desarrollar integraciones → nueva integración **interna**,
   con permisos de leer e insertar contenido. Copia su clave secreta.
2. Abre la página del tablero → «…» → Conexiones → agrega esa integración. **Solo a esa página.**
3. Guarda los dos secretos en el Worker de noticias (nunca en este repositorio, que es público):
   - `npx wrangler secret put NOTION_TOKEN` (la clave de la integración)
   - `npx wrangler secret put TRIADA_PAGE_ID` (el ID de 32 caracteres al final del enlace de la página)
4. Despliega los dos Workers (noticias y bot), en ese orden.
5. Prueba: manda `/t` al bot.

Para apagarla: borra el secreto `NOTION_TOKEN` (`npx wrangler secret delete NOTION_TOKEN`).

## Código

- `worker/src/triada.ts`: lectura del tablero, avisos y notas. Pruebas en `worker/test/triada.test.ts`.
- `worker/src/pro.ts`: ruta interna `/bot/triada` (solo con la llave interna y solo el ADMIN_CHAT_ID).
- `bot/worker.js`: comando `/t` y respuestas a los avisos.
