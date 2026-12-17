// Panel privado: los números de Lana con Café en un JSON para el panel de Claude (GET /api/panel).
// Solo lectura, protegido con PANEL_TOKEN. Reusa las consultas del reporte semanal (report.ts).
// Todo el JSON se guarda 10 minutos en la caché de Cloudflare: así, aunque el panel se refresque seguido,
// D1 lee como máximo ~6,000 filas cada 10 min (≈ 0.2 % del límite diario) y el KV del bot no se recorre en cada visita.

import type { Env } from "./env";
import { consultasSemana, miembrosCanal, usuariosBot } from "./report";
import { armarPanel, type Panel } from "./numeros";

export const PANEL_TTL_S = 600;

export async function numerosPanel(env: Env, ahora = Date.now()): Promise<Panel> {
  const [sem, correos, noticias24, top, vistasTools, canal, bot] = await Promise.all([
    consultasSemana(env, ahora, 50),
    env.DB.prepare("SELECT COUNT(*) AS n FROM leads").first<any>(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM news WHERE detected_at > ?1").bind(ahora - 86400_000).first<any>(),
    // Índice por fecha (idx_news_detected) + LIMIT: solo lee las noticias de 3 días
    env.DB.prepare("SELECT COALESCE(headline_es, title) AS titulo, views AS vistas FROM news WHERE detected_at > ?1 ORDER BY views DESC LIMIT 5").bind(ahora - 3 * 86400_000).all<any>(),
    env.DB.prepare("SELECT dest, SUM(n) AS n FROM clicks WHERE src = 'vista' AND dest != 'noticias' AND day >= date('now','-7 days') GROUP BY dest ORDER BY n DESC").all<any>(),
    miembrosCanal(env),
    usuariosBot(env),
  ]);
  return armarPanel({
    ahora, canal, bot,
    compras: sem.compras.results, miembros: sem.miembros.results, pruebas: sem.pruebas,
    correos, vistas: sem.vistas, noticias24, ia: sem.ia.results, clics: sem.clics.results, top: top.results, herramientas: vistasTools.results,
  });
}

export async function handlePanel(env: Env, ctx: ExecutionContext): Promise<Response> {
  const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
  // Llave interna de caché (no es una URL pública; nunca se sirve tal cual sin pasar por la llave)
  const key = new Request("https://panel.cache.internal/v1");
  const cache = (globalThis as any).caches?.default as Cache | undefined;
  const hit = cache ? await cache.match(key) : undefined;
  if (hit) return new Response(hit.body, { headers });
  const body = JSON.stringify(await numerosPanel(env));
  if (cache) ctx.waitUntil(cache.put(key, new Response(body, { headers: { "content-type": "application/json", "cache-control": `max-age=${PANEL_TTL_S}` } })));
  return new Response(body, { headers });
}
