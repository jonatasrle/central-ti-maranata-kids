import { test } from "node:test";
import assert from "node:assert/strict";
import { DriveFiles } from "../lib/server/drive-files.js";

test("anexo usa upload privado e download confere a pasta antes de obter os bytes", async t => {
  const original = globalThis.fetch; t.after(() => { globalThis.fetch = original; });
  const bytes = Buffer.from("conteudo-ficticio"), files = new DriveFiles(); let media = 0;
  globalThis.fetch = (async (input: any, options: any = {}) => {
    const url = String(input);
    if (url.endsWith("/token")) return Response.json({access_token:"fake",expires_in:3600});
    if (url.endsWith("/userinfo")) return Response.json({email:"ti.mkidscg@gmail.com",verified_email:true});
    if (url.includes("/upload/drive/v3/")) {
      assert.equal(options.method,"POST"); assert.match(options.headers["Content-Type"],/multipart\/related/);
      assert.ok(options.body.includes(Buffer.from('"parents":["anexos"]')));assert.ok(options.body.includes(bytes));
      return Response.json({id:"anexo",name:"teste.txt",mimeType:"text/plain",size:bytes.length});
    }
    if (url.includes("alt=media")) {media++;return new Response(bytes);}
    return Response.json({id:"anexo",name:"teste.txt",mimeType:"text/plain",size:String(bytes.length),parents:["anexos"],trashed:false});
  }) as typeof fetch;
  const uploaded = await files.upload({name:"teste.txt",mime:"text/plain",bytes},"anexos");
  assert.equal(uploaded.url,"/api/files?id=anexo");
  const download = await files.download("anexo","anexos");assert.deepEqual(download.bytes,bytes);
  await assert.rejects(()=>files.download("anexo","outra-pasta"),(error:any)=>error.code===403);
  assert.equal(media,1);
});

test("exclusão é definitiva, restrita à pasta de anexos e idempotente para arquivos ausentes", async t => {
  const original = globalThis.fetch; t.after(() => { globalThis.fetch = original; });
  const deleted: string[] = [], files = new DriveFiles();
  globalThis.fetch = (async (input: any, options: any = {}) => {
    const url = String(input);
    if (url.endsWith("/token")) return Response.json({ access_token: "fake", expires_in: 3600 });
    if (url.endsWith("/userinfo")) return Response.json({ email: "ti.mkidscg@gmail.com", verified_email: true });
    if (options.method === "DELETE") { deleted.push(url); return new Response(null, { status: 204 }); }
    if (url.includes("ausente")) return Response.json({ error: { message: "Not found" } }, { status: 404 });
    return Response.json({ id: "arquivo", mimeType: url.includes("pasta") ? "application/vnd.google-apps.folder" : "application/pdf", parents: ["anexos"] });
  }) as typeof fetch;
  await files.remove("arquivo", "anexos");
  await files.remove("ausente", "anexos");
  await assert.rejects(() => files.remove("arquivo", "outra"), (e: any) => e.code === 403);
  await assert.rejects(() => files.remove("pasta", "anexos"), (e: any) => e.code === 403);
  assert.equal(deleted.length, 1); assert.ok(deleted[0].endsWith("/files/arquivo"));
});
