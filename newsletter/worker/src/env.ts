export interface Env {
  DB: D1Database;
  BOT_KV?: KVNamespace;        // KV de tu bot "lanaconcafe" (para llenar /noticias)
  BOT?: Fetcher;               // service binding al bot: envía a Telegram con SU token (no hace falta copiarlo)

  // Variables (wrangler.toml [vars])
  BRAND: string;
  SITE_URL: string;
  COUNTRY: string;
  CLAUDE_MODEL: string;        // clasificación, edición diaria y /analiza
  CLAUDE_CLASSIFY_MODEL?: string; // clasificación de noticias (por defecto claude-haiku-5-5)
  CLAUDE_FAST_MODEL?: string;  // preguntas rápidas a Lana (por defecto claude-haiku-5-5)
  AI_MIN_SCORE: string;        // puntuación heurística mínima para pasar por IA
  PRO_MIN_IMPACT: string;      // impacto mínimo para alerta instantánea al canal Pro
  FREE_MIN_IMPACT: string;     // impacto mínimo para el canal gratuito
  FREE_DELAY_MIN: string;      // minutos de retraso para gratis (web, RSS y canal)
  FREE_DAILY_MAX?: string;     // máx. alertas al día en el canal gratis (12)
  FREE_START_MIN?: string;
  FREE_END_MIN?: string;
  FREE_GAP_MIN?: string;       // minutos mínimos entre alertas del canal gratis (40)
  TELEGRAM_FREE_CHAT: string;  // @canal_publico o -100...
  TELEGRAM_PRO_CHAT: string;   // -100... (canal privado de pago)
  SCALP_ENABLED?: string;      // "0" apaga las señales de scalping
  SCALP_UNITS?: string;       // BTC por operación en demo (0.01)
  SCALP_FEE?: string;          // comisión por lado para el resultado neto (0.0005 = 0.05%)
  SCALP_PULLBACK?: string;     // "1" activa también la señal experimental de retroceso en 1 min
  STUDIO_TOKEN?: string;       // llave de la tarea programada de videos: solo lee/escribe la cola de aprobaciones
  YT_CHANNEL_ID?: string;      // canal de YouTube (UC…): sus videos nuevos se anuncian en Telegram y salen en el sitio
  YT_SINCE?: string;           // solo se muestran/anuncian videos publicados desde esta fecha (ISO)
  INFLATION_PCT?: string;      // inflación anual (INEGI) para las calculadoras
  TWELVE_DATA_KEY?: string;    // secreto: llave gratis de Twelve Data para /accion (acciones de EE.UU.)
  ISR_RETENCION_PCT?: string;  // retención provisional anual de ISR sobre el capital (LIF 2027: 0.68)
  SPEKO_API_KEY?: string;     // secreto: voz de "Cafecito en audio" (Speko, api.speko.dev)
  ISR_PERIODO?: string;        // año de esa tasa, p. ej. "2027"
  INFLATION_PERIOD?: string;   // periodo de ese dato, p. ej. "octubre de 2026"
  PLAN_STARS?: string;         // precio del plan premium en Telegram Stars
  PLAN_MXN?: string;           // precio de referencia en pesos
  MP_PLAN_PRO?: string;        // id del plan de suscripción Pro en Mercado Pago
  MP_PLAN_API?: string;        // id del plan de suscripción API
  PRICE_FOUNDER_MXN?: string;  // precio de fundador mostrado (99)
  PRICE_MXN?: string;          // precio normal mostrado (149)
  FOUNDERS_TOTAL?: string;     // lugares de fundador (100)
  ADMIN_CHAT_ID?: string;      // tu Telegram: recibe el kit de contenido diario
  AFF_NET_MXN?: string;        // lo que te queda por suscriptor al mes (base de comisiones), ~55
  ROTATE?: string;             // "3" en plan gratuito, "1" en Workers Paid
  BOT_NOTICIAS?: string;       // "1" = actualizar /noticias del bot cada hora
  HEURISTIC_ALERTS?: string;   // "1" = publicar en canales aunque la IA no haya revisado la noticia
  TG_API?: string;             // solo pruebas locales: API de Telegram simulada

  // Secretos (wrangler secret put ...)
  TELEGRAM_BOT_TOKEN?: string;  // opcional si existe el binding BOT
  INTERNAL_SECRET?: string;     // secreto compartido bot <-> Worker de noticias
  ANTHROPIC_API_KEY?: string;
  MP_ACCESS_TOKEN?: string;     // Mercado Pago: credencial de producción (APP_USR-…)
  MP_WEBHOOK_SECRET?: string;   // Mercado Pago: clave secreta de Webhooks
  ADMIN_TOKEN?: string;         // llave de /admin/run (tareas manuales)
  PANEL_TOKEN?: string;         // llave de /api/panel (números en vivo para el panel privado de Claude; solo lectura)
  MENTE_TOKEN?: string;         // llave de /mente/msg: el coordinador de "Mi Ecosistema" manda mensajes al admin
  NOTION_TOKEN?: string;        // tríada: integración interna de Notion con acceso SOLO al tablero de relevos
  TRIADA_PAGE_ID?: string;      // tríada: ID de la página del tablero (secreto: el repositorio es público)
  DIGEST_WEBHOOK_URL?: string;  // opcional: tu ESP (Beehiiv/Buttondown/Make/Zapier)
  TELEGRAM_FORWARD_SECRET?: string; // el bot reenvía altas del canal Pro con esta llave
}

export const num = (v: string | undefined, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};
