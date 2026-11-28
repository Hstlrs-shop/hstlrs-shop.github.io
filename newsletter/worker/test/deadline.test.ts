import { test } from "node:test";
import assert from "node:assert/strict";
import { approvalDeadline } from "../src/schedule.ts";

// Hora de CDMX = UTC-6. Devuelve la hora límite como "HH:MM" de CDMX.
const cdmx = (ms: number) => new Date(ms - 6 * 3600_000).toISOString().slice(11, 16);
const at = (iso: string) => Date.parse(iso);

test("video de 8:30 se aprueba hasta las 8:30", () => assert.equal(cdmx(approvalDeadline(at("2026-11-29T14:30:00Z"))), "08:30"));
test("video de 13:30 se aprueba hasta las 12:30", () => assert.equal(cdmx(approvalDeadline(at("2026-11-29T19:30:00Z"))), "12:30"));
test("video de 20:00 se aprueba hasta las 19:30", () => assert.equal(cdmx(approvalDeadline(at("2026-11-30T02:00:00Z"))), "19:30"));
test("video largo de 12:00 se aprueba hasta las 11:30", () => assert.equal(cdmx(approvalDeadline(at("2026-11-29T18:00:00Z"))), "11:30"));
