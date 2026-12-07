'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const png=require('../../ops/episode-art-fixture.cjs');
const ctx={Uint8Array,DataView};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'free-delivery.js'),'utf8'),ctx);
const tool=ctx.KitPack.find(t=>t.id==='podcast-rss-episode-art-preflight');
const read=(bytes)=>tool.readLocal(new Blob([bytes]));
const report=async(bytes)=>tool.run({capture:await read(bytes)});

test('episode artwork distinguishes a thumbnail, minimum size, and PNG transparency declarations',async()=>{
  assert.equal(await report(png()),tool.expected);
  assert.match(await report(png(1400,1400)),/No size or declared-transparency findings/);
  assert.match(await report(png(1400,1400,true)),/has an alpha channel/);
  assert.match(await report(png(1400,1400,false,true)),/transparency via tRNS/);
  assert.match(await report(png(3001,1)),/edge exceeds 3000 px/);
  await assert.rejects(read(png().subarray(0,42)),/crosses the file boundary/);
});

test('episode artwork reads dimensions from baseline and progressive JPEG headers, without decoding pixels',async()=>{
  for(const marker of ['c0','c2']){
    const jpg=Buffer.from('ffd8ff'+marker+'000b080bb80bb801011100ffda0008010100003f00','hex');
    assert.deepEqual(JSON.parse(await read(jpg)),{format:'JPEG',width:3000,height:3000,alpha:'none'});
    assert.match(await report(jpg),/Does not decode pixels/);
    await assert.rejects(read(jpg.subarray(0,-1)),/crosses the file boundary/);
  }
});
