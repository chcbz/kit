'use strict';
// Usage: node ops/render-vtt-placement.cjs PLAYWRIGHT CHROMIUM FFMPEG OUTPUT_DIR
const {chromium}=require(process.argv[2]),fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
require('../tools/bulk/free-stream-delivery.js');
const tool=KitPack.find(t=>t.id==='webvtt-export-cue-preservation-review');
const input=tool.quickDemos.settingsRemoved;
const cases=[{...input,layout:'no',payload:'yes'},{...input,payload:'yes'},{...tool.quickDemos.settingsRetained,payload:'yes'}];
const counts=cases.map(data=>Number(tool.run(data).match(/Findings: (\d+)/)[1]));
assert.deepEqual(counts,[0,1,0]);
assert.match(tool.reviewCsv(cases[1]),/4,4,cue_placement_removed/);
assert.equal(input.before.replace(' line:10% align:start',''),input.after);
const output=process.argv[5],frames=[];
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
 const page=await b.newPage();
 await page.setContent('<canvas width="540" height="960"></canvas>');
 for(let i=0;i<200;i++){
 const data=await page.evaluate(({i,counts})=>{
 const c=document.querySelector('canvas'),g=c.getContext('2d');
 const ink='#122b38',teal='#006657',rust='#983810',paper='#faf8ef';
 function box(x,y,w,h,fill,r=16){
  g.fillStyle=fill;g.beginPath();g.roundRect(x,y,w,h,r);g.fill();
 }
 function txt(x,y,text,size,color=ink,weight=700,mono=false){
  g.font=weight+' '+size+'px '+(mono?'monospace':'sans-serif');
  if(g.measureText(text).width>518-x)throw Error(text);
  g.fillStyle=color;g.fillText(text,x,y);
 }
 const k=Math.floor(i/50);
 box(0,0,540,960,paper,0);
 txt(32,67,'KIT   /   WEBVTT',22,teal);
 txt(424,67,'0'+(k+1)+' / 04',20,teal);
 box(32,92,476,6,'#d4dcd8',3);
 box(32,92,476*(i+1)/200,6,teal,3);
 const titles=[['Same words.','Same position?'],['Text and time','both match.'],['Check placement','on line 4.'],['Keep both','settings.']];
 titles[k].forEach((s,j)=>txt(32,177+j*55,s,46));
 const card=(y,source,missing)=>{
  box(32,y,476,184,ink);
  txt(54,y+34,source?'ORIGINAL':'EXPORT',18,'#9cecd7');
  txt(54,y+70,'00:12.000 --> 00:15.000',24,'#ffffff',400,true);
  const accent=missing?'#ffcca5':'#c4ef9a';
  if(!source||k===0)box(50,y+84,420,39,accent,6);
  txt(57,y+112,missing?'(no placement settings)':'line:10% align:start',23,source&&k!==0?'#ffffff':ink,700,true);
  txt(54,y+158,'Fictional sign',25,'#ffffff',400);
 };
 card(270,true,false);card(470,false,k!==3);
 const label=['What disappeared?','Placement off: '+counts[0]+' findings','Placement on: '+counts[1]+' finding','Placement on: '+counts[2]+' findings'][k];
 const notes=[['Follow the timing line,','not just the caption text.'],['The text check alone misses','the two removed settings.'],['Line and alignment are gone.','Compare both timing lines.'],['Now test the actual player.','A file match is not playback.']];
 txt(32,727,label,32,k===2?rust:teal);
 notes[k].forEach((s,j)=>txt(32,775+j*36,s,26,ink,400));
 txt(32,899,'kit.chcbz.net   /   Fictional cue',21,teal);
 return c.toDataURL('image/jpeg',0.96).split(',')[1];
 },{i,counts});
 frames.push(Buffer.from(data,'base64'));
 }
 }finally{await b.close()}
 fs.writeFileSync(path.join(output,'vtt-placement.jpg'),frames[35]);
 const result=spawnSync(process.argv[4],['-loglevel','error','-y','-f','image2pipe','-framerate','10','-vcodec','mjpeg','-i','pipe:0','-an','-c:v','libvpx-vp9','-threads','2','-speed','5','-crf','26','-b:v','0','-pix_fmt','yuv420p',path.join(output,'vtt-placement.webm')],{input:Buffer.concat(frames)});
 if(result.status)throw Error(result.stderr.toString());
 if(result.error)throw result.error;
})().catch(e=>{console.error(e);process.exitCode=1});
