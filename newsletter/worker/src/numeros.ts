// Cálculos puros de los números de Lana con Café (sin base de datos ni red), compartidos por
// el reporte semanal (report.ts) y el panel privado (panel.ts). Sin imports para poder probarlos con node.

export const PRECIO = (m: string): [number, number] =>
  m.startsWith("claude-haiku") ? [0.1, 0.5] : m.startsWith("claude-sonnet") ? [2, 10] : [4, 20];

export const gastoIA = (filas: any[]): number =>
  filas.reduce((s: number, x: any) => { const [pi, po] = PRECIO(String(x.model)); return s + (pi * Number(x.i) + po * Number(x.o)) / 1e6; }, 0);

export const proActivos = (filas: any[]): number =>
  filas.filter((m: any) => m.status === "authorized").reduce((s: number, m: any) => s + Number(m.n), 0);

export type Panel = {
  actualizado: number;
  canal: number | null;
  bot: number;
  pro: number;
  pruebas: number;
  correos: number;
  ventas_7d: number;
  vistas_7d: number;
  noticias_24h: number;
  ia_usd_7d: number;
  clics: { src: string; dest: string; n: number }[];
  top: { titulo: string; vistas: number }[];
  herramientas: { slug: string; vistas_7d: number }[];
};

// Arma el JSON de /api/panel a partir de las filas crudas
export function armarPanel(x: {
  ahora: number; canal: number | null; bot: number;
  compras: any[]; miembros: any[]; herramientas?: any[]; pruebas: any; correos: any; vistas: any; noticias24: any; ia: any[]; clics: any[]; top: any[];
}): Panel {
  return {
    actualizado: x.ahora,
    canal: x.canal,
    bot: x.bot,
    pro: proActivos(x.miembros),
    pruebas: Number(x.pruebas?.n ?? 0),
    correos: Number(x.correos?.n ?? 0),
    ventas_7d: x.compras.reduce((s: number, c: any) => s + Number(c.n7 || 0), 0),
    vistas_7d: Number(x.vistas?.v ?? 0),
    noticias_24h: Number(x.noticias24?.n ?? 0),
    ia_usd_7d: Math.round(gastoIA(x.ia) * 100) / 100,
    clics: x.clics.filter((c: any) => c.src !== "vista").map((c: any) => ({ src: String(c.src), dest: String(c.dest), n: Number(c.n) })),
    top: x.top.map((t: any) => ({ titulo: String(t.titulo ?? "").slice(0, 200), vistas: Number(t.vistas) })),
    herramientas: (x.herramientas ?? []).map((t: any) => ({ slug: String(t.dest), vistas_7d: Number(t.n) })),
  };
}
