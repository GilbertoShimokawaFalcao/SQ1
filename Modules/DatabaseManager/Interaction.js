/* Unified, keyboard-accessible prompts and contextual help. */
(function(root){
  'use strict';
  const ns=root.SQCrazy=root.SQCrazy||{},el=id=>document.getElementById(id);
  const help={
    checkUpdates:'Consulta a versão pública na main do GitHub; só instala com sua autorização.',
    newDb:'Cria um banco vazio; permite escolher criptografia. Salve-o em um arquivo antes de trocar de banco.',
    importDb:'Abre um arquivo SQLite, .sq1 ou .sqc legado e tenta obter permissão para gravar automaticamente nele.',
    importReadOnly:'Importa uma cópia sem vincular o arquivo original. Alterações precisam ser salvas em outro arquivo.',
    saveDb:'Grava o banco ativo no arquivo vinculado ou pede um destino. Atalho: Ctrl+S.',
    saveAsDb:'Salva em outro arquivo sem desvincular o original se você cancelar.',
    exportDb:'Baixa uma cópia completa do banco. A proteção .sq1 é conservada.',
    databaseSelect:'Troca o banco ativo. Alterações pendentes devem ser salvas antes. Bancos protegidos pedem senha.',
    renameDb:'Renomeia somente a instância da sessão; não altera o nome do arquivo físico.',
    cloneDb:'Cria uma cópia independente da estrutura e dos dados, mantendo a proteção.',
    deleteDb:'Remove somente o banco selecionado da sessão. Não apaga o arquivo físico.',
    protectDb:'Cria uma versão criptografada .sq1. O arquivo SQLite anterior permanece no disco.',
    lockDb:'Bloqueia o banco protegido após salvar pendências e libera sua chave ativa.',
    confirmBackup:'Confirma manualmente que uma exportação foi verificada no disco. Não vincula o arquivo.',
    endSession:'Tenta salvar a sessão, impede a saída se houver pendências e libera bancos e chaves da memória.',
    legacyDb:'Exporta bancos antigos do navegador e permite limpar somente o legado após confirmação.',
    createTable:'Abre um editor visual para criar uma nova tabela.',
    importData:'Importa Excel, CSV, JSON ou TXT para uma tabela nova ou existente.',
    refreshSchema:'Atualiza a lista de tabelas e views do banco ativo.',
    addRow:'Insere um novo registro na tabela selecionada.',
    addColumn:'Adiciona uma coluna, sem alterar as colunas existentes.',
    manageColumns:'Inspeciona e altera a estrutura da tabela.',
    exportTable:'Exporta uma tabela, todas ou por prefixo, para Excel, CSV, JSON ou TXT; escolha pasta ou download. Sem criptografia.',
    filterColumn:'Escolhe qual coluna será usada para filtrar os registros.',
    filterOperator:'Define a condição do filtro.',
    filterValue:'Valor a procurar na coluna selecionada.',
    clearFilter:'Remove o filtro e volta a mostrar os registros da tabela.',
    loadMore:'Carrega mais dez registros da consulta.',
    sql:'Escreva comandos SQLite. O texto não executado não modifica o banco.',
    clearSql:'Limpa somente o texto do editor SQL; não apaga dados.',
    execute:'Executa o SQL do editor. Alterações são gravadas automaticamente se houver arquivo vinculado.',
    copyResult:'Copia o resultado para a área de transferência, sem criptografia.',
    exportResult:'Exporta o resultado da consulta, sem criptografia.',
    sidebarResize:'Arraste ou use as setas para ajustar a largura do explorador.',
    backupBeforeDelete:'Exporta uma cópia completa antes de remover a instância.',
    confirmDeleteDb:'Confirme que deseja remover apenas a instância indicada.',
    commitDeleteDb:'Remove a instância indicada; os arquivos físicos permanecem intactos.',
    showPassword:'Mostra ou oculta os caracteres da senha. A senha não muda.',
    passwordInput:'Senha para desbloquear ou proteger o banco.',
    passwordConfirm:'Repita a senha para confirmar que foi digitada corretamente.',
    purgeLegacy:'Remove apenas o legado confirmado do armazenamento do SQ1.',
    legacyConfirmed:'Marque somente depois de verificar todos os backups antigos no disco.',
    saveWarningBtn:'Salva o banco ativo. Se houver outros pendentes, selecione-os e salve também.',
    actionAlt:'Cria o banco sem criptografia; os dados ficam legíveis no arquivo.',
    actionOk:'Confirma a operação descrita neste modal.',
    actionCancel:'Cancela a operação sem prosseguir.',
    dialogSubmit:'Aplica as alterações descritas no formulário.',
    cancelDialog:'Cancela as alterações do formulário.',
    closeDialog:'Fecha o formulário sem confirmar.',
    cancelDeleteDb:'Cancela a remoção.',
    closeDeleteDb:'Fecha o diálogo de remoção.',
    passwordCancel:'Cancela a entrada de senha.',
    closeLegacy:'Fecha a migração sem limpar o legado.'
  };
  const dynamic={
    'Filtrar':'Aplica o filtro configurado.','Clonar':'Cria uma cópia do registro ou objeto indicado.','Excluir':'Solicita confirmação antes de remover o item indicado.','Renomear':'Abre a edição do nome do item indicado.','Continuar':'Confirma os dados deste formulário.','Salvar':'Salva a alteração do formulário.','Exportar':'Inicia o download do arquivo indicado.','Carregar mais 10':'Carrega a próxima página de registros.','+ Adicionar campo':'Adiciona um campo à definição da tabela.','Listar tabelas':'Preenche o editor com uma consulta de tabelas e views.','Exemplo de INSERT':'Preenche o editor com um exemplo de inserção.'
  };
  function describe(target){
    if(target.classList?.contains('editable-cell'))return 'Duplo clique ou Enter para editar a célula.';
    if(target.classList?.contains('column-title'))return 'Duplo clique ou Enter para renomear a coluna.';
    return help[target.id]||target.dataset?.help||target.getAttribute('title')||dynamic[target.textContent.trim()]||target.getAttribute('aria-label')||target.closest('label')?.textContent.trim()||'Controle do formulário ou da ação indicada.';
  }
  function installHelp(){
    const detail=el('helpDetail'),tip=el('contextTooltip');
    const selector='button,select,input,textarea,[role="separator"],.column-title,.table-title,.key-badge,.editable-cell';
    const annotate=target=>{if(help[target.id]||!target.getAttribute('title'))target.setAttribute('title',describe(target));};
    for(const target of document.querySelectorAll(selector))annotate(target);
    if(typeof MutationObserver==='function')new MutationObserver(records=>{
      for(const record of records)for(const node of record.addedNodes){
        if(node.nodeType!==1)continue;
        if(node.matches(selector))annotate(node);
        node.querySelectorAll(selector).forEach(annotate);
      }
    }).observe(document.body,{childList:true,subtree:true});
    let active=null;
    const show=e=>{
      const target=e.target.closest?.(selector);if(!target||target===active)return;
      active=target;const description=describe(target);if(!description)return;
      detail.textContent=description;tip.textContent=description;tip.hidden=false;
      const rect=target.getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight;
      tip.style.left=Math.max(8,Math.min(innerWidth-w-8,rect.left))+'px';
      tip.style.top=(rect.bottom+h+10<innerHeight?rect.bottom+7:Math.max(8,rect.top-h-7))+'px';
      // Dialogs occupy the top layer; use the native tooltip there instead.
      if(target.closest('dialog')){tip.hidden=true;target.setAttribute('title',description);}
    };
    const hide=e=>{if(active&&e.relatedTarget&&active.contains(e.relatedTarget))return;active=null;tip.hidden=true;};
    document.addEventListener('pointerover',show);document.addEventListener('pointerout',hide);
    document.addEventListener('focusin',show);document.addEventListener('focusout',hide);
    document.addEventListener('click',()=>{tip.hidden=true;active=null;},true);
  }
  function ask(text,{title='Confirmação',value=null,confirmText='Confirmar',danger=false,notice=false,choice=false}={}){
    const d=el('actionDialog'),form=el('actionForm'),input=el('actionInput'),label=el('actionInputLabel'),ok=el('actionOk'),cancel=el('actionCancel'),alt=el('actionAlt');
    const isInput=value!==null;
    el('actionTitle').textContent=title;el('actionText').textContent=text;label.hidden=!isInput;input.value=isInput?value:'';input.required=isInput;
    ok.textContent=confirmText;ok.className=danger?'danger-solid':'primary';cancel.hidden=notice;alt.hidden=!choice;
    return new Promise(resolve=>{
      let finished=false;
      const finish=result=>{if(finished)return;finished=true;form.removeEventListener('submit',submit);cancel.removeEventListener('click',dismiss);alt.removeEventListener('click',alternate);d.removeEventListener('close',dismiss);if(d.open)d.close();input.value='';resolve(result);};
      const submit=e=>{e.preventDefault();if(isInput&&!input.value.trim())return;finish(isInput?input.value.trim():true);};
      const dismiss=()=>finish(isInput||choice?null:false),alternate=()=>finish(false);
      form.addEventListener('submit',submit);cancel.addEventListener('click',dismiss);alt.addEventListener('click',alternate);d.addEventListener('close',dismiss);d.showModal();
      if(isInput){input.focus();input.select();}else (notice?ok:cancel).focus();
    });
  }
  ns.Interaction={installHelp,chooseProtection:()=>ask('Deseja criptografar o novo banco? Se não proteger, o arquivo SQLite ficará legível.',{title:'Criptografia opcional',confirmText:'Proteger por senha',choice:true}),confirm:(text,opts)=>ask(text,opts),prompt:(text,value)=>ask(text,{title:'Informe o nome',value,confirmText:'Continuar'}),alert:text=>ask(text,{title:'Aviso',confirmText:'Entendi',notice:true})};
})(globalThis);
