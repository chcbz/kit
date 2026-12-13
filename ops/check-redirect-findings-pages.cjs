'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
const {chromium}=require(process.argv[2]||'playwright');
const url='https://kit.chcbz.net/redirect-desk/check.html';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:640},acceptDownloads:true});
  p.setDefaultTimeout(6000);
  const failures=[],attempts=[];
  let offline=false;
  p.on('pageerror',e=>failures.push(e.message));
  await p.route('**/*',r=>{
   const u=r.request().url();
   if(offline){attempts.push(u);return r.abort();}
   if(!u.startsWith('https://kit.chcbz.net/redirect-desk/'))return r.abort();
   if(process.argv[4]&&u.includes('/redirect-desk/preflight.js'))return r.fulfill({path:process.argv[4]+'/public/redirect-desk/preflight.js'});
   if(process.argv[4]&&u.startsWith(url))return r.fulfill({path:process.argv[4]+'/public/redirect-desk/check.html'});
   return r.continue();
  });
  await p.goto(url+'#trace-redirect-loops');
  await p.waitForSelector('#trace-redirect-loops a[download]');
  const loop=await p.locator('#trace-redirect-loops a[target]').getAttribute('href');
  await p.goto(url+loop);
  assert.equal(await p.inputValue('#by-rule'),'Redirect loop');
  assert.equal(await p.locator('#rows tr').count(),2);
  assert.match(await p.innerText('#rows'),/4 → 5 → 4/);
  assert.match(await p.innerText('#rows'),/5 → 4 → 5/);
  assert(await p.isHidden('#offer'));
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const [full]=await Promise.all([p.waitForEvent('download'),p.click('#download')]);
  const fixture=await fs.readFile(require('node:path').join(__dirname,'../public/redirect-desk/example-findings.csv'),'utf8');
  assert.equal(await fs.readFile(await full.path(),'utf8')+'\r\n',fixture);
  await p.goto(url+'#query-split');
  assert(await p.isVisible('#query-split a[download]'));
  const demo=await p.locator('#query-split a[target]').getAttribute('href');
  await p.goto(url+demo);
  assert.match(await p.innerText('#summary'),/Fictional query split.*2 flagged/);
  assert(await p.isHidden('#offer') && await p.isHidden('#signoff-next'));
  await p.goto(url+'#find-redirect-conflicts');
  assert(await p.isVisible('#find-redirect-conflicts a'));
  await p.click('#find-redirect-conflicts a');
  await p.waitForSelector('#by-rule');
  await p.selectOption('#by-rule','Conflicting targets');
  assert.equal(await p.locator('#rows tr').count(),2);
  assert.match(await p.innerText('#rows'),/old-rug/);
  await p.selectOption('#by-rule','Duplicate pair');
  assert.match(await p.innerText('#rows'),/old-mug/);
  await p.click('#paste-csv summary');
  offline=true;
  const source=['Redirect from,Redirect to',...Array.from({length:101},(_,i)=>'/same'+i+',/same'+i)];
  async function run(lines){
   await p.fill('#pasted-map',lines.join('\n'));
   await p.click('#check-pasted');
   await p.waitForSelector('#result');
  }
  await run(['Redirect from,Redirect to','/in,/start','/start,/b','/b,/c',...source.slice(1),'/c,/b']);
  await p.selectOption('#by-rule','Another hop');
  await p.fill('#by-record','2');
  await p.getByRole('button',{name:'Go to loop entry: record 4'}).click();
  assert.equal(await p.inputValue('#by-rule'),'');
  for(const [from,to] of [[4,106],[106,4]]){
   assert.equal(await p.inputValue('#by-record'),String(from));
   assert.equal(await p.evaluate(()=>document.activeElement.id),'finding-range');
   await p.getByRole('button',{name:'Next in loop: record '+to}).click();
  }
  assert.equal(await p.inputValue('#by-record'),'4');
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await run([...source,'/bag,/a','/bag,/b']);
  const download=async id=>{
   const [file]=await Promise.all([p.waitForEvent('download'),p.click('#'+id)]);
   return fs.readFile(await file.path(),'utf8');
  };
  const original=await download('download'),worksheet=await download('signoff-download');
  assert.match(original,/same100/);
  await p.fill('#by-record','102');
  assert.equal(await p.locator('#rows tr').count(),1);
  assert.match(await p.innerText('#rows'),/same100/);
  assert(await p.isHidden('#next-page'));
  await p.selectOption('#by-rule','Conflicting targets');
  assert.match(await p.innerText('#finding-range'),/other types/);
  assert(await p.isHidden('#list'));
  assert.equal(await download('download'),original);
  assert.equal(await download('signoff-download'),worksheet);
  for(const invalid of ['1','-3','2e1','10002','4.5']){
   await p.fill('#by-record',invalid);
   assert.equal(await p.getAttribute('#by-record','aria-invalid'),'true');
   assert.equal(await p.locator('#rows tr').count(),0);
  }
  await p.fill('#by-record','999');
  assert.match(await p.innerText('#finding-range'),/No findings/);
  await p.click('#reset-filters');
  assert.equal(await p.inputValue('#by-rule'),'');
  assert.equal(await p.getAttribute('#by-record','aria-invalid'),'false');
  assert.equal(await p.evaluate(()=>document.activeElement.id),'by-record');
  assert.match(worksheet,/bag/);
  assert.equal(await p.locator('#rows tr').count(),100);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.click('#next-page');
  assert.equal(await p.locator('#rows tr').count(),3);
  assert.match(await p.innerText('#finding-range'),/101–103 of 103/);
  await p.selectOption('#by-rule','Conflicting targets');
  assert.match(await p.innerText('#finding-range'),/1–2 of 2/);
  assert(await p.isHidden('#next-page'));
  assert.equal(await download('download'),original);
  const counts=JSON.parse(await download('download-counts'));
  assert.deepEqual(counts,{records:103,flaggedRecords:103,errors:103,reviews:0,
   byRule:{'Self redirect':101,'Conflicting targets':2}});
  assert.equal(await download('signoff-download'),worksheet);
  await p.selectOption('#by-rule','Self redirect');
  await p.click('#next-page');
  assert.equal(await p.locator('#rows tr').count(),1);
  await p.click('#prev-page');
  assert.equal(await p.locator('#rows tr').count(),100);
  await run(['Redirect from,Redirect to','','"/x','y",/target','/same,/same']);
  await p.fill('#by-record','4');
  assert.match(await p.innerText('#rows'),/Self redirect/);
  assert.equal(await p.locator('#rows tr').count(),1);
  await run(['Redirect from,Redirect to','/a,/b','/a,/c','/a,/b']);
  await p.fill('#by-record','4');
  assert.equal(await p.locator('#rows tr').count(),2);
  assert.match(await p.innerText('#rows'),/Duplicate pair/);
  assert.match(await p.innerText('#rows'),/Conflicting targets/);
  await run(source);
  assert.equal(await p.inputValue('#by-record'),'');
  assert(await p.isHidden('#by-rule'));assert(await p.isVisible('#next-page'));
  await p.click('#next-page');
  await run(['Redirect from,Redirect to','/bag,/b']);
  assert(await p.isHidden('#finding-tools'));assert(await p.isHidden('#download'));
  assert.deepEqual(JSON.parse(await download('download-counts')),
   {records:1,flaggedRecords:0,errors:0,reviews:0,byRule:{}});
  assert.equal(await p.locator('#rows tr').count(),0);
  const querySample=await fs.readFile(require('node:path').join(__dirname,'../public/redirect-desk/fictional-query-split.csv'),'utf8');
  await p.evaluate(()=>{window.exampleRuns=0;document.addEventListener('kit:real-tool-run',()=>window.exampleRuns++,true)});
  await run(querySample.split('\n'));
  assert.match(await p.innerText('#summary'),/Fictional example text.*3 records.*2 flagged/);
  assert.equal(await p.locator('#rows tr').count(),2);
  assert.match(await p.innerText('#rows'),/Query removal would merge routes/);
  assert(await p.isHidden('#offer') && await p.isHidden('#signoff-next'));
  assert.match(await download('download'),/index.php\?p=contact/);
  assert.equal(await p.evaluate(()=>window.exampleRuns),0);
  const brief=await download('download-counts');
  assert.doesNotMatch(brief,/index.php|contact|\?/);
  assert.equal(JSON.parse(brief).reviews,2);
  await p.fill('#pasted-map','broken');
  assert.equal(await p.locator('#download-counts').evaluate(el=>el.onclick),null);
  assert(await p.isHidden('#result'));
  assert.deepEqual(failures,[]);assert.deepEqual(attempts,[]);
  console.log('PASS 320px guide → demo, 103 findings, offline pagination, record + rule filters, full CSV and merchant sign-off unchanged, reset');
 }finally{await browser.close()}
})()
