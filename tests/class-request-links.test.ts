import { test } from "node:test";
import assert from "node:assert/strict";
import { classRequestPath, publicRequestContext, resolvePublicClass } from "../lib/class-request-links.ts";
import config from "../next.config.ts";

const classes = ["EDI Baby 2", "4 anos", "5/6 anos", "7 anos", "8 anos", "Juniores", "Coordenação"]
  .map((name, i) => ({ id: "class-" + i, name, active: true }));

test("links por turma têm nomes legíveis e abrem o formulário público com a classe correta", async () => {
  const slugs = ["edi-baby-2", "4-anos", "5-6-anos", "7-anos", "8-anos", "juniores", "coordenacao"];
  for (const [i, row] of classes.entries()) {
    const path = classRequestPath(row, classes);
    assert.equal(path, "/solicitar/" + slugs[i]);
    const context = publicRequestContext(path, "");
    assert.equal(context.isPublic, true);
    assert.equal(resolvePublicClass(context, classes), row.id);
  }
  const rewrites = await config.rewrites!();
  assert.ok(Array.isArray(rewrites));
  assert.deepEqual(rewrites, [
    { source: "/solicitar", destination: "/?publico=1" },
    { source: "/solicitar/:turma", destination: "/?publico=1&turma=:turma" },
  ]);
});

test("links e QR Codes antigos continuam identificando a mesma classe", () => {
  for (const pathname of ["/", "/solicitar"]) {
    const context = publicRequestContext(pathname, "?publico=1&classe=class-2");
    assert.equal(context.isPublic, true);
    assert.equal(resolvePublicClass(context, classes), "class-2");
  }
  assert.equal(publicRequestContext("/solicitar", "").isPublic, true);
  assert.equal(publicRequestContext("/entrar", "").isPublic, false);
  assert.equal(resolvePublicClass(publicRequestContext("/solicitar/coordenacao/", "?classe=class-2"), classes), "class-6");
});

test("nomes iguais após normalização têm links distintos sem depender da ordem das classes", () => {
  const rows = [{ id: "one", name: "Pré I", active: true }, { id: "two", name: "Pre-I", active: true }];
  const links = rows.map(row => classRequestPath(row, rows));
  assert.notEqual(links[0], links[1]);
  for (const [i, row] of rows.entries()) {
    assert.equal(classRequestPath(row, [...rows].reverse()), links[i]);
    assert.equal(resolvePublicClass(publicRequestContext(links[i], ""), rows), row.id);
  }
  rows[1].active = false;
  assert.equal(classRequestPath(rows[0], rows), "/solicitar/pre-i");
  assert.equal(resolvePublicClass(publicRequestContext("/solicitar/pre-i", ""), rows.filter(row => row.active)), "one");
});

test("turma desconhecida, inativa ou endereço inválido não seleciona outra turma", () => {
  const rows = [...classes, { id: "inactive", name: "Antiga", active: false }];
  for (const path of ["/solicitar/desconhecida", "/solicitar/antiga", "/solicitar/%ZZ"]) {
    const context = publicRequestContext(path, "?classe=class-1");
    assert.equal(context.isPublic, true);
    assert.equal(resolvePublicClass(context, rows), "");
  }
  assert.equal(resolvePublicClass(publicRequestContext("/", "?publico=1&classe=inactive"), rows), "");
});
