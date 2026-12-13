'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const base=path.join(__dirname,'../public/caption-preflight');
const {execFileSync,spawn}=require('node:child_process');
const temp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'kit-vtt-'));
(async()=>{
 const pack=path.join(base,'webvtt-clock.zip');
 if(process.argv.includes('--live')){
  const response=await fetch('https://kit.chcbz.net/caption-preflight/webvtt-clock.zip',{redirect:'error'});
  assert.equal(response.status,200);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()),fs.readFileSync(pack));
 }
 execFileSync('python3.11',['-m','zipfile','-e',pack,temp]);
 assert.deepEqual(fs.readdirSync(temp).sort(),['README.txt','captions-example.vtt','clock.webm','index.html']);
 assert.deepEqual(fs.readFileSync(path.join(temp,'captions-example.vtt')),fs.readFileSync(path.join(base,'captions-example.vtt')));
 const server=spawn('python3.11',['-u','-m','http.server','0','--bind','127.0.0.1'],{cwd:temp});
 try{
  const line=await new Promise((ok,fail)=>{server.stdout.once('data',b=>ok(String(b)));server.once('error',fail);server.once('exit',()=>fail(Error('Preview exited')));});
  const url='http://127.0.0.1:'+line.match(/port (\d+)/)[1]+'/';
  const browser=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
  try{
   const page=await browser.newPage({viewport:{width:360,height:640}});
   page.setDefaultTimeout(5000);
   await page.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
   const track=page.waitForResponse(url+'captions-example.vtt');
   await page.goto(url);
   assert.match((await track).headers()['content-type'],/^text\/vtt/);
   await page.waitForFunction(()=>document.querySelector('track').readyState===2&&document.querySelector('video').readyState>=2);
   const sample=await page.evaluate(async()=>{
    const v=document.querySelector('video'),t=v.textTracks[0];
    async function play(mode,points){
     t.mode=mode;
     v.muted=true;
     const result=[];
     const completed=new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Playback stalled')),9000);
      v.onended=()=>{clearTimeout(timer);resolve();};
      function frame(_,info){
       if(info.mediaTime>=points[result.length]){
        if(info.mediaTime-points[result.length]>.3){reject(Error('Missed sample'));return;}
        result.push(Array.from(t.activeCues||[],c=>c.text));
       }
       if(result.length<points.length)v.requestVideoFrameCallback(frame);
      }
      v.requestVideoFrameCallback(frame);
     });
     await v.play();await completed;
     return result;
    }
    const enabled=await play('showing',[.5,2,3.5]);
    const [disabled]=await play('disabled',[2]);
    return {duration:v.duration,enabled,disabled,width:document.documentElement.scrollWidth};
   });
   assert.deepEqual(sample,{duration:4,enabled:[[],['Welcome!'],[]],disabled:[],width:360});
   console.log(sample);
  }finally{await browser.close();}
 }finally{server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(temp,{recursive:true,force:true}));
