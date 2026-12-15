'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:710},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  const host='https://kit.chcbz.net',stage=process.argv[4];
  p.setDefaultTimeout(4500);
  await p.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin!==host||/analytics|\/api\//.test(u.pathname))return route.abort();
   const f=stage+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   return stage&&fs.existsSync(f)?route.fulfill({path:f}):route.continue();
  });
  p.on("pageerror",console.error);
  for(const [id,input,pattern] of [
   ['protobuf-wire-message-field-span-review',{},/Payload \[5, 8\), 3 bytes: 61 62 63/],
   ['protobuf-packed-scalar-payload-readback',{data:'01 00 02 AC 02',kind:'uint32'},/1, 0, 2, 300/],
   ['protobuf-duration-sign-protojson-review',{seconds:'0',nanos:'-500000000'},/-0.500s/],
   ['grpc-message-length-prefix-boundary-review',{data:'00 00 00 00 03 AA 01 00'},/payload \[5, 8\), 3 bytes/]
  ]){
   await p.context().setOffline(false);
   await p.goto(host+'/tools/'+id+'/');
   await p.context().setOffline(true);
   await p.click('#tool-example');
   for(const [key,value] of Object.entries(input))await p.fill('#f-'+key,value);
   await p.click('#tool-run');assert.match(await p.inputValue('#tool-output'),pattern);
   if(id.includes('span-review')){
    for(const [demo,re] of [['packedMessage',/Payload \[3, 8\), 5 bytes: 01 00 02 AC 02/],['emptyMessage',/Payload \[3, 3\), 0 bytes: \(empty\)/]]){
     await p.click('[data-kit-demo="'+demo+'"]');assert.match(await p.inputValue('#tool-output'),re);
    }
   }
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),id);
  }
  console.log('320px offline: all four pages and both message demos passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
