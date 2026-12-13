'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const site='https://kit.chcbz.net',guide=site+'/collections/commerce/csv-duplicate-header-case.html#sqlite-ascii-nocase';
const tool=site+'/tools/sqlite-csv-destination-column-review/';
(async()=>{
 const b=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'},viewport:{width:320,height:600}});
  p.setDefaultTimeout(6000);
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==site||r.request().method()!=='GET'||/^\/api\/|analytics/.test(u.pathname))return r.abort();
   return r.continue();
  });
  await p.goto(guide);
  const anchor=p.locator('#sqlite-ascii-nocase');
  assert.ok(await anchor.isVisible());
  const details=p.locator('#sqlite-ascii-nocase ~ details').first();
  await details.locator('summary').click();
  assert.match(await details.innerText(),/Python lower: True\s+SQLite NOCASE: False/);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  await p.getByRole('link',{name:'Run the same header in the browser'}).click();
  assert.equal(p.url(),tool+'#worked-example');
  await p.waitForLoadState("load");await p.locator("#tool-run:enabled").waitFor();
  await p.context().setOffline(true);
  await p.click('#tool-run');
  const [file]=await Promise.all([p.waitForEvent('download'),p.click('#tool-review-csv')]);
  const rows=fs.readFileSync(await file.path(),'utf8').trim().split(/\r?\n/);
  assert.deepEqual(rows.slice(1),['1,1,,ascii_case_destination_name','2,1,1,duplicate_source_ascii_case','2,1,,exact_destination_name','3,5,,exact_destination_name','4,,,no_destination_name']);
  assert.equal(await p.getByRole('link',{name:/Compare Python lower/}).getAttribute('href'),guide.slice(site.length));
  console.log('320px: linked SQLite example, exact offline CSV positions, duplicate and unmatched heading passed.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
