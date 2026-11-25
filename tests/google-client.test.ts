import { test } from "node:test";
import assert from "node:assert/strict";

test("requisições simultâneas compartilham a renovação e conferem a conta dedicada", async t => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls: string[] = [];
  globalThis.fetch = (async (url: any, options: any) => {
    calls.push(String(url));
    if (String(url) === "https://oauth2.googleapis.com/token") return Response.json({ access_token: "token-ficticio", expires_in: 3600 });
    assert.equal(options.headers.Authorization, "Bearer token-ficticio");
    if (String(url).endsWith("/userinfo")) return Response.json({ email: "ti.mkidscg@gmail.com", verified_email: true });
    return Response.json({ ok: true });
  }) as typeof fetch;
  const client = await import(new URL("../lib/server/google-client.js", import.meta.url).href + "?cache-test");
  const tokens = await Promise.all(Array.from({ length: 8 }, () => client.getAccessToken()));
  assert.ok(tokens.every(value => value === "token-ficticio"));
  assert.equal(calls.length, 2);
  await client.googleJson("sheets", "/spreadsheets/exemplo");
  assert.equal(calls.length, 3);
  assert.equal(calls[2], "https://sheets.googleapis.com/v4/spreadsheets/exemplo");
  await assert.rejects(() => client.googleRequest("outro-servidor", "/dados"), /inválida/);
  assert.equal(calls.length, 3);
});

test("uma autorização de outra conta nunca é usada para acessar a base", async t => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  let calls = 0;
  globalThis.fetch = (async (url: any) => {
    calls++;
    return String(url).endsWith("/token") ? Response.json({ access_token: "token-ficticio", expires_in: 3600 }) : Response.json({ email: "outra@example.com", verified_email: true });
  }) as typeof fetch;
  const client = await import(new URL("../lib/server/google-client.js", import.meta.url).href + "?wrong-account");
  await assert.rejects(() => client.googleJson("sheets", "/spreadsheets/exemplo"), (error: any) => error.code === 503);
  assert.equal(calls, 2);
  assert.equal(client.googleConfigured({}), false);
});
test("token expirado é renovado uma vez; outras falhas não repetem gravações", async t => {
  const originalFetch = globalThis.fetch; t.after(() => { globalThis.fetch = originalFetch; });
  let refreshes = 0, requests = 0;
  globalThis.fetch = (async (url: any) => {
    if (String(url).endsWith("/token")) return Response.json({ access_token: "fake-" + ++refreshes, expires_in: 3600 });
    if (String(url).endsWith("/userinfo")) return Response.json({ email: "ti.mkidscg@gmail.com", verified_email: true });
    requests++; return requests === 1 ? Response.json({}, { status: 401 }) : Response.json({ ok: true });
  }) as typeof fetch;
  const client = await import(new URL("../lib/server/google-client.js", import.meta.url).href + "?refresh-once");
  assert.equal((await client.googleJson("sheets", "/spreadsheets/exemplo")).ok, true);
  assert.equal(refreshes, 2); assert.equal(requests, 2);
  globalThis.fetch = (async () => { requests++; return Response.json({}, {status: 503}); }) as typeof fetch;
  await assert.rejects(() => client.googleJson("sheets", "/spreadsheets/exemplo:batchUpdate", {method:"POST",body:"{}"}));
  assert.equal(requests, 3);
});
