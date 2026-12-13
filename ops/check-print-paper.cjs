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
 await p.fill('#target-observed-width','2480');await p.fill('#target-observed-height','3508');
 await submit.click();
 assert.match(await p.innerText('#target-observed-result'),/short by 1 px in width/);
 await swap.click();
 assert.equal(await p.inputValue('#target-observed-width'),'2480');
 assert(await p.locator('#target-handoff').isHidden());
 assert.equal(await p.innerText('#target-result'),'');
 await p.selectOption('#target-ppi','custom');await p.fill('#target-ppi-custom','200');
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
