'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {zipMembers}=require('../../ops/epub-opf-fixture.cjs');
require('./free-zip-name-encoding.js');
const [tool]=globalThis.KitPack;
const input=(name,flag=0)=>zipMembers([[name,'test payload',0,flag]]);
const capture=async bytes=>JSON.parse(await tool.readLocal(new Blob([bytes])));
const codes=async bytes=>(await capture(bytes)).issues.map(row=>row[1]);
test('unmarked and declared UTF-8 compare without emitting the name',async()=>{
  const sample=input(tool.demoName),control=input(tool.demoName,0x800);
  assert.equal(sample.length,control.length);
  assert.equal(sample.filter((v,i)=>v!==control[i]).length,2);
  const classified=await capture(sample);
  assert.deepEqual(classified,{entries:1,issues:[[1,'unmarked_utf8_candidate']],fictional:true});
  assert.deepEqual(await capture(control),{entries:1,issues:[],fictional:true});
  assert.equal(tool.reviewCsv({capture:JSON.stringify(classified)}),'entry,issue\r\n1,unmarked_utf8_candidate\r\n');
});
test('ASCII, undecodable legacy name and a bad UTF-8 claim are separate',async()=>{
  assert.deepEqual(await codes(input('report.txt')),[]);
  const name=Buffer.from([0x82,0x2e,0x74,0x78,0x74]);
  assert.deepEqual(await codes(input(name)),['unmarked_legacy_bytes']);
  assert.deepEqual(await codes(input(name,0x800)),['invalid_flagged_utf8']);
});
test('local/central mismatch codes are separate',async()=>{
  const zip=input('report.txt');
  zip.writeUInt16LE(0x800,6);
  zip[30]='R'.charCodeAt(0);
  assert.deepEqual(await codes(zip),['utf8_flag_mismatch','name_bytes_mismatch']);
});
test('multiple entries keep central order and no filename leaks',async()=>{
  const zip=zipMembers([['report.txt','x',8],['rapport-é.txt','y',0,0],[Buffer.from([0x82]),'z',0,0x800]]);
  const report=await capture(zip);
  assert.deepEqual(report,{entries:3,issues:[[2,'unmarked_utf8_candidate'],[3,'invalid_flagged_utf8']],fictional:false});
  assert.doesNotMatch(tool.run({capture:JSON.stringify(report)}),/report\.txt|rapport|payload/);
});
test('truncation, unsupported layouts, cancellation and replaced header are rejected',async()=>{
  const zip=input('report.txt');
  await assert.rejects(capture(zip.subarray(0,-3)),/end record/);
  const disk=Buffer.from(zip);disk.writeUInt16LE(1,disk.length-18);
  await assert.rejects(capture(disk),/single-disk/);
  const local=Buffer.from(zip);local.writeUInt32LE(0);
  await assert.rejects(capture(local),/metadata|headers/);
  await assert.rejects(tool.readLocal(new Blob([zip]),()=>true),/canceled/);
});
