import { test } from "node:test";
import assert from "node:assert/strict";
import { suggestions, sundays } from "../lib/central.ts";
import { CentralService, TABLES } from "../lib/server/central-service.js";
import { SheetSnapshot } from "../lib/server/sheets-store.js";

const month = "2026-11", dates = sundays(month);
function people(count: number) {
  return Array.from({ length: count }, (_, i) => ({ id: "m" + i, name: "Pessoa " + i, active: true }));
}
function availability(members: ReturnType<typeof people>) {
  return members.flatMap(m => dates.map(date => ({ id: m.id + date, memberId: m.id, date, available: true })));
}
test("histórico não exclui ninguém nem provoca repetições quando todos cabem no mês", () => {
  const members = people(10), previous = Array.from({length: 20}, (_, i) => ({ id: "old" + i,
    date: "2026-10-04", status: "Publicada", members: ["m0", "m1"] }));
  for (let seed = 0; seed < 10; seed++) {
    const proposal = suggestions(month, members, availability(members), previous, seed);
    assert.ok(proposal.every(s => s.members.length === 2));
    assert.equal(new Set(proposal.flatMap(s => s.members)).size, 10);
  }
});
test("planejamento mensal reserva os dias das pessoas com disponibilidade limitada", () => {
  const members = people(10), available = availability(members).filter(a =>
    Number(a.memberId.slice(1)) < 2 || a.date === dates[1 + Math.floor((Number(a.memberId.slice(1)) - 2) / 2)]);
  for (let seed = 0; seed < 20; seed++) {
    const proposal = suggestions(month, members, available, [], seed);
    assert.equal(new Set(proposal.flatMap(s => s.members)).size, 10);
    assert.equal(proposal.flatMap(s => s.members).length, 10);
    assert.ok(proposal.every(s => s.members.every(id => available.some(a => a.memberId === id && a.date === s.date))));
  }
});
test("equipes maiores incluem todos quando há mais pessoas do que vagas em duplas", () => {
  const members = people(13), proposal = suggestions(month, members, availability(members), []);
  assert.equal(new Set(proposal.flatMap(s => s.members)).size, 13);
  assert.equal(proposal.flatMap(s => s.members).length, 13);
  assert.ok(proposal.some(s => s.members.length > 2 && s.warning.includes("ampliada")));
});
test("escassez repete apenas para completar duplas, sem duplicar alguém no mesmo dia", () => {
  const members = people(6), proposal = suggestions(month, members, availability(members), []);
  const counts = new Map<string, number>();
  proposal.forEach(s => { assert.equal(s.members.length, 2); assert.equal(new Set(s.members).size, 2);
    s.members.forEach(id => counts.set(id, (counts.get(id) || 0) + 1)); });
  assert.equal(counts.size, 6);
  assert.ok(Math.max(...counts.values()) <= 2);
  assert.ok(proposal.some(s => s.warning.includes("repetição")));
});
test("ninguém é omitido mesmo quando várias pessoas só podem no mesmo domingo", () => {
  const members = people(7), available = availability(members).filter(a => a.date === dates[0]);
  const proposal = suggestions(month, members, available, []);
  assert.equal(proposal[0].members.length, 7);
  assert.ok(proposal.slice(1).every(s => !s.members.length && s.warning));
});
function backend() {
  const members = people(2).map((m, i) => ({ ...m, email: "p" + i + "@example.com", role: i ? "Integrante" : "Administrador" }));
  const tables: Record<string, any[]> = Object.fromEntries(Object.keys(TABLES).map(key => [key, []]));
  tables.members = members; tables.availability = availability(members);
  const store = new SheetSnapshot(tables), service = new CentralService(store);
  const payload = () => ({ month, schedules: dates.map(date => ({ date, members: ["m0", "m1"] })) });
  return { service, store, tables, members, payload };
}
test("publicação grava todos os domingos e prepara um único aviso e email consolidado", () => {
  const { service, tables, members, payload } = backend();
  tables.schedules.push({ id: "s-2026-10-04", date: "2026-10-04", status: "Publicada", members: ["m0"] });
  service.publishSchedules(payload(), members[0]);
  assert.equal(tables.schedules.length, dates.length + 1);
  assert.equal(tables.notices.length, 1); assert.equal(tables.outbox.length, 1);
  dates.forEach(date => assert.match(tables.outbox[0].body, new RegExp(date.slice(8) + "/11: Pessoa 0, Pessoa 1")));
  assert.equal(tables.audit.length, 1);
  assert.deepEqual(tables.outbox[0].to, ["p0@example.com", "p1@example.com"]);
});
test("repetir a mesma publicação não envia novos avisos, mesmo com ordem diferente", () => {
  const { service, tables, members, payload } = backend();
  service.publishSchedules(payload(), members[0]);
  const result = service.publishSchedules({ ...payload(), schedules: payload().schedules.reverse().map(s => ({...s, members: [...s.members].reverse()})) }, members[0]);
  assert.equal(result.unchanged, true); assert.equal(tables.outbox.length, 1);
  const changed = payload(); changed.schedules[0].members = ["m1"];
  service.publishSchedules(changed, members[0]);
  assert.equal(tables.outbox.length, 2); assert.equal(tables.notices.length, 2);
});
test("publicação incompleta, inválida ou indisponível não grava nenhum domingo ou email", () => {
  for (const kind of ["missing", "duplicate", "outside", "unavailable", "inactive", "empty", "month"]) {
    const { service, store, tables, members, payload } = backend(); const p = payload();
    if (kind === "missing") p.schedules.pop();
    if (kind === "duplicate") p.schedules[1].date = dates[0];
    if (kind === "outside") p.schedules[0].date = "2026-10-04";
    if (kind === "unavailable") tables.availability = tables.availability.filter(a => a.date !== dates.at(-1));
    if (kind === "inactive") members[1].active = false;
    if (kind === "empty") p.schedules.at(-1)!.members = [];
    if (kind === "month") p.month = "2026-13";
    assert.throws(() => service.publishSchedules(p, members[0]), /.+/, kind);
    assert.equal(store.changes.size, 0, kind);
    assert.equal(tables.schedules.length, 0); assert.equal(tables.outbox.length, 0);
  }
});
test("somente administrador publica; a publicação por dia foi desativada", async () => {
  const { service, store, members, payload } = backend();
  assert.throws(() => service.publishSchedules(payload(), members[1]), /Somente o administrador/);
  await assert.rejects(service.upsert("schedules", { id: "s-" + dates[0], date: dates[0], members: ["m0"] }, members[0]), /escala completa/);
  assert.equal(store.changes.size, 0);
});
