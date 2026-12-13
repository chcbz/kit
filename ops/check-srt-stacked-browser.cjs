'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.argv[2]||'playwright'),base='https://kit.chcbz.net/caption-preflight/';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:320,height:660},acceptDownloads:true,serviceWorkers:'block'});
  p.setDefaultTimeout(6000);
  await p.addInitScript(()=>{
   Object.defineProperty(navigator,'doNotTrack',{value:'1'});
   window.realRuns=0;
   document.addEventListener('kit:real-tool-run',()=>window.realRuns++,true);
  });
  const blocked=[];
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!=='https://kit.chcbz.net'||r.request().method()!=='GET'||u.pathname.startsWith('/api/')){
    blocked.push(u.origin);return r.abort();
   }
   if(process.env.KIT_TEST_PORTAL_OUT&&u.pathname==='/portal-assets/filter.js')
    return r.fulfill({path:path.resolve(process.env.KIT_TEST_PORTAL_OUT,'../portal/filter.js')});
   if(process.env.KIT_TEST_PORTAL_OUT&&u.href.startsWith(base)&&!u.pathname.endsWith('.srt'))
    return r.fulfill({path:path.join(process.env.KIT_TEST_PORTAL_OUT,u.pathname,u.pathname.endsWith('/')?'index.html':'')});
   return r.continue();
  });
  const target='/caption-preflight/worked-example.html#srt-overlap-report-scope';
  for(const prefix of ['','/zh'])for(const suffix of ['/','/collections/media/']){
   await p.goto('https://kit.chcbz.net'+prefix+suffix);
   await p.context().setOffline(true);
   const box=p.getByRole('searchbox');
   const link=p.locator('#related-worked-guides a[href="'+target+'"]');
   for(const text of prefix?['三条字幕同时显示','SRT 三条重叠']:['three overlapping SRT cues','3 overlapping subtitles']){
    await box.fill(text);
    assert(await link.isVisible(),text);
   }
   await box.fill('three overlapping calendar events');
   assert(await link.isHidden());
   await p.context().setOffline(false);
  }
  await p.goto(base+'worked-example.html');
  await p.getByRole('link',{name:'Find three-way overlaps'}).press('Enter');
  await p.waitForURL(base+'worked-example.html#srt-overlap-report-scope');
  const download=async el=>{
   const [f]=await Promise.all([p.waitForEvent('download'),el.click()]);
   return fs.readFile(await f.path(),'utf8');
  };
  const raw=await download(p.getByRole('link',{name:'download the stacked SRT'}));
  await p.getByRole('link',{name:'Run the three-way overlap'}).press('Enter');
  await p.waitForURL(base+'?example=srt-stacked-overlap#results');
  assert.match(await p.innerText('#summary'),/3 cues checked · 2 findings/);
  await p.context().setOffline(true);
  for(const openFile of [false,true]){
   if(openFile){
    await p.locator('#file').setInputFiles({name:'private.srt',mimeType:'application/x-subrip',buffer:Buffer.from(raw)});
    await p.getByRole('heading',{name:'Fictional example results'}).waitFor();
   }
   await p.locator('#finding-filter').selectOption('stacked-overlap');
   assert.equal(await p.locator('#rows tr').count(),1);
   assert.match(await p.innerText('#rows'),/2 prior cues still active/);
   const csv=await download(p.locator('#download-filtered'));
   assert.equal(csv.trim().split('\n').length,2);
   assert.match(csv,/"3","3".*2000 ms\. 2 prior cues still active/);
   for(const output of [csv,await p.innerText('#rows')])
     assert.match(output,/These 3 cues overlap for 1000 ms/);
   assert.doesNotMatch(csv,/Keep watching|Go now|Wait\.|private\.srt/);
   assert.equal(await p.evaluate(()=>window.realRuns),0);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await p.locator('#srt-paste summary').click();
  await p.fill('#paste',raw);
  await p.click('#run');
  assert.equal(await p.evaluate(()=>window.realRuns),0);
  await p.fill('#paste',raw.replace('00:00:04,000','00:00:03,000'));
  await p.click('#run');
  assert.match(await p.innerText('#summary'),/3 cues checked · 2 findings/);
  await p.locator('option[value="stacked-overlap"]').waitFor({state:'detached'});
  assert.equal(await p.evaluate(()=>window.realRuns),1);
  assert.deepEqual(blocked,[]);
  console.log('PASS 320px stacked overlap: guide → demo → offline file, filtered CSV, touching control, sample exclusion');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
