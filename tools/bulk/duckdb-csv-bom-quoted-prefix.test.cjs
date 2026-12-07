'use strict';
const { test }=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ctx={TextDecoder};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'free-database-handoff.js'),'utf8'),ctx);
const tool=ctx.KitPack.find(t=>t.id==='duckdb-csv-bom-quoted-prefix-review');
const bom='\ufeff';
const read=raw=>tool.readCsvHeader(new Blob([raw]));

test('preserves the exact source-byte distinction between the reported fixture and BOM-free control',async()=>{
  const bytes=Buffer.from(tool.duckBomSample),without=bytes.subarray(3);
  const withResult=await read(bytes),withoutResult=await read(without);
  assert.equal(withResult,'bom-trailing-comma:fictional');
  assert.equal(withoutResult,'no-bom:fictional');
  assert.equal(tool.run({prefix:withResult}),tool.expected);
  assert.equal(tool.isFictionalRun({prefix:withResult}),true);
  assert.equal(tool.isFictionalRun({prefix:withoutResult}),true);
  assert.match(tool.run({prefix:withoutResult}),/does not match/);
});

test('matches quoted comma-at-close only and excludes other separators, doubled quotes and open fields',async()=>{
  assert.equal(await read(bom+'"clé,""秘密,",second\r\nX,2\r\n'),'bom-trailing-comma');
  assert.equal(await read(bom+'"a,b",second\r\nX,2\r\n'),'bom-other-quoted');
  assert.equal(await read(bom+'"a,"\r\nX\r\n'),'bom-other-quoted');
  assert.equal(await read(bom+'"a,";second\n'),'bom-incomplete');
  assert.equal(await read(bom+'"a,\nb,",second\n'),'bom-incomplete');
  assert.equal(await read(bom+'"unclosed,\n1,2'),'bom-incomplete');
  assert.equal(await read(bom+'a,b\n1,2'),'bom-not-quoted');
  assert.equal(await read(bom+' "a,",b\n'),'bom-not-quoted');
  assert.equal(await read('\n"a,",b\n'),'no-bom');
  const result=await read(bom+'"秘密,",internal\n1,2');
  assert.equal(tool.isFictionalRun({prefix:result}),false);
  assert.doesNotMatch(tool.run({prefix:result}),/秘密|internal/);
});

test('uses at most 8 KiB, treats a split field or separator as inconclusive, and never reads the rest',async()=>{
  const raw=Buffer.from(bom+'"'+'x'.repeat(8198)+',",hidden\n');
  const file={size:raw.length,slice(start,end){assert.equal(start,0);assert.equal(end,8192);return new Blob([raw.subarray(start,end)]);}};
  assert.equal(await tool.readCsvHeader(file),'bom-incomplete');
  assert.equal(await read(bom+'"'+'x'.repeat(8186)+',",beyond'),'bom-incomplete');
  assert.equal(await read(bom+'"'+'x'.repeat(8187)+'🌱,",beyond'),'bom-incomplete');
});

test('rejects unsupported input and invalid UTF-8 without reproducing source bytes',async()=>{
  await assert.rejects(read(''),/nonempty/);
  await assert.rejects(read(Buffer.from([255,254,34,0])),/not UTF-8/);
  await assert.rejects(read(Buffer.from([0,0,254,255,34])),/not UTF-8/);
  await assert.rejects(read('"a\0,b",c'),/NUL byte/);
  await assert.rejects(read(Buffer.from([239,187,191,34,192,44,34,44,98])),/not valid UTF-8/);
  assert.throws(()=>tool.run({prefix:'data, rows'}),/Open a local CSV/);
});
