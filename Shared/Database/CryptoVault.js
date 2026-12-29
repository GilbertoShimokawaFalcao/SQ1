/* Version 1 container: SQCENC01 | salt(16) | IV(12) | AES-GCM ciphertext + tag(16).
   Header is authenticated. Passwords and keys are never persisted. */
(function(root){
  'use strict';
  const ns=root.SQCrazy=root.SQCrazy||{},magic=new TextEncoder().encode('SQCENC01'),iterations=600000;
  const webcrypto=()=>{const c=root.crypto;if(!c?.subtle)throw Error('Web Crypto indisponível. Use um navegador atualizado em contexto seguro.');return c;};
  const encrypted=bytes=>bytes.length>=8&&magic.every((v,i)=>bytes[i]===v);
  async function derive(password,salt){
    const c=webcrypto(),raw=new TextEncoder().encode(password);
    try{
      const material=await c.subtle.importKey('raw',raw,'PBKDF2',false,['deriveKey']);
      return await c.subtle.deriveKey({name:'PBKDF2',salt,iterations,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    }finally{raw.fill(0);}
  }
  async function create(password){
    if(typeof password!=='string'||[...password].length<12)throw Error('Use uma senha ou frase secreta com pelo menos 12 caracteres.');
    const salt=webcrypto().getRandomValues(new Uint8Array(16));
    return {salt,key:await derive(password,salt)};
  }
  async function seal(bytes,context){
    const c=webcrypto(),header=new Uint8Array(36);
    header.set(magic);header.set(context.salt,8);header.set(c.getRandomValues(new Uint8Array(12)),24);
    const ciphertext=new Uint8Array(await c.subtle.encrypt({name:'AES-GCM',iv:header.subarray(24),additionalData:header,tagLength:128},context.key,bytes));
    const result=new Uint8Array(header.length+ciphertext.length);result.set(header);result.set(ciphertext,header.length);
    return result;
  }
  async function open(bytes,password){
    if(!encrypted(bytes)||bytes.length<36+16+100)throw Error('Arquivo criptografado inválido ou incompleto.');
    const header=bytes.slice(0,36),salt=header.slice(8,24),key=await derive(password,salt);
    try{
      const plain=new Uint8Array(await webcrypto().subtle.decrypt({name:'AES-GCM',iv:header.subarray(24),additionalData:header,tagLength:128},key,bytes.subarray(36)));
      return {bytes:plain,context:{salt,key}};
    }catch(_){throw Error('Senha incorreta ou arquivo criptografado adulterado.');}
  }
  const api={encrypted,create,seal,open};ns.CryptoVault=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(globalThis);
