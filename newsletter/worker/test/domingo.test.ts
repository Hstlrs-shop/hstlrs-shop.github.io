import { test } from "node:test";
import assert from "node:assert/strict";
import { armarResumen, noticiasPorTema, type NoticiaSemana } from "../src/textutil.ts";

const n = (id: string, title: string, impact: number, extra: Partial<NoticiaSemana> = {}): NoticiaSemana =>
  ({ id, title, headline_es: null, summary: null, source_name: "Fuente", impact, detected_at: Number(id.replace(/\D/g, "")) || 1, ...extra });
const noticias = [
  n("a1", "El peso se aprecia frente al dólar", 3),
  n("a2", "El peso cierra en 18.10 - El Financiero", 2),
  n("a3", "El peso cierra en 18.10 - Expansión", 2),
  n("a4", "Banxico recorta la tasa", 4, { summary: "Afecta al peso y a los CETES" }),
  n("a5", "Pesos pesados de Wall Street", 5),
];
const temas = [{ term: "peso", label: "Peso" }, { term: "cetes", label: "CETES" }, { term: "nvidia", label: "Nvidia" }];

test("agrupa por tema, sin repetir noticias ni la misma nota de dos medios", () => {
  const r = noticiasPorTema(noticias, temas);
  assert.deepEqual(r.get("Peso")!.map((x) => x.id), ["a4", "a1", "a3"]); // "Pesos pesados" no cuenta; a2 y a3 son la misma nota
  assert.deepEqual(r.get("CETES")!.map((x) => x.id), []); // a4 ya salió en Peso
  assert.deepEqual(r.get("Nvidia"), []);
});

test("el mensaje lista temas, sin novedades, lo más fuerte y el aviso", () => {
  const txt = armarResumen(temas, noticias, (x) => `https://lanaconcafe.com/n/${x.id}`, "semana del 01/12 al 07/12");
  assert.match(txt, /Tu resumen del domingo<\/b> · semana del 01\/12 al 07\/12/);
  assert.match(txt, /🎯 <b>Peso<\/b>\n• <a href="https:\/\/lanaconcafe.com\/n\/a4">Banxico recorta la tasa<\/a>/);
  assert.match(txt, /Sin novedades: CETES, Nvidia\./);
  assert.match(txt, /Lo más fuerte de la semana<\/b>\n• <a href="https:\/\/lanaconcafe.com\/n\/a5">/);
  assert.match(txt, /Información, no asesoría financiera/);
  assert.doesNotMatch(txt, /\b(compra|vende)\b/i);
});

test("sin noticias de sus temas lo dice claro", () => {
  const txt = armarResumen([{ term: "oro", label: "Oro" }], noticias, () => "https://x", "semana");
  assert.match(txt, /no hubo noticias fuertes de los temas que sigues/);
});

test("con 25 temas el mensaje cabe en Telegram", () => {
  const muchas = Array.from({ length: 300 }, (_, i) => n(`b${i}`, `Noticia larga número ${i} sobre tema${i % 25} y otras cosas que pasan en el mercado esta semana`, 2 + (i % 4)));
  const ts = Array.from({ length: 25 }, (_, i) => ({ term: `tema${i}`, label: `Tema ${i}` }));
  const visible = armarResumen(ts, muchas, () => "https://lanaconcafe.com/n/x", "semana").replace(/<[^>]+>/g, "");
  assert.ok(visible.length < 4000, `largo ${visible.length}`);
  assert.match(visible, /También hubo noticias de: Tema 10/);
});

import { ritmoCanal } from "../src/textutil.ts";
const base = { maxDia: 12, esperaMin: 40, inicio: 390, fin: 1320 };
test("canal gratis: de noche solo urgentes y de día reparte el cupo", () => {
  assert.deepEqual(ritmoCanal({ ...base, minutoDia: 120, enviadasHoy: 0, desdeUltima: 999 }), { soloUrgentes: true, puedeNormal: false });
  // 6:30 con 12 por delante: espera ~77 min entre publicaciones
  assert.equal(ritmoCanal({ ...base, minutoDia: 390, enviadasHoy: 0, desdeUltima: 60 }).puedeNormal, false);
  assert.equal(ritmoCanal({ ...base, minutoDia: 390, enviadasHoy: 0, desdeUltima: 80 }).puedeNormal, true);
  // en la tarde con cupo de sobra basta la espera mínima
  assert.equal(ritmoCanal({ ...base, minutoDia: 1200, enviadasHoy: 6, desdeUltima: 41 }).puedeNormal, true);
  assert.deepEqual(ritmoCanal({ ...base, minutoDia: 800, enviadasHoy: 12, desdeUltima: 999 }), { soloUrgentes: false, puedeNormal: false });
});
