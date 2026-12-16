'use strict';
// Node 22. Input stays on stdin; never echo source names, values or syntax excerpts.
require('../tools/bulk/free-json-handoff.js');
const tool=globalThis.KitPack.find(t=>t.id==='json-i-json-duplicate-member-review');
// Split bytes before decoding so a malformed sequence on a later line
// cannot be attributed to the first record in the same stdin chunk.
async function jsonLines(nfc){
  const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
  const pending=[],messages=[];
  let bytes=0,line=1;
  function record(){
    const text=decoder.decode(Buffer.concat(pending));
    pending.length=0;
    const doc=text.endsWith('\r')?text.slice(0,-1):text;
    if(doc.includes('\r'))throw Error();
    for(const hit of tool.duplicatePositions(doc))
      messages.push('duplicate_member '+line+':'+hit.column);
    if(nfc)for(const pair of tool.nfcPairs(doc))
      messages.push('nfc_collision '+line+':'+(pair.first+1)+' '+line+':'+(pair.start+1));
    line++;
  }
  try{
    for await(const chunk of process.stdin){
      bytes+=chunk.length;
      if(bytes>5*1024*1024){
        console.error('Cannot review JSONL input over 5 MiB.');
        return 2;
      }
      let start=0;
      for(let end;(end=chunk.indexOf(10,start))!==-1;start=end+1){
        pending.push(chunk.subarray(start,end));
        record();
      }
      if(start<chunk.length)pending.push(chunk.subarray(start));
    }
    if(pending.length||line===1)record();
  }catch{
    console.error('Cannot review JSONL line '+line+'. Use one UTF-8 JSON value per line, no BOM or blank lines, up to 50,000 UTF-16 units per value and depth 70.');
    return 2;
  }
  // As in document mode, never print a partial report on invalid input.
  if(messages.length)console.log(messages.join('\n'));
  return messages.length?1:0;
}
async function check(){
  const args=process.argv.slice(2);
  if(new Set(args).size!==args.length||args.some(a=>!['--nfc','--lines','--jsonl'].includes(a))){
    console.error('Usage: node check-json-members.cjs [--nfc] [--lines] [--jsonl] < input');
    return 2;
  }
  if(args.includes('--jsonl'))return jsonLines(args.includes('--nfc'));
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
