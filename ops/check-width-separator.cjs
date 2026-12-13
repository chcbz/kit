'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
const {chromium}=require(process.argv[2]||'playwright');
const site='https://kit.chcbz.net';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:568},serviceWorkers:'block'});
  p.setDefaultTimeout(5500);
  await p.addInitScript(()=>{
   Object.defineProperty(navigator,'doNotTrack',{value:'1'});
   window.runs=0;
   document.addEventListener('kit:real-tool-run',()=>window.runs++,true);
  });
  const outside=[];
  await p.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());
   if(req.method()==='GET'&&u.origin===site&&!u.pathname.startsWith('/api/'))return r.continue();
   outside.push(u.pathname);return r.abort();
  });
  const download=async selector=>{
   const [d]=await Promise.all([p.waitForEvent('download'),p.click(selector)]);
   return fs.readFile(await d.path(),'utf8');
  };
  await p.goto(site+'/collections/commerce/csv-blank-records-pandas.html#missing-final-field');
  const data=await download('[href="fictional-semicolon-width.csv"]');
  assert.equal(data,'id;name;note\nA;box;\nB;bag\nC;basket;ok\n');
  await p.click('a[href$="/csv-logical-record-width-review/#width-file"]');
  await p.waitForSelector('#width-file:enabled');
  await p.context().setOffline(true);
  await p.setInputFiles('#width-file',{name:'private.csv',mimeType:'text/csv',buffer:Buffer.from(data)});
  await p.waitForFunction(text=>document.querySelector('#f-data').value===text,data);
  const run=async()=>{await p.click('#tool-run');return p.inputValue('#tool-output');};
  assert.match(await run(),/different width: 0[\s\S]*Semicolon instead: 3 fields[\s\S]*record 3 \(line 3\): 2 fields/);
  assert.equal(await p.inputValue('#f-delimiter'),'comma');
  const header='source_record,start_line,end_line,expected_fields,actual_fields,issue\r\n';
  assert.equal(await download('#tool-review-csv'),header);
  await p.selectOption('#f-delimiter','semicolon');
  assert.equal(await p.inputValue('#f-data'),data);
  assert.match(await run(),/Record 3 \(physical line 3\): 2 fields/);
  assert.equal(await download('#tool-review-csv'),header+'3,3,3,3,2,too_few_fields\r\n');
  assert.equal(await p.evaluate(()=>window.runs),0);
  await p.fill('#f-data','a\tb\tc\n1\tprivate\t2\n3\t4');
  const result=await run();
  assert.match(result,/Tab instead: 3 fields/);
  assert.doesNotMatch(result,/private/);
  assert.equal(await p.evaluate(()=>window.runs),1);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  assert.deepEqual(outside,[]);
  console.log('Offline 320px: guide download, two separators, exact exception bytes, sample exclusion, TSV warning.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
