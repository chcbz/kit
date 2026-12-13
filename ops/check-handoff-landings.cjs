'use strict';
const {chromium}=require(process.argv[2]),assert=require('node:assert/strict');
const base='https://kit.chcbz.net',relay='https://metrics.chcbz.net';
const links=[
 '/collections/commerce/variant-media-and-catalog-prices.html#catalog-key-priority',
 '/tools/csv-composite-key-integer-collision/#catalog-keys',
 '/tools/csv-composite-key-integer-collision/#integer-key-file',
 '/collections/commerce/csv-blank-records-pandas.html#tsv-commas',
 '/collections/commerce/questionnaire-full-page-capture-handoff.html#check-screenshot-filenames',
 '/redirect-desk/#redirect-template',
 ...['one-row-import','map-findings','map-reviewed'].map(x=>'/redirect-desk/check.html?example='+x+'#result')
];
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:660},serviceWorkers:'block'});
  p.setDefaultTimeout(5000);
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')return r.fulfill({contentType:'application/javascript',body:'/* isolated */'});
   if(r.request().method()!=='GET'||![base,relay].includes(u.origin)||u.pathname.startsWith('/api/'))return r.abort();
   if(process.env.KIT_PARENT_JS&&u.origin===base&&u.pathname==='/portal-assets/tool-analytics-v1.js')return r.fulfill({path:process.env.KIT_PARENT_JS});
   return r.continue();
  });
  const missing=[];
  for(const link of links){
   const u=new URL(link,base);
   await p.goto('about:blank');
   await p.goto(u.href,{referer:'https://github.com/private?token=secret'});
   assert.equal(await p.locator(u.hash).count(),1);
   const el=p.locator('iframe.kit-analytics-frame');
   if(!await el.count()){missing.push(link);continue;}
   const frame=await(await el.elementHandle()).contentFrame();
   const events=()=>frame.evaluate(()=>window.dataLayer.filter(x=>x[0]==='event').map(x=>[x[1],{...x[2]}]));
   await frame.waitForFunction(()=>window.dataLayer?.some(x=>x[0]==='event'),null,{polling:50});
   const id=await p.locator('main[data-kit-id]').getAttribute('data-kit-id');
   const fields={send_to:'G-0WGPEMDPND',page_location:base+u.pathname,page_referrer:'',page_title:id};
   if(['shopify-catalog-guide','csv-blank-record-guide'].includes(id))fields.kit_entry='github_origin';
   if(u.hash==='#catalog-keys'){
    await p.click('[data-kit-demo="catalogSource"]');await p.click('[data-kit-demo="catalogMerged"]');
    await p.waitForFunction(()=>document.querySelector('#tool-output').value.includes('New cast-collision groups: 2.'));
   }
   assert.deepEqual(await events(),[['page_view',fields]],link);
   if(u.hash==='#catalog-keys'){
    await p.fill('#f-data','sku,Image Src\n009,not-public\n9,not-public');await p.click('#tool-run');
    await frame.waitForFunction(()=>window.dataLayer.some(x=>x[1]==='kit_tool_run'),null,{polling:50});
    assert.deepEqual(await events(),[['page_view',fields],['kit_tool_run',fields]]);
   }
   u.searchParams.set('extra','secret');
   await p.goto(u.href);assert.equal(await el.count(),0,'unexpected query accepted: '+link);
   await p.goto('about:blank');await p.goto(base+link+'-unknown');assert.equal(await el.count(),0,'unexpected fragment accepted: '+link);
  }
  console.log('Accepted',links.length-missing.length,'of',links.length,'missing:',missing);
  assert.deepEqual(missing,[]);
  await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  await p.goto('about:blank');await p.goto(base+links[0]);assert.equal(await p.locator('iframe.kit-analytics-frame').count(),0);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
