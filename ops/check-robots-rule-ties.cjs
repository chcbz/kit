'use strict';
const {chromium}=require(process.argv[2]),assert=require('node:assert/strict'),fs=require('node:fs');
const stage=process.argv[4],host='https://kit.chcbz.net';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:720},serviceWorkers:'block'});
  p.setDefaultTimeout(6000);
  await p.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin!==host||u.pathname.includes('analytics')||u.pathname.startsWith('/api/'))return route.abort();
   const path=stage+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   return stage&&fs.existsSync(path)?route.fulfill({path}):route.continue();
  });
  await p.goto(host+'/tools/robots-txt-user-agent-group-check/');
  await p.waitForSelector('#tool-run:enabled');
  await p.context().setOffline(true);
  await p.evaluate(()=>{window.runs=0;document.querySelector('main').addEventListener('kit:real-tool-run',()=>window.runs++)});
  const output=p.locator('#tool-output');
  for(const [id,line] of [['repeatedBot','Allow lines 5; Disallow lines 2.'],['wildcardTie','Allow lines 2; Disallow lines 4.'],['separateBot',null]]){
   await p.locator('[data-kit-demo="'+id+'"]').click();
   const result=await output.inputValue();
   if(line)assert(result.includes('Same pattern: '+line));
   else assert.doesNotMatch(result,/Same pattern/);
  }
  assert.equal(await p.evaluate(()=>window.runs),0);
  await p.fill('#f-agent','MyBot');
  await p.fill('#f-source','User-agent: MyBot\nAllow: /nonpublic\nUser-agent: MYBOT\nDisallow: /nonpublic');
  await p.click('#tool-run');
  const result=await output.inputValue();
  assert.match(result,/Same pattern: Allow lines 2; Disallow lines 4\./);
  assert.doesNotMatch(result,/nonpublic/);
  assert.equal(await p.evaluate(()=>window.runs),1);
  await p.fill('#f-source','User-agent: MyBot\nAllow: /nonpublic\nDisallow: /NonPublic');
  await p.click('#tool-run');
  assert.doesNotMatch(await output.inputValue(),/Same pattern/);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log('320px offline: three demos, merged rules, case, path privacy and real run distinction passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
