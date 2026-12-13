'use strict';
// Usage: node ops/render-dbt-ids.cjs PLAYWRIGHT CHROMIUM FFMPEG OUTPUT_DIR
const {chromium}=require(process.argv[2]),fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
require('../tools/bulk/free-csv-delivery-handoff.js');
const tool=KitPack.find(t=>t.id==='csv-identifier-roundtrip-review');
const cases=[tool.quickDemos.dbtSeedInferred,tool.quickDemos.dbtSeedTyped];
const reports=cases.map(data=>tool.run(data));
const counts=reports.map(r=>Number(r.match(/Findings: (\d+)/)[1]));
assert.deepEqual(counts,[4,0]);
assert.match(reports[0],/New shared-identifier groups among matched rows: 1/);
assert.equal(reports[0].match(/Leading zeros removed/g).length,2);
const rows=[cases[0].before,...cases.map(x=>x.after)].map(csv=>csv.split('\n').slice(1).map(row=>row.split(',')));
assert.deepEqual(rows[0],[['row_a','0007'],['row_b','7'],['row_c','0012']]);
assert.deepEqual(rows[1],[['row_c','12'],['row_b','7'],['row_a','7']]);
assert.deepEqual(rows[2],rows[0].slice().reverse());
const output=process.argv[5],frames=[];
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
 const page=await b.newPage();
 await page.setContent('<canvas width="540" height="960"></canvas>');
 for(let i=0;i<200;i++){
 const data=await page.evaluate(({i,counts,rows})=>{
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
 txt(32,67,'KIT   /   CSV IDENTIFIERS',22,teal);
 txt(424,67,'0'+(k+1)+' / 04',20,teal);
 box(32,92,476,6,'#d4dcd8',3);
 box(32,92,476*(i+1)/200,6,teal,3);
 const titles=[['Three rows in.','Three rows out.'],['Match by key,','not row order.'],['Two codes','became one.'],['Keep the codes','as text.']];
 titles[k].forEach((s,j)=>txt(32,177+j*55,s,46));
 const table=rows[k===3?2:1];
 const aligned=k===0?table:rows[0].map(([id])=>table.find(r=>r[0]===id));
 box(32,275,476,370,ink);
 txt(55,322,k===0?'SEED':'KEY',20,'#ade8db');
 txt(202,322,k===0?'CODE':'BEFORE',20,'#ade8db');
 txt(359,322,k===0?'EXPORT':'AFTER',20,'#ade8db');
 for(let r=0;r<3;r++){
  const [id,code]=rows[0][r], [key,value]=aligned[r],y=390+r*96;
  txt(55,y,id,29,'white',400,true);
  txt(202,y,code,32,'white',700,true);
  if(k===0){
   txt(350,y-14,key,20,'#ade8db',400,true);
   txt(350,y+20,value,28,'white',700,true);
  }else{
   const warn=k===2?value==='7':value!==code;
   box(344,y-41,136,56,warn?'#ffc197':'#b8e9c9',9);
   txt(361,y,value,32,ink,700,true);
  }
 }
 const label=['The export reversed order.','Two prefixes lost.','7 now has two owners.',counts[1]+' findings after recheck.'][k];
 const notes=[['Do all three identifiers','still match their rows?'],['Only row_b kept its code.','Compare the other two.'],['One collision group: row_a','and row_b now share 7.'],['dbt seed: set column_types','for code, then re-export.']];
 txt(32,723,label,29,k===2?rust:teal);
 notes[k].forEach((s,j)=>txt(32,770+j*36,s,26,ink,400));
 txt(32,899,'kit.chcbz.net   /   Fictional CSV',21,teal);
 return c.toDataURL('image/jpeg',0.96).split(',')[1];
 },{i,counts,rows});
 frames.push(Buffer.from(data,'base64'));
 }
 }finally{await b.close()}
 fs.writeFileSync(path.join(output,'dbt-ids.jpg'),frames[132]);
 const result=spawnSync(process.argv[4],['-loglevel','error','-y','-f','image2pipe','-framerate','10','-vcodec','mjpeg','-i','pipe:0','-an','-c:v','libvpx-vp9','-threads','2','-speed','5','-crf','26','-b:v','0','-pix_fmt','yuv420p',path.join(output,'dbt-ids.webm')],{input:Buffer.concat(frames)});
 if(result.status)throw Error(result.stderr.toString());
 if(result.error)throw result.error;
})().catch(e=>{console.error(e);process.exitCode=1});
