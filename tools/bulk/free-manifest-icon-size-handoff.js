(() => {
'use strict';
const fixtureHex='89504e470d0a1a0a0000000d494844520000002000000010080600000077007d590000002749444154789c631009d8f29f126cd34419661875c0a803461d30ea8051078c3a60d40103ed00004949883d101d27680000000049454e44ae426082';
const fixture='192x192 32x16',repairedFixture='32x16';
const dimension=n=>Number.isInteger(n)&&n>0&&n<=2147483647;
const hex=bytes=>Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
function readHeader(bytes){
  if(bytes.length!==33)throw Error('Choose a PNG with a complete IHDR header.');
  const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(d.getUint32(0)!==0x89504e47||d.getUint32(4)!==0x0d0a1a0a||d.getUint32(8)!==13||d.getUint32(12)!==0x49484452)
    throw Error('Choose a PNG with a complete IHDR header.');
  let crc=0xffffffff;
  for(let i=12;i<29;i++){
    crc^=bytes[i];
    for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  if(((crc^0xffffffff)>>>0)!==d.getUint32(29))throw Error('The PNG IHDR checksum is invalid.');
  const width=d.getUint32(16),height=d.getUint32(20);
  if(!dimension(width)||!dimension(height))throw Error('The PNG IHDR dimensions are invalid.');
  return {width,height};
}
function readCapture(value){
  let data;try{data=JSON.parse(value);}catch{}
  if(!data||!dimension(data.width)||!dimension(data.height)||typeof data.fictional!=='boolean')
    throw Error('Open the matching local PNG or run the fictional example.');
  return data;
}
const end='Only the IHDR header and its checksum were checked. This does not verify PNG pixels, maskable artwork, or installability.';
async function readManifestChoices(file){
  if(!file.size||file.size>512*1024)throw Error('Choose a nonempty UTF-8 manifest up to 512 KiB.');
  const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
  let parsed;
  try{parsed=JSON.parse(text);}catch{throw Error('The local manifest is not valid JSON.');}
  if(!Array.isArray(parsed?.icons)||!parsed.icons.length||parsed.icons.length>128)
    throw Error('Expected a top-level icons array with 1–128 entries.');
  const choices=parsed.icons.flatMap((icon,i)=>{
    if(typeof icon?.src!=='string'||!icon.src.trim()||icon.src.length>2048)return [];
    if(Object.hasOwn(icon,'sizes')&&(typeof icon.sizes!=='string'||icon.sizes.length>2048))return [];
    return [{position:i+1,src:icon.src,sizes:icon.sizes??null}];
  });
  if(!choices.length)throw Error('No icon has a usable src and sizes declaration.');
  return {choices,ignored:parsed.icons.length-choices.length};
}
globalThis.KitPack=[{
  id:'web-manifest-icon-png-sizes-check',title:'Web App Manifest icon sizes versus PNG dimensions',zh:'Web App 清单图标 sizes 与 PNG 实际尺寸核对',
  desc:'Open a Web App Manifest and choose one icon, or paste its sizes. Compare the declaration with a local PNG header to find missing sizes and malformed tokens, without uploading either file.',
  zhDesc:'打开本地 Web App 清单并选一条图标，或粘贴其 sizes；与本地 PNG 头核对，找出不存在的尺寸和无效标记。文件不上传。',
  evidence:['https://www.w3.org/TR/image-resource/#dom-imageresource-sizes','https://html.spec.whatwg.org/multipage/links.html#rel-icon','https://github.com/AudioBitsStellar/AudioBlocks_Frontend_v1/issues/693'],
  fields:[['capture','Local PNG dimensions','{"width":32,"height":16,"fictional":true}','area'],['sizes','Declared sizes (just the value; leave blank if omitted)',fixture,'area']],
  fixtureHex,fixture,repairedFixture,readManifestChoices,offlineInvalidFile:'manifest-icon-png-file',
  clearExamplePeersWhen:(key,value)=>key==='capture'&&value==='',
  examplePeerFields:['sizes'],preserveEditedExamplePeers:true,
  isFictionalField:(key,value)=>key==='sizes'&&value===fixture,
  async readLocal(file){
    const dims=readHeader(new Uint8Array(await file.slice(0,33).arrayBuffer()));
    const fictional=file.size===fixtureHex.length/2&&hex(new Uint8Array(await file.arrayBuffer()))===fixtureHex;
    return JSON.stringify({...dims,fictional});
  },
  isFictionalRun({capture}){try{return readCapture(capture).fictional;}catch{return false;}},
  run({capture,sizes}){
    const {width,height}=readCapture(capture);
    if(typeof sizes!=='string'||sizes.length>2048)throw Error('Paste one sizes value up to 2,048 characters.');
    const tokens=sizes.split(/[\t\n\f\r ]+/).filter(Boolean);
    if(tokens.length>64)throw Error('Use at most 64 tokens from one icon entry.');
    const actual=width+'x'+height,lines=[];
    let matches=0,findings=0;
    for(const [i,token] of tokens.entries()){
      const prefix='Token '+(i+1)+': ';
      if(/^[Aa][Nn][Yy](?![\s\S])/.test(token)){
        lines.push(prefix+'any describes a scalable icon; this PNG has one fixed canvas.');findings++;
      }else if(!/^[1-9][0-9]*[xX][1-9][0-9]*(?![\s\S])/.test(token)){
        lines.push(prefix+'Malformed size. Use positive ASCII dimensions without leading zeros.');findings++;
      }else if(token.toLowerCase()===actual){
        lines.push(prefix+'matches '+actual+'.');matches++;
      }else{
        lines.push(prefix+'declared dimensions are not present in this PNG.');findings++;
      }
    }
    return ['PNG header: '+width+' × '+height+' px.',
      tokens.length?'Matching declarations: '+matches+'. Findings: '+findings+'.':'No explicit sizes supplied; dimensions were read, but no declaration was compared.',
      ...lines,end].join('\n');
  },
  expected:'PNG header: 32 × 16 px.\nMatching declarations: 1. Findings: 1.\nToken 1: declared dimensions are not present in this PNG.\nToken 2: matches 32x16.\n'+end
}];
})();
