'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
const site='https://kit.chcbz.net',relay='https://metrics.chcbz.net';
const width=site+'/tools/csv-logical-record-width-review/';
const marker='private-fixture';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  async function check(base,hash,{ref='',deny='',reject=false,run=false,github=false,fromGuide=false}={}){
   const p=await b.newPage({viewport:{width:360,height:640},serviceWorkers:'block'});
   try{
    p.setDefaultTimeout(4000);
    await p.addInitScript(({ref,deny})=>{
     if(window!==window.top)return;
     Object.defineProperty(document,'referrer',{value:ref});
     if(deny==='gpc')Object.defineProperty(navigator,'globalPrivacyControl',{value:true});
     if(deny==='dnt')Object.defineProperty(navigator,'doNotTrack',{value:'1'});
     if(deny==='stored')localStorage.setItem('kit-portal-analytics-v1','deny');
    },{ref,deny});
    await p.route('**/*',r=>{
     const q=r.request(),u=new URL(q.url());
     if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')
      return r.fulfill({contentType:'application/javascript',body:'/* no collection */'});
     if(q.method()!=='GET'||![site,relay].includes(u.origin)||u.pathname.startsWith('/api/'))return r.abort();
     if(process.argv[4]&&/\/tool-analytics(?:-frame)?-v1\.js$/.test(u.pathname))
      return r.fulfill({path:process.argv[4]+'/'+u.pathname.split('/').pop(),contentType:'application/javascript'});
     return r.continue();
    });
    assert.equal((await p.goto(base+hash)).status(),200);
    const frame=p.locator('iframe.kit-analytics-frame');
    assert.equal(await frame.count(),reject?0:1,base+hash);
    if(reject)return;
    const f=await (await frame.elementHandle()).contentFrame();
    const wait=n=>f.waitForFunction(n=>window.dataLayer?.filter(x=>x[0]==='event').length===n,n,{polling:50,timeout:8000});
    await wait(1);
    if(run&&base===site+'/redirect-desk/check.html'){
     await p.click('#demo');
     await p.click('#paste-csv summary');
     await p.fill('#pasted-map','Redirect from,Redirect to\n/'+marker+',/new-path');
     await p.click('#check-pasted');
     await wait(2);
    }else if(run){
     await p.click('#tool-example');
     await p.click('#tool-run');
     await p.fill('#f-data','id,sku\n1,'+marker+'\n2,abc,extra');
     await p.click('#tool-run');
     await wait(2);
    }
    const rows=await f.evaluate(()=>window.dataLayer.filter(x=>x[0]==='event').map(([,k,v])=>[k,v]));
    assert.deepEqual(rows.map(r=>r[0]),run?['page_view','kit_tool_run']:['page_view']);
    for(const [,v] of rows){
     assert.equal(v.page_location,base);
     assert.equal(v.page_referrer,'');
     assert.equal(v.kit_entry,fromGuide?'kit_csv_guide':github?'github_origin':undefined);
    }
    assert.ok(!JSON.stringify(rows).includes(marker));
   }finally{await p.close();}
  }
  const redirects=site+'/redirect-desk/check.html';
  await check(redirects,'',{ref:'https://github.com/'+marker,github:true,run:true});
  await check(redirects,'',{ref:'https://github.com.invalid/'+marker});
  await check(redirects,'#trace-redirect-loops');
  await check(redirects,'#find-redirect-conflicts');
  await check(redirects,'?example=map-findings#finding-tools');
  await check(redirects,'?example=map-findings#private',{reject:true});
  const guide=site+'/collections/commerce/csv-blank-records-pandas.html';
  await check(guide,'#fastcsv-line-numbers',{ref:'https://github.com/'+marker,github:true});
  await check(guide,'#source-field-counts');
  await check(guide,'#missing-final-field');
  await check(guide,'?private=1#fastcsv-line-numbers',{reject:true});
  await check(guide,'#private',{reject:true});
  for(const deny of ['stored','dnt','gpc'])await check(guide,'#fastcsv-line-numbers',{deny,reject:true});
  await check(width,'#width-file',{run:true});
  await check(width,'?via=kit-csv-guide#compare-separators',{run:true,fromGuide:true});
  await check(width,'?via=kit-csv-guide#private',{reject:true});
  await check(width,'?via=kit-csv-guide&extra=1#compare-separators',{reject:true});
  const ref='https://github.com/org/'+marker+'?q='+marker;
  await check(width,'',{ref,github:true,run:true});
  await check(width,'#width-file',{ref:'https://github.com.invalid/'+marker});
  for(const [base,hash] of [[width,'#width-file'],[site+'/redirect-desk/signoff/','#one-old-path'],[site+'/print-size-check/','#print-inch-example']]){
   if(base!==width)await check(base,hash);
   await check(base,'?unknown=1'+hash,{reject:true});
   await check(base,hash+'-unknown',{reject:true});
  }
  for(const deny of ['dnt','gpc','stored'])await check(width,'#width-file',{deny,reject:true});
  console.log('Verified bookmark views, real runs, referrer isolation and opt-outs. GA4 collector intercepted.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
