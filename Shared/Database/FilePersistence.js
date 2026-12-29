/* Disk adapter. Nothing is persisted to browser storage. */
(function(root){
  'use strict';
  const ns=root.SQCrazy=root.SQCrazy||{};
  const equal=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
  async function read(handle){const file=await handle.getFile();return {file,bytes:new Uint8Array(await file.arrayBuffer())};}
  async function write(handle,bytes,expected){
    // Byte comparison catches external modification even if timestamps are unchanged.
    if(expected){
      const current=await read(handle);
      if(!equal(current.bytes,expected))throw Error('Arquivo alterado externamente. Salve uma nova cópia em outro destino.');
    }
    let stream;
    try{
      stream=await handle.createWritable({keepExistingData:false,mode:'exclusive'});
      // Recheck after acquiring the writer, before altering the temporary copy.
      if(expected&&!equal((await read(handle)).bytes,expected))throw Error('Arquivo alterado durante a gravação.');
      await stream.write(bytes);await stream.close();stream=null;
      const actual=await read(handle);
      if(!equal(actual.bytes,bytes))throw Error('O arquivo gravado não corresponde à cópia esperada.');
      return actual;
    }catch(error){if(stream)try{await stream.abort();}catch(_){}throw error;}
  }
  const api={equal,read,write};ns.FilePersistence=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(globalThis);
