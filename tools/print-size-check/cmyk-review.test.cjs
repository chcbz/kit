'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
require('../bulk/print.js');
const tool=globalThis.KitPack.find(t=>t.id==='cmyk-coverage-audit');
const header='\uFEFF"swatch_row","name","cyan_percent","magenta_percent","yellow_percent","black_percent","total_percent","limit_percent","over_by_points"\r\n';
test('only overages export with original channel values and nonempty row number',()=>{
 const input={cap:300,swatches:'At limit,70,70,60,100\n\nBackdrop,75,65,65,100\nBlack,0,0,0,100'};
 a.match(tool.run(input),/At limit: 300% — within limit/);
 a.equal(tool.reviewCsv(input),header+'"2","Backdrop","75","65","65","100","305","300","5"\r\n');
});
test('a represented decimal sum at the limit is not a false positive',()=>{
 const input={swatches:'At limit,0.1,0.2,0.3,1.1',cap:1.7};
 a.equal(tool.run(input),'At limit: 1.7% — within limit');
 a.equal(tool.reviewCsv(input),header);
});
test('escape spreadsheet formulas and reject incomplete or invalid swatches',()=>{
 a.match(tool.reviewCsv({swatches:'=A1,100,100,100,100',cap:300}),/"'=A1"/);
 a.throws(()=>tool.reviewCsv({swatches:'Over,75,65,65,100\nInvalid,101,0,0,1',cap:300}),/Swatch row 2/);
});
test('fine excess and tiny positive difference match on screen and in the CSV',()=>{
 const input={swatches:'Fine excess,100,100,100,0.001\nAt limit,100,100,100,0',cap:'300.000'};
 a.equal(tool.run(input),'Fine excess: 300.001% — over by 0.001 points\nAt limit: 300% — within limit');
 a.equal(tool.reviewCsv(input),header+'"1","Fine excess","100","100","100","0.001","300.001","300","0.001"\r\n');
 a.match(tool.run({swatches:'Tiny,100,100,100,0.000000000001',cap:300}),/300\.000000000001% — over by 0\.000000000001 points/);
 a.throws(()=>tool.run({swatches:'Tiny,100,100,100,0.0000000000001',cap:300}),/Swatch row 1 \(K\).*up to twelve/);
 a.throws(()=>tool.run({swatches:'Beyond,100.000000000001,0,0,0',cap:300}),/Swatch row 1 \(C\)/);
});
