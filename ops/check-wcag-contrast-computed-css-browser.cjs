'use strict';
const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {chromium}=require(process.argv[2]);
const site='https://kit.chcbz.net',slug='tools/wcag-text-contrast-size-threshold',url=site+'/'+slug+'/';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:360,height:640}});
  const blocked=[];
  await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  await p.route('**/*',r=>{
   const q=r.request(),u=new URL(q.url());
   if(process.argv[4]&&u.origin===site&&q.method()==='GET'&&
     (q.url()===url||/^\/portal-assets\/kit-free-accessibility-handoff-[a-f0-9]+\.js$/.test(u.pathname)))
    return r.fulfill({path:process.argv[4]+u.pathname+(q.url()===url?'index.html':'')});
   if(u.origin===site&&q.method()==='GET'&&!u.pathname.startsWith('/api/'))return r.continue();
   blocked.push(u.origin+u.pathname);return r.abort();
  });
  for(const [prefix,q] of [['','paste computed CSS rgb and font size from DevTools to check AA text contrast'],['/zh','开发者工具 计算样式 RGB 字号 颜色 WCAG 对比度']]){
   assert.equal((await p.goto(site+prefix+'/collections/commerce/')).status(),200);
   await p.getByRole('searchbox').fill(q);
   await p.locator('.grid [data-tool="'+slug+'"]').waitFor();
  }
  assert.equal((await p.goto(url)).status(),200);
  const [download]=await Promise.all([
   p.waitForEvent('download'),
   p.getByRole('link',{name:'Download three component-test cases (JSON)'}).click()
  ]);
  assert.equal(download.suggestedFilename(),'contrast-boundary-cases.json');
  const fixture=JSON.parse(await readFile(await download.path(),'utf8'));
  assert.equal(fixture.fixtureVersion,1);
  assert.deepEqual(fixture.cases.map(({id,meetsMinimum})=>[id,meetsMinimum]),[
   ['white-16',false],['black-16',true],['white-24',true]
  ]);
  const luminance=hex=>[0.2126,0.7152,0.0722].reduce((sum,weight,i)=>{
   const v=parseInt(hex.slice(1+2*i,3+2*i),16)/255;
   return sum+weight*(v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
  },0);
  for(const c of fixture.cases){
   const values=[luminance(c.foreground),luminance(c.background)];
   const raw=(Math.max(...values)+0.05)/(Math.min(...values)+0.05);
   assert.ok(Math.abs(raw-c.expectedRatio)<fixture.referenceRatioTolerance);
   assert.equal(c.minimumRatio,c.sizeCssPx>=24?3:4.5);
   assert.equal(raw>=c.minimumRatio,c.meetsMinimum);
  }
  await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
  const quick=p.getByRole('link',{name:'Run the fictional example'}),box=await quick.boundingBox();
  assert.ok(box&&box.y+box.height<=640);
  await p.locator('main').evaluate(main=>{window.runs=0;main.addEventListener('kit:real-tool-run',()=>window.runs++);});
  await p.context().setOffline(true);
  await quick.focus();await quick.press('Enter');
  const out=p.locator('#tool-output'),sample=await out.inputValue();
  assert.match(sample,/4\.478089:1[\s\S]*Below/);
  const previews=await p.locator('#contrast-gray-controls [aria-hidden=true]').evaluateAll(items=>items.map(item=>{
   const s=getComputedStyle(item);return [s.backgroundColor,s.color,s.fontSize,s.fontWeight];
  }));
  assert.deepEqual(previews,[
   ['rgb(119, 119, 119)','rgb(255, 255, 255)','16px','400'],
   ['rgb(119, 119, 119)','rgb(0, 0, 0)','16px','400'],
   ['rgb(119, 119, 119)','rgb(255, 255, 255)','24px','400'],
  ]);
  for(const [i,name] of ['Run white text at 16px','Run black text at 16px','Run white text at 24px'].entries()){
   const c=fixture.cases[i];
   await p.getByRole('button',{name,exact:true}).click();
   const result=await out.inputValue();
   assert.ok(result.includes(c.expectedRatio.toFixed(6)+':1'));
   assert.ok(result.includes(c.minimumRatio+':1'));
   assert.match(result,c.meetsMinimum?/Meets/:/Below/);
  }
  assert.equal(await p.evaluate(()=>window.runs),0,'published controls do not count as actual usage');
  const css=await p.evaluate(()=>{
   const el=document.createElement('p');el.style.cssText='color: #777; background: #fff; font: 16px Arial';
   document.body.append(el);
   const s=getComputedStyle(el),v=[s.color,s.backgroundColor,s.fontSize];el.remove();return v;
  });
  for(const [i,k] of ['text','back','size'].entries())await p.locator('#f-'+k).fill(css[i]);
  await p.locator('#tool-run').click();
  assert.equal(await out.inputValue(),sample);
  assert.equal(await p.evaluate(()=>window.runs),0,'computed spelling of a known example is still synthetic');
  await p.locator('#f-size').fill('24px');await p.locator('#tool-run').click();
  assert.match(await out.inputValue(),/3:1 \(large text\)[\s\S]*Meets/);
  await p.locator('#f-size').fill('18.666667px');await p.locator('#f-bold').selectOption('yes');await p.locator('#tool-run').click();
  assert.match(await out.inputValue(),/3:1 \(large text\)[\s\S]*Meets/);
  await p.locator('#f-back').fill('rgba(255, 255, 255, 0.95)');await p.locator('#tool-run').click();
  assert.match(await p.locator('#tool-status').innerText(),/Alpha must be fully opaque/);
  assert.ok(await out.isHidden());
  assert.equal(await p.evaluate(()=>window.runs),2);
  assert.match(await p.innerText('#size-boundary'),/18pt.*24px.*14pt.*18⅔px/);
  await p.locator('#f-back').fill('#ffffff');
  for(const [size,bold,passes] of [['14pt','yes',true],['13.999999pt','yes',false],
    ['18.66px','yes',false],['14pt','no',false],['17.999999pt','no',false],['18pt','no',true]]){
    await p.locator('#f-size').fill(size);await p.locator('#f-bold').selectOption(bold);
    await p.locator('#tool-run').click();
    assert.match(await out.inputValue(),passes?/3:1 \(large text\)[\s\S]*Meets/:/4\.5:1 \(non-large text\)[\s\S]*Below/);
  }
  const before=await p.evaluate(()=>window.runs);
  p.once("dialog",dialog=>dialog.accept());
  for(const [id,expected] of [
    ['darkError',/5\.283258:1[\s\S]*#e69783[\s\S]*#5a2619/],
    ['lightError',/4\.950542:1[\s\S]*#994a37[\s\S]*#ffdfd6 \(out of gamut/],
    ['fallbackError',/3\.514459:1[\s\S]*Below/]
  ]){
    await p.locator('[data-kit-demo="'+id+'"]').click();
    assert.match(await out.inputValue(),expected);
  }
  assert.equal(await p.evaluate(()=>window.runs),before);
  await p.fill('#f-text','oklch(0.75 25% 35deg / 100%)');
  await p.fill('#f-back','oklch(.34 .08 35)');
  await p.click('#tool-run');
  assert.match(await out.inputValue(),/5\.283258:1/);
  await p.fill('#f-text','oklch(.2 .1 0 / 0.5)');await p.click('#tool-run');
  assert.ok(await out.isHidden());assert.match(await p.innerText('#tool-status'),/fully opaque/);
  p.once('dialog',dialog=>dialog.accept());
  await p.locator('[data-kit-demo="darkError"]').click();
  assert.match(await out.inputValue(),/5\.283258:1/);
  await p.fill('#f-text','#000');
  await p.locator('#f-size').fill('14ptpx');await p.locator('#tool-run').click();
  assert.ok(await out.isHidden());
  assert.match(await p.innerText('#tool-status'),/Font size/);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),360);
  assert.deepEqual(blocked,[]);
  console.log('Live 360px bilingual discovery, keyboard example, browser-computed RGB/px pasted offline, pt boundaries, threshold and alpha guards, no background requests.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
