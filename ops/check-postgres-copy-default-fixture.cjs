'use strict';
// Run with an independently installed @electric-sql/pglite module path.
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const assert=require('node:assert/strict');
const {PGlite}=require(resolve(process.argv[2]));
const fixture=readFileSync(resolve(__dirname,'../public/collections/commerce/postgres-copy-default-fixture.sql'),'utf8');
const match=/^([\s\S]*?)^(COPY [\s\S]*?;)\n([^\n]+)\n\\\.\n+([\s\S]+)$/m.exec(fixture);
assert.ok(match,'Expected one inline COPY fixture');
const [,setup,statement,row,readback]=match;
const sql=statement.replace('FROM STDIN',"FROM '/dev/blob'");
assert.notEqual(sql,statement);
assert.match(row,/,ordinary$/);
const broken=row.replace(/,ordinary$/,',__DEFAULT__');

(async()=>{
  const db=new PGlite();
  const copy=record=>db.exec(sql,{blob:new Blob([record+'\n'])});
  try{
    const {rows:[{version}]}=await db.query("SELECT current_setting('server_version') AS version");
    await db.exec(setup);
    await copy(row);
    const expected={request_default:'configured',quoted_marker:'__DEFAULT__',empty_is_null:true,no_default:'ordinary'};
    const [{rows}]=await db.exec(readback);
    assert.deepEqual(rows,[expected]);
    await db.exec(setup);
    await assert.rejects(copy(broken),e=>e.message==='unexpected default marker in COPY data'&&e.detail.includes('"no_default"'));
    await db.exec('ROLLBACK');
    const after=await db.query("SELECT to_regclass('pg_temp.kit_copy_default_demo') AS still_present");
    assert.deepEqual(after.rows,[{still_present:null}]);
    console.log('PostgreSQL '+version+': published SQL fixture data reproduced both cases and rolled back');
  }finally{await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
