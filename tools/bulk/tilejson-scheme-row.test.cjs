'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
require('./free-tilejson-scheme-row.js');
const t=globalThis.KitPack[0],demo=Object.fromEntries(t.fields.map(([key,,value])=>[key,value]));
test('distinguishes correct, opposite, and other HTTP requests without exposing the template',()=>{
 assert.equal(t.run(demo),t.expected);
 assert.match(t.run({...demo,observed:'3/2/6'}),/matches the declared convention/);
 assert.match(t.run({...demo,observed:'3/2/2'}),/matches neither/);
 assert.match(t.run({...demo,observed:'3/3/6'}),/not comparable/);
 assert.match(t.run({...demo,observed:''}),/No observed request/);
 assert.doesNotMatch(t.run(demo),/example\.invalid/);
});
test('uses default XYZ only for an omitted scheme; rejects invalid coordinates and metadata',()=>{
 const capture=JSON.stringify({tilejson:'3.0.0',tiles:['test']});
 assert.match(t.run({...demo,capture}),/xyz \(default; scheme omitted\).*\nExpected request z\/x\/y: 3\/2\/1/);
 assert.match(t.run({...demo,requested:'0/0/0',observed:'0/0/0'}),/cannot distinguish/);
 assert.match(t.run({...demo,requested:'31/0/0',observed:''}),/31\/0\/2147483647/);
 assert.throws(()=>t.run({...demo,requested:'3/8/1'}),/within that zoom grid/);
 assert.throws(()=>t.run({...demo,observed:'https://example.com/3/2/1'}),/not a URL/);
 assert.throws(()=>t.run({...demo,capture:capture.replace('"tiles"','"scheme":null,"tiles"')}),/exactly xyz or tms/);
 assert.throws(()=>t.run({...demo,capture:'{"tilejson":"3.0.0","tiles":[]}'}),/at least one/);
});
test('published fictional case is recognized independent of JSON spacing and property order',()=>{
 const {tilejson,scheme,tiles}=JSON.parse(demo.capture);
 assert.equal(t.isFictionalRun({...demo,capture:JSON.stringify({tiles,tilejson,scheme})}),true);
 for(const observed of ['3/2/2','3/2/6'])assert.equal(t.isFictionalRun({...demo,observed}),true);
 assert.equal(t.isFictionalRun({...demo,observed:'3/2/3'}),false);
});

test('duplicate decision fields are ambiguous even if escaped, equal or shadowed',()=>{
 for(const [name,extra] of [['scheme','"sch\\u0065me":"xyz"'],['tilejson','"tilejson":"3.0.0"'],['tiles','"tiles":["PRIVATE"]']]){
  const capture='{'+extra+','+demo.capture.slice(1);
  for(const action of [()=>t.run({...demo,capture}),()=>t.validateJsonFile('capture',capture)])
   assert.throws(action,e=>e.message.includes('repeats '+name)&&!e.message.includes('PRIVATE'));
 }
 const capture='\uFEFF'+JSON.stringify({...JSON.parse(demo.capture),extra:[{scheme:'xyz'}],note:'"scheme": "xyz" } ] {'});
 assert.equal(t.run({...demo,capture}),t.expected);
});

test('TileJSON 2.2.0 row pairs at zoom 3 and omitted scheme control',()=>{
 const doc={tilejson:'2.2.0',tiles:['https://example.invalid/{z}/{x}/{y}.png'],minzoom:0,maxzoom:3};
 for(const [y,opposite] of [[2,5],[3,4]]){
  const requested='3/4/'+y;
  const capture=JSON.stringify({...doc,scheme:'tms'});
  t.validateJsonFile('capture',capture);
  assert(t.run({capture,requested,observed:requested}).includes('Expected request z/x/y: 3/4/'+opposite+'.'));
  assert.match(t.run({capture,requested,observed:'3/4/'+opposite}),/matches the declared/);
  assert.match(t.run({capture:JSON.stringify(doc),requested,observed:requested}),/xyz \(default; scheme omitted\)/);
 }
 assert.throws(()=>t.run({...demo,capture:JSON.stringify({...doc,tilejson:'2.0.0'})}),/2.2.0 or 3.0.0/);
});
