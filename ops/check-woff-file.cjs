'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:710},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  const host='https://kit.chcbz.net',stage=process.argv[4];
  p.setDefaultTimeout(4500);
  await p.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(route.request().method()!=='GET')return route.abort();
   if(u.origin!==host||/analytics|\/api\//.test(u.pathname))return route.abort();
   const f=stage+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   return stage&&fs.existsSync(f)?route.fulfill({path:f}):route.continue();
  });
  p.on("pageerror",console.error);
  await p.goto(host+'/tools/sfnt-directory-search-field-review/');
  const path='/tools/woff2-header-length-readback/';
  await p.click('a[href="'+path+'"]');
  await p.waitForURL(host+path);
  await p.context().setOffline(true);
  const picker=p.locator('#woff-file:enabled'),status=p.locator('#woff-status');
  const font=fs.readFileSync(process.argv[5]);
  assert.equal(font.readUInt32BE(8),font.length);
  await p.evaluate(()=>{window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
  for(const [value,expected] of [
    ['1008813135',/3C 21 44 4F.*<!DO.*HTML/],
    ['OTS parsing error: invalid sfntVersion: 1008821359',/3C 21 64 6F.*<!do.*HTML/],
    ['1986359923',/76 65 72 73.*vers.*Possible Git LFS/],['1702391919',/expo.*JavaScript/],['2001684018',/wOF2.*WOFF2/],
    ['4294967295',/FF FF FF FF/],['65536',/00 01 00 00.*OpenType/],
    ['4294967296',/Enter a decimal/],['-5',/Enter a decimal/],['1e3',/Enter a decimal/],['',/^$/]
  ]){
    await p.fill('#woff-ots',value);
    assert.match(await p.textContent('#woff-decoded'),expected);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  const msg='OTS parsing error: invalid sfntVersion: 1008813135';
  for(const [text,want] of [
    ['app.js:456 Failed to decode downloaded font: https://example.org/private.woff2?key=123\n'+msg,'1008813135'],
    ['1986359923','1986359923'],[msg+'\n'+' '.repeat(110)+msg,''],[msg+'e5',''],['a'.repeat(8200)+msg,''],['https://example.org/private.woff2','']
  ]){
    const value=await p.evaluate(text=>{
      const c=document.querySelector('#woff-ots'),data=new DataTransfer();
      data.setData('text/plain',text);
      const event=new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:data});
      c.dispatchEvent(event);
      return [c.value,event.defaultPrevented];
    },text);
    assert.deepEqual(value,[want,true]);
    const result=await p.textContent('#woff-decoded');
    assert.doesNotMatch(result,/private|example\.org/);
    assert.match(result,!want?/Paste one/:want==='1986359923'?/Git LFS/:/HTML/);
  }
  assert.equal(await p.evaluate(()=>window.runs),0);
  async function select(buffer){
    await picker.setInputFiles({name:'test.woff2',mimeType:'font/woff2',buffer});
  }
  for(const [buffer,delta] of [[font,'0'],[font.subarray(0,-28),'+28'],[Buffer.concat([font,Buffer.alloc(4)]),'-4']]){
    await select(buffer);
    await status.filter({hasText:'loaded locally'}).waitFor();
    assert.equal(await p.inputValue('#f-tables'),String(font.readUInt16BE(12)));
    assert.equal(await p.inputValue('#f-compressed'),String(font.readUInt32BE(20)));
    assert.equal(await p.inputValue('#f-observed'),String(buffer.length));
    await p.click('#tool-run');
    assert((await p.inputValue('#tool-output')).includes('length: '+delta+' bytes.'));
  }
  assert.equal(await p.evaluate(()=>window.runs),3);
  for(const [bytes,msg] of [[font.subarray(0,47),'Incomplete'],[Buffer.alloc(60),'signature']]){
    await select(bytes);
    await status.filter({hasText:msg}).waitFor();
    assert(await p.isDisabled('#tool-run'));
    assert.equal(await p.inputValue('#f-length'),String(font.length));
    assert.equal(await p.inputValue('#tool-output'),'');
  }
  for(const [body,expected] of [['version https://git-lfs.github.com/spec/v1\noid sha256:'+ '0'.repeat(64)+'\nsize 20612\n',/1986359923.*Git LFS pointer header/],['<!DOCTYPE html><title>Not found</title>',/1008813135.*HTML/],['export default "a.woff2";',/1702391919.*JavaScript/]]){
    await select(Buffer.from(body));
    await status.filter({hasText:expected}).waitFor();
    assert(await p.isDisabled('#tool-run'));
    assert.equal(await p.inputValue('#tool-output'),'');
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  for(const [compressed,pattern] of [[97,/directory cannot fit/],[96,/minimum fits/]]){
    const sample=Buffer.alloc(148);sample.write('wOF2');sample.writeUInt32BE(148,8);
    sample.writeUInt16BE(2,12);sample.writeUInt32BE(compressed,20);
    await select(sample);await status.filter({hasText:'loaded locally'}).waitFor();
    assert.equal(await p.inputValue('#f-tables'),'2');
    await p.click('#tool-run');
    assert.match(await p.inputValue('#tool-output'),pattern);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await p.fill('#f-length','123');
  assert(await p.isEnabled('#tool-run'));
  const compareFile=(id,buffer)=>p.setInputFiles(id,{name:'PRIVATE.woff2',mimeType:'font/woff2',buffer});
  const pair=p.locator('#woff-comparison'),before=await p.evaluate(()=>window.runs);
  const html=Buffer.from('<!doctype html>PRIVATE');
  await compareFile('#woff-original',html);await compareFile('#woff-copy',html);
  await p.click('#woff-compare');await p.waitForSelector('#woff-compare:enabled');
  assert.match(await pair.innerText(),/Original: possible HTML.*Download: possible HTML/);
  await compareFile('#woff-original',font);
  await p.evaluate(()=>document.getElementById('woff-compare').click());
  await p.waitForSelector('#woff-compare:enabled');
  assert.equal(await p.evaluate(()=>window.runs),before);
  await p.click('#woff-compare');await p.waitForSelector('#woff-compare:enabled');
  assert.match(await pair.innerText(),/Download: possible HTML.*offset 0/);
  assert.doesNotMatch(await pair.innerText(),/PRIVATE/);
  assert.equal(await p.evaluate(()=>window.runs),before+1);
  await p.click('#woff-reset');assert.equal(await pair.innerText(),'');
  await p.evaluate(()=>{
    const read=Blob.prototype.arrayBuffer;
    Blob.prototype.arrayBuffer=function(){return new Promise(resolve=>{window.release=()=>resolve(read.call(this));});};
  });
  await select(font);
  await p.waitForFunction(()=>!!window.release);
  await p.fill('#f-length','456');
  await p.evaluate(()=>window.release());
  await p.waitForTimeout(100);
  assert.equal(await p.inputValue('#f-length'),'456');
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log('WOFF2 offline, intact/short/extra, invalid and stale reads passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
