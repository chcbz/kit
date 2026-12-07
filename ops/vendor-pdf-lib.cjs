'use strict';
// Recreate the generated, pinned vendor assets used only by the local box reader.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const url='https://registry.npmjs.org/pdf-lib/-/pdf-lib-1.17.1.tgz';
const expected='V/mpyJAoTsN4cnP31vc0wfNA1+p20evqqnap0KLoRUN0Yk/p3wN52DOEsL4oBFcLdb76hlpKPtzJIgo67j/XLw==';
(async()=>{
 const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(20000)});
 if(!res.ok)throw Error('Package fetch failed: '+res.status);
 const tar=Buffer.from(await res.arrayBuffer());
 if(crypto.createHash('sha512').update(tar).digest('base64')!==expected)throw Error('Pinned package integrity mismatch.');
 const dir=path.resolve(__dirname,'../tools/vendor/pdf-lib-1.17.1');
 fs.mkdirSync(dir,{recursive:true});
 for(const [source,target] of [['package/dist/pdf-lib.min.js','pdf-lib.min.js'],['package/LICENSE.md','LICENSE.md']]){
  const bytes=execFileSync('tar',['-xzOf','-',source],{input:tar,maxBuffer:2*1024*1024});
  fs.writeFileSync(path.join(dir,target),bytes);
  console.log(target,bytes.length,crypto.createHash('sha256').update(bytes).digest('hex'));
 }
})().catch(e=>{console.error(e.message);process.exitCode=1});
