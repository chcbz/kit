'use strict';
// Compare two CSV exports, never raw models. No network calls or file writes.
const fs=require('node:fs');
require('../tools/bulk/free-csv-delivery-handoff.js');
const checker=globalThis.KitPack.find(t=>t.id==='ifc-revision-globalid-inventory-review');

function read(file){
  const info=fs.statSync(file);
  if(!info.isFile()||!info.size||info.size>560000)throw Error();
  return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(fs.readFileSync(file));
}

function main(args){
  if(args.length!==2){
    console.error('Usage: node ops/ifc-inventory.cjs before.csv after.csv');
    return 2;
  }
  try{
    const [before,after]=args.map(read);
    const report=checker.reviewCsv({before,after});
    process.stdout.write(report);
    return report.trimEnd().includes('\n')?1:0;
  }catch{
    console.error('Incomplete IFC inventory comparison. Check two UTF-8 CSVs, headers, limits and input order. See docs/ifc-inventory.md.');
    return 2;
  }
}
process.exitCode=main(process.argv.slice(2));
