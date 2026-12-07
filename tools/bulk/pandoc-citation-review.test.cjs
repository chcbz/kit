'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
require('./free-reference-handoff.js');
const t=globalThis.KitPack.find(x=>x.id==='pandoc-citation-id-library-review');
const [draft,fixed,library]=t.citationFixtures;
const header='side,position,first_library_position,issue\r\n';
test('native Pandoc outputs reproduce a case-only missing key with a clean control',()=>{
 a.equal(t.run({draft,library}),t.expected);
 a.equal(t.reviewCsv({draft,library}),header+'citation,2,,missing_id\r\n');
 a.equal(t.reviewCsv({draft:fixed,library}),header);
 a.ok(t.isFictionalRun({draft:'\uFEFF'+JSON.stringify(JSON.parse(draft),null,2)+'\r\n',library}));
});
test('duplicate CSL IDs are reported by position; input values never enter the report',()=>{
 const refs=JSON.parse(library);
 refs.push({...refs[0],title:'private'});
 a.equal(t.reviewCsv({draft,library:JSON.stringify(refs)}),header+'library,3,1,duplicate_id\r\ncitation,2,,missing_id\r\n');
 a.doesNotMatch(t.run({draft,library:JSON.stringify(refs)}),/private|river2020|Harbor2021/);
});
test('checks nested body citations in source order but excludes nocite and fallback',()=>{
 const doc=JSON.parse(draft), para=doc.blocks[0];
 doc.meta.nocite={t:'MetaInlines',c:[{t:'Cite',c:[[{citationId:'*'}],[]]}]};
 const cite=para.c.find(n=>n.t==='Cite');
 cite.c[1].push({t:'Cite',c:[[{citationId:'not-a-body-citation'}],[]]});
 doc.blocks=[{t:'BlockQuote',c:[para]},para];
 a.equal(t.reviewCsv({draft:JSON.stringify(doc),library}),header+'citation,2,,missing_id\r\ncitation,4,,missing_id\r\n');
});
test('rejects inline bibliography, malformed Cite nodes and bad library entries',()=>{
 const doc=JSON.parse(draft);
 doc.meta.references={t:'MetaList',c:[]};
 a.throws(()=>t.run({draft:JSON.stringify(doc),library}),/Inline references/);
 delete doc.meta.references;
 doc.blocks.push({t:'Cite',c:[[{citationId:0}],[]]});
 a.throws(()=>t.run({draft:JSON.stringify(doc),library}),/citationId/);
 a.throws(()=>t.run({draft,library:'[{"id":7}]'}),/string id/);
 a.throws(()=>t.run({draft:'[]',library}),/Pandoc JSON object/);
});
test('locates the exact JSON tokens, not another occurrence of the same value',()=>{
 const cite='{"c":[[{"citationId":"old","prefix":"a:b","citationId":"Mi\\u0073s"}],[]],"t":"Cite"}';
 const draft='\uFEFF{"blocks":[{"t":"Str","c":"Miss"},{"c":['+cite+','+cite+'],"t":"BlockQuote"}],"meta":{},"pandoc-api-version":[1]}';
 const library='[{"id":"same","title":"same"},{"title":"same","id":"sa\\u006de"}]';
 const locations=t.citationLocations({draft,library});
 a.deepEqual(locations.map(x=>x.label),[
  'Library entry 2 — repeated ID','Library entry 1 — first ID for entry 2',
  'Citation 1 — missing key','Citation 2 — missing key'
 ]);
 const spans=locations.map(({key,path})=>t.citationToken(key==='draft'?draft:library,path));
 a.deepEqual(spans.map(x=>x.from),[
  library.lastIndexOf('"sa\\u006de"'),library.indexOf('"same"'),
  draft.indexOf('"Mi\\u0073s"'),draft.lastIndexOf('"Mi\\u0073s"')
 ]);
 a.equal(draft.slice(spans[3].from,spans[3].to),'"Mi\\u0073s"');
 const pretty=JSON.stringify(JSON.parse(draft.slice(1)),null,2);
 a.equal(t.citationToken(pretty,locations[3].path).from,pretty.lastIndexOf('"Miss"'));
 a.doesNotMatch(t.reviewCsv({draft,library}),/Miss|same|006d/);
});
