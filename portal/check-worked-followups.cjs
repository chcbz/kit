'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const site='https://kit.chcbz.net',root=process.argv[4];
const cases=[
 ['sku-leading-zero-match-review','SKU case sensitive','SKU 大小写冲突'],
 ['audacity-label-ranges','Audacity ADR markers','Audacity 配音标记'],
 ['wav-pcm-header-consistency','Packed 24-bit WAV','24 位 WAV 文件大小'],
 ['month-end-receipt-reply-control','receipt reconciliation exercise','收据对账练习'],
 ['merchant-shipping-dimension-triplet','merchant center mixed units','商品运输重量不符'],
 ['ustar-path-field-split-review','file missing from npm package','npm 发布包缺文件'],
 ['shopify-order-discount-allocation-tieout','Shopify sales vs bank deposit','Shopify 销售额和银行到账']
];
(async()=>{
 const browser=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3],args:['--js-flags=--jitless','--disable-gpu']});
 try{
  async function visit(js){
   const page=await browser.newPage({javaScriptEnabled:js,serviceWorkers:'block',viewport:{width:320,height:640},extraHTTPHeaders:{DNT:'1'}});
   page.setDefaultTimeout(8000);
   await page.route('**/*',r=>{
    const url=new URL(r.request().url());
    if(url.origin!==site||r.request().method()!=='GET'||url.pathname.includes('analytics')||url.pathname.startsWith('/api/'))return r.abort();
    if(root){
     const f=path.join(root,url.pathname,url.pathname.endsWith('/')?'index.html':'');
     if(fs.existsSync(f))return r.fulfill({path:f});
    }
    return r.continue();
   });
   return page;
  }
  const nojs=await visit(false),targets=[];
  for(const [slug] of cases){
   const response=await nojs.goto(site+'/tools/'+slug+'/');
   assert.equal(response.status(),200);
   const link=nojs.locator('#worked-followup a');
   assert.equal(await link.count(),1,slug);
   const target=await link.getAttribute('href');
   assert.ok(target.startsWith('/')&&!target.startsWith('//'));targets.push(target);
   const guide=await nojs.goto(site+target);
   assert.equal(guide.status(),200);
   const hash=new URL(nojs.url()).hash;
   if(hash)assert.equal(await nojs.locator(hash).count(),1,target);
  }
  assert.equal(new Set(targets).size,cases.length);
  await nojs.close();
  const p=await visit(true);
  for(const lang of [1,2]){
   await p.goto(site+(lang===1?'/':'/zh/'));
   const q=p.getByRole('searchbox');
   for(const [i,row] of cases.entries()){
    await q.fill(row[lang]);
    const link=p.locator('#related-worked-guides a[href="'+targets[i]+'"]');
    await link.waitFor({state:'visible'});
    assert.equal(/\p{Script=Han}/u.test(await link.innerText()),lang===2);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),row[lang]);
   }
   for(const negative of ['sku','npm','wav','receipt','merchant','shopify','配音','运费']){
    await q.fill(negative);
    const urls=await p.locator('#related-worked-guides a').evaluateAll(xs=>xs.map(x=>x.getAttribute('href')));
    assert(!urls.some(h=>targets.includes(h)),negative);
   }
  }
  console.log('Passed: seven static guide links without JS, 14 bilingual searches and 16 negative controls at 320px.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
