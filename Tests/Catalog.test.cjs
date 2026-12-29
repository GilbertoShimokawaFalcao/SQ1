const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {DatabaseEngine}=require('../Shared/Database/DatabaseEngine.js');
const BrowserStorage=require('../Shared/Database/BrowserStorage.js');
const catalogOps=require('../Modules/DatabaseManager/CatalogManager.js');
const init=require('../Shared/Database/vendor/sql-wasm.js');
const wasm=fs.readFileSync(path.join(__dirname,'../Shared/Database/vendor/sql-wasm.wasm'));
const seed=fs.readFileSync(path.join(__dirname,'../SQ1.sqlite'));
const fixture=async()=>{
 const engine=await DatabaseEngine.create(init,wasm,seed),storage=new BrowserStorage();
 const catalog={active:'a',databases:[{id:'a',name:'Original.sqlite'}]};
 await storage.commitCatalog(catalog,{write:[{id:'a',bytes:engine.export()}]});
 return {engine,storage,catalog};
};
test('renomear preserva ID, snapshot e rejeita nomes vazios ou duplicados',async()=>{
 const {engine,storage,catalog}=await fixture();
 const result=await catalogOps.rename(storage,catalog,'Novo',engine.export());
 assert.deepEqual(result.catalog,{active:'a',databases:[{id:'a',name:'Novo.sqlite'}]});
 assert.equal(catalog.databases[0].name,'Original.sqlite');
 assert.deepEqual(await storage.loadCatalog(),result.catalog);
 assert.deepEqual(await storage.get('db:a'),engine.export());
 await assert.rejects(()=>catalogOps.rename(storage,result.catalog,'   ',engine.export()),/nome válido/);
});
test('clone conserva esquema, dados e IDs originais; alterações independentes',async()=>{
 const {engine,storage,catalog}=await fixture();
 engine.execute("INSERT INTO Exemplo(Nome,Descricao) VALUES('Adicionado','teste')");
 const original=engine.export();
 const result=await catalogOps.clone(storage,catalog,'Cópia','b',original);
 assert.deepEqual(result.catalog.databases.map(d=>d.id),['a','b']);
 assert.equal(result.catalog.active,'b');
 const clone=new DatabaseEngine(engine.SQL,await storage.get('db:b'));
 assert.equal(clone.read('SELECT count(*) FROM Exemplo').values[0][0],16);
 clone.execute('DELETE FROM Exemplo');await storage.commitCatalog(result.catalog,{write:[{id:'b',bytes:clone.export()}]});
 assert.deepEqual(await storage.get('db:a'),original);
 assert.equal(new DatabaseEngine(engine.SQL,await storage.get('db:a')).read('SELECT count(*) FROM Exemplo').values[0][0],16);
 await assert.rejects(()=>catalogOps.clone(storage,result.catalog,'ORIGINAL.sqlite','c',original),/esse nome/);
});
test('excluir clone elimina apenas seu snapshot, seleciona o original',async()=>{
 const {engine,storage,catalog}=await fixture();
 const original=engine.export();
 const clone=await catalogOps.clone(storage,catalog,'Cópia','b',original);
 const result=await catalogOps.remove(storage,clone.catalog,{validate:bytes=>{const e=new DatabaseEngine(engine.SQL,bytes);e.db.close();}});
 assert.equal(result.catalog.active,'a');
 assert.equal(result.deletedId,'b');
 assert.equal(await storage.get('db:b'),null);
 assert.deepEqual(await storage.get('db:a'),original);
 assert.deepEqual(await storage.loadCatalog(),catalog);
});
test('excluir último banco cria instância vazia distinta sem restaurar exemplo',async()=>{
 const {engine,storage,catalog}=await fixture();
 const empty=new DatabaseEngine(engine.SQL,null);
 const result=await catalogOps.remove(storage,catalog,{emptyId:'novo',emptyBytes:empty.export()});
 assert.equal(result.catalog.active,'novo');
 assert.equal(await storage.get('db:a'),null);
 assert.deepEqual(new DatabaseEngine(engine.SQL,await storage.get('db:novo')).inspect(),[]);
});
test('falha ao validar sucessor ou ao gravar preserva catálogo ativo e snapshots',async()=>{
 const {engine,storage,catalog}=await fixture();
 const clone=await catalogOps.clone(storage,catalog,'Cópia','b',engine.export());
 await assert.rejects(()=>catalogOps.remove(storage,clone.catalog,{validate:()=>{throw Error('inválido');}}),/inválido/);
 assert.deepEqual(await storage.loadCatalog(),clone.catalog);
 assert.ok(await storage.get('db:b'));
 const originalCommit=storage.commitCatalog;
 storage.commitCatalog=async()=>{throw Error('falha simulada');};
 await assert.rejects(()=>catalogOps.remove(storage,clone.catalog),/falha simulada/);
 storage.commitCatalog=originalCommit;
 assert.deepEqual(await storage.loadCatalog(),clone.catalog);
 assert.ok(await storage.get('db:b'));
});
test('fallback localStorage: exclusão persiste catálogo e remove somente chave alvo',async()=>{
 const {engine}=await fixture(),store=new Map();
 const previous=globalThis.localStorage;
 globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
 try{
  const storage=new BrowserStorage();storage.mode='localstorage';
  const catalog={active:'a',databases:[{id:'a',name:'Original.sqlite'}]};
  await storage.commitCatalog(catalog,{write:[{id:'a',bytes:engine.export()}]});
  const clone=await catalogOps.clone(storage,catalog,'Clone','b',engine.export());
  const deleted=await catalogOps.remove(storage,clone.catalog);
  assert.equal(deleted.durable,true);
  const reopened=new BrowserStorage();reopened.mode='localstorage';
  assert.deepEqual(await reopened.loadCatalog(),catalog);
  assert.ok(await reopened.get('db:a'));assert.equal(await reopened.get('db:b'),null);
 }finally{globalThis.localStorage=previous;}
});
test('IndexedDB: gravações de catálogo e snapshots usam uma única transação; falha não muda memória',async()=>{
 const {engine,storage,catalog}=await fixture(),persisted=new Map();
 let transactions=0,abort=false;
 storage.mode='indexeddb';
 storage.connection={transaction:(name,mode)=>{
  assert.equal(name,'snapshots');assert.equal(mode,'readwrite');transactions++;
  const staged=new Map(persisted);
  const tx={objectStore:()=>({put:(value,key)=>staged.set(key,value),delete:key=>staged.delete(key)})};
  queueMicrotask(()=>{
   if(abort){tx.error=Error('abortado');tx.onabort();return;}
   persisted.clear();for(const [k,v] of staged)persisted.set(k,v);tx.oncomplete();
  });
  return tx;
 }};
 const bytes=engine.export();
 const result=await catalogOps.clone(storage,catalog,'Clone','b',bytes);
 assert.equal(transactions,1);assert.equal(result.durable,true);
 assert.deepEqual([...persisted.keys()].sort(),['catalog','db:a','db:b']);
 abort=true;
 await assert.rejects(()=>storage.commitCatalog(catalog,{remove:['b']}),/abortado/);
 assert.equal(transactions,2);assert.ok(persisted.has('db:b'));assert.ok(storage.memory.has('db:b'));
 assert.deepEqual(JSON.parse(new TextDecoder().decode(storage.memory.get('catalog'))),result.catalog);
 abort=false;
 await storage.commitCatalog(catalog,{remove:['b']});
 assert.equal(transactions,3);assert.ok(!persisted.has('db:b'));assert.ok(!storage.memory.has('db:b'));
 assert.ok(persisted.has('db:a'));
});
