'use strict';
const {chromium}=require(process.argv[2]||'playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const site='https://kit.chcbz.net',path='/print-size-check/collection-guide-sample.html';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3],args:['--disable-gpu','--js-flags=--jitless']});
 try{
  const p=await b.newPage({viewport:{width:320,height:568},extraHTTPHeaders:{DNT:'1'}});
  p.setDefaultTimeout(5000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==site||r.request().method()!=='GET'||u.pathname.includes('analytics')||u.pathname.startsWith('/api/'))return r.abort();
   if(process.argv[4]&&u.pathname.startsWith('/print-size-check/'))return r.fulfill({path:process.argv[4]+u.pathname});
   return r.continue();
  });
  await p.goto(site+path+'#worksheet-brief');
  await p.context().setOffline(true);
  await p.evaluate(()=>{window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true);});
  const loc=id=>p.locator('#collection-'+id);
  const image=async (w,h,type)=>{
   const data=await p.evaluate(([w,h,type])=>{
    const c=document.createElement('canvas');c.width=w;c.height=h;
    return c.toDataURL(type).split(',')[1];
   },[w,h,type]);
   return {name:'Private-'+w+'.'+type.split('/')[1],mimeType:type,buffer:Buffer.from(data,'base64')};
  };
  const one=await image(240,300,'image/png'),two=await image(239,300,'image/jpeg'),three=await image(300,300,'image/webp');
  await loc('images-panel').locator('summary').click();
  await loc('target-width').fill('0.8');await loc('target-height').fill('1');
  const check=async files=>{await loc('images').setInputFiles(files);await loc('measure').click();};
  await check([one,two,three]);await loc('fit-preview').waitFor();
  assert.match(await loc('fit-totals').innerText(),/3 of 3. Crop or borders: 2. Below 300 PPI when filling: 1/);
  assert.match(await loc('fit-rows').innerText(),/Image 2 .*239 × 300 px.*line 3[\s\S]*width short by 1 px/);
  assert.doesNotMatch(await loc('brief-text').inputValue(),/Private|\.jpeg/);
  assert.ok(await loc('brief-continue').isEnabled());
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const [dl]=await Promise.all([p.waitForEvent('download'),loc('fit-download').click()]);
  assert.doesNotMatch(fs.readFileSync(await dl.path(),'utf8'),/Private|239|240|300,300/);
  await loc('target-unit').selectOption('cm');
  assert.ok(await loc('fit-preview').isHidden());assert.ok(await loc('brief-continue').isDisabled());
  await loc('target-width').fill('2,032');await loc('target-height').fill('2.54');await loc('measure').click();
  await loc('fit-preview').waitFor();assert.match(await loc('fit-totals').innerText(),/filling: 1/);
  await check([one,{...two,buffer:Buffer.from('bad')}]);
  await loc('brief-status').filter({hasText:'No partial report'}).waitFor();
  assert.ok(await loc('fit-download').isDisabled());assert.ok(await loc('brief-continue').isDisabled());
  await check(Array(11).fill(three));assert.match(await loc('brief-status').innerText(),/up to 10/);
  assert.equal(await p.evaluate(()=>runs),2);
  await check(Array(10).fill(one));await loc('fit-preview').waitFor();
  assert.match(await loc('fit-totals').innerText(),/10 of 10/);
  await loc('reset-images').click();assert.ok(await loc('fit-preview').isHidden());
  assert.equal(await loc('brief-text').inputValue(),'');
  assert.equal(await p.evaluate(()=>sessionStorage.getItem('kit-print-collection-brief-v1')),null);
  assert.equal(await p.evaluate(()=>runs),3);assert.deepEqual(errors,[]);
  console.log('Offline 320px: PNG/JPEG/WebP, inch/cm, 1px gap, private export, 10/11, invalid and reset passed.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
