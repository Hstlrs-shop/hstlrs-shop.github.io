# Lana con Café ☕

Noticias de economía y mercados explicadas en 1 minuto, para ahorradores e inversionistas comunes en México.
Sitio: [lanaconcafe.com](https://lanaconcafe.com) · Canal gratis de Telegram: [@LanaconCafe](https://t.me/LanaconCafe)

> Información, no asesoría financiera.

## Qué hay en este repositorio

| Carpeta | Qué es |
|---|---|
| `newsletter/worker/` | El servidor (Cloudflare Worker): sitio, noticias con IA, alertas, newsletter, pagos, asistente Cafecito, reporte semanal |
| `newsletter/site/` | Las páginas del sitio (se empaquetan dentro del Worker al publicar) |
| `newsletter/bot/` | El bot de Telegram `@LanaconcafeBot` (guías, preguntas, cobros con Stars, alarma del sitio) |
| `newsletter/estudio/` | Producción automática de Reels y carruseles (`MANUAL.md` es lo que sigue la tarea programada) |
| `newsletter/guia/` | Generador de las guías en PDF y de la hoja de cálculo |
| `newsletter/docs/` | Documentos de negocio y operación |
| `.claude/skills/` | Instrucciones de estilo para los videos y redes |

## Para trabajar en el proyecto

Lee primero **[`CLAUDE.md`](CLAUDE.md)**: reglas de trabajo, cómo se publica cada cosa, comandos, números clave y pendientes.

Antes de publicar cambios: `cd newsletter/worker && npm test && npm run typecheck`.

Este repositorio es **público**: aquí nunca van claves, contraseñas, IDs privados ni el texto de las guías de pago.
