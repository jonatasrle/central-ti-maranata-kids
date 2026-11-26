import { test } from "node:test";
import assert from "node:assert/strict";
import { CentralService, TABLES } from "../lib/server/central-service.js";
import { SheetSnapshot } from "../lib/server/sheets-store.js";
import { encryptPassword, decryptPassword } from "../lib/passwords.ts";
import { encryptVaultSecret, decryptVaultSecret } from "../lib/vault-secrets.ts";
import { PRINT_NOTICE } from "../lib/print-request.ts";

const photo = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8lJCIfIiEmKzcvJik0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/2wBDAQoLCw4NDhwQEBw7KCIoOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozv/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD2aiiigD//2Q==";
function fixture() {
  const key = Buffer.alloc(32, 7), tables: Record<string, any[]> = Object.fromEntries(Object.keys(TABLES).map(k => [k, []]));
  tables.members = [
    { id: "admin", name: "Admin", username: "admin", email: "admin@example.com", role: "Administrador", active: true },
    { id: "member", name: "Integrante", username: "membro", email: "member@example.com", role: "Integrante", active: true },
  ];
  tables.credentials = tables.members.map(member => ({ id: member.id, revision: "revision-" + member.id, passwordCiphertext: encryptPassword("senha-exemplo", key) }));
  const service = new CentralService(new SheetSnapshot(tables), { passwordKey: key });
  return { key, tables, service };
}

test("cofre aceita senhas curtas sem confundi-las com senhas de login", () => {
  const key = Buffer.alloc(32, 7), cipher = encryptVaultSecret("1234", key);
  assert.equal(decryptVaultSecret(cipher, key), "1234");
  assert.notEqual(cipher, encryptVaultSecret("1234", key));
  assert.throws(() => decryptPassword(cipher, key));
  assert.throws(() => decryptVaultSecret(encryptPassword("senha-exemplo", key), key));
  assert.throws(() => encryptVaultSecret("", key));
  assert.throws(() => encryptVaultSecret("a".repeat(513), key));
  assert.equal(decryptVaultSecret(encryptVaultSecret("á".repeat(512), key), key).length, 512);
});

test("somente administrador grava credenciais e renomear preserva a senha cifrada", async () => {
  const { key, tables, service } = fixture();
  const entry = { id: "wifi", name: "Wi-Fi", secretCiphertext: encryptVaultSecret("senha-da-equipe", key) };
  await assert.rejects(() => service.upsert("vault", entry, tables.members[1]), (error: any) => error.code === 403);
  assert.equal(tables.vault.length, 0);
  await service.upsert("vault", entry, tables.members[0]);
  await service.upsert("vault", { id: "wifi", name: "Wi-Fi da sala" }, tables.members[0]);
  assert.equal(tables.vault[0].secretCiphertext, entry.secretCiphertext);
  assert.equal(tables.vault[0].name, "Wi-Fi da sala");
  assert.equal(JSON.stringify(tables.vault).includes("senha-da-equipe"), false);
  await assert.rejects(() => service.upsert("vault", { id: "vazio", name: "Sem senha", password: "texto" }, tables.members[0]), /Informe a senha/);
});

test("bootstrap nunca entrega as senhas do cofre nem o texto cifrado", async () => {
  const { key, tables, service } = fixture();
  const cipher = encryptVaultSecret("senha-da-equipe", key);
  tables.vault.push({ id: "wifi", name: "Wi-Fi", secretCiphertext: cipher });
  for (const member of tables.members) {
    const result = await service.bootstrap(member);
    assert.deepEqual(result.data.vault, [{ id: "wifi", name: "Wi-Fi", hasPassword: true }]);
    assert.equal(JSON.stringify(result).includes(cipher), false);
    assert.equal(JSON.stringify(result).includes("senha-da-equipe"), false);
  }
});

test("consulta da equipe é auditada e não revela credenciais de login", () => {
  const { key, tables, service } = fixture();
  tables.vault.push({ id: "wifi", name: "Wi-Fi", secretCiphertext: encryptVaultSecret("senha-da-equipe", key) });
  const result = service.vaultReveal("wifi", tables.members[1]);
  assert.equal(decryptVaultSecret(result.secretCiphertext, key), "senha-da-equipe");
  assert.equal(tables.audit.at(-1).recordId, "wifi");
  assert.equal(JSON.stringify(tables.audit).includes("senha-da-equipe"), false);
  assert.throws(() => service.vaultReveal("admin", tables.members[1]), (error: any) => error.code === 404);
});

test("perfil altera apenas o próprio integrante e mantém a sessão atual", () => {
  const { tables, service } = fixture(), member = tables.members[1];
  tables.sessions.push(
    { id: service.sha("atual"), memberId: "member" },
    { id: service.sha("outra"), memberId: "member" },
    { id: service.sha("admin"), memberId: "admin" },
  );
  const credential = structuredClone(tables.credentials[1]);
  service.updateProfile({ id: "admin", name: "Novo nome", username: "novo.usuario", avatar: photo, role: "Administrador", active: false, email: "outro@example.com" }, member, "atual");
  const updated = tables.members.find(row => row.id === "member");
  assert.equal(updated.name, "Novo nome");
  assert.equal(updated.username, "novo.usuario");
  assert.equal(updated.avatar, photo);
  assert.equal(updated.role, "Integrante");
  assert.equal(updated.active, true);
  assert.equal(updated.email, "member@example.com");
  assert.equal(tables.members[0].name, "Admin");
  assert.deepEqual(tables.credentials[1], credential);
  assert.deepEqual(tables.sessions.map(row => row.id).sort(), [service.sha("atual"), service.sha("admin")].sort());
});

test("perfil recusa usuário duplicado e foto inválida sem alterar o cadastro", () => {
  const { tables, service } = fixture(), member = tables.members[1], original = structuredClone(member);
  assert.throws(() => service.updateProfile({ name: "Outro", username: "ADMIN", avatar: "" }, member, "atual"), /Usuário já cadastrado/);
  for (const avatar of ["https://example.com/foto.jpg", "data:image/svg+xml;base64,PHN2Zy8+", "data:image/jpeg;base64,AAAA", photo + "a".repeat(32000), null]) {
    assert.throws(() => service.updateProfile({ name: "Outro", username: "outro", avatar }, member, "atual"), /Foto de perfil inválida/);
    assert.deepEqual(tables.members[1], original);
  }
});

test("edição administrativa preserva foto; o próprio integrante pode removê-la", async () => {
  const { tables, service } = fixture();
  tables.members[1].avatar = photo;
  await service.upsert("members", { ...tables.members[1], name: "Novo nome" }, tables.members[0]);
  assert.equal(tables.members[1].avatar, photo);
  service.updateProfile({ name: "Novo nome", username: "membro", avatar: "" }, tables.members[1], "atual");
  assert.equal(tables.members[1].avatar, "");
});

test("foto com dimensões exageradas é recusada mesmo quando o arquivo é pequeno", () => {
  const { tables, service } = fixture();
  const bytes = Buffer.from(photo.split(",")[1], "base64");
  const frame = bytes.indexOf(Buffer.from([0xff, 0xc0]));
  assert.ok(frame > 0);
  bytes.writeUInt16BE(4096, frame + 7);
  assert.throws(() => service.updateProfile({ name: "Integrante", username: "membro", avatar: "data:image/jpeg;base64," + bytes.toString("base64") }, tables.members[1], "atual"), /Foto de perfil inválida/);
  assert.equal(tables.members[1].avatar, undefined);
});

test("solicitação aceita somente as opções atuais de impressão e papel e registra a ciência", async () => {
  const { tables, service } = fixture();
  service.nowDate = () => "2026-11-25";
  tables.classes.push({ id: "classe", active: true });
  const request = { teacher: "Professor", title: "Atividade", classId: "classe", copies: 1, date: "2026-11-29", printAcknowledged: true, notes: "Imagem na metade da folha." };
  for (const color of ["Preto e branco", "Colorido"]) {
    for (const paper of ["A4 comum", "180g", "Fotográfico", "Fotográfico adesivo"]) {
      await service.createRequest({ ...request, color, paper, printNotice: "Texto modificado pelo cliente", printAcknowledgedAt: "data falsa" }, null);
      const row = tables.requests.at(-1)!;
      assert.equal(row.color, color);
      assert.equal(row.paper, paper);
      assert.equal(row.notes, request.notes);
      assert.equal(row.priority, "Normal");
      assert.equal(row.printAcknowledged, true);
      assert.equal(row.printNotice, PRINT_NOTICE);
      assert.ok(Math.abs(Date.now() - Date.parse(row.printAcknowledgedAt)) < 5000);
    }
  }
  const count = tables.requests.length;
  for (const color of ["P&B", "Não se aplica", "Outra impressão"]) {
    await assert.rejects(() => service.createRequest({ ...request, color, paper: "A4 comum" }, null), /Confira os dados/);
  }
  for (const paper of ["Cartolina", "Outro", "Papel fotográfico", "Papel desconhecido"]) {
    await assert.rejects(() => service.createRequest({ ...request, color: "Preto e branco", paper }, null), /Confira os dados/);
  }
  assert.equal(tables.requests.length, count);
  const original = structuredClone(tables.requests[0]);
  await service.upsert("requests", { id: original.id, status: "Concluída" }, tables.members[0]);
  assert.deepEqual(tables.requests[0], { ...original, status: "Concluída" });
});

test("solicitação sem ciência explícita é recusada antes de processar anexos", async () => {
  const { tables, service } = fixture();
  tables.classes.push({ id: "classe", active: true });
  service.uploadAttachments = async () => { throw new Error("Não deve processar anexos sem ciência"); };
  const request = { teacher: "Professor", title: "Atividade", classId: "classe", copies: 1, color: "Preto e branco", paper: "A4 comum", date: "2099-12-31" };
  for (const printAcknowledged of [undefined, false, "true", "on", 1]) {
    await assert.rejects(() => service.createRequest({ ...request, printAcknowledged }, null), /Confirme a ciência/);
  }
  assert.equal(tables.requests.length, 0);
});
