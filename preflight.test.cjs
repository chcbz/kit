const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const {check,sample,report,reviewScope,conflictSamples,isExample} = require('./public/redirect-desk/preflight.js');
const run = s => check('Redirect from,Redirect to\n'+s);
const flags = s => run(s).issues.map(r=>r.rule);
test('repeat-import fixtures keep the path mapping but add one exact duplicate',()=>{
  const dir=resolve(__dirname,'public/redirect-desk');
  const first=readFileSync(resolve(dir,'redirect-import-first-pass.csv'),'utf8');
  const appended=readFileSync(resolve(dir,'redirect-import-append-control.csv'),'utf8');
  const {compare}=require('./public/redirect-desk/preflight.js');
  assert.equal(appended,first+'/older-guide,/help/setup\n');
  assert.deepEqual(compare(first,appended),{baseline:2,revision:2,rows:[]});
  assert.deepEqual(check(first).issues,[]);
  const {count,issues}=check(appended);
  assert.equal(count,3);
  assert.deepEqual(issues.map(({record,rule,detail})=>[record,rule,detail]),[
    [4,'Duplicate pair','Same pair as record 2; keep only one.'],
  ]);
});
test('downloadable conflict maps remain examples even outside the comparison page',()=>{
  for(const [i,side] of ['baseline','revision'].entries()){
    const csv=readFileSync(resolve(__dirname,'public/redirect-desk/example-conflict-'+side+'.csv'),'utf8');
    assert.equal(csv,conflictSamples[i]);
    assert.equal(isExample('\uFEFF'+csv.replace(/\n/g,'\r\n')),true);
    assert.equal(isExample(csv.replace('/old-rug','/another-rug')),false);
    assert.equal(check(csv).issues.length,i===0?4:6);
  }
});
test('demo: 9 records, 4 error records and 2 review records',()=>{
  const r=check(sample); assert.equal(r.count,9);
  assert.deepEqual(r.issues.map(i=>i.record),[4,5,6,7,2,9]);
});
test('clean, BOM, CRLF, reordered columns and quoted comma',()=>{
  assert.deepEqual(check('\uFEFFRedirect to,Redirect from\r\n"/a,b",/old\r\n'),{count:1,issues:[]});
});
test('self link, incoming chain and three-node cycle',()=>{
  assert.deepEqual(flags('/x,/x\n/a,/b\n/b,/c\n/c,/d\n/d,/b'),['Self redirect','Redirect loop','Redirect loop','Redirect loop','Another hop']);
});
test('ambiguous or missing targets do not create spurious cycles',()=>{
  assert.deepEqual(flags('/x,/x\n/x,/other'),['Conflicting targets','Conflicting targets']);
  assert.deepEqual(flags('/x,/x\n/x,'),['Incomplete record']);
});
test('pilot excludes incomplete records even within the numeric limits',()=>{
  const checked=run('/old,\n,/replacement\n/blank,"   "\n/extra,/new,extra\n/self,/self');
  assert.deepEqual(reviewScope(checked.count,checked.issues),{
    affected:5,incomplete:4,pilotFits:false,
    reasons:['4 incomplete records (both URL cells and matching column counts are required)']
  });
  assert.match(report(checked.issues),/Incomplete record/);
  const complete=run('/self,/self');
  assert.deepEqual(reviewScope(500,complete.issues),{affected:1,incomplete:0,pilotFits:true,reasons:[]});
  assert.deepEqual(reviewScope(501,checked.issues).reasons,
    ['501 records (limit 500)','4 incomplete records (both URL cells and matching column counts are required)']);
});
test('outside scope is not silently passed or resolved',()=>{
  assert.deepEqual(flags('/x,https://example.org/x\n/x?q,/y\n/z,//external'),['Destination outside scope','Query removal would merge routes','Destination outside scope']);
  assert.deepEqual(flags('/x?q,/y'),['Source outside scope']);
});
test('dot segments, including encoded dots, require review rather than clean or invented graph results',()=>{
  const inputs=['/archive/../rug','/archive/%2E/rug','/archive/.%2e/rug','/archive/%2e./rug','/archive/%2E%2e'];
  for(const p of inputs) {
    const base='https://store.invalid';
    assert.notEqual(new URL(p,base).pathname,p);
    assert.deepEqual(flags(p+',/end'),['Source has a dot segment']);
    const start=new URL(p,base).pathname;
    const {issues}=run(start+','+p);
    assert.deepEqual(issues.map(r=>r.rule),['Destination has a dot segment']);
    assert.equal(issues[0].to,p);
  }
  assert.deepEqual(flags('/file.html,/.well-known/path\n/a%2Eb,/a/..hidden\n/encoded,/some%252e'),[]);
  const {issues}=run('/start,/middle\n/middle,/x/../end');
  assert.match(issues.find(r=>r.rule==='Another hop').detail,/cannot be resolved/);
});
test('embedded newlines do not shift record numbering, blank lines still count',()=>{
  assert.deepEqual(run('"/one\ntwo",/a\n\n/x,/x').issues.map(r=>r.record),[4,2]);
});
test('a combined map with a repeated header stops before reporting or paid review',()=>{
  assert.throws(()=>run('/old-a,/pages/a\nRedirect from,Redirect to\n/old-b,/pages/b'),
    /^Error: Record 3 repeats the CSV header\. Keep a single header as the first record, then reopen the combined map\. No partial report\.$/u);
  assert.deepEqual(run('/old-a,/pages/a\n/old-b,/pages/b'),{count:2,issues:[]});
});
test('published combined-map examples differ only by the redundant header record',()=>{
  const base=resolve(__dirname,'public/redirect-desk');
  const fixture=name=>readFileSync(resolve(base,'combined-map-'+name+'-example.csv'),'utf8');
  const broken=fixture('repeated-header'), corrected=fixture('single-header');
  const rows=broken.split('\n');
  assert.equal(rows[2],rows[0]);
  rows.splice(2,1);
  assert.equal(rows.join('\n'),corrected);
  assert.throws(()=>check(broken),/Record 3 repeats the CSV header/u);
  assert.deepEqual(check(corrected),{count:2,issues:[]});
  assert.ok(isExample(corrected));
  assert.ok(isExample('\uFEFF'+corrected.replace(/\n/g,'\r\n')));
  assert.ok(!isExample(corrected.replace('old-rug','new-rug')));
});
test('repeated headers match the entire logical record, with case, whitespace and BOM normalized',()=>{
  const header='\uFEFFRedirect to,Note,Redirect from\r\n';
  const data='"/a,b","two\nlines",/old\r\n\r\n';
  assert.throws(()=>check(header+data+'"\uFEFF Redirect TO ","NOTE"," redirect FROM "'),/Record 4 repeats the CSV header/u);
  assert.deepEqual(check(header+data+'/target,Note,/another').issues,[]);
  assert.equal(check(header+data+'Redirect to,different note,Redirect from').count,2);
});
test('comparison rejects a repeated header on either side with the correct label',()=>{
  const {compare}=require('./public/redirect-desk/preflight.js');
  const clean='Redirect from,Redirect to\n/a,/b';
  const broken=clean+'\nRedirect from,Redirect to';
  assert.throws(()=>compare(broken,clean),/Baseline: Record 3 repeats the CSV header/u);
  assert.throws(()=>compare(clean,broken),/Revised map: Record 3 repeats the CSV header/u);
});
test('malformed CSV, missing or ambiguous headers, no rows, or oversized file',()=>{
  for(const s of ['a,b\n/x,/y','Redirect from,Redirect from,Redirect to','Redirect from,Redirect to','Redirect from,Redirect to\n"/x,/y','a'.repeat(2097153)]) assert.throws(()=>check(s));
});
test('report quotes and neutralizes spreadsheet formulas',()=>{
  assert.match(report(run('=1+2,"/a,""b"""').issues),/"'=1\+2","\/a,""b"""/);
});
test('long chain is processed without recursion',()=>{
  const r=run(Array.from({length:10000},(_,i)=>'/'+i+',/'+(i+1)).join('\n'));
  assert.equal(r.issues.length,9999);
  assert.match(r.issues[0].detail,/ends at \/10000 after 10000 hops/);
});
test('reports the file-only chain endpoint without resolving ambiguous or unsupported targets',()=>{
  const detail=s=>run(s).issues.find(item=>item.rule==='Another hop' && item.from==='/start').detail;
  assert.match(detail('/start,/middle\n/middle,/end'),/ends at \/end after 2 hops.*Verify this destination/);
  assert.match(detail('/start,/middle\n/middle,/loop\n/loop,/middle'),/enters a loop at \/middle/);
  assert.match(detail('/start,/middle\n/middle,/end\n/middle,/other'),/stops at \/middle/);
  assert.match(detail('/start,/middle\n/middle,https://example.org/'),/stops at \/middle/);
  assert.match(detail('/start,/middle\n/middle,'),/stops at \/middle/);
});

test('query stripping risk keeps full source strings but never adds edges or merchant conflicts',()=>{
  const sample=readFileSync(resolve(__dirname,'public/redirect-desk/fictional-query-split.csv'),'utf8');
  const {count,issues}=check(sample);
  assert.equal(count,3);
  assert.equal(isExample(sample),true);
  assert.deepEqual(issues.map(r=>r.record),[2,3]);
  assert.ok(issues.every(r=>r.level==='Review' && r.rule==='Query removal would merge routes'));
  assert.match(issues[0].detail,/3 distinct sources, 3 destinations.*Bare path at record 4/);
  assert.match(report(issues),/index\.php\?p=about/);
  assert.equal(reviewScope(count,issues).affected,2);
  assert.equal(isExample(sample.replace('about','news')),false);
});
test('query findings compare literal path variants, not arbitrary URLs or repeats',()=>{
  const risk='Query removal would merge routes';
  assert.deepEqual(flags('/x?a,/a\n/x?b,/b'),[risk,risk]);
  assert.deepEqual(flags('/x,/other\n/x?a,/a'),[risk]);
  assert.deepEqual(flags('/a,/x\n/x?p=1,/a\n/x?p=2,/b'),[risk,risk]);
  for(const input of ['/x?a,/a\n/x?b,/a','/x?a,/a\n/x?a,/b','/x?a,/a\n/X?b,/b',
      '/x?a,/a\n/x/?b,/b','/x?a,/a\n/x?b#frag,/b','/x?a,/a\n/x#frag?b,/b',
      '//host/x?a,/a\n//host/x?b,/b','/x/..?a,/a\n/x/..?b,/b',
      '/x?a,/a\n/x?b,','/x%3Fa,/a\n/x?b,/b']){
    assert(!flags(input).includes(risk),input);
  }
});
test('loop traces follow edges, not CSV order, and exclude tails and duplicate pairs',()=>{
  const {issues}=run('/tail,/c\n/a,/b\n\n/c,/a\n/b,/c\n/a,/b\n/d,/d');
  const loops=issues.filter(r=>r.rule==='Redirect loop');
  assert.deepEqual(loops.map(r=>r.record),[3,5,6]);
  assert.match(loops[0].detail,/3-hop loop\. Records: 3 → 6 → 5 → 3\./);
  assert.match(loops[1].detail,/5 → 3 → 6 → 5\./);
  assert.match(issues.find(r=>r.record===2).detail,/enters a loop at \/c \(record 5\)/);
  assert.match(issues.find(r=>r.record===8).detail,/Record 8 points to its own source/);
  assert.equal(issues.find(r=>r.record===7).rule,'Duplicate pair');
  assert.equal(report(check(sample).issues)+'\r\n',readFileSync(resolve(__dirname,'public/redirect-desk/example-findings.csv'),'utf8'));
});
test('large loops have bounded traces and do not convert ambiguous targets into edges',()=>{
  const {issues}=run(Array.from({length:10000},(_,i)=>'/x'+i+',/x'+((i+1)%10000)).join('\n'));
  assert.equal(issues.length,10000);
  assert.ok(issues.every(r=>r.detail.length<230));
  assert.match(issues.at(-1).detail,/10000-hop loop\. Records: 10001 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → …/);
  assert.ok(!flags('/a,/b\n/b,/a\n/b,/c').includes('Redirect loop'));
});

test('appended headers in a different order stop checks and comparison before reversed redirects escape',()=>{
  const {compare}=require('./public/redirect-desk/preflight.js');
  const first='Redirect from,Redirect to\n/old-lamp,/products/lamp';
  const broken=first+'\nRedirect to,Redirect from\n/products/rug,/old-rug';
  assert.throws(()=>check(broken),/Record 3 repeats the CSV header in a different column order.*No partial report/);
  assert.throws(()=>compare(first,broken),/Revised map: Record 3 repeats the CSV header in a different column order/);
  assert.throws(()=>compare(broken,first),/Baseline: Record 3 repeats the CSV header in a different column order/);
  const extra='Note,Redirect from,Note,Redirect to\r\n"one\ntwo",/old,,/new\r\n\r\n';
  assert.throws(()=>check(extra+'"\uFEFF REDIRECT TO ",Note,Redirect from,note'),/Record 4 repeats the CSV header in a different column order/);
  assert.equal(check(extra+'Redirect to,Note,Redirect from,other').count,2);
  assert.deepEqual(check('Redirect to,Redirect from\n/products/rug,/old-rug'),{count:1,issues:[]});
});

test('review exports keep their identity after columns move; only merchant sheets get the comparison link',()=>{
  const merchant=['Old path','Candidate destinations','Source CSV records','Approved target','Merchant notes'];
  const artifact=(header,flag)=>assert.throws(()=>check(header+'\n/a,/b'),e=>
    e.code==='REDIRECT_REVIEW_ARTIFACT'&&e.merchantSheet===flag);
  function permute(prefix,rest){
    if(!rest.length)return artifact(prefix.join(','),true);
    rest.forEach((x,i)=>permute([...prefix,x],rest.filter((_,j)=>j!==i)));
  }
  permute([],merchant);
  artifact(' TO ,from,Level,Detail,Record,Rule',false);
  for(const h of ['"old path,candidate destinations",source csv records,approved target,merchant notes',
    'old path,candidate destinations,source csv records,approved target,approved target'])
    assert.throws(()=>check(h+'\n/a,/b'),/Expected one/);
  assert.equal(check('Redirect to,Redirect from\n/b,/a').count,1);
});

test('shared targets are review context, not errors or additional paid findings',()=>{
  const qa=require('./public/redirect-desk/preflight.js');
  const opts={sharedTargets:true};
  const {issues,shared}=check(qa.sharedSample,opts);
  assert.deepEqual(issues,[]);
  assert.equal(qa.isExample(qa.sharedSample),true);
  assert.deepEqual(shared.map(rows=>[rows[0].to,rows.length]),[['/',2],['/products/rug',2]]);
  const csv=qa.sharedReport(shared);
  assert.deepEqual(qa.records(csv)[1],['/','2','2','/retired-lamp','']);
  assert.throws(()=>check(csv),e=>e.code==='REDIRECT_REVIEW_ARTIFACT');
  const more=qa.sharedSample+'\n/rug-red,/products/rug\n/extra,/products/rug\n/a,/\n/a,/other\n/,/\n/query?q=1,/\n/b,/products/rug/\n/c,https://example.org\n/d,https://example.org';
  const result=check(more,opts);
  assert.deepEqual(result.issues,check(more).issues);
  assert.deepEqual(result.shared.map(list=>list.map(x=>x.record)),[[4,5,7],[2,3]]);
  assert.deepEqual(check('Redirect from,Redirect to\n/a,/b\n/b,/c',opts).shared,[]);
});

test('query launch worksheet includes bare controls without changing the findings',()=>{
  const {querySplitSample,queryTestReport,records}=require('./public/redirect-desk/preflight.js');
  const {queryTests,...base}=check(querySplitSample,{sharedTargets:true,queryTests:true});
  assert.deepEqual(base,check(querySplitSample,{sharedTargets:true}));
  const rows=records(queryTestReport(queryTests));
  assert.equal(rows.length,4);
  assert.deepEqual(rows[3],['/index.php','4','Bare control','/index.php','/pages/home','','','','']);
  const mixed='Redirect from,Redirect to\n/a,/1\n/b?q=1,/x\n/a?x,=1+2\n/b?q=2,/y\n/a,/1\n/c?q,/z\n/c,/z';
  const groups=check(mixed,{queryTests:true}).queryTests;
  assert.deepEqual(groups.map(g=>g.requests.map(r=>r.record)),[[3,5],[2,4,6]]);
  assert.match(queryTestReport(groups),/"'=1\+2"/);
});

test('local redirect command prints counts only and fails closed on unusable input',()=>{
  const cli=resolve(__dirname,'public/redirect-desk/summary.cjs');
  const runCli=(input,status)=>{
    const result=require('node:child_process').spawnSync(process.execPath,[cli],{input,encoding:'utf8'});
    assert.equal(result.status,status,result.stderr);
    assert.doesNotMatch(result.stdout+result.stderr,/private-path|buyer@example|token=|\/old-lamp/);
    if(status===2){assert.equal(result.stdout,'');assert.ok(result.stderr);return;}
    assert.equal(result.stderr,'');
    return JSON.parse(result.stdout);
  };
  const fixture=name=>readFileSync(resolve(__dirname,'public/redirect-desk/'+name+'.csv'));
  assert.deepEqual(runCli(fixture('example-map'),1),{records:9,flaggedRecords:6,errors:4,reviews:2,
    byRule:{'Redirect loop':2,'Conflicting targets':2,'Another hop':1,'Duplicate pair':1}});
  assert.deepEqual(runCli(fixture('example-reviewed-map'),0),{records:6,flaggedRecords:0,errors:0,reviews:0,byRule:{}});
  const heading='Redirect from,Redirect to\n';
  const review=runCli(heading+'/private-path,/done?token=buyer@example',1);
  assert.equal(review.errors,0);assert.ok(review.reviews>0);
  const multi=runCli(heading+'/private-path,/b\n/private-path,/b\n/private-path,/c',1);
  assert.equal(multi.flaggedRecords,3);assert.ok(multi.errors+multi.reviews>3);
  for(const invalid of [heading,'private-path,invalid\n',heading+'"/private-path,/b',Buffer.from([255]),Buffer.alloc(2097153,65)])
    runCli(invalid,2);
});

test('independent Old path CSV detects missing records without implying approved destinations',()=>{
  const {requiredCoverage,coverageReport}=require('./public/redirect-desk/preflight.js');
  const before='Redirect from,Redirect to\n/a,/original\n/b,/b2';
  const after='Redirect from,Redirect to\n/a,/changed\n/c,/c1\n/c,/c2';
  const result=requiredCoverage('\uFEFF"Old path"\r\n/a\n/b\n/c\n/A\n/A\n/a/',before,after);
  assert.equal(result.pathsOnly,true);
  assert.equal(result.required,5);
  assert.deepEqual(result.counts,{matched:1,dropped:1,conflict:1,absent_both:2,different:0});
  const output=coverageReport(result.details,true);
  assert.match(output,/"absent_both","5 6",""/);
  assert.match(output,/"conflict","4","3 4"/);
  assert.doesNotMatch(output,/\/|approved/);
  for(const bad of ['Old path','Old path\n/x,/y','Old path\n/x?query','Old path\n/../x','Old path\nhttps://example.org/a','Redirect from\n/a','Redirect from,Redirect to\n/a,']){
    assert.throws(()=>requiredCoverage(bad,before,after),bad);
  }
  const strict=requiredCoverage(before,before,after);
  assert.equal(strict.counts.different,1);
  assert.equal(strict.pathsOnly,undefined);
});

test('sign-off separates merchant decisions from URL-free migration team positions',()=>{
  const s=require('./public/redirect-desk/signoff/signoff.js');
  const issues=run('/old,/new\n/old,/alt\n/secret,/secret\n/p,https://example.org/private\n/p,https://example.org/private').issues;
  const other=s.otherFindings(issues,true);
  assert.equal(other.records,3);
  assert.equal(other.count,4);
  assert.equal(s.exportOtherPositions(other.groups),
    '\uFEFF"Source CSV record","Check outside merchant decisions"\r\n'+
    '"4","Self redirect"\r\n"5","Destination outside scope"\r\n'+
    '"6","Destination outside scope"\r\n"6","Duplicate pair"\r\n');
  assert.deepEqual(s.group(issues).map(r=>r.from),['/old']);
});

test('conflict navigation follows unresolved chains without changing the report',()=>{
  const path='/long-'+'x'.repeat(200);
  const csv='Redirect from,Redirect to\n/in,/via\n/via,'+path+'\n'+path+',/one\n'+path+',/two\n'+path+',/two\n/ok,/external\n/external,https://example.org/\n';
  const base=check(csv), nav=check(csv,{conflictNavigation:true});
  assert.deepEqual(nav.issues.filter(x=>x.conflictSource).map(x=>[x.record,x.conflictSource]),[[2,path],[3,path]]);
  assert.equal(report(nav.issues),report(base.issues));
  assert(!base.issues.some(x=>'conflictSource' in x));
});
