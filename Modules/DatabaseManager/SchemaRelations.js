/* SQLite schema operations. Rebuild only when dependencies can be preserved. */
(function(root){
  'use strict';
  const ns=root.SQCrazy,q=ns.quoteIdentifier;
  const lit=value=>"'"+String(value).replace(/'/g,"''")+"'";
  const objects=r=>r.values.map(v=>Object.fromEntries(r.columns.map((c,i)=>[c,v[i]])));
  const read=(e,s)=>objects(e.read(s));
  const cols=(e,t)=>read(e,'PRAGMA table_xinfo('+q(t)+')');
  const indexes=(e,t)=>read(e,'SELECT * FROM pragma_index_list('+lit(t)+')');
  const fks=(e,t)=>read(e,'SELECT * FROM pragma_foreign_key_list('+lit(t)+')');
  const ddl=(e,t)=>e.read("SELECT sql FROM sqlite_schema WHERE type='table' AND name="+lit(t)).values[0]?.[0]||'';
  const same=(a,b)=>String(a).toLowerCase()===String(b).toLowerCase();
  const indexCols=(e,i)=>read(e,'SELECT * FROM pragma_index_xinfo('+lit(i.name)+')').filter(c=>c.key===1);
  function metadata(e,t){
    const columns=cols(e,t),sql=ddl(e,t),keys=columns.filter(c=>c.pk).sort((a,b)=>a.pk-b.pk);
    const ix=indexes(e,t),alias=ns.TableOperations.autoKey(e,t,columns);
    const unique=ix.filter(i=>i.unique&&!i.partial).map(i=>indexCols(e,i).map(c=>c.name)).filter(c=>c.every(Boolean));
    const foreign=fks(e,t);
    return {columns,keys,alias,auto:!!alias&&/\bAUTOINCREMENT\b/i.test(unquoted(sql)),unique,foreign};
  }
  // Lexer preserves quoted names/strings and nested expressions, not SQL comments.
  function unquoted(s){return s.replace(/"(?:[^"]|"")*"|'(?:[^']|'')*'|`(?:[^`]|``)*`|\[[^\]]*\]/g,' ');}
  function splitDDL(sql){
    if(/--|\/\*/.test(sql))throw Error('DDL com comentários: utilize uma migração SQL manual.');
    let start=-1,end=-1,depth=0,last=0,parts=[];
    for(let i=0;i<sql.length;i++){
      const c=sql[i];if(['"',"'","`",'['].includes(c)){
        const close=c==='['?']':c;
        while(++i<sql.length){if(sql[i]===close){if(close!==']'&&sql[i+1]===close){i++;continue;}break;}}
        continue;
      }
      if(c==='('){if(depth++===0){start=i;last=i+1;}}
      else if(c===')'){if(--depth===0){end=i;parts.push(sql.slice(last,i).trim());break;}}
      else if(c===','&&depth===1){parts.push(sql.slice(last,i).trim());last=i+1;}
    }
    if(start<0||end<0||!/^\s*CREATE\s+TABLE\b/i.test(sql)||!/^\s*;?\s*$/.test(sql.slice(end+1)))throw Error('Formato de tabela não suportado pelo editor visual.');
    return parts;
  }
  function keyList(e,t,names){
    const all=cols(e,t);if(!names.length||new Set(names).size!==names.length||names.some(n=>!all.some(c=>c.name===n&&!c.hidden)))throw Error('Selecione colunas válidas e distintas.');
    return names.map(n=>all.find(c=>c.name===n));
  }
  const list=names=>names.map(q).join(', ');
  function uniqueSQL(e,t,names){
    keyList(e,t,names);
    const stem='sq1_unique_'+t+'_'+names.join('_');let name=stem,i=1;
    while(e.read('SELECT 1 FROM sqlite_schema WHERE name='+lit(name)+' COLLATE NOCASE').values.length)name=stem+'_'+i++;
    return 'CREATE UNIQUE INDEX '+q(name)+' ON '+q(t)+' ('+list(names)+');';
  }
  function targetKeys(e,t){
    const m=metadata(e,t);return [m.keys.map(c=>c.name),...m.unique].filter(k=>k.length).filter((k,i,a)=>a.findIndex(v=>JSON.stringify(v)===JSON.stringify(k))===i);
  }
  function migrate(e,t,options){
    const m=metadata(e,t),names=options.columns||[],selected=keyList(e,t,names),sql=ddl(e,t);
    if(options.kind==='unique')return uniqueSQL(e,t,names);
    const info=read(e,'SELECT * FROM pragma_table_list WHERE schema=\'main\' AND name='+lit(t))[0];
    if(!info||info.type!=='table'||info.wr||info.strict||m.columns.some(c=>c.hidden))throw Error('Tabela virtual, STRICT, WITHOUT ROWID ou com coluna gerada: use migração SQL manual.');
    // Dropping a referenced parent can fire CASCADE; never do it in this editor.
    for(const o of e.inspect().filter(o=>o.type==='table')){
      if(fks(e,o.name).some(f=>same(f.table,t)))throw Error('A tabela possui chaves estrangeiras de entrada ('+o.name+'). Use uma migração SQL manual para preservar os vínculos.');
    }
    if(read(e,"SELECT name FROM sqlite_schema WHERE type IN ('view','trigger')").length)throw Error('Há views ou triggers no banco. Para preservar todas as dependências, use uma migração SQL manual.');
    const parts=splitDDL(sql);let newAlias=m.alias;
    if(options.kind==='primary'||options.kind==='auto'){
      if(options.kind==='auto'&&(selected.length!==1||selected[0].type.trim().toUpperCase()!=='INTEGER'))throw Error('AUTOINCREMENT exige uma única coluna declarada INTEGER.');
      if(m.keys.length){
        if(options.kind!=='auto'||m.alias!==names[0]||m.auto)throw Error('A tabela já possui chave primária. Não é possível adicionar outra.');
        // SQLite requires the inline INTEGER PRIMARY KEY spelling for AUTOINCREMENT.
        const i=selected[0].cid;
        if(!/\bINTEGER\s+PRIMARY\s+KEY\s*$/i.test(unquoted(parts[i]||'')))throw Error('A chave existente não usa a forma simples INTEGER PRIMARY KEY; use migração manual.');
        parts[i]+=' AUTOINCREMENT';
      }else{
        if(e.read('SELECT 1 FROM '+q(t)+' WHERE '+names.map(n=>q(n)+' IS NULL').join(' OR ')+' LIMIT 1').values.length)throw Error('A chave primária não pode conter NULL. Preencha os valores primeiro.');
        if(selected.length===1&&selected[0].type.trim().toUpperCase()==='INTEGER'){
          if(e.read('SELECT 1 FROM '+q(t)+' WHERE typeof('+q(names[0])+") <> 'integer' LIMIT 1").values.length)throw Error('O ID contém valores que não são inteiros.');
          newAlias=names[0];
        }
        if(options.kind==='auto'){
          // Append inline constraint to original column definition. Existing column constraints are retained.
          parts[selected[0].cid]+=' PRIMARY KEY AUTOINCREMENT';
        }else{
          parts.push('PRIMARY KEY ('+list(names)+')');
          if(!newAlias)parts.push('CHECK ('+names.map(n=>q(n)+' IS NOT NULL').join(' AND ')+')');
        }
      }
    }else if(options.kind==='foreign'){
      const parent=options.parent,refs=options.references||[];
      if(!parent||same(parent,t)||!e.inspect().some(o=>o.type==='table'&&o.name===parent))throw Error('Selecione outra tabela válida; autorreferência exige SQL manual.');
      keyList(e,parent,refs);
      if(refs.length!==names.length||!targetKeys(e,parent).some(k=>JSON.stringify(k)===JSON.stringify(refs)))throw Error('A referência precisa corresponder à chave primária ou UNIQUE completa, na mesma ordem.');
      const actions=['NO ACTION','RESTRICT','CASCADE','SET NULL','SET DEFAULT'];
      const del=options.onDelete||'NO ACTION',upd=options.onUpdate||'NO ACTION';
      if(!actions.includes(del)||!actions.includes(upd))throw Error('Ação de FK inválida.');
      parts.push('FOREIGN KEY ('+list(names)+') REFERENCES '+q(parent)+' ('+list(refs)+') ON DELETE '+del+' ON UPDATE '+upd);
    }else throw Error('Operação desconhecida.');
    const tmp='__sq1_migration_'+Date.now()+'_'+Math.random().toString(36).slice(2);
    const explicit=read(e,"SELECT sql FROM sqlite_schema WHERE type='index' AND tbl_name="+lit(t)+" AND sql IS NOT NULL").map(o=>o.sql);
    const fields=m.columns.map(c=>c.name);
    if(!newAlias){
      const alias=['_rowid_','rowid','oid'].find(a=>!fields.some(c=>same(c,a)));
      if(!alias)throw Error('ROWID oculto por nomes de colunas; use SQL manual.');
      fields.unshift(alias);
    }
    const oldSeq=m.auto?e.read('SELECT CAST(seq AS TEXT) FROM sqlite_sequence WHERE name='+lit(t)).values[0]?.[0]:null;
    const statements=['CREATE TABLE '+q(tmp)+' (\n  '+parts.join(',\n  ')+'\n);',
      'INSERT INTO '+q(tmp)+' ('+list(fields)+') SELECT '+list(fields)+' FROM '+q(t)+';',
      'DROP TABLE '+q(t)+';','ALTER TABLE '+q(tmp)+' RENAME TO '+q(t)+';',...explicit.map(s=>s+';')];
    if(oldSeq!==null&&oldSeq!==undefined&&/^\d+$/.test(oldSeq)){
      statements.push('UPDATE sqlite_sequence SET seq=max(seq,'+oldSeq+') WHERE name='+lit(t)+';',
        'INSERT INTO sqlite_sequence(name,seq) SELECT '+lit(t)+','+oldSeq+' WHERE NOT EXISTS (SELECT 1 FROM sqlite_sequence WHERE name='+lit(t)+');');
    }
    const guard=q(tmp+'_check');
    statements.push('CREATE TEMP TABLE '+guard+' (violations INTEGER CHECK(violations=0));',
      'INSERT INTO '+guard+' SELECT count(*) FROM pragma_foreign_key_check('+lit(t)+');','DROP TABLE '+guard+';');
    return statements.join('\n');
  }
  const api={metadata,targetKeys,migrate,uniqueSQL};
  ns.SchemaRelations=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(globalThis);
