'use strict';
const assert=require('node:assert/strict');
const site='https://kit.chcbz.net';
const cases=[
 ['zip-delivery-case-collision-review','entries',140000],
 ['xlsx-import-epoch-shift-review','pairs',50000],
 ['postgres-copy-csv-header-match-review','data',140000],
 ['csv-import-header-collision-review','data',140000],
 ['sqlite-csv-destination-column-review','data',65536],
 ['csv-saved-mapping-header-review','data',65536],
 ['csv-mapping-preset-fit-review','data',65536]
];
(async()=>{
 const b=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try{
  const ctx=await b.newContext({viewport:{width:360,height:640},serviceWorkers:'block'});
  await ctx.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  const stage=process.env.KIT_TEST_PORTAL_OUT;
  await ctx.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==site||u.pathname.startsWith('/api/')||r.request().method()!=='GET')return r.abort();
   if(stage&&cases.some(([id])=>u.pathname==='/tools/'+id+'/'))return r.fulfill({path:stage+u.pathname+'index.html'});
   return r.continue();
  });
  for(const [id,key,limit] of cases){
   const p=await ctx.newPage();p.setDefaultTimeout(7000);
   await p.goto(site+'/tools/'+id+'/');await p.waitForSelector('#tool-run:enabled');
   await ctx.setOffline(true);
   assert.equal(await p.locator('textarea[data-field][maxlength]').count(),0,id);
   const field=p.locator('#f-'+key);
   async function paste(text){
    await field.evaluate(el=>{for(let d=el.closest('details');d;d=d.parentElement.closest('details'))d.open=true;el.focus();el.select();});
    // Native text insertion exercises clipping; setting .value bypasses it.
    await p.keyboard.insertText(text);
    assert.equal((await field.inputValue()).length,text.length,id);
    await p.click('#tool-run');
   }
   let over='x'.repeat(limit)+',tail',error=limit===65536?/65,536/:/140,000/;
   if(key==='entries'){
    const names=Array.from({length:200},(_,i)=>('folder'+i).padEnd(695,'x')+'.csv');
    const clean=names.join('\n')+'\n';
    assert.equal(clean.length,limit);
    await paste(clean);
    assert.match(await p.inputValue('#tool-output'),/Findings: 0/);
    over=clean+names[0];
   }else if(key==='pairs'){
    over='2024-01-01\t2024-01-01\n'.repeat(2300);error=/1200 lines/;
   }
   await paste(over);
   assert.match(await p.innerText('#tool-status'),error,id);
   assert.equal(await p.locator('#tool-result').isVisible(),false,id);
   assert.equal(await p.locator('#tool-review-csv').isVisible(),false,id);
   if(key==='entries'){
    await paste('folder/file.csv\nfolder/file.csv');
    assert.match(await p.inputValue('#tool-output'),/Findings: [1-9]/);
   }
   await p.close();await ctx.setOffline(false);console.log(id,'passed');
  }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
