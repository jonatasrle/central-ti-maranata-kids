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
