'use strict';
const A=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),vm=require('node:vm');
const [t]=vm.runInNewContext(fs.readFileSync(require.resolve('./free-billing-rounding-scope.js'),'utf8')+';KitPack');
const demo=Object.fromEntries(t.fields.map(([k,,v])=>[k,v]));
const data=(rows,extra)=>({...demo,entries:'billing_group\tduration_seconds\n'+rows.join('\n'),...extra});
test('sample contrasts group totals and keeps exact-boundary control',()=>{
 A.equal(t.run(demo),t.expected);
 A.match(t.run(demo),/Group starting on line 2: 3 entries; raw 30m 00s; each entry 90m 00s; after grouping 30m 00s/);
 A.match(t.reviewCsv(demo),/2,3,1800,5400,1800,3600\r\n5,1,1800,1800,1800,0/);
});
test('nearest ties round up with integer seconds; down can give a negative delta',()=>{
 const tie=data(['g\t30','g\t30','g\t0'],{minutes:'1',direction:'nearest'});
 A.match(t.reviewCsv(tie),/2,3,60,120,60,60/);
 A.match(t.reviewCsv({...tie,direction:'down'}),/2,3,60,0,60,-60/);
});
test('a zero net must not hide offsetting per-group differences',()=>{
 const x=data(['Alpha\t30','Alpha\t30','Beta\t29','Beta\t29'],{minutes:'1',direction:'nearest'});
 const report=t.run(x);
 A.match(report,/Groups: 2; differing: 2/);
 A.match(report,/Each entry minus after grouping: 0m 00s/);
 A.match(report,/Offsets across groups: 1 higher by a total of \+1m 00s; 1 lower by a total of −1m 00s/);
 A.match(t.reviewCsv(x),/2,2,60,120,60,60\r\n4,2,58,0,60,-60/);
 A.doesNotMatch(report+t.reviewCsv(x),/Alpha|Beta/);
});
test('case-separated groups, repeated group, and zero do not vanish',()=>{
 const x=data(['Private\t0','private\t120','Private\t10'],{minutes:'1'});
 A.match(t.reviewCsv(x),/2,2,10,60,60,0\r\n3,1,120,120,120,0/);
 A.doesNotMatch(t.run(x)+t.reviewCsv(x),/private/i);
});
test('exclude exact sample copies even if rounding switches; reject malformed rows',()=>{
 A.ok(t.isFictionalRun({entries:'\uFEFF'+demo.entries.replaceAll('\n','\r\n')+'\r\n'}));
 A.equal(t.isFictionalRun(data(['g\t0'])),false);
 for(const row of ['g\t','g\t1.5','g\t-1','g\t5\tx'])A.throws(()=>t.run(data([row])),/Line 2/);
 A.throws(()=>t.run({...demo,minutes:'0'}),/120/);
 A.throws(()=>t.run({...demo,direction:'other'}),/nearest/);
});
test('native CSV uses physical source positions, ignores breaks and non-billable records, and keeps report days separate',()=>{
 const sample={...demo,entries:'\uFEFF'+t.csvDemo.replaceAll('\n','\r\n')+'\r\n'};
 A.ok(t.isFictionalRun(sample));
 A.match(t.run(sample),/Excluded 1 non-billable and 1 break/);
 A.match(t.reviewCsv(sample),/^first_csv_line[^\r]+\r\n2,3,1800,5400,1800,3600\r\n6,1,1800,1800,1800,0/);
 A.doesNotMatch(t.reviewCsv(sample)+t.run(sample),/Demo client|Example user|Example A|Design|2026-01/);
});
test('trailing empty lines are not records, but blank fields and internal blank rows still fail',()=>{
 for(const entries of [demo.entries,t.csvDemo]){
  const input={...demo,entries};
  const padded={...input,entries:'\uFEFF'+entries.replaceAll('\n','\r\n')+'\r\n\r\n\r'};
  A.equal(t.run(padded),t.run(input));
  A.equal(t.reviewCsv(padded),t.reviewCsv(input));
  A.ok(t.isFictionalRun(padded));
  A.throws(()=>t.run({...input,entries:entries+'\n\t\n\n'}),/Line 6|CSV line 9/);
  A.throws(()=>t.run({...input,entries:entries.replace('\n','\n\n')}),/Line 2|CSV line 2/);
 }
 A.throws(()=>t.run({...demo,entries:t.csvDemo+'\n,,,,,,,,,,,\n\n'}),/CSV line 9/);
 A.throws(()=>t.run(data(['g\t'],{entries:'billing_group\tduration_seconds\ng\t\n\n'})),/Line 2/);
 A.equal(t.isFictionalRun(data(['g\t5\n\n'])),false);
});
test('native CSV rejects partial completed records and bad quoting instead of silently dropping hours',()=>{
 const x=entries=>({...demo,entries});
 A.throws(()=>t.run(x(t.csvDemo.replace('0:10:00','0.16'))),/CSV line 2/);
 A.throws(()=>t.run(x(t.csvDemo.replace('2026-01-05 09:00:00','2026-02-31 09:00:00'))),/CSV line 2/);
 A.throws(()=>t.run(x(t.csvDemo.replace('"Design, draft"','"Design, draft"x'))),/record starting on line 2/);
 A.throws(()=>t.run(x(t.csvDemo.replaceAll(',Yes,No,',',No,No,'))),/No billable/);
});
test('native cross-day grouping uses the whole file but keeps different clients and exact project names separate',()=>{
 const entries=t.csvDemo+'\n'+[
  'Test,,Example A,Second client,Example user,2026-01-05 11:00:00,2026-01-05 11:10:00,0:10:00,0.1667,Yes,No,',
  'Test,,example A,Demo client,Example user,2026-01-05 11:00:00,2026-01-05 11:10:00,0:10:00,0.1667,Yes,No,'
 ].join('\n');
 const x={...demo,entries,minutes:'45',csvScope:'project'};
 A.match(t.run(x),/Groups: 3; differing: 1/);
 A.match(t.run(x),/across dates in this file/);
 A.match(t.reviewCsv(x),/2,4,3600,10800,5400,5400\r\n9,1,600,2700,2700,0\r\n10,1,600,2700,2700,0/);
 A.doesNotMatch(t.reviewCsv(x)+t.run(x),/Second client|Demo client|example A|2026-01/i);
 A.match(t.run({...x,csvScope:'day'}),/Groups: 4; differing: 1/);
 A.throws(()=>t.run({...x,csvScope:'monthly'}),/Choose a Solidtime CSV grouping/);
});
test('the Solidtime grouping control never overrides an explicit TSV invoice group',()=>{
 const x=data(['A\t600','B\t600','A\t600']);
 A.equal(t.reviewCsv({...x,csvScope:'project'}),t.reviewCsv(x));
 A.equal(t.run({...x,csvScope:'project'}),t.run(x));
 A.equal(t.reviewCsv({...x,csvScope:'description'}),t.reviewCsv(x));
});
test('description grouping spans the selected file without collapsing different case, spaces or projects',()=>{
 const row=(description,project='Private project',client='Private client',date='2026-01-05')=>
  `${description},,${project},${client},User,${date} 09:00:00,${date} 09:10:00,0:10:00,0.1667,Yes,No,`;
 const header=t.csvDemo.split('\n')[0];
 const entries=[header,row('"Private\nphase"'),row('"Private\nphase"','Private project','Private client','2026-01-06'),row('private phase'),row('private phase '),row('Private phase'),row('"Private\nphase"','Other project'),row('"Private\nphase"','Private project','Other client')].join('\n');
 const input={...demo,entries,csvScope:'description'};
 A.match(t.run(input),/Groups: 6; differing: 1/);
 A.match(t.reviewCsv(input),/^first_csv_line[^\r]+\r\n2,2,1200,3600,1800,1800\r\n6,1,600,1800,1800,0/);
 A.doesNotMatch(t.run(input)+t.reviewCsv(input),/private phase|private client|private project|other project|2026-01/i);
 const blank={...input,entries:[header,row('   ')].join('\n')};
 A.throws(()=>t.run(blank),/CSV line 2 has a blank Description/);
 A.throws(()=>t.reviewCsv(blank),/blank Description/);
 A.match(t.run({...blank,csvScope:'day'}),/Groups: 1/);
 A.match(t.run({...blank,entries:[header,row('   ').replace(',Yes,No,',',No,No,'),row('valid')].join('\n')}),/Excluded 1 non-billable/);
});
test('native task grouping joins different descriptions across days but separates exact tasks, clients and projects',()=>{
 const head=t.csvDemo.split('\n')[0];
 const row=(description,task,day='05',project='Private project',client='Private client',billable='Yes')=>
  `${description},${task},${project},${client},User,2026-01-${day} 09:00:00,2026-01-${day} 09:10:00,0:10:00,0.1667,${billable},No,`;
 const entries=[head,row('Draft','Private task'),row('Review','Private task','06'),row('Review','private task'),
  row('Review','Private task '),row('Review','Private task','05','Other project'),
  row('Review','Private task','05','Private project','Other client'),row('Review','','05','Private project','Private client','No')].join('\n');
 const input={...demo,entries,csvScope:'task'};
 A.match(t.run(input),/Groups: 5; differing: 1/);
 A.match(t.reviewCsv(input),/^first_csv_line[^\r]+\r\n2,2,1200,3600,1800,1800\r\n4,1,600,1800,1800,0\r\n/);
 A.doesNotMatch(t.run(input)+t.reviewCsv(input),/Private task|Private project|Private client|Draft|Review|2026-01/i);
 const unassigned={...input,entries:[head,row('Draft','   ')].join('\n')};
 A.throws(()=>t.run(unassigned),/CSV line 2 has a blank Task/);
 A.throws(()=>t.reviewCsv(unassigned),/blank Task/);
 A.match(t.run({...unassigned,csvScope:'day'}),/Groups: 1/);
 A.equal(t.reviewCsv({...demo,csvScope:'task'}),t.reviewCsv(demo));
});
test('independent invoice-line example rounds 70 to 75 rather than 90 at a 15-minute step',()=>{
 const input={...demo,entries:t.taskDemo,minutes:'15'};
 A.match(t.run(input),/Raw: 70m 00s; each entry: 90m 00s; after grouping: 75m 00s/);
 A.ok(t.isFictionalRun(input));
});
test('quick demos bring their own rounding settings and remain fictional',()=>{
 A.equal(t.run(t.quickDemos.threeEntries),t.expected);
 A.match(t.run(t.quickDemos.oneInvoiceLine),/Raw: 70m 00s; each entry: 90m 00s; after grouping: 75m 00s/);
 A.match(t.run(t.quickDemos.solidtimeReport),/Excluded 1 non-billable and 1 break/);
 const task=t.quickDemos.solidtimeTaskReport;
 A.equal(task.csvScope,'task');
 A.match(t.run(task),/Raw: 86m 00s; each entry: 120m 00s; after grouping: 105m 00s/);
 A.match(t.run({...task,csvScope:'project'}),/after grouping: 90m 00s/);
 A.match(t.reviewCsv(task),/2,3,4200,5400,4500,900\r\n5,1,960,1800,1800,0\r\n$/);
 A.ok(t.isFictionalRun({...task,entries:task.entries.replaceAll('\n','\r\n')+'\r\n'}));
 for(const example of Object.values(t.quickDemos))A.ok(t.isFictionalRun(example));
});
test('long reports surface a late difference without changing CSV source order',()=>{
 const controls=Array.from({length:80},(_,i)=>'control'+i+'\t60');
 const input=data([...controls,'late\t10','late\t10'],{minutes:'1'});
 const report=t.run(input);
 A.match(report,/Groups: 81; differing: 1/);
 A.match(report.split('\n')[5],/Group starting on line 82: 2 entries;.*delta \+1m 00s/);
 A.match(report,/Showing 1 of 1 differing groups and 79 of 80 unchanged groups/);
 const csv=t.reviewCsv(input).trimEnd().split('\r\n');
 A.match(csv[1],/^2,1,/);
 A.match(csv.at(-1),/^82,2,20,120,60,60$/);
});
test('counts differences omitted from the limited preview',()=>{
 const rows=Array.from({length:81},(_,i)=>['g'+i+'\t10','g'+i+'\t10']).flat();
 const input=data(rows,{minutes:'1'});
 A.match(t.run(input),/Showing 80 of 81 differing groups and 0 of 0 unchanged groups/);
 A.equal(t.run(input).match(/^Group starting on line/gm).length,80);
 A.equal(t.reviewCsv(input).trimEnd().split('\r\n').length,82);
});
test('downloadable boundary control keeps an exact multiple and excludes fixture usage',()=>{
 const entries=fs.readFileSync(require('node:path').join(__dirname,
  '../../public/collections/commerce/fictional-billing-rounding-boundary.tsv'),'utf8');
 const input={entries,minutes:'15',direction:'up'};
 A.equal(t.reviewCsv(input).split('\r\n').slice(1,4).join('\n'),
  '2,1,5399,5400,5400,0\n3,1,5400,5400,5400,0\n4,1,5401,6300,6300,0');
 A.ok(t.isFictionalRun(input));
 A.equal(t.isFictionalRun({...input,entries:entries.replace('5401','5402')}),false);
});

test('guide controls preserve the exact seconds, settings and demo exclusions',()=>{
 const {exactBoundary,offsetGroups}=t.quickDemos;
 for(const [sample,name] of [[exactBoundary,'boundary'],[offsetGroups,'offsets']]){
  const file=__dirname+'/../../public/collections/commerce/fictional-billing-rounding-'+name+'.tsv';
  A.equal(sample.entries,fs.readFileSync(file,'utf8').trimEnd().replace(/\r\n/g,'\n'));
  A.ok(t.isFictionalRun(sample));
 }
 A.match(t.reviewCsv(exactBoundary),/2,1,5399,5400,5400,0\r\n3,1,5400,5400,5400,0\r\n4,1,5401,6300,6300,0/);
 A.match(t.reviewCsv(offsetGroups),/2,2,60,120,60,60\r\n4,2,58,0,60,-60/);
});
test('one report compares each valid scope to its own detailed run without revealing keys',()=>{
 const base=t.quickDemos.solidtimeTaskReport;
 A.match(t.run(base),/day: 90m 00s\ntask: 105m 00s\nproject: 90m 00s\ndescription: 120m 00s/);
 for(const direction of ['up','down','nearest'])for(const minutes of ['1','7','15','30']){
  const x={...base,direction,minutes};
  const result=t.run(x);
  for(const csvScope of ['day','project','description','task']){
   const detail=t.run({...x,csvScope}).match(/after grouping: (\d+m \d+s)/)[1];
   A.ok(result.includes('\n'+csvScope+': '+detail+'\n'));
  }
  A.doesNotMatch(result,/Demo client|Example Site|Build page|2026-01/);
 }
 A.doesNotMatch(t.run(demo),/Grouped totals/);
});
test('blank alternative values never produce partial totals or alter the selected CSV',()=>{
 const x={...t.quickDemos.solidtimeTaskReport,csvScope:'day'};
 const blank={...x,entries:x.entries.replace('Draft,Build page,',',,')};
 A.match(t.run(blank),/day: 90m 00s\ntask: unavailable \(blank task\)\nproject: 90m 00s\ndescription: unavailable/);
 A.equal(t.reviewCsv(x),t.reviewCsv(blank));
 A.throws(()=>t.run({...blank,csvScope:'task'}),/blank Task/);
});
test('positions join interleaved groups to the original summary without leaking group names',()=>{
 const x=data(['PrivateA\t30','PrivateB\t29','PrivateA\t30','PrivateB\t29'],{minutes:'1',direction:'nearest'});
 A.equal(t.detailExportSuffix,'positions');
 A.equal(t.detailCsv(x),'source_line,first_tsv_line,raw_seconds,per_entry_seconds,per_entry_minus_raw_seconds\r\n'+
  '2,2,30,60,30\r\n3,3,29,0,-29\r\n4,2,30,60,30\r\n5,3,29,0,-29\r\n');
 A.match(t.run(x),/Entry lines: 2, 4\./);
 A.match(t.run(x),/Entry lines: 3, 5\./);
});
test('Solidtime positions count physical lines across quoted newlines and omit excluded work',()=>{
 const x={...demo,entries:t.csvDemo.replaceAll('\n','\r\n')};
 A.equal(t.detailCsv(x),'source_line,first_csv_line,raw_seconds,per_entry_seconds,per_entry_minus_raw_seconds\r\n'+
 '2,2,600,1800,1200\r\n3,2,600,1800,1200\r\n5,2,600,1800,1200\r\n6,6,1800,1800,0\r\n');
 A.match(t.run(x),/Entry lines: 2, 3, 5\./);
 A.match(t.detailCsv({...x,csvScope:'project'}),/\r\n6,2,1800,1800,0\r\n$/);
 A.throws(()=>t.detailCsv({...x,csvScope:'task'}),/blank Task/);
});
test('positions include all 1000 entries regardless of preview or rounding direction',()=>{
 const x=data(Array.from({length:1000},(_,i)=>'row'+(i%120)+'\t91'),{direction:'down',minutes:'1'});
 const rows=t.detailCsv(x).trimEnd().split('\r\n');
 A.equal(rows.length,1001);
 A.equal(rows.at(-1),'1001,41,91,60,-31');
 A.match(t.run(x),/Showing 80/);
});
