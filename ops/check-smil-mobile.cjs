'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const cfg=JSON.parse(fs.readFileSync('.kit-dispatch/browser-runtime.json'));
const stage=process.argv[2],site='https://kit.chcbz.net',path='/tools/epub-smil-audio-clip-continuity-review/';
(async()=>{
 const b=await require(cfg.playwright).chromium.launch({executablePath:cfg.executable});
 try{
  for(const viewport of [{width:320,height:568},{width:390,height:844}]){
   const page=await b.newPage({viewport,hasTouch:true,isMobile:true,serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
   page.setDefaultTimeout(10000);
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin!==site||r.request().method()!=='GET'||/analytics|^\/api\//.test(u.pathname))return r.abort();
    if(stage&&u.pathname.startsWith(path)){
     const f=stage+'/public'+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
     if(fs.existsSync(f))return r.fulfill({path:f});
    }
    return r.continue();
   });
   await page.goto(site+path);
   await page.context().setOffline(true);
   const link=page.locator('#smil-boundary-help a');
   assert(await link.isHidden());
   const open=name=>page.setInputFiles('#epub-smil-continuity-file',{name,buffer:fs.readFileSync('public'+path+name),mimeType:'application/smil+xml'});
   await open('fictional-clip-timing.smil');
   await page.waitForFunction(()=>document.querySelector('#f-capture').value);
   await page.locator('#tool-run').evaluate(x=>x.scrollIntoView({block:'center'}));
   await page.tap('#tool-run');
   await page.locator('#tool-output').waitFor();
   const view=await page.evaluate(()=>{
    const box=sel=>document.querySelector(sel).getBoundingClientRect();
    return {focus:document.activeElement.id,top:box('#tool-output').top,bottom:box('#smil-boundary-help a').bottom,width:document.documentElement.scrollWidth};
   });
   console.log(viewport,view);
   assert.equal(view.focus,'tool-result');
   assert(view.top>=0&&view.bottom<=viewport.height&&view.width<=viewport.width);
   await link.tap();
   assert.equal(new URL(page.url()).hash,'#smil-review-pilot');
   assert.match(await page.locator('#smil-review-pilot').innerText(),/US\$19/);
   await page.tap('#smil-webmail summary');
   assert(await page.locator('#smil-inquiry').isVisible());
   await open('fictional-clip-contiguous.smil');
   await link.waitFor({state:'hidden'});
   assert.deepEqual(errors,[]);
   await page.close();
  }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
