'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('../bulk/media.js');
const tool=globalThis.KitPack.find(t=>t.id==='bilingual-cue-pairer');
const pair=(i,start,end,text)=>i+'\n00:00:'+start+' --> 00:00:'+end+'\n'+text;
const first=pair(1,'01,000','03,000','Hello'), french=pair(1,'01,000','03,000','Bonjour');
const next=pair(2,'04,000','06,000','Bye');
const tr=(end)=>pair(2,'04,000',end,'Au revoir');
test('exact stack, order and caption boundaries preserved',()=>{
  assert.equal(tool.run({src:first+'\n\n'+next,other:french+'\n\n'+tr('06,000')}),first+'\nBonjour\n\n'+next+'\nAu revoir');
});
test('different cue counts take priority over timing differences',()=>{
  assert.throws(()=>tool.run({src:first+'\n\n'+next+'\n\n'+pair(3,'07,000','09,000','Later'),other:french+'\n\n'+tr('06,200')}),error=>{
    assert.match(error.message,/^Cue position 3 has no matching cue \(3 first; 2 translated\)/);
    assert.match(error.message,/check for a missing, extra or split cue/);
    assert.match(error.message,/First positional difference: Cue position 2 differs.*start 0 ms, end \+200 ms.*No SRT was created/);
    return true;
  });
  assert.throws(()=>tool.run({src:first+'\n\n'+next,other:french}),/Cue position 2 has no matching cue \(2 first; 1 translated\)/);
});
test('same-length tracks report exact signed changes across positions and bound the detail',()=>{
  const src=[first,next,pair(3,'07,000','09,000','Three'),pair(4,'10,000','12,000','Four'),pair(5,'13,000','15,000','Five')].join('\n\n');
  const other=[french,tr('06,200'),pair(3,'06,995','09,000','Trois'),pair(4,'10,100','12,100','Quatre'),pair(5,'13,000','15,001','Cinq')].join('\n\n');
  assert.throws(()=>tool.run({src,other}),error=>{
    assert.match(error.message,/Cue position 2 differs.*start 0 ms, end \+200 ms/);
    assert.match(error.message,/Cue position 3 differs.*start -5 ms, end 0 ms/);
    assert.match(error.message,/Cue position 4 differs.*start \+100 ms, end \+100 ms/);
    assert.doesNotMatch(error.message,/Cue position 5/);
    assert.match(error.message,/Showing 3 of 4 positional timing differences\. No SRT was created\.$/);
    return true;
  });
});
test('malformed tracks identify which input needs attention',()=>{
  assert.throws(()=>tool.run({src:'WEBVTT',other:french}),/^Error: First SRT: Expected numbered SRT block/);
  assert.throws(()=>tool.run({src:first,other:'WEBVTT'}),/^Error: Translated SRT: Expected numbered SRT block/);
});
