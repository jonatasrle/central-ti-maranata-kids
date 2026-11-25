import { test } from "node:test";
import assert from "node:assert/strict";
import { serverOptions } from "../lib/server/runtime.js";

test("calendário compartilha leitura concorrente, usa cache curto e devolve cópias independentes", async t => {
  const originalFetch = globalThis.fetch, originalNow = Date.now;
  const keys = ["GOOGLE_CALENDAR_SPREADSHEET_ID", "GOOGLE_CALENDAR_SHEET_NAME"];
  const original = keys.map(k => process.env[k]);
  t.after(() => { globalThis.fetch = originalFetch; Date.now = originalNow;
    keys.forEach((k, i) => { if (original[i] === undefined) delete process.env[k]; else process.env[k] = original[i]; }); });
  process.env.GOOGLE_CALENDAR_SPREADSHEET_ID = "calendar_test_id"; process.env.GOOGLE_CALENDAR_SHEET_NAME = "Agenda";
  let reads = 0, now = originalNow(); Date.now = () => now;
  globalThis.fetch = (async (url: any) => {
    if (String(url).endsWith("/token")) return Response.json({ access_token: "fake", expires_in: 3600 });
    if (String(url).endsWith("/userinfo")) return Response.json({ email: "ti.mkidscg@gmail.com", verified_email: true });
    reads++; return Response.json({values:[["data","titulo","horario","ti"],["06/12/2026","Evento","09:00","SIM"]]});
  }) as typeof fetch;
  const calendar = serverOptions().calendar;
  const results = await Promise.all(Array.from({length: 6}, () => calendar()));
  assert.equal(reads, 1); assert.equal(results[0][0].date, "2026-12-06");
  results[0][0].title = "Alterado";
  assert.equal((await calendar())[0].title, "Evento"); assert.equal(reads, 1);
  now += 61000; await calendar(); assert.equal(reads, 2);
  process.env.GOOGLE_CALENDAR_SHEET_NAME = "Outra agenda"; await calendar(); assert.equal(reads, 3);
});
