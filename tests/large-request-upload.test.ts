import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { runCentral } from "../lib/server/runtime.js";
import { TABLES } from "../lib/server/central-service.js";
import { SheetSnapshot } from "../lib/server/sheets-store.js";
import { DriveFiles } from "../lib/server/drive-files.js";
import { uploadRequestFile } from "../lib/upload-request-file.ts";
import { REQUEST_CHUNK_BYTES, REQUEST_MAX_BYTES } from "../lib/request-attachments.ts";

const group = "12345678-1234-1234-1234-123456789012";
function fixture(t: any) {
  const original = globalThis.fetch; t.after(() => { globalThis.fetch = original; });
  const sessions = new Map<string, any>(), writes: { offset: number; size: number }[] = [];
  let mediaReads = 0, failResponse = false, expiredStatus = false;
  const meta = (s: any) => ({ id: s.id, name: s.name, mimeType: s.mime, size: String(s.size), parents: ["anexos"], trashed: false });
  globalThis.fetch = (async (input: any, options: any = {}) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/token")) return Response.json({ access_token: "fake", expires_in: 3600 });
    if (url.pathname.endsWith("/userinfo")) return Response.json({ email: "ti.mkidscg@gmail.com", verified_email: true });
    if (url.pathname.endsWith("/generateIds")) return Response.json({ ids: ["large-" + (sessions.size + 1)] });
    if (options.method === "POST" && url.searchParams.get("uploadType") === "resumable") {
      const data = JSON.parse(options.body);
      assert.deepEqual(data.parents, ["anexos"]);
      sessions.set(data.id, { id: data.id, name: data.name, mime: data.mimeType,
        size: Number(options.headers["X-Upload-Content-Length"]), offset: 0, chunks: [] });
      return new Response(null, { status: 200, headers: { Location: "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=" + data.id } });
    }
    if (options.method === "PUT" && url.searchParams.has("upload_id")) {
      const s = sessions.get(url.searchParams.get("upload_id")!);
      const range = options.headers["Content-Range"];
      if (expiredStatus && range.startsWith("bytes */")) return Response.json({ error: { message: "expired" } }, { status: 404 });
      if (range.startsWith("bytes */")) return s.offset === s.size ? Response.json(meta(s))
        : new Response(null, { status: 308, headers: s.offset ? { Range: "bytes=0-" + (s.offset - 1) } : {} });
      const match = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(range)!;
      assert.equal(Number(match[3]), s.size);
      if (Number(match[1]) !== s.offset) return Response.json({ error: { message: "offset" } }, { status: 400 });
      const bytes = Buffer.from(options.body);
      assert.equal(bytes.length, Number(match[2]) - Number(match[1]) + 1);
      assert.ok(bytes.length <= REQUEST_CHUNK_BYTES);
      writes.push({ offset: s.offset, size: bytes.length }); s.chunks.push(bytes); s.offset += bytes.length;
      if (failResponse) { failResponse = false; return Response.json({ error: { message: "resposta perdida" } }, { status: 503 }); }
      return s.offset === s.size ? Response.json(meta(s)) : new Response(null, { status: 308, headers: { Range: "bytes=0-" + (s.offset - 1) } });
    }
    const id = url.pathname.split("/").at(-1)!, s = sessions.get(id);
    if (!s || s.offset !== s.size) return Response.json({ error: { message: "not found" } }, { status: 404 });
    if (url.searchParams.get("alt") === "media") {
      mediaReads++; let part = 0;
      return new Response(new ReadableStream({ pull(controller) {
        if (part === s.chunks.length) { controller.close(); return; }
        controller.enqueue(s.chunks[part++]);
      }}));
    }
    return Response.json(meta(s));
  }) as typeof fetch;
  const tables: Record<string, any[]> = Object.fromEntries(Object.keys(TABLES).map(key => [key, []]));
  const token = "s".repeat(43);
  tables.classes = [{ id: "classe", active: true }];
  tables.members = [{ id: "admin", active: true, role: "Administrador", name: "Admin" }];
  tables.credentials = [{ id: "admin", revision: "rev" }];
  tables.sessions = [{ id: createHash("sha256").update(token).digest("hex"), memberId: "admin", authRevision: "rev", expires: Date.now() + 600000 }];
  let failCommit = false;
  const repo: any = {
    load: async (keys = Object.keys(TABLES)) => new SheetSnapshot(structuredClone(Object.fromEntries(keys.map((key: string) => [key, tables[key]])))),
    transaction: async (work: any, options: any = {}) => {
      const snapshot = await repo.load(options.keys);
      try {
        const result = await work(snapshot);
        if (failCommit && snapshot.rows("attachments").some((r: any) => r.uploadedBytes > 0)) {
          failCommit = false; throw Object.assign(new Error("commit interrompido"), { code: 503 });
        }
        for (const change of snapshot.changes.values()) tables[change.key] = snapshot.rows(change.key);
        return result;
      } catch (error) {
        for (const key of options.preserveOnError || []) tables[key] = snapshot.rows(key);
        throw error;
      }
    },
  };
  const dependencies = { repository: repo, options: { config: { ATTACHMENTS_FOLDER_ID: "anexos" }, files: new DriveFiles() } };
  const payloadSizes: number[] = [];
  const call = async (action: string, payload: any) => {
    payloadSizes.push(Buffer.byteLength(JSON.stringify({ action, payload })));
    const result = await runCentral(action, payload, undefined, undefined, "", "ip", false, dependencies);
    if (result.error) throw new Error(result.error);
    assert.equal(JSON.stringify(result).includes("upload_id="), false);
    assert.equal(JSON.stringify(result).includes("uploadSession"), false);
    return result;
  };
  return { tables, token, dependencies, call, sessions, writes, payloadSizes,
    loseGoogleResponse() { failResponse = true; }, loseCommit() { failCommit = true; }, expireSession() { expiredStatus = true; }, get mediaReads() { return mediaReads; } };
}
function pdf(size: number) {
  const bytes = Buffer.alloc(size, 65); bytes.write("%PDF-1.7");
  return { bytes, file: new File([bytes], "atividade.pdf", { type: "application/pdf" }) };
}
function request(files: any[]) {
  return { submissionId: group, teacher: "Professor", title: "Atividade", classId: "classe", copies: 1, color: "Preto e branco",
    paper: "A4 comum", date: "2099-12-31", printAcknowledged: true, files };
}

test("arquivo de 20 MB percorre cliente, API, Drive em partes e download autenticado por streaming", async t => {
  const f = fixture(t), { bytes, file } = pdf(REQUEST_MAX_BYTES), progress: number[] = [];
  const uploaded = await uploadRequestFile(file, group, 0, f.call, percent => progress.push(percent));
  assert.equal(uploaded.size, bytes.length); assert.equal(f.sessions.size, 1);
  assert.equal(f.writes.length, Math.ceil(file.size / REQUEST_CHUNK_BYTES));
  assert.ok(f.payloadSizes.every(size => size < 4400000)); assert.equal(progress.at(-1), 100);
  const created = await f.call("publicRequest", request([uploaded]));
  assert.equal(f.tables.requests[0].files[0].id, uploaded.id);
  const linked = f.tables.attachments[0]; assert.equal(linked.uploadSession, undefined); assert.equal(linked.recordId, created.protocol);
  const result = await runCentral("fileGet", { id: uploaded.id, stream: true }, undefined, undefined, f.token, "ip", false, f.dependencies);
  assert.ok(result.body instanceof ReadableStream); assert.equal(result.bytes, undefined);
  const reader = result.body.getReader(), hash = createHash("sha256"); let size = 0;
  for (;;) { const part = await reader.read(); if (part.done) break; size += part.value.length; hash.update(part.value); }
  assert.equal(size, bytes.length); assert.equal(hash.digest("hex"), createHash("sha256").update(bytes).digest("hex"));
  f.tables.requests[0].status = "Cancelada";
  assert.equal((await runCentral("fileGet", { id: uploaded.id, stream: true }, undefined, undefined, f.token, "ip", false, f.dependencies)).code, 410);
  assert.equal(f.mediaReads, 1);
});

test("falha após o Drive receber uma parte é recuperada sem reenviar bytes confirmados", async t => {
  const f = fixture(t), { file } = pdf(5 * 1024 * 1024);
  f.loseGoogleResponse();
  await uploadRequestFile(file, group, 0, f.call);
  assert.deepEqual(f.writes.map(write => write.offset), [0, REQUEST_CHUNK_BYTES]);
  assert.equal(f.sessions.size, 1);
});

test("repetir o envio recupera uma parte aceita no Drive quando o commit da planilha falhou", async t => {
  const f = fixture(t), { file } = pdf(5 * 1024 * 1024);
  f.loseCommit();
  await assert.rejects(() => uploadRequestFile(file, group, 0, f.call));
  assert.equal(f.tables.attachments[0].uploadedBytes, 0);
  await uploadRequestFile(file, group, 0, f.call);
  assert.deepEqual(f.writes.map(write => write.offset), [0, REQUEST_CHUNK_BYTES]);
  assert.equal(f.sessions.size, 1);
});

test("envio incompleto, partes forjadas e arquivo acima de 20 MB são recusados", async t => {
  const f = fixture(t);
  await assert.rejects(() => f.call("publicRequestUploadStart", { submissionId: group, slot: 0, printAcknowledged: true,
    file: { name: "grande.pdf", mime: "application/pdf", size: REQUEST_MAX_BYTES + 1 } }), /20 MB/);
  assert.equal(f.sessions.size, 0);
  const started = await f.call("publicRequestUploadStart", { submissionId: group, slot: 0, printAcknowledged: true,
    file: { name: "teste.pdf", mime: "application/pdf", size: 5 * 1024 * 1024 } });
  await assert.rejects(() => f.call("publicRequest", request([{ id: started.id }])), /Anexo inválido/);
  assert.equal(f.tables.requests.length, 0);
  const payload = { submissionId: group, id: started.id, offset: 0, data: Buffer.alloc(256 * 1024).toString("base64") };
  await assert.rejects(() => f.call("publicRequestUploadChunk", payload), /PDF válido/);
  const other = await runCentral("publicRequestUploadChunk", payload, undefined, undefined, "", "outro-ip", false, f.dependencies);
  assert.equal(other.code, 403);
  await assert.rejects(() => f.call("publicRequestUploadChunk", { ...payload, data: "%%%" }), /inválida/);
  await assert.rejects(() => f.call("publicRequestUploadChunk", { ...payload, offset: 999999999 }), /inválida/);
  assert.equal(f.writes.length, 0);
});

test("sessão encerrada recupera o arquivo já concluído sem duplicar o upload", async t => {
  const f = fixture(t), { file } = pdf(1024 * 1024);
  f.loseCommit();
  await assert.rejects(() => uploadRequestFile(file, group, 0, f.call));
  f.expireSession();
  const complete = await uploadRequestFile(file, group, 0, f.call);
  assert.equal(complete.size, file.size); assert.equal(f.writes.length, 1); assert.equal(f.sessions.size, 1);
});

test("início do upload aplica limites conjuntos e restringe URLs de sessão ao Drive", async t => {
  const f = fixture(t), files = new DriveFiles();
  for (const url of ["https://evil.example/upload", "https://www.googleapis.com/drive/v3/files?upload_id=1", "http://www.googleapis.com/upload/drive/v3/files?upload_id=1"])
    assert.throws(() => files.uploadPath(url), /Sessão/);
  const start = (slot: number, size: number) => f.call("publicRequestUploadStart", { submissionId: group, slot, printAcknowledged: true,
    file: { name: "teste.pdf", mime: "application/pdf", size } });
  await start(0, REQUEST_MAX_BYTES);
  await assert.rejects(() => start(1, 1), /20 MB/); assert.equal(f.sessions.size, 1);
  await assert.rejects(() => start(10, 1), /inválido/);
});

test("o cliente recusa progresso estacionado e não entra em um laço de envio", async () => {
  const { file } = pdf(1024); let calls = 0;
  const call = async () => { calls++; return { id: "arquivo", offset: 0, complete: false }; };
  await assert.rejects(() => uploadRequestFile(file, group, 0, call), /não avançou/);
  assert.equal(calls, 2);
});
