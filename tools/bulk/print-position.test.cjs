'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
require('./print.js');
const find=id=>globalThis.KitPack.find(t=>t.id===id);
const bleed=find('asymmetric-bleed-artboard'), gallery=find('gallery-row-layout');
const example=t=>Object.fromEntries(t.fields.map(([k,,v])=>[k,v]));
test('small nonzero bleed remains visible in dimensions and both corner coordinates',()=>{
  const data={w:10,h:10,left:'0.004',right:0,top:0,bottom:0};
  assert.equal(bleed.run(data),'Artboard: 10.004 × 10 mm\nTrim origin from artboard top left: (0.004, 0) mm\nBottom-right trim corner (X from left, Y from top): (10.004, 10) mm');
  assert.match(bleed.run({...data,left:'0.000001',top:'0.000002'}),/\(10\.000001, 10\.000002\) mm$/);
  assert.match(bleed.run({...data,left:0}),/\(0, 0\) mm/);
  assert.throws(()=>bleed.run({...data,left:'0.0000001'}),/up to six decimal places/);
  assert.equal(bleed.run(example(bleed)),bleed.expected);
});
test('frame positions survive parsing and blank or invalid widths identify the affected frame',()=>{
  const run=widths=>gallery.run({...example(gallery),widths});
  for(const [raw,i] of [['300,,300',2],['300, ,300',2],[',400,300',1],['300,400,',3]]){
    assert.throws(()=>run(raw),new RegExp('Frame '+i+' is missing a width'));
  }
  assert.throws(()=>run('300, 0, 300'),/Frame 2 width/);
  assert.throws(()=>run('300, 400 300'),/Frame 2 width: enter one number/);
  for(const widths of ['300,400,300','300, 400, 300','300 400 300']){
    assert.equal(run(widths),gallery.expected);
  }
});
test('frame positions CSV distinguishes edges from centres and uses one origin',()=>{
  assert.match(gallery.reviewCsv(example(gallery)),/\r\n1,300,100,250,400,\r\n2,400,600,800,1000,\r\n3,300,1200,1350,1500,\r\n$/);
  const fractions={wall:'1.000001',edge:0,widths:'0.4,0.2,0.4'};
  assert.equal(gallery.run(fractions),'Clear gap: 0.000001 mm\nLeft edges from wall start: 0, 0.400001, 0.600001 mm');
  assert.match(gallery.reviewCsv(fractions),/\r\n3,0.4,0.600001,0.800001,1.000001,\r\n$/);
  assert.throws(()=>gallery.reviewCsv({...fractions,wall:'0.999999'}),/exceed available/);
  assert.doesNotThrow(()=>gallery.reviewCsv({wall:'0.3',edge:0,widths:'0.1,0.2'}));
});
test('independent right clearance gives equal gaps and the intended final right edge',()=>{
  const data={...example(gallery),rightMargin:'250'};
  assert.equal(gallery.run(data),'Clear gap: 125 mm\nLeft edges from wall start: 100, 525, 1050 mm');
  assert.match(gallery.reviewCsv(data),/\r\n3,300,1050,1200,1350,\r\n$/);
  assert.match(gallery.run({...data,rightMargin:'0'}),/^Clear gap: 250 mm/);
  assert.match(gallery.run({...data,rightMargin:'500'}),/^Clear gap: 0 mm/);
  assert.throws(()=>gallery.run({...data,rightMargin:'500.01'}),/exceed available/);
  assert.throws(()=>gallery.run({...data,rightMargin:'-1'}),/Right margin/);
  assert.throws(()=>gallery.run({...data,rightMargin:'250mm'}),/Right margin/);
  assert.equal(gallery.run({...data,rightMargin:' '}),gallery.expected);
});
test('perfect-bound spine preserves fractional width through both folds and the full spread',()=>{
  const t=find('perfect-bind-cover-spine');
  assert.equal(t.run({pages:2,caliper:'0.004',coverW:148}),'Estimated spine: 0.004 mm\nSpine folds from left: 148 and 148.004 mm\nTrimmed spread width: 296.004 mm');
  assert.equal(t.run({pages:24,caliper:'0.0815',coverW:148}),'Estimated spine: 0.978 mm\nSpine folds from left: 148 and 148.978 mm\nTrimmed spread width: 296.978 mm');
  assert.throws(()=>t.run({pages:23,caliper:'0.0815',coverW:148}),/must be even/);
  assert.equal(t.run(example(t)),t.expected);
});
test('binder-specified spine changes the fold and spread, while retaining the original estimate',()=>{
  const t=find('perfect-bind-cover-spine'),x={pages:24,caliper:'0.0815',coverW:148};
  assert.equal(t.run({...x,binder:'1.2'}),'Estimated spine: 0.978 mm\nSpine used (binder input): 1.2 mm\nBinder input minus estimate: +0.222 mm\nSpine folds from left: 148 and 149.2 mm\nTrimmed spread width: 297.2 mm');
  assert.match(t.run({...x,binder:'0.977999'}),/Binder input minus estimate: -0.000001 mm/);
  assert.match(t.run({...x,binder:'0.978'}),/Binder input minus estimate: 0 mm/);
  assert.throws(()=>t.run({...x,binder:'0'}));
  assert.throws(()=>t.run({...x,binder:'1.2000001'}),/up to six decimal places/);
});
test('cover export width uses binder spine plus total outer bleed, never an assumed bleed',()=>{
  const t=find('perfect-bind-cover-spine'),x={pages:24,caliper:'0.0815',coverW:148,binder:'1.2',outerBleed:'6.35'};
  assert.match(t.run({...x,pdfWidth:'297.2'}),/Trimmed spread width: 297\.2 mm[\s\S]*Target full width from entered dimensions: 303\.55 mm[\s\S]*short by 6\.35 mm/);
  assert.match(t.run({...x,pdfWidth:'303.55'}),/exact match at entered precision/);
  assert.match(t.run({...x,pdfWidth:'303.550001'}),/wide by 0.000001 mm/);
  assert.match(t.run({...x,outerBleed:'0',pdfWidth:'297.2'}),/Outer bleed total entered: 0 mm[\s\S]*exact match/);
  assert.throws(()=>t.run({...x,pdfWidth:'297.2',binder:''}),/binder-specified spine/);
  assert.throws(()=>t.run(x),/Enter both/);
  assert.ok(t.isFictionalRun({...x,pdfWidth:'303.5500'}));
  assert.equal(t.isFictionalRun({...x,pdfWidth:'303.550001'}),false);
});
test('the exact whole-unit maximum and verdict agree at every tested defect boundary',()=>{
  const t=find('print-lot-defect-tally'),run=(sample,bad,limit)=>t.run({sample,bad,limit});
  assert.match(run(1,1,'99.999999999'),/units at stated limit: 0\nSample result: over limit$/);
  assert.match(run(1,1,'100'),/units at stated limit: 1\nSample result: within limit$/);
  assert.match(run(200,1,'0.5'),/units at stated limit: 1\nSample result: within limit$/);
  assert.match(run(200,1,'0.49'),/units at stated limit: 0\nSample result: over limit$/);
  assert.match(run(3,1,'33.333333333333'),/Observed: 1 \/ 3 ≈ 33.333333%\n.*: 0\nSample result: over limit$/);
  assert.match(run(3,1,'33.333333333334'),/units at stated limit: 1\nSample result: within limit$/);
  assert.throws(()=>run(1,2,100),/must not exceed/);
  assert.throws(()=>run('1.000000000001',1,100),/whole count/);
  assert.throws(()=>run(1,1,'100.000000000001'),/between 0% and 100%/);
  assert.equal(t.run(example(t)),t.expected);
});

test('a printer template alone can check the revised cover; no inferred paper thickness',()=>{
  const t=find('perfect-bind-cover-spine'),{oldWrap,revisedWrap}=t.quickDemos;
  assert.match(t.run(oldWrap),/No caliper estimate.*\nSpine used.*11\.2 mm[\s\S]*short by 1\.2 mm/);
  assert.doesNotMatch(t.run(oldWrap),/minus estimate/);
  assert.match(t.run(revisedWrap),/exact match/);
  assert.match(t.binderReviewText(oldWrap,true),/Text pages: not supplied\nMeasured sheet caliper: not supplied/);
  assert.match(t.binderReviewText({...oldWrap,pages:'224'}),/Text pages: 224/);
  assert(t.isFictionalRun(oldWrap)&&t.isFictionalRun({...revisedWrap,binder:'11.200'}));
  assert(!t.isFictionalRun({...oldWrap,pdfWidth:'321.16'}));
  for(const x of [{binder:''},{binder:0},{caliper:'0.1'},{pages:'13'},{pages:'224',caliper:'0'}])assert.throws(()=>t.run({...oldWrap,...x}));
});
