'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),{runInNewContext}=require('node:vm');
require('./free-zip-handoff.js');
const {zipMembers}=require('../../ops/epub-opf-fixture.cjs');
const tool=globalThis.KitPack.find(t=>t.id==='scorm-zip-root-manifest-check');
test('downloadable case siblings preserve both exact counts and do not count as real input',()=>{
 const control=tool.quickDemos.rootZip, mixed=tool.quickDemos.caseSiblingsZip;
 assert.equal(mixed.launch,control.launch);
 assert.equal(mixed.entries,control.entries+'\nIMSMANIFEST.XML\nlaunch/Index.html');
 assert.equal(tool.isFictionalRun(mixed),true);
 const report=tool.run(mixed);
 assert.match(report,/Exact root manifest entries: 1\.[\s\S]*Root manifest case variant — input line 4: "IMSMANIFEST\.XML"/);
 assert.match(report,/Exact launch path entries: 1\.[\s\S]*Case sibling — input line 5: "launch\/Index\.html"/);
 assert.match(report,/Next: resolve the differently cased root manifest names/);
});
const file=(...names)=>new Blob([zipMembers(names.map(name=>[name,'fictional',8]))]);

test('root, wrong case, nested and duplicate names are not conflated',async()=>{
 const entries=await tool.readZip(file('imsmanifest.xml','IMSMANIFEST.XML','course/imsmanifest.xml','imsmanifest.xml','start.html'));
 assert.match(tool.run({entries,launch:'start.html'}),/Exact root manifest entries: 2[\s\S]*Root case variants: 1; manifest names inside folders: 1[\s\S]*Duplicate exact root manifests[\s\S]*Exact launch path entries: 1/);
 assert.match(tool.run({entries:'imsmanifest.xml\nlaunch/index.html',launch:'launch/index.html'}),/One exact root manifest name was found[\s\S]*Exact launch path entries: 1/);
 assert.match(tool.run({entries:'IMSMANIFEST.XML\nimsmanifest.xml/',launch:''}),/Exact root manifest entries: 0[\s\S]*Root case variants: 1/);
 assert.throws(()=>tool.run({entries,launch:'../start.html'}),/literal relative ZIP filename/);
});
test('truncated central metadata and canceled file reads fail without returning partial names',async()=>{
 const original=file('imsmanifest.xml');
 await assert.rejects(tool.readZip(original.slice(0,original.size-1)),/No ordinary ZIP end record/);
 await assert.rejects(tool.readZip(original,()=>true),/canceled/);
 const empty=await tool.readZip(file());
 assert.equal(empty,'');
});
test('manifest diagnostics point to exact input lines without counting directories or case variants as exact files',()=>{
 const report=tool.run({entries:'imsmanifest.xml\r\n\r\nIMSMANIFEST.XML\r\ncourse/iMsMaNiFeSt.XmL\r\nimsmanifest.xml\r\ncourse/imsmanifest.xml/',launch:''});
 assert.match(report,/Duplicate root manifest — input line 1:[\s\S]*Duplicate root manifest — input line 5:/);
 assert.match(report,/Root manifest case variant — input line 3: "IMSMANIFEST.XML"/);
 assert.match(report,/Manifest inside folder — input line 4: "course\/iMsMaNiFeSt.XmL"/);
 assert.match(report,/Root case variants: 1; manifest names inside folders: 1/);
 assert.doesNotMatch(report,/input line 6:/);
 const clean=tool.run({entries:'imsmanifest.xml\nlaunch/index.html',launch:'launch/index.html'});
 assert.doesNotMatch(clean,/manifest.* — input line/i);
});
test('launch lookup preserves whitespace and does not promote case, suffix or duplicate hints to exact matches',()=>{
 const entries='imsmanifest.xml\nLaunch/Index.html\nwrapped/launch/index.html\nstart.html \notherstart.html';
 const run=launch=>tool.run({entries,launch});
 assert.match(run('launch/index.html'),/Exact launch path entries: 0[\s\S]*Case-only launch candidates: 1[\s\S]*Launch suffix under an extra folder: 1/);
 assert.match(run('launch/index.html'),/Case-only — input line 2: "Launch\/Index\.html"[\s\S]*Extra folder — input line 3: "wrapped\/launch\/index\.html"[\s\S]*not confirmed launch targets/);
 assert.match(run('start.html'),/Exact launch path entries: 0/);
 assert.doesNotMatch(run('start.html'),/Case-only launch candidates|Launch suffix/);
 assert.match(run('start.html '),/Exact launch path entries: 1/);
 assert.match(tool.run({entries:'imsmanifest.xml\nstart.html\nstart.html',launch:'start.html'}),/Exact launch path entries: 2[\s\S]*Duplicate exact launch/);
});
test('candidate previews count duplicate rows, cap display and quote unusual names',()=>{
 const run=entries=>tool.run({entries,launch:'start.html'});
 const nested=['dir/start.html','dir/start.html','\u202edir/<tag>/start.html',...Array.from({length:4},(_,i)=>'f'+i+'/start.html')];
 const result=run(['imsmanifest.xml','',...nested].join('\r\n'));
 assert.match(result,/extra folder: 7/);
 assert.match(result,/input line 3: "dir\/start\.html"[\s\S]*input line 4: "dir\/start\.html"/);
 assert.ok(result.includes('"\\u202edir/<tag>/start.html"'));
 assert.match(result,/Showing the first 5 extra folder entries/);
 assert.doesNotMatch(result,/f2\/start\.html/);
 assert.match(run('a'.repeat(200)+'/start.html'),/truncated; see input line/);
 const duplicate=run('start.html\nstart.html\nSTART.HTML\ndir/start.html');
 assert.match(duplicate,/Exact launch path entries: 2[\s\S]*Case sibling — input line 3: "START.HTML"/);
 assert.doesNotMatch(duplicate,/Case-only —|Extra folder —/);
});
test('next action is ordered by root, provided path, exact count and case siblings',()=>{
 const run=(entries,launch='start.html')=>tool.run({entries,launch});
 assert.match(run('wrapped/imsmanifest.xml\nstart.html'),/Next: restore one exact imsmanifest.xml at the ZIP root/);
 assert.match(run('imsmanifest.xml\nIMSMANIFEST.XML\nstart.html'),/Other case spellings of the root manifest coexist[\s\S]+Exact launch path entries: 1[\s\S]+Next: resolve the differently cased root manifest names/);
 assert.match(run('imsmanifest.xml',''),/Next: if launch is failing, read the intended filename/);
 assert.match(run('imsmanifest.xml\nSTART.HTML'),/Next: reconcile the intended launch name/);
 assert.match(run('imsmanifest.xml\nstart.html\nSTART.HTML'),/Exact launch path entries: 1[\s\S]*Case variants alongside the exact launch path: 1[\s\S]*Next: verify which spelling/);
 assert.match(run('imsmanifest.xml\nstart.html'),/Next: read the manifest references and reproduce the launch as a learner/);
});
test('both published archive fixtures are excluded from real-use metrics',async()=>{
 const wrapped=tool.fields[0][2],root=tool.pairedFixtureEntries;
 assert.equal(root,wrapped.replace(/^course\//gm,''));
 for(const names of [wrapped,root]){
  const entries=await tool.readZip(file(...names.split('\n').reverse()));
  assert.equal(tool.isFictionalRun({entries:entries.replace(/\n/g,'\r\n')+'\r\n',launch:'different.html'}),true);
  assert.equal(tool.isFictionalRun({entries:entries+'\ncourse.js'}),false);
 }
 assert.match(tool.run({entries:root,launch:'launch/index.html'}),/Exact root manifest entries: 1\.[\s\S]*Exact launch path entries: 1\./);
});

test('a rejected replacement ZIP holds previous names until an explicit recovery',async()=>{
 const element=(state={})=>({listeners:{},...state,
  addEventListener(name,fn){this.listeners[name]=fn;},
  dispatchEvent(event){return this.listeners[event.type]?.(event);}});
 const main=element(),pick=element({dataset:{},closest:()=>main}),run=element({focus(){}});
 const entries=element({value:'imsmanifest.xml\nfirst.html'}),reuse=element({hidden:true}),status=element();
 const nodes={'scorm-zip-file':pick,'f-entries':entries,'scorm-zip-status':status,'tool-run':run,
  'scorm-zip-reuse':reuse,'f-launch':element({value:'first.html'})};
 runInNewContext(readFileSync(require.resolve('./scorm-zip-entry-import.js'),'utf8'),{KitPack:[tool],Event,
  document:{getElementById:id=>nodes[id],querySelectorAll:()=>[]}});
 const open=blob=>{pick.files=[blob];return pick.dispatchEvent(new Event('change'));};
 const failed=new Blob(['not a ZIP']);
 await open(failed);
 assert.equal(entries.value,'imsmanifest.xml\nfirst.html');
 assert.equal(run.disabled,true);
 assert.equal(reuse.hidden,false);
 nodes['f-launch'].dispatchEvent(new Event('input'));
 assert.equal(run.disabled,true);
 reuse.dispatchEvent(new Event('click'));
 assert.equal(run.disabled,false);
 assert.match(status.textContent,/previous entry names, not the failed ZIP/);
 await open(failed);
 await open(file('imsmanifest.xml','new.html'));
 assert.equal(entries.value,'imsmanifest.xml\nnew.html');
 assert.equal(run.disabled,false);
 assert.equal(reuse.hidden,true);
});
