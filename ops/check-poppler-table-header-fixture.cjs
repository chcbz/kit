'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {execFileSync,spawnSync}=require('node:child_process');
const fixtureDir=path.resolve(__dirname,'../public/collections/print');
const [pdfinfo='pdfinfo']=process.argv.slice(2).filter(arg=>arg!=='--write-readback');
// pdfinfo -v writes to stderr even when it succeeds.
const v=spawnSync(pdfinfo,['-v'],{encoding:'utf8'});
assert.equal(v.status,0);
const versionLine=(v.stdout+v.stderr).split('\n').find(line=>line.startsWith('pdfinfo version '));
assert.ok(versionLine,'Expected a Poppler pdfinfo version.');
const cases=[
 ['fictional-table-first-row-data.pdf',false],
 ['fictional-table-column-headers.pdf',true],
];
const sections=cases.map(([name,header])=>{
 const output=execFileSync(pdfinfo,['-struct-text',path.join(fixtureDir,name)],{
  encoding:'utf8',env:{...process.env,LC_ALL:'C'}
 }).replace(/\r\n/g,'\n');
 assert.match(output,/^Document\n {2}Table[^\n]*\n {4}TR\n/);
 const rows=output.split(/^ {4}TR\s*$/m).slice(1);
 assert.equal(rows.length,3);
 for(const [i,row] of rows.entries()){
  assert.deepEqual([...row.matchAll(/^ {6}(TH|TD)\b/gm)].map(m=>m[1]),
                   header&&i===0?['TH','TH']:['TD','TD']);
  assert.deepEqual([...row.matchAll(/"([^"]+)"/g)].map(m=>m[1]),
                   [['Item','Units'],['Blue folder','3'],['Gray pouch','8']][i]);
  assert.equal([...row.matchAll(/\/Scope\s+\/Column\b/g)].length,header&&i===0?2:0);
 }
 return '$ pdfinfo -struct-text '+name+'\n'+output.trimEnd();
});
const report=[versionLine,'Fictional controls; structure only, not a screen-reader test or a compliance certificate.',...sections].join('\n\n')+'\n';
if(process.argv.includes('--write-readback'))
 fs.writeFileSync(path.join(fixtureDir,'pdf-table-header-poppler-readback.txt'),report);
else process.stdout.write(report);
