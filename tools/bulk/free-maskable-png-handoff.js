(() => {
'use strict';
const outsideHex='89504e470d0a1a0a0000000d494844520000006400000064080600000070e29554000000da49444154789cedd1b10d830000034176c96e8ccc3aa17743f944b993bcc0fb380000000000000000000000e0277dceebfb4fab7b3faa033964d4811c32ea400e197520878c3a9043461dc821a30ee490510772c8a8033964d4811c32ea400e197520878c3a9043461dc821a30ee490510772c8a8033964d4811c32ea400e197520878c3a9043461dc821a30ee490510772c8a8033964d4811c32ea400e197520878c3a9043461dc821a30ee490510772c8a8033964d4811c32ea400e197520878c3a9043461dc821a30ee410000000000000000000000078b31b764b328b4b5d66210000000049454e44ae426082';
const insideHex='89504e470d0a1a0a0000000d494844520000006400000064080600000070e29554000000db49444154789cedd1b10dc340000331efe2dd3272d6717a35ae822b9e04b4c0e9ba0000000000000000000000e038f7e7fb9cb4baf7ab3a9043461dc821a30ee490510772c8a8033964d4811c32ea400e197520878c3a9043461dc821a30ee490510772c8a8033964d4811c32ea400e197520878c3a9043461dc821a30ee490510772c8a8033964d4811c32ea400e197520878c3a9043461dc821a30ee490510772c8a8033964d4811c32ea400e197520878c3a9043461dc821a30ee490510772c8a8033964d4811c32ea400e0100000000000000000000807ffb019d3f328b2390a8220000000049454e44ae426082';
const fixtures=[outsideHex,insideHex],limit=2048;
const whole=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
function pngShape(bytes){
  const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(bytes.length<45||d.getUint32(0)!==0x89504e47||d.getUint32(4)!==0x0d0a1a0a||d.getUint32(8)!==13||d.getUint32(12)!==0x49484452)
    throw Error('Choose a static PNG with a complete IHDR.');
  const width=d.getUint32(16),height=d.getUint32(20);
  if(!whole(width,1,limit)||!whole(height,1,limit))throw Error('Use a PNG at most 2,048 pixels on each side.');
  let p=8,count=0;
  while(p+12<=bytes.length&&++count<=4096){
    const n=d.getUint32(p),type=d.getUint32(p+4),end=p+12+n;
    if(end>bytes.length)throw Error('The PNG has an incomplete chunk.');
    if(type===0x6163544c)throw Error('Animated PNG is not supported; export a static foreground layer.');
    if(type===0x49454e44&&n===0&&end===bytes.length)return {width,height};
    p=end;
  }
  throw Error('Expected one static PNG ending at IEND.');
}
function countAlpha({data},w,h){
  let visible=0,outside=0;
  // Pixel centres, with all lengths multiplied by ten to avoid rounding at the safe circle.
  const radius=4*Math.min(w,h),r2=radius**2;
  for(let y=0;y<h;y++){
    const dy=(10*y+5-5*h)**2;
    for(let x=0;x<w;x++){
      if(!data[(y*w+x)*4+3])continue;
      visible++;
      if((10*x+5-5*w)**2+dy>r2)outside++;
    }
  }
  return {visible,outside};
}
function captured(text){
  let c;try{c=JSON.parse(text);}catch{throw Error('Open a local transparent PNG foreground or run the fictional example.');}
  if(!c||!whole(c.width,1,limit)||!whole(c.height,1,limit)||!whole(c.visible,0,c.width*c.height)||!whole(c.outside,0,c.visible)||typeof c.fictional!=='boolean')
    throw Error('The local PNG summary is invalid. Reopen the foreground.');
  return c;
}
globalThis.KitPack=[{
 id:'maskable-icon-png-foreground-safe-zone',title:'Maskable icon transparent PNG foreground safe-zone check',zh:'Maskable 图标透明 PNG 前景安全区核对',
 desc:'Open a local transparent PNG foreground and count visible pixel centres outside the maskable safe circle. Fully filled PNGs need a separate foreground export or manual bounds.',
 zhDesc:'本地打开透明前景 PNG，统计安全圆外的非透明像素中心。满铺背景无法识别前景，请单独导出前景或手动量矩形。',
 evidence:['https://www.w3.org/TR/appmanifest/#icons-with-maskable-purpose','https://github.com/milliorn/weather-report/issues/357','https://github.com/dutchhackers/codeheroes/issues/280'],
 fields:[['capture','Local foreground pixel summary','{"width":100,"height":100,"visible":2400,"outside":270,"fictional":true}','area']],
 fixtureHex:outsideHex,repairedHex:insideHex,offlineInvalidFile:'maskable-png-file',
 async readLocal(file,canceled=()=>false){
   if(!file.size||file.size>8*1024*1024)throw Error('Choose a static PNG up to 8 MiB.');
   const bytes=new Uint8Array(await file.arrayBuffer()),{width,height}=pngShape(bytes);
   if(canceled())return '';
   if(typeof createImageBitmap!=='function')throw Error('This browser cannot decode local PNG files with this checker. Use the manual bounds check.');
   let bitmap;
   try{bitmap=await createImageBitmap(file,{imageOrientation:'none'});}catch{throw Error('The browser could not decode this PNG.');}
   try{
     if(canceled())return '';
     if(bitmap.width!==width||bitmap.height!==height)throw Error('Decoded PNG dimensions do not match the header.');
     const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
     const context=canvas.getContext('2d',{willReadFrequently:true});
     if(!context)throw Error('This browser does not provide local canvas readback.');
     context.drawImage(bitmap,0,0);
     const counts=countAlpha(context.getImageData(0,0,width,height),width,height);
     const fictional=fixtures.some(s=>s.length===bytes.length*2&&s===Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join(''));
     return JSON.stringify({width,height,...counts,fictional});
   }finally{bitmap.close();}
 },
 isFictionalRun({capture}){try{return captured(capture).fictional;}catch{return false;}},
 run({capture}){
   const {width,height,visible,outside}=captured(capture);
   if(!visible)throw Error('This image has no nontransparent pixels to check.');
   if(visible===width*height)throw Error('Every pixel is nontransparent. Use a separate transparent foreground or the manual bounds check; the tool cannot identify artwork on a filled background.');
   return 'Foreground canvas: '+width+' × '+height+' px.\nNontransparent pixel centres: '+visible+'. Outside the safe circle: '+outside+'.\n'
     +'Uses alpha above zero and a centred circle with radius 40% of the shorter side. This is not an installed icon preview.';
 },
 expected:'Foreground canvas: 100 × 100 px.\nNontransparent pixel centres: 2400. Outside the safe circle: 270.\nUses alpha above zero and a centred circle with radius 40% of the shorter side. This is not an installed icon preview.'
}];
})();
