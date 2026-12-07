'use strict';
const {writeFileSync}=require('node:fs');
const {join}=require('node:path');
const workbook=require('./xlsx-storage-fixture.cjs');
const out=process.argv[2];
if(!out)throw Error('Specify the public print collection directory.');
const text=(r,value)=>`<c r="${r}" t="inlineStr"><is><t>${value}</t></is></c>`;
const number=(r,value,padded=false)=>`<c r="${r}"${padded?' s="1"':''}><v>${value}</v></c>`;
for(const mode of ['numeric-padded','text-padded','numeric-unpadded']){
  const sample=ref=>mode==='text-padded'?text(ref,'07'):number(ref,7,mode==='numeric-padded');
  const xml=`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:C3"/><sheetData>
<row r="1">${text('A1','Batch')}${text('B1','Planned')}${text('C1','Shipped')}</row>
<row r="2">${text('A2','A1')}${number('B2',12)}${number('C2',10)}</row>
<row r="3">${text('A3','B2')}${sample('B3')}${sample('C3')}</row>
</sheetData></worksheet>`;
  writeFileSync(join(out,'xlsx-table-readback-'+mode+'.xlsx'),workbook(xml,{tableExercise:true}));
}
