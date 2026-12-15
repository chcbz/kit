'use strict';
// Intercept every request. No live hits, uploads or analytics during the sweep.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
const host='https://kit.chcbz.net',base=path.resolve(process.env.KIT_TEST_PORTAL_OUT||'public');
const roots=[process.argv[4],base].filter(Boolean).map(p=>path.resolve(p));
function local(u){
 const key=u.pathname.slice(1)+(u.pathname.endsWith('/')?'index.html':'');
 for(const root of roots){
  const f=path.resolve(root,key);
  if(f.startsWith(root+path.sep)&&fs.existsSync(f))return f;
 }
}
let urls=JSON.parse(fs.readFileSync(base+'/portal-assets/tools-manifest.json')).map(({slug})=>new URL('/'+slug+'/',host))
 .filter(u=>fs.readFileSync(local(u),'utf8').includes('class="tool-input-link"'));
if(process.env.KIT_ENTRY_PATHS){
 const picks=new Set(process.env.KIT_ENTRY_PATHS.split(','));
 urls=urls.filter(u=>picks.has(u.pathname));assert.equal(urls.length,picks.size);
}
assert(urls.length>0);
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 const errors=[],stats=[];let next=0;
 try{
  const c=await b.newContext({viewport:{width:320,height:640},serviceWorkers:'block'});
  await c.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  await c.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==host||r.request().method()!=='GET'||u.pathname.includes('analytics')||u.pathname.startsWith('/api/'))return r.abort();
   const f=local(u);
   return f?r.fulfill({path:f}):r.abort();
  });
  async function worker(){
   const p=await c.newPage();
   p.on('pageerror',e=>errors.push([p.url(),e.message]));
   const end=Math.min(next+40,urls.length);
   while(next<end){
    const u=urls[next++];
    try{
     await p.goto(u.href,{timeout:30000});
     const result=await p.evaluate(()=>{
      const one=q=>{const all=document.querySelectorAll(q);if(all.length!==1)throw Error(q+': '+all.length);return all[0];};
      const a=one('.tool-input-link'),heading=one('#input-heading'),run=one('#tool-quick-example'),panel=one('#tool-result');
      const y=Math.round(a.getBoundingClientRect().top),formY=Math.round(heading.getBoundingClientRect().top);
      let events=0;one('main').addEventListener('kit:real-tool-run',()=>events++);
      a.click();
      if(document.activeElement!==heading||heading.getBoundingClientRect().top>40)throw Error('input focus');
      run.click();
      if(panel.hidden||!one('#tool-output').value)throw Error('sample: '+one('#tool-status').textContent.slice(0,100));
      if(events)throw Error('fictional run emitted real event');
      if(document.documentElement.scrollWidth>innerWidth)throw Error('overflow '+document.documentElement.scrollWidth);
      const edited=one('#tool-form').querySelector('textarea[data-field],input[type=text][data-field]');
      if(edited){
       edited.value='synthetic edit';edited.dispatchEvent(new Event('input',{bubbles:true}));
       run.addEventListener('click',ev=>ev.preventDefault(),{once:true});
       run.click();
       if(edited.value!=='synthetic edit')throw Error('draft overwritten');
      }
      return [y,formY,!!edited];
     });
     stats.push(result);
    }catch(e){errors.push([u.pathname,e.message.slice(0,150)]);}
    if((stats.length+errors.length)%100===0)console.log('Checked',stats.length,'errors',errors.length);
   }
   await p.close();
  }
  while(next<urls.length)await worker();
 }finally{await b.close();}
 console.log(JSON.stringify({total:urls.length,passed:stats.length,firstScreen:stats.filter(x=>x[0]<640).length,draftChecks:stats.filter(x=>x[2]).length,errors}));
 assert.equal(errors.length,0);
})().catch(e=>{console.error(e);process.exitCode=1;});
