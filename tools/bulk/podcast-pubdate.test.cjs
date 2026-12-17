'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const [tool,diff]=vm.runInNewContext(fs.readFileSync(require.resolve('./free-podcast-pubdate.js'),'utf8'));
const rows=(...values)=>({src:['pubDate',...values].join('\n')});
test('example isolates offsets, missing tags, repeated tags, weekday and impossible date',()=>{
 const src=tool.fields[0][2];
 assert.equal(tool.run({src}),tool.expected);
 assert.equal(tool.reviewCsv({src}),'item,finding,previous_item\r\n2,newer,1\r\n4,missing,\r\n5,ambiguous,\r\n6,weekday,\r\n7,invalid,\r\n');
});
test('compares UTC across midnight, keeps equal dates and does not use a weekday mismatch as baseline',()=>{
 const sample=rows('Mon, 01 Jan 2024 01:00 +0200','Sun, 31 Dec 2023 18:00 EST','Mon, 01 Jan 2024 01:00 GMT',
  'Sun, 31 Dec 2023 23:15 GMT');
 assert.equal(tool.reviewCsv(sample),'item,finding,previous_item\r\n3,newer,2\r\n');
 const wrong=rows('01 Jan 2024 01:00 UT','Sun, 01 Jan 2024 15:00 GMT','01 Jan 2024 03:00 GMT');
 assert.match(tool.reviewCsv(wrong),/2,weekday,\r\n3,newer,1\r\n/);
});
test('separates unsupported syntax from impossible dates and rejects invalid table shape',()=>{
 const sample=rows('5 Jun 24 07:00 GMT','5 Jun 2024 07:00 -0000','5 Jun 2024 07:00 +2400',
  '29 Feb 2023 07:00 GMT','29 Feb 2024 07:00 GMT');
 assert.match(tool.reviewCsv(sample),/1,unsupported,\r\n2,unsupported,\r\n3,invalid,\r\n4,invalid,\r\n$/);
 assert.throws(()=>tool.run({src:'pubDate'}),/1–1,500/);
});
const pairs=(...rows)=>['podcast-pubdate-pairs',...rows.map(row=>JSON.stringify(row))].join('\n');
test('migration diff aligns by GUID rather than position and excludes offset-only rewrites',()=>{
 const args=Object.fromEntries(diff.fields.map(([key,,value])=>[key,value]));
 assert.equal(diff.run(args),diff.expected);
 assert.equal(diff.reviewCsv(args),'before_item,after_item,finding,shift_seconds\r\n2,1,date_changed,7200\r\n3,,not_in_after,\r\n,3,not_in_before,\r\n');
});
test('never resolves duplicate or unusable GUIDs and never exports GUIDs or dates',()=>{
 const day='Sat, 07 Sep 2024 12:00 GMT';
 const args={before:pairs(['PRIVATE',day],['PRIVATE',day],[null,day],['same',day],['missing',day]),
 after:pairs(['PRIVATE',day],['same','Sat, 07 Sep 2024 11:59 GMT'],['missing',null])};
 const csv=diff.reviewCsv(args);
 assert.equal(csv,'before_item,after_item,finding,shift_seconds\r\n3,,before_unusable_guid,\r\n1,,before_repeated_guid,\r\n2,,before_repeated_guid,\r\n4,2,date_changed,-60\r\n5,3,after_date_missing,\r\n');
 assert.doesNotMatch(csv,/PRIVATE|2024/);
 assert.throws(()=>diff.run({before:'podcast-pubdate-pairs\n{}',after:args.after}),/Before item 1/);
});

test('tied instants are informational, independent of inversion and invalid rows',()=>{
 const a='Mon, 01 Jan 2024 01:00 +0200',b='Sun, 31 Dec 2023 18:00 EST',c='31 Dec 2023 22:59 GMT';
 const input=rows(a,c,'-',b,c,a,'Sun, 01 Jan 2024 01:00 +0200');
 const result=tool.run(input);
 assert.match(result,/2 UTC group\(s\), 5 items/);
 assert.match(result,/Same instant: items 1, 4, 6\.\nSame instant: items 2, 5\./);
 assert.equal(tool.reviewCsv(input),'item,finding,previous_item\r\n3,missing,\r\n4,newer,2\r\n6,newer,5\r\n7,weekday,\r\n');
 assert.doesNotMatch(result,/2024|2023|EST/);
 const demo=tool.quickDemos.tiedDates;
 assert.equal(tool.isFictionalRun(demo),true);
 assert.equal(tool.isFictionalRun(input),false);
 assert.match(tool.run(demo),/findings: 0\.\nShared publication times:/);
 assert.equal(tool.reviewCsv(demo),'item,finding,previous_item\r\n');
 assert.match(tool.run(rows(...Array(1500).fill(a))),/1499, 1500\./);
});

test('latest UTC group includes nonadjacent ties; never fills a missing date',()=>{
 const dates=rows('1 Jan 2024 01:00 +0200','-','1 Jan 2024 01:00 GMT','31 Dec 2023 20:00 -0500','1 Jan 2024 00:00 GMT');
 assert.match(tool.run(dates),/Latest usable pubDate at item\(s\): 3, 4\. Unusable dates excluded/);
 assert.match(tool.run(rows('-','!')),/No usable pubDate/);
});
test('latest episode group uses original positions even after a reorder, and excludes additions',()=>{
 const x=diff.quickDemos.latestSwap;
 assert.equal(diff.isFictionalRun(x),true);
 assert.match(diff.run(x),/1 → 2\. Latest group changed/);
 const d='01 Jan 2024 00:00 GMT',later='01 Jan 2024 00:01 GMT';
 const before=pairs(['hidden',later],['a',d],['b',d],['c',later]);
 const after=pairs(['c',null],['b',d],['a',d],['added',later]);
 assert.match(diff.run({before,after}),/2, 3 → 2, 3\. Latest group unchanged/);
 assert.match(diff.run({before,after:pairs(['b',later],['a',d])}),/2, 3 → 3\. Latest group changed/);
 assert.doesNotMatch(diff.run({before,after:pairs(['c',null])}),/Latest group/);
 assert.doesNotMatch(diff.run({before,after}),/hidden|added|GMT/);
});
