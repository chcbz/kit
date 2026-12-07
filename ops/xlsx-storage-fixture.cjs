'use strict';
const {zipMembers}=require('./epub-opf-fixture.cjs');
const sheetNS='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const typesNS='http://schemas.openxmlformats.org/package/2006/content-types';
const relationNS='http://schemas.openxmlformats.org/package/2006/relationships';
const officeNS='http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
const mime='application/vnd.openxmlformats-officedocument.spreadsheetml.';
const rels=(list)=>`<Relationships xmlns="${relationNS}">${list.map(([type,target],i)=>`<Relationship Id="rId${i+1}" Type="${officeNS}${type}" Target="${target}"/>`).join('')}</Relationships>`;
module.exports=(sheet,{tableExercise=false,otherSheet=null}={})=>zipMembers([
 ['[Content_Types].xml',`<Types xmlns="${typesNS}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="${mime}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${mime}worksheet+xml"/>${otherSheet?`<Override PartName="/xl/worksheets/sheet7.xml" ContentType="${mime}worksheet+xml"/>`:''}<Override PartName="/xl/styles.xml" ContentType="${mime}styles+xml"/></Types>`,8],
 ['_rels/.rels',rels([['officeDocument','xl/workbook.xml']]),8],
 ['xl/workbook.xml',`<workbook xmlns="${sheetNS}" xmlns:r="${officeNS.slice(0,-1)}"><sheets>${otherSheet?'<sheet name="Earlier tab" sheetId="7" r:id="rId3"/>':''}<sheet name="${tableExercise?'text-proof-table':'Storage versus display'}" sheetId="1" r:id="rId1"/></sheets></workbook>`,8],
 ['xl/_rels/workbook.xml.rels',rels([['worksheet','worksheets/sheet1.xml'],['styles','styles.xml'],...(otherSheet?[['worksheet','/xl/worksheets/sheet7.xml']]:[])]),8],
 ['xl/worksheets/sheet1.xml',sheet,8],
 ...(otherSheet?[['xl/worksheets/sheet7.xml',otherSheet,8]]:[]),
 ['xl/styles.xml',`<styleSheet xmlns="${sheetNS}"><numFmts count="1"><numFmt numFmtId="164" formatCode="${tableExercise?'00':'00000'}"/></numFmts><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,8],
]);
