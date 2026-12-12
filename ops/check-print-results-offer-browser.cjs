'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]);
const site='https://kit.chcbz.net', relay='https://metrics.chcbz.net', google='https://www.googletagmanager.com';
const canonical=site+'/print-size-check/collection-guide-sample.html';
const tagged=canonical+'?via=kit-print-results#scope';

(async()=>{
  const browser=await chromium.launch({executablePath:process.argv[3]});
  async function checkContext(privacy,run){
    const c=await browser.newContext({viewport:{width:360,height:640}}), unexpected=[];
    if(privacy==='gpc') await c.addInitScript(()=>Object.defineProperty(navigator,'globalPrivacyControl',{value:true}));
    if(privacy==='dnt') await c.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
    if(privacy==='deny') await c.addInitScript(()=>localStorage.setItem('kit-portal-analytics-v1','deny'));
    await c.route('**/*',r=>{
      const u=new URL(r.request().url());
      if(r.request().method()==='GET'&&(u.origin===site&&!u.pathname.startsWith('/api/')||u.origin===relay))return r.continue();
      if(u.origin===google&&u.pathname==='/gtag/js')return r.fulfill({status:200,body:'/* intercepted */',contentType:'application/javascript'});
      unexpected.push(u.origin+u.pathname);return r.abort();
    });
    try{await run(await c.newPage());assert.deepEqual(unexpected,[]);}
    finally{await c.close();}
  }
  try{
    await checkContext(null,async p=>{
      assert.equal((await p.goto(site+'/print-size-check/?example=frame-crop#result')).status(),200);
      const result=p.locator('#collection-next-step');
      assert.equal(new URL(await result.getByRole('link',{name:'Use the free collection worksheet'}).getAttribute('href'),p.url()).search,'');
      const offer=result.getByRole('link',{name:'preview the optional US$15 guide'});
      assert.equal(new URL(await offer.getAttribute('href'),p.url()).href,tagged);
      const [target]=await Promise.all([p.waitForEvent('popup'),offer.press('Enter')]);
      await target.locator('#scope').waitFor();
      assert.equal(await target.evaluate(()=>document.referrer),'');
      assert.equal(await target.locator('link[rel=canonical]').getAttribute('href'),canonical);
      await target.waitForFunction(url=>[...document.querySelectorAll('iframe')].some(f=>f.src.startsWith(url)),relay);
      const frame=target.frames().find(f=>f.url().startsWith(relay));
      await frame.waitForFunction(()=>window.dataLayer?.some(x=>x[0]==='event'));
      const events=()=>frame.evaluate(()=>window.dataLayer.filter(x=>x[0]==='event').map(x=>[x[1],x[2].page_location,x[2].kit_entry,x[2].page_referrer]));
      assert.deepEqual(await events(),[['page_view',canonical,'kit_print_results','']]);
      await target.evaluate(async url=>{
        const f=[...document.querySelectorAll('iframe')].find(x=>x.src.startsWith(url));
        f.contentWindow.postMessage(['kit-ga-v1','print-collection-offer','kit_tool_run','kit_print_results'],url);
        f.contentWindow.postMessage(['kit-ga-v1','print-collection-offer','page_view','kit_print_results'],url);
        await new Promise(resolve=>setTimeout(resolve,80));
      },relay);
      assert.deepEqual(await events(),[['page_view',canonical,'kit_print_results','']]);
      for(const url of [canonical,canonical+'#scope',canonical+'?via=kit-print-results#worksheet-brief',
        canonical+'?via=kit-print-results&x=private#scope']){
        await p.goto(url);assert.equal(p.frames().some(f=>f.url().startsWith(relay)),false);
      }
    });
    await checkContext('dnt',async p=>{
      await p.goto(site+'/print-size-check/#pixel-target');
      const handoff=p.locator('#target-handoff');
      const run=p.getByRole('button',{name:'Calculate pixel target'});
      assert.equal(await handoff.isVisible(),false);
      await p.locator('#target-observed-width').fill('4000');
      await run.press('Enter');
      assert.equal(await handoff.isVisible(),false);
      await p.locator('#target-observed-height').fill('5000');
      await run.press('Enter');
      await handoff.waitFor();
      assert.match(await p.locator('#target-observed-result').textContent(),/meets both pixel minimums/);
      for(const [name,fragment] of [[/Open the free collection worksheet/,'#worksheet-brief'],[/see what the optional US\$15 guide includes/,'#scope']]){
        const [target]=await Promise.all([p.waitForEvent('popup'),handoff.getByRole('link',{name}).press('Enter')]);
        await target.locator(fragment).waitFor();
        assert.equal(target.url(),canonical+fragment);
        assert.equal(await target.evaluate(()=>window.opener),null);
        assert.equal(await p.locator('#target-observed-width').inputValue(),'4000');
        assert.equal(await p.locator('#target-observed-height').inputValue(),'5000');
        await target.close();
      }
      await p.locator('#target-observed-height').fill('');
      assert.equal(await handoff.isVisible(),false);
    });
    for(const privacy of ['gpc','dnt','deny'])await checkContext(privacy,async p=>{
      await p.goto(tagged);
      assert.equal(p.frames().some(f=>f.url().startsWith(relay)),false);
    });
  }finally{await browser.close();}
  console.log('Exact tagged offer navigation only; canonical page_view, no referrer, unknown routes/private flags rejected; collector intercepted.');
})().catch(e=>{console.error(e);process.exitCode=1;});
