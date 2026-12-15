'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
require('./free-accessibility-handoff.js');
const t=KitPack.find(t=>t.id==='wcag-placeholder-alpha-contrast-readback');
const old=KitPack.find(t=>t.id==='wcag-text-contrast-size-threshold');
const sample=Object.fromEntries(t.fields.map(([k,,v])=>[k,v]));
const run=overrides=>t.run({...sample,...overrides});

test('composes independent alpha and opacity before linearizing sRGB luminance',()=>{
  assert.equal(run({}),t.expected);
  assert.match(t.run(t.placeholderControl),/Effective ink alpha: 0\.64\.[\s\S]*6\.707584:1[\s\S]*Meets/);
  assert.match(run({ink:'rgb(100% 0% 0% / 50%)',opacity:'50%',back:'#00f'}),/rgb\(63\.75 0 191\.25\)/);
  assert.match(run({ink:'#0008',opacity:'.5'}),/Effective ink alpha: 0\.266667/);
  assert.match(run({ink:'#00000000',opacity:'0.68'}),/1\.000000:1/);
  assert.ok(t.isFictionalRun({ink:'rgb(0 0 0 / 64%)',back:'rgb(100% 100% 100%)',opacity:'100%'}));
});
test('the exact threshold is compared before rounding display',()=>{
  const down=run({ink:'rgb(118.656356 118.656356 118.656356)',opacity:'1'});
  const up=run({ink:'rgb(118.656357 118.656357 118.656357)',opacity:'1'});
  for(const text of [down,up])assert.match(text,/4\.500000:1 \(display rounded\)/);
  assert.match(down,/Meets the 4\.5:1/);
  assert.match(up,/Below the 4\.5:1/);
});
test('does not guess transparent backgrounds, clamping, unsupported spaces or layer groups',()=>{
  for(const back of ['#fff8','rgba(255,255,255,.9)','linear-gradient(#eee,#fff)'])assert.throws(()=>run({back}),/opaque/);
  for(const opacity of ['', '1.2', '101%', '50 %', '-.5'])assert.throws(()=>run({opacity}),/decimal/);
  for(const ink of ['color(display-p3 0 0 0 / .4)','rgb(300 0 0 / .5)','rgba(0,0,0,1000%)'])assert.throws(()=>run({ink}),/sRGB|Ink alpha/);
  assert.throws(()=>old.run({...old.lithosCase,text:'rgb(255 255 255 / .5)'}),/fully opaque/);
  assert.equal(old.run(old.lithosCase),old.expected);
});
test('the gray-background controls vary just ink or just size and remain fictional',()=>{
  const d=old.quickDemos;
  for(const sample of Object.values(d))assert.ok(old.isFictionalRun(sample));
  assert.match(old.run(d.whiteSmall),/4\.478089:1[\s\S]*4\.5:1 \(non-large text\)[\s\S]*Below/);
  assert.match(old.run(d.blackSmall),/4\.689500:1[\s\S]*4\.5:1 \(non-large text\)[\s\S]*Meets/);
  assert.match(old.run(d.whiteLarge),/4\.478089:1[\s\S]*3:1 \(large text\)[\s\S]*Meets/);
  assert.ok(old.isFictionalRun({...d.whiteLarge,text:'rgb(255 255 255)',size:'24'}));
  assert.ok(!old.isFictionalRun({...d.whiteLarge,size:'25px'}));
});

test('whole-percent opacity hint uses the original ink alpha and unrounded ratio',()=>{
  assert.match(run({}),/above: 84% \(4\.547924:1\)/);
  assert.match(run({opacity:'83%'}),/4\.443678:1[\s\S]*Below/);
  assert.doesNotMatch(run({opacity:'84%'}),/First whole-percent/);
  assert.match(run({ink:'#fff',back:'#000',opacity:'0'}),/above: 46%/);
  assert.match(run({ink:'#000',back:'#fff',opacity:'0'}),/above: 54%/);
  assert.match(run({ink:'rgb(118.656356 118.656356 118.656356)',opacity:'.9'}),/above: 100%/);
  for(const ink of ['rgb(118.656357 118.656357 118.656357)','#0000','#777','rgba(0,0,0,.45)'])
    assert.match(run({ink}),/No whole-percent opacity/);
});

test('opaque neutral fallback is reproducible at both luminance extremes and in between',()=>{
 assert.match(run({ink:'#777',opacity:'100%'}),/color: #767676; opacity: 1; \(4\.542/);
 assert.match(run({ink:'#666',back:'#000'}),/color: #757575;/);
 for(const back of ['#fff','#000','#777','#333','#08a','#182548']){
  const report=run({back,ink:'#0000'});
  const [,ink,ratio]=report.match(/color: (#[a-f0-9]{6}); opacity: 1; \(([0-9.]+):1/);
  assert.ok(Number(ratio)>=4.5);
  const recheck=run({ink,back,opacity:'1'});
  assert.ok(recheck.includes(ratio+':1')&&recheck.includes('Meets'));
  assert.doesNotMatch(recheck,/Neutral option/);
 }
 assert.doesNotMatch(run({}),/Neutral option/);
 assert.ok(t.isFictionalRun({ink:'#777777',back:'#ffffff',opacity:'100%'}));
 assert.ok(!t.isFictionalRun({ink:'#787878',back:'#ffffff',opacity:'100%'}));
});
