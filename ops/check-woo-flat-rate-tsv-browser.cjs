'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.argv[2]||'playwright');
const origin='https://kit.chcbz.net',url=origin+'/tools/woo-flat-rate-class-coverage/';
const stage=process.env.KIT_TEST_PORTAL_OUT;
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const page=await browser.newPage({viewport:{width:320,height:568},serviceWorkers:'block'});
  page.setDefaultTimeout(8000);
  await page.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  await page.route('**/*',r=>{
   const request=r.request(),u=new URL(request.url());
   if(u.origin!==origin||request.method()!=='GET'||u.pathname.startsWith('/api/'))return r.abort();
   if(!stage)return r.continue();
   const f=path.join(stage,u.pathname.slice(1)+(u.pathname.endsWith('/')?'index.html':''));
   return fs.existsSync(f)?r.fulfill({path:f}):r.abort();
  });
  await page.goto(url);
  async function download(label){
   const link=page.getByRole('link',{name:label});
   if(stage){
    assert.notEqual(await link.getAttribute('download'),null);
    const asset=new URL(await link.getAttribute('href'),url);
    assert.equal(asset.origin,origin);
    return fs.readFileSync(path.join(stage,asset.pathname.slice(1)),'utf8');
   }
   const [file]=await Promise.all([page.waitForEvent('download'),link.press('Enter')]);
   return fs.readFileSync(await file.path(),'utf8');
  }
  const [required,configured]=[await download('Download fictional required pairs (TSV)'),await download('Download fictional configured pairs (TSV)')];
  assert.equal(required,'zone\tclass\nUK\tbulky\nUK\t@none\nIE\tbulky\nIE\t@none\n');
  assert.equal(configured,'zone\tclass\nUK\tbulky\nIE\t@none\n');
  await page.context().setOffline(true);
  const run=()=>page.locator('#tool-run').press('Enter');
  const status=page.locator('#tool-status'),out=page.locator('#tool-output');
  const open=async(key,text,ready=/loaded locally/)=>{
   await page.locator('#woo-class-'+key).setInputFiles({name:'fictional.tsv',mimeType:'text/tab-separated-values',buffer:Buffer.from(text)});
   await status.getByText(ready).waitFor();
  };
  await open('wanted',required);await open('configured',configured);await run();
  const result=await out.inputValue();
  assert.match(result,/Pairs missing explicit class cost: 2\nUK \/ @none\nIE \/ bulky/);
  await open('configured','zone,class\nUK,bulky',/use the sample TSV header/);
  await run();assert.ok(await out.isHidden(),'A failed replacement cannot produce stale results');
  await open('configured','zone\tclass\n');await run();
  assert.match(await out.inputValue(),/Configured pairs supplied: 0\nPairs missing explicit class cost: 4/);
  await page.locator('#tool-example').press('Enter');
  await open('wanted','zone\tclass\nWest\tlarge\n');
  assert.equal(await page.locator('#f-configured').inputValue(),'');
  await open('configured','zone\tclass\nWest\tlarge\n');await run();
  assert.match(await out.inputValue(),/Pairs missing explicit class cost: 0/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
  console.log('WooCommerce 320px: both TSV downloads, offline import, header-only configured input and stale-input guard verified.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
