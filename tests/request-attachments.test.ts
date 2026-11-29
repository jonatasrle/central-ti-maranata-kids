import { test } from "node:test";
import assert from "node:assert/strict";
import { CentralService, TABLES } from "../lib/server/central-service.js";
import { SheetSnapshot } from "../lib/server/sheets-store.js";
import { cleanupRequestAttachments } from "../lib/server/request-attachment-cleanup.js";
import { requestAttachmentExpiry, requestAttachmentReason, REQUEST_MAX_BYTES } from "../lib/request-attachments.ts";

const group = "12345678-1234-1234-1234-123456789012";
function fixture() {
  const tables: Record<string, any[]> = Object.fromEntries(Object.keys(TABLES).map(key => [key, []]));
  const uploaded: any[] = [], deleted: string[] = [];
  const options: any = { config: { ATTACHMENTS_FOLDER_ID: "anexos" }, files: {
    upload: async (file: any, folder: string) => {
      assert.equal(folder, "anexos"); uploaded.push(file);
      return { id: "file-" + uploaded.length, name: file.name, mime: file.mime, size: file.bytes.length };
    },
    remove: async (id: string, folder: string) => { assert.equal(folder, "anexos"); deleted.push(id); },
    download: async () => { throw new Error("Não deve baixar um arquivo indisponível"); },
  }};
  const repo: any = {
    load: async () => new SheetSnapshot(tables),
    transaction: async (work: any) => work(new SheetSnapshot(tables)),
  };
  const service = new CentralService(new SheetSnapshot(tables), options);
  tables.classes.push({ id: "classe", active: true });
  const request = { teacher: "Professor", title: "Atividade", classId: "classe", copies: 1, color: "Preto e branco",
    paper: "A4 comum", date: "2099-12-31", printAcknowledged: true, submissionId: group, requestKey: "ip" };
  return { tables, service, options, repo, request, uploaded, deleted };
}
function file(size = 8) {
  const bytes = Buffer.alloc(size); bytes.write("%PDF-1.7");
  return { name: "teste.pdf", mime: "application/pdf", size, url: "data:application/pdf;base64," + bytes.toString("base64") };
}

test("prazo é um mês de calendário com ajuste no último dia, inclusive ano bissexto", () => {
  assert.equal(requestAttachmentExpiry("2026-01-31T14:15:00Z"), "2026-02-28T14:15:00.000Z");
  assert.equal(requestAttachmentExpiry("2028-01-31T14:15:00Z"), "2028-02-29T14:15:00.000Z");
  assert.equal(requestAttachmentExpiry("2026-12-31T14:15:00Z"), "2027-01-31T14:15:00.000Z");
  assert.equal(requestAttachmentExpiry("inválido"), "");
  const request = { createdAt: "2026-11-26T14:15:00Z" };
  assert.equal(requestAttachmentReason(request, Date.parse("2026-12-26T14:14:59Z")), "");
  assert.match(requestAttachmentReason(request, Date.parse("2026-12-26T14:15:00Z")), /Prazo/);
});

test("dez uploads separados completam um pedido de 20 MB e uma repetição não duplica arquivos ou pedido", async () => {
  const { service, tables, request, uploaded } = fixture(), refs: any[] = [];
  const input = file(2 * 1024 * 1024);
  for (let slot = 0; slot < 10; slot++) {
    const payload = { file: input, submissionId: group, slot, requestKey: "ip", printAcknowledged: true };
    assert.ok(Buffer.byteLength(JSON.stringify({ action: "publicRequestUpload", payload })) < 4400000);
    const result = await service.stageRequestAttachment(payload);
    refs.push(result.file);
    assert.equal(JSON.stringify(result).includes("ownerKey"), false);
  }
  await service.stageRequestAttachment({ file: input, submissionId: group, slot: 0, requestKey: "ip", printAcknowledged: true });
  assert.equal(uploaded.length, 10);
  const first = await service.createRequest({ ...request, files: refs }, null);
  const second = await service.createRequest({ ...request, files: refs }, null);
  assert.equal(first.protocol, second.protocol); assert.equal(tables.requests.length, 1);
  assert.equal(tables.requests[0].files.length, 10);
  assert.equal(tables.requests[0].files.reduce((sum: number, file: any) => sum + file.size, 0), REQUEST_MAX_BYTES);
  assert.ok(tables.attachments.every(row => !row.pendingRequest && !row.ownerKey && row.recordId === first.protocol));
  assert.ok(tables.requests[0].attachmentsExpireAt);
});

test("rota legada mantém partes de até 3 MB e recusa mais de 10 arquivos ou total acima de 20 MB", async () => {
  const { service, uploaded } = fixture();
  const input = { submissionId: group, requestKey: "ip", printAcknowledged: true };
  await assert.rejects(() => service.stageRequestAttachment({ ...input, slot: 0, file: file(3 * 1024 * 1024 + 1) }), /até 3 MB/);
  await assert.rejects(() => service.stageRequestAttachment({ ...input, slot: 10, file: file() }), /inválido/);
  for (let slot = 0; slot < 6; slot++) await service.stageRequestAttachment({ ...input, slot, file: file(3 * 1024 * 1024) });
  await service.stageRequestAttachment({ ...input, slot: 6, file: file(2 * 1024 * 1024) });
  await assert.rejects(() => service.stageRequestAttachment({ ...input, slot: 7, file: file() }), /20 MB/);
  assert.equal(uploaded.length, 7);
});

test("referências de anexos exigem o envio, origem e prazo corretos sem confiar nos metadados do navegador", async () => {
  const { service, tables, request } = fixture();
  const staged = await service.stageRequestAttachment({ file: file(), submissionId: group, slot: 0, requestKey: "ip", printAcknowledged: true });
  const input = { ...request, files: [{ ...staged.file, size: -100, name: "nome-forjado" }] };
  await assert.rejects(() => service.createRequest({ ...input, requestKey: "outro-ip" }, null), /Anexo inválido/);
  await assert.rejects(() => service.createRequest({ ...input, submissionId: "99999999-9999-9999-9999-999999999999" }, null), /Anexo inválido/);
  await assert.rejects(() => service.createRequest({ ...input, files: [staged.file, staged.file] }, null), /sem duplicar/);
  tables.attachments[0].expiresAt = Date.now() - 1;
  await assert.rejects(() => service.createRequest(input, null), /Anexo inválido/);
  tables.attachments[0].expiresAt = Date.now() + 60000; tables.attachments[0].deletingAt = "agora";
  await assert.rejects(() => service.createRequest(input, null), /Anexo inválido/);
  delete tables.attachments[0].deletingAt;
  await service.createRequest(input, null);
  assert.equal(tables.requests[0].files[0].name, "teste.pdf"); assert.equal(tables.requests[0].files[0].size, 8);
});

test("cancelamento invalida os anexos, inclusive se o status for reaberto, e preserva a evidência de Checks", async () => {
  const { service, tables, repo, options, deleted } = fixture();
  tables.requests.push({ id: "pedido", status: "Pendente", priority: "Normal", createdAt: "2099-01-01T00:00:00Z", files: [{ id: "anexo", name: "teste.pdf", url: "/api/files?id=anexo" }] });
  tables.attachments.push({ id: "anexo", recordId: "pedido", name: "teste.pdf", size: 8 }, { id: "check", recordId: "check-1", name: "evidencia.png" });
  tables.checks.push({ id: "check-1", date: "2020-01-01" });
  const result = await service.upsert("requests", { id: "pedido", status: "Cancelada" }, { id: "admin", role: "Administrador" });
  assert.ok("attachmentsCleanup" in result && result.attachmentsCleanup);
  await assert.rejects(() => service.fileGet("anexo", { role: "Administrador" }), (e: any) => e.code === 410);
  await service.upsert("requests", { id: "pedido", status: "Pendente" }, { id: "admin", role: "Administrador" });
  assert.deepEqual(await cleanupRequestAttachments(repo, options), { deleted: 1, failed: 0 });
  assert.deepEqual(deleted, ["anexo"]); assert.equal(tables.requests[0].files[0].url, undefined);
  assert.equal(tables.requests[0].files[0].name, "teste.pdf"); assert.ok(tables.requests[0].files[0].deletedAt);
  assert.equal(tables.attachments.find(file => file.id === "check").deletedAt, undefined);
});

test("limpeza mensal preserva anexos recentes e retoma falhas sem apagar histórico", async () => {
  const { tables, repo, options, deleted } = fixture();
  tables.requests.push({ id: "antigo", status: "Concluída", createdAt: "2020-01-01T00:00:00Z", files: [{ id: "antigo", name: "antigo.pdf" }] },
    { id: "recente", status: "Pendente", createdAt: "2099-01-01T00:00:00Z", files: [{ id: "recente" }] });
  tables.attachments.push({ id: "antigo", recordId: "antigo", name: "antigo.pdf" }, { id: "recente", recordId: "recente" },
    { id: "incompleto", recordId: "upload-1", pendingRequest: true, expiresAt: Date.now() - 1 },
    { id: "em-envio", recordId: "upload-2", pendingRequest: true, expiresAt: Date.now() + 60000 });
  const remove = options.files.remove; let fail = true;
  options.files.remove = async (id: string, folder: string) => { if (id === "antigo" && fail) throw new Error("Google indisponível"); await remove(id, folder); };
  assert.deepEqual(await cleanupRequestAttachments(repo, options), { deleted: 1, failed: 1 });
  assert.equal(tables.attachments.find(file => file.id === "antigo").deletedAt, undefined);
  fail = false;
  assert.deepEqual(await cleanupRequestAttachments(repo, options), { deleted: 1, failed: 0 });
  assert.deepEqual(deleted.sort(), ["antigo", "incompleto"]);
  assert.equal(tables.requests.length, 2); assert.equal(tables.requests[0].status, "Concluída");
});

test("limpeza confere novamente os registros sob trava antes de apagar um upload já vinculado", async () => {
  const { tables, repo, options, deleted } = fixture();
  tables.attachments.push({ id: "arquivo", recordId: "upload-1", pendingRequest: true, expiresAt: Date.now() - 1 });
  const snapshot = new SheetSnapshot(structuredClone(tables));
  tables.requests.push({ id: "pedido", status: "Pendente", createdAt: "2099-01-01T00:00:00Z" });
  tables.attachments[0] = { id: "arquivo", recordId: "pedido" };
  assert.deepEqual(await cleanupRequestAttachments(repo, options, snapshot), { deleted: 0, failed: 0 });
  assert.deepEqual(deleted, []);
});
