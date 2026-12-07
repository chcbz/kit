'use strict';
function labelStockPdf({media='0 0 175.748031 82.204724',rotate=0,crop='',unit=''}={}){
 const content='0.8 w 8 8 145 52 re S\n';
 const objects=[
  '<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids [3 0 R] /Count 1 /MediaBox ['+media+'] /Rotate '+rotate+(crop?' /CropBox ['+crop+']':'')+' >>',
  '<< /Type /Page /Parent 2 0 R /Resources <<>> /Contents 4 0 R'+(unit?' /UserUnit '+unit:'')+' >>',
  '<< /Length '+Buffer.byteLength(content)+' >>\nstream\n'+content+'endstream'
 ];
 let pdf='%PDF-1.6\n';
 const offsets=[];
 for(const [i,object] of objects.entries()){offsets.push(Buffer.byteLength(pdf));pdf+=(i+1)+' 0 obj\n'+object+'\nendobj\n';}
 const xref=Buffer.byteLength(pdf);
 pdf+='xref\n0 '+(objects.length+1)+'\n0000000000 65535 f \n'+offsets.map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('');
 pdf+='trailer\n<< /Root 1 0 R /Size '+(objects.length+1)+' >>\nstartxref\n'+xref+'\n%%EOF\n';
 return Buffer.from(pdf,'ascii');
}
module.exports={labelStockPdf};
