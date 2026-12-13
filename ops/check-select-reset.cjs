'use strict';
// Check the transition from an example to a user's own input on a built site.
const {chromium}=require(process.argv[2]),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(process.env.KIT_PORTAL_OUT||'public'),site='https://kit.chcbz.net';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:650},serviceWorkers:'block'});
  await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  await p.route('**/*',route=>{
   const u=new URL(route.request().url()),file=path.resolve(root,'.'+u.pathname);
   if(u.origin!==site||!file.startsWith(root+'/')||route.request().method()!=='GET'||/analytics|^\/api\//.test(u.pathname))return route.abort();
   return route.fulfill({path:file});
  });
  let count=0,fields=0;
  const bad=[];
  for(const {slug} of JSON.parse(fs.readFileSync(path.join(root,'portal-assets/tools-manifest.json')))){
   const file=slug+'/index.html';
   if(!/<select [^>]*data-field=/.test(fs.readFileSync(path.join(root,file),'utf8')))continue;
   await p.goto(site+'/'+file);
   const check=await p.evaluate(()=>{
    const selects=[...document.querySelectorAll('select[data-field]')];
    const defaults=selects.map(x=>x.dataset.clearValue??x.value);
    const reset=document.querySelector('#tool-clear-example');
    if(!reset)return [];
    document.querySelector('#tool-example').click();
    if(reset.hidden)throw Error('Reset missing after loading example');
    reset.click();
    return selects.map((s,i)=>({key:s.id,actual:s.value,expected:defaults[i],index:s.selectedIndex}));
   });
   if(check.length)count++;
   fields+=check.length;
   for(const s of check)if(s.index<0||s.expected!==s.actual)bad.push({slug,...s});
  }
  console.log(JSON.stringify({count,fields,failures:bad.length,pages:new Set(bad.map(x=>x.slug)).size,bad}));
  if(!count||bad.length)process.exitCode=1;
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
