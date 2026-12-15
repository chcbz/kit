'use strict';
const test=require('node:test'),a=require('node:assert/strict');
require('./free-podcast-pubdate.js');
const dates=KitPack.at(-1);
require('./free-podcast-transcript.js');
const tags=KitPack.at(-1);
for(const [name,t] of [['dates',dates],['transcripts',tags]])test(name+': one duplicate blocks both sides without claiming success',()=>{
 const {duplicateGuid,distinctGuid}=t.quickDemos;
 a(t.isFictionalRun(duplicateGuid)&&t.isFictionalRun(distinctGuid));
 a.match(t.run(duplicateGuid),/before 2 of 2, after 1 of 1/);
 a.match(t.run(duplicateGuid),/No .* could be compared/);
 a.match(t.run(distinctGuid),/before 1 of 2, after 0 of 1/);
 a.match(t.run(distinctGuid),t===dates?/unchanged dates: 1/:/Lost all declarations: 1/);
 a.doesNotMatch(t.reviewCsv(duplicateGuid)+t.run(duplicateGuid),/episode-a|2024/);
 const reversed={before:duplicateGuid.after,after:duplicateGuid.before};
 a.match(t.run(reversed),/before 1 of 1, after 2 of 2/);
});
test('two date problems in one matched pair make one unusable pair, not two',()=>{
 const invalid='podcast-pubdate-pairs\n["private",null]';
 const out=dates.run({before:invalid,after:invalid});
 a.match(out,/Unique GUID pairs: 1; unchanged dates: 0; findings: 2/);
 a.match(out,/Comparable date pairs: 0; changed: 0; matched but unusable dates: 1/);
 a.doesNotMatch(out,/private/);
});
