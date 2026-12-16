(() => {
'use strict';
const header='version https://git-lfs.github.com/spec/v1';
const digest='d4edd244c0a2d85168510865d8c570901df995e6b8f916363a41d124857cb7c9';
const pointer=header+'\noid sha256:'+digest+'\nsize 32\n';
const asset='KIT fictional release asset v1.\n',limit=32*1024*1024;
const basic='artifact: basic Git LFS pointer',unparsed='artifact: LFS-like header, unsupported or noncanonical pointer';
const samplePointer=basic+' (fictional sample)';
const receipt='size 32\nsha256 '+digest;
const alteredReceipt='size 32\nsha256 d9fea63e1f5a44680199339f4251f529167e8493f7d7ed036feee71c9c9636f3';
const fictionalField=(key,value)=>key==='expected'?String(value).trim()===pointer.trim():
  [samplePointer,receipt,alteredReceipt].includes(String(value).trim());
const max=9223372036854775807n;
function size(raw){
  if(!/^(0|[1-9][0-9]{0,18})$/.test(raw)||BigInt(raw)>max)throw Error('Use an exact nonnegative decimal byte count within the Git LFS size range.');
  return raw;
}
function parsePointer(text,allowMissingFinal=false){
  if(allowMissingFinal&&!text.endsWith('\n'))text+='\n';
  if(text.length>=1024)throw Error('Use a basic Git LFS v1 pointer shorter than 1,024 bytes.');
  const [version,oid,declared,empty,...extra]=text.split('\n');
  if(version!==header||!/^oid sha256:[a-f0-9]{64}$/.test(oid??'')||
    !/^size [0-9]+$/.test(declared??'')||empty!==''||extra.length)
    throw Error('Expected a basic v1 pointer: version, lower-case SHA-256 oid, and size, in that order. Legacy and extension pointers are outside scope.');
  return {hash:oid.slice(11),bytes:size(declared.slice(5))};
}
const variants=new Map([
  ['artifact: CRLF pointer','CRLF line endings'],
  ['artifact: Hawser pointer','the legacy Hawser version URL'],
  ['artifact: Hawser CRLF pointer','the legacy Hawser version URL and CRLF line endings']
]);
async function readArtifact(file){
  const initial=new TextDecoder('utf-8',{ignoreBOM:true}).decode(await file.slice(0,1024).arrayBuffer());
  if(/^\uFEFF?version https:\/\/(?:git-lfs|hawser)\.github\.com\/spec\//.test(initial)){
    try{
      if(file.size>=1024)throw Error('Beyond pointer byte limit.');
      const legacy=initial.startsWith('version https://hawser.github.com/spec/v1\n')||
        initial.startsWith('version https://hawser.github.com/spec/v1\r\n');
      const crlf=initial.includes('\r\n');
      // Diagnose only a complete three-line pointer. Never normalize the asset for hashing.
      const normalized=initial.replace(/\r\n/g,'\n');
      parsePointer(legacy?header+normalized.slice(normalized.indexOf('\n')):normalized);
      if(legacy)return crlf?'artifact: Hawser CRLF pointer':'artifact: Hawser pointer';
      if(crlf)return 'artifact: CRLF pointer';
      return initial===pointer?samplePointer:basic;
    }catch{return unparsed;}
  }
  const count='size '+file.size;
  if(file.size>limit||!globalThis.crypto?.subtle)return count;
  const data=await globalThis.crypto.subtle.digest('SHA-256',await file.arrayBuffer());
  return count+'\nsha256 '+Array.from(new Uint8Array(data),b=>b.toString(16).padStart(2,'0')).join('');
}
globalThis.KitPack=[{
  id:'git-lfs-release-artifact-readback',
  title:'Git LFS release artifact or pointer check',zh:'Git LFS 发布文件指针与实物核对',
  desc:'Open one extracted release file locally. Detect a basic Git LFS pointer shipped instead of an asset, or compare the actual bytes and SHA-256 with an expected pointer.',
  zhDesc:'本地检查一份解包后的发布文件：识别错发的 Git LFS 指针，或根据预期指针核对真实文件的字节数与 SHA-256。',
  evidence:['https://github.com/git-lfs/git-lfs/blob/main/docs/spec.md','https://github.com/mapbox/mapbox-navigation-android/issues/7955','https://github.com/haruki7049/RIFF.zig/issues/147'],
  fields:[['expected','Expected basic v1 pointer from the intended commit (optional)',pointer,'area'],
    ['observed','Observed report: size N, then optional sha256 HASH',receipt,'area']],
  quickDemos:{changedByte:{expected:pointer,observed:alteredReceipt},originalByte:{expected:pointer,observed:receipt}},
  fixtureAltered:asset.replace('v1.', 'v2.'),
  fixtureAsset:asset,fixturePointer:pointer,discardPriorOnFile:true,holdFailedFileInputs:true,
  readLfsArtifact:readArtifact,
  validateTextFile(text){parsePointer(text.replace(/\r\n/g,'\n'),true);},
  preserveEditedExamplePeers:true,preserveImportedExamplePeers:true,isFictionalField:fictionalField,
  clearExamplePeersWhen(key,value){return Boolean(String(value).trim())&&!fictionalField(key,value);},
  isFictionalRun({expected,observed}){
    const e=String(expected??'').trim(),o=String(observed??'').trim();
    return (!e||fictionalField('expected',e))&&fictionalField('observed',o);
  },
  run({expected,observed}){
    const e=String(expected??'').replace(/\r\n/g,'\n');
    const o=String(observed??'').trim().replace(/\r\n/g,'\n');
    if(o===basic||o===samplePointer)return 'The selected file is a basic Git LFS v1 pointer, not the materialized asset. Check the packaging step and verify the replacement asset separately.';
    if(variants.has(o))return 'The selected file looks like pointer text with '+variants.get(o)+', not a supported canonical basic v1 pointer. Retrieve the materialized asset and compare its size and SHA-256 before shipping.';
    if(o===unparsed)return 'The selected file starts with an LFS version header, but is not a supported canonical basic v1 pointer. Inspect its raw bytes; do not treat it as a verified asset.';
    const lines=/^size ([0-9]+)(?:\nsha256 ([a-fA-F0-9]{64}))?$/.exec(o);
    if(!lines)throw Error('Open a release file or paste size N and, on the next line, sha256 HASH.');
    const count=size(lines[1]),hash=lines[2]?.toLowerCase();
    if(!e.trim())return (count==='0'?'Observed an empty file; Git LFS passes empty files through unchanged.':'Observed '+count+' bytes.')+
      ' Without an expected pointer, this does not verify content identity.';
    const plan=parsePointer(e,true);
    if(plan.bytes!==count)return 'Byte count differs: pointer declares '+plan.bytes+' bytes; observed '+count+'. The file does not match.';
    if(!hash)return 'Byte count matches. SHA-256 was not checked; the file is not verified.';
    if(plan.hash!==hash)return 'Byte count matches but SHA-256 differs. The file does not match.';
    return 'Byte count and SHA-256 match the expected pointer. This checks this file only, not archive completeness or release provenance.';
  },
  expected:'Byte count and SHA-256 match the expected pointer. This checks this file only, not archive completeness or release provenance.'
}];
})();
