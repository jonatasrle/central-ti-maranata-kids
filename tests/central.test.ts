import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { createHash } from "node:crypto";
import { encryptPassword, decryptPassword, passwordsMatch, passwordKey } from "../lib/passwords.ts";
import {
  sundays,
  suggestions,
  initialState,
  equipment,
  connections,
} from "../lib/central.ts";
test("novembro de 2026 tem os cinco domingos esperados", () =>
  assert.deepEqual(sundays("2026-11"), [
    "2026-11-01",
    "2026-11-08",
    "2026-11-15",
    "2026-11-22",
    "2026-11-29",
  ]));
test("sugestões nunca escalam pessoas indisponíveis ou inativas", () => {
  const members = [
    { id: "a", active: true },
    { id: "b", active: false },
    { id: "c", active: true },
  ];
  const availability = [
    { id: "1", memberId: "a", date: "2026-11-01", available: true },
    { id: "2", memberId: "b", date: "2026-11-01", available: true },
  ];
  const result = suggestions("2026-11", members, availability, []);
  assert.deepEqual(result[0].members, ["a"]);
  assert.ok(result.every((r) => r.members.every((id) => id === "a")));
  assert.ok(result[0].warning);
  assert.equal(result[1].members.length, 0);
});
test("sugestões distribuem as participações e podem ser substituídas", () => {
  const d = initialState();
  const a = suggestions(
    "2026-11",
    d.members,
    d.members.flatMap((m) =>
      sundays("2026-11").map((date) => ({
        id: m.id + date,
        memberId: m.id,
        date,
        available: true,
      })),
    ),
    [],
    0,
  );
  const b = suggestions(
    "2026-11",
    d.members,
    d.members.flatMap((m) =>
      sundays("2026-11").map((date) => ({
        id: m.id + date,
        memberId: m.id,
        date,
        available: true,
      })),
    ),
    [],
    1,
  );
  assert.notDeepEqual(
    a.map((s) => s.members),
    b.map((s) => s.members),
  );
  const counts: Record<string, number> = {};
  a.forEach((s) =>
    s.members.forEach((id) => (counts[id] = (counts[id] || 0) + 1)),
  );
  assert.equal(Object.keys(counts).length, 10);
});
function backend() {
  const context: any = {
    console,
    Date,
    Map,
    Set,
    JSON,
    Array,
    Object,
    Number,
    String,
    Error,
  };
  vm.createContext(context);
  vm.runInContext(
    readFileSync(new URL("../integrations/Code.gs", import.meta.url), "utf8"),
    context,
  );
  const tables: any = {
    members: [
      {
        id: "a",
        name: "A",
        username: "admin",
        email: "a@example.com",
        active: true,
        role: "Administrador",
      },
      {
        id: "b",
        name: "B",
        username: "membro",
        email: "b@example.com",
        active: true,
        role: "Integrante",
      },
    ],
    checks: [],
    audit: [],
    availability: [],
    schedules: [],
    pch: [],
    inventory: [],
    settings: [],
    classes: [],
    requests: [],
    purchases: [],
    notices: [],
    credentials: [
      { id: "a", passwordCiphertext: encryptPassword("SenhaAdmin123", Buffer.alloc(32, 7)), revision: "rev-a" },
      { id: "b", passwordCiphertext: encryptPassword("SenhaMembro123", Buffer.alloc(32, 7)), revision: "rev-b" },
    ],
    sessions: [],
    loginAttempts: [],
  };
  const notices: any[] = [];
  context.rows = (k: string) => tables[k] || [];
  context.put = (k: string, row: any) => {
    tables[k] ??= [];
    const i = tables[k].findIndex((r: any) => r.id === row.id);
    if (i >= 0) tables[k][i] = row;
    else tables[k].push(row);
    return row;
  };
  context.log = () => {};
  context.uploadAttachments = () => [];
  context.notify = (...args: any[]) => notices.push(args);
  context.nowDate = () => "2026-11-01";
  let nextId = 0;
  context.uuid = () => "generated-" + (++nextId);
  context.sha = (value: string) => createHash("sha256").update(value).digest("hex");
  context.removeRow = (key: string, id: string) => { tables[key] = (tables[key] || []).filter((row: any) => row.id !== id); };
  const cache = new Map<string, string>();
  context.CacheService = { getScriptCache: () => ({ get: (key: string) => cache.get(key), put: (key: string, value: string) => cache.set(key, value) }) };
  return { context, tables, notices };
}
function validCheck() {
  return {
    id: "check-2026-11-01",
    date: "2026-11-01",
    present: ["b"],
    speaker: "Verifiquei se estão carregadas",
    equipment: Object.fromEntries(equipment.map((e) => [e, "Funcionando"])),
    internet: Object.fromEntries(connections.map((c) => [c, "Com acesso"])),
    notes: "",
    files: [],
    defects: "",
    unexpected: false,
    unexpectedDescription: "",
  };
}
test("um integrante só pode alterar a própria PCH", () => {
  const { context, tables } = backend();
  assert.throws(
    () =>
      context.upsert(
        "pch",
        { id: "x", memberId: "a", day: 0, time: "09:00", unavailable: true },
        tables.members[1],
      ),
    /sua PCH/,
  );
});
test("alterar permissões exige administrador no servidor", () => {
  const { context, tables } = backend();
  assert.throws(
    () =>
      context.upsert(
        "members",
        { id: "b", role: "Administrador" },
        tables.members[1],
      ),
    /Somente o administrador/,
  );
});
test("não permite remover o último administrador ativo", () => {
  const { context, tables } = backend();
  assert.throws(
    () =>
      context.upsert(
        "members",
        { ...tables.members[0], role: "Integrante" },
        tables.members[0],
      ),
    /pelo menos um administrador/,
  );
});
test("Check exige escala, domingo atual e respostas completas", () => {
  const { context, tables } = backend();
  assert.throws(
    () => context.saveCheck(validCheck(), tables.members[1]),
    /sua escala/,
  );
  tables.schedules.push({
    id: "s",
    date: "2026-11-01",
    members: ["b"],
    status: "Publicada",
  });
  assert.throws(
    () =>
      context.saveCheck({ ...validCheck(), internet: {} }, tables.members[1]),
    /conectividade/,
  );
});
test("envio duplicado não cria outro Check nem outro alerta", () => {
  const { context, tables, notices } = backend();
  tables.schedules.push({
    id: "s",
    date: "2026-11-01",
    members: ["b"],
    status: "Publicada",
  });
  context.saveCheck(validCheck(), tables.members[1]);
  assert.throws(
    () => context.saveCheck(validCheck(), tables.members[1]),
    /já foi realizado/,
  );
  assert.equal(tables.checks.length, 1);
  assert.equal(notices.length, 0);
});
test("múltiplos problemas geram um único alerta consolidado", () => {
  const { context, tables, notices } = backend();
  tables.schedules.push({
    id: "s",
    date: "2026-11-01",
    members: ["b"],
    status: "Publicada",
  });
  const check = validCheck();
  check.equipment[equipment[0]] = "Defeito";
  check.defects = "Não liga";
  check.internet[connections[0]] = "Sem acesso";
  context.saveCheck(check, tables.members[1]);
  assert.equal(notices.length, 1);
  assert.equal(tables.checks[0].issues.length, 2);
  assert.match(notices[0][1], /Não liga/);
  assert.match(notices[0][1], /sem acesso/);
  assert.equal(notices[0][4], "Administrador");
});
test("publicação rejeita membros sem disponibilidade", () => {
  const { context, tables } = backend();
  assert.throws(
    () =>
      context.upsert(
        "schedules",
        { id: "s", date: "2026-11-01", members: ["b"] },
        tables.members[0],
      ),
    /disponíveis/,
  );
});

test("solicitação salva a prioridade escolhida e usa Normal quando omitida", () => {
  for (const priority of [undefined, "Normal", "Alta", "Urgente"]) {
    const { context, tables } = backend();
    tables.classes.push({ id: "classe", active: true });
    context.createRequest({
      teacher: "Professor", title: "Atividade", classId: "classe", copies: 1,
      color: "P&B", paper: "A4 comum", date: "2026-11-01", priority,
    }, tables.members[0]);
    assert.equal(tables.requests[0].priority, priority ?? "Normal");
  }
});
test("alterar o status preserva Urgente e permite mudar para Alta", () => {
  const { context, tables } = backend();
  tables.requests.push({ id: "req", priority: "Urgente", status: "Pendente" });
  context.upsert("requests", { id: "req", status: "Em preparação" }, tables.members[0]);
  assert.equal(tables.requests[0].priority, "Urgente");
  context.upsert("requests", { id: "req", status: "Em preparação", priority: "Alta" }, tables.members[0]);
  assert.equal(tables.requests[0].priority, "Alta");
});
test("o backend recusa prioridades fora das três opções", () => {
  const { context, tables } = backend();
  assert.throws(() => context.createRequest({ teacher: "Professor", title: "Atividade", classId: "classe", copies: 1, color: "P&B", paper: "A4 comum", date: "2026-11-01", priority: "Outra" }, tables.members[0]), /Prioridade inválida/);
  tables.requests.push({ id: "req", priority: "Normal", status: "Pendente" });
  assert.throws(() => context.upsert("requests", { id: "req", status: "Pendente", priority: "Outra" }, tables.members[0]), /Prioridade inválida/);
  assert.equal(tables.requests[0].priority, "Normal");
});

test("Biblioteca pausada não consulta o Drive durante o login", () => {
  const { context, tables } = backend();
  context.listMaterials = () => { throw new Error("Não deve consultar a Biblioteca"); };
  context.calendarEvents = () => [];
  const result = context.bootstrap(tables.members[0]);
  assert.equal(result.data.files.length, 0);
});
test("Biblioteca pausada recusa alterações e exclusões", () => {
  const { context, tables } = backend();
  assert.throws(() => context.upsert("files", { id: "arquivo", parent: "root" }, tables.members[0]), /Biblioteca de Materiais desativada/);
  assert.throws(() => context.deleteRecord("files", "arquivo", tables.members[0]), /Biblioteca de Materiais desativada/);
});
test("anexos continuam acessíveis sem configurar uma pasta de Materiais", () => {
  const { context, tables } = backend();
  tables.attachments = [{ id: "anexo", recordId: "pedido" }];
  tables.requests = [{ id: "pedido" }];
  context.need = (key: string) => {
    assert.equal(key, "ATTACHMENTS_FOLDER_ID");
    return "anexos";
  };
  context.inside = (id: string, root: string) => id === "anexo" && root === "anexos";
  context.DriveApp = { getFileById: () => ({
    isTrashed: () => false, getMimeType: () => "image/png", getName: () => "evidencia.png",
    getBlob: () => ({ getBytes: () => [1, 2, 3] }),
  }) };
  context.Utilities = { base64Encode: () => "AQID" };
  assert.equal(context.fileGet("anexo", tables.members[1]).base64, "AQID");
  assert.throws(() => context.fileGet("fora", tables.members[1]), /Arquivo não autorizado/);
});


test("senhas são reversíveis e recebem IVs distintos, sem guardar o original", () => {
  const key = Buffer.alloc(32, 7), original = "  Minha senha com ç e 😃  ";
  const first = encryptPassword(original, key), second = encryptPassword(original, key);
  assert.notEqual(first, second);
  assert.ok(!first.includes(original));
  assert.equal(decryptPassword(first, key), original);
  assert.ok(passwordsMatch(original, decryptPassword(second, key)));
  assert.ok(!passwordsMatch(original.trim(), decryptPassword(second, key)));
});
test("credenciais alteradas ou chave incorreta não são aceitas", () => {
  const key = Buffer.alloc(32, 7), encrypted = encryptPassword("SenhaTeste123", key);
  assert.throws(() => decryptPassword(encrypted, Buffer.alloc(32, 8)));
  const pieces = encrypted.split(".");
  pieces[3] = (pieces[3][0] === "A" ? "B" : "A") + pieces[3].slice(1);
  assert.throws(() => decryptPassword(pieces.join("."), key));
  assert.throws(() => passwordKey("chave-curta"));
  assert.throws(() => encryptPassword("123", key));
});
test("login emite sessão somente após validação e o ticket não pode ser reutilizado", () => {
  const { context, tables } = backend();
  const p = context.passwordLoginPrepare({ username: "ADMIN", requestKey: "ip" });
  assert.ok(passwordsMatch("SenhaAdmin123", decryptPassword(p.passwordCiphertext, Buffer.alloc(32, 7))));
  const result = context.passwordLoginFinish({ ticket: p.ticket, requestKey: "ip", verified: true });
  assert.equal(context.memberFor(result.token).id, "a");
  assert.equal(tables.sessions.length, 1);
  assert.throws(() => context.passwordLoginFinish({ ticket: p.ticket, requestKey: "ip", verified: true }), /Usuário ou senha inválidos/);
});
test("senha errada, usuário desconhecido, expirado e origem diferente não geram sessão", () => {
  const { context, tables } = backend();
  const wrong = context.passwordLoginPrepare({ username: "admin", requestKey: "ip" });
  assert.throws(() => context.passwordLoginFinish({ ticket: wrong.ticket, requestKey: "ip", verified: false }), /Usuário ou senha inválidos/);
  assert.throws(() => context.passwordLoginFinish({ ticket: wrong.ticket, requestKey: "ip", verified: true }), /Usuário ou senha inválidos/);
  const missing = context.passwordLoginPrepare({ username: "inexistente", requestKey: "ip" });
  assert.equal(missing.passwordCiphertext, null);
  assert.throws(() => context.passwordLoginFinish({ ticket: missing.ticket, requestKey: "ip", verified: true }), /Usuário ou senha inválidos/);
  const otherIp = context.passwordLoginPrepare({ username: "admin", requestKey: "ip" });
  assert.throws(() => context.passwordLoginFinish({ ticket: otherIp.ticket, requestKey: "outra", verified: true }), /Usuário ou senha inválidos/);
  const expired = context.passwordLoginPrepare({ username: "admin", requestKey: "ip" });
  tables.loginAttempts.find((a: any) => a.id === context.sha(expired.ticket)).expires = 0;
  assert.throws(() => context.passwordLoginFinish({ ticket: expired.ticket, requestKey: "ip", verified: true }), /Usuário ou senha inválidos/);
  assert.equal(tables.sessions.length, 0);
});
test("tentativas repetidas são limitadas e contas inativas não entram", () => {
  const { context, tables } = backend();
  tables.members[1].active = false;
  const inactive = context.passwordLoginPrepare({ username: "membro", requestKey: "ip" });
  assert.equal(inactive.passwordCiphertext, null);
  assert.throws(() => context.passwordLoginFinish({ ticket: inactive.ticket, requestKey: "ip", verified: true }), /Usuário ou senha inválidos/);
  for (let i = 0; i < 10; i++) context.passwordLoginPrepare({ username: "admin", requestKey: "ip" });
  assert.throws(() => context.passwordLoginPrepare({ username: "admin", requestKey: "ip" }), /Muitas tentativas/);
});
test("somente administrador consulta senhas e bootstrap não expõe credenciais", () => {
  const { context, tables } = backend();
  assert.throws(() => context.credentialGet("a", tables.members[1]), /Somente o administrador/);
  const result = context.credentialGet("b", tables.members[0]);
  assert.equal(decryptPassword(result.passwordCiphertext, Buffer.alloc(32, 7)), "SenhaMembro123");
  context.calendarEvents = () => [];
  for (const member of tables.members) {
    const response = context.bootstrap(member), json = JSON.stringify(response);
    assert.ok(!json.includes("passwordCiphertext"));
    assert.ok(!json.includes(tables.credentials[0].passwordCiphertext));
    assert.ok(!json.includes("SenhaAdmin123"));
    assert.equal(response.member.username, member.username);
  }
});
test("troca de senha revoga sessões e invalida tickets pendentes", () => {
  const { context, tables } = backend();
  const prepared = context.passwordLoginPrepare({ username: "membro", requestKey: "ip" });
  const signed = context.passwordLoginFinish({ ticket: prepared.ticket, requestKey: "ip", verified: true });
  const pending = context.passwordLoginPrepare({ username: "membro", requestKey: "ip" });
  const encrypted = encryptPassword("NovaSenha123", Buffer.alloc(32, 7));
  context.upsert("members", { ...tables.members[1], passwordCiphertext: encrypted }, tables.members[0]);
  assert.throws(() => context.memberFor(signed.token), /Entre na plataforma/);
  assert.throws(() => context.passwordLoginFinish({ ticket: pending.ticket, requestKey: "ip", verified: true }), /Usuário ou senha inválidos/);
  assert.equal(context.credentialGet("b", tables.members[0]).passwordCiphertext, encrypted);
  assert.equal(tables.members[1].passwordCiphertext, undefined);
});
test("usuários são únicos e só o administrador pode criar ou alterar acessos", () => {
  const { context, tables } = backend();
  const encrypted = encryptPassword("SenhaOutro123", Buffer.alloc(32, 7));
  const account = { id: "novo", name: "Novo", email: "novo@example.com", username: "ADMIN", role: "Integrante", active: true, passwordCiphertext: encrypted };
  assert.throws(() => context.upsert("members", account, tables.members[1]), /Somente o administrador/);
  assert.throws(() => context.upsert("members", account, tables.members[0]), /Usuário já cadastrado/);
  assert.equal(tables.credentials.length, 2);
  assert.throws(() => context.upsert("members", { ...account, username: "novo", passwordCiphertext: undefined }, tables.members[0]), /Defina uma senha/);
  context.upsert("members", { ...account, username: "novo" }, tables.members[0]);
  assert.equal(tables.members.find((m: any) => m.id === "novo").username, "novo");
  assert.equal(tables.members.find((m: any) => m.id === "novo").passwordCiphertext, undefined);
  assert.equal(tables.credentials.length, 3);
});
test("edição sem nova senha preserva a credencial e inicialização não sobrescreve acessos", () => {
  const { context, tables } = backend();
  const encrypted = tables.credentials[1].passwordCiphertext;
  context.upsert("members", { ...tables.members[1], name: "Novo nome" }, tables.members[0]);
  assert.equal(tables.credentials[1].passwordCiphertext, encrypted);
  context.need = (name: string) => { assert.equal(name, "ADMIN_EMAIL"); return "a@example.com"; };
  context.initializeAdminAccess();
  assert.equal(tables.credentials.length, 2);
});

test("primeiro acesso migra o administrador existente sem apagar os demais registros", () => {
  const { context, tables } = backend();
  tables.credentials = [];
  delete tables.members[0].username;
  const encrypted = encryptPassword("SenhaInicial123", Buffer.alloc(32, 7));
  const settings: Record<string, string> = { ADMIN_EMAIL: "a@example.com", ADMIN_USERNAME: "Admin.Novo", ADMIN_PASSWORD_ENCRYPTED: encrypted };
  context.need = (key: string) => settings[key];
  context.initializeAdminAccess();
  assert.equal(tables.members.length, 2);
  assert.equal(tables.members[0].id, "a");
  assert.equal(tables.members[0].username, "admin.novo");
  assert.equal(tables.credentials[0].passwordCiphertext, encrypted);
  assert.equal(tables.members[1].name, "B");
});

test("configuração inicial é de uso único e não substitui integrantes existentes", () => {
  const { context, tables } = backend();
  const settings: Record<string, string> = { SPREADSHEET_ID: "book" };
  context.props = () => ({ getProperty: (k: string) => settings[k], setProperty: (k: string, v: string) => { settings[k] = v; }, setProperties: (v: object) => Object.assign(settings, v), deleteProperty: (k: string) => { delete settings[k]; } });
  context.need = (key: string) => settings[key];
  context.SpreadsheetApp = { openById: () => ({ getSheetByName: () => ({}) }) };
  const input = { username: "Jonatas", email: "a@example.com", passwordCiphertext: encryptPassword("Inicial123!", Buffer.alloc(32, 7)) };
  assert.throws(() => context.initialAccountSetup(input), /Já existem acessos/);
  tables.credentials = [];
  assert.throws(() => context.initialAccountSetup(input), /Já existem integrantes/);
  tables.members = [];
  let initialized = 0;
  context.initializeCentral = () => { initialized++; };
  assert.throws(() => context.initialAccountSetup({ ...input, passwordCiphertext: "texto" }), /Confira/);
  assert.equal(initialized, 0);
  assert.equal(context.initialAccountSetup(input).ok, true);
  assert.equal(settings.ADMIN_USERNAME, "jonatas");
  assert.equal(settings.ADMIN_EMAIL, "a@example.com");
  assert.equal(settings.ADMIN_PASSWORD_ENCRYPTED, undefined);
  assert.ok(settings.INITIAL_SETUP_COMPLETE);
  assert.throws(() => context.initialAccountSetup(input), /já foi configurado/);
  assert.equal(initialized, 1);
});
