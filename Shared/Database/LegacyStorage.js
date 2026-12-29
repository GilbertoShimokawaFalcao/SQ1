/* Explicit, scoped migration of V01–V03. No writes of database bytes. */
(function(root){
  'use strict';
  const ns=root.SQCrazy=root.SQCrazy||{},name='SQCrazy.Database.v1',prefix=name+'.',store='snapshots';
  async function openExisting(){
    if(!root.indexedDB)return null;
    return new Promise((resolve,reject)=>{
      const r=root.indexedDB.open(name,1);
      r.onupgradeneeded=()=>{r.transaction.abort();};
      r.onsuccess=()=>resolve(r.result);
      r.onerror=()=>r.error?.name==='AbortError'?resolve(null):reject(r.error);
      r.onblocked=()=>reject(Error('Feche outras abas do SQ1 para acessar os dados anteriores.'));
    });
  }
  function localKeys(){
    const keys=[];try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k?.startsWith(prefix))keys.push(k);}}catch(_){}
    return keys;
  }
  async function scan(){
    const entries=[],db=await openExisting();
    if(db){
      try{
        const all=await new Promise((resolve,reject)=>{
          const r=db.transaction(store,'readonly').objectStore(store).openCursor(),items=[];
          r.onsuccess=()=>{const c=r.result;if(!c){resolve(items);return;}items.push([String(c.key),new Uint8Array(c.value)]);c.continue();};
          r.onerror=()=>reject(r.error);
        });
        collect(all,'IndexedDB',entries);
      }finally{db.close();}
    }
    const local=localKeys().filter(k=>k!==prefix+'probe').map(k=>[k.slice(prefix.length),ns.decodeBase64(localStorage.getItem(k))]);
    collect(local,'localStorage',entries);
    return entries;
  }
  function collect(values,source,entries){
    let catalog={databases:[]};
    try{const bytes=values.find(([k])=>k==='catalog')?.[1];if(bytes)catalog=JSON.parse(new TextDecoder().decode(bytes));}catch(_){}
    for(const [key,bytes] of values){
      if(key==='catalog'||key==='probe')continue;
      // V01 may use a different snapshot key. Preserve any actual SQLite file.
      if(bytes.length<100||String.fromCharCode(...bytes.slice(0,16))!=='SQLite format 3\0')throw Error('Snapshot legado inválido: '+key+'. Exporte os dados pela versão anterior antes de limpar.');
      const id=key.startsWith('db:')?key.slice(3):key;
      entries.push({source,key,name:catalog.databases?.find(x=>x.id===id)?.name||'Banco-'+id+'.sqlite',bytes});
    }
  }
  function sameEntries(actual,expected,source){
    const wanted=expected.filter(x=>x.source===source);
    return actual.length===wanted.length&&actual.every(x=>{
      const y=wanted.find(v=>v.key===x.key);
      return y&&ns.FilePersistence.equal(x.bytes,y.bytes);
    });
  }
  async function purge(expected){
    // Validate and clear the old store in one write transaction. Do not target
    // other databases or schedule a blocked delete that could run much later.
    const db=await openExisting();
    if(db){
      try{await new Promise((resolve,reject)=>{
        const tx=db.transaction(store,'readwrite'),object=tx.objectStore(store),items=[];
        let failure=null;
        tx.oncomplete=()=>resolve();tx.onabort=()=>reject(failure||tx.error||Error('Limpeza abortada.'));tx.onerror=()=>reject(tx.error);
        const r=object.openCursor();
        r.onsuccess=()=>{
          const c=r.result;
          if(c){items.push([String(c.key),new Uint8Array(c.value)]);c.continue();return;}
          try{
            const actual=[];collect(items,'IndexedDB',actual);
            if(!sameEntries(actual,expected,'IndexedDB'))throw Error('Dados legados mudaram. Exporte novamente.');
            object.clear();
          }catch(error){failure=error;tx.abort();}
        };
      });}finally{db.close();}
    }else if(expected.some(x=>x.source==='IndexedDB'))throw Error('O banco legado não está mais acessível.');
    const keys=localKeys(),actual=[];
    collect(keys.filter(k=>k!==prefix+'probe').map(k=>[k.slice(prefix.length),ns.decodeBase64(localStorage.getItem(k))]),'localStorage',actual);
    if(!sameEntries(actual,expected,'localStorage'))throw Error('Dados legados locais mudaram. Exporte novamente.');
    for(const k of keys)localStorage.removeItem(k);
  }
  ns.LegacyStorage={scan,purge};
})(globalThis);
