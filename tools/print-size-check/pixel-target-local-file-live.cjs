'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
const site='https://kit.chcbz.net',root=site+'/print-size-check/';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const ctx=await browser.newContext({viewport:{width:360,height:760}});
  await ctx.route('**/*',r=>{
   const u=new URL(r.request().url());
   return r.request().method()==='GET'&&u.origin===site&&!u.pathname.startsWith('/api/')?r.continue():r.abort();
  });
  const p=await ctx.newPage();
  await p.goto(root+'metric-frame-guide.html#nearest-vs-minimum');
  await p.getByRole('link',{name:'the strict pixel minimum check'}).click();
  assert.equal(p.url(),root+'#pixel-target');
  const raster=async (width,height,mime='image/png')=>Buffer.from(await p.evaluate(([w,h,type])=>{
   const c=document.createElement('canvas');c.width=w;c.height=h;
   const data=c.toDataURL(type);
   if(!data.startsWith('data:'+type+';'))throw Error('Fixture encoder unsupported: '+type);
   return data.split(',')[1];
  },[width,height,mime]),'base64');
  const files=await Promise.all([raster(2362,3543),raster(2364,3544),raster(42,51,'image/jpeg'),raster(68,74,'image/webp')]);
  await p.evaluate(()=>{
   window.targetUsage=0;
   document.querySelector('main').addEventListener('kit:real-tool-run',()=>window.targetUsage++);
  });
  await ctx.setOffline(true);
  const picker=p.getByLabel('Read dimensions from a local export');
  const result=p.locator('#target-observed-result'),status=p.locator('#target-local-status');
  const w=p.locator('#target-observed-width'),h=p.locator('#target-observed-height');
  const run=p.getByRole('button',{name:'Calculate pixel target'});
  const read=async(buffer,mimeType='image/png',name='private-name.png')=>{
   await picker.setInputFiles({name,mimeType,buffer});
   await status.getByText('Dimensions read as displayed by this browser.',{exact:false}).waitFor({timeout:5000});
  };
  await p.locator('#target-width').fill('21');await p.locator('#target-height').fill('30');
  await p.evaluate(()=>{
   const NativeImage=window.Image;
   window.Image=class extends NativeImage{
    set src(value){window.releasePixelImage=()=>{window.Image=NativeImage;super.src=value;};}
   };
  });
  await picker.setInputFiles({name:'private-name.png',mimeType:'image/png',buffer:files[0]});
  await status.getByText('Reading dimensions locally…').waitFor();
  await run.click();
  assert.equal(await p.locator('#target-result').textContent(),'');
  assert.equal(await p.locator('#target-handoff').isVisible(),false);
  assert.equal(await p.evaluate(()=>window.targetUsage),0);
  await p.evaluate(()=>window.releasePixelImage());
  await status.getByText('Dimensions read as displayed by this browser.',{exact:false}).waitFor();
  assert.equal(await w.inputValue(),'2362');assert.equal(await h.inputValue(),'3543');
  await p.locator('#target-width').fill('20');
  await run.click();assert.match(await result.innerText(),/short by 1 px in width and 1 px in height/);
  assert.equal(await p.evaluate(()=>window.targetUsage),0);
  const density=p.locator('#target-density-result');
  assert.match(await density.innerText(),/299\.97 PPI across width; 299\.97 PPI across height/);
  await read(files[1]);assert.equal(await result.isVisible(),false);
  await run.click();assert.match(await result.innerText(),/meets both pixel minimums/);
  await h.fill('3543');assert.equal(await result.isVisible(),false);assert.equal(await status.textContent(),'');
  await run.click();assert.match(await result.innerText(),/short by 1 px in height/);
  await picker.setInputFiles({name:'unreadable.png',mimeType:'image/png',buffer:Buffer.from('not a PNG')});
  await p.waitForFunction(()=>document.querySelector('#target-local-status').textContent.includes('Could not read'));
  assert.equal(await result.isVisible(),false);
  assert.equal(await density.isVisible(),false);
  assert.equal(await w.inputValue(),'');assert.equal(await h.inputValue(),'');
  await run.click();assert.match(await p.locator('#target-result').innerText(),/needs at least 2,363 × 3,544 px/);
  assert.equal(await result.isVisible(),false);
  await read(files[2],'image/jpeg','private-name.jpg');
  assert.equal(await w.inputValue(),'42');assert.equal(await h.inputValue(),'51');
  await read(files[3],'image/webp','private-name.webp');
  assert.equal(await w.inputValue(),'68');assert.equal(await h.inputValue(),'74');
  assert.equal(await p.locator('#result').isVisible(),false);
  assert.equal(await p.locator('#file').evaluate(el=>el.files.length),0);
  // Only the two completed comparisons with non-fixture dimensions signal usage.
  // This counter is local to the test; the request router never allows an analytics collector.
  assert.equal(await p.evaluate(()=>window.targetUsage),2);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),360);
  assert.doesNotMatch(await p.locator('#pixel-target').innerText(),/private-name|unreadable\.png/);
  console.log('Live print pixel target: 360px guide click, no report or run during pending decode, offline PNG/JPEG/WebP, per-axis minimum, invalid image reset and planning fallback.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
