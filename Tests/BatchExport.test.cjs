const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const {DatabaseEngine}=require('../Shared/Database/DatabaseEngine.js');
const formats=require('../Shared/DataFormats/DataFormats.js');
const batch=require('../Modules/DataTransfer/BatchExport.js');
const ExcelJS=require('../Shared/DataFormats/vendor/exceljs.min.js');
globalThis.ExcelJS=ExcelJS;
const init=require('../Shared/Database/vendor/sql-wasm.js');
const wasm=fs.readFileSync(require.resolve('../Shared/Database/vendor/sql-wasm.wasm'));
const fixture=()=>DatabaseEngine.create(init,wasm);
const objects=[{name:'CustosFixos',type:'table'},{name:'custosVariaveis',type:'table'},{name:'Custos_2027',type:'table'},{name:'Clientes',type:'table'},{name:'CustosView',type:'view'},{name:'sqlite_sequence',type:'table'}];
test('seleção atual, todas, prefixo literal, case-insensitive e ausência de correspondência',()=>{
 assert.deepEqual(batch.selectTables(objects,'current','CustosView'),['CustosView']);
 assert.deepEqual(batch.selectTables(objects,'all'),['CustosFixos','custosVariaveis','Custos_2027','Clientes']);
 assert.deepEqual(batch.selectTables(objects,'prefix',null,' CUSTOS '),['CustosFixos','custosVariaveis','Custos_2027']);
 assert.deepEqual(batch.selectTables(objects,'prefix',null,'Custos_'),['Custos_2027']);
 for(const p of ['', ' ', '%', 'Nope'])assert.deepEqual(batch.selectTables(objects,'prefix',null,p),[]);
 assert.deepEqual(batch.selectTables(objects,'current','missing'),[]);
});
test('nomes portáteis, deduplicação, prefixo reservado e aspas',()=>{
 const names=batch.filenames(['a/b','a:b','A_B','CON','..','NUL.txt','São Paulo','a'.repeat(300)],'csv');
 assert.deepEqual(names.slice(0,7),['a_b.csv','a_b (2).csv','A_B (3).csv','_CON.csv','dados.csv','_NUL.txt.csv','São Paulo.csv']);
 assert.ok(names[7].length<80);assert.equal(new Set(names.map(n=>n.toLowerCase())).size,names.length);
 assert.throws(()=>batch.filenames(['x'],'exe'));
});
test('ZIP offline válido, nomes UTF-8 e dados binários, inclusive arquivo vazio',async()=>{
 const zip=new batch.ZipWriter();zip.add('São Paulo.csv','nome;valor\r\nA;20');zip.add('vazio.json','');zip.add('dados.xlsx',Uint8Array.from([0,255,42]));
 const blob=zip.finish(),buf=Buffer.from(await blob.arrayBuffer());
 assert.equal(blob.type,'application/zip');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sq1-export-'));
 try{
  fs.writeFileSync(path.join(dir,'test.zip'),buf);
  // Python standard-library ZIP reader independently verifies central directory and CRC.
  const script="import zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; assert z.namelist()==['São Paulo.csv','vazio.json','dados.xlsx']; assert z.read('São Paulo.csv')==b'nome;valor\\r\\nA;20'; assert z.read('vazio.json')==b''; assert z.read('dados.xlsx')==bytes([0,255,42])";
  const python=cp.spawnSync('python3',['-c',script,path.join(dir,'test.zip')]);
  if(!python.error)assert.equal(python.status,0,python.stderr?.toString());
  else {
   // Windows or minimal Node environments may not have Python; check ZIP records directly.
   const end=buf.length-22,central=buf.readUInt32LE(end+16);
   assert.equal(buf.readUInt32LE(end),0x06054b50);assert.equal(buf.readUInt16LE(end+10),3);
   let pos=central;
   for(const [name,expected] of [['São Paulo.csv',Buffer.from('nome;valor\r\nA;20')],['vazio.json',Buffer.alloc(0)],['dados.xlsx',Buffer.from([0,255,42])]]){
    assert.equal(buf.readUInt32LE(pos),0x02014b50);
    const len=buf.readUInt16LE(pos+28),offset=buf.readUInt32LE(pos+42);
    assert.equal(buf.subarray(pos+46,pos+46+len).toString(),name);
    assert.equal(buf.readUInt32LE(offset),0x04034b50);
    const start=offset+30+buf.readUInt16LE(offset+26);
    assert.deepEqual(buf.subarray(start,start+buf.readUInt32LE(pos+24)),expected);
    let crc=0xffffffff;for(const b of expected){crc^=b;for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
    assert.equal(buf.readUInt32LE(pos+16),(crc^0xffffffff)>>>0);
    pos+=46+len;
   }
  }
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('SQLite real: todos os registros, tabela vazia e quatro formatos preservam o banco',async()=>{
 const e=await fixture();
 e.execute('CREATE TABLE Custos(Id INTEGER PRIMARY KEY, Nome TEXT, Valor REAL); CREATE TABLE "Custos ""2027""" (Id INTEGER);');
 for(let i=1;i<=25;i++)e.execute('INSERT INTO Custos VALUES('+i+",'Nome',"+i+'.5)');
 const before=e.export(),names=batch.selectTables(e.inspect(),'prefix',null,'custos');
 assert.equal(names.length,2);
 for(const name of names){
  const result=e.read('SELECT * FROM '+globalThis.SQCrazy.quoteIdentifier(name));
  for(const fmt of ['csv','txt','json','xlsx']){
   const {data}=await batch.encode(result,fmt,';');
   if(fmt==='json')assert.equal(JSON.parse(data).length,result.values.length);
   if(fmt==='csv'||fmt==='txt')assert.equal(data.split('\r\n').length,result.values.length+2);
   if(fmt==='xlsx'){const book=new ExcelJS.Workbook();await book.xlsx.load(data);assert.equal(book.worksheets[0].rowCount,result.values.length+1);}
  }
 }
 assert.deepEqual(e.export(),before);e.db.close();
});
const missing=()=>Object.assign(Error('ausente'),{name:'NotFoundError'});
function mockFolder(name){
 const folders=new Map(),files=new Map();
 return {name,folders,files,async getDirectoryHandle(n,opts){if(!folders.has(n)){if(!opts?.create)throw missing();folders.set(n,mockFolder(n));}return folders.get(n);},
 async getFileHandle(n,opts){if(!files.has(n)&&!opts?.create)throw missing();
 return {async createWritable(){let staged;return {async write(d){staged=d;},async close(){files.set(n,staged);},async abort(){staged=null;}};}};}};
}
test('subpasta exclusiva, gravação física simulada e não sobrescrita',async()=>{
 const root=mockFolder('pasta');const first=await batch.newFolder(root,'lote'),second=await batch.newFolder(root,'lote');
 assert.equal(first.name,'lote');assert.equal(second.name,'lote_2');
 await batch.writeFile(first,'dados.csv','original');
 await assert.rejects(()=>batch.writeFile(first,'dados.csv','substituir'),/Já existe/);
 assert.equal(first.files.get('dados.csv'),'original');assert.equal(second.files.size,0);
});
function element(tag){
 const e={tagName:tag,children:[],value:'',textContent:'',disabled:false,hidden:false,append(...xs){for(const x of xs){x.parentElement=this;this.children.push(x);if(this.tagName==='select'&&this.children.length===1)this.value=x.value;}},setAttribute(){},addEventListener(){},remove(){},click(){}};return e;
}
test('modal integra prefixo, ZIP, pasta, confirmação de proteção e cancelamento',async()=>{
 const previous={document:globalThis.document,showDirectoryPicker:globalThis.showDirectoryPicker,Interaction:globalThis.SQCrazy.Interaction,create:URL.createObjectURL,revoke:URL.revokeObjectURL,setTimeout:globalThis.setTimeout};
 const nodes={},downloads=[],root=mockFolder('Destino');
 const e=await fixture();e.execute('CREATE TABLE CustosFixos(Id INTEGER); INSERT INTO CustosFixos VALUES(1); CREATE TABLE CustosVariaveis(Id INTEGER); INSERT INTO CustosVariaveis VALUES(2); CREATE TABLE Produtos(Id INTEGER);');
 let protectedDb=false,confirm=true,pickCancelled=false,confirmations=0,lastMessage='';
 globalThis.document={getElementById:id=>nodes[id]??=element(id),createElement:element,body:element('body')};
 globalThis.showDirectoryPicker=async()=>{if(pickCancelled)throw Object.assign(Error('cancel'),{name:'AbortError'});return root;};
 globalThis.SQCrazy.Interaction={confirm:async()=>{confirmations++;return confirm;}};
 URL.createObjectURL=blob=>{downloads.push(blob);return 'blob:mock';};URL.revokeObjectURL=()=>{};
 globalThis.setTimeout=(fn,ms)=>previous.setTimeout(fn,ms===3000?0:ms);
 require('../Modules/DataTransfer/DataTransfer.js');
 const visual={table:'CustosFixos',fields:element('div'),open(title,submit){this.fields=element('div');this.submit=submit;}};
 const transfer=new globalThis.SQCrazy.DataTransfer({engine:()=>e,results:()=>[],isProtected:()=>protectedDb,message:m=>lastMessage=m},visual);
 const input=title=>visual.fields.children.find(n=>n.tagName==='label'&&n.textContent===title).children[0];
 try{
  transfer.exportTables();
  const scope=input('Conjunto de dados'),prefix=input('Prefixo do nome (ignora maiúsculas e minúsculas)'),format=input('Formato de cada tabela'),dest=input('Destino');
  scope.value='prefix';scope.onchange();prefix.value='custos';prefix.oninput();format.value='csv';format.onchange();
  assert.match(visual.fields.children.find(n=>n.textContent.startsWith('2 tabela')).textContent,/CustosFixos/);
  protectedDb=true;confirm=false;
  await assert.rejects(()=>visual.submit(),/cancelada/);assert.equal(downloads.length,0);
  confirm=true;await visual.submit();assert.equal(downloads.length,1);assert.equal(downloads[0].type,'application/zip');
  assert.match(lastMessage,/2 tabela\(s\) · 2 registro/);
  dest.value='folder';pickCancelled=true;await assert.rejects(()=>visual.submit(),/cancelada/);assert.equal(root.folders.size,0);
  pickCancelled=false;await visual.submit();
  const sub=[...root.folders.values()][0];assert.deepEqual([...sub.files.keys()],['CustosFixos.csv','CustosVariaveis.csv']);
  assert.equal(confirmations,4);assert.equal(nodes.closeDialog.disabled,false);
  prefix.value='NOT_FOUND';await assert.rejects(()=>visual.submit(),/Nenhuma tabela/);
 }finally{e.db.close();globalThis.document=previous.document;globalThis.showDirectoryPicker=previous.showDirectoryPicker;globalThis.SQCrazy.Interaction=previous.Interaction;URL.createObjectURL=previous.create;URL.revokeObjectURL=previous.revoke;globalThis.setTimeout=previous.setTimeout;}
});
