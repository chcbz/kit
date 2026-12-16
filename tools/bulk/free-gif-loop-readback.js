(()=>{
'use strict';
const limit=8*1024*1024;
// Two 1×1 indexed images. Only the optional loop extension differs across fixtures.
const head=[71,73,70,56,57,97,1,0,1,0,128,0,0,0,0,0,255,255,255];
const frame=(pixel)=>[33,249,4,4,10,0,0,0,44,0,0,0,0,1,0,1,0,0,2,2,pixel,1,0];
const loop=n=>[33,255,11,78,69,84,83,67,65,80,69,50,46,48,3,1,n&255,n>>8,0];
const fixtures=[null,0,2].map(n=>[...head,...(n===null?[]:loop(n)),...frame(68),...frame(76),59]);
fixtures.push([...head,...loop(0),...frame(68),...loop(2),...frame(76),59]);
// 2×1 logical screen. Paint left white, paint it black, then paint right white.
// Frame two either keeps black or restores the white underneath it.
const tile=(x,pixel,method)=>{const bytes=frame(pixel);bytes[3]=method<<2;bytes[9]=x;return bytes;};
const disposalFixtures=[1,3].map(n=>[...head.slice(0,6),2,...head.slice(7),
 ...tile(0,76,1),...tile(0,68,n),...tile(1,76,1),59]);
function inspect(b,readDisposal=false){
 const text=(i,n)=>String.fromCharCode(...b.subarray(i,i+n));
 const version=text(0,6);
 if(b.length<14||!['GIF87a','GIF89a'].includes(version))throw Error('Open a GIF87a or GIF89a file.');
 let i=13,images=0,invalid=0,pending=null;const counts=[],rectangles=[],locations=[];
 const word=j=>b[j]+256*b[j+1];
 function skip(n){if(i+n>b.length)throw Error('GIF ends inside a block.');i+=n;}
 function byte(){skip(1);return b[i-1];}
 function sequence(){
   let length=0,start=i+1,parts=0;
   for(let n=byte();n;n=byte()){skip(n);length+=n;parts++;}
   return {length,start,parts};
 }
 const colorSize=flag=>flag&128?3*(2<<(flag&7)):0;
 skip(colorSize(b[10]));
 for(;;){
   const offset=i,marker=byte();
   if(marker===59)break;
   if(marker===44){
     const start=i;
     skip(9);
     skip(colorSize(b[i-1]));
     skip(1); // Minimum LZW code size, not decoding image data.
     if(!sequence().length)throw Error('An image block has no image data.');
     if(++images>10000)throw Error('Use a GIF with up to 10,000 image blocks.');
     if(readDisposal){
       if(images>5000)throw Error('Review a GIF with up to 5,000 image blocks.');
       rectangles.push([word(start),word(start+2),word(start+4),word(start+6),pending]);
       pending=null;
     }
   }else if(marker===33){
     const label=byte();
     if(label===255){
       const n=byte(),name=text(i,n);
       skip(n);
       if(!n)throw Error('GIF application extension has no identifier.');
       const data=sequence();
       if(name==='NETSCAPE2.0'||name==='ANIMEXTS1.0'){
         const count=data.parts===1&&data.length===3&&b[data.start]===1?word(data.start+1):null;
         locations.push({name,offset,images,count});
         if(count===null)invalid++;
         else counts.push(count);
         if(counts.length+invalid>128)throw Error('Use a GIF with up to 128 loop extensions.');
       }
     }else if(readDisposal&&label===249){
       if(pending!==null)throw Error('Two graphic controls precede one rendering block.');
       if(byte()!==4)throw Error('Expected a four-byte GIF graphic control.');
       const flag=byte();
       skip(3);
       if(byte()!==0)throw Error('Expected a GIF graphic control terminator.');
       pending=(flag>>2)&7;
     }else{
       sequence();
       // Plain Text is another graphic rendering block. A comment or
       // application extension does not consume the graphic control.
       if(readDisposal&&label===1)pending=null;
     }
   }else throw Error('Unexpected GIF block marker.');
 }
 if(!images)throw Error('This GIF has no image blocks.');
 if(readDisposal)return {screen:[word(6),word(8)],rectangles,fictional:disposalFixtures.some(a=>a.length===b.length&&a.every((v,j)=>b[j]===v))};
 return {version,images,counts,invalid,locations,trailing:b.length-i,
   fictional:fixtures.some(a=>a.length===b.length&&a.every((v,j)=>b[j]===v))};
}
function summary(capture){
 let s;try{s=JSON.parse(capture);}catch{throw Error('Open a local GIF or use the fictional example.');}
 const int=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max;
 if(!s||!['GIF87a','GIF89a'].includes(s.version)||!int(s.images,10000)||s.images===0||
    !Array.isArray(s.counts)||!int(s.invalid,128)||s.counts.length+s.invalid>128||
    !s.counts.every(n=>int(n,65535))||!int(s.trailing,limit)||typeof s.fictional!=='boolean')
   throw Error('Invalid GIF summary. Open the file again.');
 if(!Array.isArray(s.locations)||s.locations.length!==s.counts.length+s.invalid||
    !s.locations.every(r=>r&&['NETSCAPE2.0','ANIMEXTS1.0'].includes(r.name)&&int(r.offset,limit-1)&&int(r.images,s.images)&&
       (r.count===null||int(r.count,65535)))||
    s.locations.filter(r=>r.count!==null).map(r=>r.count).join(',')!==s.counts.join(','))
   throw Error('Invalid loop locations. Open the GIF again.');
 return s;
}
const loopExample=i=>({capture:JSON.stringify(inspect(Uint8Array.from(fixtures[i])))});
const scope='Reads file declarations only; viewers may ignore or override them. Pixel data is not decoded.';
const disposalNames=['unspecified (0)','keep (1)','restore to background (2)','restore to previous (3)'];
const disposalScope='Reads GIF image blocks and their graphic control declarations. Does not decode pixels or predict a viewer.';
// Geometry only: compare consecutive image descriptors, not a loop seam.
function keptAreas(screen,rectangles){
 const inside=([x,y,w,h])=>x+w<=screen[0]&&y+h<=screen[1];
 const overlap=(a,w,b,v)=>Math.max(0,Math.min(a+w,b+v)-Math.max(a,b));
 const notes=[];
 for(let i=0;i+1<rectangles.length;i++){
   const a=rectangles[i],b=rectangles[i+1];
   if(a[4]!==1)continue;
   const label='Image '+(i+1)+' → '+(i+2)+': ';
   if(!inside(a)||!inside(b)){
     notes.push(label+'outside logical screen; comparison skipped.');
     continue;
   }
   const area=a[2]*a[3]-overlap(a[0],a[2],b[0],b[2])*overlap(a[1],a[3],b[1],b[3]);
   if(area)notes.push(label+area+(area===1?' pixel':' pixels')+' outside the next rectangle.');
 }
 return 'Keep (1) checks: '+(notes.length?notes.join('\n'):'no uncovered areas found.')+
   '\nGeometry only. Transparent pixels can leave trails even inside the next rectangle.';
}
function disposalSummary(capture){
 let s;try{s=JSON.parse(capture);}catch{throw Error('Open a local GIF or use the fictional example.');}
 const u16=n=>Number.isInteger(n)&&n>=0&&n<=65535;
 if(!s||typeof s.fictional!=='boolean'||!Array.isArray(s.screen)||s.screen.length!==2||!s.screen.every(n=>u16(n)&&n>0)||
    !Array.isArray(s.rectangles)||!s.rectangles.length||s.rectangles.length>5000||!s.rectangles.every(r=>Array.isArray(r)&&r.length===5&&
      r.slice(0,4).every(u16)&&r[2]>0&&r[3]>0&&(r[4]===null||u16(r[4])&&r[4]<=7)))
   throw Error('Invalid GIF image block summary. Open the file again.');
 return s;
}
globalThis.KitPack=[{
 id:'gif-loop-extension-readback',title:'GIF loop extension readback',zh:'GIF 循环声明读回',
 desc:'Check whether an exported GIF declares no loop extension, unlimited looping, a finite raw repeat count or conflicting declarations. Reads the file locally without decoding frames.',
 zhDesc:'读回导出 GIF 无循环扩展、无限循环、有限原始重复数或互相冲突的声明。文件留在浏览器，不解码像素。',
 evidence:['https://github.com/expo/expo/issues/52011','https://github.com/UlanziTechnology/UlanziDeckPlugin-SDK/issues/9','https://www.w3.org/Graphics/GIF/spec-gif89a.txt','https://ffmpeg.org/ffmpeg-formats.html#gif-2'],
 fields:[['capture','Local GIF structure',JSON.stringify(inspect(Uint8Array.from(fixtures[1]))),'area']],
 fixtures,
 quickDemos:{conflictingLoops:loopExample(3),oneLoopTag:loopExample(1)},
 async readLocal(file){
   if(!file.size||file.size>limit)throw Error('Choose one nonempty GIF up to 8 MiB.');
   return JSON.stringify(inspect(new Uint8Array(await file.arrayBuffer())));
 },
 isFictionalRun({capture}){try{return summary(capture).fictional;}catch{return false;}},
 run({capture}){
   const {version,images,counts,invalid,locations,trailing}=summary(capture),unique=new Set(counts);
   const state=invalid?'Not conclusive: '+invalid+' malformed recognized loop extension(s).'
     :unique.size>1?'Conflicting loop counts. No playback policy inferred.'
     :counts.length===0?'No recognized loop extension. This file does not declare a repeat count.'
     :counts[0]===0?'Zero: unlimited looping declared.'
     :'Finite raw repeat count: '+counts[0]+'. This is the stored value, not a total plays guarantee.';
   return [version+'. Image blocks (not rendered frames): '+images+'.',state,
     ...(counts.length>1?['Multiple valid loop extensions: '+counts.join(', ')+'.']:[]),
     ...locations.map(r=>r.name+' at byte '+r.offset+' (zero-based), '+
       (r.images?'after image block '+r.images:'before the first image block')+': '+
       (r.count===null?'malformed':'raw count '+r.count)+'.'),
     ...(trailing?['Bytes after the GIF trailer: '+trailing+'. Not inspected.']:[]),scope].join('\n');
 },
 expected:'GIF89a. Image blocks (not rendered frames): 2.\nZero: unlimited looping declared.\nNETSCAPE2.0 at byte 19 (zero-based), before the first image block: raw count 0.\n'+scope
},{
 id:'gif-frame-disposal-readback',title:'GIF frame disposal readback',zh:'GIF 帧保留与恢复方式核对',
 desc:'Read frame rectangles and GIF graphic control disposal methods. Find which frame keeps pixels or restores the background or previous pixels before the next frame. No upload.',
 zhDesc:'读取 GIF 图像块的矩形与处置标志，定位下一帧前保留画面、恢复背景或恢复原像素的声明。文件不上送。',
 evidence:['https://www.w3.org/Graphics/GIF/spec-gif89a.txt','https://github.com/python-pillow/Pillow/pull/10617','https://github.com/rtyley/animated-gif-lib-for-java/pull/8'],
 fields:[['capture','Local GIF image blocks',JSON.stringify(inspect(Uint8Array.from(disposalFixtures[1]),true)),'area']],
 fixtures:disposalFixtures,
 async readLocal(file){
   if(!file.size||file.size>limit)throw Error('Choose one nonempty GIF up to 8 MiB.');
   return JSON.stringify(inspect(new Uint8Array(await file.arrayBuffer()),true));
 },
 isFictionalRun({capture}){try{return disposalSummary(capture).fictional;}catch{return false;}},
 run({capture}){
   const {screen,rectangles}=disposalSummary(capture);
   return 'Logical screen: '+screen.join(' × ')+' px. Image blocks: '+rectangles.length+'.\n'+
    'Restore to previous: '+rectangles.filter(r=>r[4]===3).length+'.\n'+disposalScope+'\n'+keptAreas(screen,rectangles)+'\n\n'+
    rectangles.map(([x,y,w,h,mode],i)=>'Image '+(i+1)+': ('+x+', '+y+'), '+w+' × '+h+' px; '+
     (mode===null?'no graphic control':disposalNames[mode]||'reserved disposal ('+mode+')')+'.').join('\n');
 },
 expected:'Logical screen: 2 × 1 px. Image blocks: 3.\nRestore to previous: 1.\n'+disposalScope+
  '\nKeep (1) checks: no uncovered areas found.\nGeometry only. Transparent pixels can leave trails even inside the next rectangle.'+
  '\n\nImage 1: (0, 0), 1 × 1 px; keep (1).\nImage 2: (0, 0), 1 × 1 px; restore to previous (3).\nImage 3: (1, 0), 1 × 1 px; keep (1).'
}];
})();
