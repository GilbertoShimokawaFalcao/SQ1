/* Batch export: table selection, portable filenames and offline ZIP (STORE). */
(function(root){
  'use strict';
  const ns=root.SQCrazy=root.SQCrazy||{};
  const encoder=new TextEncoder();
  const types={xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',csv:'text/csv;charset=utf-8',json:'application/json;charset=utf-8',txt:'text/tab-separated-values;charset=utf-8'};
  function selectTables(objects,mode,current,prefix=''){
    if(mode==='current'){
      if(!objects.some(o=>o.name===current&&(o.type==='table'||o.type==='view')))return [];
      return [current];
    }
    const tables=objects.filter(o=>o.type==='table'&&!/^sqlite_/i.test(o.name)).map(o=>o.name);
    if(mode==='all')return tables;
    if(mode==='prefix'){
      const value=String(prefix).trim().toLowerCase();
      return value?tables.filter(n=>n.toLowerCase().startsWith(value)):[];
    }
    throw Error('Seleção de tabelas inválida.');
  }
  function safeStem(name){
    let safe=Array.from(String(name).normalize('NFC').replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/^[. ]+|[. ]+$/g,'')).slice(0,55).join('').replace(/[. ]+$/g,'')||'dados';
    if(/^(CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])(?:\.|$)/i.test(safe))safe='_'+safe;
    return safe;
  }
  function filenames(names,format){
    if(!Object.hasOwn(types,format))throw Error('Formato de exportação inválido.');
    const used=new Set();
    return names.map(name=>{
      const stem=safeStem(name);let file=stem+'.'+format,n=2;
      while(used.has(file.toLowerCase())){file=stem+' ('+n+').'+format;n++;}
      used.add(file.toLowerCase());return file;
    });
  }
  async function encode(result,format,delimiter,formats=ns.DataFormats){
    if(!Object.hasOwn(types,format))throw Error('Formato de exportação inválido.');
    const data=format==='xlsx'?await formats.exportExcel(result):format==='json'?formats.exportJSON(result):formats.exportDelimited(result,format==='csv'?delimiter:'\t');
    return {data,type:types[format]};
  }
  const crcTable=Uint32Array.from({length:256},(_,n)=>{
    for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;
    return n>>>0;
  });
  function crc32(bytes){
    let crc=0xffffffff;
    for(const b of bytes)crc=crcTable[(crc^b)&255]^(crc>>>8);
    return (crc^0xffffffff)>>>0;
  }
  const u16=(v,o,x)=>v.setUint16(o,x,true);
  const u32=(v,o,x)=>v.setUint32(o,x,true);
  const bytesOf=data=>typeof data==='string'?encoder.encode(data):data instanceof Uint8Array?data:new Uint8Array(data);
  // STORE avoids dependencies and works offline. Classic ZIP has 32-bit limits.
  class ZipWriter{
    constructor(){this.parts=[];this.directory=[];this.offset=0;this.dirSize=0;}
    add(name,data){
      const filename=encoder.encode(name),bytes=bytesOf(data);
      if(!name||/[\\/]/.test(name)||filename.length>65535||this.directory.length>=65535||bytes.length>=0xffffffff)throw Error('Arquivo excede os limites do ZIP. Escolha uma pasta.');
      if(this.offset+30+filename.length+bytes.length+this.dirSize+46+filename.length+22>=0xffffffff)throw Error('Exportação excede o limite do ZIP de 4 GiB. Escolha uma pasta.');
      const crc=crc32(bytes),a=new Uint8Array(30),v=new DataView(a.buffer);
      u32(v,0,0x04034b50);u16(v,4,20);u16(v,6,0x800);u16(v,8,0);u16(v,12,33);u32(v,14,crc);u32(v,18,bytes.length);u32(v,22,bytes.length);u16(v,26,filename.length);
      this.parts.push(a,filename,bytes);
      const c=new Uint8Array(46+filename.length),cv=new DataView(c.buffer);
      u32(cv,0,0x02014b50);u16(cv,4,20);u16(cv,6,20);u16(cv,8,0x800);u16(cv,10,0);u16(cv,14,33);u32(cv,16,crc);u32(cv,20,bytes.length);u32(cv,24,bytes.length);u16(cv,28,filename.length);u32(cv,42,this.offset);c.set(filename,46);
      this.directory.push(c);this.dirSize+=c.length;this.offset+=a.length+filename.length+bytes.length;
    }
    finish(){
      const end=new Uint8Array(22),v=new DataView(end.buffer);
      u32(v,0,0x06054b50);u16(v,8,this.directory.length);u16(v,10,this.directory.length);u32(v,12,this.dirSize);u32(v,16,this.offset);
      return new Blob([...this.parts,...this.directory,end],{type:'application/zip'});
    }
  }
  async function newFolder(parent,base){
    // Each export receives its own subfolder; never intentionally overwrite an existing export.
    for(let i=0;i<100;i++){
      const name=base+(i?'_'+(i+1):'');
      try{await parent.getDirectoryHandle(name);continue;}
      catch(error){if(error.name!=='NotFoundError'&&error.name!=='TypeMismatchError')throw error;if(error.name==='TypeMismatchError')continue;}
      return parent.getDirectoryHandle(name,{create:true});
    }
    throw Error('Não foi possível criar uma nova pasta para a exportação.');
  }
  async function writeFile(folder,name,data){
    try{await folder.getFileHandle(name);throw Error('Já existe um arquivo chamado '+name+'. Nenhum arquivo existente será sobrescrito.');}
    catch(error){if(error.name!=='NotFoundError')throw error;}
    const handle=await folder.getFileHandle(name,{create:true});
    const writable=await handle.createWritable();
    try{await writable.write(data);await writable.close();}
    catch(error){try{await writable.abort();}catch(_){}throw error;}
  }
  function batchName(now=new Date()){
    return 'SQ1_export_'+now.toISOString().replace(/[-:]/g,'').replace('T','_').slice(0,15)+'_'+now.getMilliseconds().toString().padStart(3,'0');
  }
  ns.BatchExport={selectTables,filenames,encode,ZipWriter,newFolder,writeFile,batchName};
  if(typeof module!=='undefined'&&module.exports)module.exports=ns.BatchExport;
})(globalThis);
