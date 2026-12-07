(() => {
'use strict';
const fixtureHex='89504e470d0a1a0a0000000d494844520000002000000010080600000077007d590000002749444154789c631009d8f29f126cd34419661875c0a803461d30ea8051078c3a60d40103ed00004949883d101d27680000000049454e44ae426082';
const demo={fictional_left:{x:0,y:0,width:16,height:16,pixelRatio:1},fictional_right:{x:20,y:0,width:16,height:16,pixelRatio:1}};
const fixed={...demo,fictional_right:{...demo.fictional_right,x:16}};
const fixture=JSON.stringify(demo,null,2),repairedFixture=JSON.stringify(fixed,null,2);
const demos=new Set([JSON.stringify(demo),JSON.stringify(fixed)]);
const maxInputChars=1000000;
const size=n=>Number.isInteger(n)&&n>=1&&n<=2147483647;
const offset=n=>n===0||size(n);
const hex=bytes=>Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
function crc32(bytes){
  let crc=0xffffffff;
  for(const byte of bytes){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
  return (crc^0xffffffff)>>>0;
}
const labels={invalid_rect:'has invalid x, y, width or height.',right_edge_outside:'extends beyond the right edge.',bottom_edge_outside:'extends beyond the bottom edge.'};
function pngSize(bytes){
  if(bytes.length!==33||hex(bytes.subarray(0,8))!=='89504e470d0a1a0a')throw Error('Choose a PNG with a complete IHDR header.');
  const header=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(header.getUint32(8)!==13||header.getUint32(12)!==0x49484452)throw Error('The PNG must start with a 13-byte IHDR chunk.');
  if(crc32(bytes.subarray(12,29))!==header.getUint32(29))throw Error('The PNG IHDR checksum is invalid.');
  const width=header.getUint32(16),height=header.getUint32(20);
  if(!size(width)||!size(height))throw Error('PNG IHDR contains invalid dimensions.');
  return {width,height};
}
function indexData(index){
  if(typeof index!=='string'||index.length>maxInputChars||!index.trim())throw Error('Provide the sprite index as local JSON up to 1,000,000 characters.');
  let raw;try{raw=JSON.parse(index.replace(/^\uFEFF/,''));}catch{throw Error('The sprite index is not valid JSON.');}
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Expected one sprite index JSON object.');
  const ids=Object.keys(raw).sort();
  if(!ids.length||ids.length>5000)throw Error('Use a single sprite index containing 1–5,000 entries.');
  return [raw,ids];
}
function captureData(capture){
  let d;try{d=JSON.parse(capture);}catch{throw Error('Open the matching PNG sheet or use the fictional example.');}
  if(!d||!size(d.width)||!size(d.height)||typeof d.fictional!=='boolean')throw Error('The local PNG header summary is invalid. Reopen the image.');
  return d;
}
const realIndexIsFictional=(raw,text)=>text.length<=8192&&demos.has(JSON.stringify(raw));
function inspect({capture,index}){
  const {width,height,fictional}=captureData(capture),[data,ids]=indexData(index);
  if(fictional!==realIndexIsFictional(data,index))throw Error('Use the fictional PNG and index together, or supply both files from the same real export.');
  const findings=[];
  for(const [i,id] of ids.entries()){
    const r=data[id],add=key=>findings.push([i+1,key]);
    if(!r||!offset(r.x)||!offset(r.y)||!size(r.width)||!size(r.height)){add('invalid_rect');continue;}
    if(r.x+r.width>width)add('right_edge_outside');
    if(r.y+r.height>height)add('bottom_edge_outside');
  }
  return {width,height,ids,findings};
}
globalThis.KitPack=[{
 id:'map-sprite-index-png-bounds-check',title:'Map sprite index and PNG sheet bounds check',zh:'地图精灵图索引与 PNG 图集边界核对',
 desc:'Compare sprite index rectangles with the matching PNG sheet dimensions. Find icons with invalid coordinates or rectangles outside the exported sheet, without rendering or fetching the map.',
 zhDesc:'用对应 PNG 图集的像素尺寸核对地图精灵图 JSON，查找坐标无效或裁剪矩形越界的图标，不渲染地图、不联网取图。',
 evidence:['https://maplibre.org/maplibre-style-spec/sprite/#sprite-source-format','https://github.com/SuperManifolds/Turnout/issues/77','https://www.w3.org/TR/png/#11IHDR'],
 fields:[['capture','Local PNG dimensions','{"width":32,"height":16,"fictional":true}','area'],['index','Sprite index JSON',fixture,'area']],
 fixture,repairedFixture,fixtureHex,maxInputChars,offlineInvalidFile:'sprite-sheet-file',discardPriorOnFile:true,
 async readLocal(file){
  if(file.size<33)throw Error('Choose a PNG with a complete IHDR header.');
  const header=new Uint8Array(await file.slice(0,33).arrayBuffer());
  const dims=pngSize(header);
  const fictional=file.size===fixtureHex.length/2&&hex(new Uint8Array(await file.arrayBuffer()))===fixtureHex;
  return JSON.stringify({...dims,fictional});
 },
 validateJsonFile(key,text){if(key==='index')indexData(text);},
 isFictionalRun({capture,index}){try{return captureData(capture).fictional&&realIndexIsFictional(indexData(index)[0],index);}catch{return false;}},
 run(input){
  const {width,height,ids,findings}=inspect(input);
  return ['PNG sheet: '+width+' × '+height+' px. Index entries: '+ids.length+'. Findings: '+findings.length+'.',
    ...findings.slice(0,80).map(([i,key])=>'Sorted entry '+i+' ('+JSON.stringify(ids[i-1]).slice(0,160)+') '+labels[key]),
    ...(findings.length>80?['Showing 80 findings; download the CSV for all positions.']:[]),
    'Rectangles use PNG pixels; pixelRatio is not a multiplier here. The PNG body, icon content, overlap and rendering are not verified.'].join('\n');
 },
 reviewCsv(input){return 'sorted_entry,issue\r\n'+inspect(input).findings.map(row=>row.join(',')+'\r\n').join('');},
 expected:'PNG sheet: 32 × 16 px. Index entries: 2. Findings: 1.\nSorted entry 2 ("fictional_right") extends beyond the right edge.\nRectangles use PNG pixels; pixelRatio is not a multiplier here. The PNG body, icon content, overlap and rendering are not verified.'
}];
})();
