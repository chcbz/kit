'use strict';
const {chromium}=require(process.argv[2]),fs=require('node:fs'),assert=require('node:assert/strict');
const root=process.env.KIT_TEST_PORTAL_OUT,origin='https://kit.chcbz.net',guide='/collections/commerce/';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  for(const width of [320,1200]){
   const p=await browser.newPage({viewport:{width,height:700},serviceWorkers:'block'});
   p.setDefaultTimeout(4000);
   const unexpected=[];let offline=false;
   await p.addInitScript(()=>{window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
   await p.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(offline)unexpected.push(u.pathname);
    if(offline||u.origin!==origin||r.request().method()!=='GET'||u.pathname.startsWith('/api/')||u.pathname.includes('analytics'))return r.abort();
    const file=u.pathname+(u.pathname.endsWith('/')?'index.html':'');
    if(root&&fs.existsSync(root+file))return r.fulfill({path:root+file});
    return r.continue();
   });
   await p.goto(origin+guide+'variant-media-and-catalog-prices.html#catalog-key-priority');
   await p.click('a[href$="#catalog-keys"]');await p.waitForSelector('#catalog-keys button:enabled');
   await p.context().setOffline(true);offline=true;
   for(const [key,file,groups] of [['catalogSource','input',6],['catalogMerged','expected',0]]){
    const button=p.locator('[data-kit-demo="'+key+'"]');
    await button.press('Enter');
    const fixture=fs.readFileSync('public'+guide+'catalog-key-priority-'+file+'.csv','utf8').trimEnd();
    assert.equal(await p.inputValue('#f-data'),fixture);
    assert.equal(await p.inputValue('#f-scope'),'Image Src');
    assert.equal(await p.inputValue('#f-identifier'),'sku');
    assert.ok((await p.inputValue('#tool-output')).includes('Existing duplicate groups: '+groups+'. New cast-collision groups: 2.'));
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   }
   await p.fill('#f-data','sku,Image Src\n008,draft');
   const order=()=>p.innerText('#catalog-order-test [role=status]');
   assert.match(await order(),/Café mug.*Front view.*No same-priority/);
   await p.check('#catalog-reverse');assert.match(await order(),/Café mug.*Front view/);
   await p.check('#catalog-extra');assert.match(await order(),/Travel mug.*Front view.*Conflicting/);
   await p.uncheck('#catalog-reverse');assert.match(await order(),/Café mug.*Front view.*Conflicting/);
   assert.equal(await p.inputValue('#f-data'),'sku,Image Src\n008,draft');
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   let dismissed=false;p.once('dialog',async d=>{dismissed=true;await d.dismiss()});
   await p.click('[data-kit-demo="catalogSource"]');
   assert.ok(dismissed);assert.match(await p.inputValue('#f-data'),/008,draft/);
   assert.equal(await p.evaluate(()=>window.runs),0);assert.deepEqual(unexpected,[]);
   console.log(width,'both exact fixtures, draft cancellation and offline event checks passed');
   await p.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
