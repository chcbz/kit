'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
const {chromium}=require(process.argv[2]);
const host='https://kit.chcbz.net',slug='tools/podcast-feed-move-301-check',tool='/'+slug+'/';
const guide='/collections/media/podcast-migration-missing-episode.html';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const page=await browser.newPage({viewport:{width:360,height:780},acceptDownloads:true});
  page.setDefaultTimeout(9000);
  await page.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  const blocked=[];
  await page.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin===host&&r.request().method()==='GET'&&!u.pathname.startsWith('/api/'))return r.continue();
   blocked.push(u.origin);return r.abort();
  });
  for(const [lang,query] of [['','podcast migration old rss redirect 301'],['/zh','播客迁站旧 RSS 301 跳转错误']]){
   await page.goto(host+lang+'/collections/media/');
   await page.getByRole('searchbox').fill(query);
   await page.locator('[data-tool="'+slug+'"]').waitFor({state:'visible'});
  }
  await page.goto(host+guide+'#feed-address');
  await page.getByRole('link',{name:'Check the saved first GET and the new RSS declaration'}).click();
  await page.waitForURL(host+tool+'?via=kit-podcast-guide#feed-move-capture');
  await page.locator('main[data-ga4]').evaluate(main=>{
   window.realRuns=0;main.addEventListener('kit:real-tool-run',()=>window.realRuns++);
  });
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
  const run=async()=>{
   await page.locator('#tool-run').click();
   return page.locator('#tool-output').inputValue();
  };
  const tryCase=async key=>{
   await page.locator('[data-kit-demo="'+key+'"]').click();
   return page.locator('#tool-output').inputValue();
  };
  const relative=await tryCase('oldHost');
  assert.match(relative,/Relative Location keeps the old host/);
  assert.match(relative,/Location difference: host or port/);
  assert.doesNotMatch(relative,/old\.example|new\.example/);
  const absolute=await tryCase('newHost');
  assert.match(absolute,/Location: matches the intended new feed/);
  assert.doesNotMatch(absolute,/Relative Location/);
  assert.equal(await page.evaluate(()=>realRuns),0);
  await page.locator('#tool-example').click();
  assert.match(await run(),/HTTP 301\.\nLocation: does not match[\s\S]*New feed tag: matches/);
  assert.equal(await page.evaluate(()=>realRuns),0);
  const [demo]=await Promise.all([page.waitForEvent('download'),page.getByRole('link',{name:'Download the fictional new feed'}).click()]);
  const sample=await fs.readFile(await demo.path(),'utf8');
  await page.context().setOffline(true);
  const load=async(data,status='RSS read locally.')=>{
   await page.locator('#new-podcast-feed').setInputFiles({name:'new.rss',mimeType:'application/rss+xml',buffer:Buffer.from(data)});
   await page.locator('#new-podcast-feed-status').getByText(status,{exact:false}).waitFor();
  };
  await page.locator('#f-old').fill('https://feeds.example/private/start.rss');
  await page.locator('#f-expected').fill('https://feeds.example/private/new.rss?a=SAMPLEKEY&b=2');
  await page.locator('#f-head').fill('HTTP/2 301\nLocation: new.rss?a=SAMPLEKEY&b=2');
  await load(sample.replace('https://new.example/show.xml','https://feeds.example/private/new.rss?a=SAMPLEKEY&amp;b=2'));
  assert.match(await run(),/Location: matches the intended new feed\.\nNew feed tag: matches/);
  assert.equal(await page.evaluate(()=>realRuns),1);
  const [report]=await Promise.all([page.waitForEvent('download'),page.locator('#tool-download').click()]);
  assert.doesNotMatch(await fs.readFile(await report.path(),'utf8'),/SAMPLEKEY|feeds\.example|private/);
  const tag=page.locator('#f-tag'),saved=await tag.inputValue();
  await load('<!DOCTYPE rss SYSTEM "https://outside.example/external"><rss/>','Previous input kept.');
  assert.equal(await tag.inputValue(),saved);
  await load(sample.replace('</channel>','<itunes:new-feed-url>https://other.example/</itunes:new-feed-url></channel>'));
  assert.match(await run(),/New feed tag: repeated or not plain text/);
  await load(sample.replace(/<itunes:new-feed-url>.*?<\/itunes:new-feed-url>/,'<item><itunes:new-feed-url>https://other.example/</itunes:new-feed-url></item>'));
  assert.match(await run(),/New feed tag: missing or not supplied/);
  assert.deepEqual(blocked,[]);
  console.log('Live 360px: bilingual discovery, first-response mismatch, offline XML readback, duplicate and misplaced tags, and redacted TXT.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
