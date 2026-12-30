import {createHash} from 'node:crypto';
import {readFile,writeFile,stat} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

export function makeHeader(repo,version,bytes){
  if(!/^[a-zA-Z0-9_-]+\/[a-zA-Z0-9_.-]+$/.test(repo)||repo.includes('..'))throw Error('Invalid repository');
  if(!/^\d{1,7}\.\d{1,7}\.\d{1,7}$/.test(version))throw Error('Invalid version');
  if(bytes.length < 1024 || bytes.length > 512*1024*1024 || bytes.toString('ascii',0,2)!=='MZ')throw Error('Invalid payload');
  const pe=bytes.readUInt32LE(60);
  if(pe>bytes.length-24||bytes.readUInt32LE(pe)!==0x4550)throw Error('Expected Windows PE');
  const digest=createHash('sha256').update(bytes).digest();
  return [
    '#define APP_VERSION L"'+version+'"',
    '#define REQUEST_PATH L"/'+repo+'/releases/download/v'+version+'/CRYON-CLIENT-Setup-'+version+'.exe"',
    '#define EXPECTED_BYTES '+bytes.length+'u',
    'static const unsigned char expected_hash[32]={'+[...digest].join(',')+'};',''
  ].join('\n');
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const version=(await readFile('VERSION.txt','utf8')).trim();
  if(version!==JSON.parse(await readFile('package.json','utf8')).version)throw Error('Version mismatch');
  const header=makeHeader(process.env.GITHUB_REPOSITORY,version,await readFile('release-out/CRYON-CLIENT-Setup-'+version+'.exe'));
  const file='online-setup/payload.h';
  if(process.argv[2]==='verify'){
    if(await readFile(file,'utf8')!==header)throw Error('Installer changed after packaging');
    const online='release-out/CRYON-CLIENT-Online-Setup-'+version+'.exe';
    const {size}=await stat(online);
    if(size>7000000)throw Error('Online Setup exceeds 7 MB');
    const image=await readFile(online);
    const pe=image.readUInt32LE(60);
    if(image.readUInt32LE(pe)!==0x4550||image.readUInt16LE(pe+4)!==0x8664||image.readUInt16LE(pe+24+68)!==2)throw Error('Expected x64 Windows GUI executable');
    const digest=createHash('sha256').update(await readFile('release-out/CRYON-CLIENT-Setup-'+version+'.exe')).digest();
    if(!image.includes(digest)||!image.includes(Buffer.from('/'+process.env.GITHUB_REPOSITORY+'/releases/download/v'+version+'/CRYON-CLIENT-Setup-'+version+'.exe','utf16le')))throw Error('Incorrect setup binding');
    console.log('Online Setup verified: '+size+' bytes');
  } else await writeFile(file,header);
}
