(function () {
  'use strict';
  const { DatabaseEngine, CatalogManager, CryptoVault, FilePersistence, LegacyStorage, decodeBase64, quoteIdentifier } = globalThis.SQCrazy;
  const el = id => document.getElementById(id);
  const UI=globalThis.SQCrazy.Interaction;
  const editor = el('sql');
  const sessions=new Map();
  let activeKey=null;
  let engine, busy = false, lastResults = [], activeTable = 'Exemplo', durable = false;
  let databaseName = 'SQ1.sqlite';
  let catalog={active:null,databases:[]};
  const current=()=>sessions.get(catalog.active);
  const changeCount=item=>item?.dirty?(item.pendingChanges||1):0;
  const pending=()=>[...sessions.values()].some(x=>x.dirty);
  const formatChanges=n=>n.toLocaleString('pt-BR')+(n===1?' alteração pendente':' alterações pendentes');
  const AUTO_SAVE_INTERVAL=5000;
  let autoSaveTimer=null;
  function markChanged(item){
    item.pendingChanges=changeCount(item)+1;item.dirty=true;item.manual=false;
    item.backupPending=false;item.saveError=null;
  }
  function markSaved(item,manual=false){
    item.pendingChanges=0;item.dirty=false;item.manual=manual;
    item.backupPending=false;item.saveError=null;item.lastSaved=new Date();
  }
  let unloadArmed=false;
  function warnBeforeUnload(event){if(pending()||busy){event.preventDefault();event.returnValue='';}}
  function updateUnloadWarning(){
    const needed=pending()||busy;
    if(needed&&!unloadArmed){window.addEventListener('beforeunload',warnBeforeUnload);unloadArmed=true;}
    else if(!needed&&unloadArmed){window.removeEventListener('beforeunload',warnBeforeUnload);unloadArmed=false;}
  }
  const visual = new globalThis.SQCrazy.VisualEditor({engine:()=>engine,prepare:setSql,run:async(sql,table)=>{setSql(sql); const ok=await execute(table); if(!ok)throw Error(el('message').textContent);}});
  const transfer=new globalThis.SQCrazy.DataTransfer({engine:()=>engine,results:()=>lastResults,isProtected:()=>!!current()?.encrypted,run:async(sql,table,large)=>{setSql(large&&sql.length>100000?'-- Importação em lote: '+sql.length+' caracteres SQL.':sql);const ok=await execute(table,sql);if(!ok)throw Error(el('message').textContent);},message},visual);
  const buttons = ['databaseSelect','renameDb','cloneDb','deleteDb','protectDb','lockDb','confirmBackup','endSession','legacyDb','importData','exportTable','newDb','importDb','saveDb','saveWarningBtn','saveAsDb','importReadOnly','exportDb','refreshSchema','execute','clearSql','createTable'];
  const quickQueries = {
    schema: "SELECT name, type FROM sqlite_schema\nWHERE type IN ('table', 'view')\n  AND name NOT LIKE 'sqlite_%'\nORDER BY name;",
    example: "-- Exemplo de inserção. Execute se desejar adicionar uma linha.\nINSERT INTO Exemplo (Nome, Descricao) VALUES ('Novo item', 'Descrição');\nSELECT * FROM Exemplo;"
  };
  function setBusy(value) {
    busy = value;updateUnloadWarning();
    for (const id of buttons) el(id).disabled = value || !engine;
    document.querySelectorAll('[data-query], .table-item button').forEach(b => b.disabled = value || !engine);
    el('copyResult').disabled = value || !lastResults.length;
    el('exportResult').disabled=value||!lastResults.length;
    for(const id of ['addRow','addColumn'])el(id).disabled=value||!visual.isTable;
    el('manageColumns').disabled=value||!visual.table;
    el('lockDb').disabled=value||!current()?.encrypted;
    el('protectDb').disabled=value||!engine||!!current()?.encrypted;
  }
  function renderCatalog(){
    const select=el('databaseSelect');select.replaceChildren();
    for(const db of catalog.databases){const option=document.createElement('option');option.value=db.id;option.textContent=(sessions.get(db.id)?.encrypted?'🔒 ':'')+db.name+(changeCount(sessions.get(db.id))?' • '+changeCount(sessions.get(db.id))+' pend.':'');select.append(option);}
    select.value=catalog.active;
  }
  function newId(){return typeof globalThis.crypto?.randomUUID==='function'?crypto.randomUUID():Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);}
  function message(text, kind = '') {
    const node=el('message');node.textContent=text;node.className='message'+(kind?' '+kind:'');
  }
  function updateStorageLabel(){
    const item=current();
    el('dbName').textContent=databaseName;
    const saving=!!item?.saving,state=saving?'saving':item?.dirty&&item?.saveError?'error':item?.dirty?'pending':item?.handle||item?.manual?'saved':'session';
    el('storageStatus').dataset.state=state;
    el('storageStatus').textContent=!item?'Sessão encerrada':(item.encrypted?'🔒 Criptografado · ':'')+(saving?'SALVANDO…':item.dirty&&item.saveError?'ERRO AO SALVAR':item.dirty?'ALTERAÇÕES PENDENTES · '+changeCount(item):item.manual?'Backup confirmado manualmente':item.handle?'Salvo no arquivo · automático':'Somente sessão · sem gravação automática');
    el('connectionDot').className='dot '+(item&&!item.dirty&&!item.manual&&item.handle?'connected':'');
    el('securityStatus').textContent=item?.encrypted?'Protegido por senha':'Sem criptografia';
    el('protectDb').hidden=!!item?.encrypted;
    el('lockDb').hidden=!item?.encrypted;
    el('confirmBackup').hidden=!item?.backupPending;
    const count=[...sessions.values()].filter(x=>x.dirty).length;
    const total=[...sessions.values()].reduce((sum,x)=>sum+changeCount(x),0);
    el('pendingCount').textContent=formatChanges(changeCount(item));
    el('pendingDatabases').textContent=count+' banco(s) pendente(s) · '+formatChanges(total)+' na sessão';
    el('linkedFile').textContent=item?.handle?'Vínculo: '+item.handle.name:'Sem arquivo vinculado';
    el('lastSaved').textContent=item?.lastSaved?'Último '+(item.manual?'backup confirmado':'salvamento')+': '+item.lastSaved.toLocaleTimeString('pt-BR'):'';
    el('lastSaved').hidden=!item?.lastSaved;
    el('saveWarning').hidden=!count&&!saving;
    el('saveWarning').dataset.state=state;
    el('saveWarningText').textContent=saving?'Gravando e verificando o arquivo · '+formatChanges(total)+'. Aguarde.':item?.dirty&&item.saveError?formatChanges(changeCount(item))+' em '+item.name+' — '+item.saveError+(item.handle?' O SQ1 tentará novamente em até 5 s enquanto ativo.':' Escolha um destino.') :formatChanges(total)+' em '+count+' banco(s). '+(item?.handle?'Salvamento automático ativo.':'Vincule um arquivo em Salvar agora.');
    el('saveWarningBtn').hidden=!item?.dirty||saving;
    updateUnloadWarning();
  }
  function warningSuffix(){
    return current()?.dirty?' | Alterações ainda não gravadas. Use Salvar arquivo.':'';
  }
  async function encode(bytes,key=activeKey){return key?CryptoVault.seal(bytes,key):bytes.slice();}
  async function syncActive(bytes){
    const item=current();if(!item||!engine||!item.snapshotStale)return;
    const next=await encode(bytes||engine.export());item.bytes?.fill(0);item.bytes=next;item.snapshotStale=false;
  }
  // All writes run under the UI busy guard. Automatic retries never request permission or open a picker.
  async function flushLinked(item){
    if(!item?.dirty||!item.handle)return false;
    item.saving=true;updateStorageLabel();
    try{
      if(item.snapshotStale){
        if(item!==current())throw Error('Selecione o banco para preparar sua cópia.');
        await syncActive();
      }
      if(item.handle.queryPermission&&await item.handle.queryPermission({mode:'readwrite'})!=='granted')
        throw Error('Permissão de gravação necessária. Clique em Salvar agora.');
      await FilePersistence.write(item.handle,item.bytes,item.expected);
      item.expected?.fill(0);item.expected=item.bytes.slice();item.verified=true;markSaved(item);
      return true;
    }catch(error){item.saveError=error.message;return false;}
    finally{item.saving=false;durable=!current()?.dirty;renderCatalog();updateStorageLabel();}
  }
  async function persist(bytes){
    const item=current();markChanged(item);item.snapshotStale=true;renderCatalog();updateStorageLabel();
    try{await syncActive(bytes);}
    catch(error){item.saveError=error.message;updateStorageLabel();return false;}
    return flushLinked(item);
  }
  async function retryAutoSave(){
    if(busy||!engine)return;
    const items=[...sessions.values()].filter(item=>item.dirty&&item.handle);
    if(!items.length)return;
    setBusy(true);
    try{
      for(const item of items){
        if(await flushLinked(item)&&item===current())message('Arquivo salvo automaticamente e verificado.','ok');
      }
    }finally{setBusy(false);}
  }
  function passwordDialog(title,creating=false){
    const dialog=el('passwordDialog'),form=el('passwordForm'),first=el('passwordInput'),second=el('passwordConfirm');
    el('passwordTitle').textContent=title;el('passwordHint').textContent=creating?'Use uma frase secreta de pelo menos 12 caracteres. Sem a senha, o arquivo não poderá ser recuperado.':'Digite a senha para descriptografar o banco.';
    el('showPassword').checked=false;first.type=second.type='password';el('passwordConfirmLabel').hidden=!creating;second.required=creating;first.value='';second.value='';el('passwordError').textContent='';
    return new Promise(resolve=>{
      let done=false;
      const finish=value=>{if(done)return;done=true;form.removeEventListener('submit',submit);dialog.removeEventListener('close',close);el('passwordCancel').removeEventListener('click',cancel);dialog.close();first.value='';second.value='';first.type=second.type='password';el('showPassword').checked=false;resolve(value);};
      const submit=e=>{e.preventDefault();if(creating&&([...first.value].length<12||first.value!==second.value)){el('passwordError').textContent='Use 12 caracteres ou mais e confirme a mesma senha.';return;}if(!first.value)return;finish(first.value);};
      const close=()=>finish(null),cancel=()=>finish(null);
      form.addEventListener('submit',submit);dialog.addEventListener('close',close);el('passwordCancel').addEventListener('click',cancel);dialog.showModal();first.focus();
    });
  }
  el('showPassword').addEventListener('change',()=>{el('passwordInput').type=el('passwordConfirm').type=el('showPassword').checked?'text':'password';});
  async function unlock(bytes,name){
    if(!CryptoVault.encrypted(bytes))return {bytes:bytes.slice(),context:null};
    while(true){
      const password=await passwordDialog('Desbloquear '+name);
      if(password===null)throw Error('Abertura cancelada.');
      try{return await CryptoVault.open(bytes,password);}
      catch(error){if(!await UI.confirm(error.message+' Tentar novamente?',{title:'Senha inválida',confirmText:'Tentar novamente'}))throw error;}
    }
  }
  function setSql(sql) {
    editor.value = sql;
    updateLineNumbers();
    editor.focus();
  }
  function updateLineNumbers() {
    const count = editor.value.split('\n').length;
    el('lineNumbers').textContent = Array.from({length:count},(_,i)=>i+1).join('\n');
    el('lineNumbers').scrollTop = editor.scrollTop;
  }
  function refreshSchema() {
    const list = el('tableList');
    list.replaceChildren();
    const objects = engine.inspect();
    el('tableCount').textContent = objects.length + (objects.length === 1 ? ' objeto' : ' objetos');
    if (!objects.length) {
      const empty = document.createElement('p');
      empty.textContent = 'Banco vazio. Use CREATE TABLE.';
      list.append(empty);
    }
    for (const {name,type} of objects) {
      const item = document.createElement('div');
      item.className = 'table-item' + (name === activeTable ? ' active' : '');
      const main = document.createElement('button');
      main.className = 'table-name';
      main.title = 'Consultar ' + name;
      const icon = document.createElement('span');
      icon.className = 'table-icon'; icon.textContent = type === 'view' ? '◇' : '▦'; icon.setAttribute('aria-hidden','true');
      const title = document.createElement('span'); title.textContent = name;
      main.append(icon,title);
      main.addEventListener('click', () => {
        if (busy) return;
        activeTable = name;
        setSql('SELECT * FROM ' + quoteIdentifier(name) + ' LIMIT 10;');
        refreshSchema();visual.refresh(name);showResults([]);message('Tabela selecionada. Role a grade para carregar mais registros.','ok');
      });
      const columns = document.createElement('button');
      columns.className = 'columns'; columns.textContent = 'Colunas';
      columns.title = 'Ver estrutura de ' + name;
      columns.addEventListener('click', () => {
        if (busy) return;
        activeTable = name;
        setSql('PRAGMA table_xinfo(' + quoteIdentifier(name) + ');');
        execute();
      });
      item.append(main,columns);
      list.append(item);
    }
  }
  function displayValue(value) {
    if (value === null) return 'NULL';
    if (value instanceof Uint8Array) return 'BLOB (' + value.length + ' bytes)';
    return String(value);
  }
  function showResults(results) {
    lastResults = results;
    const target = el('results');
    target.replaceChildren();
    const total = results.reduce((sum,result)=>sum + result.values.length,0);
    el('resultCount').textContent = results.length ? total + (total === 1 ? ' linha' : ' linhas') : 'Sem linhas retornadas';
    el('copyResult').disabled = !results.length || busy;
    if (!results.length) {
      const empty = document.createElement('div'); empty.className = 'empty-result';
      empty.textContent = 'O comando não retornou um conjunto de resultados.';
      target.append(empty); return;
    }
    for (let index = 0; index < results.length; index++) {
      const result = results[index];
      const section = document.createElement('section'); section.className = 'result-set';
      const label = document.createElement('div'); label.className = 'result-label';
      label.textContent = (results.length > 1 ? 'Consulta ' + (index + 1) + ' · ' : '') + result.values.length + ' registro(s)';
      section.append(label);
      const wrapper = document.createElement('div'); wrapper.className = 'result-table-wrap';
      const table = document.createElement('table');
      const header = table.createTHead().insertRow();
      for (const col of result.columns) {
        const th = document.createElement('th'); th.scope = 'col'; th.textContent = col; header.append(th);
      }
      const body = table.createTBody();
      let loaded=0;
      const pager=document.createElement('div');pager.className='paging-bar';
      const status=document.createElement('span'), more=document.createElement('button');more.type='button';more.className='text-button';more.textContent='Carregar mais 10';more.title='Carrega a próxima página do resultado.';
      const appendPage=()=>{
        const next=result.values.slice(loaded,loaded+10);
        for(const row of next){const tr=body.insertRow();for(const value of row){const td=tr.insertCell();td.textContent=displayValue(value);if(value===null)td.className='null';}}
        loaded+=next.length;status.textContent=loaded+' de '+result.values.length+' registros carregados';more.disabled=loaded>=result.values.length;
      };
      more.addEventListener('click',appendPage);wrapper.addEventListener('scroll',()=>{if(wrapper.scrollTop+wrapper.clientHeight>=wrapper.scrollHeight-30&&!more.disabled)appendPage();});
      pager.append(status,more);appendPage();
      wrapper.append(table); section.append(wrapper,pager);
      if (!result.values.length) {
        const empty = document.createElement('div'); empty.className = 'empty-result'; empty.textContent = 'Nenhum registro encontrado.'; section.append(empty);
      }
      target.append(section);
    }
  }
  async function execute(selectTable, sqlOverride) {
    if (busy || !engine) return;
    setBusy(true);
    const start = performance.now();
    try {
      const result = engine.execute(sqlOverride ?? editor.value);
      if (result.changed) await persist(result.bytes);
      if(typeof selectTable==='string')activeTable=selectTable;
      showResults(result.results);
      refreshSchema();
      try {visual.refresh(activeTable);} catch (error) {el('visualPanel').hidden=true; console.error('Editor visual:',error);}
      const elapsed = (performance.now() - start).toFixed(1);
      const summary = result.changed ? (current().dirty?'SQL executado · gravação pendente':'SQL executado · arquivo salvo automaticamente') : 'SQL executado · sem alteração persistente';
      message(summary+' · '+elapsed+' ms'+warningSuffix()+(current()?.dirty&&current().saveError?' | '+current().saveError:''),current()?.dirty?'warn':'ok');
      return true;
    } catch (error) {
      showResults([]);
      message('Erro SQLite: ' + error.message + '\nO lote não alterou o banco ativo.', 'error');
      return false;
    } finally { setBusy(false); }
  }
  function downloadBytes(bytes,name){
    const blob=new Blob([bytes],{type:CryptoVault.encrypted(bytes)?'application/octet-stream':'application/vnd.sqlite3'});
    const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=name;
    document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),3000);
  }
  function fileName(name,encrypted){
    const base=String(name).trim().replace(/\.(sqlite3?|db|sq1|sqc)$/i,'');
    if(!base.trim())throw Error('Informe um nome de banco válido.');
    return CatalogManager.normalizeName(base+'.sqlite').replace(/\.sqlite$/i,encrypted?'.sq1':'.sqlite');
  }
  async function download(backupName){
    if(!engine||busy)return false;setBusy(true);
    try{await syncActive();downloadBytes(current().bytes,fileName(typeof backupName==='string'?backupName:databaseName,current().encrypted));
      if(current().dirty){current().backupPending=true;updateStorageLabel();}
      message('Exportação iniciada. Confira a cópia no disco e confirme o backup se houver pendências.','ok');return true;
    }catch(error){message('Falha ao exportar: '+error.message,'error');return false;}finally{setBusy(false);}
  }
  function nextName(name,encrypted){
    const desired=fileName(name,encrypted),ext=encrypted?'.sq1':'.sqlite',base=desired.slice(0,-ext.length);
    let candidate=desired,n=2;while(catalog.databases.some(d=>d.name.toLowerCase()===candidate.toLowerCase()))candidate=base+' ('+(n++)+')'+ext;
    return candidate;
  }
  function refreshActiveDatabase(){
    activeTable=engine.inspect().find(item=>item.type==='table')?.name||null;
    visual.resetFilter();
    el('dialogFields').replaceChildren();el('dialogError').textContent='';
    refreshSchema();visual.refresh(activeTable);
    setSql(activeTable?'SELECT * FROM '+quoteIdentifier(activeTable)+' LIMIT 10;':quickQueries.schema);showResults([]);
  }
  function activate(item,candidate,key){
    if(engine)engine.db.close();
    engine=candidate;activeKey=key;catalog.active=item.id;databaseName=item.name;durable=!item.dirty;
    renderCatalog();updateStorageLabel();refreshActiveDatabase();
  }
  async function replaceDatabase(bytes,name,handle=null,sourceIsFile=false,newKey=null){
    // Called with UI busy. Current session is preserved until validation succeeds.
    if(!await ensureCurrentSaved())return;
    const decoded=bytes?await unlock(bytes,name):{bytes:null,context:newKey};
    let candidate=new DatabaseEngine(engine.SQL,decoded.bytes);
    const encrypted=!!decoded.context,id=newId();
    try{
      if(handle)for(const item of sessions.values())if(item.handle&&await handle.isSameEntry(item.handle))throw Error('Este arquivo já está aberto. Selecione o banco existente.');
      const stored=bytes?bytes.slice():await encode(candidate.export(),decoded.context);
      const item={id,name:nextName(name,encrypted),bytes:stored,encrypted,handle,expected:handle?stored.slice():null,dirty:!sourceIsFile,verified:!!handle};
      sessions.set(id,item);catalog.databases.push({id,name:item.name});
      activate(item,candidate,decoded.context);candidate=null;
      message((encrypted?'Banco desbloqueado. ':'Banco aberto. ')+(handle?'Salvamento automático após alterações.':'Vincule um arquivo em Salvar arquivo para salvar automaticamente.')+warningSuffix(),item.dirty?'warn':'ok');
    }finally{if(candidate)candidate.db.close();if(decoded.context&&decoded.bytes)decoded.bytes.fill(0);}
  }
  async function switchDatabase(id){
    if(busy||id===catalog.active)return;renderCatalog();setBusy(true);
    let candidate=null,decoded=null;
    try{
      const item=sessions.get(id);if(!item)throw Error('Banco não encontrado.');
      if(!await ensureCurrentSaved()){renderCatalog();return;}
      decoded=await unlock(item.bytes,item.name);
      candidate=new DatabaseEngine(engine.SQL,decoded.bytes);
      activate(item,candidate,decoded.context);candidate=null;
      message('Banco selecionado.'+warningSuffix(),item.dirty?'warn':'ok');
    }catch(error){renderCatalog();message(error.message,'warn');}
    finally{if(candidate)candidate.db.close();if(decoded?.context)decoded.bytes.fill(0);setBusy(false);}
  }
  el('databaseSelect').addEventListener('change',()=>switchDatabase(el('databaseSelect').value));
  async function renameDatabase(){
    if(busy||!current())return;setBusy(true);
    try{const given=await UI.prompt('Novo nome no catálogo da sessão (o arquivo físico não será renomeado):',databaseName);if(given===null)return;const name=fileName(given,current().encrypted);
      if(catalog.databases.some(x=>x.id!==catalog.active&&x.name.toLowerCase()===name.toLowerCase()))throw Error('Nome já utilizado.');
      current().name=name;catalog.databases.find(x=>x.id===catalog.active).name=name;databaseName=name;
      renderCatalog();updateStorageLabel();message('Nome da sessão atualizado.','ok');
    }catch(error){message(error.message,'error');}finally{setBusy(false);}
  }
  async function cloneDatabase(){
    if(busy||!engine)return;
    setBusy(true);let candidate=null;
    try{
      if(!await ensureCurrentSaved())return;
      const given=await UI.prompt('Nome da cópia independente:',nextName(databaseName.replace(/\.(sq1|sqc|sqlite)$/i,'')+' - Cópia',current().encrypted));if(given===null)return;
      await syncActive();
      const item=current(),key=activeKey,id=newId();
      candidate=new DatabaseEngine(engine.SQL,engine.export());
      const data=await encode(candidate.export(),key);
      const clone={id,name:nextName(given,item.encrypted),bytes:data,encrypted:item.encrypted,handle:null,expected:null,dirty:true};
      sessions.set(id,clone);catalog.databases.push({id,name:clone.name});
      activate(clone,candidate,key);candidate=null;
      message('Cópia criada. Salve em um novo arquivo; a proteção foi mantida.','warn');
    }catch(error){message(error.message,'error');}finally{if(candidate)candidate.db.close();setBusy(false);}
  }
  const deleteDialog=el('deleteDbDialog');
  let pendingDeleteId=null;
  function openDeleteDialog(){
    if(busy||!engine)return;pendingDeleteId=catalog.active;
    el('deleteDbName').textContent=databaseName;el('deleteDbDetails').textContent=engine.inspect().length+' objeto(s)'+(current().dirty?' · alterações não salvas':'');
    el('deleteDbLast').hidden=catalog.databases.some(d=>d.id!==catalog.active&&!sessions.get(d.id)?.encrypted);el('deleteBackupStatus').hidden=true;
    el('confirmDeleteDb').checked=false;el('commitDeleteDb').disabled=true;deleteDialog.showModal();
  }
  function resetSession(){
    // Release live SQLite and keys; JS/WASM cannot promise forensic memory erasure.
    const SQL=engine.SQL;engine.db.close();activeKey=null;
    for(const item of sessions.values()){item.bytes?.fill(0);item.expected?.fill(0);}
    sessions.clear();catalog={active:null,databases:[]};
    engine=new DatabaseEngine(SQL,null);
    const id=newId(),item={id,name:'NovoBanco.sqlite',bytes:engine.export(),encrypted:false,dirty:false,handle:null,expected:null};
    sessions.set(id,item);catalog={active:id,databases:[{id,name:item.name}]};databaseName=item.name;durable=false;
    renderCatalog();updateStorageLabel();refreshActiveDatabase();
  }
  async function deleteDatabase(){
    if(busy||pendingDeleteId!==catalog.active||!el('confirmDeleteDb').checked)return;
    const id=pendingDeleteId,removed=sessions.get(id);
    setBusy(true);let candidate=null;
    try{
      if(removed.dirty&&!await UI.confirm('Este banco tem alterações não salvas. Remover somente '+removed.name+' e descartar essas alterações?',{title:'Descartar alterações?',confirmText:'Descartar e remover',danger:true}))return;
      deleteDialog.close();
      // Never unlock an unrelated protected database as part of deletion.
      const other=catalog.databases.find(d=>d.id!==id&&!sessions.get(d.id)?.encrypted);
      let next;
      if(other){next=sessions.get(other.id);candidate=new DatabaseEngine(engine.SQL,next.bytes.slice());}
      else{
        candidate=new DatabaseEngine(engine.SQL,null);
        next={id:newId(),name:catalog.databases.some(d=>d.id!==id&&d.name==='NovoBanco.sqlite')?nextName('NovoBanco',false):'NovoBanco.sqlite',bytes:candidate.export(),encrypted:false,dirty:false,handle:null,expected:null};
        sessions.set(next.id,next);catalog.databases.push({id:next.id,name:next.name});
      }
      removed.bytes.fill(0);removed.expected?.fill(0);sessions.delete(id);
      catalog.databases=catalog.databases.filter(d=>d.id!==id);
      activate(next,candidate,null);candidate=null;
      message('Banco '+removed.name+' removido da sessão. Arquivos físicos intactos. Bancos protegidos continuam bloqueados.','ok');
    }catch(error){message(error.message,'warn');}finally{if(candidate)candidate.db.close();if(!deleteDialog.open)pendingDeleteId=null;setBusy(false);}
  }
  el('renameDb').addEventListener('click',renameDatabase);
  el('cloneDb').addEventListener('click',cloneDatabase);
  el('deleteDb').addEventListener('click',openDeleteDialog);
  el('closeDeleteDb').addEventListener('click',()=>deleteDialog.close());
  el('cancelDeleteDb').addEventListener('click',()=>deleteDialog.close());
  el('confirmDeleteDb').addEventListener('change',()=>el('commitDeleteDb').disabled=!el('confirmDeleteDb').checked);
  el('backupBeforeDelete').addEventListener('click',async()=>{
    if(pendingDeleteId!==catalog.active)return;
    if(await download(databaseName.replace(/\.(sqlite|sq1|sqc)$/i,'')+'-backup-'+new Date().toISOString().slice(0,10)))el('deleteBackupStatus').hidden=false;
  });
  el('deleteDbForm').addEventListener('submit',event=>{event.preventDefault();return deleteDatabase();});
  el('protectDb').addEventListener('click',async()=>{
    if(busy||!current()||current().encrypted)return;
    setBusy(true);
    try{
      if(!await UI.confirm('Será criada uma cópia protegida em um novo arquivo .sq1. Arquivos SQLite anteriores em texto aberto não serão apagados. Continuar?',{title:'Proteger banco'}))return;
      const password=await passwordDialog('Criar senha do banco',true);if(password===null)return;
      const key=await CryptoVault.create(password),encrypted=await CryptoVault.seal(engine.export(),key),item=current();
      item.bytes.fill(0);item.expected?.fill(0);item.bytes=encrypted;item.encrypted=true;item.handle=null;item.expected=null;item.lastSaved=null;markChanged(item);item.snapshotStale=false;
      item.name=nextName(item.name,true);catalog.databases.find(x=>x.id===item.id).name=item.name;databaseName=item.name;activeKey=key;
      renderCatalog();updateStorageLabel();message('Proteção ativada. Use Salvar arquivo para gravar o novo .sq1. Arquivo antigo preservado.','warn');
    }catch(error){message(error.message,'error');}finally{setBusy(false);}
  });
  el('lockDb').addEventListener('click',async()=>{
    if(busy||!current()?.encrypted)return;setBusy(true);let candidate=null;
    try{
      if(!await ensureCurrentSaved())return;
      await syncActive();
      const item=current();
      // Switch to a harmless workspace; protected snapshot stays encrypted in RAM.
      candidate=new DatabaseEngine(engine.SQL,null);const id=newId(),empty={id,name:nextName('NovoBanco',false),bytes:candidate.export(),encrypted:false,dirty:false,handle:null,expected:null};
      sessions.set(id,empty);catalog.databases.push({id,name:empty.name});activate(empty,candidate,null);candidate=null;
      message('Banco bloqueado. Selecione-o novamente e informe a senha.','ok');
    }catch(error){message('Não foi possível bloquear: '+error.message,'error');}finally{if(candidate)candidate.db.close();setBusy(false);}
  });
  el('confirmBackup').addEventListener('click',async()=>{
    const item=current();if(busy||!item?.backupPending)return;
    setBusy(true);
    try{
      if(!await UI.confirm('Confirme somente após verificar que o arquivo exportado foi concluído, está íntegro e guardado no disco.',{title:'Confirmar backup',confirmText:'Backup verificado'}))return;
      markSaved(item,true);
      renderCatalog();updateStorageLabel();message('Backup confirmado manualmente. Novas alterações precisam de nova gravação.','warn');
    }finally{setBusy(false);}
  });
  el('endSession').addEventListener('click',async()=>{
    if(busy)return;
    setBusy(true);
    try{
      if(!await UI.confirm('Salvar alterações vinculadas e encerrar a sessão? Esta ação libera bancos e senhas da memória.',{title:'Encerrar sessão',confirmText:'Salvar e encerrar'}))return;
      if(!await ensureCurrentSaved())return;
      for(const item of sessions.values()){
        if(!item.dirty||!item.handle)continue;
        await flushLinked(item);
      }
      if(pending()){
        renderCatalog();updateStorageLabel();
        message('Sessão mantida: ainda há bancos pendentes. Salve ou confirme os backups antes de encerrar.','warn');return;
      }
      resetSession();message('Sessão encerrada. Nenhum banco foi gravado no armazenamento do navegador.','ok');
    }catch(error){message('Sessão mantida: '+error.message,'warn');}
    finally{setBusy(false);}
  });
  async function copyResults() {
    if (!lastResults.length) return;
    if(current()?.encrypted&&!await UI.confirm('O resultado copiado não será criptografado. Continuar?',{title:'Saída sem criptografia'}))return;
    const escape = value => displayValue(value).replaceAll('\t',' ').replaceAll('\r',' ').replaceAll('\n',' ');
    const content = lastResults.map(result => [result.columns.join('\t'), ...result.values.map(row=>row.map(escape).join('\t'))].join('\n')).join('\n\n');
    try { await navigator.clipboard.writeText(content); }
    catch (_) {
      const area = document.createElement('textarea'); area.value = content; area.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.body.append(area); area.select();
      const copied = document.execCommand('copy'); area.remove();
      if (!copied) { message('O navegador bloqueou a cópia.', 'warn'); return; }
    }
    message('Resultado copiado como texto tabulado.' + warningSuffix(), current()?.dirty?'warn':'ok');
  }
  el('execute').addEventListener('click', execute);
  editor.addEventListener('input', updateLineNumbers);
  editor.addEventListener('scroll', () => el('lineNumbers').scrollTop = editor.scrollTop);
  document.addEventListener('keydown', event => {
    if (!el('updateDialog').open && !el('visualDialog').open && !deleteDialog.open && !el('passwordDialog').open && !el('legacyDialog').open && !el('actionDialog').open && (event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); execute(); }
  });
  document.addEventListener('keydown',event=>{
    if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s'&&!el('updateDialog').open&&!el('actionDialog').open&&!el('passwordDialog').open&&!el('visualDialog').open&&!deleteDialog.open&&!el('legacyDialog').open){event.preventDefault();if(!busy)el('saveDb').click();}
  });
  el('clearSql').addEventListener('click',()=>setSql(''));
  el('refreshSchema').addEventListener('click',()=>refreshSchema());
  document.querySelectorAll('[data-query]').forEach(button=>button.addEventListener('click',()=>setSql(quickQueries[button.dataset.query])));
  el('copyResult').addEventListener('click',copyResults);
  el('exportDb').addEventListener('click',download);
  const pickerOptions={types:[{description:'Banco SQLite ou SQ1 protegido',accept:{'application/vnd.sqlite3':['.sqlite','.db','.sqlite3'],'application/octet-stream':['.sq1','.sqc']}}]};
  el('importDb').addEventListener('click',async()=>{
    if(busy)return;
    if(typeof window.showOpenFilePicker==='function'){
      setBusy(true);
      try{
        const [handle]=await window.showOpenFilePicker({...pickerOptions,multiple:false});
        if(handle.requestPermission)try{await handle.requestPermission({mode:'readwrite'});}catch(_){}
        const {file,bytes}=await FilePersistence.read(handle);
        await replaceDatabase(bytes,file.name,handle,true);return;
      }catch(error){if(error.name!=='AbortError')message('Não foi possível abrir: '+error.message+'. Use Importar somente leitura se o seletor não estiver disponível.','warn');}
      finally{setBusy(false);}
      return;
    }
    el('importFile').click();
  });
  el('importReadOnly').addEventListener('click',()=>{if(!busy)el('importFile').click();});
  // Called with the UI busy. A verified write or explicitly confirmed download
  // is required before leaving an unsaved instance. Save-as never drops old link on failure.
  async function saveCurrent({newDestination=false}={}){
    const item=current();if(!item||!engine)return false;
    item.saving=true;item.saveError=null;updateStorageLabel();
    try{
      let handle=newDestination?null:item.handle,expected=newDestination?null:item.expected;
      if(handle&&handle.requestPermission&&await handle.requestPermission({mode:'readwrite'})!=='granted')throw Error('Permissão de gravação negada.');
      if(!handle&&typeof window.showSaveFilePicker==='function'){
        try{handle=await window.showSaveFilePicker({suggestedName:fileName(item.name,item.encrypted),types:item.encrypted?[{description:'SQ1 protegido',accept:{'application/octet-stream':['.sq1']}}]:[{description:'SQLite',accept:{'application/vnd.sqlite3':['.sqlite','.db','.sqlite3']}}]});}
        catch(error){
          if(!['SecurityError','NotSupportedError'].includes(error.name))throw error;
          if(!await UI.confirm('O navegador bloqueou o vínculo direto. Deseja baixar uma cópia manual? Nesse modo não há salvamento automático.',{title:'Gravação direta indisponível',confirmText:'Baixar cópia'}))return false;
        }
        if(handle){
        if(newDestination&&item.handle&&await handle.isSameEntry(item.handle))throw Error('Novo destino deve ser diferente do arquivo atual. Use Salvar arquivo para gravar no original.');
        for(const other of sessions.values())if(other.id!==item.id&&other.handle&&await handle.isSameEntry(other.handle))throw Error('Escolha um arquivo diferente; esse destino está aberto em outro banco.');
        const existing=await FilePersistence.read(handle);
        if(item.encrypted&&!/\.sq1$/i.test(existing.file.name))throw Error('Escolha um arquivo com extensão .sq1 para a versão criptografada.');
        if(!item.encrypted&&!/\.(sqlite|sqlite3|db)$/i.test(existing.file.name))throw Error('Escolha uma extensão SQLite (.sqlite, .db ou .sqlite3).');
        if(existing.bytes.length&&!await UI.confirm('O arquivo '+existing.file.name+' já tem conteúdo. Substituir por este banco?',{title:'Substituir arquivo?',confirmText:'Substituir arquivo',danger:true}))return false;
        expected=existing.bytes;
        }
      }
      await syncActive();
      if(!handle){
        downloadBytes(item.bytes,fileName(item.name,item.encrypted));item.backupPending=true;
        message('Download iniciado. Confira o arquivo no disco e clique em Confirmar backup salvo.','warn');
        if(await UI.confirm('Confira o arquivo baixado no disco antes de confirmar. Deseja confirmar que o backup está salvo?',{title:'Confirmar download',confirmText:'Backup verificado'})){
          markSaved(item,true);message(item.handle?'Backup confirmado. Vínculo anterior preservado.':'Backup confirmado. Sem vínculo para salvamento automático.','ok');return true;
        }
        return false;
      }
      await FilePersistence.write(handle,item.bytes,expected);
      item.handle=handle;item.expected?.fill(0);item.expected=item.bytes.slice();item.verified=true;markSaved(item);
      message('Arquivo gravado e verificado. Salvamento automático ativado.','ok');return true;
    }catch(error){
      if(error.name!=='AbortError'){item.saveError=error.message;message('Gravação não concluída: '+error.message+' | Use Exportar cópia ou escolha outro destino.','warn');}
      return false;
    }finally{item.saving=false;durable=!item.dirty;renderCatalog();updateStorageLabel();}
  }
  async function ensureCurrentSaved(){
    const item=current();if(!item?.dirty)return true;
    // Retry normal automatic persistence without asking for a new file.
    if(item.handle&&await flushLinked(item))return true;
    if(!await UI.confirm('O banco '+item.name+' possui alterações não gravadas. Salve antes de continuar; cancelar manterá este banco aberto.',{title:'Salvar antes de continuar',confirmText:'Salvar agora'})){
      message('Operação cancelada. O banco permanece aberto com alterações pendentes.','warn');return false;
    }
    const saved=await saveCurrent();
    if(!saved)message('Operação interrompida. Arquivo não confirmado; banco mantido na sessão.','warn');
    return saved;
  }
  async function manualSave(newDestination=false){
    if(!engine||busy)return;setBusy(true);
    try{await saveCurrent({newDestination});}finally{setBusy(false);}
  }
  el('saveDb').addEventListener('click',()=>manualSave());
  el('saveWarningBtn').addEventListener('click',()=>manualSave());
  el('saveAsDb').addEventListener('click',()=>manualSave(true));
  el('importFile').addEventListener('change',async event=>{
    const file=event.target.files[0];event.target.value='';if(!file||busy)return;setBusy(true);
    try{await replaceDatabase(new Uint8Array(await file.arrayBuffer()),file.name,null,true);}
    catch(error){message('Não foi possível abrir: '+error.message,'error');}finally{setBusy(false);}
  });
  el('newDb').addEventListener('click',async()=>{
    if(busy)return;setBusy(true);
    try{
      if(!await ensureCurrentSaved())return;
      const given=await UI.prompt('Nome do novo banco:','NovoBanco');if(!given?.trim())return;
      let key=null;
      const protect=await UI.chooseProtection();if(protect===null)return;
      if(protect){
        const password=await passwordDialog('Criar senha do banco',true);if(password===null)return;key=await CryptoVault.create(password);
      }
      await replaceDatabase(null,given,null,false,key);
    }catch(error){message(error.message,'error');}finally{setBusy(false);}
  });
  // Never try asynchronous disk writes on unload. Warn while pending/in-flight.
  function releaseSession(){
    if(autoSaveTimer!==null){clearInterval(autoSaveTimer);autoSaveTimer=null;}
    activeKey=null;try{engine?.db.close();}catch(_){}engine=null;
    for(const item of sessions.values()){item.bytes?.fill(0);item.expected?.fill(0);}
    sessions.clear();catalog={active:null,databases:[]};lastResults=[];
    for(const item of legacyEntries)item.bytes?.fill(0);legacyEntries=[];legacyExported.clear();
    editor.value='';el('passwordInput').value='';el('passwordConfirm').value='';
    el('dialogFields').replaceChildren();el('visualGrid').replaceChildren();el('results').replaceChildren();el('tableList').replaceChildren();el('databaseSelect').replaceChildren();el('legacyList').replaceChildren();
    el('dbName').textContent='Sessão encerrada';el('storageStatus').textContent='Sessão encerrada';el('message').textContent='';el('passwordInput').type=el('passwordConfirm').type='password';el('showPassword').checked=false;
    visual.rows=[];visual.columns=[];visual.submit=null;
  }
  window.addEventListener('pagehide',releaseSession);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')void retryAutoSave();});
  window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
  // Explicit legacy migration; no new database snapshots written to browser storage.
  const legacyDialog=el('legacyDialog');let legacyEntries=[],legacyExported=new Set();
  el('legacyDb').addEventListener('click',async()=>{
    if(busy)return;setBusy(true);
    try{
      legacyEntries=await LegacyStorage.scan();legacyExported=new Set();
      const list=el('legacyList');list.replaceChildren();el('legacyConfirmed').checked=false;el('purgeLegacy').disabled=true;
      if(!legacyEntries.length)list.textContent='Nenhum banco legado encontrado nesta origem.';
      legacyEntries.forEach((item,i)=>{
        const row=document.createElement('div');row.className='legacy-row';
        const label=document.createElement('span');label.textContent=item.name+' · '+item.source;
        const btn=document.createElement('button');btn.type='button';btn.textContent='Exportar';
        btn.addEventListener('click',()=>{downloadBytes(item.bytes,'Legado-'+(i+1)+'-'+fileName(item.name,false));legacyExported.add(i);btn.textContent='Exportação iniciada';el('purgeLegacy').disabled=!(el('legacyConfirmed').checked&&legacyExported.size===legacyEntries.length);});
        row.append(label,btn);list.append(row);
      });
      legacyDialog.showModal();
    }catch(error){message('Não foi possível verificar dados legados: '+error.message,'warn');}finally{setBusy(false);}
  });
  el('legacyConfirmed').addEventListener('change',()=>el('purgeLegacy').disabled=!(el('legacyConfirmed').checked&&legacyExported.size===legacyEntries.length));
  el('closeLegacy').addEventListener('click',()=>legacyDialog.close());
  legacyDialog.addEventListener('close',()=>{for(const item of legacyEntries)item.bytes.fill(0);legacyEntries=[];legacyExported.clear();});
  el('purgeLegacy').addEventListener('click',async()=>{
    if(!el('legacyConfirmed').checked||legacyExported.size!==legacyEntries.length||!await UI.confirm('Apagar somente os bancos legados deste SQ1 no navegador? Esta ação não pode ser desfeita.',{title:'Limpar legado',confirmText:'Limpar legado',danger:true}))return;
    setBusy(true);el('purgeLegacy').disabled=true;
    try{
      const latest=await LegacyStorage.scan();
      if(latest.length!==legacyEntries.length||latest.some((x,i)=>x.source!==legacyEntries[i].source||x.key!==legacyEntries[i].key||!FilePersistence.equal(x.bytes,legacyEntries[i].bytes))){
        for(const x of latest)x.bytes.fill(0);throw Error('Os dados legados mudaram. Reabra a migração e exporte as novas versões.');
      }
      for(const x of latest)x.bytes.fill(0);
      await LegacyStorage.purge(legacyEntries);legacyDialog.close();message('Armazenamento legado do SQ1 removido. Outros dados do navegador intactos.','ok');
    }catch(error){message('Limpeza não concluída: '+error.message,'warn');}finally{setBusy(false);}
  });
  async function initialize(){
    setBusy(true);
    try{
      // No automatic reads/writes of legacy storage. A fresh session is always empty.
      engine=await DatabaseEngine.create(initSqlJs,decodeBase64(globalThis.SQCrazyWasmBinary),null);
      const id=newId(),item={id,name:'NovoBanco.sqlite',bytes:engine.export(),encrypted:false,dirty:false,handle:null,expected:null};
      sessions.set(id,item);catalog={active:id,databases:[{id,name:item.name}]};databaseName=item.name;
      el('sqliteVersion').textContent='SQLite '+engine.db.exec('SELECT sqlite_version()')[0].values[0][0]+' · SQL.js 1.14.1';
      renderCatalog();updateStorageLabel();refreshActiveDatabase();message('Sessão privada iniciada. Abra um arquivo SQLite, .sq1 ou .sqc legado. Bancos anteriores podem ser exportados em Migrar legado.','ok');
    }catch(error){message('Erro ao inicializar: '+error.message,'error');}finally{setBusy(false);}
  }
  // Updater never receives database bytes, keys or file handles.
  globalThis.SQCrazy.UpdateSession=Object.freeze({
    canPrompt:()=>!!engine&&!busy,
    canInstall:()=>!!engine&&!busy&&!pending()&&sessions.size===1&&
      current()?.name==='NovoBanco.sqlite'&&!current()?.handle&&!current()?.encrypted&&
      engine.inspect().length===0
  });
  UI.installHelp();updateLineNumbers(); initialize();
  autoSaveTimer=setInterval(retryAutoSave,AUTO_SAVE_INTERVAL);
})();
