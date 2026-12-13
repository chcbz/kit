'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),path=require('node:path');
const q=require('../../public/caption-preflight/checker.js');
const fixture=readFileSync(path.join(__dirname,'../../public/caption-preflight/fictional-delivery-limits.json'),'utf8');
test('limits round-trip omits input, metadata and duration',()=>{
  const data=q.decodeProfile('\uFEFF'+fixture);
  assert.equal(q.encodeProfile({...data,subtitle:'private',videoEnd:'00:00:12,000',label:'private-name'}),fixture);
  const args=[data.chars,data.speed,'UTF-8',data.minGap,data.maxLines,data.requirePlainUtf8,'',data.minDuration];
  assert.equal(q.check(q.checklistSample,...args).rows.length,3);
  assert.equal(q.check(q.checklistRevised,...args).rows.length,0);
});
test('unknown fields, wrong versions and noncanonical types do not become settings',()=>{
  const data=JSON.parse(fixture);
  for(const value of [null,[],{...data,format:'other'},{...data,videoEnd:'00:00:02,000'},
    {...data,__proto__:null,requirePlainUtf8:1},{...data,chars:'30'},{...data,maxLines:21},{...data,minGap:1.5},
    {...data,minDuration:60001},{...data,speed:null}]){
    assert.throws(()=>q.decodeProfile(JSON.stringify(value)));
  }
  assert.throws(()=>q.decodeProfile(' '.repeat(2049)),/2 KiB/);
  assert.throws(()=>q.encodeProfile({...data,chars:NaN}),/whole-number/);
});

test('duplicate limits cannot silently replace a client rule in either profile version',()=>{
  const v2=q.encodeProfile({...JSON.parse(fixture),maxDuration:7000});
  for(const source of [fixture,v2]){
    const changed=source.replace('"speed": 16','"speed": 16, "speed": 24');
    assert.throws(()=>q.decodeProfile(changed),/Repeated setting/);
    assert.throws(()=>q.decodeProfile(changed.replace('"speed"',String.raw`"sp\u0065ed"`)),/Repeated setting/);
    assert.throws(()=>q.decodeProfile(source.replace('{','{"speed":{"ignored":"x:y"},')),/Repeated setting/);
    assert.deepEqual(q.decodeProfile(source.replace('"speed"',String.raw`"sp\u0065ed"`)),JSON.parse(source));
  }
});
