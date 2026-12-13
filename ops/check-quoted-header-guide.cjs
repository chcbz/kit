const {chromium}=require(process.argv[2]),assert=require('node:assert/strict');
const origin='https://kit.chcbz.net',relay='https://metrics.chcbz.net',guide='/collections/commerce/csv-blank-records-pandas.html',anchor='#quoted-header-separator',tool='/tools/csv-logical-record-width-review/';
(async()=>{
const b=await chromium.launch({executablePath:process.argv[3]})
try{
 const ctx=await b.newContext({viewport:{width:320,height:640},serviceWorkers:'block'});
 const p=await ctx.newPage();p.setDefaultTimeout(5500);
 await ctx.route('**/*',r=>{
 const u=new URL(r.request().url());
 if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')return r.fulfill({contentType:'application/javascript',body:'/* intercepted */'});
 if(![origin,relay].includes(u.origin)||r.request().method()!=='GET'||u.pathname.startsWith('/api/'))return r.abort();
 return r.continue()})
 for(const dir of ['/','/zh/','/collections/commerce/','/zh/collections/commerce/']){
 await p.goto(origin+dir)
 const q=p.getByRole('searchbox');await q.waitFor();await ctx.setOffline(true);
 const link=p.locator('#related-worked-guides a[href="'+guide+anchor+'"]:visible')
 for(const phrase of ['CSV quoted multiline header semicolon','CSV preview separator in quoted notes','CSV 表头里的分号和引号','CSV跨行字段选错分隔符']){
  await q.fill(phrase);assert.equal(await link.count(),1,phrase)
  assert.equal(await p.locator('[data-tool]:visible h3 a').first().getAttribute('href'),tool)
 }
 for(const value of ['CSV missing last field','semicolon in quotes','CSV header delimiter','CSV quoted header','https://example.org/csv-quoted-header-delimiter']){
  await q.fill(value);assert.equal(await link.count(),0,value)
 }
 await ctx.setOffline(false)
 }
 console.log('16 searches, 20 negatives offline')
 const frame=async()=>{
 const f=await (await p.locator('iframe.kit-analytics-frame').elementHandle()).contentFrame()
 await f.waitForFunction(()=>window.dataLayer?.some(e=>e[0]==='event'),null,{polling:60})
 return f}
 const events=f=>f.evaluate(()=>window.dataLayer.filter(e=>e[0]==='event').map(e=>[e[1],e[2].page_location,e[2].kit_entry||'']))
 await p.goto(origin+guide+anchor)
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320)
 assert.deepEqual(await events(await frame()),[['page_view',origin+guide,'']])
 await p.locator('a[href$="#quoted-delimiter"]').click()
 await p.waitForURL(origin+tool+'?via=kit-csv-guide#quoted-delimiter')
 const f=await frame()
 await ctx.setOffline(true)
 await p.click('[data-kit-demo=quotedHeading]')
 await p.waitForTimeout(180)
 const view=['page_view',origin+tool,'kit_csv_guide']
 assert.deepEqual(await events(f),[view])
 await p.fill('#f-data','a,b,c\n1,2,3\n4,5,6');await p.click('#tool-run')
 await f.waitForFunction(()=>window.dataLayer.some(e=>e[1]==='kit_tool_run'),null,{polling:60})
 assert.deepEqual(await events(f),[view,['kit_tool_run',origin+tool,'kit_csv_guide']])
 console.log('Guide to tool event path verified with interception')
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
