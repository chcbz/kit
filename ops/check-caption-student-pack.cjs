'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const site='https://kit.chcbz.net',base=site+'/caption-preflight/';
const stage=process.env.KIT_PORTAL_OUT;
(async()=>{
 const b=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:320,height:568},serviceWorkers:'block',acceptDownloads:true});
  p.setDefaultTimeout(7000);
  await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==site||r.request().method()!=='GET'||u.pathname.startsWith('/api/'))return r.abort();
   if(stage&&u.pathname.startsWith('/caption-preflight/srt-')&&u.pathname.endsWith('.html'))return r.fulfill({path:path.join(stage,u.pathname)});
   return r.continue();
  });
  for(const [role,count] of [['student',1],['classroom',2]]){
   const url=base+'srt-delivery-'+role+'.html';
   await p.goto(url);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
   assert.equal(await p.locator('#instructor-key').count(),count-1);
   const [dl]=await Promise.all([p.waitForEvent('download'),p.locator('a[href="srt-student-exercise.zip"]').click()]);
   assert.deepEqual(fs.readFileSync(await dl.path()),fs.readFileSync(path.join(stage||'public','caption-preflight/srt-student-exercise.zip')));
   for(const format of ['A4','Letter']){
    const pdf=await p.pdf({format});
    const pages=pdf.toString('latin1').match(/\/Type\s*\/Page\b/g).length;
    console.log(role,format,pages);assert.equal(pages,count);
   }
   if(role==='classroom')for(const [example,n] of [['delivery-gap',3],['delivery-recheck',0]]){
    await p.goto(url);
    await p.locator('a[href="./?example='+example+'#results"]').click();
    await p.waitForSelector('#results:not([hidden])');
    assert.match(await p.innerText('#summary'),new RegExp('2 cues checked · '+n+' findings'));
   }
  }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
