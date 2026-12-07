'use strict';
const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {chromium}=require(process.argv[2]);
const origin='https://kit.chcbz.net';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3],args:['--no-zygote']});
 try {
  const page=await browser.newPage({viewport:{width:360,height:780},acceptDownloads:true});
  page.setDefaultTimeout(5000);
  const blocked=[];
  await page.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{get:()=>'1'}));
  await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin===origin&&route.request().method()==='GET'&&!url.pathname.startsWith('/api/'))return route.continue();
   blocked.push(url.href);return route.abort();
  });
  assert.equal((await page.goto(origin+'/invitations/')).status(),200);
  await page.getByRole('link',{name:'Try both boundaries of a fictional 12–19 second clip'}).click();
  await page.waitForURL('**/clip-subtitle-extract/#worked-example');
  assert.equal(await page.locator('#f-start').inputValue(),'00:00:12,000');
  assert.equal(await page.locator('#f-end').inputValue(),'00:00:19,000');
  assert.equal(await page.locator('#tool-result').isHidden(),true);
  const run=page.getByRole('button',{name:'Run',exact:true});
  await run.click();
  assert.equal(await page.locator('#clip-boundary-summary').textContent(),'Cues kept: 2. Outside the clip: 2. Shortened at clip in: 1. Shortened at clip out: 1.');
  const [file]=await Promise.all([page.waitForEvent('download'),page.locator('#tool-download').click()]);
  assert.match(file.suggestedFilename(),/^clip-subtitle-extract-.+\.srt$/);
  assert.equal(await readFile(await file.path(),'utf8'),'1\n00:00:00,000 --> 00:00:01,000\nOpening line.\n\n2\n00:00:06,000 --> 00:00:07,000\nCafé closing soon.\n咖啡馆即将关门。\n');
  await page.locator('#f-start').fill('00:00:20,000');
  assert.equal(await page.locator('#tool-result').isHidden(),true);
  await run.click();
  assert.match(await page.locator('#tool-status').textContent(),/Clip out must follow in/);
  assert.equal(await page.locator('#clip-boundary-summary').textContent(),'');
  assert.equal(await page.locator('#tool-result').isHidden(),true);
  assert.deepEqual(blocked,[]);
  console.log('360px invitation, exact two-boundary extraction and stale-result invalidation passed; all nonlocal requests blocked.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
