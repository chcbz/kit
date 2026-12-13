'use strict';
const {zipMembers}=require('./epub-opf-fixture.cjs');
const sheetNS='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const typesNS='http://schemas.openxmlformats.org/package/2006/content-types';
const relationNS='http://schemas.openxmlformats.org/package/2006/relationships';
const officeNS='http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
const mime='application/vnd.openxmlformats-officedocument.spreadsheetml.';
const rels=(list)=>`<Relationships xmlns="${relationNS}">${list.map(([type,target],i)=>`<Relationship Id="rId${i+1}" Type="${officeNS}${type}" Target="${target}"/>`).join('')}</Relationships>`;
// Default pair holds A1 fixed; the adjusted 1904 control holds the date fixed.
module.exports=(workbook,serial=40729)=>{
  if(!Number.isSafeInteger(serial)||serial<0||serial>2957003)throw new RangeError('Expected an Excel date serial');
  return zipMembers([
  ['[Content_Types].xml',`<Types xmlns="${typesNS}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="${mime}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${mime}worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${mime}styles+xml"/></Types>`,8],
  ['_rels/.rels',rels([['officeDocument','xl/workbook.xml']]),8],
  ['xl/workbook.xml',workbook,8],
  ['xl/_rels/workbook.xml.rels',rels([['worksheet','worksheets/sheet1.xml'],['styles','styles.xml']]),8],
  ['xl/worksheets/sheet1.xml',`<worksheet xmlns="${sheetNS}"><sheetData><row r="1"><c r="A1" s="1"><v>${serial}</v></c></row></sheetData></worksheet>`,8],
  ['xl/styles.xml',`<styleSheet xmlns="${sheetNS}"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,8],
  ]);
};
