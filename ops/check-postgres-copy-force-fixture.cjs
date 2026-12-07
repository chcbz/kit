'use strict';
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const assert=require('node:assert/strict');
const {PGlite}=require(resolve(process.argv[2]));
const sql=readFileSync(resolve(__dirname,'../public/collections/commerce/postgres-copy-force-null-fixture.sql'),'utf8');
const match=/^([\s\S]*?)^(COPY [\s\S]*?;)\n([^\n]+)\n\\\.\n([\s\S]+)$/m.exec(sql);
assert.ok(match);
const [,setup,statement,row,readback]=match;
(async()=>{
  const db=new PGlite();
  try{
    const {rows:[{version}]}=await db.query("SELECT current_setting('server_version') AS version");
    await db.exec(setup);
    await db.exec(statement.replace('FROM STDIN',"FROM '/dev/blob'"),{blob:new Blob([row+'\n'])});
    const [{rows}]=await db.exec(readback);
    assert.deepEqual(rows,[{unquoted_marker:'NA',quoted_is_null:true,other_literal:'ordinary'}]);
    const after=await db.query("SELECT to_regclass('pg_temp.kit_force_null_demo') AS still_present");
    assert.deepEqual(after.rows,[{still_present:null}]);
    console.log('PostgreSQL '+version+': fictional FORCE fixture reproduced and rolled back.');
  }finally{await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
