'use strict';
const assert=require('node:assert/strict');
require('../tools/bulk/free-odoo-external-id-model.js');
const t=globalThis.KitPack[0],example=Object.fromEntries(t.fields.map(([k,,v])=>[k,v]));
const refs='expected_model\texternal_id\n',reg='external_id\tmodel\n';
assert.equal(t.run(example),t.expected);
assert.match(t.run({links:refs+'product.product\tx.P1',registry:reg+'x.p1\tproduct.product'}),/EXACT_ID_NOT_SEEN/);
assert.match(t.run({links:refs+'product.product\tx.p1',registry:reg+'y.p1\tproduct.product'}),/EXACT_ID_ABSENT_SUFFIX_SEEN/);
assert.match(t.run({links:refs+'product.product\tx.p1',registry:reg+'x.p1\tproduct.product\nx.p1\tproduct.product'}),/REGISTRY_ID_AMBIGUOUS/);
assert.match(t.run({links:refs+'product.product\tx.p1',registry:reg.trimEnd()}),/EXACT_ID_NOT_SEEN/);
assert.throws(()=>t.run({...example,registry:reg+'p1\tproduct.product'}),/qualified external ID/);
const located=t.runWithLocalPositions(example);
assert.equal(located.text,t.expected);
assert.deepEqual(located.positions.map(p=>p.field+p.line),['links3','registry2','links4','links5','registry4','registry5','links6','links7']);
for(const {field,from,to,line,label} of located.positions){
 assert.equal(example[field].slice(from,to),example[field].split('\n')[line-1]);
 assert.doesNotMatch(label,/__export__|product\.|x_migration/);
}
const stress=t.runWithLocalPositions({links:refs+'product.product\tx.id\n'.repeat(1000),registry:reg+'x.id\tproduct.product\n'.repeat(1000)});
assert.equal(stress.positions.length,2000);
assert.equal(stress.positions.at(-1).line,1001);
const sampleReport=t.reviewCsv(example);
assert.ok(sampleReport.includes('3,2,MODEL_DIFFERS\r\n'));
assert.doesNotMatch(sampleReport,/__export__|product\.(?:product|template)|x_migration/);
if(!process.argv[2]){console.log('Odoo model scope unit checks passed.');process.exit(0);}
const {chromium}=require(process.argv[2]),site='https://kit.chcbz.net',relay='https://metrics.chcbz.net',slug='/tools/'+t.id+'/';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const ctx=await browser.newContext({viewport:{width:360,height:680}}),p=await ctx.newPage();
  p.setDefaultTimeout(10000);
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(process.argv[4]&&u.origin===site&&u.pathname.startsWith(slug) && u.pathname===slug)return r.fulfill({path:process.argv[4]+slug+'index.html'});
   if(process.argv[4]&&u.origin===site&&u.pathname.startsWith('/portal-assets/kit-free-odoo-external-id-model-'))return r.fulfill({path:process.argv[4]+u.pathname});
   if(r.request().method()==='GET'&&(u.origin===site&&!u.pathname.startsWith('/api/')||u.origin===relay))return r.continue();
   if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')return r.fulfill({body:'/* intercepted */',contentType:'application/javascript'});
   return r.abort();
  });
  await p.goto(site+'/tools/csv-mapping-preset-fit-review/');
  assert.equal(await p.locator('#odoo-external-id-scope a').getAttribute('href'),slug+'#example');
  assert.equal((await p.goto(site+slug+'#example')).status(),200);
  const frame=p.frames().find(f=>f.url().startsWith(relay))??
    await p.waitForEvent('framenavigated',{predicate:f=>f.url().startsWith(relay)});
  const wait=name=>frame.waitForFunction(n=>window.dataLayer?.some(e=>e[0]==='event'&&e[1]===n),name,{polling:50});
  const events=()=>frame.evaluate(()=>window.dataLayer.filter(e=>e[0]==='event').map(e=>e[1]));
  const run=p.locator('#tool-run:enabled'),out=p.locator('#tool-output'),field=k=>p.locator('#f-'+k);
  const open=(k,text)=>p.locator('#odoo-model-'+k+':enabled').setInputFiles({name:'sample.tsv',mimeType:'text/tab-separated-values',buffer:Buffer.from(text)});
  const files={};
  for(const k of Object.keys(example)){
   const res=await ctx.request.get(site+slug+'fictional-'+k+'.tsv');assert.ok(res.ok());
   files[k]=await res.text();assert.equal(files[k],example[k]+'\n');
  }
  await wait('page_view');await run.waitFor();await ctx.setOffline(true);
  for(const [k,v] of Object.entries(files)){
   await open(k,v);await p.waitForFunction(([key,value])=>document.querySelector('#f-'+key).value===value,[k,v]);
  }
  await run.click();assert.equal(await out.inputValue(),t.expected);
  const pick=p.locator('#tool-local-position');
  assert.equal(await pick.locator('option').count(),8);
  for(const [i,{field:key,line}] of located.positions.entries()){
   await pick.selectOption(String(i));await p.click('#tool-select-local-position');
   assert.equal(await field(key).evaluate(x=>x.value.slice(x.selectionStart,x.selectionEnd)),files[key].split('\n')[line-1]);
  }
  const downloadPromise=p.waitForEvent('download');
  await p.locator('#tool-review-csv').click();
  const csvDownload=await downloadPromise,parts=[];
  for await(const part of await csvDownload.createReadStream())parts.push(part);
  assert.equal(Buffer.concat(parts).toString('utf8').replace(/^\uFEFF/,''),sampleReport);
  await open('registry',reg+'p1\tproduct.product');
  await p.locator('#tool-status').filter({hasText:'qualified external ID'}).waitFor();
  assert.equal(await field('registry').inputValue(),files.registry);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),360);
  assert.deepEqual(await events(),['page_view']);
  await ctx.setOffline(false);
  for(const [k,v] of Object.entries(files))await field(k).fill(v.replaceAll('__export__.','private.'));
  assert(await pick.isHidden());
  await run.click();assert.equal(await out.inputValue(),t.expected);
  await wait('kit_tool_run');assert.deepEqual(await events(),['page_view','kit_tool_run']);
  console.log('Odoo model scope: live backlink, mobile offline, unqualified registry ID rejection, redaction and intercepted GA4 passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
