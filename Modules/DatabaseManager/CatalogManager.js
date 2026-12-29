/* Catalog operations: independent of DOM and physical file handles. */
(function(root){
  'use strict';
  const ns=root.SQCrazy=root.SQCrazy||{};
  function normalizeName(value){
    const name=String(value??'').trim().replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_').replace(/[. ]+$/,'');
    if(!name)throw Error('Informe um nome válido para o banco.');
    if(name.length>180)throw Error('O nome deve ter até 180 caracteres.');
    return /\.(sqlite|sqlite3|db)$/i.test(name)?name:name+'.sqlite';
  }
  function uniqueName(catalog,value,except){
    const name=normalizeName(value);
    if(catalog.databases.some(d=>d.id!==except&&d.name.toLowerCase()===name.toLowerCase()))
      throw Error('Já existe um banco local com esse nome.');
    return name;
  }
  function availableName(catalog,value){
    const name=normalizeName(value),dot=name.lastIndexOf('.'),base=name.slice(0,dot),ext=name.slice(dot);
    let candidate=name,n=2;
    while(catalog.databases.some(d=>d.name.toLowerCase()===candidate.toLowerCase()))
      candidate=base+' ('+(n++)+')'+ext;
    return candidate;
  }
  function active(catalog){
    const item=catalog.databases.find(d=>d.id===catalog.active);
    if(!item)throw Error('Banco ativo não encontrado.');
    return item;
  }
  function freshId(catalog,id){
    if(!id||catalog.databases.some(d=>d.id===id))throw Error('Identificador de banco já utilizado.');
    return id;
  }
  async function rename(storage,catalog,value,bytes){
    const item=active(catalog),name=uniqueName(catalog,value,item.id);
    const next={active:item.id,databases:catalog.databases.map(d=>d.id===item.id?{...d,name}:d)};
    const durable=await storage.commitCatalog(next,{write:[{id:item.id,bytes}]});
    return {catalog:next,durable};
  }
  async function clone(storage,catalog,value,id,bytes){
    const item=active(catalog),name=uniqueName(catalog,value),newId=freshId(catalog,id);
    const next={active:newId,databases:[...catalog.databases,{id:newId,name}]};
    const durable=await storage.commitCatalog(next,{write:[{id:item.id,bytes},{id:newId,bytes}]});
    return {catalog:next,durable};
  }
  async function remove(storage,catalog,{emptyId,emptyBytes,validate}={}){
    const item=active(catalog),index=catalog.databases.findIndex(d=>d.id===item.id);
    const remaining=catalog.databases.filter(d=>d.id!==item.id);
    let write=[],bytes;
    if(!remaining.length){
      freshId(catalog,emptyId);
      if(!emptyBytes)throw Error('Não foi possível preparar um banco vazio.');
      remaining.push({id:emptyId,name:'NovoBanco.sqlite'});
      bytes=emptyBytes;write=[{id:emptyId,bytes}];
    }else{
      bytes=await storage.get('db:'+remaining[Math.min(index,remaining.length-1)].id);
      if(!bytes)throw Error('O próximo banco está indisponível. A exclusão foi cancelada.');
      write=[{id:remaining[Math.min(index,remaining.length-1)].id,bytes}];
    }
    // Test the successor before deleting any snapshot.
    if(validate)validate(bytes);
    const next={active:remaining[Math.min(index,remaining.length-1)].id,databases:remaining};
    const durable=await storage.commitCatalog(next,{write,remove:[item.id]});
    return {catalog:next,durable,bytes,deletedId:item.id};
  }
  const api={normalizeName,uniqueName,availableName,rename,clone,remove};
  ns.CatalogManager=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(globalThis);
