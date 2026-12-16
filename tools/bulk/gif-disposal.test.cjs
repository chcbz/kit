'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
require('./free-gif-loop-readback.js');
const [,tool]=globalThis.KitPack;
const read=bytes=>tool.readLocal(new Blob([Uint8Array.from(bytes)]));

test('GIF has one changed disposal bit; image rectangles and frame data are unchanged',async()=>{
 const [a,b]=tool.fixtures.map(x=>Buffer.from(x));
 assert.equal(a.length,b.length);
 const change=[...a.keys()].filter(i=>a[i]!==b[i]);
 assert.deepEqual(change,[19+23+3]);
 assert.equal(a[change[0]]^b[change[0]],8);
 const keep=await read(a),restore=await read(b);
 assert.match(tool.run({capture:keep}),/Restore to previous: 0/);
 assert.equal(tool.run({capture:restore}),tool.expected);
 assert.ok(tool.isFictionalRun({capture:keep})&&tool.isFictionalRun({capture:restore}));
});

test('GIF graphic control survives comments but is consumed by a plain-text rendering block',async()=>{
 const src=tool.fixtures[1], afterSecondControl=19+23+8;
 const withBlock=block=>[...src.slice(0,afterSecondControl),...block,...src.slice(afterSecondControl)];
 const comment=await read(withBlock([33,254,1,65,0]));
 assert.match(tool.run({capture:comment}),/Image 2: .*restore to previous/);
 const plain=await read(withBlock([33,1,12,0,0,0,0,1,0,1,0,1,1,1,0,1,65,0]));
 assert.match(tool.run({capture:plain}),/Image 2: .*no graphic control/);
 assert.equal(tool.isFictionalRun({capture:plain}),false);
});

test('GIF distinguishes absent, zero and reserved disposal; rejects incomplete blocks',async()=>{
 const bytes=[...tool.fixtures[0]];
 bytes[19+3]=0;
 bytes[19+23+3]=7<<2;
 const capture=await read(bytes);
 assert.match(tool.run({capture}),/Image 1: .*unspecified \(0\)/);
 assert.match(tool.run({capture}),/Image 2: .*reserved disposal \(7\)/);
 await assert.rejects(read(bytes.slice(0,-1)),/ends inside a block/);
 bytes[19+2]=3;
 await assert.rejects(read(bytes),/four-byte/);
});

test('only kept, in-screen patches are counted against the next image, never the loop seam',async()=>{
 const raw=await read(tool.fixtures[0]);
 assert.match(tool.run({capture:raw}),/Image 2 → 3: 1 pixel outside the next rectangle/);
 const compare=(rectangles,screen=[10,10])=>tool.run({capture:JSON.stringify({screen,rectangles,fictional:false})});
 const a=[0,0,4,3,1], b=[2,1,4,3,1];
 assert.match(compare([a,b]),/Image 1 → 2: 8 pixels outside/);
 assert.match(compare([b,a]),/Image 1 → 2: 8 pixels outside/);
 assert.match(compare([a,[4,0,2,3,1]]),/12 pixels outside/);
 assert.match(compare([a,b],[5,5]),/outside logical screen; comparison skipped/);
 for(const mode of [null,0,2,3,4,7])assert.doesNotMatch(compare([[0,0,4,3,mode],b]),/→/);
 assert.doesNotMatch(compare([b,[0,0,10,10,1]]),/→/);
 assert.doesNotMatch(compare([a]),/→/);
});
