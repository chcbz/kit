'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./free-epub-identifier-batch.js');
const tool=globalThis.KitPack[0],fixture=tool.fields[0][2],header=fixture.split('\n')[0];
test('reports cross-edition collisions and intra-edition variation separately',()=>{
 assert.equal(tool.run({rows:fixture}),tool.expected);
 assert.doesNotMatch(tool.expected,/urn:uuid|fictional-edition/);
});
test('repeat rows are harmless and identifier matching is literal',()=>{
 const rows=header+'\r\nA\turn:isbn:9780000000011\r\nA\turn:isbn:9780000000011\r\nB\t9780000000011\r\n';
 assert.match(tool.run({rows}),/shared identifier groups: 0; keys with more than one identifier: 0/);
 assert.equal(tool.isFictionalRun({rows:fixture.replaceAll('\n','\r\n')+'\r\n'}),true);
});
test('unsafe input fails with a physical line and no echoed identifiers',()=>{
 for(const rows of [header+'\nA\t',header+'\nA\t private', header+'\nA\tx\ty'])
  assert.throws(()=>tool.run({rows}),e=>/Line 2:/.test(e.message)&&!/private/.test(e.message));
 assert.throws(()=>tool.run({rows:'ed\tidentifier\nA\tx'}),/header/);
});
