'use strict';
const fs=require('node:fs'),path=require('node:path');
const out=path.resolve(__dirname,'../public/collections/print');
const cells=['Item','Units','Blue folder','3','Gray pouch','8'];
const ref=n=>n+' 0 R';
const objects=(headerRoles)=>{
  const content=[
    '/Artifact BMC 0.65 w 32 54 m 288 54 l 288 144 l 32 144 l h 32 114 m 288 114 l 32 84 m 288 84 l 206 54 m 206 144 l S EMC',
    ...cells.map((label,i)=>`/Span <</MCID ${i}>> BDC BT /F1 14 Tf ${i%2===0?44:218} ${124-30*Math.floor(i/2)} Td (${label}) Tj ET EMC`),
    ''
  ].join('\n');
  // 8 is the document, 9 the table, 10–12 rows, 13–18 cells, 19 the parent tree.
  const elem=(role,parent,k,attributes='')=>`<< /Type /StructElem /S /${role} /P ${ref(parent)} /K ${k}${attributes} >>`;
  return [
    '<< /Type /Catalog /Pages 2 0 R /StructTreeRoot 7 0 R /MarkInfo << /Marked true >> /Lang (en-US) >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 320 186] /Resources << /Font << /F1 4 0 R >> >> /StructParents 0 /Tabs /S /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}endstream`,
    '<< /Title (Fictional two-column table) >>',
    '<< /Type /StructTreeRoot /K 8 0 R /ParentTree 19 0 R /ParentTreeNextKey 1 >>',
    elem('Document',7,ref(9)),
    elem('Table',8,'[10 0 R 11 0 R 12 0 R]'),
    ...[0,1,2].map(i=>elem('TR',9,`[${ref(13+2*i)} ${ref(14+2*i)}]`)),
    ...cells.map((_,i)=>{
      const heading=headerRoles&&i<2;
      return elem(heading?'TH':'TD',10+Math.floor(i/2),i,
        ' /Pg 3 0 R'+(heading?' /A << /O /Table /Scope /Column >>':''));
    }),
    '<< /Nums [0 [13 0 R 14 0 R 15 0 R 16 0 R 17 0 R 18 0 R]] >>'
  ];
};
function pdf(body){
  let text='%PDF-1.7\n%\xe2\xe3\xcf\xd3\x00\n';
  const size=()=>Buffer.byteLength(text,'latin1');
  const offsets=body.map((object,i)=>{
    const offset=size();
    text+=`${i+1} 0 obj\n${object}\nendobj\n`;
    return String(offset).padStart(10,'0')+' 00000 n \n';
  });
  return text+`xref\n0 ${body.length+1}\n0000000000 65535 f \n`+offsets.join('')+
    `trailer\n<< /Size ${body.length+1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${size()}\n%%EOF\n`;
}
for(const [file,roles] of [['fictional-table-first-row-data.pdf',false],['fictional-table-column-headers.pdf',true]]){
  const target=path.join(out,file),bytes=pdf(objects(roles));
  if(process.argv.includes('--check')){
    if(fs.readFileSync(target,'latin1')!==bytes)throw Error('Fixture drift: '+file);
  }else fs.writeFileSync(target,bytes,'latin1');
}
