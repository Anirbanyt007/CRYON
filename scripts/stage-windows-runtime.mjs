// Ubuntu runs the bridge tests with its own Node. Ship only this Windows x64 build.
import {readFile,copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const file=process.argv[2];
const bytes=await readFile(file);
const expected='48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e';
if(createHash('sha256').update(bytes).digest('hex')!==expected)
  throw Error('Unexpected Windows runtime. Expected nodejs.org v24.24.0 win-x64/node.exe');
await copyFile(file,'src-tauri/resources/node.exe');
