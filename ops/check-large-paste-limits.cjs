'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
const origin='https://kit.chcbz.net';
const base=path.resolve(process.env.KIT_TEST_PORTAL_OUT||'public');
const tools=path.join(base,'tools');
const candidates=[];
for(const slug of fs.readdirSync(tools)){
 const file=path.join(tools,slug,'index.html');
 if(!fs.existsSync(file))continue;
 const html=fs.readFileSync(file,'utf8');
 assert.doesNotMatch(html,/<textarea[^>]*\smaxlength=/i,slug+' still clips pasted text');
 assert.doesNotMatch(html,/<input [^>]*data-field=[^>]* maxlength=/i,slug+' clips a single line');
 const limits=Array.from(html.matchAll(/<(input|textarea) [^>]*data-kit-text-limit="(\d+)"/g));
 if(limits.some(([,kind,n])=>(!process.env.KIT_CHECK_SINGLE_LINE||kind==='input')&&
    (!process.env.KIT_CHECK_SHORT_LIMITS||Number(n)<50000)))candidates.push(slug);
}
assert.ok(candidates.length>0);
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 const tested=new Set(),errors=[];
 let checked=0,finished=0;
 try{
  const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width:360,height:640}});
  await ctx.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  await ctx.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==origin||u.pathname.startsWith('/api/')||r.request().method()!=='GET')return r.abort();
   if(!process.env.KIT_TEST_PORTAL_OUT)return r.continue();
   const rel=u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   const file=path.resolve(base,'.'+rel);
   if(!file.startsWith(base+path.sep)||!fs.existsSync(file))return r.abort();
   return r.fulfill({path:file});
  });
  const p=await ctx.newPage();p.setDefaultTimeout(6000);
  for(const slug of candidates){
   const url=origin+'/tools/'+slug+'/';
   try{
    await p.goto(url);
    const fields=await p.evaluate(single=>{
     if(!document.querySelector('#tool-run:enabled'))throw Error('runner not ready');
     window.realRuns=0;
     document.addEventListener('kit:real-tool-run',()=>window.realRuns++,true);
     return Array.from(document.querySelectorAll(single?'input[data-kit-text-limit]':'[data-kit-text-limit]'),el=>[el.id,Number(el.dataset.kitTextLimit)]);
    },!!process.env.KIT_CHECK_SINGLE_LINE);
    assert.ok(fields.length);
    for(const [id,n] of fields){
     const keyboard=!tested.has(n);
     if(keyboard){
      await p.evaluate(id=>{
       const el=document.getElementById(id);
       for(let d=el.closest('details');d;d=d.parentElement.closest('details'))d.open=true;
       el.focus();el.select();
       if(document.activeElement!==el)throw Error('cannot focus '+id);
      },id);
      await p.keyboard.insertText('x'.repeat(n)+'Z');
     }
     const state=await p.evaluate(([id,n,keyboard])=>{
      const el=document.getElementById(id);
      if(!keyboard){el.value='x'.repeat(n)+'Z';el.dispatchEvent(new Event('input',{bubbles:true}));}
      const form=el.form;
      form.noValidate=true;
      form.requestSubmit(document.querySelector('#tool-run'));
      const result=document.querySelector('#tool-result');
      const status=document.querySelector('#tool-status').textContent;
      const state=[el.value.length,el.value.endsWith('Z'),result.hidden,document.querySelector('#tool-output').value.length,window.realRuns,status];
      el.value='';el.dispatchEvent(new Event('input',{bubbles:true}));
      return state;
     },[id,n,keyboard]);
     assert.deepEqual(state.slice(0,5),[n+1,true,true,0,0],id+' '+JSON.stringify(state));
     assert.match(state[5],/Input exceeds .*No partial result/,id);
     tested.add(n);checked++;
    }
   }catch(e){errors.push([slug,e.message.slice(0,230)]);console.error(errors.at(-1));}
   if(++finished%100===0)console.log(finished,'pages checked');
  }
  // Native insertion previously clipped 10000 to 1000 and reported a match.
  await p.goto(origin+'/tools/bigquery-ndjson-physical-record-review/');
  await p.fill('#f-json',Array(1000).fill('{}').join('\n'));
  for(const count of ['1000','10000','1001']){
   await p.fill('#f-expectedCount','');
   await p.focus('#f-expectedCount');
   await p.keyboard.insertText(count);
   await p.click('#tool-run');
   assert.equal(await p.inputValue('#f-expectedCount'),count);
   const report=await p.inputValue('#tool-output');
   if(count==='10000'){
    assert.equal(report,'');
    assert.match(await p.innerText('#tool-status'),/No partial result/);
    assert(await p.isHidden('#tool-result'));
   }else assert.match(report,count==='1000'?/matches the supplied count/:/expected 1001 object lines/);
  }
  console.log({pages:candidates.length,checked,keyboardLimits:tested.size,errors:errors.length});
  assert.equal(errors.length,0);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
