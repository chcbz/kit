'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./free-reference-handoff.js');
const t=KitPack.find(t=>t.id==='pandoc-citation-id-library-review');
const pair=t.quickDemos.citationDuplicate;
test('a matched but ambiguous citation links back to the exact body token',()=>{
 assert(t.isFictionalRun(pair));
 assert.match(t.run(pair),/Library entry 3: duplicate ID .*Body occurrences: 1; first at citation 1/);
 const jump=t.citationLocations(pair).at(-1);
 assert.equal(jump.key,'draft');
 const token=t.citationToken(pair.draft,jump.path);
 assert.equal(pair.draft.slice(token.from,token.to),'"river2020"');
 assert.equal(t.reviewCsv(pair),'side,position,first_library_position,issue\r\nlibrary,3,1,duplicate_id\r\n');
});
test('multiple duplicates share one body locator; uncited duplicates do not invent a location',()=>{
 const doc=JSON.parse(pair.draft);
 doc.blocks.push({t:'BlockQuote',c:[doc.blocks[0]]});
 const refs=JSON.parse(pair.library);
 refs.push(refs[0],{id:'not-in-body'},{id:'not-in-body'});
 const input={draft:JSON.stringify(doc),library:JSON.stringify(refs)};
 assert(!t.isFictionalRun(input));
 assert.match(t.run(input),/Body occurrences: 2; first at citation 1/);
 assert.match(t.run(input),/No exact match in body citations/);
 assert.doesNotMatch(t.run(input)+t.reviewCsv(input),/river2020|not-in-body|Fictional/);
 assert.equal(t.citationLocations(input).filter(r=>r.key==='draft').length,1);
});
