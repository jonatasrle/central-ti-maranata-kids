import { test } from "node:test";
import assert from "node:assert/strict";
import { CentralService, TABLES } from "../lib/server/central-service.js";
import { SheetSnapshot } from "../lib/server/sheets-store.js";
import { drainEmailQueue } from "../lib/server/jobs.js";

const day = "2099-12-06";
function fixture() {
  const tables: Record<string, any[]> = Object.fromEntries(Object.keys(TABLES).map(key => [key, []]));
  tables.members = [
    { id: "admin", name: "Admin", role: "Administrador", active: true, email: "admin@example.com" },
    { id: "admin2", name: "Outro admin", role: "Administrador", active: true, email: "admin2@example.com" },
    { id: "team", name: "Escalado", role: "Integrante", active: true, email: "team@example.com" },
    { id: "other", name: "Outro dia", role: "Integrante", active: true, email: "other@example.com" },
    { id: "draft", name: "Rascunho", role: "Integrante", active: true, email: "draft@example.com" },
    { id: "inactive", name: "Inativo", role: "Integrante", active: false, email: "inactive@example.com" },
  ];
  tables.settings = [{ id: "main", adminEmail: " ADMIN@example.com " }];
  tables.classes = [{ id: "classe", name: "Jardim", active: true }];
  tables.schedules = [
    { id: "day", date: day, status: "Publicada", members: ["admin", "team", "team", "inactive"] },
    { id: "other-day", date: "2099-12-13", status: "Publicada", members: ["other"] },
    { id: "draft", date: day, status: "Rascunho", members: ["draft"] },
  ];
  const service = new CentralService(new SheetSnapshot(tables), { config: { TEAM_GROUP_EMAIL: "todos@example.com", APP_URL: "https://central.example.com" } });
  const request = { teacher: "Professora", title: "Atividade", classId: "classe", copies: 15, color: "Colorido",
    paper: "180g", date: day, printAcknowledged: true, priority: "Alta", notes: "Metade da folha.",
    submissionId: "12345678-1234-1234-1234-123456789012", requestKey: "ip" };
  return { tables, service, request };
}

test("nova solicitação avisa todos os administradores e somente a escala publicada para a data do pedido", async () => {
  const { tables, service, request } = fixture();
  const result = await service.createRequest(request, null);
  assert.deepEqual(tables.outbox[0].to.sort(), ["admin@example.com", "admin2@example.com", "team@example.com"].sort());
  assert.equal(tables.outbox.length, 1);
  const notice = tables.notices[0];
  assert.equal(notice.type, "Solicitação"); assert.equal(notice.requestId, result.protocol);
  assert.deepEqual(notice.recipientIds.sort(), ["admin", "admin2", "team"]);
  assert.match(tables.outbox[0].subject, /06\/12\/2099/);
  for (const detail of ["Professora", "Jardim", "Atividade", "15", "Colorido", "180g", "Alta", "Metade da folha.", result.protocol])
    assert.ok(tables.outbox[0].body.includes(detail));
  assert.ok(tables.outbox[0].body.includes("https://central.example.com"));
});

test("sem escala publicada continua avisando o administrador e o endereço administrativo configurado", async () => {
  const { tables, service, request } = fixture();
  tables.schedules = tables.schedules.filter(row => row.date !== day || row.status !== "Publicada");
  tables.settings[0].adminEmail = "gestao@example.com";
  await service.createRequest(request, null);
  assert.deepEqual(tables.outbox[0].to.sort(), ["admin@example.com", "admin2@example.com", "gestao@example.com"].sort());
  assert.deepEqual(tables.notices[0].recipientIds.sort(), ["admin", "admin2"]);
});

test("avisos internos ficam restritos aos destinatários e integrantes sem e-mail não bloqueiam o pedido", async () => {
  const { tables, service, request } = fixture();
  tables.members.forEach(member => { member.email = ""; }); tables.settings[0].adminEmail = "";
  await service.createRequest(request, null);
  assert.equal(tables.outbox.length, 0); assert.equal(tables.notices[0].emailStatus, "Sem destinatários de e-mail");
  const target = tables.members.find(member => member.id === "team");
  const other = tables.members.find(member => member.id === "other");
  assert.equal(service.bootstrapData(target).data.notices.length, 1);
  assert.equal(service.bootstrapData(other).data.notices.length, 0);
  assert.equal(service.bootstrapData(tables.members[0]).data.notices.length, 1);
  await assert.rejects(() => service.upsert("notices", { id: tables.notices[0].id }, other), (e: any) => e.code === 403);
  await service.upsert("notices", { id: tables.notices[0].id }, target);
  assert.deepEqual(tables.notices[0].readBy, ["team"]);
});

test("reenvio do mesmo formulário não duplica a solicitação, o aviso nem a fila de e-mail", async () => {
  const { tables, service, request } = fixture();
  const first = await service.createRequest(request, null), second = await service.createRequest(request, null);
  assert.equal(first.protocol, second.protocol);
  assert.equal(tables.requests.length, 1); assert.equal(tables.notices.length, 1); assert.equal(tables.outbox.length, 1);
});

test("solicitação inválida não gera aviso nem e-mail e endereço inválido não bloqueia destinatários válidos", async () => {
  const { tables, service, request } = fixture();
  await assert.rejects(() => service.createRequest({ ...request, printAcknowledged: false }, null), /ciência/);
  assert.equal(tables.notices.length, 0); assert.equal(tables.outbox.length, 0);
  tables.members.find(member => member.id === "team").email = "inválido";
  await service.createRequest(request, null);
  assert.deepEqual(tables.outbox[0].to.sort(), ["admin@example.com", "admin2@example.com"].sort());
});

test("a fila existente processa o e-mail da solicitação para os destinatários selecionados", async () => {
  const { tables, service, request } = fixture();
  await service.createRequest(request, null);
  const sent: any[] = [], repo: any = { transaction: async (work: any) => work(new SheetSnapshot(tables)) };
  const result = await drainEmailQueue(repo, async (row: any) => { sent.push(structuredClone(row)); });
  assert.equal(result.sent, 1); assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].to.sort(), ["admin@example.com", "admin2@example.com", "team@example.com"].sort());
  assert.equal(tables.notices[0].emailStatus, "Enviado");
});
