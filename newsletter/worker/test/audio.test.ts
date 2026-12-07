import { test } from "node:test";
import assert from "node:assert/strict";
import { fechaHablada, revisarGuion } from "../src/textutil.ts";

const base = "¡Buenos días! Soy Cafecito, de Lana con Café, y esto es lo que mueve tu dinero este lunes 7 de diciembre. " +
  "La Reserva Federal de Estados Unidos decide sus tasas el miércoles y el jueves se conoce la inflación. ".repeat(4) +
  "Las fuentes están en la edición de hoy, en lanaconcafe punto com. Esto es información, no asesoría financiera. ¡Buen café!";

test("fecha dicha en voz alta", () => {
  assert.equal(fechaHablada("2026-12-07"), "lunes 7 de diciembre");
  assert.equal(fechaHablada("2027-01-01"), "viernes 1 de enero");
});

test("el guion pasa solo si tiene buen largo, aviso y no recomienda", () => {
  assert.ok(revisarGuion(base));
  assert.ok(revisarGuion(base.replace("se conoce la inflación", "pierdes poder de compra")));
  assert.equal(revisarGuion(base.replace("decide sus tasas", "dice: compra dólares")), null);
  assert.equal(revisarGuion(base.replace("no asesoría financiera", "algo")), null);
  assert.equal(revisarGuion("¡Buenos días! Esto es información, no asesoría financiera."), null);
  assert.doesNotMatch(revisarGuion("**" + base + "**")!, /\*/);
});
