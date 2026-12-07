'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {zipMembers}=require('../../ops/epub-opf-fixture.cjs');
require('./epub-zip-opf.js');
require('./free-h5p-library-presence.js');
const [t]=globalThis.KitPack, {content,missingLibraries,controlLibraries}=t.fixture;
const capture=JSON.stringify({content,libraries:missingLibraries});
const metadata=libs=>[
 ['h5p.json',JSON.stringify({...content,title:'private'}),8],
 ...libs.map((lib,i)=>['library-'+i+'/library.json',JSON.stringify({...lib,license:'Ignored'}),8]),
 ['content/content.json','This is intentionally not a JSON document.',0],
 ['unrelated/gallery/library.json','This nested member is not parsed.',0]
];
const blob=parts=>new Blob([zipMembers(parts)]);
test('unknown destination distinctly reports different version vs absent package library',()=>{
  assert.equal(t.run({capture}),t.expected);
  assert.match(t.reviewCsv({capture}),/different_package_version_site_unknown\r\n1,editorDependencies,1,not_in_package_site_unknown/);
  assert.match(t.reviewCsv({capture,installed:'-'}),/different_version_only\r\n1,editorDependencies,1,absent_from_supplied_inventories/);
});
test('an exact destination version covers a reference without pretending the package supplies it',()=>{
  const installed='H5P.ExampleWidget 1.2\r\nH5PEditor.ExampleWidget 1.2\r\n';
  assert.match(t.run({capture,installed}),/Exact version seen: 3\/3/);
  assert.match(t.reviewCsv({capture,installed}),/1,preloadedDependencies,1,installed_exact\r\n1,editorDependencies,1,installed_exact/);
  assert.doesNotMatch(t.reviewCsv({capture,installed}),/Example|1\.2/);
  assert.throws(()=>t.run({capture,installed:'H5P.ExampleWidget 1.2.1'}),/destination inventory line 1/);
});
test('reads real ZIP members locally, ignoring content and unrelated metadata paths',async()=>{
  const first=await t.readLocal(blob(metadata(missingLibraries)),()=>false);
  const control=await t.readLocal(blob(metadata(controlLibraries)),()=>false);
  assert.equal(first,capture);
  assert.equal(t.isFictionalRun({capture:control,installed:'-'}),true);
  assert.match(t.run({capture:control}),/Exact version seen: 3\/3/);
  assert.doesNotMatch(control,/private|title|license/);
});
test('reject unsupported captures and ambiguous or invalid metadata',async()=>{
  await assert.rejects(t.readLocal(blob([['course/h5p.json','{}',0]]),()=>false),/no h5p\.json/);
  await assert.rejects(t.readLocal(blob(metadata([...missingLibraries,missingLibraries[0]])),()=>false),/same library and major\/minor/);
  await assert.rejects(t.readLocal(blob([['h5p.json','not-json',8]]),()=>false),/not valid UTF-8 JSON/);
});
