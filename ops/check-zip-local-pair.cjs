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
 await pair.locator('#zip-finding-row').selectOption({index:1});assert.match(await pair.innerText(),/U\+0053 vs U\+0073/);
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
 const paths=Array.from({length:165},(_,i)=>'private-'+i+'/NUL.txt').join('\n');
 await enter('entries',paths);await run();
 const preview=await p.inputValue('#tool-output');
 assert.match(preview,/First 80 shown/);
 assert.doesNotMatch(preview,/archive line 81|private-/);
 await pair.locator('summary').click();await pair.locator('mark').waitFor();
 const jump=pair.locator('#zip-finding-number');
 for(const n of [81,165,80,1]){
   await jump.fill(String(n));await jump.press('Enter');
   assert.equal(await pair.locator('bdi').textContent(),'private-'+(n-1)+'/NUL.txt');
   assert.equal(await pair.locator('mark').textContent(),'NUL.txt');
   assert.ok(await pair.locator('#zip-finding-row option').count()<=80);
 }
 await jump.fill('166');await pair.getByText('Show finding',{exact:true}).click();
 assert.equal(await pair.locator('bdi').textContent(),'private-0/NUL.txt');
 await jump.fill('82');await pair.getByText('Show finding',{exact:true}).click();
 await pair.locator('#zip-finding-row').selectOption({index:2});
 assert.equal(await pair.locator('bdi').textContent(),'private-82/NUL.txt');
 assert.equal(await jump.inputValue(),'83');
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 await pair.locator('summary').click();await pair.locator('bdi').waitFor({state:'detached'});
 assert.doesNotMatch(await pair.textContent(),/private-/);
 await enter('entries','ok.csv');await run();assert(await pair.isHidden());
 console.log('passed: ZIP finding 81, last, bounds, paging, privacy and reset');
 const mixed=Array.from({length:166},(_,i)=>'hidden-'+i+'/'+(i%2?'NUL.txt':'bad?.txt')).join('\n');
 await enter('entries',mixed);await run();await pair.locator('summary').click();
 const type=pair.locator('#zip-finding-type'),row=pair.locator('#zip-finding-row');
 await type.selectOption({index:2});
 assert.equal(await jump.inputValue(),'2');
 assert.equal(await row.locator('option').count(),80);
 assert.doesNotMatch(await type.textContent(),/hidden-/);
 await row.selectOption({index:79});
 assert.equal(await jump.inputValue(),'160');
 await pair.getByText('Next match',{exact:true}).click();
 assert.equal(await jump.inputValue(),'162');
 assert.equal(await row.locator('option').count(),3);
 assert.equal(await pair.locator('bdi').textContent(),'hidden-161/NUL.txt');
 await pair.getByText('Previous match',{exact:true}).click();
 assert.equal(await jump.inputValue(),'160');
 await jump.fill('165');await jump.press('Enter');
 assert.equal(await type.evaluate(el=>el.selectedIndex),0);
 assert.equal(await pair.locator('bdi').textContent(),'hidden-164/bad?.txt');
 await type.selectOption({index:1});
 const [csv]=await Promise.all([p.waitForEvent('download'),p.click('#tool-review-csv')]);
 const content=fs.readFileSync(await csv.path(),'utf8');
 assert.doesNotMatch(content,/hidden-/);
 assert.equal(content.trim().split('\n').length,167);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 await enter('entries','ok.csv');await run();assert(await pair.isHidden());
 assert.equal(await type.locator('option').count(),0);
 console.log('passed: mixed types, filtered paging, jump, complete CSV, reset');
 const dir=fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'zip-local-'));
 try{
  fs.mkdirSync(dir+'/orders');
  fs.writeFileSync(dir+'/orders/Day.csv','secret bytes');
  fs.writeFileSync(dir+'/one.txt','');
  await enter('entries','orders/day.csv');
  await enter('target','');
  const folder=p.locator('#zip-local-folder');
  await folder.setInputFiles(dir);
  await p.waitForFunction(()=>document.querySelector('#f-target').value.includes('Day.csv'));
  assert.equal(await p.inputValue('#f-target'),'one.txt\norders/Day.csv');
  assert.equal(await folder.evaluate(el=>el.files.length),0);
  await run();
  const result=await p.inputValue('#tool-output');
  assert.match(result,/differently spelled file/);
  assert.doesNotMatch(result,/Day.csv|one.txt|secret bytes|zip-local-/);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  for(const paths of [['root/a\nb'],['one/a','two/b'],Array(2001).fill('root/a'),['root/'+'a'.repeat(140001)]]){
    await folder.evaluate((el,paths)=>{
      Object.defineProperty(el,'files',{configurable:true,value:paths.map(webkitRelativePath=>({webkitRelativePath}))});
      el.dispatchEvent(new Event('change',{bubbles:true}));
      delete el.files;
    },paths);
    assert.match(await p.textContent('#zip-folder-status'),/Previous destination kept/);
    assert.equal(await p.inputValue('#f-target'),'one.txt\norders/Day.csv');
  }
  await enter('target','');
  assert.equal(await p.textContent('#zip-folder-status'),'');
  console.log('passed: real destination directory, path-only report, size limits, invalid input, reset');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
