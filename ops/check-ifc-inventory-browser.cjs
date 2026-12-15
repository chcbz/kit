'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
const {chromium}=require(process.argv[2]||'playwright');
const base='https://kit.chcbz.net',guide='/collections/print/ifc-revision-id-handoff.html',
      tool='/tools/ifc-revision-globalid-inventory-review/';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:360,height:720},acceptDownloads:true}),blocked=[];
  await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  await p.route('**/*',r=>{
   const q=r.request(),u=new URL(q.url());
   if(q.method()==='GET'&&u.origin===base&&!u.pathname.startsWith('/api/'))return r.continue();
   blocked.push(u.origin+u.pathname);return r.abort();
  });
  for(const [path,term] of [['/','IFC revision GlobalId inventory'],['/zh/','IFC 修订构件 GlobalId 清单核对']]){
   await p.goto(base+path);
   await p.getByRole('searchbox').fill(term);
   assert.equal(await p.locator('.grid [data-tool]:visible h3 a').first().getAttribute('href'),tool);
  }
  await p.goto(base+guide);
  await p.getByRole('link',{name:'Run the inventory comparison locally'}).click();
  await p.waitForURL(base+tool+'#example');
  const sample=await Promise.all(['before','after','findings'].map(async name=>{
   const r=await p.request.get(base+'/collections/print/ifc-id-'+name+'.csv');
   assert.ok(r.ok());return r.body();
  }));
  await p.locator('main[data-ga4]').evaluate(el=>{window.runs=0;el.addEventListener('kit:real-tool-run',()=>window.runs++);});
  await p.context().setOffline(true);
  const status=p.locator('#tool-status'),out=p.locator('#tool-output'),run=p.locator('#tool-run');
  const load=async(side,buffer)=>{
   await p.locator('#ifc-'+side+'-file:enabled').setInputFiles({name:'private-'+side+'.csv',mimeType:'text/csv',buffer});
   await status.filter({hasText:'CSV loaded locally'}).waitFor();
  };
  const report=p.getByRole('button',{name:'Download IFC inventory findings CSV'});
  const download=async()=>{
   const [d]=await Promise.all([p.waitForEvent('download'),report.click()]);
   return fs.readFile(await d.path(),'utf8');
  };
  await run.click();
  assert.match(await out.inputValue(),/Stable ID pairs: 1\. Findings: 5\./);
  await load('before',sample[0]);await load('after',sample[1]);await run.click();
  assert.equal(await download(),sample[2].toString().replace(/\r?\n/g,'\r\n'));
  assert.equal(await p.evaluate(()=>window.runs),0);
  await load('before',Buffer.from(sample[0].toString().replaceAll('A,IfcWall','PRIVATE_AUTHORING_KEY,IfcWall')));
  await run.click();assert.ok(await report.isHidden());
  await load('after',Buffer.from(sample[1].toString().replaceAll('A,IfcWall','PRIVATE_AUTHORING_KEY,IfcWall')));
  await run.click();
  assert.match(await out.inputValue(),/Stable ID pairs: 1\. Findings: 5\./);
  assert.doesNotMatch(await download(),/PRIVATE_|0000000|IfcWall|private-before/);
  assert.equal(await p.evaluate(()=>window.runs),1);
  await p.locator('#ifc-after-file').setInputFiles({name:'private.csv',mimeType:'text/csv',
    buffer:Buffer.from(sample[1].toString().replace(/0{21}1/,'12345678-1234-1234-1234-123456789abc'))});
  await status.filter({hasText:'looks like a UUID'}).waitFor();
  assert.doesNotMatch(await status.innerText(),/12345678|private.csv/);
  assert.ok(await report.isHidden());assert.equal(await out.inputValue(),'');
  await p.locator('#ifc-after-file').setInputFiles({name:'bad.csv',buffer:Buffer.from('bad,head'),mimeType:'text/csv'});
  await status.filter({hasText:'exact headings'}).waitFor();
  assert.ok(await report.isHidden());assert.equal(await out.inputValue(),'');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),360);
  assert.deepEqual(blocked,[]);
  console.log('Live 360px bilingual search, offline fixtures and real pair, exact redacted CSV, sample exclusion, mixed-pair and invalid-file guards.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
