import {test} from 'node:test';import assert from 'node:assert/strict';
import {drainEmailQueue} from '../lib/server/jobs.js';import {SheetSnapshot} from '../lib/server/sheets-store.js';
test('avisos são reservados uma vez e falha de envio fica persistida para retentativa',async()=>{
 const tables:any={outbox:[{id:'a',noticeId:'n1',status:'Pendente',nextAttempt:0,attempts:0},{id:'b',noticeId:'n2',status:'Pendente',nextAttempt:0,attempts:0}],notices:[{id:'n1'},{id:'n2'}]};
 const repo:any={transaction:async(work:any)=>work(new SheetSnapshot(tables))};const sent:string[]=[];
 const result=await drainEmailQueue(repo,async(row:any)=>{sent.push(row.id);assert.equal(tables.outbox.find((r:any)=>r.id===row.id).status,'Enviando');if(row.id==='b')throw new Error('falha');});
 assert.deepEqual(result,{sent:1,failed:1});assert.deepEqual(sent,['a','b']);assert.equal(tables.notices[0].emailStatus,'Enviado');assert.equal(tables.outbox[1].status,'Pendente');assert.ok(tables.outbox[1].nextAttempt>Date.now());
 sent.length=0;await drainEmailQueue(repo,async(row:any)=>{sent.push(row.id);});assert.deepEqual(sent,[]);
});
