import { test } from "node:test";
import assert from "node:assert/strict";
import { bearerOk, headerOk, rateLimited, readSmallJson, safeEqual, withSecurityHeaders } from "../src/security.ts";

test("safeEqual compara bien", () => {
  assert.equal(safeEqual("abc", "abc"), true);
  assert.equal(safeEqual("abc", "abd"), false);
  assert.equal(safeEqual("abc", "abcd"), false);
  assert.equal(safeEqual("", "x"), false);
});

test("claves: sin secreto configurado nunca deja pasar", () => {
  const r = (h: Record<string, string>) => new Request("https://x/admin/run", { headers: h });
  assert.equal(bearerOk(r({ authorization: "Bearer s3creto" }), "s3creto"), true);
  assert.equal(bearerOk(r({ authorization: "Bearer otro" }), "s3creto"), false);
  assert.equal(bearerOk(r({}), undefined), false);
  assert.equal(bearerOk(r({ authorization: "Bearer " }), ""), false);
  assert.equal(headerOk(r({ "x-internal-secret": "k" }), "x-internal-secret", "k"), true);
  assert.equal(headerOk(r({}), "x-internal-secret", undefined), false);
});

test("encabezados de seguridad: CSP solo en HTML, sin pisar los existentes", () => {
  const html = withSecurityHeaders(new Response("<p>hola</p>", { headers: { "content-type": "text/html; charset=utf-8" } }));
  assert.match(html.headers.get("content-security-policy") ?? "", /frame-ancestors 'none'/);
  assert.equal(html.headers.get("x-content-type-options"), "nosniff");
  assert.match(html.headers.get("strict-transport-security") ?? "", /max-age=31536000/);
  const js = withSecurityHeaders(new Response("{}", { status: 404, headers: { "content-type": "application/json", "referrer-policy": "no-referrer" } }));
  assert.equal(js.status, 404);
  assert.equal(js.headers.get("content-security-policy"), null);
  assert.equal(js.headers.get("referrer-policy"), "no-referrer");
  const redir = withSecurityHeaders(Response.redirect("https://lanaconcafe.com/", 301));
  assert.equal(redir.status, 301);
  assert.equal(redir.headers.get("location"), "https://lanaconcafe.com/");
});

test("cuerpo grande o inválido se rechaza", async () => {
  const post = (body: string) => new Request("https://x/api/react", { method: "POST", body, headers: { "content-type": "application/json" } });
  assert.deepEqual(await readSmallJson(post('{"v":1}')), { v: 1 });
  assert.equal(await readSmallJson(post("no es json")), null);
  assert.equal(await readSmallJson(post(JSON.stringify({ x: "a".repeat(5000) })), 1024), null);
});

test("freno por visitante", () => {
  const req = new Request("https://x/api/subscribe", { method: "POST", headers: { "cf-connecting-ip": "203.0.113.7" } });
  const t = 1_000_000;
  for (let i = 0; i < 5; i++) assert.equal(rateLimited(req, "prueba", 5, 60_000, t), false);
  assert.equal(rateLimited(req, "prueba", 5, 60_000, t), true);
  assert.equal(rateLimited(req, "prueba", 5, 60_000, t + 61_000), false); // pasa el minuto y se reinicia
});
