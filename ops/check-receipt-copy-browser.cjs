const fs=require('fs'),assert=require('assert/strict');
(async()=>{
const browser=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3],args:['--single-process','--no-zygote','--disable-gpu']});
try{
 const p=await browser.newPage({viewport:{width:320,height:680}});
 p.setDefaultTimeout(5000);
 const origin='https://kit.chcbz.net',folder='/receipt-gap-review/',html=folder+'workflow-invite.html';
 const unexpected=[];
 await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==origin||r.request().method()!=='GET'||![html,'/portal-assets/pilot.css',folder+'copy-single-receipt-request.js'].includes(u.pathname)){
    if(!u.pathname.includes('analytics'))unexpected.push(u.pathname);
    return r.abort();
   }
   if(process.argv[4]==='live')return r.continue();
   const f=__dirname+'/../public'+u.pathname;
   return r.fulfill({path:f});
 });
 await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{if(window.fail)throw Error('denied');window.written=s}}}));
 await p.goto(origin+html+'#partial-receipt-email');
 await p.context().setOffline(true);
 for(const [id,term] of [['single','[currency and amount]'],['ambiguous','[second receipt date]'],['partial','[open amount]']]){
   const btn=p.locator('#copy-'+id+'-receipt-request');
   await p.evaluate(()=>window.fail=false);
   await btn.focus();await p.keyboard.press('Enter');
   const s=await p.evaluate(()=>window.written);
   assert(s.startsWith('Subject:')&&s.includes('\n\nHi [client name]')&&s.includes(term)&&s.endsWith('[your name].'));
   assert(!/US\$|https:|worksheet|bank row|EDITOR NOTE/.test(s));
   await p.evaluate(()=>window.fail=true);
   await btn.click();
   assert((await p.evaluate(()=>getSelection().toString())).includes(term));
   assert.match(await p.locator('#copy-'+id+'-receipt-status').innerText(),/manually/);
 }
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 assert.deepEqual(unexpected,[]);
 console.log(process.argv[4]||'local', '3 keyboard copies and denied fallbacks, offline 320px OK');
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
