'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.argv[2]||'playwright');
const origin='https://kit.chcbz.net';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3],timeout:10000});
 try{
  const p=await browser.newPage({viewport:{width:360,height:780}}),blocked=[];
  await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  await p.route('**/*',r=>{
   const q=r.request(),u=new URL(q.url());
   if(u.origin===origin&&q.method()==='GET'&&!u.pathname.startsWith('/api/')){
    if(process.env.KIT_PORTAL_OUT){
     const file=path.join(process.env.KIT_PORTAL_OUT,u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname);
     if(fs.existsSync(file))return r.fulfill({path:file});
    }
    return r.continue();
   }
   blocked.push(u.pathname);return r.abort();
  });
  await p.goto(origin+'/invitations/');
  await p.getByRole('link',{name:'Hand off just the CMYK swatch that exceeds a fictional printer’s limit'}).click();
  await p.getByRole('link',{name:'Try three fictional CMYK swatches'}).click();
  await p.waitForURL('**/cmyk-coverage-audit/#worked-example');
  await p.waitForFunction(()=>document.getElementById('f-swatches')?.value.includes('Dark backdrop'));
  await p.context().setOffline(true);
  const run=p.locator('#tool-run'),result=p.locator('#tool-result'),btn=p.locator('#cmyk-overages');
  await run.click();
  assert.match(await p.locator('#tool-output').inputValue(),/Dark backdrop: 305% — over by 5 points\nAt limit: 300% — within limit/);
  const [file]=await Promise.all([p.waitForEvent('download'),btn.click()]);
  assert.equal(file.suggestedFilename(),'cmyk-over-limit-swatches.csv');
  const header='\uFEFF"swatch_row","name","cyan_percent","magenta_percent","yellow_percent","black_percent","total_percent","limit_percent","over_by_points"\r\n';
  assert.equal(fs.readFileSync(await file.path(),'utf8'),header+'"1","Dark backdrop","75","65","65","100","305","300","5"\r\n');
  await p.locator('#f-cap').fill('305');
  assert.ok(await result.isHidden());
  await run.click();
  const [empty]=await Promise.all([p.waitForEvent('download'),btn.click()]);
  assert.equal(fs.readFileSync(await empty.path(),'utf8'),header);
  await p.locator('#f-cap').fill('300');
  await p.locator('#f-swatches').fill('Fine excess,100,100,100,0.001\nAt limit,100,100,100,0');
  await run.click();
  assert.equal(await p.locator('#tool-output').inputValue(),'Fine excess: 300.001% — over by 0.001 points\nAt limit: 300% — within limit');
  const [fine]=await Promise.all([p.waitForEvent('download'),btn.click()]);
  assert.equal(fs.readFileSync(await fine.path(),'utf8'),header+'"1","Fine excess","100","100","100","0.001","300.001","300","0.001"\r\n');
  await p.locator('#f-swatches').fill('Invalid,100,100,100,0.0000000000001');
  await run.click();
  assert.match(await p.locator('#tool-status').innerText(),/Swatch row 1 \(K\).*up to twelve/);
  assert.ok(await btn.isHidden());
  assert.deepEqual(blocked,[]);
  console.log('Live 360 px: invitation and example; exact over-limit CSV, equal-limit exclusion, stale result and header only; no API/external requests.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
