'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const context=vm.createContext({URL,URLSearchParams});
vm.runInContext(fs.readFileSync(require.resolve('./commerce.js'),'utf8'),context);
const tool=context.KitPack.find(t=>t.id==='bin-replenishment-moves');
const input=(...rows)=>({csv:['sku,pick_stock,target,reserve',...rows].join('\n')});
test('move holds total stock constant and preserves no-move shortages',()=>{
 const v=input('CB-42,10,14,16','CB-43,3,12,5','CB-44,12,12,0','CB-45,0,4,0');
 a.equal(tool.run(v),tool.expected);
 const [header,...csv]=tool.reviewCsv(v).trimEnd().split('\r\n');
 a.match(header,/source_bin.*pick_bin.*approval_notes/);
 a.deepEqual(csv,[
  '"1","CB-42","10","14","16","4","14","12","0","Review proposed move","","",""',
  '"2","CB-43","3","12","5","5","8","0","4","Review move and remaining shortage","","",""',
  '"4","CB-45","0","4","0","0","0","0","4","Review shortage; no eligible move","","",""',
 ]);
 for(const item of csv){
  const nums=item.split(',').slice(2,9).map(v=>Number(v.slice(1,-1)));
  const [pick,target,reserve,move,pickAfter,reserveAfter,shortage]=nums;
  a.equal(pick+reserve,pickAfter+reserveAfter);
  a.ok(move<=reserve);
  a.equal(pickAfter+shortage,target);
 }
});
test('no needless move above target and row IDs/codes stay review-safe',()=>{
 const csv=tool.reviewCsv(input('004,8,5,20','=2+2,0,3,2','0005,1,2,1'));
 a.doesNotMatch(csv,/"004"/);
 a.match(csv,/"2","\'=2\+2"/);
 a.match(csv,/"3","0005"/);
 a.equal(tool.reviewCsv(input('004,8,5,20')).trimEnd().split('\r\n').length,1);
});
test('allocator and CSV both reject duplicate SKUs and invalid quantities',()=>{
 for(const [data,error] of [[input('A,1,3,8','A,2,5,8'),/Duplicate SKU/],
   [input('A,1,3,'),/Eligible reserve/],[input('A,1,3,2.5'),/whole number/],[input('A,1,3,-2'),/non-negative/]])
  for(const run of [tool.run,tool.reviewCsv])a.throws(()=>run(data),error);
});
test('TXT and CSV reject multi-line identities and locate data errors',()=>{
 for(const run of [tool.run,tool.reviewCsv]){
  for(const separator of ['\n','\r','\r\n','\t','\u2028','\u2029'])
   a.throws(()=>run(input('0001,1,3,2','"WARE'+separator+'BIN",1,3,2')),
     /SKU at data row 2 must be on one line/);
  a.throws(()=>run(input('0001,1,3,2','0002,1,3,1.5')), /Eligible reserve at data row 2 must be a whole number/);
  a.equal(run(input('"WARE, BIN",1,3,2')).includes('WARE, BIN'),true);
 }
});
test('both outputs reject decimal quantities even if floating-point would treat them as whole',()=>{
 const checks=[
  ['DEMO,1.00000000000000001,5,4',/Pick stock at data row 1 must be a whole number/],
  ['DEMO,1,5.00000000000000001,4',/Target at data row 1 must be a whole number/],
  ['DEMO,1,5,3.999999999999999999',/Eligible reserve at data row 1 must be a whole number/],
  ['DEMO,1,5,1000000001',/Eligible reserve at data row 1 exceeds the 1 billion input limit/],
 ];
 for(const [row,error] of checks)for(const run of [tool.run,tool.reviewCsv])a.throws(()=>run(input(row)),error);
 a.equal(tool.run(input('DEMO,0001.000,5.0,4.00')),'DEMO: move 4; still short 0');
 a.equal(tool.reviewCsv(input('DEMO,0001.000,5.0,4.00')),tool.reviewCsv(input('DEMO,1,5,4')));
 a.equal(tool.run(input('DEMO,1,1000000000.00,1000000000')),'DEMO: move 999999999; still short 0');
});
test('optional shared pick bin is exact, review-only and spreadsheet safe',()=>{
 const data=input('PEN,1,5,3','PAD,3,4,0','INK,4,4,2');
 const expected=tool.reviewCsv(data);
 const labeled=tool.reviewCsv({...data,pickBin:'00A, "North"'});
 a.equal(labeled,expected.replaceAll(',"","",""\r\n',',"","00A, ""North""",""\r\n'));
 a.equal(tool.reviewCsv({...data,pickBin:''}),expected);
 for(const pickBin of [' =1','＠SUM(A1)','A\tB','A\u2028B',' '.repeat(5),'X'.repeat(121)])
  a.throws(()=>tool.reviewCsv({...data,pickBin}),/pick bin/i);
});
test('replenishment rejects a padded SKU before using or exporting its stock counts',()=>{
 for(const run of [tool.run,tool.reviewCsv]){
  a.throws(()=>run(input('PEN,1,5,3','"PEN ",1,3,2')),/SKU at data row 2 has leading or trailing whitespace/);
  a.throws(()=>run(input('"PEN\n",1,5,3')),/SKU at data row 1 must be on one line/);
 }
 a.equal(tool.run(input('PEN, 1, 5 , 3 ')),'PEN: move 3; still short 1');
});
