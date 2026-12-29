/* UI adapter: silent startup check, explicit approval, local-folder permission. */
(function(root){
  'use strict';
  const core=root.SQ1UpdateCore, version=root.SQ1_VERSION;
  const el=id=>document.getElementById(id);
  const dialog=el('updateDialog'),button=el('checkUpdates'),status=el('updateStatus');
  let offer=null,checking=false,installing=false;
  const warnLeave=e=>{e.preventDefault();e.returnValue='';};
  function open(){
    if(!dialog.open)dialog.showModal();
  }
  function show(title,message,{available=false}={}){
    el('updateTitle').textContent=title;
    el('updateInstalled').textContent=version;
    el('updateRemote').textContent=offer?.manifest.version||'—';
    el('updateNotes').textContent=available?offer.manifest.notes:'';
    status.textContent=message;
    el('updateInstall').hidden=!available||typeof root.showDirectoryPicker!=='function'||!root.crypto?.subtle;
    el('updateDownload').hidden=!available;
    el('updateClose').textContent=available?'Mais tarde':'Fechar';
  }
  function canPrompt(){return root.SQCrazy?.UpdateSession?.canPrompt() && ![...document.querySelectorAll('dialog')].some(d=>d.open);}
  async function check(manual=false){
    if(checking||installing)return;
    if(manual&&offer){
      show('Nova versão disponível','Instale em sua pasta autorizada ou baixe o ZIP.',{available:true});open();return;
    }
    checking=true;button.disabled=true;
    if(manual){show('Verificar atualizações','Consultando a branch main…');open();}
    try{
      const result=await core.check(version);
      if(result.status==='available'){
        offer=result;button.textContent='↑ Atualização disponível';
        if(manual||canPrompt()){
          show('Nova versão disponível','Seus bancos não serão alterados. Encerre a sessão antes de instalar.',{available:true});open();
        }
      }else if(manual)show('Verificar atualizações',result.status==='unpublished'?'Canal ainda não publicado na main.':'Você já possui a versão mais recente.');
    }catch(error){
      if(manual)show('Verificar atualizações','Não foi possível consultar o GitHub. '+error.message+' O SQ1 continua funcionando offline.');
    }finally{checking=false;button.disabled=false;}
  }
  button.addEventListener('click',()=>{void check(true);});
  el('updateClose').addEventListener('click',()=>{if(!installing)dialog.close();});
  dialog.addEventListener('cancel',event=>{if(installing)event.preventDefault();});
  el('updateDownload').addEventListener('click',()=>{
    if(!offer||installing)return;
    // Browser downloads the exact commit ZIP directly from GitHub; no database is sent.
    root.open(offer.zip,'_blank','noopener,noreferrer');
    status.textContent='Download solicitado. Extraia em uma pasta nova e confira seus arquivos antes de trocar de versão.';
  });
  el('updateInstall').addEventListener('click',async()=>{
    if(!offer||installing)return;
    const session=root.SQCrazy?.UpdateSession;
    if(!session?.canInstall()){
      status.textContent='Salve os bancos, feche este aviso, clique em Encerrar sessão e volte a verificar atualizações.';return;
    }
    installing=true;root.addEventListener('beforeunload',warnLeave);el('updateInstall').disabled=el('updateClose').disabled=el('updateDownload').disabled=true;
    try{
      // Picker is the first awaited action, retaining the user's activation.
      const dir=await root.showDirectoryPicker({mode:'readwrite',id:'sq1-installation'});
      if(!session.canInstall())throw Error('Encerre a sessão antes de instalar.');
      status.textContent='Validando a pasta do SQ1… Não feche esta janela.';
      const result=await core.install(dir,version,offer,{progress:s=>{status.textContent=s+' Não feche a janela.';}});
      status.textContent='SQ1 '+result.version+' instalado. Recarregando…';
      root.removeEventListener('beforeunload',warnLeave);root.location.reload();
    }catch(error){status.textContent=error.name==='AbortError'?'Seleção cancelada. Nenhum arquivo foi atualizado.':error.message;}
    finally{root.removeEventListener('beforeunload',warnLeave);installing=false;el('updateInstall').disabled=el('updateClose').disabled=el('updateDownload').disabled=false;}
  });
  el('appVersion').textContent='v'+version;
  setTimeout(()=>{void check(false);},1500);
})(globalThis);
