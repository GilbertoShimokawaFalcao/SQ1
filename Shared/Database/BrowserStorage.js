/* Catálogo de bancos independentes, armazenados por identificador. */
(function(root){
  'use strict';
  const ns=root.SQCrazy=root.SQCrazy||{};
  const DB_NAME='SQCrazy.Database.v1', STORE='snapshots', PREFIX=DB_NAME+'.';
  const toBase64=bytes=>{
    let binary='';for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(binary);
  };
  function openIndexedDB(){return new Promise((resolve,reject)=>{
    const request=indexedDB.open(DB_NAME,1);
    request.onupgradeneeded=()=>request.result.createObjectStore(STORE);
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(Error('Armazenamento bloqueado.'));
  });}
  class BrowserStorage{
    constructor(){this.connection=null;this.mode='memory';this.memory=new Map();this.key='default';}
    async initialize(){
      try{this.connection=await openIndexedDB();this.mode='indexeddb';}
      catch(_){try{localStorage.setItem(PREFIX+'probe','1');localStorage.removeItem(PREFIX+'probe');this.mode='localstorage';}catch(_){this.mode='memory';}}
    }
    async get(key){
      if(this.memory.has(key))return this.memory.get(key).slice();
      if(this.mode==='indexeddb'){
        const value=await new Promise((resolve,reject)=>{const r=this.connection.transaction(STORE,'readonly').objectStore(STORE).get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
        if(value)return new Uint8Array(value);
      }
      if(this.mode==='localstorage'){const value=localStorage.getItem(PREFIX+key);if(value)return ns.decodeBase64(value);}
      return null;
    }
    async put(key,bytes){
      this.memory.set(key,bytes.slice());
      if(this.mode==='indexeddb')return new Promise((resolve,reject)=>{const tx=this.connection.transaction(STORE,'readwrite');tx.objectStore(STORE).put(bytes.slice().buffer,key);tx.oncomplete=()=>resolve(true);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Gravação abortada.'));});
      if(this.mode==='localstorage'){localStorage.setItem(PREFIX+key,toBase64(bytes));return true;}
      return false;
    }
    // Commit catalog changes and affected snapshots together in IndexedDB.
    // Do not modify the in-memory catalog if durable storage rejects the operation.
    async commitCatalog(catalog,{write=[],remove=[]}={}){
      const updates=new Map(write.map(({id,bytes})=>['db:'+id,bytes.slice()]));
      updates.set('catalog',new TextEncoder().encode(JSON.stringify(catalog)));
      const deletes=remove.map(id=>'db:'+id);
      if(deletes.some(key=>updates.has(key)))throw Error('Conflito na alteração do catálogo.');
      if(this.mode==='indexeddb'){
        await new Promise((resolve,reject)=>{
          const tx=this.connection.transaction(STORE,'readwrite'),store=tx.objectStore(STORE);
          tx.oncomplete=()=>resolve();
          tx.onabort=()=>reject(tx.error||Error('Alteração do catálogo abortada.'));
          tx.onerror=()=>reject(tx.error||Error('Falha ao alterar o catálogo.'));
          for(const [key,bytes] of updates)store.put(bytes.slice().buffer,key);
          for(const key of deletes)store.delete(key);
        });
      }else if(this.mode==='localstorage'){
        // localStorage has no transactions; retain original values for rollback.
        const originals=new Map([...updates.keys(),...deletes].map(key=>[key,localStorage.getItem(PREFIX+key)]));
        try{
          for(const [key,bytes] of updates)localStorage.setItem(PREFIX+key,toBase64(bytes));
          for(const key of deletes)localStorage.removeItem(PREFIX+key);
        }catch(error){
          try{
            for(const [key,value] of originals)if(value===null)localStorage.removeItem(PREFIX+key);
            for(const [key,value] of originals)if(value!==null)localStorage.setItem(PREFIX+key,value);
          }catch(_){throw Error('Falha ao restaurar armazenamento local. Exporte os bancos e verifique o catálogo.');}
          throw error;
        }
      }
      for(const [key,bytes] of updates)this.memory.set(key,bytes.slice());
      for(const key of deletes)this.memory.delete(key);
      return this.mode!=='memory';
    }
    async load(){return this.get('db:'+this.key);}
    async save(bytes){return this.put('db:'+this.key,bytes);}
    async loadCatalog(){const bytes=await this.get('catalog');return bytes?JSON.parse(new TextDecoder().decode(bytes)):null;}
    async saveCatalog(catalog){return this.put('catalog',new TextEncoder().encode(JSON.stringify(catalog)));}
    get label(){return this.mode==='indexeddb'?'IndexedDB':this.mode==='localstorage'?'armazenamento local':'somente em memória';}
  }
  ns.BrowserStorage=BrowserStorage;
  if(typeof module!=='undefined'&&module.exports)module.exports=BrowserStorage;
})(globalThis);
