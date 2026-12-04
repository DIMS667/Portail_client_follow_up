import {spawnSync} from 'node:child_process';
import {cpSync,mkdirSync,readFileSync,writeFileSync,readdirSync,rmSync} from 'node:fs';
import {resolve,relative} from 'node:path';
import {createHash} from 'node:crypto';
const racine=resolve(import.meta.dirname,'..');
const cible=resolve(racine,'../plateforme-courtage-demo/public/saisie-client');
if(!cible.endsWith('plateforme-courtage-demo\\public\\saisie-client')&&!cible.endsWith('plateforme-courtage-demo/public/saisie-client'))throw new Error('Destination de publication inattendue');
const resultat=spawnSync(process.execPath,['node_modules/vite/bin/vite.js','build','--config','vite.saisie.config.ts'],{cwd:racine,stdio:'inherit'});
if(resultat.status!==0)process.exit(resultat.status??1);
mkdirSync(cible,{recursive:true});
// Seuls les anciens fichiers générés de cette entrée sont remplacés.
const assets=resolve(cible,'assets');
mkdirSync(assets,{recursive:true});
for(const nom of readdirSync(assets))if(/^saisie-client-[A-Za-z0-9_-]+\.(js|css)$/.test(nom))rmSync(resolve(assets,nom));
cpSync(resolve(racine,'dist-saisie'),cible,{recursive:true});
function sourcesDans(dossier){
 return readdirSync(resolve(racine,dossier),{withFileTypes:true}).flatMap(entree=>{
  const chemin=`${dossier}/${entree.name}`;
  return entree.isDirectory()?sourcesDans(chemin):/\.(tsx?|css|json)$/.test(entree.name)?[chemin]:[];
 });
}
const sources=[...sourcesDans('src'),'saisie-client.html','vite.saisie.config.ts','package.json'].sort();
const empreintes=Object.fromEntries(sources.map(p=>[p,createHash('sha256').update(readFileSync(resolve(racine,p))).digest('hex')]));
writeFileSync(resolve(cible,'sources.json'),JSON.stringify({origine:'Formulaires du portail client FOLLOW-UP',sha256:empreintes},null,2));
mkdirSync(resolve(cible,'images'),{recursive:true});
for(const nom of ['insurance-auto.webp','insurance-health.webp','public-role-advisor.webp','insurance-travel.webp','insurance-home.webp','insurance-business.webp','public-entrepreneur-640.webp'])cpSync(resolve(racine,'public/images',nom),resolve(cible,'images',nom));
console.log(`Formulaires clients exportés vers ${relative(racine,cible)}`);
