(() => {
'use strict';
const sig=[137,80,78,71,13,10,26,10],limit=32*1024*1024;
const sample={width:100,height:100,phys:[10000,5000,1]};
const fail=message=>{throw Error(message);};
const bounded=(x,max)=>Number.isInteger(x)&&x>=1&&x<=max;
function crc(bytes,start,end){
 let value=-1;
 for(let p=start;p<end;p++){
  value^=bytes[p];
  for(let i=0;i<8;i++)value=(value>>>1)^((value&1)?0xedb88320:0);
 }
 return (value^-1)>>>0;
}
function extract(buffer){
 const bytes=new Uint8Array(buffer),d=new DataView(buffer);
 if(bytes.length<45||bytes.length>limit||!sig.every((x,i)=>bytes[i]===x))fail('Choose a complete PNG no larger than 32 MiB.');
 let p=8,width,height,phys=null,idat=false;
 for(let chunks=0;p<bytes.length&&chunks<10000;chunks++){
  if(bytes.length-p<12)fail('Truncated PNG chunk.');
  const n=d.getUint32(p),type=String.fromCharCode(...bytes.subarray(p+4,p+8)),end=p+n+12;
  if(n>0x7fffffff||end>bytes.length)fail('Chunk length crosses the file boundary.');
  if(p===8&&(type!=='IHDR'||n!==13))fail('Expected one 13-byte IHDR as the first chunk.');
  if(type==='IHDR'||type==='pHYs'||type==='IEND'){
   if((type==='IHDR'&&(p!==8||n!==13))||(type==='pHYs'&&(phys!==null||idat||n!==9))||
      (type==='IEND'&&(n!==0||!idat||end!==bytes.length)))fail('Unexpected size, position or duplicate metadata chunk.');
   if(crc(bytes,p+4,end-4)!==d.getUint32(end-4))fail(type+' CRC mismatch.');
   if(type==='IHDR'){width=d.getUint32(p+8);height=d.getUint32(p+12);}
   if(type==='pHYs')phys=[d.getUint32(p+8),d.getUint32(p+12),bytes[p+16]];
   if(type==='IEND')return {width,height,phys};
  }
  if(type==='IDAT')idat=true;
  p=end;
 }
 fail('Missing complete IEND or PNG exceeds the 10,000-chunk limit.');
}
function capture(text){
 let value;
 try{value=JSON.parse(text);}catch{fail('Open a local PNG or load the fictional example.');}
 if(!bounded(value?.width,0x7fffffff)||!bounded(value?.height,0x7fffffff))fail('Invalid IHDR pixel dimensions.');
 const p=value.phys;
 if(p!==null&&(!Array.isArray(p)||p.length!==3||!bounded(p[0],0xffffffff)||
    !bounded(p[1],0xffffffff)||![0,1].includes(p[2])))fail('pHYs needs positive X and Y densities and unit 0 or 1.');
 return value;
}
const fmt=n=>n.toFixed(3);
const pair=(x,y)=>fmt(x)+' × '+fmt(y)+' mm.';
const gcd=(a,b)=>b?gcd(b,a%b):a;
const rawSample=JSON.stringify(sample);
const expected='Image pixels: 100 × 100.\nPNG declared size: 10.000 × 20.000 mm.\nSingle-DPI size at scale 1: 10.000 × 10.000 mm.\nSingle-DPI minus declared (X × Y): 0.000 × -10.000 mm.\nMetadata and arithmetic only. No pixel decode, physical print, or CAD placement verified.';
globalThis.KitPack=[{
 id:'png-physical-placement-size-review',
 title:'PNG physical placement size: two-axis density vs single DPI',
 zh:'PNG 放置尺寸：横纵像素密度与单 DPI 核对',
 desc:'Open a local PNG and compare its declared width and height in millimetres with a single-DPI import at scale 1. Unitless metadata never supplies a physical size.',
 zhDesc:'本地打开 PNG，核对横纵元数据声明的毫米尺寸与单 DPI、比例 1 的放置值；无单位不推算绝对尺寸。',
 evidence:['https://www.w3.org/TR/png-3/#11pHYs','https://github.com/storytold/pdfcraft/issues/2061','https://github.com/ImageMagick/ImageMagick/issues/8875'],
 fields:[['capture','Local PNG metadata',rawSample,'area'],['dpi','Optional single DPI at scale 1','254','text'],['placed','Optional final figure width in mm (e.g. 89 or 183)','','text'],['target','Optional target PPI for figure placement (default 300 with a final width)','','text']],
 offlineInvalidFile:'png-placement-file',
 async readLocal(file,cancel){
  if(file.size<45||file.size>limit)fail('Choose a complete PNG no larger than 32 MiB.');
  const buffer=await file.arrayBuffer();
  if(cancel?.())return '';
  const result=JSON.stringify(extract(buffer));
  capture(result);
  return result;
 },
 isFictionalRun:({capture:text})=>{
  try{const {width,height,phys}=capture(text);return width===100&&height===100&&
   (phys===null||phys[0]===10000&&phys[1]===5000);}catch{return false;}
 },
 run({capture:text,dpi,placed,target}){
  const {width,height,phys}=capture(text),entered=String(dpi??'').trim();
  const dpiNumber=Number(entered);
  if(entered&&(!/^\d{1,5}(?:\.\d{1,4})?$/.test(entered)||dpiNumber<=0||dpiNumber>10000))
   fail('Single DPI must be a positive decimal at most 10,000, or blank.');
  const out=['Image pixels: '+width+' × '+height+'.'];
  let declared=null;
  if(!phys)out.push('pHYs absent: no declared physical size.');
  else if(phys[2]===0){
   const g=gcd(phys[0],phys[1]);
   out.push('Unitless pHYs: pixel width to height '+phys[1]/g+':'+phys[0]/g+'; no declared physical size.');
  }else{
   declared=[width*1000/phys[0],height*1000/phys[1]];
   out.push('PNG declared size: '+pair(...declared));
  }
  if(entered){
   const guessed=[width*25.4/dpiNumber,height*25.4/dpiNumber];
   out.push('Single-DPI size at scale 1: '+pair(...guessed));
   if(declared)out.push('Single-DPI minus declared (X × Y): '+pair(...guessed.map((v,i)=>v-declared[i])));
  }
  const mm=String(placed??'').trim();
  const goal=String(target??'').trim();
  if(goal&&(!/^[1-9]\d{0,4}$/.test(goal)||Number(goal)>10000))
   fail('Enter a whole target PPI from 1 to 10,000, or leave it blank.');
  const ppi=Number(goal||300);
  // Use integer micrometres. Never round an allowed width up past the limit.
  const pixels=microns=>Math.ceil(microns*ppi/25400);
  if(mm){
   if(!/^\d{1,5}(?:\.\d{1,3})?$/.test(mm)||Number(mm)<=0||Number(mm)>10000)
    fail('Enter a figure width above 0 and at most 10,000 mm, with up to three decimal places.');
   // Round the width requirement up before comparing, not the displayed PPI.
   const microns=Math.round(Number(mm)*1000);
   const needed=pixels(microns);
   out.push('Final width: '+fmt(Number(mm))+' mm. Effective horizontal resolution: '+fmt(width*25400/microns)+' PPI.',
    'At '+ppi+' PPI: need at least '+needed+' px across; '+(needed>width?'short by '+(needed-width)+' px.':'width meets target.'),
    'Width comparison uses the requested placement, not the density tag.');
  }
  if(mm||goal){
   const maxMicrons=Math.floor(width*25400/ppi);
   out.push('Maximum width at '+ppi+' PPI (rounded down): '+fmt(maxMicrons/1000)+' mm.');
   for(const column of [89,183]){
    const required=pixels(column*1000);
    out.push(column+' mm column: '+required+' px needed; '+(width>=required?'fits.':'short by '+(required-width)+' px.'));
   }
   out.push('Uses the entire canvas, including blank margins. No cropping or resampling assumed.');
  }
  return [...out,'Metadata and arithmetic only. No pixel decode, physical print, or CAD placement verified.'].join('\n');
 },
 expected,
}];
})();
