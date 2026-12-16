'use strict';
const a=require('node:assert/strict'),test=require('node:test');
require('./free-web-manifest-handoff.js');
const t=globalThis.KitPack.find(x=>x.id==='web-manifest-maskable-artwork-bounds');
const run=(width,height,left,top,right,bottom)=>t.run({data:JSON.stringify({width,height,left,top,right,bottom})});
test('512 px move, shrink, verify and example exclusion',()=>{
 const {maskMove,maskShrink,maskFit}=t.quickDemos;
 a.match(t.run(maskMove),/without resizing: left 136, top 136, right 376, bottom 376/);
 a.match(t.run(maskShrink),/288 × 288 px square: left 112, top 112, right 400, bottom 400/);
 a.match(t.run(maskFit),/rectangle fits/);
 for(const d of Object.values(t.quickDemos))a.ok(t.isFictionalRun(d));
 a.ok(!t.isFictionalRun({data:maskMove.data.replace('240','241')}));
 a.ok(!t.isFictionalRun({data:'bad'}));
 a.equal(t.run({data:t.fields[0][2]}),t.expected);
});
test('inclusive circle boundary, non-square canvas, and invalid box',()=>{
 a.match(run(100,200,26,68,74,132),/rectangle fits/);
 a.match(run(100,200,25,68,74,132),/Moving alone/);
 a.throws(()=>run(512,512,0,0,513,512),/positive artwork/);
});
test('integer square agrees with exhaustive corner search on odd and even canvases',()=>{
 for(let w=1;w<=16;w++)for(let h=1;h<=16;h++){
  let best=0;
  for(let n=1;n<=Math.min(w,h);n++)
   for(let x=0;x+n<=w;x++)for(let y=0;y+n<=h;y++)
    if([[x,y],[x+n,y],[x,y+n],[x+n,y+n]].every(([i,j])=>Math.hypot(i-w/2,j-h/2)<=Math.min(w,h)*0.4+1e-9))best=n;
  const result=run(w,h,0,0,Math.min(w,h),Math.min(w,h));
  if(best)a.ok(result.includes(best+' × '+best+' px square'),result);
  else a.match(result,/No whole-pixel/);
 }
});
test('wide and tall marks preserve more size without stretching',()=>{
 a.match(run(512,512,51,179,461,333),/382 × 144 px: left 65, top 184, right 447, bottom 328/);
 a.match(run(512,512,65,184,447,328),/rectangle fits/);
 a.match(run(512,512,179,51,333,461),/144 × 382/);
 a.match(run(192,192,19,67,173,125),/142 × 54/);
 a.match(run(192,192,25,69,167,123),/rectangle fits/);
 a.match(run(512,512,0,0,512,1),/408 × 1 px/);
});
