const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {DatabaseEngine}=require('../Shared/Database/DatabaseEngine.js');
const vault=require('../Shared/Database/CryptoVault.js');
const disk=require('../Shared/Database/FilePersistence.js');
const init=require('../Shared/Database/vendor/sql-wasm.js');
const wasm=fs.readFileSync(path.join(__dirname,'../Shared/Database/vendor/sql-wasm.wasm'));
const initial=fs.readFileSync(path.join(__dirname,'../SQ1.sqlite'));
const pwd='frase secreta de teste';
function fakeHandle(bytes){
 let data=bytes.slice(),writes=0,fail=false,abortCount=0;
 return {
  getFile:async()=>({name:'test.sqlite',size:data.length,arrayBuffer:async()=>data.slice().buffer}),
  createWritable:async()=>{let staged=null;return {write:async b=>{if(fail)throw Error('disk full');staged=b.slice();},close:async()=>{data=staged;writes++;},abort:async()=>{staged=null;abortCount++;}};},
  mutate:b=>{data=b.slice();},fail:()=>{fail=true;},data:()=>data.slice(),writes:()=>writes,aborts:()=>abortCount
 };
}
test('arquivo protegido: SQLite real, dados e schema recuperados com senha correta',async()=>{
 const engine=await DatabaseEngine.create(init,wasm,initial);
 engine.execute("CREATE TABLE Segredo (Id INTEGER PRIMARY KEY, Texto TEXT); INSERT INTO Segredo(Texto) VALUES ('Teste confidencial');");
 const original=engine.export(),context=await vault.create(pwd),cipher=await vault.seal(original,context);
 assert.ok(vault.encrypted(cipher));assert.notEqual(Buffer.from(cipher).subarray(0,15).toString(),'SQLite format 3');
 assert.equal(Buffer.from(cipher).includes(Buffer.from('Teste confidencial')),false);
 assert.equal(Buffer.from(cipher).includes(Buffer.from(pwd)),false);
 const decoded=await vault.open(cipher,pwd);
 assert.deepEqual(decoded.bytes,original);
 const restored=new DatabaseEngine(engine.SQL,decoded.bytes);
 assert.deepEqual(restored.read('SELECT Texto FROM Segredo').values,[['Teste confidencial']]);
 restored.db.close();engine.db.close();
});
test('senha incorreta, alteração do ciphertext e alteração do cabeçalho são rejeitadas',async()=>{
 const context=await vault.create(pwd),cipher=await vault.seal(initial,context);
 await assert.rejects(()=>vault.open(cipher,'senha incorreta'),/Senha incorreta|adulterado/);
 for(const index of [10,25,40,cipher.length-1]){
   const tampered=cipher.slice();tampered[index]^=1;
   await assert.rejects(()=>vault.open(tampered,pwd),/Senha incorreta|adulterado/);
 }
 await assert.rejects(()=>vault.open(cipher.slice(0,40),pwd),/inválido/);
 await assert.rejects(()=>vault.create('curta'),/12 caracteres/);
});
test('nonce novo a cada gravação e salt novo por configuração; arquivo após mutação reabre',async()=>{
 const context=await vault.create(pwd),other=await vault.create(pwd);
 assert.notDeepEqual(context.salt,other.salt);
 const a=await vault.seal(initial,context),b=await vault.seal(initial,context);
 assert.notDeepEqual(a.slice(24,36),b.slice(24,36));
 assert.deepEqual((await vault.open(a,pwd)).bytes,new Uint8Array(initial));
 assert.deepEqual((await vault.open(b,pwd)).bytes,new Uint8Array(initial));
});
test('gravação automática confirmada e alterações externas impedem sobrescrita',async()=>{
 const original=Uint8Array.of(1,2,3),h=fakeHandle(original),next=Uint8Array.of(4,5,6);
 const written=await disk.write(h,next,original);
 assert.deepEqual(written.bytes,next);assert.equal(h.writes(),1);
 h.mutate(Uint8Array.of(7,8,9));
 await assert.rejects(()=>disk.write(h,Uint8Array.of(10),next),/externamente/);
 assert.deepEqual(h.data(),Uint8Array.of(7,8,9));assert.equal(h.writes(),1);
});
test('falha de disco aborta stream e preserva arquivo anterior',async()=>{
 const original=Uint8Array.of(1,2,3),h=fakeHandle(original);h.fail();
 await assert.rejects(()=>disk.write(h,Uint8Array.of(9),original),/disk full/);
 assert.equal(h.aborts(),1);assert.equal(h.writes(),0);assert.deepEqual(h.data(),original);
});
test('ciclo de gravação e reabertura criptografada em SQLite modificado',async()=>{
 const ctx=await vault.create(pwd),engine=await DatabaseEngine.create(init,wasm,initial);
 let encrypted=await vault.seal(engine.export(),ctx),h=fakeHandle(encrypted);
 engine.execute("INSERT INTO Exemplo(Nome,Descricao) VALUES('Novo registro','Persistente')");
 const next=await vault.seal(engine.export(),ctx);
 await disk.write(h,next,encrypted);const bytes=(await disk.read(h)).bytes;
 const re=await vault.open(bytes,pwd),restored=new DatabaseEngine(engine.SQL,re.bytes);
 assert.equal(restored.read('SELECT count(*) FROM Exemplo').values[0][0],16);
 assert.ok(vault.encrypted(bytes));restored.db.close();engine.db.close();
});
test('interface V05 não inclui o adaptador que persistia snapshots no navegador',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 const script=fs.readFileSync(path.join(__dirname,'../Modules/DatabaseManager/script.js'),'utf8');
 assert.ok(!html.includes('src="Shared/Database/BrowserStorage.js"'));
 assert.ok(!script.includes('new BrowserStorage'));
 assert.ok(!script.includes('localStorage.setItem'));
 assert.ok(script.includes("window.addEventListener('beforeunload'"));
 assert.ok(script.includes('if (result.changed) persist()'));
});
test('migração localStorage: verifica snapshots exportados, recusa mudanças e não apaga dados alheios',async()=>{
 require('../Shared/Database/LegacyStorage.js');
 const legacy=globalThis.SQCrazy.LegacyStorage,previous=globalThis.localStorage,prefix='SQCrazy.Database.v1.';
 const map=new Map([
  [prefix+'catalog',Buffer.from(JSON.stringify({active:'a',databases:[{id:'a',name:'Antigo.sqlite'}]})).toString('base64')],
  [prefix+'db:a',initial.toString('base64')],[prefix+'probe','1'],['OutroApp.saldo','preservar']
 ]);
 globalThis.localStorage={get length(){return map.size},key:i=>[...map.keys()][i],getItem:k=>map.get(k)??null,removeItem:k=>map.delete(k)};
 try{
  const entries=await legacy.scan();assert.equal(entries.length,1);assert.equal(entries[0].name,'Antigo.sqlite');
  assert.deepEqual(entries[0].bytes,new Uint8Array(initial));
  const changed=Buffer.from(initial);changed[changed.length-1]^=1;map.set(prefix+'db:a',changed.toString('base64'));
  await assert.rejects(()=>legacy.purge(entries),/mudaram/);assert.ok(map.has(prefix+'db:a'));
  map.set(prefix+'db:a',initial.toString('base64'));await legacy.purge(entries);
  assert.deepEqual([...map.entries()],[['OutroApp.saldo','preservar']]);
 }finally{globalThis.localStorage=previous;}
});
