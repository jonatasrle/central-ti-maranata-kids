import { test } from "node:test";
import assert from "node:assert/strict";
import { startLiveRefresh } from "../lib/live-refresh.ts";

const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
function environment() {
  return { document: Object.assign(new EventTarget(), { hidden: false }), window: new EventTarget(), navigator: { onLine: true } };
}

test("atualiza na entrada e a cada 30 segundos, pausa oculta/offline e retoma ao voltar", async t => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 100000 });
  const env = environment(); let calls = 0;
  const stop = startLiveRefresh({ refresh: async () => { calls++; }, canRefresh: () => true, onError: assert.fail }, env);
  t.after(stop); await flush(); assert.equal(calls, 1);
  t.mock.timers.tick(29999); await flush(); assert.equal(calls, 1);
  t.mock.timers.tick(1); await flush(); assert.equal(calls, 2);
  env.document.hidden = true; env.document.dispatchEvent(new Event("visibilitychange"));
  t.mock.timers.tick(120000); await flush(); assert.equal(calls, 2);
  env.document.hidden = false; env.document.dispatchEvent(new Event("visibilitychange"));
  await flush(); assert.equal(calls, 3);
  env.navigator.onLine = false; env.window.dispatchEvent(new Event("offline"));
  t.mock.timers.tick(120000); await flush(); assert.equal(calls, 3);
  env.navigator.onLine = true; env.window.dispatchEvent(new Event("online"));
  await flush(); assert.equal(calls, 4);
  stop(); env.window.dispatchEvent(new Event("focus"));
  t.mock.timers.tick(120000); await flush(); assert.equal(calls, 4);
});

test("não consulta enquanto há formulário ou gravação e limita eventos repetidos de foco", async t => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 100000 });
  const env = environment(); let blocked = true, calls = 0;
  const stop = startLiveRefresh({ refresh: async () => { calls++; }, canRefresh: () => !blocked, onError: assert.fail }, env);
  t.after(stop); await flush(); assert.equal(calls, 0);
  t.mock.timers.tick(5000); await flush(); assert.equal(calls, 0);
  blocked = false; t.mock.timers.tick(5000); await flush(); assert.equal(calls, 1);
  for (let i = 0; i < 10; i++) env.window.dispatchEvent(new Event("focus"));
  await flush(); assert.equal(calls, 1);
  t.mock.timers.tick(5000); await flush(); assert.equal(calls, 2);
});

test("consultas lentas não se sobrepõem; sair da tela cancela e impede a aplicação tardia", async t => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 100000 });
  const env = environment(); let calls = 0, applied = 0, signal!: AbortSignal, finish!: () => void;
  const stop = startLiveRefresh({ refresh: async current => {
    calls++; signal = current;
    await new Promise<void>(resolve => { finish = resolve; });
    if (!current.aborted) applied++;
  }, canRefresh: () => true, onError: assert.fail }, env);
  t.after(stop);
  t.mock.timers.tick(15000); env.window.dispatchEvent(new Event("focus"));
  await flush(); assert.equal(calls, 1);
  stop(); assert.equal(signal.aborted, true); finish(); await flush();
  t.mock.timers.tick(120000); await flush(); assert.equal(calls, 1); assert.equal(applied, 0);
});

test("falhas têm nova tentativa com intervalo crescente e voltam a 30 segundos ao recuperar", async t => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 100000 });
  const env = environment(); let calls = 0, errors = 0;
  const stop = startLiveRefresh({ refresh: async () => { if (++calls <= 2) throw new Error("offline"); },
    canRefresh: () => true, onError: () => { errors++; } }, env);
  t.after(stop); await flush(); assert.equal(errors, 1);
  t.mock.timers.tick(59999); await flush(); assert.equal(calls, 1);
  t.mock.timers.tick(1); await flush(); assert.equal(calls, 2);
  t.mock.timers.tick(120000); await flush(); assert.equal(calls, 3); assert.equal(errors, 2);
  t.mock.timers.tick(30000); await flush(); assert.equal(calls, 4);
});

test("consulta travada é abortada e não impede as próximas tentativas", async t => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 100000 });
  let calls = 0, errors = 0;
  const stop = startLiveRefresh({ refresh: async signal => {
    calls++; if (calls > 1) return;
    await new Promise<void>((_, reject) => signal.addEventListener("abort", () => reject(new Error("timeout")), { once: true }));
  }, canRefresh: () => true, onError: () => { errors++; } }, environment());
  t.after(stop); t.mock.timers.tick(25000); await flush(); assert.equal(errors, 1);
  t.mock.timers.tick(60000); await flush(); assert.equal(calls, 2);
});
