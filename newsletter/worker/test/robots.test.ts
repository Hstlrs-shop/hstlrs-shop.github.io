import { test } from "node:test";
import assert from "node:assert/strict";
import { isRobot } from "../src/robots.ts";

const r = (ua: string) => new Request("https://x/go/guia", { headers: { "user-agent": ua } });

test("personas sí cuentan", () => {
  assert.equal(isRobot(r("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Instagram 350.0")), false);
  assert.equal(isRobot(r("Mozilla/5.0 (Linux; Android 15) Chrome/140.0 Mobile Safari/537.36")), false);
});
test("robots y vistas previas no cuentan", () => {
  for (const ua of ["Googlebot/2.1", "facebookexternalhit/1.1", "WhatsApp/2.24", "TelegramBot (like TwitterBot)", "curl/8.5", "lanaconcafe-alarma"])
    assert.equal(isRobot(r(ua)), true, ua);
});
