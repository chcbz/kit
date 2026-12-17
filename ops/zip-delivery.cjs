'use strict';
// Run from a Kit checkout or concatenate after free-zip-handoff.js for a single-file copy.
const fs=require('node:fs');
if(!globalThis.KitPack)require('../tools/bulk/free-zip-handoff.js');
const checker=globalThis.KitPack.find(t=>t.id==='zip-delivery-case-collision-review');

async function regularFile(path){
  if(!fs.statSync(path).isFile())throw Error();
  return fs.openAsBlob(path);
}
async function main(args){
  if(args.length!==2){
    console.error('Usage: node zip-delivery.cjs archive.zip expected-paths.txt');
    return 2;
  }
  const list=await regularFile(args[1]);
  if(!list.size||list.size>560000)throw Error();
  const expectedPaths=new TextDecoder('utf-8',{fatal:true}).decode(await list.arrayBuffer());
  if(!expectedPaths.trim())throw Error();
  const entries=await checker.readZipNames(await regularFile(args[0]));
  const csv=checker.reviewCsv({entries,target:'',expectedPaths});
  process.stdout.write(csv);
  return csv.trimEnd().includes('\n')?1:0;
}
main(process.argv.slice(2)).then(code=>{process.exitCode=code;},()=>{
  console.error('Check incomplete. Use an ordinary single-disk ZIP and a nonempty UTF-8 expected file list. See docs/zip-delivery.md for limits.');
  process.exitCode=2;
});
