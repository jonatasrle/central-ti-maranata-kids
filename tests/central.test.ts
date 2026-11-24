import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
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
        email: "a@example.com",
        active: true,
        role: "Administrador",
      },
      {
        id: "b",
        name: "B",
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
  context.uuid = () => "generated";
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
