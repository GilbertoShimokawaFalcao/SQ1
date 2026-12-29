const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const core=require('../Modules/Updater/UpdateCore.js');
const sha='a'.repeat(40),encode=s=>new TextEncoder().encode(s), hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const scriptPath=core.VERSION;
function fixture(version,html='<!doctype html>',extra={}){
 const data={'index.html':encode(html),[scriptPath]:encode(core.versionSource(version)),'Modules/Updater/UpdateCore.js':encode('core'),...extra};
 const manifest={schema:1,product:'SQ1',repository:core.REPO,channel:'main',version,notes:'Novidade',files:Object.entries(data).map(([path,b])=>({path,size:b.length,sha256:hash(b)}))};
 data[core.MANIFEST]=encode(JSON.stringify(manifest));
 return {manifest,data};
}
function network(remote,{noManifest=false,corrupt=false,offline=false}={}){
 const calls=[];const fetcher=async(url,opts)=>{
  calls.push([url,opts]);if(offline)throw Error('offline');
  if(url.includes('api.github.com'))return new Response(JSON.stringify({ref:'refs/heads/main',object:{type:'commit',sha}}));
  assert.ok(url.includes('/'+sha+'/'),'must fetch immutable commit');
  const p=url.split('/'+sha+'/')[1];
  if(noManifest&&p===core.MANIFEST)return new Response('',{status:404});
  if(corrupt&&p==='index.html')return new Response('corrupt');
  return remote.data[p]?new Response(remote.data[p]):new Response('',{status:404});
 };
 return {fetcher,calls};
}
function disk(initial,failOn){
 const map=new Map(Object.entries(initial).map(([p,b])=>[p,b.slice()])),writes=[];
 const absent=()=>Object.assign(Error('not found'),{name:'NotFoundError'});
 const dirs=new Set(['']);for(const p of map.keys()){let a=p.split('/');a.pop();while(a.length){dirs.add(a.join('/')+'/');a.pop();}}
 const dir=prefix=>({
  async getDirectoryHandle(name,{create=false}={}){const pt=prefix+name+'/';if(!dirs.has(pt)&&!create)throw absent();dirs.add(pt);return dir(pt);},
  async getFileHandle(name,{create=false}={}){const pt=prefix+name;if(!map.has(pt)&&!create)throw absent();if(!map.has(pt))map.set(pt,new Uint8Array());return {
   async getFile(){if(!map.has(pt))throw absent();return new Blob([map.get(pt)]);},
   async createWritable(){let buffer;return {async write(b){if(pt===failOn)throw Error('disco ocupado');buffer=b.slice();},async close(){map.set(pt,buffer);writes.push(pt);},async abort(){}};}
  };},
  async removeEntry(name){map.delete(prefix+name);}
 });
 return {handle:dir(''),map,writes};
}
const local=fixture('1.0.1'),remote=fixture('1.0.2','<!doctype html><title>Novo</title>');
async function update(){return core.check('1.0.1',network(remote).fetcher);}
test('semver numérico e rejeição de versões inválidas',()=>{
 assert.equal(core.compare('1.10.0','1.9.9'),1);assert.equal(core.compare('1.0.1','1.0.1'),0);assert.equal(core.compare('1.0.0','1.0.1'),-1);
 assert.throws(()=>core.compare('1.0.0-beta','1.0.0'));
});
test('consulta main, fixa SHA, oferece somente versão superior sem credenciais',async()=>{
 const n=network(remote),r=await core.check('1.0.1',n.fetcher);
 assert.equal(r.status,'available');assert.equal(r.manifest.version,'1.0.2');assert.match(r.zip,new RegExp(sha));
 assert.ok(n.calls[0][0].endsWith('/git/ref/heads/main'));assert.equal(n.calls[0][1].credentials,'omit');
 assert.equal((await core.check('1.0.2',network(remote).fetcher)).status,'current');
 assert.equal((await core.check('1.0.3',network(remote).fetcher)).status,'current');
});
test('main sem manifesto e falha de rede não inventam atualização',async()=>{
 assert.equal((await core.check('1.0.1',network(remote,{noManifest:true}).fetcher)).status,'unpublished');
 await assert.rejects(core.check('1.0.1',network(remote,{offline:true}).fetcher),/offline/);
});
test('manifestações perigosas e caminhos de banco são recusados',()=>{
 for(const p of ['../index.html','Shared/../index.html','Shared/foo.sqlite','Shared/foo.sq1','Shared/x\\a.js','Shared/.git/a.js','Shared/CON.js','/index.html','Shared/Novo.db']){
  assert.equal(core.allowed(p),false,p);
  assert.throws(()=>core.validate({...remote.manifest,files:[...remote.manifest.files,{path:p,size:1,sha256:'a'.repeat(64)}]}));
 }
 assert.throws(()=>core.validate({...remote.manifest,repository:'outro/repo'}));
 assert.throws(()=>core.validate({...remote.manifest,files:[...remote.manifest.files,remote.manifest.files[0]]}));
});
test('instala somente arquivos modificados e preserva banco físico e código não relacionado',async()=>{
 const d=disk({...local.data,'MeusDados.sq1':encode('secret'),'Shared/usuario.sqlite':encode('dados'),'README.md':encode('pessoal')});
 const r=await core.install(d.handle,'1.0.1',await update(),{fetcher:network(remote).fetcher});
 assert.equal(r.version,'1.0.2');assert.equal(r.changed,2);
 assert.deepEqual(d.writes,['index.html',scriptPath,core.MANIFEST]);
 assert.deepEqual(d.map.get('MeusDados.sq1'),encode('secret'));
 assert.deepEqual(d.map.get('Shared/usuario.sqlite'),encode('dados'));assert.deepEqual(d.map.get('README.md'),encode('pessoal'));
 assert.deepEqual(d.map.get(core.MANIFEST),remote.data[core.MANIFEST]);
});
test('hash incorreto interrompe antes de qualquer escrita',async()=>{
 const d=disk(local.data);await assert.rejects(core.install(d.handle,'1.0.1',await update(),{fetcher:network(remote,{corrupt:true}).fetcher}),/Integridade/);assert.equal(d.writes.length,0);
});
test('pasta errada, arquivo modificado localmente ou versão divergente não são sobrescritos',async()=>{
 for(const [data,expected] of [[{},/Selecione/],[{...local.data,'index.html':encode('custom')},/modificado/],[remote.data,/não corresponde/]]){
  const d=disk(data);await assert.rejects(core.install(d.handle,'1.0.1',await update(),{fetcher:network(remote).fetcher}),expected);assert.equal(d.writes.length,0);
 }
});
test('erro de gravação restaura os arquivos já escritos',async()=>{
 const d=disk(local.data,scriptPath);await assert.rejects(core.install(d.handle,'1.0.1',await update(),{fetcher:network(remote).fetcher}),/preservados/);
 for(const [p,b] of Object.entries(local.data))assert.deepEqual(d.map.get(p),b);
});
test('novo arquivo só é criado se não existir; arquivos removidos pedem ZIP',async()=>{
 const x=fixture('1.0.2','novo',{'Modules/New/Feature.js':encode('novo')});
 const n=network(x),r=await core.check('1.0.1',n.fetcher);
 const d=disk({...local.data,'Modules/New/Feature.js':encode('meu arquivo')});
 await assert.rejects(core.install(d.handle,'1.0.1',r,{fetcher:n.fetcher}),/não pertencente/);assert.equal(d.writes.length,0);
 const before=fixture('1.0.1','antigo',{'Modules/New/Old.js':encode('old')});const d2=disk(before.data);
 await assert.rejects(core.install(d2.handle,'1.0.1',r,{fetcher:n.fetcher}),/remove arquivos/);
 const d3=disk(local.data);await core.install(d3.handle,'1.0.1',r,{fetcher:n.fetcher});assert.deepEqual(d3.map.get('Modules/New/Feature.js'),encode('novo'));
});
test('manifesto gerado corresponde byte a byte à distribuição local',()=>{
 const root=path.join(__dirname,'..'),m=core.validate(require('../update-manifest.json'));
 for(const f of m.files){const b=fs.readFileSync(path.join(root,f.path));assert.equal(b.length,f.size,f.path);assert.equal(hash(b),f.sha256,f.path);}
 assert.equal(fs.readFileSync(path.join(root,core.VERSION),'utf8'),core.versionSource(m.version));
});
function ui(result,{session=true}={}){
 const nodes={},make=()=>({textContent:'',open:false,hidden:false,disabled:false,handlers:{},addEventListener(k,fn){this.handlers[k]=fn;},showModal(){this.open=true;},close(){this.open=false;}});let task,opened,installed=0;
 const el=id=>nodes[id]??=make(),root={SQ1_VERSION:'1.0.1',SQ1UpdateCore:{check:async()=>{if(result instanceof Error)throw result;return result;},install:async()=>{installed++;return {version:'1.0.2'};}},SQCrazy:{UpdateSession:{canPrompt:()=>true,canInstall:()=>session}},crypto:globalThis.crypto,showDirectoryPicker:async()=>({}),open:url=>{opened=url;},addEventListener(){},removeEventListener(){},location:{reload(){}}};
 root.globalThis=root;root.document={getElementById:el,querySelectorAll:()=>[]};root.setTimeout=fn=>{task=fn;};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../Modules/Updater/AutoUpdater.js'),'utf8'),root);
 return {el,run:async()=>{task();await new Promise(r=>setImmediate(r));},click:async id=>{await el(id).handlers.click();await new Promise(r=>setImmediate(r));},get opened(){return opened;},get installed(){return installed;}};
}
test('startup offline ou versão atual é silencioso; botão manual mostra resultado',async()=>{
 for(const result of [new Error('Offline'),{status:'current'}]){
   const u=ui(result);await u.run();assert.equal(u.el('updateDialog').open,false);await u.click('checkUpdates');assert.equal(u.el('updateDialog').open,true);
 }
});
test('startup com nova versão mostra modal; download só após clique; sessão aberta impede instalação',async()=>{
 const r=await update(),u=ui(r,{session:false});await u.run();assert.equal(u.el('updateDialog').open,true);assert.equal(u.el('updateRemote').textContent,'1.0.2');assert.equal(u.opened,undefined);
 await u.click('updateInstall');assert.equal(u.installed,0);assert.match(u.el('updateStatus').textContent,/Encerre|Encerrar/);
 await u.click('updateDownload');assert.equal(u.opened,r.zip);
 await u.click('updateClose');assert.equal(u.el('updateDialog').open,false);
});
