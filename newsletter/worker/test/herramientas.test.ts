import { test } from "node:test";
import assert from "node:assert/strict";
import { HERRAMIENTAS, herramientaDePath, htmlHerramientas } from "../src/herramientas.ts";

test("herramientas: cada una tiene slug único, dirección y fuente", () => {
  const slugs = HERRAMIENTAS.map((t) => t.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  for (const t of HERRAMIENTAS) {
    assert.match(t.path, /^\/[a-z0-9-]+$/);
    assert.ok(t.fuente.length > 3, `${t.slug} sin fuente`);
  }
});

test("herramientas: reconoce la dirección canónica y sus alias", () => {
  assert.equal(herramientaDePath("/cetes-hoy")?.slug, "cetes");
  assert.equal(herramientaDePath("/calculadora-cetes")?.slug, "cetes");
  assert.equal(herramientaDePath("/precio-dolar-hoy")?.slug, "dolar");
  assert.equal(herramientaDePath("/herramientas"), undefined);
  assert.equal(herramientaDePath("/n/abc"), undefined);
});

test("herramientas: la página enlaza todas, con fuente y leyenda de no asesoría", () => {
  const html = htmlHerramientas();
  for (const t of HERRAMIENTAS) assert.ok(html.includes(`href="${t.path}"`), t.path);
  assert.ok(html.includes("Información, no asesoría financiera"));
  assert.ok(!htmlHerramientas([{ slug: "x", path: "/x", titulo: "<b>", desc: "a", fuente: "b" }]).includes("<b>"), "escapa el texto");
});

test("herramientas: Tu yo de 65 años está publicada en /yo-a-los-65", () => {
  assert.equal(herramientaDePath("/yo-a-los-65")?.slug, "yo65");
  assert.ok(htmlHerramientas().includes('href="/yo-a-los-65"'));
});
