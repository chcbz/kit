'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
const {chromium}=require(process.argv[2]||'playwright');
const site='https://kit.chcbz.net', guide='/receipt-gap-review/workflow-invite.html',fixture='/receipt-gap-review/fictional-money-out-in.csv';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const view={width:320,height:640};
  const route=r=>{
   const q=r.request(),u=new URL(q.url());
   if(q.method()!=='GET'||u.origin!==site||u.pathname.startsWith('/api/'))return r.abort();
   if(process.argv[4]&&[guide,fixture].includes(u.pathname))return r.fulfill({path:process.argv[4]+u.pathname,headers:u.pathname===fixture?{'Content-Disposition':'attachment; filename=fictional-money-out-in.csv'}:{}});
   return r.continue();
  };
  const p=await browser.newPage({viewport:view,javaScriptEnabled:false,acceptDownloads:true});
  await p.route('**/*',route);
  await p.goto(site+guide+'#bank-export-check');
  for(const [id,total] of [['out-is-deposit','50.50 too high'],['out-is-withdrawal','974.75']]){
   await p.locator('#'+id+' summary').press('Enter');
   assert((await p.innerText('#'+id)).includes(total));
  }
  assert(await p.locator('#money-out-in').evaluate(el=>el.getBoundingClientRect().right<=320));
  const link=p.locator('a[download][href="fictional-money-out-in.csv"]');
  assert.equal(await link.evaluate(a=>a.href),site+fixture);
  const file=process.argv[4]?process.argv[4]+fixture:await (await Promise.all([p.waitForEvent('download'),link.click()]))[0].path();
  const [header,...rows]=(await fs.readFile(file,'utf8')).trim().split(/\r?\n/);
  assert.equal(header,'Posted,Merchant,Money Out,Money In,Balance');
  assert.equal(rows.length,2);
  const tool=await browser.newPage({viewport:view});
  await tool.route('**/*',route);
  await tool.goto(site+'/tools/bank-statement-export-balance-tieout/');
  await tool.context().setOffline(true);
  for(const swap of [false,true]){
   const labels=swap?'deposit_amount,withdrawal_amount':'withdrawal_amount,deposit_amount';
   const csv=['posted_date,'+labels+',running_balance',...rows.map(row=>row.split(',').filter((_,i)=>i!==1).join(','))].join('\n');
   await tool.setInputFiles('#statement-signed-csv',{name:'exercise.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
   await tool.waitForFunction(text=>document.querySelector('#f-data').value===text,csv,{timeout:3500});
   for(const [key,value] of Object.entries({start:'2026-11-11',end:'2026-11-12',opening:'1000.00',closing:'974.75',count:'2'}))
    await tool.fill('#f-'+key,value);
   await tool.click('#tool-run');
   const out=await tool.inputValue('#tool-output');
   assert(out.includes('Computed minus statement closing balance: '+(swap?'50.50':'0.00')),out);
   assert(out.includes('points checked: 2; mismatches: '+(swap?2:0)),out);
  }
  console.log('320px native guide and download; two offline mappings: 0.00 / 0 breaks, 50.50 / 2 breaks.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
