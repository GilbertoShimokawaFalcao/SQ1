// Optional DOM integration: Chromium + Playwright. Native OS picker is simulated;
// file I/O contract and SQL.js, event handlers, layout and timer are real.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const {DatabaseEngine}=require('../Shared/Database/DatabaseEngine.js');
const init=require('../Shared/Database/vendor/sql-wasm.js');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 try{
   const page=await browser.newPage({viewport:{width:1440,height:960}});
   const issues=[];page.on('pageerror',e=>issues.push(e.message));
   await page.addInitScript(seed=>{
     window.testDisk={bytes:new Uint8Array(seed),fail:false,writes:0};
     const handle={name:'Teste.sqlite',queryPermission:async()=> 'granted',requestPermission:async()=> 'granted',isSameEntry:async h=>h===handle,
       getFile:async()=>new File([window.testDisk.bytes],'Teste.sqlite'),
       createWritable:async()=>{if(window.testDisk.fail)throw Error('Disco ocupado');let staged;return {
         write:async bytes=>{staged=bytes.slice();},close:async()=>{window.testDisk.bytes=staged;window.testDisk.writes++;},abort:async()=>{}
       };}};
     window.showSaveFilePicker=async()=>handle;
   },Array.from(fs.readFileSync(path.join(__dirname,'../SQ1.sqlite'))));
   await page.goto(pathToFileURL(path.join(__dirname,'../index.html')).href);
   await page.locator('#message').filter({hasText:'Sessão privada iniciada'}).waitFor();
   const sql=async text=>{await page.locator('#sql').fill(text);await page.locator('#execute').click();await page.waitForFunction(()=>!document.getElementById('execute').disabled);};
   await sql('CREATE TABLE Controle (Id INTEGER PRIMARY KEY, Valor REAL)');
   await sql('INSERT INTO Controle(Valor) VALUES(12.25)');
   await sql('INSERT INTO Controle(Valor) VALUES(13.50)');
   assert.equal(await page.locator('#pendingCount').textContent(),'3 alterações pendentes');
   assert.equal(await page.locator('#saveWarning').isVisible(),true);
   await page.locator('#saveWarningBtn').click();
   await page.locator('#actionDialog').waitFor({state:'visible'});
   await page.locator('#actionOk').click();
   await page.locator('#saveWarning').waitFor({state:'hidden'});
   assert.equal(await page.locator('#pendingCount').textContent(),'0 alterações pendentes');
   assert.match(await page.locator('#linkedFile').textContent(),/Teste.sqlite/);
   await page.evaluate(()=>{window.testDisk.fail=true;});
   await sql('INSERT INTO Controle(Valor) VALUES(14.75)');
   await sql('INSERT INTO Controle(Valor) VALUES(15.00)');
   assert.equal(await page.locator('#pendingCount').textContent(),'2 alterações pendentes');
   assert.equal(await page.locator('#saveWarning').isVisible(),true);
   await page.evaluate(()=>{window.testDisk.fail=false;});
   await page.locator('#saveWarning').waitFor({state:'hidden',timeout:12000});
   assert.equal(await page.locator('#pendingCount').textContent(),'0 alterações pendentes');
   assert.match(await page.locator('#storageStatus').textContent(),/Salvo no arquivo/);
   assert.equal(await page.title(),'SQ1 — SQLite');
   assert.equal(await page.locator('.app-version').textContent(),'v'+require('../update-manifest.json').version);
   const data=Uint8Array.from(await page.evaluate(()=>Array.from(window.testDisk.bytes)));
   const db=await DatabaseEngine.create(init,fs.readFileSync(path.join(__dirname,'../Shared/Database/vendor/sql-wasm.wasm')),data);
   assert.deepEqual(db.read('SELECT Valor FROM Controle ORDER BY Id').values,[[12.25],[13.50],[14.75],[15.00]]);db.db.close();
   assert.deepEqual(issues,[]);
   if(process.env.SQC_SCREENSHOT)await page.screenshot({path:process.env.SQC_SCREENSHOT,fullPage:true});
   console.log('Chromium: contador, modal, banner real CSS, sobrescrita, retry temporal e bytes SQLite verificados.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
