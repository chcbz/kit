'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const root=path.resolve(__dirname,'../..');
const fixture=name=>path.join(root,'public/collections/print/ifc-id-'+name+'.csv');
function run(...args){
  const r=spawnSync(process.execPath,[path.join(root,'ops/ifc-inventory.cjs'),...args],{encoding:'utf8'});
  assert.ifError(r.error);
  return r;
}
test('IFC CLI reports the five published positions and no identifiers',()=>{
  const r=run(fixture('before'),fixture('after'));
  assert.equal(r.status,1);
  assert.equal(r.stdout.replaceAll('\r\n','\n'),fs.readFileSync(fixture('findings'),'utf8').replaceAll('\r\n','\n'));
  assert.equal(r.stderr,'');
});
test('IFC CLI distinguishes a stable CSV from malformed or reversed inputs',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ifc-check-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'private.csv'),bad=path.join(dir,'private-invalid.csv');
  const header=fs.readFileSync(fixture('inventory-template'),'utf8').trimEnd();
  fs.writeFileSync(file,'\uFEFF'+header+'\r\n"private,entry",IfcDoor,0000000000000000000009,unchanged\r\n');
  fs.writeFileSync(bad,Buffer.from([255,254]));
  const clean=run(file,file);
  assert.equal(clean.status,0);
  assert.equal(clean.stdout,'before_data_row,after_data_row,issue\r\n');
  for(const args of [[bad,file],[fixture('after'),fixture('before')],[file,fixture('after')],[file,dir],[file],[file,file+'.missing']]){
    const r=run(...args);
    assert.equal(r.status,2);assert.equal(r.stdout,'');assert.doesNotMatch(r.stderr,/private|IfcDoor|000000/);
  }
});
