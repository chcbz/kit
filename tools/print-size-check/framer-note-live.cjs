'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require(process.argv[2]||'playwright');
const origin='https://kit.chcbz.net';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3],args:['--no-zygote']});
 try{
  const page=await browser.newPage({viewport:{width:360,height:780},extraHTTPHeaders:{DNT:'1'}});
  const blocked=[];
  await page.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin===origin&&req.method()==='GET'&&!url.pathname.startsWith('/api/'))return route.continue();
   blocked.push(url.href);return route.abort();
  });
  await page.goto(origin+'/invitations/');
  await page.getByRole('link',{name:'compare a 40 × 50 cm crop with borders'}).click();
  await page.getByRole('link',{name:'Preview the 40 × 50 cm frame and buyer reply'}).click();
  await page.waitForURL('**/print-size-check/?example=metric-border#buyer-frame-reply');
  assert.equal(await page.locator('#crop-size option:checked').textContent(),'40 × 50 cm');
  assert.equal(await page.locator('#buyer-frame-reply').evaluate(el=>el.open),true);
  assert.match(await page.locator('#frame-reply').inputValue(),/^SAMPLE ONLY[\s\S]*225\.93 PPI[\s\S]*148\.25 source px[\s\S]*37\.5 × 50 cm[\s\S]*12\.5 mm on each side/);
  const resolution=page.locator('#selected-frame-resolution');
  await page.locator('#minimum').selectOption('240');
  assert.equal(await resolution.textContent(),'Fill to the edges: 225 PPI (below 240 PPI target). Fit with possible borders: 240 PPI (meets 240 PPI target). Fit PPI applies only to the artwork, not the borders. Edge-to-edge minimum at 240 PPI: 3780 × 4725 px (width × height). Short by 222 px in width.');
  async function replyDownload(mode,filename){
   const text=await page.locator('#'+mode+'-reply').inputValue();
   const [d]=await Promise.all([page.waitForEvent('download'),page.locator('#'+mode+'-reply-download').click()]);
   assert.equal(d.suggestedFilename(),filename);
   assert.equal(fs.readFileSync(await d.path(),'utf8'),text+'\n');
  }
  await replyDownload('frame','sample-selected-frame-buyer-reply.txt');
  await page.getByText('Answer a buyer: 30 × 40 cm or 12 × 16 in?',{exact:true}).click();
  await replyDownload('pair','sample-two-sizes-buyer-reply.txt');
  assert.match(await page.locator('#pair-reply').inputValue(),/^SAMPLE ONLY[\s\S]*30 × 40 cm[\s\S]*12 × 16 in/);
  await page.locator('#crop-mode').selectOption('fit');
  assert.match(await resolution.textContent(),/Fill to the edges: 225 PPI \(below 240 PPI target\).*Fit with possible borders: 240 PPI \(meets 240 PPI target\)/);
  assert.match(await page.locator('#crop-note').textContent(),/No crop.*12\.5 mm on each side/);
  async function chooseFromSample(){
   const [picker]=await Promise.all([page.waitForEvent('filechooser'),page.getByRole('button',{name:'Choose my artwork file'}).click()]);
   return picker;
  }
  await (await chooseFromSample()).setFiles([]);
  assert.match(await page.locator('#frame-reply').inputValue(),/^SAMPLE ONLY/);
  const png=await page.evaluate(()=>{
   const canvas=document.createElement('canvas');canvas.width=30;canvas.height=40;
   return canvas.toDataURL('image/png').split(',')[1];
  });
  // A memory-backed Playwright file emits an untrusted change event. Use a
  // local path so Chromium exercises the same focus logic as a user selection.
  async function selectPng(data){
   const dir=fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'kit-frame-'));
   const path=require('node:path').join(dir,'fixture.png');
   try{
    fs.writeFileSync(path,data);
    await (await chooseFromSample()).setFiles(path);
    await page.waitForFunction(()=>document.getElementById('summary').textContent.includes('Your artwork')&&
      !document.getElementById('result').hidden||document.getElementById('error').textContent);
   }finally{fs.unlinkSync(path);fs.rmdirSync(dir);}
  }
  await selectPng(Buffer.from(png,'base64'));
  await page.getByText(/Your artwork · 30 × 40 px/,{selector:'#summary'}).waitFor();
  assert.equal(await page.locator('#output-title').evaluate(el=>el===document.activeElement),true);
  assert.equal(await page.locator('#crop-size option:checked').textContent(),'40 × 50 cm');
  assert.equal(await page.locator('#crop-mode').inputValue(),'fit');
  assert.equal(await page.locator('#sample-handoff').isHidden(),true);
  assert.doesNotMatch(await page.locator('#frame-reply').inputValue(),/SAMPLE ONLY/);
  await replyDownload('frame','selected-frame-buyer-reply.txt');
  await page.reload();
  await selectPng(Buffer.from('89504e470d0a1a0a','hex'));
  await page.getByText('Could not read that image. Enter its pixel dimensions instead.').waitFor();
  assert.equal(await page.locator('#error').evaluate(el=>el===document.activeElement),true);
  await page.reload();
  await page.locator('#own-artwork').click();
  assert.equal(await page.locator('#result').isHidden(),true);
  assert.equal(await page.locator('#width').inputValue(),'');
  assert.equal(await page.locator('#frame-reply').inputValue(),'');
  assert.equal(await page.locator('#pair-reply').inputValue(),'');
  await page.goto(origin+'/invitations/');
  await page.getByRole('link',{name:'try a downloadable note for a 19 × 24 cm mat opening'}).click();
  await page.waitForURL('**/print-size-check/?example=mat-opening#framer-note');
  const button=page.locator('#framer-save'),field=page.locator('#framer-text');
  await button.waitFor();
  const note=await field.inputValue();
  assert.match(note,/^SAMPLE ONLY/);
  assert.match(note,/19 × 24 cm.*\n.*5\.3% cropped.*\n.*5 mm on each side.*visible borders.*\n.*full paper size/);
  assert.doesNotMatch(note,/3600|4800|PPI|https:/);
  const [file]=await Promise.all([page.waitForEvent('download'),button.click()]);
  assert.equal(file.suggestedFilename(),'mat-opening-framer-note.txt');
  assert.equal(fs.readFileSync(await file.path(),'utf8'),note+'\n');
  await page.context().setOffline(true);
  await page.locator('#buyer-frame-reply summary').click();
  assert.match(await page.locator('#frame-reply').inputValue(),/19 × 24 cm visible opening/);
  await page.locator('#opening-width').fill('20');
  assert.equal(await resolution.isHidden(),true);
  assert.equal(await resolution.textContent(),'');
  assert.equal(await button.isDisabled(),true);
  assert.equal(await field.inputValue(),'');
  assert.equal(await page.locator('#crop-outer').isHidden(),true);
  assert.equal(await page.locator('#frame-reply-download').isDisabled(),true);
  assert.equal(await page.locator('#frame-reply').inputValue(),'');
  assert.doesNotMatch(await page.locator('#guide').textContent(),/Custom opening/);
  await page.locator('#crop-size').selectOption({label:'8 × 10 in'});
  assert.equal(await resolution.isVisible(),true);
  await replyDownload('frame','sample-selected-frame-buyer-reply.txt');
  await page.locator('#crop-size').selectOption({label:'Custom opening (unapplied edit)'});
  await page.locator('#opening-width').fill('900000');
  await page.getByRole('button',{name:'Preview opening'}).click();
  assert.match(await page.locator('#opening-error').textContent(),/0.1 to 240 in/);
  assert.equal(await page.locator('#frame-reply-download').isDisabled(),true);
  await page.locator('#opening-width').fill('20');
  await page.getByRole('button',{name:'Preview opening'}).click();
  assert.match(await field.inputValue(),/20 × 24 cm.*\n.*\n.*10 mm on each side/);
  assert.match(await resolution.textContent(),/Fill to the edges: 457 PPI.*Fit with possible borders: 508 PPI/);
  assert.equal(await button.isEnabled(),true);
  assert.match(await page.locator('#frame-reply').inputValue(),/20 × 24 cm visible opening/);
  assert.match(await page.locator('#guide').textContent(),/Custom opening: 20 × 24 cm/);
  await replyDownload('frame','sample-selected-frame-buyer-reply.txt');
  await page.getByRole('button',{name:'Remove opening'}).click();
  assert.equal(await button.isVisible(),false);
  assert.equal(await field.inputValue(),'');
  assert.deepEqual(blocked,[]);
  console.log('Live 360px: local file, cancel and invalid file paths; offline draft lockout, preset reply, reapplied opening and exact TXT; no outside or API requests.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
