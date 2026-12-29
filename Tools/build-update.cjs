// Run on develop before merging a public version into main.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const core=require('../Modules/Updater/UpdateCore.js');
const root=path.resolve(__dirname,'..');
const [version,notes='Melhorias e correções do SQ1.']=process.argv.slice(2);
if(!version)throw Error('Uso: node Tools/build-update.cjs 1.0.1 "Notas da versão"');
core.compare(version,version);
if(notes.length>2000)throw Error('Notas muito longas');
fs.writeFileSync(path.join(root,core.VERSION),core.versionSource(version));
const index=path.join(root,'index.html');
const html=fs.readFileSync(index,'utf8');
const marker=/<small id="appVersion" class="app-version">[^<]*<\/small>/;
if(!marker.test(html))throw Error('Marcador de versão não encontrado no HTML.');
fs.writeFileSync(index,html.replace(marker,'<small id="appVersion" class="app-version">v'+version+'</small>'));
function walk(dir){
 return fs.readdirSync(path.join(root,dir),{withFileTypes:true}).flatMap(e=>{
  const p=dir+'/'+e.name;
  if(e.isSymbolicLink())throw Error('Link simbólico não permitido: '+p);
  return e.isDirectory()?walk(p):e.isFile()&&core.allowed(p)?[p]:[];
 });
}
const files=['index.html',...walk('Modules'),...walk('Shared')].sort().map(p=>{
 const b=fs.readFileSync(path.join(root,p));
 return {path:p,size:b.length,sha256:crypto.createHash('sha256').update(b).digest('hex')};
});
const manifest=core.validate({schema:1,product:'SQ1',repository:core.REPO,channel:core.BRANCH,version,notes,files});
fs.writeFileSync(path.join(root,core.MANIFEST),JSON.stringify(manifest,null,2)+'\n');
console.log('Manifesto SQ1 '+version+': '+files.length+' arquivos de aplicação.');
