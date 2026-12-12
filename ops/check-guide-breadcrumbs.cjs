'use strict';
const assert = require('node:assert/strict');
const {chromium} = require(process.argv[2] || 'playwright');
const origin = 'https://kit.chcbz.net';
const guides = [
  ['commerce','catalog-capture-product-link','Commerce tools','Product capture CSV audit','#position-only-followup'],
  ['print','book-interior-binding-bleed','Print tools','Book interior bleed','#same-boxes-different-artwork'],
  ['media','vod-package-and-color-handoff','Media tools','Video delivery checks','#mp4-extended-uuid-header'],
  ['commerce','soft-404-after-migration','Commerce tools','Soft 404 after migration','#redirect-inventory-acceptance'],
  ['media','compare-sha256-delivery-manifests','Media delivery tools','Compare SHA-256 delivery manifests','#verify-one-file'],
  ['print','map-delivery-coordinate-readback','Design and publishing tools','Map delivery coordinate checks','#turf-wrapped-bbox-shortcut'],
  ['commerce','spreadsheet-export-readback','Commerce','Spreadsheet export handoff','#php-csv-trailing-backslash'],
  ['commerce','questionnaire-full-page-capture-handoff','Commerce','Questionnaire capture handoff','#one-path-qa-pilot'],
];
(async()=>{
  const browser=await chromium.launch({executablePath:process.argv[3]});
  try {
    const context=await browser.newContext({javaScriptEnabled:false,viewport:{width:320,height:640}});
    await context.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      return url.origin===origin&&req.method()==='GET'&&!url.pathname.startsWith('/api/')?route.continue():route.abort();
    });
    const page=await context.newPage();
    const sitemap=await context.request.get(origin+'/sitemap.xml');
    assert.equal(sitemap.status(),200);
    const xml=await sitemap.text();
    for(const [category,file,section,leaf,anchor] of guides){
      const categoryURL=origin+'/collections/'+category+'/';
      const url=categoryURL+file+'.html';
      assert.equal((await page.goto(url+anchor)).status(),200);
      assert.equal(await page.locator(anchor).count(),1,url+anchor);
      assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),url);
      const blocks=(await page.locator('script[type="application/ld+json"]').allTextContents()).map(JSON.parse);
      const trail=blocks.filter(b=>b['@type']==='BreadcrumbList');
      assert.equal(trail.length,1,url);
      assert.deepEqual(trail[0].itemListElement,
        [['Kit',origin+'/'],[section,categoryURL],[leaf,url]].map(([name,item],i)=>({'@type':'ListItem',position:i+1,name,item})));
      assert.ok([url,categoryURL,origin+'/'].every(x=>xml.includes('<loc>'+x+'</loc>')),url);
      const nav=page.getByRole('navigation',{name:'Breadcrumb',exact:true});
      assert.equal(await nav.locator('[aria-current=page]').innerText(),leaf);
      assert.deepEqual(await nav.getByRole('link').allTextContents(),['Kit',section]);
      const home=nav.getByRole('link',{name:'Kit',exact:true});
      assert.equal(await home.getAttribute('href'),'/');
      const categoryLink=nav.getByRole('link',{name:section,exact:true});
      const bounds=await nav.boundingBox();
      assert.ok(bounds.x>=0&&bounds.x+bounds.width<=320,url+' overflows its viewport');
      const jump=page.locator('nav[aria-label^="Jump to"] a[href="'+anchor+'"]');
      if(await jump.count()){
        await page.goto(url);
        await jump.press('Enter');
        await page.waitForURL(url+anchor);
        assert.equal(await page.locator(anchor).count(),1);
      }
      await categoryLink.press('Enter');
      await page.waitForURL(categoryURL);
    }
    console.log(guides.length+' live guide paths: no-JS breadcrumbs and JSON-LD match, canonical sitemap entries and preserved anchors, 320px keyboard navigation.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
