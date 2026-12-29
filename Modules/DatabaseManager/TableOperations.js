/* Operações de tabela independentes do DOM: filtro, paginação, clone e dependências. */
(function(root){
  'use strict';
  const ns=root.SQCrazy, q=ns.quoteIdentifier;
  function builder(){return ns.SqlBuilder;}
  function buildFilter(columns,name,operator,text){
    const column=columns.find(c=>c.name===name);
    if(!column)throw Error('Selecione uma coluna válida.');
    const id=q(column.name),{literal,parse}=builder();
    if(operator==='null')return id+' IS NULL';
    if(operator==='notnull')return id+' IS NOT NULL';
    if(operator==='contains'||operator==='starts'){
      const escaped=String(text).replaceAll('!','!!').replaceAll('%','!%').replaceAll('_','!_');
      return 'CAST('+id+' AS TEXT) LIKE '+literal((operator==='contains'?'%':'')+escaped+'%')+" ESCAPE '!'";
    }
    const op={equals:'=',gt:'>',lt:'<'}[operator];
    if(!op)throw Error('Condição de filtro inválida.');
    return id+' '+op+' '+literal(text===''?'':parse(column,String(text)));
  }
  function buildSortOrder(columns,sort,defaultOrder){
    if(!sort||!columns.some(c=>c.name===sort.name))return defaultOrder;
    const direction=sort.direction==='DESC'?'DESC':'ASC';
    return ' ORDER BY '+q(sort.name)+' '+direction+(defaultOrder?', '+defaultOrder.slice(' ORDER BY '.length):'');
  }
  function buildPageQuery(table,filter,order,loaded,key,last){
    const cursor=key&&Number.isSafeInteger(last)&&loaded>0?q(key)+' > '+builder().literal(last):'';
    const conditions=[filter,cursor].filter(Boolean).map(x=>'('+x+')');
    return 'SELECT * FROM '+q(table)+(conditions.length?' WHERE '+conditions.join(' AND '):'')+order+' LIMIT 10'+(cursor?'':' OFFSET '+Math.max(0,Math.trunc(loaded)))+';';
  }
  function autoKey(engine,table,columns){
    const keys=columns.filter(c=>c.pk);
    if(keys.length!==1||keys[0].type.trim().toUpperCase()!=='INTEGER')return null;
    const indexes=engine.read("SELECT origin FROM pragma_index_list("+builder().literal(table)+") WHERE origin='pk';");
    return indexes.values.length?null:keys[0].name;
  }
  function cloneStatement(table,columns,row,overrides,key){
    const {literal,whereKey}=builder(),fields=columns.filter(c=>!c.hidden&&c.name!==key);
    for(const column of fields.filter(c=>c.pk)){
      if(!Object.hasOwn(overrides,column.name)||overrides[column.name]===null||overrides[column.name]==='')throw Error('Informe uma nova chave para '+column.name+'.');
    }
    const clause=whereKey(columns,row);
    if(!fields.length)return 'INSERT INTO '+q(table)+' DEFAULT VALUES;';
    const values=fields.map(c=>Object.hasOwn(overrides,c.name)?literal(overrides[c.name]):q(c.name));
    return 'INSERT INTO '+q(table)+' ('+fields.map(c=>q(c.name)).join(', ')+') SELECT '+values.join(', ')+' FROM '+q(table)+' WHERE '+clause+';';
  }
  const asObjects=result=>result.values.map(row=>Object.fromEntries(result.columns.map((c,i)=>[c,row[i]])));
  const same=(a,b)=>String(a??'').toLowerCase()===String(b??'').toLowerCase();
  // Conservador: nomes possivelmente referenciados em SQL livre são alertados, não apagados automaticamente.
  function mentions(sql,name){
    const token=String(name).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    return new RegExp('(^|[^\\p{L}\\p{N}_])'+token+'($|[^\\p{L}\\p{N}_])','iu').test(String(sql||''));
  }
  function inspectDependencies(engine,table,column){
    const {literal}=builder(),meta=asObjects(engine.read('PRAGMA table_xinfo('+q(table)+');'));
    const target=meta.find(c=>same(c.name,column));if(!target)throw Error('Coluna não encontrada.');
    const ddl=engine.read('SELECT sql FROM sqlite_schema WHERE type=\'table\' AND name='+literal(table)+';').values[0]?.[0]||'';
    const blockers=[],warnings=[],indexes=[];
    if(target.pk)blockers.push('Chave primária · '+target.name+' (posição '+target.pk+')');
    if(target.hidden)blockers.push('Coluna gerada ou oculta · '+target.name);
    for(const index of asObjects(engine.read('SELECT * FROM pragma_index_list('+literal(table)+');'))){
      const info=asObjects(engine.read('SELECT * FROM pragma_index_xinfo('+literal(index.name)+');'));
      const direct=info.some(c=>c.key===1&&same(c.name,column));
      const sql=engine.read("SELECT sql FROM sqlite_schema WHERE type='index' AND name="+literal(index.name)+';').values[0]?.[0]||'';
      // Expression / partial dependencies cannot be reliably rewritten.
      const indirect=(index.partial||info.some(c=>c.key===1&&c.cid===-2))&&mentions(sql,column);
      if(!direct&&!indirect)continue;
      if(index.origin==='c'&&direct&&!indirect)indexes.push({name:index.name,unique:!!index.unique,sql});
      else blockers.push((index.origin==='pk'?'Índice da chave primária':index.origin==='u'?'Restrição UNIQUE':'Índice parcial ou por expressão')+' · '+index.name);
    }
    for(const object of engine.inspect().filter(o=>o.type==='table')){
      const rows=asObjects(engine.read('SELECT * FROM pragma_foreign_key_list('+literal(object.name)+');'));
      for(const fk of rows){
        if(same(object.name,table)&&same(fk.from,column))blockers.push('FK de saída · '+table+'.'+fk.from+' → '+fk.table+'.'+(fk.to||'PK'));
        if(same(fk.table,table)&&(same(fk.to,column)||(!fk.to&&target.pk)))blockers.push('FK de entrada · '+object.name+'.'+fk.from+' → '+table+'.'+column+' (ON DELETE '+fk.on_delete+')');
      }
    }
    const related=asObjects(engine.read("SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE type IN ('view','trigger') AND sql IS NOT NULL;"));
    for(const obj of related){
      if(same(obj.tbl_name,table)||mentions(obj.sql,table)){
        warnings.push((obj.type==='view'?'View':'Trigger')+' · '+obj.name+' (possível dependência)');
        // Even SELECT * can change a view's projected contract.
        blockers.push('Revise '+obj.type+' '+obj.name+' antes de excluir a coluna.');
      }
    }
    if(/\bCHECK\s*\(|\bGENERATED\b|\bAS\s*\(/i.test(ddl))warnings.push('A tabela contém CHECK ou expressão gerada; o SQLite valida o DDL ao executar.');
    if(target.notnull)warnings.push('A coluna possui NOT NULL.');
    if(target.dflt_value!==null)warnings.push('Valor padrão: '+target.dflt_value);
    return {target,ddl,indexes,blockers:[...new Set(blockers)],warnings:[...new Set(warnings)]};
  }
  function dropColumnSQL(table,col,dependencies,cascade){
    if(dependencies.blockers.length)throw Error('Há dependências estruturais que exigem migração SQL explícita.');
    if(dependencies.indexes.length&&!cascade)throw Error('Confirme a remoção dos índices dependentes.');
    return [...(cascade?dependencies.indexes.map(i=>'DROP INDEX '+q(i.name)+';'):[]),'ALTER TABLE '+q(table)+' DROP COLUMN '+q(col)+';'].join('\n');
  }
  const api={buildSortOrder,buildFilter,buildPageQuery,autoKey,cloneStatement,inspectDependencies,dropColumnSQL};
  ns.TableOperations=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(globalThis);
