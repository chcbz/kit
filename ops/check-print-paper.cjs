'use strict';
const assert=require('node:assert/strict'),{chromium}=require(process.argv[2]);
const origin='https://kit.chcbz.net',base=origin+'/print-size-check/';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
 const p=await b.newPage({viewport:{width:320,height:640},serviceWorkers:'block'});
 p.setDefaultTimeout(5000);
 await p.addInitScript(()=>{
  Object.defineProperty(navigator,'doNotTrack',{value:'1'});
  window.count=0;document.addEventListener('kit:real-tool-run',()=>window.count++,true);
 });
 await p.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.origin!==origin||r.request().method()!=='GET'||u.pathname.startsWith('/api/'))return r.abort();
  if(process.argv[4]&&[base,base+'ui.js'].includes(u.origin+u.pathname))
   return r.fulfill({path:process.argv[4]+(u.pathname.endsWith('/')?'/index.html':'/ui.js')});
  return r.continue();
 });
 await p.goto(base);
 await p.getByText(/Know the print size/).press('Enter');
 await p.waitForURL(base+'#pixel-target');
 await p.context().setOffline(true);
 const size=p.locator('#paper-size'),preview=p.locator('#paper-preview'),swap=p.locator('#paper-swap');
 const submit=p.getByRole('button',{name:'Calculate pixel target',exact:true});
 const items=await size.locator('option').evaluateAll(nodes=>nodes.map(x=>x.value).filter(Boolean));
 assert.equal(items.length,12);
 for(const item of items){
  const [w,h,unit]=item.split(',');
  const toPx=n=>Math.ceil(Number(n)*3000/({in:10,mm:254,cm:25.4}[unit])).toLocaleString('en-US');
  await size.selectOption(item);
  assert((await preview.innerText()).includes(toPx(w)+' × '+toPx(h)),item);
  await swap.press('Enter');
  assert((await preview.innerText()).includes(toPx(h)+' × '+toPx(w)),item);
 }
 assert.equal(await p.evaluate(()=>window.count),0);
 await size.selectOption('210,297,mm');
 const both=p.locator('#paper-both');
 await p.locator('#paper-bleed summary').click();
 await p.waitForFunction(()=>document.querySelector("#paper-both").textContent.includes("216 × 303 mm"));
 assert.match(await both.innerText(),/2,481 × 3,508 px.*2,552 × 3,579 px/);
 await size.selectOption('420,594,mm');
 assert.match(await both.innerText(),/426 × 600 mm.*5,032 × 7,087 px/);
 await size.selectOption('8.5,11,in');
 await p.selectOption('#paper-margin','3.175');
 assert.match(await both.innerText(),/222.25 × 285.75 mm.*2,625 × 3,375 px/);
 await swap.click();
 assert.match(await both.innerText(),/3,375 × 2,625 px/);
 await p.fill('#target-width','');
 assert.doesNotMatch(await both.innerText(),/3,375/);
 await size.selectOption('210,297,mm');
 assert.equal(await p.evaluate(()=>window.count),0);
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.fill('#target-observed-width','2480');await p.fill('#target-observed-height','3508');
 await submit.click();
 assert.match(await p.innerText('#target-observed-result'),/short by 1 px in width/);
 await p.selectOption('#paper-margin','3');
 assert.match(await both.innerText(),/2,552 × 3,579 px/);
 assert.match(await p.innerText('#target-observed-result'),/short by 1 px in width/);
 await swap.click();
 assert.equal(await p.inputValue('#target-observed-width'),'2480');
 assert(await p.locator('#target-handoff').isHidden());
 assert.equal(await p.innerText('#target-result'),'');
 await p.selectOption('#target-ppi','custom');await p.fill('#target-ppi-custom','200');
 assert.match(await both.innerText(),/2,386 × 1,701 px/);
 assert.match(await preview.innerText(),/2,339 × 1,654/);
 await p.fill('#target-ppi-custom','12');assert.doesNotMatch(await preview.innerText(),/2,339/);
 await p.fill('#target-width','310');assert.equal(await preview.innerText(),'');
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.context().setOffline(false);await p.goto(base+'?example=pixel-minimum#pixel-target');
 await size.selectOption('8,10,in');await submit.click();
 assert.equal(await p.evaluate(()=>window.count),0);
 assert(await p.locator('#target-sample').isVisible());
 console.log('PASS 12 sizes × 2 orientations, A4 shortfall, custom PPI, stale report, sample exclusion at 320px');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
