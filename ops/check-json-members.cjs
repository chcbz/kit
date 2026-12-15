'use strict';
// Node 22. Input stays on stdin; never echo source names, values or syntax excerpts.
require('../tools/bulk/free-json-handoff.js');
const tool=globalThis.KitPack.find(t=>t.id==='json-i-json-duplicate-member-review');
async function check(){
  const args=process.argv.slice(2);
  if(new Set(args).size!==args.length||args.some(a=>!['--nfc','--lines'].includes(a))){
    console.error('Usage: node check-json-members.cjs [--nfc] [--lines] < input.json');
    return 2;
  }
  const decoder=new TextDecoder('utf-8',{fatal:true});
  let doc='';
  for await(const chunk of process.stdin){
    doc+=decoder.decode(chunk,{stream:true});
    if(doc.length>50000)throw Error();
  }
  doc+=decoder.decode();
  const exact=tool.duplicatePositions(doc),nfc=args.includes('--nfc')?tool.nfcPairs(doc):[];
  const lines=args.includes('--lines'),starts=[0];
  if(lines)for(const m of doc.matchAll(/\r\n?|\n/g))starts.push(m.index+m[0].length);
  function location(at){
    if(!lines)return at+1;
    let lo=0,hi=starts.length;
    while(hi-lo>1){
      const mid=(lo+hi)>>1;
      if(starts[mid]<=at)lo=mid;else hi=mid;
    }
    return (lo+1)+':'+(at-starts[lo]+1);
  }
  for(const hit of exact)console.log('duplicate_member',location(hit.start));
  for(const pair of nfc)console.log('nfc_collision',location(pair.first),location(pair.start));
  return exact.length||nfc.length?1:0;
}
check().then(code=>{process.exitCode=code;}).catch(()=>{
  console.error('Cannot review input. Use valid UTF-8 JSON, up to 50,000 UTF-16 units and depth 70.');
  process.exitCode=2;
});
