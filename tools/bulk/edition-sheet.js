'use strict';
(()=>{
// ASCII only: string offsets equal PDF byte offsets. No user-supplied PDF syntax.
function sheet(rows,paper,sample){
 if(!['A4','Letter'].includes(paper)||!rows.length||rows.length>200||rows.some(s=>!/^\d{1,7} \/ \d{1,7}$/.test(s)))throw Error('Run the check before printing.');
 const [w,h]=paper==='A4'?[595.276,841.89]:[612,792],left=((w-510)/2).toFixed(2),bottom=((h-648)/2).toFixed(2);
 const obj=['','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >>'],kids=[];
 const text=(font,size,x,y,s)=>'BT /'+font+' '+size+' Tf '+x+' '+y+' Td ('+s+') Tj ET\n';
 for(let n=0;n<rows.length;n+=18){
  let content='1 0 0 1 '+left+' '+bottom+' cm\n0.4 w\n';
  content+=text('F',10,0,668,'EDITION WORKSHEET     /     '+paper+'     /     Sheet '+(1+n/18)+' of '+Math.ceil(rows.length/18));
  content+=text('F',9,0,-22,'Check against your register before cutting. Not a certificate or a reservation of numbers.');
  for(const [i,row] of rows.slice(n,n+18).entries()){
   const x=i%3*170,y=540-Math.floor(i/3)*108;
   content+='0.65 G '+x+' '+y+' 170 108 re S\n';
   content+=text('F',8,x+12,y+86,sample?'SAMPLE   /   NOT FOR ISSUE':'EDITION   /   REGISTER CHECK');
   content+=text('B',14,x+12,y+52,row);
   content+=text('F',8,x+12,y+16,'Work: __________________________');
  }
  kids.push((obj.length+1)+' 0 R');
  obj.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+w+' '+h+'] /Resources << /Font << /F 3 0 R /B 4 0 R >> >> /Contents '+(obj.length+2)+' 0 R >>');
  obj.push('<< /Length '+content.length+' >>\nstream\n'+content+'endstream');
 }
 obj[0]='<< /Type /Catalog /Pages 2 0 R >>';
 obj[1]='<< /Type /Pages /Kids ['+kids.join(' ')+'] /Count '+kids.length+' >>';
 let pdf='%PDF-1.4\n',xref='xref\n0 '+(obj.length+1)+'\n0000000000 65535 f \n';
 obj.forEach((body,i)=>{
  xref+=String(pdf.length).padStart(10,'0')+' 00000 n \n';
  pdf+=(i+1)+' 0 obj\n'+body+'\nendobj\n';
 });
 return pdf+xref+'trailer\n<< /Size '+(obj.length+1)+' /Root 1 0 R >>\nstartxref\n'+pdf.length+'\n%%EOF\n';
}
if(typeof module==='object'&&module.exports){module.exports=sheet;return;}
const get=id=>document.getElementById(id),tool=globalThis.KitPack?.find(t=>t.id==='edition-number-slips');
if(!tool)return;
const form=get('tool-form'),panel=get('edition-paper'),fields=[...form.querySelectorAll('[data-field]')];
let sample=get('tool-clear-example')?.hidden===false;
form.closest('main').addEventListener('kit:example-loaded',()=>{sample=true;});
form.addEventListener('input',()=>{sample=false;panel.hidden=true;});
form.addEventListener('submit',()=>{
 panel.hidden=get('tool-result').hidden;
 if(panel.hidden)return;
 const rows=get('tool-output').value.split('\n');
 get('edition-summary').textContent=(sample?'Sample only. ':'')+rows[0]+' through '+rows.at(-1)+' · '+rows.length+' slips · '+Math.ceil(rows.length/18)+' sheet(s).';
});
for(const paper of ['A4','Letter'])get('edition-'+paper).addEventListener('click',()=>{
 if(panel.hidden||get('tool-result').hidden)return;
 const result=get('tool-output').value;
 try{
  if(tool.run(Object.fromEntries(fields.map(f=>[f.dataset.field,f.value])))!==result)return;
  const pdf=sheet(result.split('\n'),paper,sample);
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([pdf],{type:'application/pdf'}));
  link.download=(sample?'sample-':'')+'edition-slips-'+paper+'.pdf';
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
 }catch{get('edition-summary').textContent='Check the inputs and run again before printing.';}
});
})();
