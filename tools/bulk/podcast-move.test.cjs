'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-delivery.js');
const t=KitPack.find(t=>t.id==='podcast-feed-move-301-check');
const {queryKept,queryLost,samePreview}=t.quickDemos;
test('distinguish lost query from simultaneous wrong destination, suppress only demos',()=>{
 for(const pair of Object.values(t.quickDemos))assert(t.isFictionalRun(pair));
 assert.match(t.run(queryLost),/Location difference: missing query/);
 assert.doesNotMatch(t.run(queryKept),/difference:|Both sources/);
 assert.match(t.run(samePreview),/Both sources agree.*\nLocation difference: path.\nNew feed tag difference: path/);
 assert.equal(t.run(Object.fromEntries(t.fields.map(([k,,v])=>[k,v]))),t.expected);
});
test('relative Location, mixed differences, redaction and query delimiters',()=>{
 const pair={...queryKept,head:'HTTP/2 301\nLocation: /private?show=SECRET?x',tag:'http://new.example:8080/show.xml?show=SECRET'};
 assert(!t.isFictionalRun(pair));
 const out=t.run(pair);
 assert.match(out,/Location difference: host or port, path, changed query/);
 assert.match(out,/New feed tag difference: scheme, host or port, changed query/);
 assert.doesNotMatch(out,/private|SECRET|8080|example|weekly/);
 assert.match(t.run({...queryKept,expected:queryLost.tag.split('?')[0],tag:'https://new.example/show.xml?'}),/New feed tag difference: extra query/);
 assert.doesNotMatch(t.run({...queryKept,tag:'!multiple',head:'HTTP/2 302'}),/difference:|Both sources/);
});
