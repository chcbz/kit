'use strict';
const {chromium}=require(process.argv[2]),assert=require('node:assert/strict'),fs=require('fs');
// Run with Playwright path, Chromium executable, then live or a staging directory containing public/.
const mode=process.argv[4]||'live',root=process.argv[5]||'.',site='https://kit.chcbz.net',relay='https://metrics.chcbz.net',url=site+'/caption-preflight/srt-upload-troubleshooting.html';
(async()=>{
const b=await chromium.launch({executablePath:process.argv[3],args:['--disable-gpu']});
try{
const p=await b.newPage({viewport:{width:320,height:640},serviceWorkers:'block'});p.setDefaultTimeout(6500);
await p.route('**/*',r=>{
 const u=new URL(r.request().url());
 if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')return r.fulfill({body:'/* offline */',contentType:'text/javascript'});
 if(![site,relay].includes(u.origin)||r.request().method()!=='GET'||u.pathname.startsWith('/api/'))return r.abort();
 if(['live','before'].includes(mode))return r.continue();
 const path='public'+u.pathname.replace(/^\/kit\//,'/portal-assets/')+(u.pathname.endsWith('/')?'index.html':'');
 const local=root+'/'+mode+'/'+path;
 return r.fulfill({path:fs.existsSync(local)?local:path});
});
await p.goto(url);
console.log(mode,await p.evaluate(()=>({height:document.documentElement.scrollHeight,cta:Math.round(document.querySelector('a[href="utf8/#convert-title"]').getBoundingClientRect().top),sync:Math.round(document.querySelector('#plays-out-of-sync').getBoundingClientRect().top)})));
if(mode==='before')return;
assert(await p.locator('header a.cta').evaluate(a=>a.getBoundingClientRect().bottom<=innerHeight));
const anchors=await p.locator('.symptoms a').evaluateAll(links=>links.map(l=>l.hash));
assert.equal(new Set(anchors).size,6);
for(const hash of anchors){
 await p.goto(url);
 await p.locator('.symptoms a[href="'+hash+'"]').click();
 assert.equal(p.url(),url+hash);
 assert.equal(await p.locator(hash).count(),1);
 assert(await p.locator(hash).evaluate(el=>el.getBoundingClientRect().top>=-1&&el.getBoundingClientRect().top<480));
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=320));
 await p.goto('about:blank');await p.goto(url+hash);
 const frame=p.frames().find(f=>f.url().startsWith(relay));
 await frame.waitForFunction(()=>window.dataLayer?.some(x=>x[0]==='event'),null,{polling:75});
 assert.deepEqual(await frame.evaluate(()=>window.dataLayer.filter(x=>x[0]==='event').map(x=>[x[1],x[2].page_location,x[2].page_referrer])),[['page_view',url,'']]);
}
for(const suffix of ['#srt-encoding-secret','?private=1#srt-encoding']){
 await p.goto('about:blank');await p.goto(url+suffix);assert.equal(p.frames().length,1);
}
await p.goto(url);
await p.locator('header a.cta').click();
await p.locator('#source').waitFor();await p.context().setOffline(true);
await p.locator('#source').setInputFiles({name:'fictional.srt',mimeType:'text/plain',buffer:Buffer.from('1\n00:00:01,000 --> 00:00:03,000\nCafé\n\n')});

await p.locator('#download').waitFor();
if(await p.locator('#reviewed').isVisible())await p.locator('#reviewed').check();
const [download]=await Promise.all([p.waitForEvent('download'),p.locator('#download').click()]);
assert.match(fs.readFileSync(await download.path(),'utf8'),/Café/);
console.log('6 links, canonical-only events, private suffix exclusions, offline SRT passed');
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
