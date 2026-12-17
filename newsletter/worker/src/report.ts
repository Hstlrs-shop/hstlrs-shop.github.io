// Reporte semanal (lunes 8:00 CDMX, solo al administrador por Telegram).
// Son los "Números clave" de CLAUDE.md, enviados solos. Gasta unas 5,000 lecturas de D1 a la semana
// (menos del 0.1 % del límite diario) y una lista del KV del bot.

import type { Env } from "./env";
import { esc, tgCall } from "./telegram";
import { gastoIA, proActivos } from "./numeros";

const CDMX = 6 * 3600_000;
const cdmxDate = (ms = Date.now()) => new Date(ms - CDMX).toISOString().slice(0, 10);
const mx = (n: number) => n.toLocaleString("es-MX");

export async function weeklyReport(env: Env, force = false): Promise<{ sent: boolean; reason?: string; text?: string }> {
  const admin = env.ADMIN_CHAT_ID;
  if (!admin) return { sent: false, reason: "falta ADMIN_CHAT_ID" };
  const now = Date.now();
  const local = new Date(now - CDMX);
  if (!force) {
    if (local.getUTCDay() !== 1 || local.getUTCHours() !== 8 || local.getUTCMinutes() > 5) return { sent: false, reason: "fuera de horario" };
    const first = await env.DB.prepare("INSERT OR IGNORE INTO flags (k, v) VALUES (?1, '1')").bind(`reporte:${cdmxDate(now)}`).run();
    if (!first.meta.changes) return { sent: false, reason: "ya enviado" };
  }
  const { compras, reemb, miembros, pruebas, clics, vistas, ia } = await consultasSemana(env, now, 6);
  const c = await miembrosCanal(env);
  const canal = c === null ? "—" : mx(c);
  const usuarios = await usuariosBot(env);

  const usd = gastoIA(ia.results);
  const ventas7 = compras.results.reduce((s: number, x: any) => s + Number(x.n7 || 0), 0);
  const pro = proActivos(miembros.results);
  const text = [
    `📊 <b>Reporte semanal · Lana con Café</b>`,
    `<i>Últimos 7 días al ${cdmxDate(now)}</i>`,
    ``,
    `💰 <b>Ventas de la semana:</b> ${ventas7}${compras.results.length ? ` · histórico: ${compras.results.map((x: any) => `${esc(String(x.product))} ${x.n}`).join(", ")}` : ""}${reemb?.n ? ` · ${reemb.n} reembolso(s)` : ""}`,
    `⭐ <b>Pro activos:</b> ${pro} · pruebas activas: ${pruebas?.n ?? 0}`,
    `👥 <b>Canal:</b> ${canal} miembros · <b>usuarios del bot:</b> ${mx(usuarios)}`,
    `🔗 <b>Clics de tus enlaces:</b> ${clics.results.length ? clics.results.map((x: any) => `${esc(String(x.src))}→${esc(String(x.dest))} ${x.n}`).join(" · ") : "ninguno"}`,
    `📰 <b>Vistas de noticias:</b> ${mx(Number(vistas?.v ?? 0))} (${vistas?.n ?? 0} noticias nuevas)`,
    `🤖 <b>Gasto de IA:</b> $${usd.toFixed(2)} USD`,
    ``,
    ventas7 === 0 ? `💡 Sin ventas esta semana: el paso que más mueve la aguja es activar el cobro de la guía.` : `🎉 ¡Hubo ventas! Revisa qué video o enlace las trajo.`,
  ].join("\n");
  await tgCall(env, "sendMessage", { chat_id: admin, text, parse_mode: "HTML", link_preview_options: { is_disabled: true } });
  return { sent: true, text };
}

// Consultas compartidas por el reporte semanal y /api/panel. Leen ~5,000 filas de D1.
export async function consultasSemana(env: Env, now = Date.now(), maxClics = 6) {
  const wk = now - 7 * 86400_000;
  const [compras, reemb, miembros, pruebas, clics, vistas, ia] = await Promise.all([
    env.DB.prepare("SELECT product, COUNT(*) AS n, SUM(created_at > ?1) AS n7 FROM purchases WHERE refunded = 0 GROUP BY product").bind(wk).all<any>(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM purchases WHERE refunded = 1 AND created_at > ?1").bind(wk).first<any>(),
    env.DB.prepare("SELECT status, COUNT(*) AS n FROM members GROUP BY status").all<any>(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM trials WHERE until > ?1").bind(now).first<any>(),
    env.DB.prepare("SELECT src, dest, SUM(n) AS n FROM clicks WHERE day >= date('now','-7 days') AND src != 'vista' AND dest != 'view' GROUP BY src, dest ORDER BY n DESC LIMIT ?1").bind(maxClics).all<any>(),
    env.DB.prepare("SELECT COALESCE(SUM(views),0) AS v, COUNT(*) AS n FROM news WHERE detected_at > ?1").bind(wk).first<any>(),
    env.DB.prepare("SELECT model, SUM(input_tokens + cache_write * 1.25 + cache_read * 0.1) AS i, SUM(output_tokens) AS o FROM ai_usage WHERE ts > ?1 GROUP BY model").bind(wk).all<any>(),
  ]);
  return { compras, reemb, miembros, pruebas, clics, vistas, ia };
}


export async function miembrosCanal(env: Env): Promise<number | null> {
  const c = await tgCall<number>(env, "getChatMemberCount", { chat_id: env.TELEGRAM_FREE_CHAT }).catch(() => null);
  return typeof c === "number" ? c : null;
}

// Usuarios del bot = llaves "u:" del KV del bot (una lista por cada 1,000 usuarios; no gasta D1)
export async function usuariosBot(env: Env): Promise<number> {
  let usuarios = 0;
  if (!env.BOT_KV) return 0;
  let cursor: string | undefined;
  do {
    const l = await env.BOT_KV.list({ prefix: "u:", cursor });
    usuarios += l.keys.length;
    cursor = l.list_complete ? undefined : l.cursor;
  } while (cursor);
  return usuarios;
}

// Mensaje pendiente para el administrador (lo deja una sesión de Claude en flags 'admin:msg'; sale en el siguiente minuto).
// Así Claude puede mandarte un resumen a Telegram sin tener la llave del bot. Una lectura de D1 por minuto.
export async function flushAdminMsg(env: Env): Promise<void> {
  if (!env.ADMIN_CHAT_ID) return;
  const r = await env.DB.prepare("DELETE FROM flags WHERE k = 'admin:msg' RETURNING v").first<{ v: string }>();
  if (!r?.v) return;
  if (r.v === "reporte") { await weeklyReport(env, true); return; }
  await tgCall(env, "sendMessage", { chat_id: env.ADMIN_CHAT_ID, text: r.v.slice(0, 4000), parse_mode: "HTML", link_preview_options: { is_disabled: true } });
}
