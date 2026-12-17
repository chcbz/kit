'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {zipMembers}=require('../../ops/epub-opf-fixture.cjs');
const cli=require.resolve('../../ops/zip-delivery.cjs');
const header='source,line,other_source,other_line,issue_code\r\n';
function setup(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kit-zip-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const bundled=path.join(dir,'single.cjs');
  fs.writeFileSync(bundled,[require.resolve('./free-zip-handoff.js'),cli].map(f=>fs.readFileSync(f,'utf8')).join('\n'));
  return (names,expected,single=false)=>{
    fs.writeFileSync(path.join(dir,'private.zip'),Array.isArray(names)?zipMembers(names.map(n=>[n,'private content',0])):names);
    fs.writeFileSync(path.join(dir,'private.txt'),expected);
    const r=spawnSync(process.execPath,[single?bundled:cli,'private.zip','private.txt'],{cwd:dir,encoding:'utf8'});
    assert.doesNotMatch(r.stdout+r.stderr,/private/i);
    return r;
  };
}
test('final ZIP: case collision, prior loss and repaired build are distinct',t=>{
  const check=setup(t),names=['Private.csv','private.csv'],expected=names.join('\n');
  let r=check(names,expected);assert.equal(r.status,1);
  assert.equal(r.stdout,header+'archive,2,archive,1,folded_file_path\r\n');
  r=check([names[0]],expected,true);assert.equal(r.status,1);
  assert.equal(r.stdout,header+'expected,2,archive,1,expected_alias_only\r\n');
  r=check(['Private.csv','other.csv'],'\uFEFFPrivate.csv\r\nother.csv\r\n',true);
  assert.equal(r.status,0);assert.equal(r.stdout,header);
});
test('expected files are required, not an exclusion list; reject unreadable inputs',t=>{
  const check=setup(t);
  assert.equal(check(['a','b'],'a').status,0);
  assert.match(check(['a'],'b').stdout,/expected_missing_file/);
  assert.match(check(['a'],'a\na').stdout,/expected_repeated_path/);
  for(const r of [check(['private'],'\n'),check(['a'],Buffer.from([255])),check('not zip','b'),check(['a'],'b'.repeat(560001))]){
    assert.equal(r.status,2);assert.equal(r.stdout,'');assert.match(r.stderr,/incomplete/);
  }
});
