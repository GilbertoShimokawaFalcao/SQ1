const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const init = require('../Shared/Database/vendor/sql-wasm.js');
(async () => {
  const SQL = await init({wasmBinary: fs.readFileSync(path.join(root,'Shared/Database/vendor/sql-wasm.wasm'))});
  const db = new SQL.Database();
  for (const name of fs.readdirSync(path.join(__dirname, 'Scripts')).sort()) {
    if (name.endsWith('.sql')) db.exec(fs.readFileSync(path.join(__dirname,'Scripts',name),'utf8'));
  }
  const bytes = Buffer.from(db.export());
  fs.writeFileSync(path.join(root,'SQ1.sqlite'),bytes);
  fs.writeFileSync(path.join(root,'Shared/Database/InitialDatabase.js'), 'globalThis.SQCrazyInitialDatabase = "' + bytes.toString('base64') + '";\n');
  fs.writeFileSync(path.join(root,'Shared/Database/vendor/WasmBinary.js'), 'globalThis.SQCrazyWasmBinary = "' + fs.readFileSync(path.join(root,'Shared/Database/vendor/sql-wasm.wasm')).toString('base64') + '";\n');
  db.close();
})().catch(e=>{console.error(e);process.exitCode=1});
