'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
const {chromium}=require(process.argv[2]);
const root='https://kit.chcbz.net', slug='tools/csv-negative-apostrophe-roundtrip-review';
const header='before_record,before_start_line,before_end_line,after_record,after_start_line,after_end_line,issue\r\n';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:360,height:640},acceptDownloads:true});
  await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  const blocked=[];
  await p.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());
   if(u.origin===root&&req.method()==='GET'&&!u.pathname.startsWith('/api/'))return r.continue();
   blocked.push(u.origin+u.pathname);return r.abort();
  });
  for(const [path,q] of [['/collections/commerce/','CSV negative numbers exported as text with leading apostrophe'],['/zh/collections/commerce/','CSV 导出负数变文本 前导撇号 核对']]){
   assert.equal((await p.goto(root+path)).status(),200);
   await p.getByRole('searchbox').fill(q);
   await p.locator('.grid [data-tool="'+slug+'"]').waitFor();
  }
  await p.goto(root+'/collections/commerce/spreadsheet-export-readback.html#new-negative-apostrophe');
  const get=async name=>{
   const [f]=await Promise.all([p.waitForEvent('download'),p.locator('section[aria-labelledby="new-negative-apostrophe"]').getByRole('link',{name,exact:true}).click()]);
   return fs.readFile(await f.path());
  };
  const before=await get('original'),after=await get('affected re-export'),fixed=await get('repaired re-export');
  await p.locator('a[href="/'+slug+'/?via=kit-csv-guide#example"]').click();
  await p.waitForURL(root+'/'+slug+'/?via=kit-csv-guide#example');
  await p.locator('#negative-before:enabled').waitFor();
  await p.locator('main').evaluate(main=>{window.realRuns=0;main.addEventListener('kit:real-tool-run',()=>window.realRuns++);});
  await p.context().setOffline(true);
  const load=async(side,value)=>{
   await p.locator('#negative-'+side).setInputFiles({name:'private.csv',mimeType:'text/csv',buffer:Buffer.from(value)});
   await p.getByText(/CSV loaded locally/).waitFor();
  };
  const btn=p.locator('#tool-review-csv'),out=p.locator('#tool-output');
  const run=async()=>{await p.locator('#tool-run').click();return out.inputValue();};
  const save=async rows=>{
   const [f]=await Promise.all([p.waitForEvent('download'),btn.click()]);
   assert.equal(await fs.readFile(await f.path(),'utf8'),header+rows);
  };
  await load('before',before);await load('after',after);
  assert.match(await run(),/apostrophes: 1/);
  await save('2,2,3,3,3,3,prefix_added\r\n');
  await load('after',fixed);
  assert.match(await run(),/apostrophes: 0/);
  await save('');
  assert.equal(await p.evaluate(()=>window.realRuns),0);
  await p.locator('#f-delimiter').selectOption('semicolon');await p.locator('#f-numberStyle').selectOption('comma');
  await load('before','row_key;amount\nprivate-key;-54,10');
  await load('after',"row_key;amount\nprivate-key;'-54,11");
  assert.match(await run(),/negative spelling also changed/);
  assert.doesNotMatch(await out.inputValue(),/private-key|54,1/);
  await save('2,2,2,2,2,2,prefix_added_spelling_changed\r\n');
  await load('after','row_key;amount\nprivate-key;"broken');
  await run();
  assert.ok(await btn.isHidden());
  assert.equal(await p.evaluate(()=>window.realRuns),1);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),360);
  assert.deepEqual(blocked,[]);
  console.log('Live bilingual discovery, offline original/affected/repaired CSVs, comma decimals, private position-only download, and malformed-input invalidation.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
