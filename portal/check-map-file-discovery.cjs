'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const {chromium}=require(process.argv[2]||'playwright');
const origin='https://kit.chcbz.net',stage=process.env.KIT_TEST_PORTAL_OUT;
const bbox='tools/geojson-antimeridian-bbox-readback';
const iiif='tools/iiif-image-output-limit-check';
const line='tools/geojson-antimeridian-line-jump-check';
const taskCases = {
 en:[
  ['check point in saved GeoJSON bbox across antimeridian',bbox],
  ['GeoJSON bbox west greater than east point inside',bbox],
  ['GeoJSON bbox spans 355 instead of 5 degrees',bbox],
  ['open IIIF info.json to check output size',iiif],
  ['geojson antimeridian linestring longitude jump uncut route dateline',line],
 ],
 zh:[
  ['检查 GeoJSON 文件中的点是否在跨日界线的 bbox 内',bbox],
  ['GeoJSON bbox 西边界大于东边界 判断点是否在范围内',bbox],
  ['GeoJSON 边界框 跨日界线 经度跨度 355 度',bbox],
  ['打开本地 info.json 检查 IIIF 输出尺寸',iiif],
  ['GeoJSON 线路 跨日期变更线 经度跳变 断线 核对',line],
 ],
};
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  for(const [lang,prefix] of [['en','/'],['zh','/zh/']]){
   const page=await browser.newPage({viewport:{width:360,height:640},serviceWorkers:'block'});
   page.setDefaultTimeout(7000);
   await page.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
   const fetches=[];
   await page.route('**/*',route=>{
    const request=route.request(),u=new URL(request.url());
    if(u.origin!==origin||request.method()!=='GET'||u.pathname.startsWith('/api/'))return route.abort();
    if(request.resourceType()==='fetch')fetches.push(u.pathname+u.search);
    const rel=u.pathname.slice(1)+(u.pathname.endsWith('/')?'index.html':'');
    const candidate=stage&&path.join(stage,rel);
    return candidate&&fs.existsSync(candidate)?route.fulfill({path:candidate}):route.continue();
   });
   const search=page.getByRole('searchbox');
   for(const route of [prefix,prefix+'collections/print/']){
    await page.goto(origin+route);
    await page.context().setOffline(true);
    const before=fetches.length;
    const first=page.locator('.grid [data-tool]:visible h3 a').first();
    for(const [query,slug] of taskCases[lang]){
     await search.fill(query);
     assert.equal(await first.getAttribute('href'),'/'+slug+'/');
    }
    await search.fill('CSS max-height flexbox sizing');
    assert.ok(await page.locator('[data-tool="'+iiif+'"]').isHidden());
    assert.ok(await page.locator('[data-tool="'+bbox+'"]').isHidden());
    assert.equal(fetches.length,before);
    await search.fill(taskCases[lang][0][0]);
    await page.context().setOffline(false);
    await Promise.all([page.waitForURL(origin+'/'+bbox+'/'),first.press('Enter')]);
    assert.ok(await page.locator('#geojson-bbox-file').isVisible());
   }
   for(const group of ['commerce','media']){
    await page.goto(origin+prefix+'collections/'+group+'/');
    const fixed=await page.locator('#tools').getAttribute('data-directory-index');
    const before=fetches.length;
    for(const [query,slug] of [taskCases[lang][0],taskCases[lang][3]]){
     await search.fill(query);
     const cross=page.locator('#check-other-categories');
     if(await cross.isVisible())await cross.click();
     assert.equal(await page.locator('#other-directory-results a').first().getAttribute('href'),'/'+slug+'/');
    }
    assert.deepEqual(fetches.slice(before),[fixed]);
   }
   await page.close();
  }
  console.log('Bilingual map file discovery: four inline directories and four cross-category indexes checked.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
