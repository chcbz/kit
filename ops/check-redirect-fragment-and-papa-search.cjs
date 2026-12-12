'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require(process.argv[2]||'playwright');
const site='https://kit.chcbz.net';
const stage=process.argv[4],baseline=stage==='baseline';
const papa='/collections/commerce/csv-duplicate-header-case.html#papaparse-transform-header-suffix';
const redirect='/collections/commerce/soft-404-after-migration.html#redirect-section-bookmark';
const negatives=[
  'Papa Parse CSV delimiter configuration','Papa Parse quoted header newline','Tabularis CSV duplicate headers',
  '301 redirect chain audit','hash fragment syntax','Cloudflare Bulk Redirects CSV headers',
  'https://example.invalid/301/redirect/loses/anchor','https://kit.chcbz.net/redirect-desk/check.html',
];
const cases={
 en:[[papa,'Papa Parse transformHeader duplicate columns'],[papa,'papaparse generated suffix overwrites a value'],
     [redirect,'301 redirect loses anchor link'],[redirect,'Location header inherits URL fragment']],
 zh:[[papa,'Papa Parse 表头转换后重复列名'],[papa,'PapaParse 生成后缀覆盖 CSV 值'],
     [redirect,'301 重定向后丢失锚点'],[redirect,'跳转 Location 是否保留 URL 片段']],
};
(async()=>{
  const b=await chromium.launch({executablePath:process.argv[3]});
  try{
    const route=async c=>c.route('**/*',r=>{
      const u=new URL(r.request().url());
      if(u.origin!==site||r.request().method()!=='GET'||u.pathname.startsWith('/api/'))return r.abort();
      if(!stage||baseline)return r.continue();
      const route=u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname;
      return r.fulfill({path:path.join(stage,route)});
    });
    const c=await b.newContext({viewport:{width:320,height:640},serviceWorkers:'block'});
    await c.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
    await route(c);
    const p=await c.newPage();
    let count=0;
    for(const [prefix,locale] of [['','en'],['/zh','zh']]){
      for(const directory of ['/','/collections/commerce/']){
        await c.setOffline(false);
        assert.equal((await p.goto(site+prefix+directory)).status(),200);
        const field=p.getByRole('searchbox');
        await p.locator('#related-worked-guides').waitFor({state:'attached'});
        await c.setOffline(true);
        for(const [url,q] of cases[locale]){
          await field.fill(q);
          const expected=p.locator('#related-worked-guides a[href="'+url+'"]');
          if(baseline)assert.equal(await expected.count(),0,q);
          else{
            assert.equal(await expected.count(),1,q);
            assert.ok(await expected.isVisible(),q);
            assert.equal(await p.locator('#related-worked-guides a[href$="#tabularis-csv-suffix"]').count(),0,q);
          }
          count++;
        }
        for(const q of negatives){
          await field.fill(q);
          for(const url of [papa,redirect])assert.equal(await p.locator('#related-worked-guides a[href="'+url+'"]').count(),0,q);
        }
        assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
      }
    }
    await c.close();
    if(!baseline){
      const plain=await b.newContext({javaScriptEnabled:false,viewport:{width:320,height:640}});
      await route(plain);
      for(const prefix of ['','/zh']){
        const p=await plain.newPage();
        for(const url of [papa,redirect]){
          assert.equal((await p.goto(site+prefix+'/collections/commerce/')).status(),200);
          await p.locator('#examples a[href="'+url+'"]').press('Enter');
          await p.waitForURL(site+url);
          assert.equal(await p.locator('[id="'+url.split('#')[1]+'"]').count(),1);
        }
        await p.close();
      }
      await plain.close();
    }
    console.log((baseline?'Before: all absent. ':'After: all visible; four no-script keyboard deep links work. ')+count+' mobile combinations.');
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
