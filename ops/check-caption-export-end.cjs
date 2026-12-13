'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const b=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try {
  const p=await b.newPage({extraHTTPHeaders:{DNT:'1'},viewport:{width:320,height:670},serviceWorkers:'block'});
  p.setDefaultTimeout(6500);
  await p.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith('https://kit.chcbz.net/')&&!/analytics|\/api\//.test(r.request().url())?r.continue():r.abort());
  await p.goto('https://kit.chcbz.net/caption-preflight/checklist-sample.html#ffprobe-srt-duration');
  assert.ok(await p.isVisible('#ffprobe-srt-duration'));
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.getByRole('link',{name:'shortened SRT example',exact:true}).click();
  await p.locator('#results').waitFor();
  await p.context().setOffline(true);
  async function paste(v){
   await p.fill('#video-end','');await p.focus('#video-end');await p.keyboard.insertText(v);
   assert.equal(await p.inputValue('#video-end'),v);
  }
  for(const v of ['100:00:11,9009','12.099500','11.9000009']){
   await paste(v);
   assert.ok(await p.isHidden('#results'));
   assert.match(await p.textContent('#error'),/exact milliseconds/);
  }
  await paste('12.100000');
  assert.match(await p.innerText('#summary'),/0 findings/);
  await paste('00:00:12.099');
  assert.match(await p.innerText('#rows'),/1 ms after/);
  await paste('11.900000');
  assert.match(await p.innerText('#rows'),/200 ms after/);
  const [file]=await Promise.all([p.waitForEvent('download'),p.click('#download')]);
  assert.match(fs.readFileSync(await file.path(),'utf8'),/"00:00:11,900"/);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log('320px export guide, full paste, rejected sub-ms, equal end, 1/200 ms overruns, CSV passed');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
