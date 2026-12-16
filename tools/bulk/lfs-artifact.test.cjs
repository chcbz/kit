'use strict';
const {readFileSync}=require('node:fs'),vm=require('node:vm');
const {webcrypto}=require('node:crypto'),assert=require('node:assert/strict'),test=require('node:test');
const pack={TextDecoder,crypto:webcrypto};
vm.runInNewContext(readFileSync(require.resolve('./free-lfs-artifact.js'),'utf8'),pack);
const [tool]=pack.KitPack,expected=tool.fixturePointer,asset=new Blob([tool.fixtureAsset]);
const observed=tool.fields[1][2];
test('exact pointer bytes are detected and separate from materialized bytes',async()=>{
  const picked=await tool.readLfsArtifact(new Blob([expected]));
  assert.match(tool.run({expected,observed:picked}),/is a basic Git LFS v1 pointer, not the materialized asset/);
  const actual=await tool.readLfsArtifact(asset);
  assert.equal(actual,observed);
  assert.equal(tool.run({expected:expected.trimEnd(),observed:actual}),tool.expected);
  assert.equal(tool.isFictionalRun({expected,observed:picked}),true);
  const real=await tool.readLfsArtifact(new Blob([expected.replace('size 32','size 33')]));
  assert.equal(tool.isFictionalRun({expected:'',observed:real}),false);
  assert.match(tool.run({observed:real}),/is a basic Git LFS v1 pointer/);
});
test('noncanonical or extended pointers are not approved as real assets',async()=>{
  for(const raw of ['\uFEFF'+expected,expected.trimEnd(),expected.replace(/\n/g,'\r\n'),expected+'x'.repeat(1024),
    expected.replace('git-lfs.github.com','hawser.github.com'),expected.replace('oid sha256','ext-0-example sha256')]){
    assert.match(tool.run({observed:await tool.readLfsArtifact(new Blob([raw]))}),/not a supported canonical basic v1 pointer/);
  }
});
test('same-size tampering, count mismatch, and no hash have different outcomes',async()=>{
  const wrong=await tool.readLfsArtifact(new Blob([tool.fixtureAsset.replace('Kit','ABC').replace('KIT','ABC')]));
  assert.match(tool.run({expected,observed:wrong}),/SHA-256 differs/);
  assert.match(tool.run({expected,observed:'size 33'}),/Byte count differs/);
  assert.match(tool.run({expected,observed:'size 32'}),/not verified/);
  assert.match(tool.run({observed:await tool.readLfsArtifact(new Blob([]))}),/empty file/);
  assert.throws(()=>tool.run({expected:expected.replace('size 32','size 9223372036854775808'),observed}),/size range/);
  assert.match(tool.run({expected:expected.replace('size 32','size 9007199254740993'),observed:'size 9007199254740992'}),/declares 9007199254740993 bytes; observed 9007199254740992/);
});
test('oversize asset consumes only a prefix and requests independent SHA-256',async()=>{
  const large={size:33554433,slice(start,end){assert.equal(start,0);assert.equal(end,1024);return new Blob(['BINARY']);},
    arrayBuffer(){throw Error('Never read the whole oversize asset.');}};
  assert.equal(await tool.readLfsArtifact(large),'size 33554433');
});

test('diagnose historical version and CRLF separately only for otherwise complete pointers',async()=>{
  const legacy=expected.replace('git-lfs.github.com','hawser.github.com');
  const report=async raw=>tool.run({observed:await tool.readLfsArtifact(new Blob([raw]))});
  assert.match(await report(legacy),/legacy Hawser version URL, not/);
  assert.match(await report(expected.replaceAll('\n','\r\n')),/with CRLF line endings, not/);
  assert.match(await report(legacy.replaceAll('\n','\r\n')),/Hawser version URL and CRLF/);
  for(const raw of [legacy.trimEnd(),legacy+'extra\n',legacy.replace('size 32','size 03'),legacy.replace('sha256','sha1')])
    assert.doesNotMatch(await report(raw),/Hawser|CRLF|SHA-256 match/);
});
