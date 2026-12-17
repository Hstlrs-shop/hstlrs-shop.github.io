import { test } from "node:test";
import assert from "node:assert/strict";
import { esPropio, yaContado } from "../src/robots.ts";

const req = (cookie: string) => new Request("https://x/go/canal", { headers: { cookie } });

test("clics: no cuenta visitas propias (/yo)", () => {
  assert.equal(esPropio(req("a=1; lcc_yo=1")), true);
  assert.equal(esPropio(req("lcc_yo=0")), false);
  assert.equal(esPropio(undefined), false);
});

test("clics: uno por persona, destino y día", () => {
  assert.equal(yaContado(req("lcc_c_canal=2026-12-17"), "canal", "2026-12-17"), true);
  assert.equal(yaContado(req("lcc_c_canal=2026-12-16"), "canal", "2026-12-17"), false);
  assert.equal(yaContado(req("lcc_c_bot=2026-12-17"), "canal", "2026-12-17"), false);
});
