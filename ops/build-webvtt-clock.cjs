'use strict';
// node ops/build-webvtt-clock.cjs PLAYWRIGHT CHROMIUM FFMPEG
const {chromium}=require(process.argv[2]);
const path=require('node:path'),fs=require('node:fs'),{execFileSync}=require('node:child_process');
const dir=path.join(__dirname,'../public/caption-preflight');
const html=`<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>WebVTT timing test</title>
<main>
<h1>Check the English track</h1>
<video controls playsinline width="640" style="max-width:100%" src="clock.webm">
  <track kind="captions" src="captions-example.vtt" srclang="en" label="English" default>
</video>
<p>This silent four-second video has a clock and a highlighted interval from 1 to 3 seconds.
Turn on English captions. At 0.5 seconds expect no cue, at 2 seconds expect “Welcome!”, and at 3.5 seconds expect no cue.
Replay with captions off: the clock and highlight remain, but the words disappear.</p>
<p>If playback works but the cue is missing, check the track request. A local file URL may restrict separate tracks.
Use the HTTP preview described in README.txt.</p>
</main>
</html>
`;
const readme=`Extract the three demo files into a new folder. In that folder only, run:
python3 -m http.server 8000 --bind 127.0.0.1
Open http://127.0.0.1:8000/ in a browser with VP9 WebM playback.
Stop the preview with Ctrl+C. No internet connection is needed.

The video is silent and contains no burned-in captions. Use the native captions menu.
The track should be served as text/vtt. Replace just captions-example.vtt to try another
WebVTT track, keeping a cue within the first four seconds. Reload with cache disabled.
This tests the player and delivery path, not the accuracy of a transcript.
`;
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 const frames=[];
 try{
  const p=await browser.newPage({viewport:{width:1200,height:630}});
  await p.setContent('<style>body{margin:0}</style><canvas width="640" height="360"></canvas>');
  for(let i=0;i<40;i++){
   const jpeg=await p.evaluate(i=>{
    const canvas=document.querySelector('canvas'),c=canvas.getContext('2d');
    const active=i>=10&&i<30;
    c.fillStyle='#102f31';c.fillRect(0,0,640,360);
    c.textAlign='center';c.fillStyle='#faf5ec';c.font='bold 24px sans-serif';c.fillText('WEBVTT   /   4 SECOND TEST',320,52);
    c.font='bold 64px monospace';c.fillStyle=active?'#a4efcd':'#faf5ec';c.fillText((i/10).toFixed(1)+' s',320,139);
    c.fillStyle='#517172';c.fillRect(60,184,520,14);
    c.fillStyle=active?'#a4efcd':'#829d98';c.fillRect(190,184,260,14);
    c.fillStyle='#faf5ec';c.fillRect(58+13*i,174,4,34);
    c.font='20px sans-serif';for(let j=0;j<=4;j++)c.fillText(j+' s',60+j*130,236);
    return canvas.toDataURL('image/jpeg',0.95).split(',')[1];
   },i);
   frames.push(Buffer.from(jpeg,'base64'));
  }
  await p.setContent(`<style>body{margin:62px 74px;background:#102f31;color:#faf5ec;font:30px "DejaVu Sans",sans-serif}b{color:#a4efcd}h1{font-size:60px;letter-spacing:-2px;margin:30px 0 46px}section{display:flex;justify-content:space-between;text-align:center}div{width:31%;padding:28px 0;border-radius:18px;background:#234749}strong{display:block;font-size:42px;margin-top:20px}div:nth-child(2){background:#a4efcd;color:#102f31}footer{margin-top:54px;font-size:27px}</style>
  <b>KIT / CAPTION PREFLIGHT</b><h1>Test WebVTT in four seconds</h1>
  <section><div>0.5 s<strong>No cue</strong></div><div>2.0 s<strong>Welcome!</strong></div><div>3.5 s<strong>No cue</strong></div></section>
  <footer>HTML + WebM + a separate English track &nbsp; · &nbsp; kit.chcbz.net</footer>`);
  await p.screenshot({path:path.join(dir,'webvtt-clock.png')});
 }finally{await browser.close();}
 const temp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'kit-clock-'));
 try{
 execFileSync(process.argv[4],['-loglevel','error','-f','image2pipe','-framerate','10','-vcodec','mjpeg','-i','pipe:0','-an','-c:v','libvpx-vp9','-threads','2','-speed','5','-crf','26','-b:v','0','-pix_fmt','yuv420p','-f','webm','-y',path.join(temp,'clock.webm')],{input:Buffer.concat(frames)});
 execFileSync('python3.11',['-c',`import sys,json,zipfile,pathlib
base=pathlib.Path(sys.argv[1])
files=json.load(sys.stdin)
with zipfile.ZipFile(base/'webvtt-clock.zip','w') as z:
 for name,data in files.items():
  z.writestr(zipfile.ZipInfo(name),data if data else ((pathlib.Path(sys.argv[2]) if name=='clock.webm' else base)/name).read_bytes(),compress_type=zipfile.ZIP_DEFLATED)
`,dir,temp],{input:JSON.stringify({'index.html':html,'README.txt':readme,'clock.webm':null,'captions-example.vtt':null})});
 }finally{fs.rmSync(temp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
