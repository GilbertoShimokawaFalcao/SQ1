/* Editor visual genérico. SQL é gerado com identificadores e valores escapados. */
(function(root){
  'use strict';
  const ns=root.SQCrazy, q=ns.quoteIdentifier;
  const allowedTypes=['TEXT','INTEGER','REAL','NUMERIC','BLOB'];
  const label = name => String(name);
  function identifier(name){
    name=String(name).trim();
    if(!name || name.includes('\0')) throw Error('Informe um nome válido.');
    return q(name);
  }
  function literal(value){
    if(value===null) return 'NULL';
    if(typeof value==='number'){if(!Number.isFinite(value))throw Error('Número inválido.');return String(value);}
    if(value instanceof Uint8Array)return "X'"+Array.from(value,b=>b.toString(16).padStart(2,'0')).join('')+"'";
    return "'"+String(value).replace(/'/g,"''")+"'";
  }
  function parse(column,text){
    if(text==='')return null;
    if(/INT/i.test(column.type)){
      const value=Number(text);
      if(!/^[+-]?\d+$/.test(text.trim())||!Number.isSafeInteger(value))throw Error(column.name+': informe um inteiro válido.');
      return value;
    }
    if(/REAL|FLOA|DOUB|NUMERIC|DECIMAL/i.test(column.type)){
      const value=Number(text.replace(',','.'));
      if(!Number.isFinite(value))throw Error(column.name+': número inválido.');
      return value;
    }
    return text;
  }
  function columnDefinition(name,type,notnull=false,pk=false){
    if(!allowedTypes.includes(type))throw Error('Tipo SQLite não permitido.');
    return identifier(name)+' '+type+(pk?' PRIMARY KEY':'')+(notnull?' NOT NULL':'');
  }
  function createTable(name,columns){
    if(!columns.length)throw Error('Adicione ao menos uma coluna.');
    if(columns.filter(c=>c.pk).length>1)throw Error('Use apenas uma chave primária neste formulário.');
    return 'CREATE TABLE '+identifier(name)+' (\n  '+columns.map(c=>columnDefinition(c.name,c.type,c.notnull,c.pk)).join(',\n  ')+'\n);';
  }
  function buildInsert(table,values){
    const entries=Object.entries(values);
    return 'INSERT INTO '+identifier(table)+(entries.length?' ('+entries.map(([key])=>identifier(key)).join(', ')+') VALUES ('+entries.map(([,value])=>literal(value)).join(', ')+')':' DEFAULT VALUES')+';';
  }
  function whereKey(columns,row){
    const keys=columns.filter(c=>c.pk>0).sort((a,b)=>a.pk-b.pk);
    if(!keys.length||keys.some(c=>row[c.name]===null||row[c.name]===undefined||typeof row[c.name]==='number'&&!Number.isSafeInteger(row[c.name])))throw Error('Registro sem chave primária segura: use o console SQL.');
    return keys.map(c=>identifier(c.name)+' IS '+literal(row[c.name])).join(' AND ');
  }
  const api={identifier,literal,parse,columnDefinition,createTable,buildInsert,whereKey};
  Object.assign(ns,{SqlBuilder:api});
  if(typeof module!=='undefined'&&module.exports){module.exports=api;return;}
  const ops=ns.TableOperations;
  const el=id=>document.getElementById(id);
  const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
  function button(text,handler,cls){const b=node('button',text,cls);b.type='button';b.addEventListener('click',handler);return b;}
  function field(parent,title,options={}){
    const l=node('label',title), input=options.type==='select'?node('select'):node('input');
    if(options.type==='select')for(const value of options.values){const op=node('option',value);op.value=value;input.append(op);}
    else input.type=options.type||'text';
    if(options.value!==undefined)input.value=options.value;
    if(options.placeholder)input.placeholder=options.placeholder;
    if(options.required)input.required=true;
    l.append(input); if(options.hint)l.append(node('small',options.hint));parent.append(l);return input;
  }
  class VisualEditor{
    constructor(hooks){
      this.hooks=hooks;this.table=null;this.columns=[];this.rows=[];this.filter=null;this.filterSQL='';
      this.dialog=el('visualDialog');this.form=el('visualForm');this.fields=el('dialogFields');
      for(const id of ['closeDialog','cancelDialog'])el(id).addEventListener('click',()=>this.dialog.close());
      this.form.addEventListener('submit',async e=>{
        e.preventDefault();if(!this.submit)return;el('dialogError').textContent='';el('dialogSubmit').disabled=true;
        try {await this.submit();this.dialog.close();}
        catch(error){el('dialogError').textContent=error.message;}
        finally{el('dialogSubmit').disabled=false;}
      });
      el('createTable').onclick=()=>this.newTable();
      el('addRow').onclick=()=>this.record();
      el('addColumn').onclick=()=>this.addColumn();
      el('manageColumns').onclick=()=>this.structure();
      el('manageKeys').onclick=()=>this.keysDialog();
      el('visualTitle').addEventListener('dblclick',()=>{if(this.isTable)this.renameTable();});
      el('visualTitle').addEventListener('keydown',e=>{if(e.key==='Enter'&&this.isTable){e.preventDefault();this.renameTable();}});
      el('loadMore').onclick=()=>this.loadPage();
      el('tableFilter').addEventListener('submit',e=>{
        e.preventDefault();
        try{
          const data={name:el('filterColumn').value,operator:el('filterOperator').value,value:el('filterValue').value};
          ops.buildFilter(this.columns,data.name,data.operator,data.value);
          this.filter=data;this.refresh(this.table);
        }catch(error){this.filterError(error.message);}
      });
      el('clearFilter').onclick=()=>{this.resetFilter();this.refresh(this.table);};
      el('filterOperator').onchange=()=>this.updateFilterValue();
      el('visualGrid').addEventListener('scroll',()=>{const g=el('visualGrid');if(g.scrollTop+g.clientHeight>=g.scrollHeight-35)this.loadPage();});
    }
    open(title,submit,submitText='Salvar'){
      el('dialogTitle').textContent=title;el('dialogError').textContent='';
      el('dialogSubmit').textContent=submitText;el('dialogSubmit').hidden=!submit;el('dialogSubmit').disabled=false;
      this.fields.replaceChildren();this.submit=submit;
      if(!this.dialog.open)this.dialog.showModal();
    }
    async run(sql,select=this.table){
      await this.hooks.run(sql,select);
    }
    filterError(text=''){const error=el('filterError');error.textContent=text;error.hidden=!text;}
    updateFilterValue(){el('filterValue').disabled=['null','notnull'].includes(el('filterOperator').value);}
    resetFilter(){this.filter=null;this.filterSQL='';}
    refresh(table){
      const engine=this.hooks.engine();
      if(table!==this.table){this.resetFilter();this.sort=null;}
      this.table=table;this.rows=[];this.loaded=0;this.lastKey=null;this.filterError();
      const object=engine.inspect().find(x=>x.name===table);
      el('visualPanel').hidden=!object;
      if(!object)return;
      const meta=engine.read('PRAGMA table_xinfo('+q(table)+');');
      this.columns=meta.values.map(r=>Object.fromEntries(meta.columns.map((c,i)=>[c,r[i]])));
      const options=el('filterColumn');options.replaceChildren();
      for(const column of this.columns.filter(c=>c.hidden!==1)){const op=node('option',column.name);op.value=column.name;options.append(op);}
      if(this.filter&&!this.columns.some(c=>c.name===this.filter.name))this.resetFilter();
      if(this.filter){options.value=this.filter.name;el('filterOperator').value=this.filter.operator;el('filterValue').value=this.filter.value;}
      else{el('filterOperator').value='contains';el('filterValue').value='';}
      this.updateFilterValue();
      this.filterSQL=this.filter?ops.buildFilter(this.columns,this.filter.name,this.filter.operator,this.filter.value):'';
      this.total=engine.read('SELECT count(*) FROM '+q(table)+';').values[0][0];
      this.count=this.filterSQL?engine.read('SELECT count(*) FROM '+q(table)+' WHERE '+this.filterSQL+';').values[0][0]:this.total;
      this.isTable=object.type==='table';
      this.keys=this.columns.filter(c=>c.pk).sort((a,b)=>a.pk-b.pk);
      this.autoKey=this.isTable?ops.autoKey(engine,table,this.columns):null;
      this.order=this.keys.length?' ORDER BY '+this.keys.map(c=>q(c.name)).join(', '):'';
      // No-PK ordinary tables can paginate by rowid; views/virtual tables may not have it.
      if(!this.order&&this.isTable){
        for(const alias of ['_rowid_','rowid','oid']){
          if(this.columns.some(c=>c.name.toLowerCase()===alias))continue;
          try{engine.read('SELECT '+alias+' FROM '+q(table)+' LIMIT 1');this.order=' ORDER BY '+alias;break;}catch(_){}
        }
      }
      if(this.sort&&!this.columns.some(c=>c.name===this.sort.name))this.sort=null;
      this.order=ops.buildSortOrder(this.columns,this.sort,this.order);
      el('visualTitle').textContent=table;
      el('visualTitle').title=this.isTable?'Duplo clique ou Enter para renomear a tabela':'View';
      el('visualTitle').classList.toggle('renameable',this.isTable);
      el('manageKeys').disabled=!this.isTable;
      this.relations=this.isTable?ns.SchemaRelations.metadata(engine,table):null;
      for(const id of ['addRow','addColumn'])el(id).disabled=!this.isTable;
      const grid=el('visualGrid');grid.replaceChildren();grid.scrollTop=0;
      const tbl=node('table'),head=tbl.createTHead().insertRow();
      this.names=engine.read('SELECT * FROM '+q(table)+' LIMIT 0;').columns;
      this.canEdit=this.isTable&&this.keys.length>0;
      if(this.canEdit)head.append(node('th','Ações'));
      for(const name of this.names){
        const th=node('th'),title=node('span',label(name),'column-title');th.append(title);
        if(this.isTable){
          title.title='Duplo clique para renomear '+name;title.tabIndex=0;
          title.addEventListener('dblclick',()=>this.renameColumn(name));
          title.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();this.renameColumn(name);}});
          this.badges(th,name);
          const relation=button('🔗',()=>this.keysDialog(name),'column-relation');relation.title='Configurar chaves e relações de '+name;relation.setAttribute('aria-label',relation.title);th.append(relation);
          const remove=button('×',()=>this.dropColumn(name),'column-delete');remove.title='Excluir coluna '+name;remove.setAttribute('aria-label','Excluir coluna '+name);th.append(remove);
        }
        const active=this.sort?.name===name;
        const sort=button(active?(this.sort.direction==='ASC'?'↑':'↓'):'↕',()=>{
          this.sort={name,direction:active&&this.sort.direction==='ASC'?'DESC':'ASC'};
          this.refresh(this.table);
        },'column-sort');
        sort.title='Ordenar '+name+' '+(active&&this.sort.direction==='ASC'?'decrescente':'crescente');
        sort.setAttribute('aria-label',sort.title);
        th.setAttribute('aria-sort',active?(this.sort.direction==='ASC'?'ascending':'descending'):'none');
        th.append(sort);head.append(th);
      }
      this.tbody=tbl.createTBody();grid.append(tbl);
      if(!this.count)grid.append(node('div',this.filter?'Nenhum registro corresponde ao filtro.':'Nenhum registro. Insira um registro ou execute SQL.','empty-result'));
      this.loadPage();
    }
    loadPage(){
      if(!this.table||this.loading||this.loaded>=this.count){this.updatePaging();return;}
      this.loading=true;
      try{
        const result=this.hooks.engine().read(ops.buildPageQuery(this.table,this.filterSQL,this.order,this.loaded,this.sort?null:this.autoKey,this.lastKey));
        for(const data of result.values){
          const row=Object.fromEntries(result.columns.map((c,i)=>[c,data[i]]));this.rows.push(row);
          const tr=this.tbody.insertRow(), table=this.table;
          if(this.canEdit){const td=tr.insertCell(),wrap=node('div',undefined,'row-actions');wrap.append(button('Clonar',()=>this.clone(row)),button('Excluir',async()=>{if(!await ns.Interaction.confirm('Excluir este registro?',{title:'Excluir registro',confirmText:'Excluir',danger:true}))return;try{await this.run('DELETE FROM '+q(table)+' WHERE '+whereKey(this.columns,row)+';');}catch(e){await ns.Interaction.alert(e.message);}},'danger'));td.append(wrap);}
          for(const name of this.names){
            const value=row[name],td=tr.insertCell(),col=this.columns.find(c=>c.name===name);
            td.textContent=this.cellText(value);
            if(this.canEdit&&col&&!col.hidden&&!col.pk&&!(value instanceof Uint8Array)&&!/BLOB/i.test(col.type)){
              td.classList.add('editable-cell');td.tabIndex=0;td.title='Duplo clique ou Enter para editar';
              td.addEventListener('dblclick',()=>this.inlineEdit(td,row,col));
              td.addEventListener('keydown',e=>{if(e.target===td&&e.key==='Enter'){e.preventDefault();this.inlineEdit(td,row,col);}});
            }
          }
        }
        this.loaded+=result.values.length;
        if(this.autoKey&&result.values.length)this.lastKey=this.rows[this.rows.length-1][this.autoKey];
        if(!result.values.length)this.count=this.loaded;
      }finally{this.loading=false;this.updatePaging();}
    }
    updatePaging(){
      if(this.count===undefined)return;
      el('visualCount').textContent=this.filter?this.count+' de '+this.total+' registro(s)':this.count+' registro(s)';
      el('pagingStatus').textContent=this.loaded+' de '+this.count+' registros carregados';
      el('loadMore').disabled=this.loaded>=this.count;
    }
    newTable(){
      const rows=[];
      this.open('Criar tabela',async()=>{
        const cols=rows.map(r=>({name:r.name.value,type:r.type.value,pk:r.pk.checked,notnull:r.notnull.checked}));
        const target=tableName.value.trim();await this.run(createTable(target,cols),target);
      },'Criar tabela');
      const tableName=field(this.fields,'Nome da tabela',{required:true,placeholder:'Ex.: Produtos'});
      const wrap=node('div');this.fields.append(wrap);
      const add=(name='',type='TEXT',pk=false)=>{
        const line=node('div',undefined,'column-row');
        const n=field(line,'Nome',{value:name,required:true});
        const t=field(line,'Tipo',{type:'select',values:allowedTypes,value:type});
        const check=(title,checked)=>{const l=node('label',undefined,'checkbox-label'),v=node('input');v.type='checkbox';v.checked=checked;l.append(v,document.createTextNode(title));line.append(l);return v;};
        const p=check('PK',pk),nn=check('Obrig.',false),entry={name:n,type:t,pk:p,notnull:nn};
        rows.push(entry);line.append(button('✕',()=>{rows.splice(rows.indexOf(entry),1);line.remove();}));wrap.append(line);
      };
      add('Id','INTEGER',true);add();this.fields.append(button('+ Adicionar campo',()=>add()));
    }
    addColumn(){
      const table=this.table;
      this.open('Adicionar coluna · '+table,async()=>{
        await this.run('ALTER TABLE '+q(table)+' ADD COLUMN '+columnDefinition(name.value,type.value)+';');
      },'Adicionar coluna');
      const name=field(this.fields,'Nome da coluna',{required:true});
      const type=field(this.fields,'Tipo',{type:'select',values:allowedTypes});
      this.fields.append(node('p','A nova coluna aceita NULL para manter os registros existentes.','muted'));
    }
    structure(){
      const table=this.table;
      this.open('Estrutura · '+table,null);
      for(const col of this.columns){
        const line=node('div',undefined,'schema-row'), info=node('span',col.name);
        info.append(node('small',col.type+(col.pk?' · PK':'')+(col.hidden?' · Gerada':'')+(col.notnull?' · NOT NULL':'')));
        line.append(info);
        if(this.isTable){
          this.badges(info,col.name);
          line.append(button('Renomear',()=>this.renameColumn(col.name)));
          line.append(button('Chaves',()=>this.keysDialog(col.name)));
          line.append(button('Excluir',()=>this.dropColumn(col.name)));
        }
        this.fields.append(line);
      }
      this.fields.append(node('p','Use Chaves para adicionar PK, UNIQUE, AUTOINCREMENT e FK. Restrições complexas exigem migração SQL. O SQLite pode rejeitar exclusão de colunas usadas por restrições, índices ou expressões.','muted'));
    }
    badges(parent,name){
      const m=this.relations;if(!m)return;
      const add=(text,tip)=>{const badge=node('span',text,'key-badge');badge.title=tip;parent.append(badge);};
      const k=m.keys.find(c=>c.name===name);
      if(k)add('🔑 PK','Chave primária · posição '+k.pk);
      for(const u of m.unique.filter(c=>c.includes(name)))add('U','UNIQUE ('+u.join(', ')+')');
      if(m.alias===name){add('ROWID','INTEGER PRIMARY KEY: alias do ROWID interno');if(m.auto)add('AI','AUTOINCREMENT: IDs não reutilizados automaticamente');}
      for(const f of m.foreign.filter(f=>f.from===name))add('🔗 FK','Referência a '+f.table+'.'+(f.to||'PK')+' · ON DELETE '+f.on_delete);
    }
    renameTable(){
      const table=this.table;
      this.open('Renomear tabela · '+table,async()=>{
        const target=next.value.trim();
        if(target===table)return;
        await this.run('ALTER TABLE '+q(table)+' RENAME TO '+identifier(target)+';',target);
      },'Renomear');
      const next=field(this.fields,'Novo nome',{value:table,required:true});
      this.fields.append(node('p','O SQLite atualiza as referências compatíveis de índices, views, triggers e chaves estrangeiras. O banco original será preservado se o comando falhar.','muted'));
      const preview=node('pre',undefined,'sql-preview');this.fields.append(preview);
      const update=()=>{preview.textContent=next.value.trim()?'ALTER TABLE '+q(table)+' RENAME TO '+identifier(next.value)+';':'Informe o novo nome.';};
      next.addEventListener('input',update);update();
    }
    keysDialog(initial){
      const table=this.table,engine=this.hooks.engine(),schema=ns.SchemaRelations;
      const m=schema.metadata(engine,table),available=m.columns.filter(c=>!c.hidden).map(c=>c.name);
      const types=['UNIQUE','Chave primária (PK)','INTEGER PRIMARY KEY AUTOINCREMENT','Chave estrangeira (FK)'];
      const map=['unique','primary','auto','foreign'];
      this.open('Chaves e relacionamentos · '+table,async()=>{
        if(!confirmed.checked)throw Error('Confirme a alteração estrutural.');
        const kind=map[types.indexOf(type.value)],columns=Array.from(local.selectedOptions,o=>o.value);
        const opt={kind,columns};
        if(kind==='foreign'){opt.parent=parent.value;opt.references=JSON.parse(ref.value||'[]');opt.onDelete=del.value;opt.onUpdate=upd.value;}
        const sql=schema.migrate(engine,table,opt);
        await this.run(sql,table);
      },'Aplicar restrição');
      const current=node('div',undefined,'key-summary');this.fields.append(current);
      for(const name of available){const line=node('div');line.append(node('strong',name));this.badges(line,name);current.append(line);}
      this.fields.append(node('p','ROWID é o identificador interno do SQLite. INTEGER PRIMARY KEY é seu alias; AUTOINCREMENT evita a reutilização automática de IDs.','muted'));
      const type=field(this.fields,'Restrições',{type:'select',values:types});
      type.value=initial?types[3]:types[0];
      const l=node('label','Colunas locais (Ctrl/Cmd para selecionar várias, na ordem da tabela)');
      const local=node('select');local.multiple=true;local.size=Math.min(6,Math.max(2,available.length));local.required=true;
      for(const name of available){const o=node('option',name);o.value=name;o.selected=name===(initial||available[0]);local.append(o);}l.append(local);this.fields.append(l);
      const foreign=node('div',undefined,'field-grid');this.fields.append(foreign);
      const targets=engine.inspect().filter(o=>o.type==='table'&&o.name!==table).map(o=>o.name);
      const parent=field(foreign,'Tabela de referência',{type:'select',values:targets});
      const ref=field(foreign,'Chave de referência (ordem correspondente)',{type:'select',values:[]});
      const actions=['NO ACTION','RESTRICT','CASCADE','SET NULL','SET DEFAULT'];
      const del=field(foreign,'ON DELETE',{type:'select',values:actions});
      const upd=field(foreign,'ON UPDATE',{type:'select',values:actions});
      const updateRefs=()=>{ref.replaceChildren();if(!parent.value)return;for(const key of schema.targetKeys(engine,parent.value)){const o=node('option',key.join(' + '));o.value=JSON.stringify(key);ref.append(o);}};
      const hint=node('p','','muted');this.fields.append(hint);
      const update=()=>{const k=map[types.indexOf(type.value)];foreign.hidden=k!=='foreign';hint.textContent=k==='unique'?'Cria um índice UNIQUE. Duplicatas serão rejeitadas.':k==='foreign'?'A chave de destino precisa ser PK ou UNIQUE. CASCADE pode excluir ou alterar registros relacionados em operações futuras.': 'Uma nova PK precisa de valores únicos e não nulos. Uma PK INTEGER pode alterar os ROWIDs internos existentes.';};
      type.addEventListener('change',update);parent.addEventListener('change',updateRefs);updateRefs();update();
      const confirm=node('label',undefined,'checkbox-label'),confirmed=node('input');confirmed.type='checkbox';confirm.append(confirmed,document.createTextNode('Confirmo a alteração estrutural; tenho backup do banco.'));this.fields.append(confirm);
      this.fields.append(node('p','A operação é validada em uma cópia do banco. Tabelas com dependências de entrada, views/triggers ou estruturas especiais exigem migração manual para PK/FK/AI.','muted'));
    }
    cellText(value){return value===null?'NULL':value instanceof Uint8Array?'BLOB ('+value.length+' bytes)':String(value);}
    inlineEdit(td,row,col){
      if(td.querySelector('input'))return;
      const table=this.table,columns=this.columns.slice(),original=row[col.name],input=node('input');
      input.type='text';input.className='inline-input';input.value=original===null?'':String(original);
      input.setAttribute('aria-label','Editar '+col.name);input.title='Enter salva · Esc cancela · vazio grava NULL';
      td.replaceChildren(input);input.focus();input.select();
      let saving=false;
      const cancel=()=>{if(!saving)td.textContent=this.cellText(original);};
      input.addEventListener('blur',cancel);
      input.addEventListener('keydown',async e=>{
        e.stopPropagation();
        if(e.key==='Escape'){e.preventDefault();cancel();return;}
        if(e.key!=='Enter'||saving)return;
        e.preventDefault();
        try{
          const value=parse(col,input.value);
          if(value===original){cancel();return;}
          saving=true;input.disabled=true;
          await this.run('UPDATE '+q(table)+' SET '+q(col.name)+' = '+literal(value)+' WHERE '+whereKey(columns,row)+';');
        }catch(error){saving=false;input.disabled=false;this.filterError(error.message);input.focus();}
      });
    }
    clone(row){
      const table=this.table,columns=this.columns.slice(),key=this.autoKey,controls=[];
      this.open('Clonar registro · '+table,async()=>{
        const overrides=Object.create(null);
        for(const {col,input} of controls)if(col.pk||input.dataset.changed)overrides[col.name]=parse(col,input.value);
        await this.run(ops.cloneStatement(table,columns,row,overrides,key));
      },'Salvar clone');
      const group=node('div',undefined,'field-grid');this.fields.append(group);
      for(const col of columns){
        if(col.hidden||col.name===key)continue;
        const value=row[col.name];
        if(!col.pk&&(value instanceof Uint8Array||/BLOB/i.test(col.type))){group.append(node('p',col.name+': BLOB preservado.','muted'));continue;}
        if(col.pk&&(value instanceof Uint8Array||/BLOB/i.test(col.type))){
          this.fields.append(node('p','Chave BLOB: use o console SQL para clonar.','muted'));el('dialogSubmit').disabled=true;return;
        }
        const input=field(group,label(col.name),{value:col.pk||value===null?'':String(value),required:!!col.pk,placeholder:col.pk?'Informe a nova chave':'',hint:col.pk?'Nova chave primária':col.type});
        input.addEventListener('input',()=>input.dataset.changed='1');controls.push({col,input});
      }
      this.fields.append(node('p',key?'O ID será gerado pelo SQLite; os demais campos serão copiados, salvo alterações feitas aqui. Colunas geradas serão recalculadas.':'Informe a nova chave primária; os demais campos serão copiados, salvo alterações feitas aqui.','muted'));
      this.fields.append(node('p','Restrições UNIQUE e outras validações continuam válidas. Altere os campos únicos antes de salvar, se necessário.','muted'));
    }
    dependencyInfo(report){
      const box=node('div',undefined,'dependency-report');
      const group=(title,items,cls)=>{if(!items.length)return;const section=node('section',undefined,cls);section.append(node('strong',title));const list=node('ul');for(const item of items)list.append(node('li',item));section.append(list);box.append(section);};
      group('Dependências estruturais',report.blockers,'dep-danger');
      group('Índices relacionados',report.indexes.map(i=>i.name+(i.unique?' · UNIQUE':'')),'dep-warning');
      group('Avisos',report.warnings,'dep-warning');
      if(!report.blockers.length&&!report.indexes.length&&!report.warnings.length)box.append(node('p','Nenhuma dependência identificada na inspeção. O SQLite ainda validará a operação.','muted'));
      const details=node('details');details.append(node('summary','Ver DDL atual da tabela'),node('pre',report.ddl));box.append(details);
      this.fields.append(box);
    }
    renameColumn(name){
      const table=this.table,report=ops.inspectDependencies(this.hooks.engine(),table,name);
      this.open('Renomear coluna · '+name,async()=>{
        if(!next.value.trim())throw Error('Informe o novo nome.');
        await this.run('ALTER TABLE '+q(table)+' RENAME COLUMN '+q(name)+' TO '+identifier(next.value)+';');
      },'Renomear coluna');
      const next=field(this.fields,'Novo nome',{value:name,required:true});
      this.fields.append(node('p','O SQLite propaga referências compatíveis. A operação será recusada se deixar o esquema inválido.','muted'));
      this.dependencyInfo(report);
      const sql=node('pre',undefined,'sql-preview');this.fields.append(sql);
      const update=()=>{sql.textContent=next.value.trim()?'ALTER TABLE '+q(table)+' RENAME COLUMN '+q(name)+' TO '+identifier(next.value)+';':'Informe o novo nome.';};
      next.addEventListener('input',update);update();
    }
    dropColumn(name){
      const table=this.table,report=ops.inspectDependencies(this.hooks.engine(),table,name);
      this.open('Excluir coluna · '+name,report.blockers.length?null:async()=>{
        if(!confirmed.checked)throw Error('Confirme a exclusão definitiva da coluna.');
        await this.run(ops.dropColumnSQL(table,name,report,cascade?.checked||false));
      },'Excluir coluna');
      this.fields.append(node('p','Os valores desta coluna serão removidos definitivamente. Exporte um backup antes de continuar.','dep-danger'));
      this.dependencyInfo(report);
      if(report.blockers.length){
        this.fields.append(node('p','Esta alteração exige uma migração SQL explícita que preserve as outras colunas, dados e relacionamentos. O gerenciador não remove automaticamente chaves, restrições, views ou triggers.','muted'));
        const preview=node('pre','ALTER TABLE '+q(table)+' DROP COLUMN '+q(name)+'; -- bloqueado: revise dependências','sql-preview');this.fields.append(preview);
        this.fields.append(button('Preparar comando no console (não executa)',()=>{
          this.dialog.close();this.hooks.prepare(preview.textContent);
        }));
        return;
      }
      const checkbox=(text)=>{const l=node('label',undefined,'checkbox-label');const v=node('input');v.type='checkbox';l.append(v,document.createTextNode(text));this.fields.append(l);return v;};
      const cascade=report.indexes.length?checkbox('Excluir também os índices listados (cascade de índices)'):null;
      const confirmed=checkbox('Confirmo a exclusão definitiva da coluna e seus dados.');
      const sql=node('pre',ops.dropColumnSQL(table,name,report,true),'sql-preview');this.fields.append(sql);
      if(report.indexes.length)this.fields.append(node('p','O SQL acima inclui os índices dependentes. Índices UNIQUE explicitamente criados, se removidos, deixam de garantir unicidade.','muted'));
    }
    record(row=null){
      const table=this.table, columns=this.columns.slice(), controls=[];
      this.open((row?'Editar registro':'Novo registro')+' · '+table,async()=>{
        const values={};
        for(const {col,input,original} of controls){
          if(row&&!input.dataset.changed)continue;
          if(!row&&input.value==='')continue;
          if(original instanceof Uint8Array)continue;
          values[col.name]=parse(col,input.value);
        }
        if(row){
          if(!Object.keys(values).length)return;
          await this.run('UPDATE '+q(table)+' SET '+Object.entries(values).map(([k,v])=>q(k)+' = '+literal(v)).join(', ')+' WHERE '+whereKey(columns,row)+';');
        }else await this.run(buildInsert(table,values));
      });
      const group=node('div',undefined,'field-grid');this.fields.append(group);
      for(const col of columns){
        if(col.hidden||(!row&&col.name===this.autoKey)||(row&&col.pk)||/BLOB/i.test(col.type))continue;
        const value=row?row[col.name]:null;
        if(value instanceof Uint8Array)continue;
        const required=!row&&!!col.notnull&&col.dflt_value===null;
        const input=field(group,label(col.name),{value:value===null?'':String(value),required,placeholder:col.dflt_value!==null?'Padrão: '+col.dflt_value:'',hint:col.type});
        input.addEventListener('input',()=>input.dataset.changed='1');
        controls.push({col,input,original:value});
      }
      this.fields.append(node('p',row?'Campos alterados serão gravados; limpar um campo grava NULL.':'Campos vazios usam o valor padrão ou NULL. Enter salva o registro.','muted'));
    }
  }
  ns.VisualEditor=VisualEditor;
})(globalThis);
