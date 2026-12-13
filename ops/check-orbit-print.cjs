'use strict';
const {chromium}=require(process.argv[2]),assert=require('node:assert/strict');
const site='https://kit.chcbz.net',base='/print-size-check/',guide='collection-guide-sample.html';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const c=await b.newContext({viewport:{width:320,height:640},serviceWorkers:'block'});
  await c.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  c.setDefaultTimeout(6000);
  let requests=0;
  await c.route('**/*',r=>{
   const u=new URL(r.request().url()),path=u.pathname;
   if(r.request().method()!=='GET'||u.origin!==site||path.startsWith('/api/'))return r.abort();
   if(path.endsWith('orbit-print.webm'))requests++;
   if(process.argv[4]&&(path===base||path===base+guide||path.startsWith(base+'orbit-print.')))
    return r.fulfill({path:process.argv[4]+path+(path===base?'index.html':'')});
   return r.continue();
  });
  const a=await c.newPage();await a.goto(site+base);
  await a.getByText('Will a square image fit an 8 × 10 inch frame?',{exact:true}).click();
  const [p]=await Promise.all([c.waitForEvent('page'),a.getByText(/See the 20-second crop animation/).click()]);
  await p.waitForURL(site+base+guide+'#listing-handoff');
  await p.locator('#orbit-clip summary').click();
  const v=p.locator('#orbit-clip video');
  assert.equal(requests,0);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  const result=await v.evaluate(async v=>{
   const track=v.textTracks[0];track.mode='hidden';
   await v.play();v.pause();
   const frames=[];
   for(const t of [1,6,11,19.85]){
    await new Promise((ok,fail)=>{v.onseeked=ok;v.onerror=fail;v.currentTime=t;});
    frames.push(v.readyState>=2);
   }
   return [v.duration,v.videoWidth,v.videoHeight,...frames];
  });
  assert.deepEqual(result,[20,540,960,true,true,true,true]);
  await p.waitForFunction(()=>document.querySelector('#orbit-clip video').textTracks[0].cues?.length===4);
  assert.deepEqual(await v.evaluate(v=>Array.from(v.textTracks[0].cues,c=>[c.startTime,c.endTime])),[[0,4],[4,8],[8,14],[14,20]]);
  await p.locator('#orbit-clip a[href="#worksheet-brief"]').click();
  await p.locator('#collection-demo').click();
  assert.match(await p.innerText('#collection-fit-rows'),/Sample line 4:/);
  console.log('320px print calculator to guide, no video preload, 20s playback, 4 seeks, 4 timed descriptions and worksheet sample OK');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
