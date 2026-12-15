'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
require('../tools/bulk/free-pdf-package-handoff.js');
const t=globalThis.KitPack.find(x=>x.id==='pdfimages-effective-ppi-review'),fixture=t.fields[0][2],control=t.ppiQr600;
const run=(list,target='600')=>t.run({list,target});
const head=fixture.split('\n').slice(0,2).join('\n');
const row=(num,type,x,y,object='8 0')=>' 1 '+num+' '+type+' 200 300 rgb 3 8 image no '+object+' '+x+' '+y+' 1K 0.4%';
assert.match(run(fixture),/500 × 500 PPI; both/);
assert.match(run(control),/rounded|confirm unrounded/);
assert.match(run(fixture,'499'),/above 499 PPI on both displayed axes: 1; review: 0/);
const mix=[head,row(0,'image',500,900,'[inline]'),row(1,'smask',1,1),row(2,'image',900,500,'[none]'),row(3,'image','inf',0)].join('\n');
assert.match(run(mix),/review: 3; masks \/ stencils skipped: 1[\s\S]*horizontal axis[\s\S]*vertical axis[\s\S]*unknown × unknown/);
assert.match(run(head),/No ordinary raster rows/);
assert.match(run(fixture),/10 × 10 in \(254 × 254 mm\)/);
assert.match(run(control),/10 × 10 in \(254 × 254 mm\)/);
assert.match(run(mix),/0\.333 × 0\.5 in \(8\.466 × 12\.7 mm\)/);
assert.equal(run(mix).match(/Full raster limits/g).length,3);
assert.match(run(head+'\n'+row(0,'image',1,1).replace('200 300','1 1'),'9600'),/<0\.001 × <0\.001 in \(0\.002 × 0\.002 mm\)/);
assert.throws(()=>run(fixture,'0'),/Minimum PPI/);
assert.throws(()=>run(head+'\nnot a listing'),/line 3/);
assert.throws(()=>run([head,row(0,'image',1,1),row(0,'image',1,1)].join('\n')),/line 4/);
assert.equal(t.reviewCsv({list:mix,target:'600'}),'physical_page,poppler_image_number,issue_code\r\n1,0,below_x\r\n1,2,below_y\r\n1,3,unknown_resolution\r\n');
assert.match(run(t.ppiReuse),/Page 2, image 1: 500 × 500[\s\S]*Same image object above target: page 1, image 0 \(750 × 750 PPI\)/);
assert.equal(t.isFictionalRun({list:t.ppiReuse}),true);
assert.equal(t.reviewCsv({list:t.ppiReuse,target:'600'}),'physical_page,poppler_image_number,issue_code\r\n2,1,below_both\r\n');
const pair=(first='8 0',second='8 0',type='image',low=500)=>run([head,row(0,'image',low,800,first),row(1,type,800,800,second)].join('\n'));
assert.match(pair(),/Same image object above target: page 1, image 1/);
for(const args of [['8 0','8 1'],['8 0','9 0'],['[inline]','[inline]'],['[none]','[none]'],['0 0','0 0'],['8 0','8 0','smask'],['8 0','8 0','image',600],['8 0','8 0','image',0]])
  assert.doesNotMatch(pair(...args),/Same image object/);
if(!process.argv[2]){console.log('Poppler PPI listing unit checks passed.');process.exit(0);}
const {chromium}=require(process.argv[2]),site='https://kit.chcbz.net',relay='https://metrics.chcbz.net';
const url=site+'/tools/pdfimages-effective-ppi-review/';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const ctx=await browser.newContext({viewport:{width:360,height:680},acceptDownloads:true}),p=await ctx.newPage();
  p.setDefaultTimeout(8000);
  await ctx.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(r.request().method()==='GET'&&(u.origin===site&&!u.pathname.startsWith('/api/')||u.origin===relay))return r.continue();
   if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')return r.fulfill({body:'/* intercepted */',contentType:'application/javascript'});
   return r.abort();
  });
  await p.goto(site+'/print-size-check/#pixel-target');
  await p.getByRole('link',{name:'Check reported effective PPI by page after export'}).click();
  assert.equal(p.url(),url+'#example');
  const frame=p.frames().find(f=>f.url().startsWith(relay))??await p.waitForEvent('framenavigated',{predicate:f=>f.url().startsWith(relay)});
  const poll={polling:50};
  await frame.waitForFunction(()=>window.dataLayer?.some(e=>e[1]==='page_view'),null,poll);
  const files=await Promise.all(['qr-export-12in-list.txt','qr-export-10in-list.txt'].map(async(name,i)=>{
   const r=await ctx.request.get(url+name);assert.ok(r.ok());const buffer=await r.body();
   assert.equal(buffer.toString(),[fixture,control][i]);
   return {name,mimeType:'text/plain',buffer};
  }));
  const picker=p.locator('#pdfimages-list-file:enabled'),out=p.locator('#tool-output'),btn=p.locator('#tool-run:enabled');
  await picker.waitFor();await ctx.setOffline(true);
  for(const [i,file] of files.entries()){
   await picker.setInputFiles(file);
   await p.waitForFunction(s=>document.querySelector('#f-list').value===s,file.buffer.toString());
   await btn.click();assert.match(await out.inputValue(),i?/600 × 600 PPI; .*unrounded/:/500 × 500 PPI; both displayed/);
   assert.match(await out.inputValue(),/Full raster limits at 600 PPI: 10 × 10 in/);
   if(!i){
    const [dl]=await Promise.all([p.waitForEvent('download'),p.locator('#tool-review-csv').click()]);
    assert.equal(await fs.readFile(await dl.path(),'utf8'),'physical_page,poppler_image_number,issue_code\r\n1,0,below_both\r\n');
   }
  }
  const events=()=>frame.evaluate(()=>window.dataLayer.filter(e=>e[0]==='event').map(e=>e[1]));
  assert.deepEqual(await events(),['page_view']);
  await ctx.setOffline(false);
  await p.locator('#f-list').fill(mix);await btn.click();
  await frame.waitForFunction(()=>window.dataLayer?.some(e=>e[1]==='kit_tool_run'),null,poll);
  assert.deepEqual(await events(),['page_view','kit_tool_run']);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),360);
  console.log('Poppler PPI live mobile offline, actual listings, redacted report and analytics interception passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
