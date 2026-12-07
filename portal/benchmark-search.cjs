'use strict';
// Compare the currently deployed and local directory scripts on the same live HTML.
// Run before deployment to use the previous release as the baseline.
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
const {chromium}=require(process.argv[2]);
const origin='https://kit.chcbz.net';
const cases=[['/',['c','cs','csv','csv ','csv p','csv pr','csv pri','csv price','excel','excel date','excel date serial']],
  ['/zh/',['表','表格','表格 ','表格 价','表格 价格','银行','银行流','银行流水','银行流水导入支出变收入']]];
(async()=>{
 const [base,next]=await Promise.all([(async()=>{
  const r=await fetch(origin+'/portal-assets/filter.js');assert.ok(r.ok);return r.text();
 })(),fs.readFile(require('node:path').join(__dirname,'filter.js'),'utf8')]);
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  for(const [path,queries] of cases){
   const answers=[];
   for(const [variant,body] of [['current',base],['local',next]]){
    const p=await b.newPage({viewport:{width:360,height:780}});
    await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{get:()=>'1'}));
    await p.route('**/*',r=>{
     const u=new URL(r.request().url());
     if(u.origin!==origin||u.pathname.startsWith('/api/'))return r.abort();
     if(u.pathname==='/portal-assets/filter.js')return r.fulfill({body,contentType:'text/javascript'});
     return r.continue();
    });
    await (await p.context().newCDPSession(p)).send('Emulation.setCPUThrottlingRate',{rate:4});
    const r=await p.goto(origin+path);assert.ok(r.ok());
    const result=await p.evaluate(queries=>{
     const input=document.querySelector('input[type=search]'),grid=document.querySelector('.grid');
     const hit=value=>{input.value=value;input.dispatchEvent(new Event('input'));};
     const view=()=>[...grid.querySelectorAll('[data-tool]:not([hidden])')].map(x=>x.dataset.tool);
     const time=f=>{const start=performance.now();f();return performance.now()-start;};
     const median=items=>items.sort((a,b)=>a-b)[Math.floor(items.length/2)];
     const cold=time(()=>hit(queries[0]));
     const visible=queries.map(q=>{hit(q);return view();});
     const change=[],duplicate=[];
     for(let n=0;n<12;n++){
      hit('');change.push(time(()=>{for(const q of queries)hit(q);}));
      duplicate.push(time(()=>{for(let i=0;i<30;i++)hit(queries.at(-1));}));
     }
     return {visible,coldMs:cold,typingBatchMedianMs:median(change),repeat30MedianMs:median(duplicate)};
    },queries);
    const {visible,...metric}=result;answers.push(visible);console.log(JSON.stringify({path,variant,...metric}));
    await p.close();
   }
   assert.deepEqual(answers[1],answers[0],path+' result order changed');
  }
 }finally{await b.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
