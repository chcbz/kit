'use strict';
// Usage: node ops/render-csv-apostrophe.cjs PLAYWRIGHT CHROMIUM FFMPEG OUTPUT_DIR
const {chromium}=require(process.argv[2]),fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
require('../tools/bulk/free-csv-delivery-handoff.js');
const tool=KitPack.find(t=>t.id==='csv-negative-apostrophe-roundtrip-review');
const data=Object.fromEntries(tool.fields.map(([k,,v])=>[k,v]));
const norm=x=>x.replace(/\r\n/g,'\n').trim();
for(const [kind,text] of [['before',data.before],['after',data.after],['repaired',tool.repairedFixture]]){
 const source=path.resolve(__dirname,'../public/tools',tool.id,'fictional-'+kind+'.csv');
 assert.equal(norm(fs.readFileSync(source,'utf8')),norm(text));
}
assert.match(tool.reviewCsv(data),/2,2,3,3,3,3,prefix_added/);
assert.match(tool.run({...data,after:tool.repairedFixture}),/all findings: 0/);
const preview=process.env.KIT_PREVIEW==='1';
const output=process.argv[5],frames=[];
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
 const page=await b.newPage();
 await page.setContent('<canvas width="540" height="960"></canvas>');
 for(let i=preview?75:0;i<(preview?76:200);i++){
 const data=await page.evaluate(({i})=>{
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
 txt(32,67,'KIT   /   CSV READBACK',22,teal);
 txt(424,67,'0'+(k+1)+' / 04',20,teal);
 box(32,92,476,6,'#d4dcd8',3);
 box(32,92,476*(i+1)/200,6,teal,3);
 const titles=[['Two leading','apostrophes.'],['Which one','changed?'],['Four keys.','One new prefix.'],['Recheck the','next export.']];
 titles[k].forEach((s,j)=>txt(32,177+j*55,s,45));
 box(32,275,476,365,ink);
 txt(58,325,'KEY',20,'#ade8db');
 txt(155,325,'BEFORE',20,'#ade8db');
 txt(332,325,k===3?'REPAIRED':'AFTER',20,'#ade8db');
 const rows=[['a','-5.20',k===3?'-5.20':"'-5.20"],['d',"'-3.30","'-3.30"]];
 rows.forEach(([id,old,value],r)=>{
  const y=405+r*128;
  txt(62,y,id,36,'white',700,true);
  txt(145,y,k===0?'?':old,32,'white',400,true);
  const warn=k!==3&&(r===0||k===0);
  box(315,y-45,165,61,warn?'#ffc197':'#b8e9c9',9);
  txt(332,y,value,33,ink,700,true);
  if(k>0)txt(145,y+56,old===value?'Unchanged':'New apostrophe',23,old===value?'#b8e9c9':'#ffc197');
 });
 const label=['Two of four keys shown','Compare by row_key','Key a: record 2 → 3','No new prefixes'][k];
 const notes=[['The rows changed order.','Which prefix is new?'],['Key d already had one.','Only key a gained one.'],['Its original note spans two','lines. Count CSV records.'],['Key d still has its original','prefix. No bulk stripping.']];
 txt(32,720,label,29,k===2?rust:teal);
 notes[k].forEach((s,j)=>txt(32,773+j*38,s,26,ink,400));
 txt(32,899,'kit.chcbz.net   /   Fictional CSV',21,teal);
 return c.toDataURL('image/jpeg',0.96).split(',')[1];
 },{i});
 frames.push(Buffer.from(data,'base64'));
 }
 }finally{await b.close()}
 fs.writeFileSync(path.join(output,'csv-apostrophe.jpg'),frames[preview?0:75]);
 if(preview)return;
 const result=spawnSync(process.argv[4],['-loglevel','error','-y','-f','image2pipe','-framerate','10','-vcodec','mjpeg','-i','pipe:0','-an','-c:v','libvpx-vp9','-threads','2','-speed','5','-crf','26','-b:v','0','-pix_fmt','yuv420p',path.join(output,'csv-apostrophe.webm')],{input:Buffer.concat(frames)});
 if(result.status)throw Error(result.stderr.toString());
 if(result.error)throw result.error;
})().catch(e=>{console.error(e);process.exitCode=1});
