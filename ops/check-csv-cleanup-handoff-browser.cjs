'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require(process.argv[2]||'playwright');
const origin='https://kit.chcbz.net';
const base=origin+'/collections/commerce/';
const guide=base+'spreadsheet-export-readback.html#csv-cleanup-removed-row';
const tool=origin+'/tools/csv-identifier-roundtrip-review/#identifier-before';

(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const context=await browser.newContext({viewport:{width:320,height:600},acceptDownloads:true,serviceWorkers:'block'});
  const p=await context.newPage(), relay=[];
  await p.route('**/*',r=>{
   const q=r.request(),u=new URL(q.url());
   if(u.hostname==='metrics.chcbz.net')relay.push(u.href);
   return q.method()==='GET'&&u.origin===origin&&!u.pathname.startsWith('/api/')?r.continue():r.abort();
  });
  const feed=await context.request.get(origin+'/invitations/field-notes.rss');
  assert.equal(feed.status(),200);
  const xml=await feed.text();
  for(const field of ['link','guid']){
   assert.equal(xml.split('<'+field+'>'+guide+'</'+field+'>').length,2,'expected one exact RSS '+field);
  }
  assert.equal((await p.goto(guide)).status(),200);
  assert.equal(await p.locator('iframe[title="Tool analytics relay"]').count(),0);
  const section=p.getByRole('region',{name:/After CSV cleanup/});
  const fixtures=[];
  for(const [name,label] of [['original','Download the original CSV'],['approved','approved removal CSV'],['wrong-row','wrong removal CSV']]){
   const filename='csv-cleanup-'+name+'.csv';
   const a=section.getByRole('link',{name:label,exact:true});
   const [download]=await Promise.all([p.waitForEvent('download'),a.press('Enter')]);
   const bytes=fs.readFileSync(await download.path());
   assert.equal(download.suggestedFilename(),filename);
   assert.deepEqual(bytes,fs.readFileSync('public/collections/commerce/'+filename));
   fixtures.push({name:filename,buffer:bytes,mimeType:'text/csv'});
  }
  const link=section.getByRole('link',{name:'local before/after checker'});
  await Promise.all([p.waitForURL(tool),link.press('Enter')]);
  await p.locator('#identifier-before:not([disabled])').waitFor({state:'attached'});
  assert.equal(await p.locator('iframe[title="Tool analytics relay"]').count(),0);
  await context.setOffline(true);
  const pick=p.locator('#identifier-heading-picker');
  for(const [i,line] of [[1,3],[2,4]]){
   for(const [side,file] of [['before',fixtures[0]],['after',fixtures[i]]]){
    await p.locator('#identifier-'+side).setInputFiles(file);
    await p.waitForFunction(([side,expected])=>document.querySelector('#f-'+side).value.trimEnd()===expected,[side,file.buffer.toString().trimEnd()]);
   }
   await pick.getByRole('button',{name:'Find shared headings'}).click();
   await pick.getByLabel('Use as stable key').selectOption('row_key');
   await pick.getByLabel('Use as identifier').selectOption('code');
   await p.locator('#tool-run').press('Enter');
   const result=await p.locator('#tool-output').inputValue();
   assert.match(result,/Exact unique key pairs: 3; unchanged digit identifiers: 3/);
   assert.match(result,/Findings: 1\./);
   const [report]=await Promise.all([p.waitForEvent('download'),p.locator('#tool-review-csv').click()]);
   const csv=fs.readFileSync(await report.path(),'utf8').trimEnd().split(/\r?\n/);
   assert.deepEqual(csv,[
    'before_record,before_start_line,before_end_line,after_record,after_start_line,after_end_line,issue',
    [line,line,line,'','','','only_before'].join(','),
   ]);
  }
  assert.deepEqual(relay,[]);
  console.log('Unique live RSS entry; three keyboard downloads; offline deletion reports differ at source lines 3 and 4. No tool analytics relay.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
