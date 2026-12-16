'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./free-zip-handoff.js');
require('./epub-zip-opf.js');
const {zipMembers}=require('../../ops/epub-opf-fixture.cjs');
const t=globalThis.KitPack.find(t=>t.id==='gerber-job-zip-layer-readback');
const fixture={job:t.fields[0][2],entries:t.fields[1][2],jobPath:t.fields[2][2]};
const aligned={...fixture,job:t.goodJob,entries:t.goodEntries};
const changeJob=(edit)=>{
  const job=JSON.parse(aligned.job);
  edit(job);
  return {...aligned,job:JSON.stringify(job)};
};
test('a declaration gap and absent declared path are separate, without leaking names',()=>{
  assert.equal(t.run(fixture),t.expected);
  assert.equal(t.reviewCsv(fixture),'job_row,copper_layer,issue\r\n2,2,path_missing_from_zip\r\n,3,missing_copper_declaration\r\n');
  assert.match(t.run(aligned),/Findings: 0\./);
});
test('match exactly from the optional job folder, without merging case or duplicate names',()=>{
  const nested={...aligned,jobPath:'release/sample-board-job.gbrjob',entries:aligned.entries.replace(/^/gm,'release/')};
  assert.match(t.run(nested),/Findings: 0\./);
  const entries=nested.entries.replace('In1_Cu.g1','in1_cu.g1')+'\nrelease/In2_Cu.g2';
  assert.match(t.reviewCsv({...nested,entries}),/2,2,case_only_zip_match\r\n3,3,duplicate_zip_entries/);
  assert.match(t.reviewCsv({...nested,jobPath:'release/Sample-board-job.gbrjob'}),/,,job_case_only_zip_match/);
});
test('ambiguous path and layer declarations cannot produce a clean readback',()=>{
  assert.throws(()=>t.run({...aligned,jobPath:'../sample-board-job.gbrjob'}),/literal/);
  assert.throws(()=>t.run({...aligned,entries:aligned.entries+'\n../x'}),/parent segments/);
  assert.match(t.reviewCsv(changeJob(j=>j.FilesAttributes[0].Path='../outside')),/1,1,unsupported_job_relative_path/);
  assert.match(t.reviewCsv(changeJob(j=>j.FilesAttributes[0].FileFunction=' copper,L1,Top')),/unsupported_copper_function/);
  assert.match(t.reviewCsv(changeJob(j=>delete j.FilesAttributes[4].FileFunction)),/missing_file_function/);
  for(const count of [undefined,0,'4',2.5,257]){
    assert.throws(()=>t.run(changeJob(j=>j.GeneralSpecs.LayerNumber=count)),/LayerNumber/);
  }
});
test('an exact reference with a differently cased alias warns without treating it as missing',()=>{
  const caseDemo={...aligned,entries:t.caseEntries};
  assert.match(t.run(caseDemo),/recognized in-range layer numbers: 4\.\nFindings: 1\.\nJob row 2 \(L2\): zip case collision\./);
  assert.equal(t.reviewCsv(caseDemo),'job_row,copper_layer,issue\r\n2,2,zip_case_collision\r\n');
  assert.equal(t.isFictionalRun(caseDemo),true);
  assert.match(t.reviewCsv({...aligned,entries:aligned.entries+'\nSample-board-job.gbrjob'}),/,,job_zip_case_collision/);
  assert.match(t.run({...aligned,entries:aligned.entries+'\nbackup/in1_cu.g1'}),/Findings: 0\./);
});
test('ZIP directory read preserves fixture exclusion, rejects damage and cancellation',async()=>{
  const zip=new Blob([zipMembers(aligned.entries.split('\n').reverse().map(n=>[n,'fictional',0]))]);
  const entries=await t.readZipNames(zip);
  assert.equal(t.isFictionalRun({...aligned,entries}),true);
  assert.equal(t.isFictionalRun({...aligned,entries:entries+'\nnew.txt'}),false);
  await assert.rejects(t.readZipNames(zip.slice(0,-1)),/ZIP end record/);
  await assert.rejects(t.readZipNames(zip,()=>true),/canceled/);
});
test('one ZIP opens a deflated job under its folder and skips layer member reads',async()=>{
  const names=aligned.entries.split('\n').map(n=>'fabrication/'+n),path=names[0];
  const bombSafeFiller=Buffer.alloc(500*1024,0x41);
  const parts=names.map((name,i)=>[name,i===0?aligned.job:i===1?bombSafeFiller:'fictional',i===0?8:0]);
  const blob=new Blob([zipMembers(parts)]),slices=[];
  const readOnlyBlob={size:blob.size,slice(a,b){slices.push([a,b]);return blob.slice(a,b);}};
  const values=await t.readJobArchive(readOnlyBlob,()=>false);
  assert.equal(values.jobPath,path);
  assert.equal(values.entries,names.join('\n'));
  assert.match(t.run(values),/Findings: 0\./);
  assert.equal(t.isFictionalRun(values),true);
  assert.ok(slices.every(([a,b])=>b<100000||a>400000),'the middle of the large layer was not read');
});
test('one-file import refuses ambiguous jobs, bad CRC, unsupported paths and oversized metadata',async()=>{
  const make=(members,opts)=>new Blob([zipMembers(members,opts)]);
  const path='release/sample-board-job.gbrjob';
  const member=[path,aligned.job,8];
  const read=file=>t.readJobArchive(file,()=>false);
  await assert.rejects(read(make([['not-a-job.txt','none',0]])),/exactly one/);
  await assert.rejects(read(make([member,['release/other.GBRJOB',aligned.job,0]])),/exactly one/);
  await assert.rejects(read(make([member,member])),/duplicate/);
  await assert.rejects(read(make([member],{path,wrongCRC:true})),/CRC/);
  await assert.rejects(read(make([member,['../layer.gbr','fictional',0]])),/parent segments/);
  await assert.rejects(read(make([[path,' '.repeat(100001),8]])),/oversized/);
  await assert.rejects(t.readJobArchive(make([member]),()=>true),/canceled/);
});

test('a basename elsewhere is a clue, not a resolved path',()=>{
 const {otherFolder,correctFolder}=t.quickDemos;
 for(const input of [otherFolder,correctFolder])assert.equal(t.isFictionalRun(input),true);
 assert.match(t.run(otherFolder),/Job row 2 \(L2\): path missing from zip\. Same filename elsewhere in ZIP: 1 entry/);
 assert.equal(t.reviewCsv(otherFolder),'job_row,copper_layer,issue\r\n2,2,path_missing_from_zip\r\n');
 assert.match(t.run(correctFolder),/Findings: 0/);
 const two={...otherFolder,entries:otherFolder.entries+'\nprivate/In1_Cu.g1'};
 assert.match(t.run(two),/elsewhere in ZIP: 2 entries/);
 assert.doesNotMatch(t.run(two)+t.reviewCsv(two),/private|In1_Cu|backup/);
 assert.doesNotMatch(t.run({...otherFolder,entries:otherFolder.entries+'\nin1_cu.g1'}),/elsewhere/);
});
