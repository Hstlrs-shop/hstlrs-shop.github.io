// Robots y vistas previas (buscadores, WhatsApp, Telegram, Facebook…) también "visitan" los enlaces de la bio:
// no se cuentan como clics, para que los números sean de personas. Antes del 29/11/2026 sí se contaban.
const ROBOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|discord|slack|curl|wget|python|headless|lighthouse|monitor|lanaconcafe-alarma/i;
export const isRobot = (req?: Request): boolean => !!req && ROBOT.test(req.headers.get("user-agent") ?? "");
