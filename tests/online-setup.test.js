import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {makeHeader} from '../scripts/online-setup.mjs';

function fixture(){
 const data=Buffer.alloc(2048);
 data.write('MZ'); data.writeUInt32LE(128,60); data.writeUInt32LE(0x4550,128);
 return data;
}
test('online setup binds the exact version, public repo path, length and digest',()=>{
 const bytes=fixture(),h=makeHeader('owner/Cryon-Client','0.11.37',bytes);
 assert.ok(h.includes('/owner/Cryon-Client/releases/download/v0.11.37/CRYON-CLIENT-Setup-0.11.37.exe'));
 assert.ok(h.includes('EXPECTED_BYTES 2048u'));
 assert.ok(h.includes([...createHash('sha256').update(bytes).digest()].join(',')));
 bytes[777]^=1;
 assert.notEqual(makeHeader('owner/Cryon-Client','0.11.37',bytes),h);
});
test('online setup rejects malformed payloads or release identifiers',()=>{
 for(const repo of ['owner/../app','owner/test?x','owner/"bad',''])assert.throws(()=>makeHeader(repo,'0.11.37',fixture()));
 for(const version of ['latest','1.1.0-rc','../bad'])assert.throws(()=>makeHeader('owner/app',version,fixture()));
 assert.throws(()=>makeHeader('owner/app','0.11.37',Buffer.from('not an installer')));
 const invalid=fixture();invalid[128]=0;
 assert.throws(()=>makeHeader('owner/app','0.11.37',invalid));
});
