'use strict';
// Arguments: Playwright module, Chromium executable, optional built public directory.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require(process.argv[2]),stage=process.argv[4],site='https://kit.chcbz.net';
const cases={
 'hls-live-media-sequence-advance':'Readback differs by -1',
 'hls-discontinuity-anchor-readback':'B discontinuity sequence: 4.',
 'hls-live-window-removal-budget':'2 leading segment(s)',
 'hls-program-date-time-anchor-drift':'+0.040 s.',
 'hls-vod-target-duration-review':'4.500 s rounds to 5 s',
 'hls-implicit-byte-range-review':'Unresolved ranges: 1'
};
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:690},serviceWorkers:'block'});
  p.setDefaultTimeout(4500);
  const media=[];
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.pathname.endsWith('.ts'))media.push(u.pathname);
   if(u.origin!==site||r.request().method()!=='GET'||!/^\/(tools|portal-assets)\//.test(u.pathname))return r.abort();
   return stage?r.fulfill({path:stage+u.pathname+(u.pathname.endsWith('/')?'index.html':'')}):r.continue();
  });
  await p.addInitScript(()=>{window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
  for(const [slug,expect] of Object.entries(cases)){
   await p.context().setOffline(false);
   const url=site+'/tools/'+slug+'/';
   await p.goto(url);
   await p.locator('#snapshot-import input:enabled').first().waitFor();
   const links=await p.locator('#snapshot-import a[download]').evaluateAll(ls=>ls.map(l=>l.href));
   const files=[];
   for(const link of links){
    assert(link.startsWith(url+'fictional-'));
    const buffer=stage?fs.readFileSync(stage+new URL(link).pathname):await (await p.request.get(link)).body();
    assert(buffer.toString().startsWith('#EXTM3U'));
    files.push({name:link.split('/').pop(),mimeType:'application/vnd.apple.mpegurl',buffer});
   }
   await p.context().setOffline(true);
   const pickers=p.locator('#snapshot-import input');
   assert.equal(files.length,await pickers.count());
   for(const [i,file] of files.entries())await pickers.nth(i).setInputFiles(file);
   await p.waitForFunction(()=>document.querySelector('[data-field]').value.length>0);
   if(slug.includes('program-date')){
    assert.equal(await p.inputValue('#f-elapsed'),'');
    await p.fill('#f-elapsed','12.000');
   }
   await p.click('#tool-run');
   const output=await p.inputValue('#tool-output');
   assert(output.includes(expect),output);
   assert.equal(await p.evaluate(()=>window.runs),0);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=320));
   if(slug.includes('media-sequence')){
    await p.setInputFiles('#snapshot-b',{...files[1],buffer:Buffer.from(files[1].buffer.toString().replace('d.ts','z.ts'))});
    await p.waitForFunction(()=>document.querySelector('#snapshot-status').textContent.includes('overlap'));
    assert.equal(await p.inputValue('#tool-output'),'');
    assert.equal(await p.inputValue('#f-before'),'');
    await p.fill('#f-before','45');await p.fill('#f-after','47');await p.fill('#f-removed','2');
    await p.click('#tool-run');assert.equal(await p.evaluate(()=>window.runs),1);
   }
   console.log(slug,'OK');
  }
  assert.deepEqual(media,[]);
 }finally{await browser.close();}
})();
