const assert=require('node:assert/strict'),fs=require('fs');
(async()=>{
const site='https://kit.chcbz.net';
const b=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
try{
 const p=await b.newPage({viewport:{width:320,height:700},serviceWorkers:'block'});p.setDefaultTimeout(5000);
 await p.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.origin!==site||u.pathname.includes('analytics')||u.pathname.includes('/api/'))return r.abort();
  const file='public'+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
  return r.fulfill({path:file});
 });
 await p.goto(site+'/tools/zip-delivery-case-collision-review/');
 await p.waitForSelector('#tool-run:enabled');await p.context().setOffline(true);
 const pair=p.locator('#zip-local-pair'),run=()=>p.click('#tool-run');
 const enter=async(key,value)=>{const field=p.locator('#f-'+key);await field.evaluate(el=>el.closest('details').open=true);await field.fill(value)};
 const one='😀café.csv',two='😀cafe\u0301.csv';
 await enter('entries',one+'\n\n'+two);await run();
 assert.equal(await pair.locator('bdi').count(),0);
 await pair.locator('summary').click();
 await pair.locator('mark').first().waitFor();
 assert.match(await pair.innerText(),/position 5: U\+0065 vs U\+00E9/);
 assert.deepEqual(await pair.locator('bdi').allTextContents(),[two,one]);
 await pair.locator('summary').click();await pair.locator('bdi').first().waitFor({state:'detached'});
 await enter('entries','Secret.txt');await enter('target','Secret.txt\nsecret.txt');await run();
 await pair.locator('summary').click();await pair.getByText('Identical path spelling.').waitFor();
 await pair.locator('select').selectOption({index:1});assert.match(await pair.innerText(),/U\+0053 vs U\+0073/);
 assert.doesNotMatch(await p.inputValue('#tool-output'),/Secret/i);
 const [d]=await Promise.all([p.waitForEvent('download'),p.click('#tool-review-csv')]);assert.doesNotMatch(fs.readFileSync(await d.path(),'utf8'),/Secret/i);
 await enter('target','');await enter('expectedPaths','SECRET.TXT');await run();await pair.locator('summary').click();
 await pair.getByText('expected 1:',{exact:false}).last().waitFor();
 assert.deepEqual(await pair.locator('bdi').allTextContents(),['SECRET.TXT','Secret.txt']);
 await enter('expectedPaths','');assert.equal(await pair.locator('bdi').count(),0);
 await run();assert(await pair.isHidden());
 const text='<b>'+ 'z'.repeat(940)+'.csv';await enter('entries',text+'\n'+text.toUpperCase());await run();await pair.locator('summary').click();await pair.locator('mark').first().waitFor();
 assert.equal(await pair.locator('b').count(),0);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 console.log('passed: Unicode, exact, case, destination, checklist, clear, long text, CSV');
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
