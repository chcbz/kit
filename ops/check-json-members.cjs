'use strict';
// Node 22. Input stays on stdin; never echo source names, values or syntax excerpts.
require('../tools/bulk/free-json-handoff.js');
const tool=globalThis.KitPack.find(t=>t.id==='json-i-json-duplicate-member-review');
async function check(){
  const args=process.argv.slice(2);
  if(args.length>1||(args.length===1&&args[0]!=='--nfc')){
    console.error('Usage: node ops/check-json-members.cjs [--nfc] < input.json');
    return 2;
  }
  const decoder=new TextDecoder('utf-8',{fatal:true});
  let doc='';
  for await(const chunk of process.stdin){
    doc+=decoder.decode(chunk,{stream:true});
    if(doc.length>50000)throw Error();
  }
  doc+=decoder.decode();
  const exact=tool.duplicatePositions(doc),nfc=args.length?tool.nfcPairs(doc):[];
  for(const hit of exact)console.log('duplicate_member',hit.start+1);
  for(const pair of nfc)console.log('nfc_collision',pair.first+1,pair.start+1);
  return exact.length||nfc.length?1:0;
}
check().then(code=>{process.exitCode=code;}).catch(()=>{
  console.error('Cannot review input. Use valid UTF-8 JSON, up to 50,000 UTF-16 units and depth 70.');
  process.exitCode=2;
});
