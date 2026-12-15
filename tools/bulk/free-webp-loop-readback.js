(()=>{
'use strict';
const limit=8*1024*1024;
const tag=s=>Array.from(s,c=>c.charCodeAt(0));
const le=n=>[n&255,(n>>>8)&255,(n>>>16)&255,n>>>24];
const hex=s=>s.match(/../g).map(x=>parseInt(x,16));
const chunk=(s,p)=>[...tag(s),...le(p.length),...p,...(p.length%2?[0]:[])];
// 2×2 red and green VP8 intra frames, encoded from solid-color Chromium canvases.
const frames=[
 '56503820340000003002009d012a0200020000c01225a00274ba01f801f80004680000fefa2197ff779ab0d377f5adfff5a39fae89feb473ff595800',
 '56503820340000001002009d012a0200020000c01225a00274ba01f801fa0003c800feeebd9fff72f69fa27c3feea2bffe507e118836ffe562000000'
].map(hex);
const riff=p=>[...tag('RIFF'),...le(p.length+4),...tag('WEBP'),...p];
const animation=(n,holds)=>riff([
 ...chunk('VP8X',[2,0,0,0,1,0,0,1,0,0]),
 ...chunk('ANIM',[0,0,0,0,n,0]),
 ...holds.flatMap((ms,i)=>chunk('ANMF',[0,0,0,0,0,0,1,0,0,1,0,0,...le(ms).slice(0,3),2,...frames[i%frames.length]]))
]);
const fixtures=[3,0].map(n=>animation(n,[100,100]));
const timingFixtures=[[33,34,33,10],[33,34,33,11]].map(holds=>animation(1,holds));
// Adjacent opaque 2×2 tiles in a transparent 4×2 canvas. Only frame 1's
// disposal bit differs between the two valid controls.
const rectangleFixtures=[2,3].map(flags=>riff([
 ...chunk('VP8X',[18,0,0,0,3,0,0,1,0,0]),
 ...chunk('ANIM',[0,0,0,0,1,0]),
 ...chunk('ANMF',[0,0,0,0,0,0,1,0,0,1,0,0,100,0,0,flags,...frames[0]]),
 ...chunk('ANMF',[1,0,0,0,0,0,1,0,0,1,0,0,100,0,0,0,...frames[1]])
]));
// Lossless solid-color VP8L chunks from WebPEncodeLosslessRGBA. The final
// transparent frame differs only in its ANMF blend flag, not in its pixels.
const blendFixtures=[0,2].map(last=>riff([
 ...chunk('VP8X',[18,0,0,0,5,0,0,3,0,0]),
 ...chunk('ANIM',[0,0,0,0,1,0]),
 ...chunk('ANMF',[0,0,0,0,0,0,5,0,0,3,0,0,100,0,0,2,...hex('5650384c110000002f05c000000750ac92d4b4ff8188e87f0000')]),
 ...chunk('ANMF',[1,0,0,1,0,0,1,0,0,1,0,0,100,0,0,3,...hex('5650384c110000002f0140000007d0b3d697a4ff8188e87f0000')]),
 ...chunk('ANMF',[0,0,0,0,0,0,5,0,0,3,0,0,100,0,0,last,...hex('5650384c0d0000002f05c00010071011118888fe0700')])
]));
function inspect(b,mode='loop'){
 const at=i=>String.fromCharCode(...b.subarray(i,i+4));
 if(b.length<20||at(0)!=='RIFF'||at(8)!=='WEBP')throw Error('Open a RIFF WebP file.');
 const d=new DataView(b.buffer,b.byteOffset,b.byteLength);
 if(d.getUint32(4,true)+8!==b.length)throw Error('RIFF size differs from the file. No loop result was produced.');
 let chunks=0,animated=false,loop=null,frameCount=0,still=false;
 const durations=[],rectangles=[];
 const u24=i=>b[i]+256*b[i+1]+65536*b[i+2];
 let canvas=null;
 for(let i=12;i<b.length;){
  if(++chunks>20000)throw Error('Use a WebP with at most 20,000 top-level chunks.');
  if(i+8>b.length)throw Error('Truncated WebP chunk header.');
  const size=d.getUint32(i+4,true),start=i+8,end=start+size,next=end+(size%2),type=at(i);
  if(next>b.length)throw Error('WebP chunk crosses the file boundary.');
  if(size%2&&b[end]!==0)throw Error('Expected zero padding after an odd-size WebP chunk.');
  if(type==='VP8X'){
   if(chunks!==1||size!==10)throw Error('Expected one 10-byte VP8X as the first chunk.');
   animated=Boolean(b[start]&2);
   if(mode==='rectangles')canvas=[1+u24(start+4),1+u24(start+7)];
  }else if(type==='ANIM'){
   if(!animated||loop!==null||frameCount||size!==6)throw Error('Expected one six-byte ANIM after the animation flag and before the frames.');
   loop=d.getUint16(start+4,true);
  }else if(type==='ANMF'){
   if(!animated||loop===null||size<24)throw Error('Expected a frame header and data after ANIM.');
   frameCount++;
   if(mode!=='loop'){
    if(frameCount>5000)throw Error('Review at most 5,000 animation frames at a time.');
    if(mode==='timing')durations.push(u24(start+12));
    else rectangles.push([2*u24(start),2*u24(start+3),1+u24(start+6),1+u24(start+9),b[start+15]&3]);
   }
  }else if(type==='VP8 '||type==='VP8L')still=true;
  i=next;
 }
 if(animated&&(!frameCount||loop===null||still))throw Error('Animation flag, frames and top-level image chunks do not agree.');
 if(!animated&&!still)throw Error('No top-level static image or complete animation structure found.');
 const fictional=[...fixtures,...timingFixtures,...rectangleFixtures,...blendFixtures].some(f=>f.length===b.length&&f.every((v,i)=>b[i]===v));
 if(mode==='rectangles')return {canvas:animated?canvas:null,rectangles,fictional};
 return mode==='timing'?{animated,durations,fictional}:{loop,frameCount,fictional};
}
function summary(capture){
 let s;try{s=JSON.parse(capture);}catch{throw Error('Open a local WebP or use the fictional example.');}
 const int=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
 if(!s||typeof s.fictional!=='boolean'||!(s.loop===null?s.frameCount===0:int(s.loop,0,65535)&&int(s.frameCount,1,20000)))
  throw Error('Invalid WebP readback. Open the file again.');
 return s;
}
const scope='Declaration only. Does not decode frames or predict what a viewer plays.';
const timingScope='Timing model only. This does not measure playback, validate frame pixels or include loop repeats.';
function timingSummary(capture){
 let s;try{s=JSON.parse(capture);}catch{throw Error('Open a local WebP or use the fictional example.');}
 if(!s||typeof s.animated!=='boolean'||typeof s.fictional!=='boolean'||!Array.isArray(s.durations)||
    (s.animated?s.durations.length<1||s.durations.length>5000:s.durations.length!==0)||
    !s.durations.every(n=>Number.isInteger(n)&&n>=0&&n<=0xffffff))
  throw Error('Invalid WebP timing readback. Open the file again.');
 return s;
}
const timingExample=i=>({capture:JSON.stringify(inspect(Uint8Array.from(timingFixtures[i]),'timing'))});
function frameTimeline(capture){
 const {durations}=timingSummary(capture);
 let declaredEnd=0,modelEnd=0;
 return durations.map((ms,i)=>{
  const modelMs=ms<=10?100:ms;
  const row=[i+1,declaredEnd,ms,declaredEnd+ms,modelEnd,modelMs,modelEnd+modelMs];
  declaredEnd+=ms;
  modelEnd+=modelMs;
  return [...row,modelEnd-declaredEnd];
 });
}
const rectangleScope='Frame headers only. Check actual compositing and frame pixels in the destination viewer.';
function rectangleSummary(capture){
 let s;try{s=JSON.parse(capture);}catch{throw Error('Open a local WebP or use the fictional example.');}
 const range=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
 if(!s||typeof s.fictional!=='boolean'||!Array.isArray(s.rectangles)||
    (s.canvas===null?s.rectangles.length!==0:
      !Array.isArray(s.canvas)||s.canvas.length!==2||!s.canvas.every(n=>range(n,1,0x1000000))||!s.rectangles.length)||
    s.rectangles.length>5000||!s.rectangles.every(r=>Array.isArray(r)&&r.length===5&&
      r.slice(0,2).every(n=>range(n,0,0x1fffffe)&&n%2===0)&&r.slice(2,4).every(n=>range(n,1,0x1000000))&&range(r[4],0,3)))
  throw Error('Invalid WebP frame rectangle readback. Open the file again.');
 return s;
}
const blendDemo=i=>({capture:JSON.stringify(inspect(Uint8Array.from(blendFixtures[i]),'rectangles'))});
function transitions({canvas,rectangles}){
 if(!canvas)return [];
 const [cw,ch]=canvas;
 return rectangles.map(([x,y,w,h,flags],i)=>{
  const next=rectangles[i+1];
  const fits=x+w<=cw&&y+h<=ch;
  const partial=w<cw||h<ch;
  const review=fits&&partial&&(flags&1)&&next&&next[0]===0&&next[1]===0&&
    next[2]===cw&&next[3]===ch&&!(next[4]&2);
  return {x,y,w,h,flags,fits,partial,remaining:review?cw*ch-w*h:null,
    right:Math.max(0,x+w-cw),bottom:Math.max(0,y+h-ch)};
 });
}
async function readWebp(file,mode){
 if(!file.size||file.size>limit)throw Error('Choose one nonempty WebP up to 8 MiB.');
 return JSON.stringify(inspect(new Uint8Array(await file.arrayBuffer()),mode));
}
globalThis.KitPack=[{
 id:'webp-animation-loop-count-readback',title:'Animated WebP loop count readback',zh:'WebP 动图循环次数读回',
 desc:'Open an exported WebP to check the ANIM loop count for a finite-to-infinite regression after conversion. Separates a static WebP, stored zero, and finite total plays. Nothing is uploaded.',
 zhDesc:'打开导出的 WebP，检查转码是否把有限播放变成无限循环。区分静态图、ANIM 的零值和有限总播放次数；文件不上送。',
 evidence:['https://www.rfc-editor.org/rfc/rfc9649.html#section-2.7.1.1','https://github.com/cheripia-dev/media-proxy-rs/issues/133','https://github.com/Grimstuff/grimview/pull/5'],
 fields:[['capture','Local WebP structure',JSON.stringify(inspect(Uint8Array.from(fixtures[0]))),'area'],
   ['sourcePlays','Original APNG num_plays (optional)','','text']],
 fixtures,
 readLocal:file=>readWebp(file,'loop'),
 isFictionalRun({capture}){try{return summary(capture).fictional;}catch{return false;}},
 run({capture,sourcePlays=''}){
  const {loop,frameCount}=summary(capture);
  const raw=String(sourcePlays).trim();
  if(raw&&(!/^\d{1,10}$/.test(raw)||Number(raw)>4294967295))throw Error('Enter a whole APNG num_plays value from 0 to 4294967295, or leave it blank.');
  const source=raw?Number(raw):null;
  if(loop===null)return 'Static WebP structure. No animation loop count declared.\n'+
   (source===null?'':'No animated output count to compare with APNG source ('+source+').\n')+scope;
  const plays=loop===0?'unlimited by declaration':loop===1?'one total play by declaration':loop+' total plays by declaration';
  const comparison=source===null?'':source===loop?'Declarations agree: APNG '+source+' → WebP '+loop+'.\n':
   'Declaration changed: APNG '+source+' → WebP '+loop+'.'+
    (source>0&&loop===0?' The output now declares unlimited playback.':
     source===0?' The output now declares finite playback.':' The declared total plays differ.')+'\n';
  return 'Top-level animation frame chunks: '+frameCount+'.\nWebP ANIM loop count: '+loop+' ('+plays+').\n'+comparison+scope;
 },
 expected:'Top-level animation frame chunks: 2.\nWebP ANIM loop count: 3 (3 total plays by declaration).\n'+scope
},{
 id:'webp-animation-frame-duration-review',title:'Animated WebP frame duration review',zh:'WebP 动图帧时长核对',
 desc:'Open an exported WebP and read the stored ANMF frame holds. Find short holds that can slow playback and compare one declared cycle with a 10 ms-or-less → 100 ms timing model. No upload.',
 zhDesc:'打开导出的 WebP，读取 ANMF 的帧时长，定位可能影响播放速度的短帧，并对比原始单轮时长和「不超过 10 毫秒按 100 毫秒」的时序模型。本地运行。',
 evidence:['https://www.rfc-editor.org/rfc/rfc9649.html#section-2.7.1.1-8.9',
  'https://github.com/PiesP/wasm-motion-converter/issues/425',
  'https://chromium.googlesource.com/chromium/src/+/HEAD/third_party/blink/renderer/platform/graphics/deferred_image_decoder.cc'],
 fields:[['capture','Local WebP frame timing',JSON.stringify(inspect(Uint8Array.from(timingFixtures[0]),'timing')),'area']],
 fixtures:timingFixtures,
 quickDemos:{tenMs:timingExample(0),elevenMs:timingExample(1)},
 reviewCsv({capture}){
  const header='frame,declared_start_ms,declared_hold_ms,declared_end_ms,model_start_ms,model_hold_ms,model_end_ms,cumulative_delay_ms';
  return [header,...frameTimeline(capture).map(row=>row.join(','))].join('\r\n')+'\r\n';
 },
 readLocal:file=>readWebp(file,'timing'),
 isFictionalRun({capture}){try{return timingSummary(capture).fictional;}catch{return false;}},
 run({capture}){
  const rows=frameTimeline(capture);
  if(!rows.length)return 'Static WebP structure. No ANMF durations declared.\n'+timingScope;
  const [,,,stored,,,model]=rows.at(-1);
  let short=0;
  const frames=rows.map(([number,,ms,,,modelMs])=>{
   const flagged=modelMs!==ms;
   if(flagged)short++;
   return 'Frame '+number+': '+ms+' ms'+(flagged?' (short)':'');
  });
  return 'Frames: '+rows.length+'. Short holds (0–10 ms): '+short+'.\n'+
   'Declared duration per cycle: '+stored+' ms.\n'+
   'Model: '+model+' ms per cycle ('+(model>stored?'+':'')+(model-stored)+' ms).\n'+
   timingScope+'\n\n'+frames.join('\n');
 },
 expected:'Frames: 4. Short holds (0–10 ms): 1.\nDeclared duration per cycle: 110 ms.\n'+
  'Model: 200 ms per cycle (+90 ms).\n'+timingScope+'\n\nFrame 1: 33 ms\nFrame 2: 34 ms\nFrame 3: 33 ms\nFrame 4: 10 ms (short)'
},{
 id:'webp-animation-frame-disposal-review',title:'Animated WebP frame disposal and blend review',zh:'WebP 动图帧清除与混合方式核对',
 desc:'Read ANMF frame rectangles, blend and disposal flags from one local WebP. See which frames declare clearing a partial rectangle before the next frame, without uploading or decoding image pixels.',
 zhDesc:'从本地 WebP 读取 ANMF 的帧矩形、混合与清除标志，确认哪些帧声明在下一帧前清除局部区域。不上传或解码像素。',
 evidence:['https://www.rfc-editor.org/rfc/rfc9649.html#section-2.7.1.1-8.15',
   'https://github.com/image-rs/image-webp/issues/225','https://github.com/SDWebImage/SDWebImage/issues/3558'],
 fields:[['capture','Local WebP frames',JSON.stringify(inspect(Uint8Array.from(rectangleFixtures[1]),'rectangles')),'area']],
 fixtures:rectangleFixtures,readLocal:file=>readWebp(file,'rectangles'),
 blendFixtures,quickDemos:{blendAfterClear:blendDemo(0),replaceAfterClear:blendDemo(1)},
 reviewCsv({capture}){
  const rows=transitions(rectangleSummary(capture));
  return ['frame,x,y,width,height,blend,disposal,right_overrun_px,bottom_overrun_px,next_full_blend_outside_px',
    ...rows.map(({x,y,w,h,flags,right,bottom,remaining},i)=>[i+1,x,y,w,h,flags&2?'replace':'alpha',
      flags&1?'background':'keep',right,bottom,remaining].join(','))].join('\r\n')+'\r\n';
 },
 isFictionalRun({capture}){try{return rectangleSummary(capture).fictional;}catch{return false;}},
 run({capture}){
  const {canvas,rectangles}=rectangleSummary(capture);
  if(!canvas)return 'Static WebP structure. No animation frame rectangles.\n'+rectangleScope;
  const [cw,ch]=canvas;
  let partialClear=0,overflow=0;
  const pairs=[];
  const lines=transitions({canvas,rectangles}).map(({x,y,w,h,flags,fits,partial,right,bottom,remaining},i)=>{
   if(remaining!==null)pairs.push('Frames '+(i+1)+' → '+(i+2)+': partial clear then full-canvas alpha blend. '+remaining+' px outside the cleared rectangle.');
   if(!fits)overflow++;
   const clears=Boolean(flags&1);
   if(fits&&partial&&clears)partialClear++;
   return 'Frame '+(i+1)+': ('+x+', '+y+'), '+w+' × '+h+' px; '+(flags&2?'replace':'alpha-blend')+
    '; '+(clears?'dispose this rectangle to background':'keep after display')+(fits?'':'; outside canvas (right '+right+' px, bottom '+bottom+' px)')+'.';
  });
  return 'Canvas: '+cw+' × '+ch+' px. Frames: '+rectangles.length+'.\n'+
   'In-bounds partial rectangles set to clear: '+partialClear+'. Outside canvas: '+overflow+'.\n'+
   (cw*ch>4294967295?'VP8X canvas area exceeds 4294967295 pixels.\n':'')+
   (pairs.length?pairs.join('\n')+'\n':'')+rectangleScope+'\n\n'+lines.join('\n');
 },
 expected:'Canvas: 4 × 2 px. Frames: 2.\nIn-bounds partial rectangles set to clear: 1. Outside canvas: 0.\n'+
  rectangleScope+'\n\nFrame 1: (0, 0), 2 × 2 px; replace; dispose this rectangle to background.\n'+
  'Frame 2: (2, 0), 2 × 2 px; alpha-blend; keep after display.'
}];
})();
