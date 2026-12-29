const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ns=require('../Shared/Database/DatabaseEngine.js');
require('../Shared/Database/CryptoVault.js');require('../Shared/Database/FilePersistence.js');require('../Shared/Database/LegacyStorage.js');require('../Modules/DatabaseManager/CatalogManager.js');
const init=require('../Shared/Database/vendor/sql-wasm.js');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const script=fs.readFileSync(path.join(__dirname,'../Modules/DatabaseManager/script.js'),'utf8');
const wasm=fs.readFileSync(path.join(__dirname,'../Shared/Database/vendor/sql-wasm.wasm'));
const seed=fs.readFileSync(path.join(__dirname,'../SQ1.sqlite'));
function node(){
 const listeners=new Map();
 return {textContent:'',value:'',children:[],hidden:false,disabled:false,open:false,checked:false,style:{},dataset:{},type:'password',
 addEventListener(type,fn){if(!listeners.has(type))listeners.set(type,[]);listeners.get(type).push(fn);},
 removeEventListener(type,fn){listeners.set(type,(listeners.get(type)||[]).filter(x=>x!==fn));},
 async fire(type,event={}){for(const fn of [...(listeners.get(type)||[])])await fn({preventDefault(){},stopImmediatePropagation(){},target:this,...event});},
 replaceChildren(){this.children=[];this.textContent='';},append(...xs){this.children.push(...xs);},
 setAttribute(){},focus(){},select(){},remove(){},click(){return this.fire('click');},showModal(){this.open=true;},close(){if(this.open){this.open=false;void this.fire('close');}}
 };
}
function handle(name,data){
 let bytes=new Uint8Array(data);
 const result={name,bytes:()=>bytes.slice(),requestPermission:async()=> 'granted',isSameEntry:async other=>other===result,
 getFile:async()=>({name,size:bytes.length,arrayBuffer:async()=>bytes.slice().buffer}),
 createWritable:async()=>{let staged;return {write:async b=>{staged=b.slice();},close:async()=>{bytes=staged;},abort:async()=>{}};}};
 return result;
}
const wait=async(predicate)=>{for(let i=0;i<200;i++){if(predicate())return;await new Promise(r=>setTimeout(r,10));}throw Error('UI mock timeout');};
async function harness({filePicker=true}={}){
 const elements=Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>[x[1],node()]));
 const document={getElementById:id=>elements[id],createElement:()=>node(),querySelectorAll:()=>[],addEventListener(){},body:node()};
 const picks={open:null,save:null};const decisions={confirm:[],prompt:[],protection:[],messages:[]};const events=new Map();
 const window={addEventListener:(k,fn)=>events.set(k,fn),removeEventListener:(k)=>events.delete(k),showOpenFilePicker:async options=>{picks.openOptions=options;return [picks.open];},showSaveFilePicker:async options=>{picks.saveOptions=options;if(!picks.save)throw Object.assign(Error('cancelado'),{name:'AbortError'});return picks.save;}};
 if(!filePicker){delete window.showOpenFilePicker;delete window.showSaveFilePicker;}
 const mockNs={...globalThis.SQCrazy,Interaction:{installHelp(){},confirm:async(text,opts)=>{decisions.messages.push({text,opts});return decisions.confirm.length?decisions.confirm.shift():true;},prompt:async(text,value)=>decisions.prompt.length?decisions.prompt.shift():value,chooseProtection:async()=>decisions.protection.length?decisions.protection.shift():false},VisualEditor:class{constructor(){this.isTable=false;this.table=false;}resetFilter(){}refresh(){}},DataTransfer:class{}};
 const ctx={SQCrazy:mockNs,initSqlJs:init,SQCrazyWasmBinary:wasm.toString('base64'),document,window,crypto:globalThis.crypto,console,Uint8Array,TextEncoder,TextDecoder,Blob,URL,setTimeout,setInterval:fn=>{events.set("autosave",fn);return 1;},clearInterval:()=>events.delete("autosave"),performance,confirm:()=>true,prompt:()=>null,location:{reload(){}}};
 vm.createContext(ctx);vm.runInContext(script,ctx);
 await wait(()=>elements.message.textContent.includes('Sessão privada iniciada'));
 return {elements,picks,decisions,events,updateSession:mockNs.UpdateSession,click:id=>elements[id].fire('click'),setPassword:async value=>{
   await wait(()=>elements.passwordDialog.open);
   elements.passwordInput.value=value;elements.passwordConfirm.value=value;
   await elements.passwordForm.fire('submit');
 }};
}
test('fluxo da interface: abrir, autosave, proteger, salvar, bloquear e exigir senha ao selecionar',async()=>{
 const {elements,picks,click,setPassword,events}=await harness();
 const plain=handle('Original.sqlite',seed);picks.open=plain;await click('importDb');
 assert.match(elements.storageStatus.textContent,/Salvo no arquivo/);
 elements.sql.value="INSERT INTO Exemplo(Nome,Descricao) VALUES('Auto','Teste');";await click('execute');
 assert.match(elements.message.textContent,/gravação pendente/);
 assert.deepEqual(plain.bytes(),new Uint8Array(seed));
 await events.get("autosave")();
 assert.match(elements.message.textContent,/arquivo salvo automaticamente/i);
 const opened=await ns.DatabaseEngine.create(init,wasm,plain.bytes());
 assert.equal(opened.read('SELECT count(*) FROM Exemplo').values[0][0],16);opened.db.close();
 const protection=click('protectDb');await setPassword('frase secreta de teste');await protection;
 assert.match(elements.storageStatus.textContent,/Criptografado.*PENDENTES/);
 assert.ok(!globalThis.SQCrazy.CryptoVault.encrypted(plain.bytes()));
 const encrypted=handle('Protegido.sq1',new Uint8Array());picks.save=encrypted;
 await click('saveDb');assert.match(elements.storageStatus.textContent,/Criptografado.*Salvo no arquivo/);
 assert.match(picks.saveOptions.suggestedName,/\.sq1$/);assert.deepEqual(Array.from(picks.saveOptions.types[0].accept['application/octet-stream']),['.sq1']);
 assert.ok(globalThis.SQCrazy.CryptoVault.encrypted(encrypted.bytes()));
 elements.sql.value="INSERT INTO Exemplo(Nome,Descricao) VALUES('Auto 2','Teste');";await click('execute');
 await events.get("autosave")();
 const decoded=await globalThis.SQCrazy.CryptoVault.open(encrypted.bytes(),'frase secreta de teste');
 const restored=await ns.DatabaseEngine.create(init,wasm,decoded.bytes);assert.equal(restored.read('SELECT count(*) FROM Exemplo').values[0][0],17);restored.db.close();
 const protectedId=elements.databaseSelect.value;await click('lockDb');assert.notEqual(elements.databaseSelect.value,protectedId);
 elements.databaseSelect.value=protectedId;
 const select=elements.databaseSelect.fire('change');await setPassword('frase secreta de teste');await select;
 assert.match(elements.storageStatus.textContent,/Criptografado.*Salvo no arquivo/);
 await click('endSession');assert.equal(elements.databaseSelect.children.length,1);assert.equal(elements.dbName.textContent,'NovoBanco.sqlite');
});

test('remover banco vazio nunca desbloqueia outro banco protegido nem altera seu arquivo',async()=>{
 const {elements,picks,decisions,click}=await harness();
 const initialId=elements.databaseSelect.value;
 const context=await globalThis.SQCrazy.CryptoVault.create('frase secreta protegida');
 const cipher=await globalThis.SQCrazy.CryptoVault.seal(seed,context);
 const protectedFile=handle('BancoExemplo.sqc',cipher);
 picks.open=protectedFile;
 const opening=click('importDb');
 await wait(()=>elements.passwordDialog.open);
 elements.passwordInput.value='frase secreta protegida';
 await elements.passwordForm.fire('submit');await opening;
 const protectedId=elements.databaseSelect.value;
 elements.databaseSelect.value=initialId;await elements.databaseSelect.fire('change');
 await click('deleteDb');elements.confirmDeleteDb.checked=true;
 await elements.deleteDbForm.fire('submit');
 assert.equal(elements.passwordDialog.open,false);
 assert.ok(elements.databaseSelect.children.some(x=>x.value===protectedId));
 assert.ok(!elements.databaseSelect.children.some(x=>x.value===initialId));
 assert.deepEqual(protectedFile.bytes(),cipher);
 assert.match(elements.message.textContent,/removido da sessão/);
 assert.equal(decisions.messages.length,0);
});

test('troca exige salvar primeiro; cancelar mantém banco e aviso nativo de saída',async()=>{
 const {elements,picks,decisions,events,click}=await harness();
 const originalId=elements.databaseSelect.value;
 decisions.prompt.push('BancoExemplo');await click('newDb');
 const dirtyId=elements.databaseSelect.value;
 assert.notEqual(dirtyId,originalId);
 elements.sql.value='CREATE TABLE Controle (Id INTEGER PRIMARY KEY);';await click('execute');
 assert.equal(elements.saveWarning.hidden,false);
 assert.match(elements.storageStatus.textContent,/PENDENTES/);
 assert.ok(events.has('beforeunload'));
 let prevented=false;events.get('beforeunload')({preventDefault(){prevented=true;}});assert.equal(prevented,true);
 decisions.confirm.push(false);elements.databaseSelect.value=originalId;await elements.databaseSelect.fire('change');
 assert.equal(elements.databaseSelect.value,dirtyId);
 assert.match(elements.message.textContent,/cancelada/);
 picks.save=handle('BancoExemplo.sqlite',new Uint8Array());
 decisions.confirm.push(true);elements.databaseSelect.value=originalId;await elements.databaseSelect.fire('change');
 assert.equal(elements.databaseSelect.value,originalId);
 assert.equal(elements.saveWarning.hidden,true);
 assert.equal(events.has('beforeunload'),false);
 const restored=await ns.DatabaseEngine.create(init,wasm,picks.save.bytes());
 assert.ok(restored.inspect().some(x=>x.name==='Controle'));restored.db.close();
});

test('não troca banco se destino for cancelado e preserva alterações',async()=>{
 const {elements,picks,decisions,click}=await harness();
 const originalId=elements.databaseSelect.value;
 decisions.prompt.push('Teste');await click('newDb');
 const activeId=elements.databaseSelect.value;
 elements.sql.value='CREATE TABLE Dados (Id INTEGER);';await click('execute');
 picks.save=null;decisions.confirm.push(true);
 elements.databaseSelect.value=originalId;await elements.databaseSelect.fire('change');
 assert.equal(elements.databaseSelect.value,activeId);
 assert.equal(elements.saveWarning.hidden,false);
 assert.match(elements.message.textContent,/interrompida/);
});

test('falha de gravação impede troca e mantém indicador de erro e arquivo original',async()=>{
 const {elements,picks,decisions,click,events}=await harness();
 const originalId=elements.databaseSelect.value;
 const failing=handle('Falha.sqlite',seed);failing.createWritable=async()=>{throw Error('Disco indisponível');};
 picks.open=failing;await click('importDb');
 const activeId=elements.databaseSelect.value;
 elements.sql.value='CREATE TABLE Pendente (Id INTEGER);';await click('execute');
 await events.get("autosave")();
 assert.match(elements.storageStatus.textContent,/ERRO AO SALVAR/);
 decisions.confirm.push(false);elements.databaseSelect.value=originalId;await elements.databaseSelect.fire('change');
 assert.equal(elements.databaseSelect.value,activeId);assert.equal(elements.saveWarning.hidden,false);
 assert.deepEqual(failing.bytes(),new Uint8Array(seed));
});

test('cancelar novo destino não perde vínculo anterior nem grava bytes no arquivo original',async()=>{
 const {elements,picks,click}=await harness();
 const original=handle('Original.sqlite',seed);picks.open=original;await click('importDb');
 picks.save=null;await click('saveAsDb');
 assert.match(elements.storageStatus.textContent,/Salvo no arquivo/);
 assert.deepEqual(original.bytes(),new Uint8Array(seed));
 elements.sql.value='CREATE TABLE Destino (Id INTEGER);';await click('execute');
 assert.match(elements.message.textContent,/gravação pendente/);
 await click("saveDb");
 assert.match(elements.storageStatus.textContent,/Salvo no arquivo/);
});

test('visualização de senha é opcional e volta para máscara ao fechar',async()=>{
 const {elements,picks,click}=await harness();
 const context=await globalThis.SQCrazy.CryptoVault.create('frase secreta protegida');
 picks.open=handle('Teste.sqc',await globalThis.SQCrazy.CryptoVault.seal(seed,context));
 const opening=click('importDb');await wait(()=>elements.passwordDialog.open);
 elements.showPassword.checked=true;await elements.showPassword.fire('change');
 assert.equal(elements.passwordInput.type,'text');assert.equal(elements.passwordConfirm.type,'text');
 await click('passwordCancel');await opening;
 assert.equal(elements.passwordInput.type,'password');assert.equal(elements.passwordInput.value,'');
 assert.equal(elements.showPassword.checked,false);
});

test('confirmação de descarte é direcionada ao banco pendente, cancelar não remove',async()=>{
 const {elements,decisions,click}=await harness();
 decisions.prompt.push('Pendente');await click('newDb');
 const id=elements.databaseSelect.value;
 await click('deleteDb');elements.confirmDeleteDb.checked=true;decisions.confirm.push(false);
 await elements.deleteDbForm.fire('submit');
 assert.ok(elements.databaseSelect.children.some(x=>x.value===id));
 assert.equal(elements.deleteDbDialog.open,true);
 assert.match(decisions.messages.at(-1).text,/Pendente.sqlite/);
 decisions.confirm.push(true);await elements.deleteDbForm.fire('submit');
 assert.ok(!elements.databaseSelect.children.some(x=>x.value===id));assert.equal(elements.passwordDialog.open,false);
});

test('pagehide elimina catálogo, linhas exibidas e senha sem escrever armazenamento persistente',async()=>{
 const {elements,picks,events,click}=await harness();
 picks.open=handle('Dados.sqlite',seed);await click('importDb');
 assert.ok(elements.databaseSelect.children.length>1);
 events.get('pagehide')();
 assert.equal(elements.databaseSelect.children.length,0);
 assert.equal(elements.tableList.children.length,0);
 assert.equal(elements.results.children.length,0);
 assert.equal(elements.passwordInput.value,'');assert.equal(elements.sql.value,'');
 assert.equal(elements.dbName.textContent,'Sessão encerrada');
});

test('modal de confirmação centralizado: cancelar e escolher explícito sem criptografia',async()=>{
 const elements=Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>[x[1],node()]));
 const mock={SQCrazy:{},document:{getElementById:id=>elements[id]}};
 vm.createContext(mock);vm.runInContext(fs.readFileSync(path.join(__dirname,'../Modules/DatabaseManager/Interaction.js'),'utf8'),mock);
 const interaction=mock.SQCrazy.Interaction;
 const ask=interaction.confirm('Excluir somente este banco?',{title:'Excluir banco',danger:true});
 assert.equal(elements.actionDialog.open,true);assert.equal(elements.actionText.textContent,'Excluir somente este banco?');
 assert.equal(elements.actionOk.className,'danger-solid');
 await elements.actionCancel.fire('click');assert.equal(await ask,false);assert.equal(elements.actionDialog.open,false);
 const choose=interaction.chooseProtection();assert.equal(elements.actionAlt.hidden,false);
 await elements.actionAlt.fire('click');assert.equal(await choose,false);
 const cancel=interaction.chooseProtection();await elements.actionCancel.fire('click');assert.equal(await cancel,null);
});

test('novo destino não sobrescreve o arquivo atualmente vinculado',async()=>{
 const {elements,picks,click}=await harness();
 const original=handle('Original.sqlite',seed);picks.open=original;await click('importDb');
 picks.save=original;await click('saveAsDb');
 assert.deepEqual(original.bytes(),new Uint8Array(seed));
 assert.match(elements.message.textContent,/Novo destino deve ser diferente/);
 assert.match(elements.storageStatus.textContent,/Salvo no arquivo/);
});

test('contador acumula alterações do mesmo banco, ignora consultas/erros e zera só ao verificar sobrescrita',async()=>{
 const {elements,picks,decisions,events,click}=await harness();
 const target=handle('Teste.sqlite',seed);
 // Importar cópia: não concede acesso à gravação do original.
 elements.importFile.files=[{name:'Teste.sqlite',arrayBuffer:async()=>new Uint8Array(seed).buffer}];
 await elements.importFile.fire('change');
 assert.equal(elements.pendingCount.textContent,'0 alterações pendentes');
 for(let i=1;i<=10;i++){
   elements.sql.value="INSERT INTO Exemplo(Nome,Descricao) VALUES('Novo "+i+"','Teste');";
   await click('execute');
   assert.equal(elements.pendingCount.textContent,i+(i===1?' alteração pendente':' alterações pendentes'));
 }
 elements.sql.value='SELECT * FROM Exemplo LIMIT 1';await click('execute');
 elements.sql.value='INSERT INTO Inexistente VALUES(1)';await click('execute');
 assert.equal(elements.pendingCount.textContent,'10 alterações pendentes');
 assert.equal(elements.saveWarning.hidden,false);
 picks.save=target;decisions.confirm.push(true);await click('saveWarningBtn');
 assert.equal(elements.pendingCount.textContent,'0 alterações pendentes');
 assert.equal(elements.saveWarning.hidden,true);
 assert.equal(events.has('beforeunload'),false);
 assert.match(elements.linkedFile.textContent,/Teste.sqlite/);
 assert.ok(elements.lastSaved.textContent);
 const db=await ns.DatabaseEngine.create(init,wasm,target.bytes());
 assert.deepEqual(db.read('SELECT count(*) FROM Exemplo').values,[[25]]);db.db.close();
});

test('autosave tenta novamente sem clique, preserva todas as alterações e não grava outros bancos',async()=>{
 const {elements,picks,events,click}=await harness();
 const target=handle('Robo.sqlite',seed),writer=target.createWritable;
 let attempts=0;
 target.createWritable=async()=>{attempts++;throw Error('Disco temporariamente indisponível');};
 picks.open=target;await click('importDb');
 for(let i=0;i<3;i++){
   elements.sql.value="INSERT INTO Exemplo(Nome,Descricao) VALUES('Robô','Teste');";await click('execute');
 }
 assert.equal(elements.pendingCount.textContent,'3 alterações pendentes');
 assert.equal(attempts,0);assert.deepEqual(target.bytes(),new Uint8Array(seed));
 await events.get('autosave')();
 assert.equal(elements.pendingCount.textContent,'3 alterações pendentes');
 assert.equal(attempts,1);
 target.createWritable=writer;await events.get('autosave')();
 assert.equal(elements.pendingCount.textContent,'0 alterações pendentes');assert.equal(elements.saveWarning.hidden,true);
 assert.match(elements.message.textContent,/salvo automaticamente/);
 assert.equal(events.has('beforeunload'),false);
 const db=await ns.DatabaseEngine.create(init,wasm,target.bytes());
 assert.deepEqual(db.read('SELECT count(*) FROM Exemplo').values,[[18]]);db.db.close();
});

test('permissão revogada mantém contador e retries não pedem autorização sem interação',async()=>{
 const {elements,picks,events,click}=await harness();const target=handle('Permissoes.sqlite',seed);
 let permission='granted',requests=0;target.queryPermission=async()=>permission;target.requestPermission=async()=>{requests++;return permission;};
 picks.open=target;await click('importDb');assert.equal(requests,1);
 permission='denied';elements.sql.value='CREATE TABLE Pendente(Id INTEGER)';await click('execute');await events.get('autosave')();
 assert.equal(requests,1);assert.equal(elements.pendingCount.textContent,'1 alteração pendente');assert.equal(elements.saveWarning.hidden,false);
 permission='granted';await events.get('autosave')();assert.equal(elements.saveWarning.hidden,true);
});

test('sem seletor de arquivo, confirmação manual de download limpa banner e não anuncia vínculo inexistente',async()=>{
 const {elements,decisions,click,events}=await harness({filePicker:false});
 elements.sql.value='CREATE TABLE Dados(Id INTEGER);';await click('execute');
 decisions.confirm.push(false);await click('saveWarningBtn');
 assert.equal(elements.saveWarning.hidden,false);assert.equal(elements.confirmBackup.hidden,false);
 decisions.confirm.push(true);await click('confirmBackup');
 assert.equal(elements.saveWarning.hidden,true);
 assert.match(elements.storageStatus.textContent,/Backup confirmado manualmente/);
 assert.match(elements.linkedFile.textContent,/Sem arquivo vinculado/);
 assert.equal(events.has('beforeunload'),false);
});

test('retry preserva criptografia e verifica arquivo .sqc após recuperação do disco',async()=>{
 const {elements,picks,events,click,setPassword}=await harness();
 const key=await globalThis.SQCrazy.CryptoVault.create('segredo recuperacao 123');
 const target=handle('Robo.sqc',await globalThis.SQCrazy.CryptoVault.seal(seed,key));
 picks.open=target;const opening=click('importDb');await setPassword('segredo recuperacao 123');await opening;
 assert.deepEqual(Array.from(picks.openOptions.types[0].accept['application/octet-stream']),['.sq1','.sqc']);
 assert.match(elements.dbName.textContent,/Robo\.sq1$/);
 const writer=target.createWritable;target.createWritable=async()=>{throw Error('Disco ocupado');};
 elements.sql.value="INSERT INTO Exemplo(Nome,Descricao) VALUES('Sigiloso','Teste');";await click('execute');
 assert.equal(elements.pendingCount.textContent,'1 alteração pendente');
 target.createWritable=writer;await events.get('autosave')();
 assert.equal(elements.saveWarning.hidden,true);assert.ok(globalThis.SQCrazy.CryptoVault.encrypted(target.bytes()));
 const decoded=await globalThis.SQCrazy.CryptoVault.open(target.bytes(),'segredo recuperacao 123');
 const db=await ns.DatabaseEngine.create(init,wasm,decoded.bytes);
 assert.deepEqual(db.read("SELECT count(*) FROM Exemplo WHERE Nome='Sigiloso'").values,[[1]]);db.db.close();
});

test('retry não sobrescreve arquivo modificado externamente e preserva contador',async()=>{
 const {elements,picks,events,click}=await harness(),target=handle('Externo.sqlite',seed);
 picks.open=target;await click('importDb');
 const external=await ns.DatabaseEngine.create(init,wasm,seed);external.execute('CREATE TABLE Externo(X TEXT)');
 const externalBytes=external.export();external.db.close();
 const writer=await target.createWritable();await writer.write(externalBytes);await writer.close();
 elements.sql.value='CREATE TABLE Local(X TEXT)';await click('execute');await events.get('autosave')();
 assert.equal(elements.pendingCount.textContent,'1 alteração pendente');
 assert.deepEqual(target.bytes(),externalBytes);
 assert.match(elements.saveWarningText.textContent,/alterado externamente/);
});

test('arquivo .sqc legado abre com a mesma senha e Novo destino cria .sq1 sem alterar o original',async()=>{
 const {elements,picks,click,setPassword}=await harness();
 const password='senha longa de compatibilidade';
 const context=await globalThis.SQCrazy.CryptoVault.create(password);
 const original=await globalThis.SQCrazy.CryptoVault.seal(seed,context);
 const legacy=handle('Legado.sqc',original);
 picks.open=legacy;const opening=click('importDb');await setPassword(password);await opening;
 const target=handle('Legado.sq1',new Uint8Array());picks.save=target;
 await click('saveAsDb');
 assert.equal(picks.saveOptions.suggestedName,'Legado.sq1');
 assert.match(elements.linkedFile.textContent,/Legado\.sq1/);
 assert.deepEqual(legacy.bytes(),original);
 const decoded=await globalThis.SQCrazy.CryptoVault.open(target.bytes(),password);
 assert.deepEqual(decoded.bytes, new Uint8Array(seed));
});


test('instalação só é autorizada na sessão vazia e sem pendências',async()=>{
 const {elements,picks,click,updateSession}=await harness();
 assert.equal(updateSession.canInstall(),true);
 picks.open=handle('Banco.sqlite',seed);await click('importDb');
 assert.equal(updateSession.canInstall(),false);
 await click('endSession');assert.equal(updateSession.canInstall(),true);
 elements.sql.value='CREATE TABLE Teste(Id INTEGER)';await click('execute');
 assert.equal(updateSession.canInstall(),false);
});

test('gravação consolidada: troca de banco e encerramento forçam persistência sem esperar o ciclo',async()=>{
 const {elements,picks,click}=await harness();
 const initial=elements.databaseSelect.value,target=handle('Lote.sqlite',seed);
 picks.open=target;await click('importDb');const id=elements.databaseSelect.value;
 let writes=0;const writer=target.createWritable;target.createWritable=async()=>{writes++;return writer();};
 elements.sql.value='CREATE TABLE Lote(Id INTEGER)';await click('execute');
 assert.equal(writes,0);elements.databaseSelect.value=initial;await elements.databaseSelect.fire('change');assert.equal(writes,1);
 elements.databaseSelect.value=id;await elements.databaseSelect.fire('change');
 elements.sql.value='INSERT INTO Lote VALUES(5)';await click('execute');assert.equal(writes,1);
 await click('endSession');assert.equal(writes,2);
 const db=await ns.DatabaseEngine.create(init,wasm,target.bytes());assert.deepEqual(db.read('SELECT Id FROM Lote').values,[[5]]);db.db.close();
});
