const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {DatabaseEngine}=require('../Shared/Database/DatabaseEngine.js');
require('../Modules/DatabaseManager/VisualEditor.js');
const ops=require('../Modules/DatabaseManager/TableOperations.js');
const init=require('../Shared/Database/vendor/sql-wasm.js');
const wasm=fs.readFileSync(require.resolve('../Shared/Database/vendor/sql-wasm.wasm'));
test('ordenação global numérica e textual, filtro e paginação sem perdas',async()=>{
 const e=await DatabaseEngine.create(init,wasm);
 e.execute('CREATE TABLE T(Id INTEGER PRIMARY KEY, Nome TEXT, Valor REAL);');
 for(let i=1;i<=25;i++)e.execute(`INSERT INTO T VALUES(${i},'${String.fromCharCode(90-i)}',${i%7});`);
 const cols=[{name:'Id'},{name:'Nome'},{name:'Valor'}],before=e.export();
 for(const name of ['Nome','Valor','Id'])for(const direction of ['ASC','DESC']){
 const order=ops.buildSortOrder(cols,{name,direction},' ORDER BY "Id"');
 const filter='Id > 2';let rows=[];
 for(let offset=0;offset<23;offset+=10)rows.push(...e.read(ops.buildPageQuery('T',filter,order,offset,null,null)).values);
 assert.deepEqual(rows,e.read(`SELECT * FROM T WHERE ${filter} ORDER BY "${name}" ${direction}, Id`).values);
 assert.equal(new Set(rows.map(r=>r[0])).size,23);
 }
 assert.deepEqual(e.export(),before);
});
test('identificadores escapados, coluna removida e direção inválida',()=>{
 assert.equal(ops.buildSortOrder([{name:'a"b'}],{name:'a"b',direction:'DESC'},''),' ORDER BY "a""b" DESC');
 assert.equal(ops.buildSortOrder([],{name:'missing',direction:'DESC'},' ORDER BY rowid'),' ORDER BY rowid');
 assert.equal(ops.buildSortOrder([{name:'x'}],{name:'x',direction:'invalid'},''),' ORDER BY "x" ASC');
});
