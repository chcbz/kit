'use strict';
const {chromium}=require(process.argv[2]||'playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
require('../tools/bulk/free-podcast-pubdate.js');
const check=globalThis.KitPack.find(t=>t.id==='podcast-rss-pubdate-order-check');
const src='pubDate\n31 Dec 2023 23:59:59 +0000\n-\n01 Jan 2024 01:00:00 +0100\n01 Jan 2024 00:00:00 GMT';
assert.match(check.run({src}),/Item 3: newer than the previous comparable item \(1\). UTC difference: \+1 second\./);
assert.equal(check.reviewCsv({src}),'item,finding,previous_item\r\n2,missing,\r\n3,newer,1\r\n');
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 const stage=process.argv[4],host='https://kit.chcbz.net';
 try{
  let previous;
  for(const [id,pattern] of [['podcast-rss-pubdate-order-check',/comparable dates: 3; findings: 5\.[\s\S]*UTC difference: \+3600 seconds/],
   ['podcast-rss-serial-episode-number-review',/full episodes: 6; bonus\/trailer skipped: 1; findings: 4\./]]){
   const p=await b.newPage({viewport:{width:320,height:700},serviceWorkers:'block'});
   p.setDefaultTimeout(5000);
   let imported=false,requests=0;
   await p.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(imported){requests++;return r.abort();}
    if(u.hostname==='metrics.chcbz.net'&&u.pathname==='/kit/tool-analytics-frame-v1.html')
     return r.fulfill({contentType:'text/html',body:'<script>window.mock=[];onmessage=e=>mock.push(e.data)</script>'});
    if(u.origin!==host||!/^\/(tools|portal-assets)\//.test(u.pathname))return r.abort();
    return stage?r.fulfill({path:stage+u.pathname+(u.pathname.endsWith('/')?'index.html':'')}):r.continue();
   });
   await p.goto(host+'/tools/'+id+'/');
   const frame=p.frames().find(f=>f.url().startsWith('https://metrics.'));
   await frame.waitForFunction(()=>window.mock.length);
   const a=p.locator('#serial-release-clock a[download]');
   const path=new URL(await a.evaluate(el=>el.href)).pathname;
   let buffer;
   if(stage)buffer=fs.readFileSync(stage+path);
   else{
    const [dl]=await Promise.all([p.waitForEvent('download'),a.click()]);
    buffer=fs.readFileSync(await dl.path());
   }
   if(previous)assert.deepEqual(buffer,previous);
   previous=buffer;imported=true;
   await p.locator('#podcast-numbering-file').setInputFiles({name:'renamed.rss',mimeType:'application/rss+xml',buffer});
   await p.waitForFunction(()=>document.querySelector('#podcast-numbering-status').textContent.includes('loaded locally'));
   await p.click('#tool-run');
   assert.match(await p.inputValue('#tool-output'),pattern);
   await p.waitForTimeout(200);
   assert.equal(await frame.evaluate(()=>window.mock.length),1);
   assert.equal(requests,0);
   console.log(id,'passed');
   await p.close();
  }
 }finally{await b.close()}
})();
