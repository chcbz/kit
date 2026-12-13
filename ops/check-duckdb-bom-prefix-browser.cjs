'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
const site='https://kit.chcbz.net',id='duckdb-csv-bom-quoted-prefix-review',url=site+'/tools/'+id+'/';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const ctx=await b.newContext({viewport:{width:360,height:740},serviceWorkers:'block'});
  await ctx.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===site&&r.request().method()==='GET'&&!new URL(r.request().url()).pathname.startsWith('/api/')?r.continue():r.abort());
  const p=await ctx.newPage();p.setDefaultTimeout(7000);
  for(const [path,q] of [['/','DuckDB CSV UTF-8 BOM quoted first field ignore_errors zero rows'],['/zh/','DuckDB CSV BOM 导入 零行 引号 逗号 首字段']]){
   await p.goto(site+path);await p.locator('input[type=search]').fill(q);
   assert.equal(await p.locator('.grid [data-tool]:visible').first().getAttribute('data-tool'),'tools/'+id);
  }
  const guide=site+'/collections/commerce/spreadsheet-export-readback.html#duckdb-csv-bom';
  await p.goto(guide);
  const goToTool=async()=>{
   await p.locator('a[href="/tools/'+id+'/#input-heading"]').click();
   await p.waitForURL(url+'#input-heading');
  };
  await goToTool();
  await p.locator('#duckdb-zero-rows summary').click();
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),360);
  await p.getByRole('link',{name:'See all four import settings'}).click();
  await p.waitForURL(guide);
  assert.ok(await p.locator('#duckdb-csv-bom').isVisible());
  await goToTool();
  await p.goto(url+'#example');
  await p.reload();
  const [bom,plain]=await Promise.all(['fictional-quoted-bom.csv','fictional-quoted-no-bom.csv'].map(file=>ctx.request.get(url+file).then(r=>{assert.ok(r.ok());return r.body();})));
  assert.deepEqual(bom.subarray(0,3),Buffer.from([0xef,0xbb,0xbf]));assert.deepEqual(bom.subarray(3),plain);
  for(const [variant,file] of [['bom',bom],['plain',plain]]){
   const response=await ctx.request.get(site+'/collections/commerce/duckdb-quoted-'+variant+'.csv');
   assert.ok(response.ok());assert.deepEqual(await response.body(),file);
  }
  const open=buffer=>p.locator('#duckdb-bom-csv').setInputFiles({name:'local.csv',mimeType:'text/csv',buffer});
  const run=p.locator('#tool-run'),out=p.locator('#tool-output');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),360);
  await p.evaluate(()=>{window.realRuns=0;document.querySelector('main').addEventListener('kit:real-tool-run',()=>window.realRuns++);});
  await ctx.setOffline(true);
  await run.click();assert.match(await out.inputValue(),/Matches the reported prefix/);
  await p.getByRole('button',{name:'Load the no-BOM control'}).click();
  await run.click();assert.match(await out.inputValue(),/No UTF-8 BOM/);
  await open(bom);await run.click();assert.match(await out.inputValue(),/Matches the reported prefix/);
  await open(plain);await run.click();assert.match(await out.inputValue(),/No UTF-8 BOM/);
  assert.equal(await p.evaluate(()=>window.realRuns),0);
  await open(Buffer.concat([bom.subarray(0,3),Buffer.from('"private,",other\n1,2\n')]));await run.click();
  assert.match(await out.inputValue(),/Matches the reported prefix/);assert.doesNotMatch(await out.inputValue(),/private/);
  assert.equal(await p.evaluate(()=>window.realRuns),1);
  await open(Buffer.from([0xff,0xfe,0x1,0x2]));assert.ok(await p.locator('#tool-result').isHidden());
  console.log('DuckDB BOM live 360px: bilingual search, guide, byte-identical controls except BOM, offline privacy and fictional-run exclusion.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
