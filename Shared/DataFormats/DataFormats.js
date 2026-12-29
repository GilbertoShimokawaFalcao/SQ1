/* Independente do DOM: conversão entre conjuntos tabulares e arquivos. */
(function(root){
  'use strict';
  const ns=root.SQCrazy=root.SQCrazy||{};
  const cleanHeaders = headers => {
    const names=headers.map(x=>String(x??'').trim());
    if(!names.length||names.some(n=>!n||n.includes('\0')))throw Error('O arquivo precisa conter nomes de colunas válidos na primeira linha.');
    if(new Set(names.map(n=>n.toLowerCase())).size!==names.length)throw Error('Os nomes das colunas precisam ser únicos.');
    return names;
  };
  function uniqueHeaders(headers){
    const seen=new Set();return headers.map((h,i)=>{const base=String(h||'Coluna_'+(i+1));let name=base,n=2;while(seen.has(name.toLowerCase()))name=base+'_'+n++;seen.add(name.toLowerCase());return name;});
  }
  const blobHex=v=>Array.from(v,b=>b.toString(16).padStart(2,'0')).join('');
  const normalized=value=>{
    if(value==null)return null;
    if(value instanceof Date)return value.toISOString();
    if(value instanceof Uint8Array)return value;
    if(typeof value==='boolean')return value?1:0;
    if(typeof value==='object'){
      if(Object.keys(value).length===1&&typeof value.$blobHex==='string'&&/^(?:[0-9a-f]{2})*$/i.test(value.$blobHex))
        return Uint8Array.from(value.$blobHex.match(/../g)||[],h=>parseInt(h,16));
      return JSON.stringify(value);
    }
    if(typeof value==='number'&&!Number.isFinite(value))throw Error('Número inválido no arquivo.');
    return value;
  };
  function csvRecords(input,delimiter){
    const text=input.replace(/^\uFEFF/,'');
    const rows=[];let row=[],field='',quoted=false,afterQuote=false,started=false;
    for(let i=0;i<text.length;i++){
      const c=text[i];
      if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++;}else{quoted=false;afterQuote=true;}}else field+=c;continue;}
      if(c==='\r'||c==='\n'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);rows.push(row);row=[];field='';started=false;afterQuote=false;continue;}
      if(c===delimiter){row.push(field);field='';started=false;afterQuote=false;continue;}
      if(afterQuote){if(c===' ')continue;throw Error('Separador ausente após aspas no arquivo.');}
      if(c==='"'&&!started){quoted=true;started=true;continue;}
      field+=c;started=true;
    }
    if(quoted)throw Error('Arquivo delimitado contém aspas não fechadas.');
    if(started||field!==''||row.length)rows.push([...row,field]);
    return rows.filter(r=>r.length!==1||r[0]!=='');
  }
  function parseDelimited(text,delimiter='auto'){
    if(delimiter==='auto'){
      let best=null;
      for(const d of ['\t',';',',']){
        try{const rows=csvRecords(text,d),score=rows[0]?.length||0;if(!best||score>best.score)best={rows,score};}catch(_){}
      }
      if(!best)throw Error('Não foi possível ler o arquivo delimitado.');
      return recordsToData(best.rows);
    }
    return recordsToData(csvRecords(text,delimiter));
  }
  function recordsToData(records){
    if(!records.length)throw Error('Arquivo sem dados.');
    const columns=cleanHeaders(records[0]);
    const values=records.slice(1).map((row,i)=>{
      if(row.length>columns.length)throw Error('Linha '+(i+2)+' possui colunas extras.');
      return columns.map((_,j)=>normalized(row[j]??null));
    });
    return {columns,values};
  }
  function parseJSON(text){
    const loaded=JSON.parse(text.replace(/^\uFEFF/,''));
    const rows=Array.isArray(loaded)?loaded:Array.isArray(loaded?.data)?loaded.data:[loaded];
    if(!rows.length||rows.some(r=>!r||typeof r!=='object'||Array.isArray(r)))throw Error('JSON deve conter objetos, preferencialmente um array de objetos.');
    const keys=[...new Set(rows.flatMap(r=>Object.keys(r)))], columns=cleanHeaders(keys);
    return {columns,values:rows.map(r=>keys.map(c=>normalized(Object.hasOwn(r,c)?r[c]:null)))};
  }
  function exportJSON(result){
    const cols=uniqueHeaders(result.columns);
    return JSON.stringify(result.values.map(row=>Object.fromEntries(cols.map((c,i)=>[c,row[i] instanceof Uint8Array?{$blobHex:blobHex(row[i])}:row[i]]))),null,2);
  }
  const printable=value=>value==null?'':value instanceof Uint8Array?'0x'+blobHex(value):String(value);
  const safeSpreadsheetText=v=>typeof v==='string'&&/^\s*[=+@-]/.test(v)?"'"+v:printable(v);
  function exportDelimited(result,delimiter){
    const field=value=>{const s=safeSpreadsheetText(value);return '"'+s.replace(/"/g,'""')+'"';};
    return '\uFEFF'+[result.columns,...result.values].map(r=>r.map(field).join(delimiter)).join('\r\n')+'\r\n';
  }
  async function exportExcel(result,ExcelJS=root.ExcelJS){
    const workbook=new ExcelJS.Workbook(),sheet=workbook.addWorksheet('Dados');
    sheet.addRow(uniqueHeaders(result.columns));
    for(const row of result.values)sheet.addRow(row.map(v=>v instanceof Uint8Array?'0x'+blobHex(v):v));
    sheet.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};
    sheet.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF5140A5'}};
    sheet.views=[{state:'frozen',ySplit:1}];
    sheet.columns.forEach((c,i)=>c.width=Math.max(12,Math.min(48,String(result.columns[i]).length+8)));
    return workbook.xlsx.writeBuffer();
  }
  async function parseExcel(bytes,ExcelJS=root.ExcelJS){
    const workbook=new ExcelJS.Workbook();await workbook.xlsx.load(bytes);
    const sheet=workbook.worksheets[0];if(!sheet)throw Error('A planilha não possui abas.');
    if(sheet.rowCount>20001||sheet.columnCount>256)throw Error('Planilha excede o limite de 20.000 linhas ou 256 colunas.');
    const extract=c=>{
      const v=c.value;
      if(v==null)return null;
      if(v instanceof Date)return v.toISOString();
      if(typeof v==='object'){
        if('formula'in v||'sharedFormula'in v)return normalized(v.result??('='+String(v.formula??v.sharedFormula)));
        if(Array.isArray(v.richText))return v.richText.map(t=>t.text).join('');
        if('text'in v)return v.text;
        if('error'in v)return v.error;
      }
      return normalized(v);
    };
    const width=sheet.getRow(1).cellCount;
    if(!width)throw Error('A primeira linha precisa conter os nomes das colunas.');
    const records=[];
    for(let r=1;r<=sheet.rowCount;r++){
      const data=Array.from({length:width},(_,i)=>extract(sheet.getRow(r).getCell(i+1)));
      if(r===1||data.some(v=>v!==null&&v!==''))records.push(data);
    }
    return recordsToData(records);
  }
  function inferType(values){
    const present=values.filter(v=>v!==null);
    if(present.length&&present.every(v=>v instanceof Uint8Array))return 'BLOB';
    if(present.length&&present.every(v=>typeof v==='number'&&Number.isSafeInteger(v)))return 'INTEGER';
    if(present.length&&present.every(v=>typeof v==='number'))return 'REAL';
    return 'TEXT';
  }
  function importSQL(data,table,{existing=false,addId=true}={}){
    const {identifier,literal}=ns.SqlBuilder;
    const cols=cleanHeaders(data.columns);
    if(data.values.length>20000||cols.length>256)throw Error('Limite por importação: 20.000 linhas e 256 colunas.');
    let sql='';
    if(!existing){
      const used=new Set(cols.map(c=>c.toLowerCase()));let key='Id';while(used.has(key.toLowerCase()))key='SQ'+key;
      const fields=cols.map((name,i)=>identifier(name)+' '+inferType(data.values.map(r=>r[i])));
      if(addId)fields.unshift(identifier(key)+' INTEGER PRIMARY KEY');
      sql='CREATE TABLE '+identifier(table)+' ('+fields.join(', ')+');\n';
    }
    sql+=data.values.map(row=>'INSERT INTO '+identifier(table)+' ('+cols.map(identifier).join(', ')+') VALUES ('+row.map(literal).join(', ')+');').join('\n');
    return sql;
  }
  const api={cleanHeaders,uniqueHeaders,parseDelimited,parseJSON,exportJSON,exportDelimited,exportExcel,parseExcel,inferType,importSQL};
  ns.DataFormats=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(globalThis);
