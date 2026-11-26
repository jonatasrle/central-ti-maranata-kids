import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SheetsRepository, SheetSnapshot } from '../lib/server/sheets-store.js';
import { TABLES } from '../lib/server/central-service.js';
import { maintenance } from '../lib/server/jobs.js';

function googleSheets() {
  let state: any = { sheets: Object.entries(TABLES).map(([key,title],i)=>({properties:{title,sheetId:i+1,gridProperties:{rowCount:1000}},values:[]})), named: {} };
  const calls: string[]=[];
  function error() { return Object.assign(new Error('invalid request'),{status:400}); }
  const api: any = async (_service:string,path:string,options:any={})=>{
    calls.push(path); const url=new URL(path,'https://example.test');
    if(path.endsWith(':batchUpdate')) {
      const copy=structuredClone(state);
      for(const request of JSON.parse(options.body).requests) {
        if(request.addSheet){const p=request.addSheet.properties;if(copy.sheets.some((s:any)=>s.properties.sheetId===p.sheetId||s.properties.title===p.title))throw error();copy.sheets.push({properties:p,values:[]});}
        else if(request.addNamedRange){const n=request.addNamedRange.namedRange;if(copy.named[n.namedRangeId])throw error();copy.named[n.namedRangeId]=n;}
        else if(request.deleteNamedRange){const id=request.deleteNamedRange.namedRangeId;if(!copy.named[id])throw error();delete copy.named[id];}
        else if(request.deleteSheet){const id=request.deleteSheet.sheetId;if(!copy.sheets.some((s:any)=>s.properties.sheetId===id))throw error();copy.sheets=copy.sheets.filter((s:any)=>s.properties.sheetId!==id);for(const [key,value]of Object.entries(copy.named)as any)if(value.range.sheetId===id)delete copy.named[key];}
        else if(request.appendDimension){const s=copy.sheets.find((s:any)=>s.properties.sheetId===request.appendDimension.sheetId);s.properties.gridProperties.rowCount+=request.appendDimension.length;}
        else if(request.updateCells){const u=request.updateCells,s=copy.sheets.find((s:any)=>s.properties.sheetId===u.start.sheetId);if(!s)throw error();u.rows.forEach((r:any,i:number)=>{if(u.start.rowIndex+i>=s.properties.gridProperties.rowCount)throw error();s.values[u.start.rowIndex+i]=(r.values||[]).map((v:any)=>v.userEnteredValue?.stringValue||'');});}
        else throw new Error('Unhandled request');
      }
      state=copy;return {};
    }
    if(url.pathname.endsWith('/values:batchGet'))return {valueRanges:url.searchParams.getAll('ranges').map(range=>{const title=range.split('!')[0].slice(1,-1);const sheet=state.sheets.find((s:any)=>s.properties.title===title);return {values:sheet.values.slice(1)};})};
    if(url.pathname.includes('/values/')){const range=decodeURIComponent(url.pathname.split('/values/')[1]),title=range.split('!')[0].slice(1,-1);const sheet=state.sheets.find((s:any)=>s.properties.title===title);if(!sheet)throw error();return {values:sheet.values};}
    return {sheets:state.sheets.map((s:any)=>({properties:s.properties}))};
  };
  return {api,calls,get state(){return state;},repo:()=>new SheetsRepository('spreadsheet_test_id',api)};
}
test('bootstrap lê as entidades em um batchGet; a leitura seguinte reaproveita só os IDs das abas',async()=>{
  const fake=googleSheets(),repo=fake.repo();await repo.load();assert.equal(fake.calls.length,2);
  await repo.load();assert.equal(fake.calls.length,3);assert.equal(fake.calls.filter(c=>c.includes('values:batchGet')).length,2);
});
test('duas gravações concorrentes não leem o mesmo estado para sobrescrevê-lo',async()=>{
  const fake=googleSheets(),a=fake.repo(),b=fake.repo();let unblock:any,entered:any;
  const ready=new Promise(resolve=>entered=resolve),hold=new Promise(resolve=>unblock=resolve);
  const first=a.transaction(async store=>{store.put('checks',{id:'domingo',issues:[]});entered();await hold;return {ok:true};});
  await ready;await assert.rejects(()=>b.transaction(store=>store.put('checks',{id:'domingo',issues:['duplicado']})),(e:any)=>e.code===429);
  unblock();await first;assert.deepEqual((await a.load(['checks'])).rows('checks'),[{id:'domingo',issues:[]}]);
});
test('um processo cujo lease expirou não consegue gravar nem apagar a trava nova',async()=>{
  const fake=googleSheets(),repo=fake.repo();const old=await repo.acquire();
  const lock=fake.state.sheets.find((s:any)=>s.properties.title==='_CentralWriteLock');lock.values[1]=['1'];
  const current=await fake.repo().acquire();const checks=fake.state.sheets.find((s:any)=>s.properties.title===TABLES.checks);
  await assert.rejects(()=>repo.batch([{deleteNamedRange:{namedRangeId:old}},{updateCells:{start:{sheetId:checks.properties.sheetId,rowIndex:1,columnIndex:0},rows:[{values:[{userEnteredValue:{stringValue:'stale'}}]}],fields:'userEnteredValue'}}]));
  assert.ok(fake.state.named[current]);assert.equal(checks.values.length,0);
  await assert.rejects(()=>repo.release(old));assert.ok(fake.state.named[current]);await repo.release(current);
});
test('erro de validação não salva registros parciais; tentativas de login continuam contadas',async()=>{
  const fake=googleSheets(),repo=fake.repo();
  await assert.rejects(()=>repo.transaction(store=>{store.put('members',{id:'intruso'});store.put('rateLimits',{id:'tentativas',count:1});throw Object.assign(new Error('negado'),{code:401});},{preserveOnError:['rateLimits']}),/negado/);
  const result=await repo.load(['members','rateLimits']);assert.equal(result.rows('members').length,0);assert.equal(result.rows('rateLimits')[0].count,1);
  assert.equal(fake.state.sheets.some((s:any)=>s.properties.title==='_CentralWriteLock'),false);
});
test('alterações são texto explícito e a capacidade das abas cresce antes da escrita',()=>{
  const store=new SheetSnapshot({members:[]},{members:{old:1000}},{members:1},{members:1000});store.put('members',{id:'=formula',name:'=IMPORTXML()'});
  const requests=store.requests();assert.ok(requests[0].appendDimension);const write:any=requests[1].updateCells;assert.equal(write.rows[0].values[0].userEnteredValue.stringValue,'=formula');assert.equal(write.start.rowIndex,1000);
});
test('transações parciais não leem outras abas e impedem gravação em tabela não carregada',async()=>{
  const fake=googleSheets(),repo=fake.repo();
  await repo.transaction(store=>store.put('members',{id:'preservado',name:'Nome'}));
  fake.calls.length=0;
  await repo.transaction(store=>store.put('classes',{id:'classe',name:'Classe'}),{keys:['classes']});
  const query=new URL(fake.calls.find(c=>c.includes('values:batchGet'))!,'https://example.test');
  assert.deepEqual(query.searchParams.getAll('ranges'),["'Classes'!A2:B"]);
  await assert.rejects(()=>repo.transaction(store=>store.put('members',{id:'proibido'}),{keys:['classes']}),/Registro inválido/);
  assert.deepEqual((await repo.load(['members'])).rows('members'),[{id:'preservado',name:'Nome'}]);
});
test('manutenção sem pendências usa um batchGet e nenhuma transação de escrita',async()=>{
  const fake=googleSheets(),repo=fake.repo();
  await repo.transaction(store=>store.put('jobs',{id:'weekly-backup',completedAt:Date.now()}));
  fake.calls.length=0;
  const options:any={config:{BACKUP_FOLDER_ID:'backup'},files:{upload:async()=>{throw new Error('Não deve executar backup.');}}};
  const result=await maintenance(repo,options);
  assert.deepEqual(result,{email:{sent:0,failed:0},backup:{skipped:true},attachments:{deleted:0,failed:0}});
  assert.equal(fake.calls.length,1);
  const query=new URL(fake.calls[0],'https://example.test');
  assert.deepEqual(query.searchParams.getAll('ranges'),["'FilaEmail'!A2:B","'Tarefas'!A2:B","'Sessoes'!A2:B","'LimitesAcesso'!A2:B","'Solicitacoes'!A2:B","'Arquivos'!A2:B"]);
});
