import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';

const repo='Anirbanyt007/CRYON';
const owner=repo.split('/')[0];
const variable='CRYON_UPDATER_PUBLIC_KEY', secret='TAURI_SIGNING_PRIVATE_KEY';
const key=join(homedir(),'.cryon-signing','launcher.key');
function gh(args,input){
  const result=spawnSync('gh',args,{input,encoding:'utf8',windowsHide:true,
    env:{...process.env,GH_HOST:'github.com',GH_PROMPT_DISABLED:'1'}});
  if(result.error||result.status!==0){
    throw Error('gh '+args.slice(0,2).join(' ')+' failed. Check GitHub CLI, login and admin access to '+repo+'.');
  }
  return result.stdout.trim();
}
function list(kind,fields){
  return JSON.parse(gh([kind,'list','--repo',repo,'--json',fields]));
}
function main(){
  if(gh(['api','user','--jq','.login']).toLowerCase()!==owner.toLowerCase())
    throw Error('Run gh auth switch -u '+owner+' and try again.');
  const info=JSON.parse(gh(['repo','view',repo,'--json','nameWithOwner,viewerPermission']));
  if(info.nameWithOwner.toLowerCase()!==repo.toLowerCase()||info.viewerPermission!=='ADMIN')
    throw Error('Expected admin access to '+repo);
  let priv,pub;
  try {priv=readFileSync(key,'utf8').trim(); pub=readFileSync(key+'.pub','utf8').trim();}
  catch {throw Error('Restore your original launcher.key and launcher.key.pub in %USERPROFILE%\\.cryon-signing.');}
  const lines=Buffer.from(pub,'base64').toString().trim().split(/\r?\n/);
  if(!priv||priv===pub||lines.length!==2||!lines[0].startsWith('untrusted comment: minisign public key:')||
     Buffer.from(lines[1],'base64').length!==42)throw Error('Invalid updater files. Restore the original pair.');
  const current=()=>list('variable','name,value').find(x=>x.name===variable)?.value?.trim();
  const hasSecret=()=>list('secret','name').some(x=>x.name===secret);
  const old=current();
  if(old&&old!==pub)throw Error('A different public key is already configured. Nothing changed.');
  const exists=hasSecret();
  if(!old)gh(['variable','set',variable,'--repo',repo],pub);
  if(!exists)gh(['secret','set',secret,'--repo',repo],priv);
  if(current()!==pub||!hasSecret())throw Error('GitHub did not confirm both settings. Try again.');
  console.log('Public variable verified. Signing secret '+(exists?'already existed and was preserved.':'was added.')+' GitHub Actions checks the signing pair during publish.');
}
try{main();}catch(err){console.error(err.message);process.exitCode=1;}
