const test=require('node:test'),a=require('node:assert/strict');const {report,sheet,crop,custom,framerNote,fitInside,fitReport}=require('../../public/print-size-check/calc.js');
const {buyerFrameReply}=require('../../public/print-size-check/calc.js');
test('selected-frame reply spells out both resolutions, crop and fit without listing unrelated sizes',()=>{
 const f=(w,h)=>buyerFrameReply(w,h,300,report(w,h).find(r=>r.label==='8 × 10 in'));
 const portrait=f(3600,4800);
 a.match(portrait,/^Requested size: 8 × 10 in print \(width × height\)/);
 a.match(portrait,/450 PPI.*150 source px from the top and bottom/);
 a.match(portrait,/7\.5 × 10 in.*0\.25 in on each side.*480 PPI/);
 a.match(f(4800,3600),/10 × 8 in print.*\n.*left and right/);
 a.match(f(2280,3000),/285 PPI \(below the 300 PPI target\)/);
 a.match(f(2280,3000),/300 PPI \(meets the 300 PPI target\)/);
 a.doesNotMatch(portrait,/12 × 16/);
});
test('buyer reply respects visible opening units and A4 landscape dimensions',()=>{
 const mat=buyerFrameReply(3600,4800,300,custom(3600,4800,300,19,24,'cm'));
 a.match(mat,/19 × 24 cm visible opening/);
 a.match(mat,/18 × 24 cm.*5 mm on each side/);
 a.match(mat,/do not include bleed, mat overlap or printer margins/);
 const a4=report(2970,2100).find(r=>r.label.startsWith('A4'));
 a.match(buyerFrameReply(2970,2100,300,a4),/297 × 210 mm print/);
});
test('reverse pixel target keeps orientation, converts metric exactly and rounds each minimum up',()=>{
 const {pixelTarget}=require('../../public/print-size-check/calc.js');
 a.deepEqual(pixelTarget(20,16,'in',300),{width:6000,height:4800});
 a.deepEqual(pixelTarget(30,40,'cm',300),{width:3544,height:4725});
 a.deepEqual(pixelTarget(400,300,'mm',300),{width:4725,height:3544});
 a.deepEqual(pixelTarget(30.48,40.64,'cm',300),{width:3600,height:4800});
 const {width,height}=pixelTarget(30,40,'cm',300);
 a.ok(custom(width,height,300,30,40,'cm').passes);
 a.ok(!custom(width-1,height,300,30,40,'cm').passes);
 for(const args of [[0,4,'in',300],[20,16,'m',300],[20,16,'in',0],[NaN,5,'in',240]])a.throws(()=>pixelTarget(...args));
});
test('exact fit and precise threshold incl. landscape',()=>{for(const [w,h] of [[2400,3000],[3000,2400]]){const r=report(w,h).find(r=>r.label==='8 × 10 in');a.equal(r.ppi,300);a.ok(r.passes);a.equal(crop(r.loss),'No crop');}a.equal(report(2399,3000).find(r=>r.label==='8 × 10 in').passes,false);});
test('360 and 720 image PPI use the same crop with different qualification',()=>{
 const {pixelTarget}=require('../../public/print-size-check/calc.js');
 for(const target of [360,720]){
  const {width,height}=pixelTarget(8,10,'in',target);
  a.deepEqual([width,height],[8*target,10*target]);
  a.ok(custom(width,height,target,8,10,'in').passes);
  a.ok(!custom(width-1,height,target,8,10,'in').passes);
 }
 const selected=target=>report(3600,4800,target).find(row=>row.label==='8 × 10 in');
 a.deepEqual({...selected(360),passes:false},selected(720));
 a.equal(selected(720).ppi,450);
 a.throws(()=>pixelTarget(8,10,'in',1440),/image resolution target/);
});
test('custom target uses a whole image PPI and keeps the strict per-axis threshold',()=>{
 const {pixelTarget,pixelRounding}=require('../../public/print-size-check/calc.js');
 a.deepEqual(pixelTarget(20,30,'cm',200),{width:1575,height:2363});
 a.deepEqual(pixelRounding(20,30,'cm',200,{width:1575,height:2362}).shortfall,{width:0,height:1});
 a.deepEqual(pixelRounding(20,30,'cm',200,{width:1575,height:2363}).shortfall,{width:0,height:0});
 a.deepEqual(pixelTarget(8,10,'in',72),{width:576,height:720});
 a.deepEqual(pixelTarget(8,10,'in',1200),{width:9600,height:12000});
 for(const ppi of [71,1201,200.5,NaN,'200'])a.throws(()=>pixelTarget(20,30,'cm',ppi),/image resolution target/);
 a.throws(()=>report(2400,3000,200),/listed image resolution target/);
});
test('equal-ratio postcard sizes have distinct width and height minimums',()=>{
 const {pixelTarget}=require('../../public/print-size-check/calc.js');
 for(const [ppi,metric,inch] of [[300,[1182,1772],[1200,1800]],[360,[1418,2126],[1440,2160]],[720,[2835,4252],[2880,4320]]]){
  const fixed=(w,h)=>({width:w,height:h});
  a.deepEqual(pixelTarget(10,15,'cm',ppi),fixed(...metric));
  a.deepEqual(pixelTarget(4,6,'in',ppi),fixed(...inch));
  a.equal(crop(custom(1200,1800,ppi,10,15,'cm').loss),'No crop');
 }
});
test('native print limit preserves orientation and never rounds the limit up',()=>{
 const {nativePrintLimit}=require('../../public/print-size-check/calc.js');
 a.deepEqual(nativePrintLimit(3600,4800,300),{inches:['12','16'],centimetres:['30.48','40.64']});
 a.deepEqual(nativePrintLimit(4744,3558,300),{inches:['15.81','11.86'],centimetres:['40.16','30.12']});
 a.deepEqual(nativePrintLimit(1,1,300),{inches:['<0.01','<0.01'],centimetres:['<0.01','<0.01']});
 a.throws(()=>nativePrintLimit(0,2400,300));
});
test('known center-fill area and 4:5 vs 2:3',()=>{const r=report(4800,6000).find(r=>r.label==='20 × 30 in');a.equal(r.ppi,200);a.ok(Math.abs(r.loss-100/6)<1e-7);});
test('centered 8×10 viewport preserves width and keeps 93.75% height; landscape swaps axes',()=>{
 const portrait=report(3600,4800).find(r=>r.label==='8 × 10 in'), landscape=report(4800,3600).find(r=>r.label==='8 × 10 in');
 a.equal(portrait.ppi,450);a.equal(portrait.keepWidth,1);a.equal(portrait.keepHeight,.9375);a.equal(portrait.loss,6.25);
 a.equal(landscape.keepWidth,.9375);a.equal(landscape.keepHeight,1);
});
test('custom openings preserve entered orientation and metric precision',()=>{
 const c=custom(3600,4800,300,19,24,'cm'), mm=custom(3600,4800,300,190,240,'mm');
 a.equal(c.ppi.toFixed(2),'481.26');a.equal(c.loss.toFixed(2),'5.26');
 a.ok(Math.abs(mm.ppi-c.ppi)<1e-9);
 const sideways=custom(3600,4800,300,24,19,'cm');
 a.ok(sideways.loss>40);a.equal(sideways.width,24/2.54);a.equal(sideways.height,19/2.54);
 a.throws(()=>custom(3600,4800,300,0,24,'cm'));
 a.throws(()=>custom(3600,4800,300,20,5000,'in'));
 a.throws(()=>custom(3600,4800,300,20,30,'m'));
 a.match(sheet(3600,4800,300,[c]),/Custom opening: 19 × 24 cm/);
 a.doesNotMatch(sheet(36,48,300,[custom(36,48,300,19,24,'cm')]),/Custom opening/);
});
test('ISO sizes use mm',()=>{const r=report(2100,2970,240).find(r=>r.label.startsWith('A4'));a.ok(Math.abs(r.ppi-254)<1e-7);a.ok(r.passes);});
test('whole-art fit yields distinct borders and PPI in portrait and landscape',()=>{
 for(const [w,h,width,height,side,top] of [[3600,4800,7.5,10,.25,0],[4800,3600,10,7.5,0,.25]]) {
  const frame=report(w,h).find(r=>r.label==='8 × 10 in');
  a.deepEqual(fitInside(w,h,frame),{ppi:480,width,height,side,top});
  a.equal(frame.ppi,450);
 }
 const frame=custom(3600,4800,300,190,240,'mm');
 a.ok(Math.abs(fitInside(3600,4800,frame).side*25.4-5)<1e-8);
 const exact=report(3600,4800).find(r=>r.label==='12 × 16 in');
 a.deepEqual(fitInside(3600,4800,exact),{ppi:300,width:12,height:16,side:0,top:0});
});
test('framer note separates visible opening and paper size without sharing source dimensions',()=>{
 const note=framerNote(3600,4800,custom(3600,4800,300,19,24,'cm'));
 a.match(note,/visible mat opening of 19 × 24 cm \(width × height\)/);
 a.match(note,/5\.3% cropped/);
 a.match(note,/5 mm on each side.*visible borders, not hidden overlap/);
 a.match(note,/mat overlap on each edge, and the full paper size to order\?/);
 a.doesNotMatch(note,/3600|4800|PPI|https:/);
});
test('landscape and exact-fit framer notes give the correct border axis or no border',()=>{
 const landscape=framerNote(4800,3600,custom(4800,3600,300,240,190,'mm'));
 a.match(landscape,/240 × 190 mm.*\n.*5\.3% cropped.*\n.*5 mm on the top and bottom, each/);
 const exact=framerNote(3600,4800,custom(3600,4800,300,9,12,'in'));
 a.match(exact,/No crop.*\n.*No border needed/);
});
test('fit guide uses fitted resolution and centered borders; same frame can miss the fill target',()=>{
 const w=2280,h=3000,min=300;
 const frame=report(w,h,min).find(r=>r.label==='8 × 10 in');
 a.equal(frame.passes,false);
 a.doesNotMatch(sheet(w,h,min,[frame]),/8 × 10 in/);
 const fit=fitReport(w,h,min,[frame])[0];
 a.equal(fit.passes,true);
 a.match(sheet(w,h,min,[fit],true),/8 × 10 in — 300 PPI; 0\.2 in on each side/);
 a.match(sheet(w,h,min,[fit],true),/not the full print including borders/);
 const mat=custom(3600,4800,min,19,24,'cm');
 a.equal(fitReport(3600,4800,min,[mat])[0].borders,'5 mm on each side');
});
test('large, small and invalid dimensions',()=>{a.throws(()=>report(0,1));a.throws(()=>report(1.4,100));a.throws(()=>report(100,100,200));a.ok(report(1e6,2).every(r=>r.loss>=0&&r.loss<=100));});
test('buyer guide excludes insufficient frames, no-match message',()=>{const s=(w,h)=>sheet(w,h,300,report(w,h));a.match(s(2400,3000),/8 × 10 in — 300 PPI/);a.doesNotMatch(s(2400,3000),/24 × 36 in/);a.match(s(5,10),/No listed size/);});
test('retail metric frames are measured exactly, never substituted by rounded inch dimensions',()=>{const data=report(3558,4744),row=k=>data.find(v=>v.label===k);a.equal(data.length,19);a.equal(new Set(data.map(v=>v.label)).size,19);for (const [label,limit,trim,pass] of [['30 × 40 cm',301.2,'No crop',true],['12 × 16 in',296.5,'No crop',false],['50 × 70 cm',172.1,'4.8% cropped',false]]){a.equal(row(label).ppi.toFixed(1),limit.toFixed(1));a.equal(crop(row(label).loss),trim);a.equal(row(label).passes,pass);}const s=sheet(3558,4744,300,data);a.match(s,/30 × 40 cm/);a.doesNotMatch(s,/12 × 16 in/);});
test('square listing separates a shape match from meeting the resolution target',()=>{
 const rows=report(3000,3000,300),squares=rows.slice(-3);
 a.deepEqual(squares.map(r=>[r.label,r.ppi,r.loss,r.passes]),[
   ['8 × 8 in',375,0,true],['10 × 10 in',300,0,true],['12 × 12 in',250,0,false]]);
 a.doesNotMatch(sheet(3000,3000,300,rows),/12 × 12 in/);
 a.match(buyerFrameReply(3000,3000,300,squares[2]),/250 PPI \(below the 300 PPI target\)\. No crop/);
});

test('8×10 inch trim image at 300 PPI; sheet cannot qualify bleed',()=>{
  const at=(w,h)=>report(w,h).find(r=>r.label==='8 × 10 in');
  const correct=at(2400,3000),padded=at(2475,3075);
  a.equal(correct.ppi,300);a.equal(crop(correct.loss),'No crop');
  a.equal(padded.ppi,307.5);a.equal(crop(padded.loss),'0.6% cropped');
  const guide=sheet(2400,3000,300,[correct]);a.match(guide,/pixels inside the final cut lines/);a.match(guide,/does not verify the lab’s bleed/);
});

test('resolution is not composition: buyer guide quantifies lost source pixels per centered edge',()=>{
 for(const [w,h,edges] of [[3600,4800,'top and bottom'],[4800,3600,'left and right']]){
  const r=report(w,h).find(x=>x.label==='8 × 10 in');a.equal(r.ppi,450);
  a.ok(sheet(w,h,300,[r]).includes('6.3% cropped; centered fill removes about 150 source px from the '+edges+' edges, each'));
  a.doesNotMatch(sheet(w,h,300,fitReport(w,h,300,[r]),true),/source px/);
 }
 const r=custom(2001,2000,150,10,10,'in');
 a.match(sheet(2001,2000,150,[r]),/0.5 source px from the left and right edges, each/);
 a.doesNotMatch(sheet(3000,3000,300,[custom(3000,3000,300,10,10,'in')]),/removes/);
});
test('nearest-pixel conversion is distinguished from strict minimum',()=>{
 const {pixelRounding}=require('../../public/print-size-check/calc.js');
 a.deepEqual(pixelRounding(20,30,'cm',300),{
  minimum:{width:2363,height:3544},nearest:{width:2362,height:3543},below:true
 });
 a.deepEqual(pixelRounding(200,300,'mm',300),pixelRounding(20,30,'cm',300));
 a.deepEqual(pixelRounding(8,12,'in',300),{
  minimum:{width:2400,height:3600},nearest:{width:2400,height:3600},below:false
 });
});
test('Observed raster dimensions meet strict minimums independently by axis',()=>{
 const {pixelRounding}=require('../../public/print-size-check/calc.js');
 const at=(width,height)=>pixelRounding(20,30,'cm',300,{width,height}).shortfall;
 a.deepEqual(at(2362,3543),{width:1,height:1});
 a.deepEqual(at(2363,3544),{width:0,height:0});
 a.deepEqual(at(2400,3541),{width:0,height:3});
 a.throws(()=>at(2362.5,3543),/whole-number pixel dimensions/);
 a.throws(()=>at(2362,NaN),/whole-number pixel dimensions/);
});
test('Observed PPI is derived from both finished dimensions, not a raster tag',()=>{
 const {pixelRounding}=require('../../public/print-size-check/calc.js');
 const input={width:2362,height:3543};
 const cm=pixelRounding(20,30,'cm',300,input);
 a.equal(cm.axisPpi.width.toFixed(3),'299.974');
 a.equal(cm.axisPpi.height.toFixed(3),'299.974');
 a.deepEqual(cm.axisPpi,pixelRounding(200,300,'mm',300,input).axisPpi);
 const near=pixelRounding(8.00001,10,'in',300,{width:2400,height:3000});
 a.equal(near.axisPpi.width.toFixed(2),'300.00');
 a.ok(near.axisPpi.width<300);
 a.deepEqual(near.shortfall,{width:1,height:0});
 a.equal(near.axisPpi.height,300);
});
test('a quarter turn is a separate resolution outcome, and size does not imply a crop-free fit',()=>{
 const {pixelRounding}=require('../../public/print-size-check/calc.js');
 const at=(width,height)=>pixelRounding(20,30,'cm',300,{width,height});
 const sideways=at(3544,2363);
 a.deepEqual(sideways.shortfall,{width:0,height:1181});
 a.equal(sideways.turnMeets,true);
 a.equal(at(3543,2363).turnMeets,false);
 a.equal(at(2363,3544).turnMeets,false);
 a.equal(at(2363,3544).fillCrop,undefined);
 a.deepEqual(at(3000,3600).shortfall,{width:0,height:0});
 a.match(at(3000,3600).fillCrop,/20\.0% cropped.*300 source px from the left and right/);
});
test('selected frame has an oriented pixel budget distinct from a fit with borders',()=>{
 const {fillRequirement}=require('../../public/print-size-check/calc.js');
 for(const [w,h,ppi,expected] of [
   [2280,3000,300,'2400 × 3000 px (width × height). Short by 120 px in width.'],
   [3000,2399,300,'3000 × 2400 px (width × height). Short by 1 px in height.'],
   [1920,2400,240,'1920 × 2400 px (width × height). Enough pixels on both sides.']
 ]){
   const frame=report(w,h,ppi)[2],text=fillRequirement(w,h,ppi,frame);
   a.ok(text.endsWith(expected));a.ok(buyerFrameReply(w,h,ppi,frame).includes(text));
 }
 const frame=custom(2362,3543,300,20,30,'cm');
 a.match(fillRequirement(2362,3543,300,frame),/2363 × 3544 px .*Short by 1 px in width and 1 px in height/);
});

test('locked export is the smallest exact ratio meeting both per-axis minimums',()=>{
 const {pixelTarget,lockedTarget}=require('../../public/print-size-check/calc.js');
 const check=(w,h,u='cm')=>lockedTarget(w,h,pixelTarget(w,h,u,300));
 a.deepEqual(check(30,40),{ratio:'3:4',width:3546,height:4728});
 a.deepEqual(check(400,300,'mm'),{ratio:'4:3',width:4728,height:3546});
 a.equal(check(12,16,'in'),null);
 a.equal(check(30.000001,40),null);
 a.equal(check(210,297,'mm'),null);
 for(const [w,h] of [[15.3,20.4],[20,30],[40,50],[40,30],[30,40]]){
  const min=pixelTarget(w,h,'cm',300),r=check(w,h);
  if(!r){a.ok(Math.abs(min.width*h-min.height*w)<1e-7);continue;}
  const [x,y]=r.ratio.split(':').map(Number);
  a.ok(Math.abs(x*h-y*w)<1e-7);
  a.equal(r.width*y,r.height*x);
  a.ok(r.width>=min.width&&r.height>=min.height);
  a.ok(r.width-x<min.width||r.height-y<min.height);
 }
});
