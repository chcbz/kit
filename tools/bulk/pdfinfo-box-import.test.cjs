'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const parse=require('./pdfinfo-box-import.js');
require('./print.js');
const tool=globalThis.KitPack.find(t=>t.id==='pdf-production-box-audit');
const output='Page    7 MediaBox:    -9.00 -9.00 441.00 666.00\nPage    7 CropBox: -9.00 -9.00 441.00 666.00\nPage    7 BleedBox:     0.00  0.00 441.00 664.00\nPage    7 TrimBox:      0.00  9.00 432.00 657.00';
test('declared-box sample is recognized independently of the selected minimum or padding',()=>{
 const reference={media:'0.00 0.00 600 760',bleed:'100, 40, 550, 704',trim:'109 49 541 697',minimum:'9'};
 assert.equal(tool.isFictionalRun(reference),true);
 assert.equal(tool.isFictionalRun({...reference,minimum:'12'}),true);
 assert.equal(tool.isFictionalRun({...reference,trim:'109 49 541 698'}),false);
 assert.match(tool.run(reference),/Below minimum: Top/);
});
test('numbered and single-page Poppler layouts agree with direct box input',()=>{
 const expected={media:'-9.00,-9.00,441.00,666.00',bleed:'0.00,0.00,441.00,664.00',trim:'0.00,9.00,432.00,657.00'};
 assert.deepEqual(parse(output),expected);
 assert.deepEqual(parse.readPage(output),{boxes:expected,page:'7'});
 assert.deepEqual(parse.readPage(output.replace(/Page    7 /g,'')),{boxes:expected,page:''});
 assert.deepEqual(parse(output.replace(/Page    7 /g,'').replaceAll('\n','\r\n')),expected);
 assert.match(tool.run({...expected,minimum:'0,9,9,9'}),/Below minimum: Top$/);
});
test('rejects a mismatched page, repeated boxes, missing rows or invalid coordinates',()=>{
 assert.throws(()=>parse(output.replace('7 TrimBox','8 TrimBox')),/more than one page/);
 assert.throws(()=>parse(output+'\n'+output.split('\n')[0]),/more than one MediaBox/);
 assert.throws(()=>parse(output.split('\n').slice(0,3).join('\n')),/all three boxes/);
 assert.throws(()=>parse(output.replace('432.00 657.00','-1.00 657.00')),/four ordered/);
 assert.throws(()=>parse(output.replaceAll('Page    7 ','Page    0 ')),/Invalid physical page/);
});
test('rotation metadata only applies to the same page and does not change the box coordinates',()=>{
 const actual=parse.readPage('Title: ignored\nPage    7 rot: 90\nPage    8 rot: 270\n'+output);
 assert.equal(actual.rotation,90);
 assert.deepEqual(actual.boxes,parse(output));
 assert.equal(parse.readPage('Page    8 rot: 270\n'+output).rotation,undefined);
 assert.equal(parse.readPage('Page    7 rot: 90\nPage    7 rot: 0\n'+output).rotation,null);
 assert.equal(parse.readPage('Page rot: 180\n'+output.replace(/Page    7 /g,'')).rotation,180);
});
test('command generator keeps both flags on the same physical page and rejects non-page input',()=>{
 assert.equal(parse.commandForPage(' 007 '),'pdfinfo -f 7 -l 7 -box "file.pdf"');
 assert.equal(parse.commandForPage('2147483647'),'pdfinfo -f 2147483647 -l 2147483647 -box "file.pdf"');
 for(const value of ['', '0', '-1', '2.1', '1e2', '2147483648', '7; date'])assert.equal(parse.commandForPage(value),'');
});
test('mm minimums convert exactly when possible and never round a minimum down',()=>{
 const convert=parse.minimumFromMillimeters;
 assert.equal(convert('3'),'8.503938');
 assert.equal(convert(' 0, 3, .125, 25.4 '),'0,8.503938,0.354331,72');
 assert.equal(convert('0.000001'),'0.000003');
 assert.equal(convert('0,3,3,3'),'0,8.503938,8.503938,8.503938');
 for(const invalid of ['', '1,2','-1','1e-3','3mm','1.0000001','1,2,,4'])assert.throws(()=>convert(invalid),/Use one non-negative/);
 assert.throws(()=>convert('4000000'),/10,000,000 pt limit/);
 assert.match(tool.run({...parse(output),minimum:convert('0,3,3,3')}),/Below minimum: Top$/);
});

test('metric preview never hides a nonzero shortfall or changes the pass threshold',()=>{
 const mm=parse.displayMillimeters;
 assert.equal(mm('0'),'0 mm');
 assert.equal(mm('72'),'≈ 25.400 mm');
 assert.equal(mm('8.5'),'≈ 2.999 mm');
 assert.equal(mm('-9'),'≈ -3.175 mm');
 assert.equal(mm('-0.000001'),'between -0.001 and 0 mm');
 const check=top=>tool.edgeReview({media:'0,0,100,100',bleed:'0,0,100,'+top,trim:'10,10,90,90',minimum:parse.minimumFromMillimeters('3')})[3];
 const short=check('98.503937'),pass=check('98.503938');
 assert.equal(mm(short.clearance),mm(pass.clearance));
 assert.equal(mm(short.shortfall),'<0.001 mm');
 assert.equal(pass.shortfall,'0');
});
