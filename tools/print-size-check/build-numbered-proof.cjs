'use strict';
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
require('../bulk/print.js');
const pairs=globalThis.KitPack.find(t=>t.id==='booklet-sheet-pairs');
const exportCsv=require('../bulk/booklet-proof-export.js');
const input={pages:'16',sheet:'0'};
const rows=exportCsv(input,pairs.run(input),pairs.run).trimEnd().split('\r\n').slice(1).map(
 line=>line.split(',').slice(0,5).map(Number)
);
assert.equal(rows.length,4);
const sizes={a4:[841.89,595.28],letter:[792,612]};
const escape=s=>s.replace(/[\\()]/g,c=>'\\'+c);
function side({width:w,height:h},sheet,face,left,right){
 const mid=w/2, m=36, edge=14, parts=['0 G 0 g'];
 const num=v=>Number(v.toFixed(2));
 const text=(font,size,x,y,value)=>parts.push('BT /'+font+' '+size+' Tf '+num(x)+' '+num(y)+' Td ('+escape(value)+') Tj ET');
 const line=(x,y,xx,yy)=>parts.push(num(x)+' '+num(y)+' m '+num(xx)+' '+num(yy)+' l S');
 const box=(x,y,ww,hh)=>parts.push(num(x)+' '+num(y)+' '+num(ww)+' '+num(hh)+' re S');
 text('H',15,m,h-m,'KIT / SADDLE-STITCH DUPLEX PROOF');
 text('R',11,m,h-m-20,'Sheet '+sheet+' of 4 | '+face+' face | 16 padded page positions');
 parts.push('0.75 w');
 [m,mid+edge].forEach((x,i)=>{
  const width=mid-m-edge, y=94, top=h-93, end=x+width, c=x+width/2;
  box(x,y,width,top-y);
  line(c,top-42,c,top-17);
  parts.push(num(c-5)+' '+num(top-24)+' m '+num(c)+' '+num(top-17)+' l '+num(c+5)+' '+num(top-24)+' l S');
  text('H',10,c+11,top-24,'TOP');
  const p=i===0?left:right;
  text('H',46,x+22,h*.5+9,'PAGE '+p);
  const label=p===1?'Front cover':p===16?'Back cover':p===8||p===9?'Centre spread':'Reading position';
  text('R',13,x+22,h*.5-23,label);
  text('R',10,x+22,y+18,(i===0?'LEFT':'RIGHT')+' AS VIEWED ON THIS FACE');
  assert.ok(end<w);
 });
 parts.push('[5 4] 0 d');line(mid,82,mid,h-84);parts.push('[] 0 d');
 text('H',10,mid-14,68,'FOLD');
 text('R',10,m,51,'Already imposed: no booklet mode or pages-per-sheet. Pair faces by sheet number.');
 text('R',10,m,35,'Printer proof only. Check both TOP arrows before folding. kit.chcbz.net/collections/print/booklet-proof.html');
 return parts.join('\n')+'\n';
}
function makePdf([width,height],selectedRows){
 const objects=[null];
 const add=s=>objects.push(s)-1;
 const catalog=add(''),tree=add('');
 const regular=add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
 const bold=add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
 const pages=[];
 for(const [sheet,ol,or,il,ir] of selectedRows)for(const [face,left,right] of [['Outside',ol,or],['Inside',il,ir]]){
  const stream=side({width,height},sheet,face,left,right);
  const contents=add('<< /Length '+Buffer.byteLength(stream,'ascii')+' >>\nstream\n'+stream+'endstream');
  pages.push(add('<< /Type /Page /Parent '+tree+' 0 R /MediaBox [0 0 '+width+' '+height+'] /Resources << /Font << /R '+regular+' 0 R /H '+bold+' 0 R >> >> /Contents '+contents+' 0 R >>'));
 }
 objects[catalog]='<< /Type /Catalog /Pages '+tree+' 0 R >>';
 objects[tree]='<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map(i=>i+' 0 R').join(' ')+'] >>';
 const parts=['%PDF-1.4\n'],offsets=[0];let bytes=parts[0].length;
 for(let i=1;i<objects.length;i++){
  offsets[i]=bytes;
  const obj=i+' 0 obj\n'+objects[i]+'\nendobj\n';
  parts.push(obj);bytes+=obj.length;
 }
 parts.push('xref\n0 '+objects.length+'\n0000000000 65535 f \n');
 for(const i of offsets.slice(1))parts.push(String(i).padStart(10,'0')+' 00000 n \n');
 parts.push('trailer\n<< /Size '+objects.length+' /Root '+catalog+' 0 R >>\nstartxref\n'+bytes+'\n%%EOF\n');
 return Buffer.from(parts.join(''),'ascii');
}
const [out]=process.argv.slice(2);
if(!out)throw Error('Give an existing staging output directory.');
for(const [size,dimensions] of Object.entries(sizes))
 for(const [prefix,selected] of [['booklet-proof-16-',rows],['booklet-duplex-sheet-1-',rows.slice(0,1)]]){
  const dest=path.join(out,prefix+size+'.pdf');
  fs.writeFileSync(dest,makePdf(dimensions,selected),{flag:'wx'});
  console.log(dest);
 }
