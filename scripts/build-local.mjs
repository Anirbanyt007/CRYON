// Optional native build. No Actions runner or publishing permissions required.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile,writeFile,cp,copyFile,mkdir,mkdtemp,readdir,rm,access} from 'node:fs/promises';
import {tmpdir,homedir} from 'node:os';
import {join} from 'node:path';
import {feedConfig} from './tauri-feed.mjs';
if(process.platform!=='win32'||process.arch!=='x64')throw Error('Use Windows x64 with x64 Node.js.');
const repo='mamonidas75813-beep/Cryon-Client';
const key=join(homedir(),'.cryon-signing','launcher.key');
await access(key);
const pub=feedConfig(repo,await readFile(key+'.pub','utf8')).pubkey;
const env={...process.env,GITHUB_REPOSITORY:repo,CRYON_RELEASE_REPO:repo,CRYON_UPDATER_PUBLIC_KEY:pub};
delete env.TAURI_SIGNING_PRIVATE_KEY;
const version=(await readFile('VERSION.txt','utf8')).trim();
if(!/^\d+\.\d+\.\d+$/.test(version))throw Error('Invalid version');
const root=process.cwd();
const dest=join(root,'release-out','v'+version);
const work=await mkdtemp(join(tmpdir(),'cryon-'));
function run(program,args,cwd=work,custom=env){
  // npm.cmd is invoked with fixed arguments only.
  const p=spawnSync(program,args,{cwd,env:custom,stdio:'inherit',shell:program==='npm.cmd'});
  if(p.error||p.status!==0)throw Error(program+' failed. Check ONLINE-SETUP.md and the output above.');
}
const node=(...args)=>run(process.execPath,args);
try {
  run('cargo',['--version']); run('py',['-3','--version']);
  for(const cmd of [['run','check'],['test'],['run','check:partners']])run('npm.cmd',cmd,root);
  for(const item of ['assets','configs','modules','src','scripts','tauri','src-tauri','online-setup','VERSION.txt','package.json','package-lock.json','electron-builder.nsis.yml']){
    await cp(join(root,item),join(work,item),{recursive:true,filter:file=>!['target','resources','node_modules'].includes(file.split(/[\\/]/).pop())||!file.startsWith(join(root,'src-tauri'))});
  }
  node('scripts/tauri-feed.mjs','configure');
  node('scripts/configure-release.js',repo,'main',repo,'main');
  node('scripts/prepare-tauri-preview.mjs');
  node('scripts/test-tauri-bridge.mjs');
  run('npm.cmd',['install','--prefix','tools','--ignore-scripts','--no-audit','--no-fund','@tauri-apps/cli@2.13.1']);
  const cli='tools/node_modules/@tauri-apps/cli/tauri.js';
  node(cli,'build','--bundles','nsis','--target','x86_64-pc-windows-msvc');
  const folder=join(work,'src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis');
  const installers=(await readdir(folder)).filter(n=>n.endsWith('-setup.exe'));
  if(installers.length!==1)throw Error('Expected one full Windows installer.');
  const out=join(work,'release-out');
  await mkdir(out);
  const full='CRYON-CLIENT-Setup-'+version+'.exe';
  const small='CRYON-CLIENT-Online-Setup-'+version+'.exe';
  await copyFile(join(folder,installers[0]),join(out,full));
  node('scripts/online-setup.mjs');
  run('py',['-3','-m','pip','install','--target','compiler','--require-hashes','--only-binary=:all:','--no-deps','-r','online-setup/compiler-windows.txt']);
  const zig=join(work,'compiler/ziglang/zig.exe');
  const src=join(work,'online-setup');
  run(zig,['rc','/fo','setup.res','setup.rc'],src);
  run(zig,['cc','-target','x86_64-windows-gnu','-Oz','-s','-municode','-Wl,--subsystem,windows','setup.c','setup.res','-lwinhttp','-lbcrypt','-lcomctl32','-luser32','-o',join(out,small)],src);
  node('scripts/online-setup.mjs','verify');
  run(process.execPath,[cli,'signer','sign','--app-version',version,'release-out/'+full],work,
    {...env,TAURI_SIGNING_PRIVATE_KEY:(await readFile(key,'utf8')).trim(),TAURI_SIGNING_PRIVATE_KEY_PASSWORD:''});
  node('scripts/tauri-feed.mjs','manifest');
  let sums='';
  for(const name of [small,full])sums+=createHash('sha256').update(await readFile(join(out,name))).digest('hex')+'  '+name+'\n';
  await writeFile(join(out,'SHA256SUMS.txt'),sums);
  await mkdir(join(root,'release-out'),{recursive:true});
  await mkdir(dest);
  for(const file of [small,full,full+'.sig','latest.json','SHA256SUMS.txt'])await copyFile(join(out,file),join(dest,file));
  console.log('Local build saved in '+dest+'. Publish all five files together before running Online Setup.');
} finally {
  await rm(work,{recursive:true,force:true,maxRetries:3});
}
