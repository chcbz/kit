'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {chromium}=require(process.argv[2]||'playwright');
const origin='https://kit.chcbz.net',stage=process.argv[4];
const refs='/tools/pcb-bom-placement-designator-check/',xy='/tools/pcb-placement-coordinate-readback/';
const cases=[
  ['/','KiCad .pos',refs],['/','KiCad ASCII POS missing DNP',refs],
  ['/','KiCad compare placement coordinates rotation',xy],
  ['/zh/','KiCad .pos 位号核对',refs],['/zh/','KiCad ASCII 贴装 不装',refs],['/zh/','KiCad 贴装坐标与角度',xy],
  ['/collections/commerce/','KiCad ASCII POS missing DNP',refs],
  ['/zh/collections/commerce/','KiCad POS 贴装 漏贴',refs],
  ['/collections/media/','KiCad .pos',refs,true],
  ['/zh/collections/print/','KiCad .pos 位号核对',refs,true],
];
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const page=await b.newPage({viewport:{width:360,height:640},serviceWorkers:'block'});
  await page.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());
   if(u.origin!==origin||req.method()!=='GET'||u.pathname.startsWith('/api/'))return r.abort();
   if(stage){
    const filename=path.join(stage,u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname);
    if(fs.existsSync(filename)&&fs.statSync(filename).isFile())return r.fulfill({path:filename});
   }
   return r.continue();
  });
  for(const [url,query,wanted,fallback] of cases){
   assert.equal((await page.goto(origin+url)).status(),200);
   await page.getByRole('searchbox').fill(query);
   const links=page.locator(fallback?'#other-directory-results a':'.grid [data-tool]:visible h3 a');
   assert.equal(await links.first().getAttribute('href',{timeout:6000}),wanted,query);
   if(fallback){
    const indexURL=new URL(await page.locator('#tools').getAttribute('data-directory-index'),origin);
    const bytes=stage?fs.readFileSync(path.join(stage,indexURL.pathname)):await(await page.request.get(indexURL.href)).body();
    assert.equal(indexURL.searchParams.get('v'),crypto.createHash('sha256').update(bytes).digest('hex').slice(0,12));
   }
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
   assert.equal(page.url(),origin+url);
  }
  await page.goto(origin+refs);
  assert.match(await page.locator('meta[name=description]').getAttribute('content'),/ASCII POS/);
  assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),origin+refs);
  assert.ok(await page.getByRole('link',{name:'ASCII POS sample'}).isVisible());
  console.log('360px: ten English/Chinese routes preserve membership and coordinates intent; fixed fallback assets and canonical checked.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
