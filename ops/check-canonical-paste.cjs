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
   if(u.origin!==host||/analytics|\/api\//.test(u.pathname))return route.abort();
   const f=stage+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   return stage&&fs.existsSync(f)?route.fulfill({path:f}):route.continue();
  });
  p.on("pageerror",console.error);
  await p.goto(host+'/tools/canonical-header-html-conflict-check/');
  await p.context().setOffline(true);
  const requests=[];p.on('request',r=>requests.push(r.url()));
  const paste=(key,text,all=true)=>p.locator('#f-'+key).evaluate((e,[s,all])=>{
   if(all)e.select();else e.setSelectionRange(0,0);
   const c=new DataTransfer();c.setData('text/plain',s);
   return !e.dispatchEvent(new ClipboardEvent('paste',{clipboardData:c,bubbles:true,cancelable:true}));
  },[text,all]);
  const tag='<link rel="canonical" href="/shop?a=1&amp;b=2">';
  const source='<!doctype html><html><head>'+tag+'<script>window.ran=true</script></head><body><img src="https://media.invalid/photo"><link rel="canonical" href="/ignored"></body></html>';
  const line='Link: <https://shop.invalid/shop>; rel="canonical"';
  await p.fill('#f-url','https://shop.invalid/shop');
  assert(await paste('html',source));
  assert.equal(await p.inputValue('#f-html'),'/shop?a=1&b=2');
  assert(await paste('links','HTTP/2 200\r\nSet-Cookie: private=hidden\r\n'+line+'\r\n'));
  assert.equal(await p.inputValue('#f-links'),line);
  await p.click('#tool-run');
  assert.match(await p.inputValue('#tool-output'),/distinct targets: 2/);
  assert.doesNotMatch(await p.inputValue('#tool-output'),/shop|private/);
  assert(await paste('links','Set-Cookie: private=hidden\n'+line));
  assert.equal(await p.inputValue('#f-links'),line);
  assert.match(await p.textContent('#canonical-status-links'),/Remove sensitive/);
  assert(await paste('links','HTTP/2 301\n'+line));
  assert.equal(await p.inputValue('#f-links'),line);
  assert.match(await p.textContent('#canonical-status-links'),/200/);
  assert(await p.isHidden('#tool-result'));
  assert(await paste('html','<base href="https://shop.invalid/">'+tag));
  assert.match(await p.textContent('#canonical-status-html'),/base URL/);
  assert(await paste('html',tag,false));
  assert.match(await p.textContent('#canonical-status-html'),/Select all/);
  assert.equal(await paste('html','/shop'),false);
  assert.equal(await paste('links','<https://shop.invalid/shop>; rel=canonical'),false);
  assert(await paste('html','<link rel=canonical href="/shop">'));
  await p.click('#tool-run');
  assert.match(await p.inputValue('#tool-output'),/distinct targets: 1/);
  await p.setInputFiles('#canonical-file-html',{name:'head.html',mimeType:'text/html',buffer:Buffer.from(source)});
  await p.waitForFunction(()=>document.querySelector('#f-html').value==='/shop?a=1&b=2');
  assert.equal(await p.evaluate(()=>window.ran),undefined);
  assert.deepEqual(requests,[]);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log('320px offline: paste, extraction, redaction, base, redirects, selection, plain values and file import passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
