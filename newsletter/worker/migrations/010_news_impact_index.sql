-- 010 (7/12/2026): "¿Por qué se movió?" del bot busca noticias de impacto 2+ de los últimos 2 días.
-- Con este índice la consulta (impact IN (2,3,4,5) AND detected_at > ...) lee solo esas filas (~250),
-- en vez de las ~2,000 noticias de 2 días. Regla: toda consulta frecuente usa índice por fecha y LIMIT.
CREATE INDEX IF NOT EXISTS idx_news_impact_detected ON news(impact, detected_at);
