'use strict';
// node ops/render-orbit-print.cjs PLAYWRIGHT CHROMIUM FFMPEG OUTPUT_DIRECTORY [preview]
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]),{spawnSync}=require('node:child_process');
const api=require('../public/print-size-check/collection-brief.js');
const csv=fs.readFileSync(path.join(__dirname,'../public/print-size-check/collection-dimensions-template.csv'),'utf8');
const data=api.summarize(csv);
assert.deepEqual(data.preview.filter(v=>v.line!==3),[{line:2,sameShape:true,fillAt300:true},{line:4,sameShape:false,fillAt300:true}]);
assert.equal(csv.split(/\r?\n/)[1],'Fern (example),3000,4500,8,12,in');
assert.equal(csv.split(/\r?\n/)[3],'Orbit (example),3000,3000,8,10,in');
const dir=process.argv[5],preview=process.argv[6]==='preview';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 const frames=[];
 try{
  const p=await b.newPage();
  await p.setContent('<canvas width="540" height="960"></canvas>');
  for(const i of preview?[30,70,119,189]:Array.from({length:200},(_,n)=>n)){
   const encoded=await p.evaluate(i=>{
    const c=document.querySelector('canvas'),g=c.getContext('2d');
    const ink='#102d39',green='#006355',red='#9d361d',paper='#fbf6e9';
    const k=i<40?0:i<80?1:i<140?2:3;
    const t=Math.max(0,Math.min(1,(i-[0,40,80,140][k])/18)),ease=t*t*(3-2*t);
    function box(x,y,w,h,color){g.fillStyle=color;g.fillRect(x,y,w,h)}
    function disk(x,y,r,color){g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fillStyle=color;g.fill()}
    function label(s,y,size,color=ink,bold=700){
     g.font=bold+' '+size+'px sans-serif';g.textAlign='center';g.fillStyle=color;
     if(g.measureText(s).width>492)throw Error(s+' '+g.measureText(s).width);
     g.fillText(s,270,y);
    }
    box(0,0,540,960,paper);
    for(let j=0;j<4;j++)box(36+119*j,39,110,6,j<=k?green:'#d6d6c9');
    label(['PRINT SIZE CHECK','01   /   FERN    •    8 × 12 IN','02   /   ORBIT    •    8 × 10 IN','03   /   ORBIT    •    8 × 10 IN'][k],88,21,green);
    label(['300 PPI. Still cropped?','Matching shape','Fill the frame','Keep the whole image'][k],153,35);
    const center=403;
    if(k===1){
     box(140,208,260,390,'#124e47');
     disk(296,378,89,'#ffd48c');
     g.save();g.translate(257,559);g.rotate(.13);g.strokeStyle='#dbf4aa';g.lineWidth=4;
     g.beginPath();g.moveTo(0,5);g.lineTo(0,-307);g.stroke();
     for(let n=0;n<10;n++)for(const d of [-1,1]){
      g.beginPath();g.moveTo(0,-28*n);const w=(97-7*n)*d;
      g.quadraticCurveTo(w,-28*n-10,w,-28*n-64);
      g.quadraticCurveTo(w*.22,-28*n-54,0,-28*n);
      g.fillStyle=n%2?'#a0deb5':'#d0f3ab';g.fill();
     }g.restore();
    }else{
     const scale=k===3?1-.2*ease:1;
     if(k===3)box(110,203,320,400,'white');
     g.save();if(k===3){g.beginPath();g.rect(110,203,320,400);g.clip()}g.translate(270,center);g.scale(scale,scale);g.translate(-200,-200);
     box(0,0,400,400,'#122b4c');
     for(let n=1;n<=65;n++)disk(8+n*83%384,8+n*n*53%384,n%3*.5+.8,'#ffedcf');
     for(const r of [85,136,181]){
      g.beginPath();g.arc(200,200,r,0,Math.PI*2);g.strokeStyle='#a0bfce';g.lineWidth=1.6;g.stroke();
     }
     disk(200,200,56,'#ffc265');disk(186,187,27,'#ffdb88');
     disk(19,200,14,'#ff8965');disk(381,200,14,'#ff8965');
     disk(200,64,11,'#98ead6');disk(200,336,11,'#98ead6');
     disk(260,260,16,'#98ead6');g.restore();
     if(k!==3){
      const margin=40*(k===2?ease:1);
      for(const x of [70,470-margin])box(x,203,margin,400,'#f45c3d99');
      for(const x of [70+margin,470-margin])box(x-1.5,203,3,400,'#fff8dc');
     }else{g.strokeStyle=ink;g.lineWidth=2;g.strokeRect(110,203,320,400)}
    }
    const notes=[
     ['3,000 × 3,000 px','A square in an 8 × 10 frame.','Watch the two red planets.'],
     ['375 PPI  /  no crop','3,000 × 4,500 px is 2:3.','So is an 8 × 12 print.'],
     ['300 PPI  /  20% lost','Trim 300 px from each side.','Keep 2,400 × 3,000 px.'],
     ['375 PPI  /  no crop','Center an 8 × 8 in print.','Leave 1 in above and below.']
    ][k];
    label(notes[0],680,35,k===2?red:green);
    label(notes[1],739,28,ink,500);label(notes[2],780,28,ink,500);
    label('kit.chcbz.net/print-size-check/',865,24,green);
    label('Fictional artwork  •  Centered layouts',905,19,ink,400);
    return c.toDataURL('image/jpeg',.97).split(',')[1];
   },i);
   const img=Buffer.from(encoded,'base64');
   if(preview||i===30)fs.writeFileSync(path.join(dir,preview?i+'.jpg':'orbit-print.jpg'),img);
   frames.push(img);
  }
 }finally{await b.close()}
 if(preview)return;
 const r=spawnSync(process.argv[4],['-loglevel','error','-n','-f','image2pipe','-framerate','10','-vcodec','mjpeg','-i','pipe:0','-an','-c:v','libvpx-vp9','-threads','2','-speed','5','-crf','25','-b:v','0','-pix_fmt','yuv420p',path.join(dir,'orbit-print.webm')],{input:Buffer.concat(frames)});
 if(r.error)throw r.error;
 if(r.status!==0)throw Error(r.stderr.toString());
})().catch(e=>{console.error(e);process.exitCode=1});
