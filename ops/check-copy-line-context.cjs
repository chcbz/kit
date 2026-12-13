'use strict';
// Pass the path to an independently installed @electric-sql/pglite package.
const {PGlite}=require(require('node:path').resolve(process.argv[2]));
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/../tools/bulk/free-csv-delivery-handoff.js','utf8');
const locator=vm.runInNewContext(source+';KitPack',{TextEncoder,TextDecoder,URL}).find(t=>t.id==='csv-record-physical-line-locator');
(async()=>{
 const db=new PGlite();
 try{
  const input=locator.quickDemos.copyEndLine;
  assert.ok(locator.isFictionalRun(input));
  assert.match(locator.run(input),/physical lines 4–5/);
  await db.exec('CREATE TEMP TABLE import_stage(day int, notes text)');
  const copy=text=>db.exec("COPY import_stage FROM '/dev/blob' WITH (FORMAT csv, HEADER true)",{blob:new Blob([text])});
  await assert.rejects(copy(input.data),e=>e.message==='extra data after last expected column'&&e.where.startsWith('COPY import_stage, line 5:'));
  await copy(input.data.replace(/,extra$/,''));
  const {rows}=await db.query('select * from import_stage order by day');
  assert.deepEqual(rows,[{day:1,notes:'top\nbottom'},{day:2,notes:'done\nlate'}]);
  console.log((await db.query("show server_version")).rows[0].server_version,'COPY line 5; corrected control preserves both multiline notes.');
 }finally{await db.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
