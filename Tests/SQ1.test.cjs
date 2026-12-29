const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {DatabaseEngine}=require('../Shared/Database/DatabaseEngine.js');
const builder=require('../Modules/DatabaseManager/VisualEditor.js');
const formats=require('../Shared/DataFormats/DataFormats.js');
const BrowserStorage=require('../Shared/Database/BrowserStorage.js');
const ExcelJS=require('../Shared/DataFormats/vendor/exceljs.min.js');
const init=require('../Shared/Database/vendor/sql-wasm.js');
const wasm=fs.readFileSync(path.join(__dirname,'../Shared/Database/vendor/sql-wasm.wasm'));
const seed=fs.readFileSync(path.join(__dirname,'../SQ1.sqlite'));
const fixture=()=>DatabaseEngine.create(init,wasm,seed);
test('base de exemplo contém apenas uma tabela, três campos e 15 registros; paginação 10+5',async()=>{
 const e=await fixture();
 assert.deepEqual(e.inspect(),[{name:'Exemplo',type:'table'}]);
 const first=e.read('SELECT * FROM Exemplo ORDER BY Id LIMIT 10 OFFSET 0');
 const next=e.read('SELECT * FROM Exemplo ORDER BY Id LIMIT 10 OFFSET 10');
 assert.deepEqual(first.columns,['Id','Nome','Descricao']);assert.equal(first.values.length,10);assert.equal(next.values.length,5);assert.equal(next.values[0][0],11);
});
test('DDL e CRUD reais com identificadores e valores escapados',async()=>{
 const e=await fixture();
 e.execute(builder.createTable('Tabela "A"',[{name:'Id',type:'INTEGER',pk:true},{name:'Nome',type:'TEXT'}]));
 e.execute(builder.buildInsert('Tabela "A"',{Nome:"D'Água; DROP TABLE Exemplo"}));
 e.execute('ALTER TABLE "Tabela ""A""" ADD COLUMN Valor INTEGER; ALTER TABLE "Tabela ""A""" RENAME COLUMN Valor TO ValorNovo;');
 e.execute('UPDATE "Tabela ""A""" SET ValorNovo=15 WHERE '+builder.whereKey([{name:'Id',pk:1}],{Id:1}));
 assert.deepEqual(e.read('SELECT ValorNovo FROM "Tabela ""A"""').values,[[15]]);
 e.execute('DELETE FROM "Tabela ""A""" WHERE Id=1;');
 assert.equal(e.read('SELECT count(*) FROM "Tabela ""A"""').values[0][0],0);
 assert.equal(e.read('SELECT count(*) FROM Exemplo').values[0][0],15);
});
test('falhas atomicas e criação de banco vazio; exportação física SQLite',async()=>{
 const e=await fixture();
 assert.throws(()=>e.execute('CREATE TABLE Erro(x); SELECT * FROM NOT_EXISTS;'));
 assert.ok(!e.inspect().some(x=>x.name==='Erro'));
 assert.throws(()=>e.execute('BEGIN; CREATE TABLE Erro(x);'));
 const empty=e.replace(null);assert.ok(empty.length>100);assert.deepEqual(e.inspect(),[]);e.replace(seed);
 assert.equal(e.inspect()[0].name,'Exemplo');
});
test('bancos independentes e catálogo em memória quando armazenamento indisponível',async()=>{
 const s=new BrowserStorage();s.key='a';await s.save(new Uint8Array([1,2]));
 s.key='b';await s.save(new Uint8Array([3]));assert.deepEqual(await s.load(),new Uint8Array([3]));
 s.key='a';assert.deepEqual(await s.load(),new Uint8Array([1,2]));
 await s.saveCatalog({active:'a',databases:[{id:'a',name:'A'},{id:'b',name:'B'}]});
 assert.equal((await s.loadCatalog()).databases.length,2);
});
test('CSV e TXT com aspas, UTF-8, delimitadores e quebra de linha',()=>{
 const data={columns:['Nome','Valor'],values:[['Olá; mundo','linha 1\nlinha 2'],['A "B"','001']]};
 assert.deepEqual(formats.parseDelimited(formats.exportDelimited(data,';')),data);
 assert.deepEqual(formats.parseDelimited(formats.exportDelimited(data,'\t'),'\t'),data);
 assert.ok(formats.exportDelimited({columns:['x'],values:[['=1+1']]},';').includes("'=1+1"));
});
test('JSON com número, NULL, BLOB e cabeçalhos duplicados preservados por aliases',()=>{
 const data={columns:['Id','Nome','Blob'],values:[[1,null,new Uint8Array([0,255])]]};
 assert.deepEqual(formats.parseJSON(formats.exportJSON(data)),data);
 assert.deepEqual(JSON.parse(formats.exportJSON({columns:['x','x'],values:[[1,2]]})),[{x:1,x_2:2}]);
});
test('Excel XLSX verdadeiro: exporta e reimporta primeira aba',async()=>{
 const data={columns:['Id','Nome','Valor'],values:[[1,'Maçã',12.5],[2,'São Paulo',null]]};
 const bytes=await formats.exportExcel(data,ExcelJS);
 assert.equal(Buffer.from(bytes).subarray(0,2).toString(),'PK');
 const read=await formats.parseExcel(bytes,ExcelJS);
 assert.deepEqual(read,data);
});
test('importação cria e acrescenta linhas em tabela existente',async()=>{
 const e=await fixture(),data=formats.parseJSON('[{"Nome":"A","Quantidade":2},{"Nome":"B","Quantidade":3}]');
 e.execute(formats.importSQL(data,'Importacao'));
 assert.deepEqual(e.read('SELECT Nome,Quantidade FROM Importacao ORDER BY Id').values,[['A',2],['B',3]]);
 e.execute(formats.importSQL({columns:['Nome','Quantidade'],values:[["D'Água",4]]},'Importacao',{existing:true}));
 assert.deepEqual(e.read('SELECT Nome,Quantidade FROM Importacao ORDER BY Id').values,[['A',2],['B',3],["D'Água",4]]);
 assert.throws(()=>formats.parseDelimited('A;A\nx;y',';'));
});

const operations=require('../Modules/DatabaseManager/TableOperations.js');
const metadata=(e,table)=>{const r=e.read('PRAGMA table_xinfo('+builder.identifier(table)+');');return r.values.map(row=>Object.fromEntries(r.columns.map((c,i)=>[c,row[i]])));};
test('clonar preserva NULL e BLOB, recalcula coluna gerada e cria novo ID',async()=>{
 const e=await fixture();
 e.execute("CREATE TABLE CloneTest(Id INTEGER PRIMARY KEY,Nome TEXT UNIQUE,Valor INTEGER,Payload BLOB,Nota TEXT,Duplo INTEGER GENERATED ALWAYS AS (Valor*2) VIRTUAL); INSERT INTO CloneTest(Nome,Valor,Payload,Nota) VALUES ('Original',3,X'00FF',NULL);");
 const cols=metadata(e,'CloneTest'),key=operations.autoKey(e,'CloneTest',cols);
 assert.equal(key,'Id');
 const r=e.read('SELECT * FROM CloneTest'),row=Object.fromEntries(r.columns.map((c,i)=>[c,r.values[0][i]]));
 assert.throws(()=>e.execute(operations.cloneStatement('CloneTest',cols,row,{},key)),/UNIQUE/);
 e.execute(operations.cloneStatement('CloneTest',cols,row,{Nome:'Cópia',Valor:5},key));
 assert.deepEqual(e.read('SELECT Id,Nome,Valor,hex(Payload),Nota,Duplo FROM CloneTest ORDER BY Id').values,[[1,'Original',3,'00FF',null,6],[2,'Cópia',5,'00FF',null,10]]);
});
test('chave textual ou INTEGER WITHOUT ROWID requer novo valor explícito',async()=>{
 const e=await fixture();
 e.execute("CREATE TABLE Manual(Id TEXT PRIMARY KEY,Nome TEXT); INSERT INTO Manual VALUES('A','x'); CREATE TABLE WithoutRow(Id INTEGER PRIMARY KEY,Nome TEXT) WITHOUT ROWID;");
 const cols=metadata(e,'Manual'),key=operations.autoKey(e,'Manual',cols);
 assert.equal(key,null);
 assert.equal(operations.autoKey(e,'WithoutRow',metadata(e,'WithoutRow')),null);
 assert.throws(()=>operations.cloneStatement('Manual',cols,{Id:'A',Nome:'x'},{},key));
 e.execute(operations.cloneStatement('Manual',cols,{Id:'A',Nome:'x'},{Id:'B'},key));
 assert.deepEqual(e.read('SELECT * FROM Manual ORDER BY Id').values,[['A','x'],['B','x']]);
});
test('filtro SQLite escapa curingas, usa condições e combina com cursor',async()=>{
 const e=await fixture(),cols=metadata(e,'Exemplo');
 const f=operations.buildFilter(cols,'Id','gt','10');
 assert.deepEqual(e.read(operations.buildPageQuery('Exemplo',f,' ORDER BY Id',0,'Id',null)).values.map(r=>r[0]),[11,12,13,14,15]);
 e.execute("INSERT INTO Exemplo(Nome,Descricao) VALUES('100%','x'),('100X','x'),('100_','x');");
 const literalFilter=operations.buildFilter(cols,'Nome','contains','100%');
 assert.deepEqual(e.read('SELECT Nome FROM Exemplo WHERE '+literalFilter).values,[['100%']]);
 assert.throws(()=>operations.buildFilter(cols,'Id','equals','ABC'));
});
test('exclusão de coluna lista índices e exige confirmação antes de cascata',async()=>{
 const e=await fixture();
 e.execute('CREATE TABLE T(Id INTEGER PRIMARY KEY, Nome TEXT, Extra TEXT); CREATE INDEX IX_Extra ON T(Extra); INSERT INTO T VALUES(1,\'A\',\'B\');');
 const d=operations.inspectDependencies(e,'T','Extra');
 assert.deepEqual(d.indexes.map(x=>x.name),['IX_Extra']);assert.equal(d.blockers.length,0);
 assert.throws(()=>operations.dropColumnSQL('T','Extra',d,false));
 const sql=operations.dropColumnSQL('T','Extra',d,true);assert.match(sql,/DROP INDEX/);
 e.execute(sql);assert.deepEqual(e.read('SELECT * FROM T').values,[[1,'A']]);
});
test('PK, FK e view são identificadas e bloqueiam remoção automática',async()=>{
 const e=await fixture();
 e.execute('CREATE TABLE Parent(Id INTEGER PRIMARY KEY, Nome TEXT); CREATE TABLE Child(Id INTEGER PRIMARY KEY, ParentId INTEGER REFERENCES Parent(Id)); CREATE VIEW ParentView AS SELECT Nome FROM Parent;');
 const d=operations.inspectDependencies(e,'Parent','Id');
 assert.ok(d.blockers.some(x=>x.includes('Chave primária')));
 assert.ok(d.blockers.some(x=>x.includes('FK de entrada')));
 assert.ok(d.warnings.some(x=>x.includes('ParentView')));
 assert.throws(()=>operations.dropColumnSQL('Parent','Id',d,true));
 assert.ok(operations.inspectDependencies(e,'Child','ParentId').blockers.some(x=>x.includes('FK de saída')));
 assert.ok(operations.inspectDependencies(e,'Parent','Nome').blockers.some(x=>x.includes('ParentView')));
});
test('lote de remoção de índice e coluna é atômico quando CHECK impede alteração',async()=>{
 const e=await fixture();
 e.execute('CREATE TABLE T(Id INTEGER PRIMARY KEY, Valor INTEGER CHECK(Valor>0), Outro INTEGER CHECK(Outro>Valor)); CREATE INDEX IX_T ON T(Valor);');
 const d=operations.inspectDependencies(e,'T','Valor');
 const sql=operations.dropColumnSQL('T','Valor',d,true);
 assert.throws(()=>e.execute(sql));
 assert.equal(e.read("SELECT count(*) FROM sqlite_schema WHERE name='IX_T'").values[0][0],1);
 assert.ok(metadata(e,'T').some(c=>c.name==='Valor'));
});
test('um milhão de linhas: consulta inicial e próxima página retornam só 10 linhas',async()=>{
 const e=await fixture();
 e.execute('CREATE TABLE Grande(Id INTEGER PRIMARY KEY); WITH RECURSIVE n(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM n WHERE x<1000000) INSERT INTO Grande SELECT x FROM n;');
 assert.equal(e.read('SELECT count(*) FROM Grande').values[0][0],1000000);
 const first=e.read(operations.buildPageQuery('Grande','',' ORDER BY Id',0,'Id',null));
 const next=e.read(operations.buildPageQuery('Grande','',' ORDER BY Id',10,'Id',10));
 assert.deepEqual(first.values.map(r=>r[0]),[1,2,3,4,5,6,7,8,9,10]);
 assert.deepEqual(next.values.map(r=>r[0]),[11,12,13,14,15,16,17,18,19,20]);
 const last=e.read(operations.buildPageQuery('Grande','',' ORDER BY Id',999990,'Id',999990));
 assert.equal(last.values.length,10);assert.equal(last.values.at(-1)[0],1000000);
});
