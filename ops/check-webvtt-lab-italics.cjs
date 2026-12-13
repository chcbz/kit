'use strict';
// Run with a Playwright module path and the extracted webvtt-lab directory.
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const pw=require(process.argv[2]||'playwright'),dir=path.resolve(process.argv[3]);
(async()=>{
 for(const engine of ['chromium','firefox']){
  const b=await pw[engine].launch({executablePath:engine==='firefox'?process.env.KIT_FIREFOX:undefined});
  try{
   const p=await b.newPage({viewport:{width:320,height:720},offline:true});
   p.setDefaultTimeout(5000);
   const requests=[],errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   await p.route(/^https?:/,r=>{requests.push(r.request().url());return r.abort()});
   await p.goto(pathToFileURL(path.join(dir,'index.html')).href);
   const scan=async file=>{
    await p.setInputFiles('#file',file);
    assert.match(await p.innerText('#result'),/Inputs changed/);
    await p.click('#italics');
    await p.waitForSelector('#italics:enabled');
    return p.innerText('#result');
   };
   const track=body=>({name:'private-track.vtt',mimeType:'text/vtt',buffer:Buffer.from(body)});
   for(const [name,m,l,kind] of [['markup',1,0,'markup'],['literal',0,1,'literal tag text']]){
    const out=await scan(path.join(dir,'italics-'+name+'.vtt'));
    assert(out.includes('With italic elements: '+m+'. With literal tag text: '+l+'. Both: 0.'),out);
    assert(out.endsWith('Cue 1 at 1000 ms: '+kind+'.'),out);
   }
   const mixed='WEBVTT\n\nprivate-id\n00:00.000 --> 00:01.000\nplain\n\n00:01.500 --> 00:02.000\n<i>private words</i> &lt;/I&gt;\n';
   const result=await scan(track(mixed));
   assert.match(result,/Native cues: 2\.[\s\S]*elements: 1\. With literal tag text: 1\. Both: 1\.[\s\S]*Cue 2 at 1500 ms: both\./);
   assert.doesNotMatch(result,/private|Cue 1 at/);
   assert.match(await scan(track('WEBVTT\n\n')),/No native cues loaded/);
   assert.match(await scan(track('not WebVTT')),/does not start/);
   assert.match(await scan(track('X'.repeat(1048577))),/1 MiB/);
   await p.click('#id-demo');await p.waitForSelector('#id-demo:enabled');
   assert.match(await p.innerText('#result'),/Matching positions: 1, 2/);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
   console.log(engine,b.version(),'offline: paired tracks, mixed case, redaction, invalid/oversized, repeated IDs passed');
  }finally{await b.close()}
 }
})();
