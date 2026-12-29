const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {DatabaseEngine}=require('../Shared/Database/DatabaseEngine.js');
require('../Modules/DatabaseManager/VisualEditor.js');
require('../Modules/DatabaseManager/TableOperations.js');
const schema=require('../Modules/DatabaseManager/SchemaRelations.js');
const init=require('../Shared/Database/vendor/sql-wasm.js');
const wasm=fs.readFileSync(require.resolve('../Shared/Database/vendor/sql-wasm.wasm'));
const fixture=()=>DatabaseEngine.create(init,wasm);
test('PK, UNIQUE, FK composta, verificação e preservação dos dados e índices',async()=>{
 const e=await fixture();
 e.execute("CREATE TABLE Pai(A TEXT,B INTEGER,PRIMARY KEY(A,B)); INSERT INTO Pai VALUES('a',1); CREATE TABLE Filho(Id INTEGER PRIMARY KEY AUTOINCREMENT, A TEXT,B INTEGER,Nome TEXT DEFAULT 'n'); CREATE INDEX ix_fil ON Filho(Nome); INSERT INTO Filho(A,B) VALUES('a',1); INSERT INTO Filho(A,B) VALUES('a',1); DELETE FROM Filho WHERE Id=2;");
 e.execute(schema.migrate(e,'Filho',{kind:'foreign',columns:['A','B'],parent:'Pai',references:['A','B'],onDelete:'CASCADE',onUpdate:'CASCADE'}));
 assert.equal(schema.metadata(e,'Filho').foreign.length,2);
 assert.deepEqual(e.read('SELECT * FROM Filho').values,[[1,'a',1,'n']]);
 assert.equal(e.read("SELECT count(*) FROM sqlite_schema WHERE name='ix_fil'").values[0][0],1);
 assert.throws(()=>e.execute("INSERT INTO Filho(A,B) VALUES('b',1)"),/FOREIGN KEY/);
 e.execute("INSERT INTO Filho(A,B) VALUES('a',1)");
 assert.deepEqual(e.read('SELECT Id FROM Filho ORDER BY Id').values,[[1],[3]]);
 e.execute("ALTER TABLE Pai RENAME TO NovoPai; ALTER TABLE Filho RENAME COLUMN A TO Chave;");
 assert.equal(schema.metadata(e,'Filho').foreign.find(f=>f.from==='Chave').table,'NovoPai');
 e.execute("DELETE FROM NovoPai");assert.equal(e.read('SELECT count(*) FROM Filho').values[0][0],0);
});
test('PK composta preserva rowid e exige valor não nulo; UNIQUE rejeita duplicatas',async()=>{
 const e=await fixture();
 e.execute("CREATE TABLE Dados(A TEXT,B TEXT,C TEXT); INSERT INTO Dados(rowid,A,B,C) VALUES(42,'a','b','c');");
 e.execute(schema.migrate(e,'Dados',{kind:'primary',columns:['A','B']}));
 assert.deepEqual(e.read('SELECT rowid,A,B,C FROM Dados').values,[[42,'a','b','c']]);
 assert.throws(()=>e.execute("INSERT INTO Dados(B) VALUES('x')"),/CHECK/);
 e.execute(schema.uniqueSQL(e,'Dados',['C']));
 assert.throws(()=>e.execute("INSERT INTO Dados VALUES('x','y','c')"),/UNIQUE/);
});
test('novo AUTOINCREMENT e conversão de chave existente',async()=>{
 const e=await fixture();
 e.execute('CREATE TABLE X(Id INTEGER,Texto TEXT); INSERT INTO X VALUES(7,\'a\'); CREATE TABLE Y(Id INTEGER PRIMARY KEY,Texto TEXT); INSERT INTO Y VALUES(3,\'y\');');
 for(const t of ['X','Y'])e.execute(schema.migrate(e,t,{kind:'auto',columns:['Id']}));
 assert.equal(schema.metadata(e,'X').auto,true);assert.equal(schema.metadata(e,'Y').auto,true);
 e.execute("INSERT INTO X(Texto) VALUES('b'); DELETE FROM X WHERE Id=8; INSERT INTO X(Texto) VALUES('c');");
 assert.deepEqual(e.read('SELECT Id FROM X ORDER BY Id').values,[[7],[9]]);
});
test('falha em FK órfã e PK duplicada não altera bytes; dependências bloqueadas',async()=>{
 const e=await fixture();
 e.execute("CREATE TABLE P(Id INTEGER PRIMARY KEY); CREATE TABLE C(Id INTEGER,Ref INTEGER); INSERT INTO C VALUES(1,99),(1,99);");
 const before=e.export();
 assert.throws(()=>e.execute(schema.migrate(e,'C',{kind:'foreign',columns:['Ref'],parent:'P',references:['Id']})),/FOREIGN KEY/);
 assert.throws(()=>e.execute(schema.migrate(e,'C',{kind:'primary',columns:['Id']})),/UNIQUE/);
 assert.deepEqual(e.export(),before);
 e.execute("CREATE TABLE R(Id INTEGER PRIMARY KEY,P INTEGER REFERENCES P(Id) ON DELETE CASCADE);");
 assert.throws(()=>schema.migrate(e,'P',{kind:'auto',columns:['Id']}),/entrada/);
});
test('FK ON UPDATE CASCADE e ON DELETE SET NULL persistem após reabertura',async()=>{
 const e=await fixture();
 e.execute('CREATE TABLE P(Id INTEGER PRIMARY KEY); INSERT INTO P VALUES(1); CREATE TABLE C(Id INTEGER PRIMARY KEY,Ref INTEGER); INSERT INTO C VALUES(1,1);');
 e.execute(schema.migrate(e,'C',{kind:'foreign',columns:['Ref'],parent:'P',references:['Id'],onUpdate:'CASCADE',onDelete:'SET NULL'}));
 const reopened=await DatabaseEngine.create(init,wasm,e.export());
 reopened.execute('UPDATE P SET Id=2 WHERE Id=1');assert.deepEqual(reopened.read('SELECT Ref FROM C').values,[[2]]);
 reopened.execute('DELETE FROM P');assert.deepEqual(reopened.read('SELECT Ref FROM C').values,[[null]]);
});
