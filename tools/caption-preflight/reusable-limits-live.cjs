'use strict';
const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {chromium}=require(process.argv[2]);
const origin='https://kit.chcbz.net';
(async()=>{
  const browser=await chromium.launch({executablePath:process.argv[3]});
  try{
    const p=await browser.newPage({viewport:{width:360,height:780},acceptDownloads:true});
    const unexpected=[];
    await p.addInitScript(()=>{
      Object.defineProperty(navigator,'doNotTrack',{get:()=>'1'});
      window.fixtureRuns=0;
      window.addEventListener('DOMContentLoaded',()=>document.querySelector('main')?.addEventListener('kit:real-tool-run',()=>fixtureRuns++));
    });
    await p.route('**/*',r=>{
      const u=new URL(r.request().url());
      if(process.argv[4]&&u.origin===origin&&['/caption-preflight/','/caption-preflight/checker.js',
        '/caption-preflight/ui.js','/caption-preflight/checklist-sample.html'].includes(u.pathname))
        return r.fulfill({path:process.argv[4]+'/public'+u.pathname+(u.pathname.endsWith('/')?'index.html':'')});
      if(u.origin===origin && r.request().method()==='GET' && !u.pathname.startsWith('/api/'))return r.continue();
      unexpected.push(u.pathname);return r.abort();
    });
    await p.goto(origin+'/invitations/#pilot-samples');
    await p.locator('a[href="/caption-preflight/checklist-sample.html#reuse-limits"]').click();
    await p.waitForURL('**/checklist-sample.html#reuse-limits');
    const fixture=async(name)=>{
      const r=await p.request.get(origin+'/caption-preflight/'+name);
      assert.equal(r.status(),200);return r.body();
    };
    const [profile,srt,revised]=await Promise.all(['fictional-delivery-limits.json','checklist-sample.srt','checklist-revised.srt'].map(fixture));
    await p.locator('#reuse-limits a[href="./#reusable-limits"]').click();
    const panel=p.locator('#reusable-limits'),picker=p.locator('#load-limits'),status=p.locator('#profile-status');
    await picker.waitFor({state:'visible'});
    assert.equal(await panel.evaluate(el=>el.open),true);
    await panel.locator('summary').click();
    await p.evaluate(()=>{location.hash='caption-limits-heading';});
    await p.evaluate(()=>{location.hash='reusable-limits';});
    await picker.waitFor({state:'visible'});
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),360);
    await p.context().setOffline(true);
    await p.locator('#video-end').fill('00:00:15,000');
    const choose=(target,name,content,mimeType)=>target.setInputFiles({name,buffer:Buffer.from(content),mimeType});
    const load=(data,name='private-limits.json')=>choose(picker,name,data,'application/json');
    await choose(p.locator('#file'),'private-original.srt',srt,'text/plain');
    await p.locator('#summary').filter({hasText:'2 cues checked'}).waitFor();
    await load(profile);
    await status.filter({hasText:'Loaded six limits locally'}).waitFor();
    assert.match(await p.locator('#summary').innerText(),/2 cues checked · 3 findings/);
    assert.match(await p.locator('#encoding').innerText(),/Required UTF-8 without BOM: pass/i);
    assert.equal(await p.locator('#video-end').inputValue(),'00:00:15,000');
    assert.match(await status.innerText(),/CPS: 20 → 16.*Minimum gap .*off → 150.*UTF-8 without BOM: off → on/);
    await p.fill('#speed','24');
    assert.match(await p.innerText('#summary'),/2 findings/);
    await load(profile);
    await status.filter({hasText:'CPS: 24 → 16'}).waitFor();
    assert.match(await p.innerText('#summary'),/3 findings/);
    await load(profile.toString().replace('"speed": 16','"speed": 16, "speed": 24'));
    await status.filter({hasText:'Repeated setting'}).waitFor();
    assert.equal(await p.inputValue('#speed'),'16');
    assert.match(await p.innerText('#summary'),/3 findings/);
    await p.fill('#max-duration','7000');
    await load(profile);
    await status.filter({hasText:'Maximum duration (ms): 7000 → off'}).waitFor();
    assert.equal(await p.inputValue('#max-duration'),'0');
    await load(profile);
    await status.filter({hasText:'No rule changes.'}).waitFor();
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),360);
    const [download]=await Promise.all([p.waitForEvent('download'),p.locator('#save-limits').click()]);
    assert.equal(download.suggestedFilename(),'caption-preflight-limits.json');
    assert.deepEqual(await readFile(await download.path()),profile);
    await load(JSON.stringify({...JSON.parse(profile),videoEnd:'private-data'}));
    await status.filter({hasText:'Settings unchanged'}).waitFor();
    assert.equal(await p.locator('#chars').inputValue(),'30');
    assert.doesNotMatch(await status.innerText(),/private/);
    assert.match(await p.locator('#summary').innerText(),/3 findings/);
    await choose(p.locator('#file'),'private-revised.srt',revised,'text/plain');
    await p.locator('#summary').filter({hasText:'0 findings'}).waitFor();
    assert.equal(await p.locator('#chars').inputValue(),'30');
    assert.equal(await p.evaluate(()=>window.fixtureRuns),0);
    await p.evaluate(()=>{
      const original=File.prototype.arrayBuffer;
      File.prototype.arrayBuffer=function(){
        if(this.name==='delay.json')return new Promise(resolve=>{
          window.releaseFixture=()=>original.call(this).then(resolve);
        });
        return original.call(this);
      };
    });
    await load(profile,'delay.json');
    await p.waitForFunction(()=>typeof window.releaseFixture==='function');
    await p.locator('#chars').fill('32');
    await p.evaluate(()=>window.releaseFixture());
    await p.waitForFunction(()=>document.querySelector('#summary').textContent.includes('32 characters/line'));
    assert.equal(await p.locator('#chars').inputValue(),'32');
    assert.deepEqual(unexpected,[]);
    console.log('Live caption limits: 360 px, offline, exact download, two revisions, invalid profile and late read; no outbound writes.');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
