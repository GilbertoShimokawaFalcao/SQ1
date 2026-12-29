(function(root){
  'use strict';
  const ns=root.SQCrazy,formats=ns.DataFormats,batch=ns.BatchExport;
  const el=id=>document.getElementById(id);
  const node=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
  function label(parent,text,input){const l=node('label',text);l.append(input);parent.append(l);return input;}
  function select(options){const s=node('select');for(const [value,text] of options){const o=node('option',text);o.value=value;s.append(o);}return s;}
  function download(filename,data,type){
    const url=URL.createObjectURL(new Blob([data],{type})),a=node('a');
    a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);
  }
  class DataTransfer{
    constructor(hooks,visual){this.hooks=hooks;this.visual=visual;
      el('importData').onclick=()=>this.importDialog();
      el('visualDialog').addEventListener('cancel',event=>{if(this.exporting)event.preventDefault();});
      el('exportTable').onclick=()=>this.exportTables();
      el('exportResult').onclick=()=>this.exportDialog(hooks.results().map((r,i)=>()=>({name:'consulta_'+(i+1),result:r})),false);
    }
    exportTables(){
      const engine=this.hooks.engine(),current=this.visual.table,objects=engine.inspect();
      this.visual.open('Exportar dados',async()=>{
        if(this.exporting)throw Error('Uma exportação já está em andamento.');
        if(engine!==this.hooks.engine())throw Error('O banco ativo mudou. Reabra a exportação.');
        const names=batch.selectTables(engine.inspect(),scope.value,current,prefix.value);
        if(!names.length)throw Error('Nenhuma tabela corresponde à seleção.');
        const fmt=format.value,files=batch.filenames(names,fmt),selectedDestination=destination.value,separator=delimiter.value;
        this.exporting=true;el('closeDialog').disabled=el('cancelDialog').disabled=true;
        try{
        if(this.hooks.isProtected?.()&&!await ns.Interaction.confirm('Os arquivos exportados não serão criptografados, inclusive se estiverem em ZIP. Deseja continuar?',{title:'Exportação sem criptografia',confirmText:'Exportar'}))throw Error('Exportação cancelada.');
        const base=batch.batchName();
        let folder=null,completed=0,total=0,zip=null;
        if(selectedDestination==='folder'){
          try{
            if(typeof root.showDirectoryPicker!=='function')throw Error('Seu navegador não permite escolher uma pasta. Selecione Download.');
            const parent=await root.showDirectoryPicker({mode:'readwrite'});
            folder=await batch.newFolder(parent,base);
          }catch(error){
            if(error.name==='AbortError')throw Error('Seleção de pasta cancelada. Nenhum arquivo exportado.');
            throw Error('Não foi possível escolher a pasta: '+error.message+' Use Download se necessário.');
          }
        }else if(names.length>1)zip=new batch.ZipWriter();
        try{
          for(let i=0;i<names.length;i++){
            preview.textContent='Exportando '+(i+1)+' de '+names.length+' · '+names[i];
            // Yield for the progress label before the synchronous SQLite query.
            await new Promise(resolve=>setTimeout(resolve,0));
            const result=engine.read('SELECT * FROM '+ns.quoteIdentifier(names[i])+';');
            const {data,type}=await batch.encode(result,fmt,separator);
            if(folder)await batch.writeFile(folder,files[i],data);
            else if(zip)zip.add(files[i],data);
            else download(files[i],data,type);
            completed++;total+=result.values.length;
          }
          if(zip)download(base+'.zip',zip.finish(),'application/zip');
        }catch(error){
          const msg=folder?completed+' de '+names.length+' arquivo(s) concluídos na pasta '+folder.name+'. ': 'Exportação não concluída. ';
          throw Error(msg+error.message);
        }
        this.hooks.message(completed+' tabela(s) · '+total+' registro(s) '+(folder?'gravados na pasta '+folder.name+'.':'exportados; confira o download.'),'ok');
        }finally{this.exporting=false;el('closeDialog').disabled=el('cancelDialog').disabled=false;}
      },'Exportar');
      const scope=label(this.visual.fields,'Conjunto de dados',select([['current','Tabela selecionada'],['all','Todas as tabelas'],['prefix','Tabelas que começam com…']]));
      if(!batch.selectTables(objects,'current',current).length)scope.value='all';
      const prefix=node('input');prefix.placeholder='Ex.: Custos';label(this.visual.fields,'Prefixo do nome (ignora maiúsculas e minúsculas)',prefix);
      const preview=node('p');preview.className='muted';preview.setAttribute('aria-live','polite');this.visual.fields.append(preview);
      const format=label(this.visual.fields,'Formato de cada tabela',select([['xlsx','Excel (.xlsx)'],['csv','CSV (.csv)'],['json','JSON (.json)'],['txt','Texto tabulado (.txt)']]));
      const delimiter=label(this.visual.fields,'Separador CSV',select([[';','Ponto e vírgula (;)'],[',','Vírgula (,)']]));
      delimiter.parentElement.hidden=true;format.onchange=()=>delimiter.parentElement.hidden=format.value!=='csv';
      const canChoose=typeof root.showDirectoryPicker==='function';
      const destination=label(this.visual.fields,'Destino',select([['download','Download (ZIP para várias tabelas)'],...(canChoose?[['folder','Escolher pasta (arquivos separados)']]:[])]));
      const note=node('p',canChoose?'A opção Escolher pasta cria uma subpasta exclusiva na pasta autorizada.':'O navegador não permite selecionar uma pasta diretamente. Use Download e escolha onde extrair o ZIP.');note.className='muted';this.visual.fields.append(note);
      const detail=node('p','Exporta todos os registros de cada tabela, independentemente de filtros ou paginação. Não exporta chaves, índices nem a estrutura relacional.');detail.className='muted';this.visual.fields.append(detail);
      const update=()=>{
        prefix.parentElement.hidden=scope.value!=='prefix';
        prefix.required=scope.value==='prefix';
        const names=batch.selectTables(objects,scope.value,current,prefix.value);
        preview.textContent=names.length?names.length+' tabela(s): '+names.slice(0,10).join(', ')+(names.length>10?' e mais '+(names.length-10):''):'Nenhuma tabela corresponde à seleção.';
      };
      scope.onchange=update;prefix.oninput=update;update();
    }
    exportDialog(sources,table){
      if(!sources.length)return;
      this.visual.open('Exportar '+(table?'tabela':'resultado'),async()=>{
        if(this.hooks.isProtected?.()&&!await ns.Interaction.confirm('Esta saída tabular não será criptografada. Deseja continuar?',{title:'Exportação sem criptografia',confirmText:'Exportar'}))throw Error('Exportação cancelada.');
        const {name,result}=sources[Number(source.value)](),fmt=format.value;
        const safeName=name.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_')||'dados';
        let data,mime;
        if(fmt==='xlsx'){data=await formats.exportExcel(result);mime='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';}
        else if(fmt==='json'){data=formats.exportJSON(result);mime='application/json;charset=utf-8';}
        else{data=formats.exportDelimited(result,fmt==='csv'?delimiter.value:'\t');mime=fmt==='csv'?'text/csv;charset=utf-8':'text/tab-separated-values;charset=utf-8';}
        download(safeName+'.'+fmt,data,mime);
        this.hooks.message(result.values.length+' registro(s) exportados.','ok');
      },'Exportar');
      const source=label(this.visual.fields,'Conjunto de dados',select(sources.map((_,i)=>[String(i),table?'Tabela selecionada':'Resultado '+(i+1)])));
      const format=label(this.visual.fields,'Formato',select([['xlsx','Excel (.xlsx)'],['csv','CSV (.csv)'],['json','JSON (.json)'],['txt','Texto tabulado (.txt)']]));
      const delimiter=label(this.visual.fields,'Separador CSV',select([[';','Ponto e vírgula (;)'],[',','Vírgula (,)']]));
      delimiter.parentElement.hidden=true;format.onchange=()=>delimiter.parentElement.hidden=format.value!=='csv';
      const note=node('p',table?'Exporta toda a tabela, mesmo registros ainda não carregados.':'Exporta todas as linhas retornadas da consulta selecionada.');note.className='muted';this.visual.fields.append(note);
    }
    importDialog(){
      let data=null;
      this.visual.open('Importar dados',async()=>{
        if(!data)throw Error('Selecione um arquivo válido e aguarde sua leitura.');
        const target=mode.value==='new'?newName.value.trim():existing.value;
        if(!target)throw Error('Informe a tabela de destino.');
        const engine=this.hooks.engine();
        if(mode.value==='existing'){
          const columns=engine.read('PRAGMA table_xinfo('+ns.quoteIdentifier(target)+');').values.filter(r=>!r[6]).map(r=>r[1].toLowerCase());
          const missing=data.columns.filter(c=>!columns.includes(c.toLowerCase()));
          if(missing.length)throw Error('Colunas não existem ou não são editáveis: '+missing.join(', '));
          if(!await ns.Interaction.confirm('Acrescentar '+data.values.length+' registro(s) à tabela '+target+'?',{title:'Importar registros',confirmText:'Importar'}))throw Error('Importação cancelada.');
        }
        const sql=formats.importSQL(data,target,{existing:mode.value==='existing',addId:addId.checked});
        if(!sql.trim())throw Error('Arquivo sem registros.');
        await this.hooks.run(sql,target,true);
        this.hooks.message(data.values.length+' registro(s) importados para '+target+'.','ok');
      },'Importar');
      const input=node('input');input.type='file';input.accept='.csv,.txt,.tsv,.json,.xlsx';label(this.visual.fields,'Arquivo (CSV, TXT, JSON, Excel)',input);
      const importDelimiter=label(this.visual.fields,'Separador CSV/TXT',select([['auto','Detectar automaticamente'],[';','Ponto e vírgula (;)'],[',','Vírgula (,)'],['\t','Tabulação']]));
      const preview=node('p','Selecione um arquivo.');preview.className='muted';this.visual.fields.append(preview);
      const mode=label(this.visual.fields,'Destino',select([['new','Criar uma nova tabela'],['existing','Acrescentar a uma tabela existente']]));
      const newName=node('input');newName.placeholder='Nome da nova tabela';label(this.visual.fields,'Nome da tabela',newName);
      const existing=label(this.visual.fields,'Tabela existente',select(this.hooks.engine().inspect().filter(o=>o.type==='table').map(o=>[o.name,o.name])));
      const addId=node('input');addId.type='checkbox';addId.checked=true;const idLabel=node('label','Adicionar chave primária automática');idLabel.className='checkbox-label';idLabel.prepend(addId);this.visual.fields.append(idLabel);
      function toggle(){existing.parentElement.hidden=mode.value!=='existing';newName.parentElement.hidden=mode.value!=='new';idLabel.hidden=mode.value!=='new';}
      mode.onchange=toggle;toggle();
      input.onchange=async()=>{
        data=null;preview.textContent='Lendo…';el('dialogSubmit').disabled=true;
        try{
          const file=input.files[0];if(!file)throw Error('Nenhum arquivo selecionado.');
          if(file.size>20*1024*1024)throw Error('Limite por arquivo: 20 MB.');
          const ext=file.name.split('.').pop().toLowerCase();
          if(ext==='xlsx') data=await formats.parseExcel(await file.arrayBuffer());
          else if(ext==='json')data=formats.parseJSON(await file.text());
          else if(['csv','txt','tsv'].includes(ext))data=formats.parseDelimited(await file.text(),ext==='tsv'?'\t':importDelimiter.value);
          else throw Error('Formato não suportado.');
          if(data.values.length>20000||data.columns.length>256)throw Error('Limite por importação: 20.000 linhas, 256 colunas.');
          newName.value=file.name.replace(/\.[^.]+$/,'').replace(/[^\p{L}\p{N}_]+/gu,'_')||'Importacao';
          preview.textContent=data.values.length+' registros · '+data.columns.length+' colunas: '+data.columns.join(', ')+(ext==='xlsx'?' · primeira aba':'');
          el('dialogError').textContent='';
        }catch(e){data=null;preview.textContent='Erro: '+e.message;}
        finally{el('dialogSubmit').disabled=false;}
      };
      importDelimiter.onchange=()=>{if(input.files.length)input.onchange();};
      const note=node('p','A primeira linha de CSV/TXT/Excel contém os cabeçalhos; Excel usa a primeira aba. JSON aceita objetos. Importar acrescenta dados em uma única operação.');note.className='muted';this.visual.fields.append(note);
    }
  }
  ns.DataTransfer=DataTransfer;
})(globalThis);
