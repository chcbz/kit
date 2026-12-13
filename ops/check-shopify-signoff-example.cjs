const assert=require('node:assert/strict');
(async()=>{
const b=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
try {
 const p=await b.newPage();
 await p.addInitScript(()=>{Object.defineProperty(navigator,'doNotTrack',{value:'1'});window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
 await p.route('**/*',r=>r.request().method()==='GET'&&/^https:\/\/kit.chcbz.net\/(?!api\/)/.test(r.request().url())?r.continue():r.abort());
 for(const [width,height] of [[320,568],[360,640],[390,844],[768,1024]]){
 await p.setViewportSize({width,height});await p.goto('https://kit.chcbz.net/redirect-desk/signoff/');
 const positions=await p.evaluate(()=>[document.documentElement.scrollWidth,...['#start-file','#start-paste','header a[href*="example"]'].map(s=>Math.round(document.querySelector(s).getBoundingClientRect().bottom))]);assert.equal(positions[0],width);
 assert.ok(Math.max(...positions.slice(1))<=height);
 assert.match(await p.title(),/Shopify Redirect CSV/);
 }
 await p.setViewportSize({width:320,height:568});
 p.setDefaultTimeout(4500);
 const base='https://kit.chcbz.net/redirect-desk/signoff/';
 const [file]=await Promise.all([p.waitForEvent('download'),p.click('#one-old-path a[download]')]);
 await p.setInputFiles('#source',await file.path());
 await p.waitForSelector('#output');
 assert.match(await p.innerText('#choices'),/old-rug/);
 assert.equal(await p.evaluate(()=>window.runs),0);
 assert.ok(await p.isHidden('#review-offer'));
 for(const [which,text] of [['original','No match:'],['revised','One match:']]){
   const link=p.locator('#one-old-path a[href$="rug-'+which+'"]');
   const u=new URL(await link.getAttribute('href'),base);
   await p.goto(u.href);
   await p.waitForSelector('#rug-outcome');
   assert.ok((await p.innerText('#rug-outcome')).startsWith(text));
   assert.equal(await p.evaluate(()=>window.runs),0);
   await p.goto(base);
 }
 console.log('Mobile entry, local fixture, both verification outcomes and demo exclusions passed.');
}finally{await b.close()}
})()
