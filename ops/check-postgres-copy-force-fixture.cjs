'use strict';
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const {runInNewContext}=require('node:vm');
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
    const source=readFileSync(resolve(__dirname,'../tools/bulk/free-database-handoff.js'),'utf8');
    const tool=runInNewContext(source+'\nglobalThis',{TextEncoder,TextDecoder,URL}).KitPack.find(t=>t.id==='postgres-copy-csv-null-review');
    const readTypes=async()=>{
      const {rows}=await db.query('SELECT unquoted_marker IS NULL AS first_is_null, quoted_marker IS NULL AS second_is_null FROM kit_force_null_demo');
      return Object.values(rows[0]);
    };
    const preview=(forceNull,forceNotNull)=>tool.run({record:row,marker:'NA',forceNull,forceNotNull})
      .split('\n').slice(0,2).map(line=>line.includes(': SQL NULL'));
    assert.deepEqual(await readTypes(),[false,true]);
    assert.deepEqual(preview('2','1'),[false,true]);
    const [{rows}]=await db.exec(readback);
    assert.deepEqual(rows,[{unquoted_marker:'NA',quoted_is_null:true,other_literal:'ordinary'}]);
    const after=await db.query("SELECT to_regclass('pg_temp.kit_force_null_demo') AS still_present");
    assert.deepEqual(after.rows,[{still_present:null}]);
    await db.exec(setup);
    const swapped=statement.replace('FROM STDIN',"FROM '/dev/blob'")
      .replace('FORCE_NULL (quoted_marker), FORCE_NOT_NULL (unquoted_marker)',
        'FORCE_NULL (unquoted_marker), FORCE_NOT_NULL (quoted_marker)');
    await db.exec(swapped,{blob:new Blob([row+'\n'])});
    assert.deepEqual(await readTypes(),[true,false]);
    assert.deepEqual(preview('1','2'),[true,false]);
    await db.exec('ROLLBACK');
    console.log('PostgreSQL '+version+': fictional FORCE fixture reproduced and rolled back.');
  }finally{await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
