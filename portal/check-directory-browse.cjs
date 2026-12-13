'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]);
const origin='https://kit.chcbz.net', viewport={width:360,height:780};
async function prepare(context,blocked){
 await context.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{get:()=>'1'}));
 await context.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.origin===origin&&!url.pathname.startsWith('/api/')&&route.request().method()==='GET')return route.continue();
  blocked.push(url.pathname);return route.abort();
 });
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3],timeout:10000});
 try{
  const blocked=[],context=await browser.newContext({viewport}),page=await context.newPage();
  page.setDefaultTimeout(5000);
  await prepare(context,blocked);
  await context.addInitScript(()=>{
   const original=Object.getOwnPropertyDescriptor(HTMLAnchorElement.prototype,'pathname');
   window.kitToolPathReads=0;
   Object.defineProperty(HTMLAnchorElement.prototype,'pathname',{...original,get(){
    if(this.classList.contains('go'))window.kitToolPathReads++;
    return original.get.call(this);
   }});
  });
  const q=page.getByRole('searchbox'),rendered=page.locator('.grid [data-tool]:visible');
  const allCards=page.locator('.grid [data-tool]'), count=page.locator('#directory-count');
  const more=page.locator('#directory-more'),showAll=page.locator('#directory-all'),pager=page.locator('#directory-pager');
  let total=0;
  for(const [path,language] of [['/','en'],['/zh/','zh'],['/collections/print/','en'],['/zh/collections/print/','zh']]){
   await page.goto(origin+path);
   await more.waitFor();
   const slugs=await allCards.evaluateAll(cards=>cards.map(card=>card.dataset.tool));
   const pathReads=()=>page.evaluate(()=>window.kitToolPathReads);
   const lastTool=allCards.last().locator('h3 a.go'),toolUrl=await lastTool.getAttribute('href');
   assert.equal(await pathReads(),0,'initial browsing does not resolve tool URLs');
   await q.fill(await lastTool.textContent());
   assert.equal(await pathReads(),0,'name search does not resolve tool URLs');
   await q.fill(origin+toolUrl+'?example=1#sample');
   assert.equal(await rendered.first().locator('h3 a.go').getAttribute('href'),toolUrl);
   assert.equal(await pathReads(),slugs.length,'first URL search resolves each link at most once');
   await q.fill(toolUrl);
   assert.equal(await rendered.first().locator('h3 a.go').getAttribute('href'),toolUrl);
   assert.equal(await pathReads(),slugs.length,'later URL searches reuse cached paths');
   // Reset after an exact URL hit must not detach every other tool.
   const resetLast=await page.evaluate(()=>{
    const grid=document.querySelector('#tools .grid'),field=document.querySelector('input[type=search]');
    const watch=new MutationObserver(()=>{});
    watch.observe(grid,{childList:true});
    const reset=()=>{
     watch.takeRecords();
     field.value='';field.dispatchEvent(new Event('input'));
     return watch.takeRecords().reduce((n,record)=>n+record.removedNodes.length,0);
    };
    reset();
    field.value=grid.lastElementChild.querySelector('h3 a').pathname;
    field.dispatchEvent(new Event('input'));
    const moves=reset();
    watch.disconnect();
    return moves;
   });
   console.log(path,'single-hit reset moves:',resetLast,'of',slugs.length);
   assert.equal(resetLast,1);
   assert.deepEqual(await allCards.evaluateAll(cards=>cards.map(card=>card.dataset.tool)),slugs);
   await q.fill('pdf');
   await q.fill('csv');
   await q.fill('srt');
   await q.clear();
   assert.deepEqual(await allCards.evaluateAll(cards=>cards.map(card=>card.dataset.tool)),slugs);
   assert.equal(await allCards.evaluateAll(cards=>cards.every(card=>{
    const tool=card.querySelector('h3 a.go'),links=[...card.querySelectorAll('a[href]')];
    const example=card.querySelector('a.try-example');
    return tool?.textContent.trim()&&links.length===(example?2:1)
     &&links[0]===tool&&(!example||(example.hash&&example.pathname===tool.pathname));
   })),true,'each card has one named tool link and at most one separate example');
   if(path==='/'||path==='/zh/'){
    total=slugs.length;
    const groups=await rendered.evaluateAll(cards=>cards.map(card=>card.dataset.category));
    for(const group of ['route','print','caption'])assert.equal(groups.filter(item=>item===group).length,8);
   }
   assert.equal(await rendered.count(),24);
   assert.equal(await count.textContent(),language==='en'?'Showing 24 of '+slugs.length+' tools':'显示 24 / '+slugs.length+' 个工具');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.equal(await pager.evaluate(el=>el.nextElementSibling.id),'status');
   await more.focus();
   await page.keyboard.press('Enter');
   assert.equal(await rendered.count(),48);
   assert.deepEqual(await rendered.evaluateAll(cards=>cards.map(card=>card.dataset.tool)),slugs.slice(0,48));
   const activeSlug=()=>page.evaluate(()=>document.activeElement.closest('[data-tool]')?.dataset.tool);
   assert.equal(await activeSlug(),slugs[24]);
   await showAll.click();
   assert.equal(await rendered.count(),slugs.length);
   assert.equal(await pager.isHidden(),true);
   assert.equal(await activeSlug(),slugs[48]);
   const last=allCards.last(),name=await last.locator('h3').textContent();
   await q.fill(name);
   assert.equal(await rendered.first().getAttribute('data-tool'),slugs.at(-1));
   assert.equal(new URL(page.url()).search,'');
   await q.fill('');
   assert.equal(await rendered.count(),24);
   assert.deepEqual(await rendered.evaluateAll(cards=>cards.map(card=>card.dataset.tool)),slugs.slice(0,24));
  }
  await page.goto(origin+'/#commerce-tools');
  await q.fill('csv');
  const original=await count.textContent();
  const broad=page.locator('#search-everywhere');
  await broad.click();
  const global=await count.textContent();
  assert.ok(Number(global.match(/of (\d+)/)[1])>Number(original.match(/of (\d+)/)[1]));
  assert.equal(await q.inputValue(),'csv');
  assert.equal(new URL(page.url()).hash,'#tools');
  assert.equal(new URL(page.url()).search,'');
  const noJS=await browser.newContext({viewport,javaScriptEnabled:false});
  await prepare(noJS,blocked);
  const bare=await noJS.newPage();
  await bare.goto(origin+'/');
  assert.equal(await bare.locator('.grid [data-tool]:visible').count(),total);
  assert.equal(await bare.locator('#directory-pager').isHidden(),true);
  const lastLink=bare.locator('.grid [data-tool] h3 a').last();
  assert.ok(await lastLink.getAttribute('href'));
  await lastLink.scrollIntoViewIfNeeded();
  await lastLink.focus();
  assert.equal(await lastLink.evaluate(link=>{
   if(document.activeElement!==link)return false;
   const {top,bottom,height}=link.getBoundingClientRect();
   return height>0&&bottom>0&&top<innerHeight;
  }),true,'the final offscreen card remains rendered and focusable after scrolling without scripts');
  const firstCard=bare.locator('.grid [data-tool]').first(), primary=firstCard.locator('h3 a.go');
  await primary.focus();
  const expectedNext=firstCard.locator('.try-example');
  if(await expectedNext.count()){
   await bare.keyboard.press('Tab');
   assert.equal(await expectedNext.evaluate(node=>node===document.activeElement),true);
  }
  const destination=await primary.getAttribute('href');
  await primary.click();
  await bare.waitForURL(origin+destination);
  assert.deepEqual(blocked,[]);
  console.log('360px EN/ZH browse: 24 → 48 → full '+total+' on home, focus handoff, complete local search, category reset and no-JS navigation verified.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
