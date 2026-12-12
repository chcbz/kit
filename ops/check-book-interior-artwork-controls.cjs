'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
const origin='https://kit.chcbz.net', dir='/collections/print/';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try {
  const ctx=await browser.newContext({viewport:{width:360,height:640},acceptDownloads:true,serviceWorkers:'block'});
  await ctx.route('**/*',r=>{
   const url=new URL(r.request().url());
   return url.origin===origin&&r.request().method()==='GET'&&!/analytics|^\/api\//.test(url.pathname)?r.continue():r.abort();
  });
  const guide=await ctx.newPage(), tool=await ctx.newPage();
  assert.equal((await guide.goto(origin+dir+'book-interior-binding-bleed.html#same-boxes-different-artwork')).status(),200);
  const samples=guide.locator('#same-boxes-different-artwork');
  assert.equal((await tool.goto(origin+'/tools/pdf-bound-interior-bleed-preflight/')).status(),200);
  await tool.getByRole('button',{name:'Enable PDF reader',exact:true}).click();
  await tool.getByText(/Local PDF reader ready/).waitFor();
  const reports=[];
  for(const [title,name] of [
   ['Download the background that extends to the outside bleed','fictional-book-band-extends-to-bleed.pdf'],
   ['Download the background that stops at trim','fictional-book-band-stops-at-trim.pdf']
  ]){
   await ctx.setOffline(false);
   const [download]=await Promise.all([guide.waitForEvent('download'),samples.getByRole('link',{name:title,exact:true}).press('Enter')]);
   assert.equal(download.suggestedFilename(),name);
   const bytes=require('node:fs').readFileSync(await download.path());
   await ctx.setOffline(true);
   await tool.locator('#bleed-pdf-file').setInputFiles({name,mimeType:'application/pdf',buffer:bytes});
   await tool.getByRole('button',{name:'Read page boxes',exact:true}).click();
   await tool.getByText(/Page boxes read locally/).waitFor();
   await tool.locator('#f-first').selectOption('left');
   await tool.locator('#f-minimum').fill('0, 0.125 in, 0.125 in, 0.125 in');
   await tool.getByRole('button',{name:'Run',exact:true}).press('Enter');
   reports.push(await tool.locator('#tool-output').inputValue());
  }
  assert.equal(reports[0],reports[1]);
  assert.match(reports[0],/^1 physical pages\. 0 with findings; 0 not checked\./);
  console.log('Published downloads and both offline geometry reports verified.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
