import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { runCentral } from "../lib/server/runtime.js";
import { CentralService, TABLES } from "../lib/server/central-service.js";
import { SheetSnapshot } from "../lib/server/sheets-store.js";
import { encryptPassword } from "../lib/passwords.ts";
import { validDate, fmt } from "../lib/central.ts";

function fixture() {
  const token = "s".repeat(43), key = Buffer.alloc(32, 7);
  const tables: Record<string, any[]> = Object.fromEntries(Object.keys(TABLES).map(k => [k, []]));
  tables.members = [{ id: "admin", name: "Admin", username: "admin", role: "Administrador", email: "", active: true },
    { id: "team", name: "Equipe", username: "team", role: "Integrante", email: "", active: true }];
  tables.credentials = tables.members.map(m => ({ id: m.id, revision: "rev", passwordCiphertext: encryptPassword("senha-ficticia", key) }));
  tables.sessions = [{ id: createHash("sha256").update(token).digest("hex"), memberId: "admin", authRevision: "rev", expires: Date.now() + 60000 }];
  tables.classes = [{ id: "class", name: "Classe", active: true }];
  const calls: { kind: string; keys: string[] }[] = [];
  const repo: any = {
    async load(keys = Object.keys(TABLES)) {
      calls.push({ kind: "load", keys });
      return new SheetSnapshot(structuredClone(Object.fromEntries(keys.map(k => [k, tables[k]]))));
    },
    async transaction(work: any, options: any = {}) {
      const keys = options.keys || Object.keys(TABLES); calls.push({ kind: "transaction", keys });
      const store = await repo.load(keys);
      try { const result = await work(store); for (const { key: changedKey } of store.changes.values()) tables[changedKey] = store.rows(changedKey); return result; }
      catch (error) { for (const k of options.preserveOnError || []) tables[k] = store.rows(k); throw error; }
    },
  };
  const options = { passwordKey: key, calendar: async () => { throw new Error("Não deve consultar calendário ao salvar."); } };
  const dependencies = { repository: repo, options };
  return { tables, token, key, calls, repo, dependencies };
}

test("acesso sem sessão e operações desconhecidas não fazem nenhuma leitura no Google", async () => {
  const { dependencies, calls } = fixture();
  for (const session of ["", "invalido", "x".repeat(201)]) {
    const result = await runCentral("bootstrap", {}, undefined, undefined, session, "ip", false, dependencies);
    assert.equal(result.code, 401);
  }
  assert.equal((await runCentral("inventada", {}, undefined, undefined, "", "ip", false, dependencies)).code, 400);
  assert.equal((await runCentral("logout", {}, undefined, undefined, "", "ip", false, dependencies)).ok, true);
  assert.equal(calls.length, 0);
});
test("uma gravação já entrega o estado atualizado, sem bootstrap extra nem dados secretos", async () => {
  const { dependencies, calls, token, tables } = fixture();
  tables.vault = [{ id: "wifi", name: "Wi-Fi", secretCiphertext: "cipher-secreto" }];
  const result = await runCentral("upsert", {}, "classes", { id: "nova", name: "Nova classe", active: true }, token, "ip", true, dependencies);
  assert.equal(result.ok, true); assert.equal(result.member.id, "admin");
  assert.equal(result.data.classes.length, 2); assert.equal(result.data.events, undefined);
  assert.equal(calls.filter(c => c.kind === "transaction").length, 1);
  assert.equal(calls.filter(c => c.kind === "load").length, 1);
  const payload = JSON.stringify(result);
  assert.ok(!payload.includes("passwordCiphertext") && !payload.includes("cipher-secreto") && !payload.includes(token));
});
test("resposta de gravação aplica as mesmas permissões da leitura normal", async () => {
  const { dependencies, token, tables } = fixture(); tables.sessions[0].memberId = "team";
  tables.audit = [{ id: "old", date: "2026-01-01", action: "privado" }];
  tables.notices = [{ id: "private", title: "Só admin", date: "2026-01-01", audience: "Administrador" },
    { id: "public", title: "Equipe", date: "2026-01-02", audience: "Todos" }];
  const result = await runCentral("upsert", {}, "pch", { id: "p", memberId: "team", day: 0, time: "09:00", unavailable: true }, token, "ip", true, dependencies);
  assert.equal(result.ok, true); assert.equal(result.data.audit.length, 0);
  assert.deepEqual(result.data.notices.map((n: any) => n.id), ["public"]);
});
test("autoalteração de credencial não retorna dados usando uma sessão revogada", async () => {
  const { dependencies, token, tables, key } = fixture();
  const result = await runCentral("upsert", {}, "members", { ...tables.members[0], passwordCiphertext: encryptPassword("outra-senha", key) }, token, "ip", true, dependencies);
  assert.equal(result.reauthenticate, true); assert.equal(result.data, undefined);
  assert.equal(tables.sessions.length, 0);
});
test("formulário público consulta apenas classes e grava apenas as tabelas necessárias", async () => {
  const { dependencies, calls, tables } = fixture();
  tables.members[0].email = "admin@example.com";
  await runCentral("publicInfo", {}, undefined, undefined, "", "ip", false, dependencies);
  assert.deepEqual(calls[0].keys, ["classes"]); calls.length = 0;
  const result = await runCentral("publicRequest", { teacher: "Professor", title: "Pedido", classId: "class", copies: 1,
    color: "Preto e branco", paper: "A4 comum", date: "2099-12-31", files: [], printAcknowledged: true }, undefined, undefined, "", "ip", false, dependencies);
  assert.equal(result.ok, true); assert.equal(tables.requests.length, 1);
  assert.equal(result.emailQueued, true); assert.equal(tables.outbox.length, 1);
  assert.equal(JSON.stringify(result).includes("admin@example.com"), false);
  assert.deepEqual(calls[0].keys, ["classes", "requests", "attachments", "rateLimits", "members", "schedules", "settings", "notices", "outbox"]);
  assert.ok(!calls[0].keys.includes("credentials"));
});
test("upload público e conclusão vinculam o anexo no servidor e o cancelamento agenda a limpeza", async () => {
  const { dependencies, tables, token } = fixture();
  Object.assign(dependencies.options, { config: { ATTACHMENTS_FOLDER_ID: "anexos" }, files: {
    upload: async (file: any) => ({ id: "arquivo", name: file.name, mime: file.mime, size: file.bytes.length }),
  }});
  const submissionId = "12345678-1234-1234-1234-123456789012";
  const staged = await runCentral("publicRequestUpload", { submissionId, slot: 0, printAcknowledged: true,
    file: { name: "teste.pdf", mime: "application/pdf", url: "data:application/pdf;base64,JVBERi0xLjc=" } }, undefined, undefined, "", "ip", false, dependencies);
  assert.equal(staged.ok, true);
  const result = await runCentral("publicRequest", { submissionId, teacher: "Professor", title: "Pedido", classId: "class", copies: 1,
    color: "Preto e branco", paper: "A4 comum", date: "2099-12-31", printAcknowledged: true, files: [staged.file] }, undefined, undefined, "", "ip", false, dependencies);
  assert.equal(result.ok, true); assert.equal(tables.requests[0].files[0].id, "arquivo");
  const cancelled = await runCentral("upsert", {}, "requests", { id: result.protocol, status: "Cancelada" }, token, "ip", true, dependencies);
  assert.equal(cancelled.attachmentsCleanup, true); assert.equal(cancelled.requestId, result.protocol);
  assert.equal(cancelled.data.requests[0].status, "Cancelada");
});
test("datas inexistentes são recusadas e formatação inválida não derruba a interface", () => {
  for (const date of ["2026-02-29", "2027-02-29", "2026-04-31", "2026-13-01", "nada"]) assert.equal(validDate(date), false);
  assert.equal(validDate("2028-02-29"), true); assert.equal(fmt("2026-02-29"), "—");
  const { tables } = fixture(); const service = new CentralService(new SheetSnapshot(tables));
  assert.equal(service.isSunday("2026-02-29"), false);
});
test("histórico e avisos mostram os mais recentes sem modificar os registros armazenados", async () => {
  const { tables } = fixture();
  tables.audit = Array.from({ length: 230 }, (_, i) => ({ id: "a" + i, date: new Date(2026, 0, 1, 0, i).toISOString() }));
  tables.notices = [{ id: "old", date: "2026-01-01" }, { id: "new", date: "2026-11-25" }];
  const service = new CentralService(new SheetSnapshot(tables), { calendar: async () => { throw new Error("indisponível"); } });
  const result = await service.bootstrap(tables.members[0]);
  assert.equal(result.data.audit.length, 200); assert.equal(result.data.audit[0].id, "a229");
  assert.equal(result.data.notices[0].id, "new"); assert.equal(tables.audit[0].id, "a0");
  assert.deepEqual(result.data.events, []); assert.ok(result.calendarWarning);
});
test("avisos sem endereços ficam no site e não criam tentativas de email", () => {
  const { tables } = fixture(); const service = new CentralService(new SheetSnapshot(tables));
  service.notify("Aviso", "Texto", "2026-11-25", "Comunicado", "Todos", null, true);
  service.notify("Problema", "Texto", "2026-11-25", "Ocorrência", "Administrador", null, true);
  assert.equal(tables.notices.length, 2); assert.equal(tables.outbox.length, 0);
  assert.equal(tables.notices[0].emailStatus, "Sem destinatários de e-mail");
});
test("repetir a criação de comunicado mantém o mesmo registro e não duplica o email", async () => {
  const { tables } = fixture(); tables.members[0].email = "admin@example.com";
  const service = new CentralService(new SheetSnapshot(tables));
  const record = { id: "comunicado", title: "Aviso", body: "Texto", sendEmail: true };
  await service.upsert("notices", record, tables.members[0]);
  await service.upsert("notices", record, tables.members[0]);
  assert.equal(tables.notices.length, 1); assert.equal(tables.notices[0].id, "comunicado");
  assert.equal(tables.outbox.length, 1);
});
test("editar somente a prioridade preserva o status e concluir preserva a prioridade", async () => {
  const { tables } = fixture(); tables.requests = [{ id: "r", status: "Em preparação", priority: "Urgente" }];
  const service = new CentralService(new SheetSnapshot(tables));
  await service.upsert("requests", { id: "r", priority: "Alta" }, tables.members[0]);
  assert.equal(tables.requests[0].status, "Em preparação");
  await service.upsert("requests", { id: "r", status: "Concluída" }, tables.members[0]);
  assert.equal(tables.requests[0].priority, "Alta");
});

test("consulta automática encontra pedidos novos e alterações sem reler todo o sistema ou gravar", async () => {
  const { dependencies, calls, token, tables } = fixture();
  const refresh = () => runCentral("requestUpdates", {}, undefined, undefined, token, "ip", false, dependencies);
  assert.deepEqual((await refresh()).data.requests, []);
  const created = await runCentral("publicRequest", { teacher: "Professor", title: "Pedido novo", classId: "class", copies: 1,
    color: "Preto e branco", paper: "A4 comum", date: "2099-12-31", files: [], printAcknowledged: true }, undefined, undefined, "", "ip", false, dependencies);
  assert.equal(created.ok, true); calls.length = 0;
  const result = await refresh();
  assert.deepEqual(result.data.requests.map((r: any) => r.id), [created.protocol]);
  assert.equal(result.data.requests[0].title, "Pedido novo");
  assert.equal(result.data.notices.length, 1);
  assert.deepEqual(Object.keys(result.data).sort(), ["notices", "requests"]);
  assert.deepEqual(calls, [{ kind: "load", keys: ["members", "credentials", "sessions", "requests", "notices"] }]);
  assert.ok(!JSON.stringify(result).includes("passwordCiphertext"));
  tables.requests[0].status = "Concluída";
  assert.equal((await refresh()).data.requests[0].status, "Concluída");
});

test("consulta automática mantém avisos privados e estado de leitura por pessoa; exige sessão válida", async () => {
  const { dependencies, calls, token, tables } = fixture();
  assert.equal((await runCentral("requestUpdates", {}, undefined, undefined, "", "ip", false, dependencies)).code, 401);
  assert.equal(calls.length, 0);
  tables.sessions[0].memberId = "team";
  tables.notices = [
    { id: "admin-only", audience: "Administrador", date: "2026-01-01" },
    { id: "someone-else", audience: "Escala", recipientIds: ["other"], date: "2026-01-02" },
    { id: "mine", audience: "Escala", recipientIds: ["team"], readBy: ["team"], date: "2026-01-03" },
    { id: "all", audience: "Todos", readBy: ["admin"], date: "2026-01-04" },
  ];
  const result = await runCentral("requestUpdates", {}, undefined, undefined, token, "ip", false, dependencies);
  assert.deepEqual(result.data.notices.map((n: any) => [n.id, n.read]), [["all", false], ["mine", true]]);
  tables.credentials[1].revision = "revoked";
  assert.equal((await runCentral("requestUpdates", {}, undefined, undefined, token, "ip", false, dependencies)).code, 401);
});
