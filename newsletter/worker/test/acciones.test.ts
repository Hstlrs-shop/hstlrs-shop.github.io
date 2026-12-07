import { test } from "node:test";
import assert from "node:assert/strict";
import { consultarAccion, leerSimbolo, noticiasRelacionadas, palabrasClave, respuestaAccion } from "../src/acciones.ts";

test("entiende nombres comunes y símbolos", () => {
  assert.equal(leerSimbolo("Apple"), "AAPL");
  assert.equal(leerSimbolo("$nvda"), "NVDA");
  assert.equal(leerSimbolo("coca-cola"), "KO");
  assert.equal(leerSimbolo("brk.b"), "BRK.B");
  assert.equal(leerSimbolo("<script>"), null);
  assert.equal(leerSimbolo("demasiadolargo"), null);
});

const Q = {
  symbol: "AAPL", name: "Apple Inc", exchange: "NASDAQ", currency: "USD", datetime: "2026-12-07",
  close: "254.43", previous_close: "254.52", change: "-0.09", percent_change: "-0.0354",
  is_market_open: true, fifty_two_week: { low: "190.10", high: "268.00" },
};

test("formatea la cotización con fuente y aviso", () => {
  const t = respuestaAccion(Q);
  assert.match(t, /\$254\.43 USD/);
  assert.match(t, /−\$0\.09 \(−0\.04%\)/);
  assert.match(t, /Rango de 52 semanas: \$190\.10 – \$268\.00/);
  assert.match(t, /Fuente: Twelve Data/);
  assert.match(t, /Información, no asesoría financiera/);
  assert.doesNotMatch(t, /\b(compra|vende)\b/i);
});

test("sin llave o sin símbolo responde con ayuda, sin llamar a la API", async () => {
  assert.match((await consultarAccion({} as any, "")).text, /Acciones de Wall Street/);
  assert.match((await consultarAccion({} as any, "apple")).text, /configurando/);
});

test("palabras clave por empresa (nombre, alias y símbolo largo)", () => {
  assert.deepEqual(palabrasClave("AAPL", "Apple Inc"), ["apple", "aapl"]);
  assert.ok(palabrasClave("GOOGL", "Alphabet Inc. Class A").includes("google"));
  assert.deepEqual(palabrasClave("V", "Visa Inc."), ["visa inc"]); // "visa" sola se confunde con la visa de viaje
  assert.ok(!palabrasClave("META", "Meta Platforms, Inc.").includes("meta")); // "meta" = objetivo
});

test("encuentra noticias de la empresa sin falsos positivos", () => {
  const f = (id: string, title: string, impact = 3, extra: Partial<any> = {}) =>
    ({ id, title, headline_es: null, brief_es: null, source_name: "X", assets: null, impact, detected_at: 1, ...extra });
  const filas = [
    f("1", "Tesla cae 12% tras resultados", 4),
    f("2", "Pineapple prices rise in Asia", 5),          // "apple" dentro de otra palabra: no cuenta
    f("3", "Banxico mantiene la tasa", 5),
    f("4", "Acciones de autos eléctricos", 2, { assets: '["TSLA"]' }),
    f("5", "Inflación en RD vuelve al rango meta - Tesla Noticias", 3), // nombre de la fuente al final: no cuenta
  ];
  assert.deepEqual(noticiasRelacionadas(filas, palabrasClave("TSLA", "Tesla, Inc.")).map((x) => x.id), ["1", "4"]);
  assert.deepEqual(noticiasRelacionadas(filas, palabrasClave("AAPL", "Apple Inc")), []);
});

test("lee el RSS de Google Noticias y quita el nombre de la fuente del titular", async () => {
  const { leerRss, nombreCorto } = await import("../src/acciones.ts");
  const xml = `<rss><channel><item><title>Acciones de Anthropic caen 3% - Yahoo Finanzas</title><link>https://news.google.com/rss/articles/abc</link>
    <pubDate>Mon, 07 Dec 2026 15:00:00 GMT</pubDate><source url="https://yahoo.com">Yahoo Finanzas</source></item>
    <item><title>Sin enlace</title><link>javascript:alert(1)</link></item></channel></rss>`;
  assert.deepEqual(leerRss(xml), [{ title: "Acciones de Anthropic caen 3%", link: "https://news.google.com/rss/articles/abc", source: "Yahoo Finanzas", date: Date.parse("2026-12-07T15:00:00Z") }]);
  assert.equal(nombreCorto("Anthropic, PBC"), "Anthropic");
  assert.equal(nombreCorto("Amazon.com, Inc."), "Amazon");
  assert.equal(nombreCorto("NVIDIA Corporation"), "NVIDIA");
});
