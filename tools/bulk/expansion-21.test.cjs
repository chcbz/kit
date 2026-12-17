'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('./exp-commerce.js');
const tools=new Map(globalThis.KitPack.map(t=>[t.id,t]));
const sample=t=>Object.fromEntries(t.fields.map(([id,,value])=>[id,value]));
const refs=tools.get('pcb-bom-placement-designator-check');
const pos=tools.get('pcb-placement-coordinate-readback');

test('Case-only placement hints require one-to-one rows and never merge findings',()=>{
 const x={bom:'designators\tintent\nR1\tFIT',placement:'designator\nr1'};
 const result=refs.review(x);
 assert.deepEqual(result.findings.map(row=>row[1]),['fit_missing','not_in_bom']);
 assert.match(result.text,/Case-only difference \(not matched\): BOM line 2 R1 vs placement line 2 r1/);
 assert.equal(refs.review(x,true).positionCsv,'bom_tsv_lines,placement_tsv_lines,issue_code\r\n2,,fit_missing\r\n,2,not_in_bom\r\n');
 for(const edit of [{placement:x.placement+'\nr1'},{placement:x.placement+'\nR1'},{bom:x.bom+'\nr1\tDNP'},{bom:x.bom+'\nR1\tFIT'},{bom:x.bom.replace('FIT','DNP')}])
  assert.doesNotMatch(refs.run({...x,...edit}),/Case-only difference/);
 assert.match(refs.run({...x,placement:'designator\nR1'}),/Findings: 0/);
});
test('BOM detects same-row duplicates and contradictory intent without double-counting a match',()=>{
 const x=sample(refs);assert.equal(refs.run(x),refs.expected);
 const report=refs.run({...x,bom:x.bom+'\nR1\tDNP\nC2,C2\tFIT',placement:x.placement+'\nR2\nr1'});
 assert.match(report,/R1: repeated BOM reference on lines 2, 5/);
 assert.match(report,/C2: repeated BOM reference on lines 6, 6/);
 assert.match(report,/R2: repeated placement reference on lines 3, 6/);
 assert.match(report,/r1: in placement but not in BOM/);
 assert.match(report,/FIT references present exactly once: 0/);
});
test('BOM checks actual intent and accepts a correctly headed empty placement export',()=>{
 const x=sample(refs);
 assert.match(refs.run({...x,placement:'designator'}),/R1: marked FIT but missing/);
 assert.throws(()=>refs.run({...x,bom:x.bom.replace('DNP','')}),/declare FIT or DNP/);
 assert.throws(()=>refs.run({...x,placement:x.placement+'\nR*'}),/explicit references/);
});
test('BOM shows assembler guidance only when a DNP reference is present',()=>{
 const x=sample(refs);
 assert.match(refs.run(x),/may be intentional\. Confirm the export setting/);
 const absent=x.placement.replace('\nC1','');
 assert.doesNotMatch(refs.run({...x,placement:absent}),/may be intentional|C1:/);
 assert.match(refs.run({...x,placement:absent}),/U1: marked FIT but missing/);
 assert.doesNotMatch(refs.reviewCsv(x),/may be intentional/);
});
test('placement compares fixed-point axis changes and circular angles at inclusive boundaries',()=>{
 const x=sample(pos);assert.equal(pos.run(x),pos.expected);
 const within=x.plan.replace('3.00\t5.00\t359','3.050000\t4.95\t1').replace('6.00\t90','6.00\t-270');
 assert.match(pos.run({...x,observed:within}),/Within tolerance on the same side: 3\nFindings: 0/);
 assert.match(pos.run({...x,observed:within.replace('3.050000','3.050001').replace('4.95\t1','4.949999\t1.000001')}),/X change 0\.050001 mm; Y change -0\.050001 mm; angular distance 2\.000001°/);
});
test('placement flags only a complete same-side common offset outside the axis limit',()=>{
 const x=sample(pos),header=x.plan.split('\n')[0];
 const shifted=header+'\nR1\tBottom\t5\t4.75\t0\nU1\tTop\t4\t4.75\t1\nD1\tBottom\t5\t5.75\t270';
 const result=pos.run({...x,observed:shifted});
 assert.match(result,/All 3 placements share the same offset .*X 1 mm, Y -0\.25 mm/);
 assert.match(result,/Findings: 3[\s\S]*angular distance 180°/);
 assert.equal(pos.reviewCsv({...x,observed:shifted}).split('\r\n').filter(Boolean).length,4);
 for(const observed of [shifted.replace('5.75','5.750001'),shifted.replace('Top','Bottom'),
   shifted+'\nC1\tTop\t0\t0\t0',shifted.split('\n').slice(0,-1).join('\n'),x.plan])
  assert.doesNotMatch(pos.run({...x,observed}),/same offset/);
 assert.doesNotMatch(pos.run({...x,observed:shifted,xy:'1'}),/same offset/);
});
test('placement cannot silently compare rows on different sides',()=>{
 const x=sample(pos),header=x.plan.split('\n')[0];
 assert.match(pos.run({...x,observed:header+'\nU1\tBottom\t4\t10\t90\nNEW\tTop\t1\t2\t3'}),/coordinates and rotation not compared[\s\S]*readback reference not in approval/);
 assert.throws(()=>pos.run({...x,angle:'181'}),/0–180/);
});
test('BOM exports each flagged reference with a stable code and no matched rows',()=>{
 const x=sample(refs);
 const csv=refs.reviewCsv({...x,bom:x.bom+'\nR1\tFIT'});
 assert.match(csv,/"R1","repeated_bom","repeated BOM reference on lines 2, 5; resolve before classifying it"/);
 assert.match(csv,/"C1","dnp_in_placement","marked DNP but present in placement"/);
 assert.doesNotMatch(csv,/"R2"/);
 assert.throws(()=>refs.reviewCsv({...x,placement:'designator\n=R1'}),/explicit references/);
});
test('BOM native KiCad CSV matches TSV, preserves physical starts and flags duplicate references',()=>{
 const x=sample(refs),csv=refs.kicadMembershipFixture();
 const multiline='\uFEFF'+csv.replace('Fictional, only','Fictional, ""quoted""\r\npart name');
 const dup=multiline+'\r\n"R1","other","demo",30,40,180,bottom';
 refs.validateCsvFile('placement',dup);
 assert.equal(refs.run({...x,placement:csv}),refs.expected);
 assert.match(refs.run({...x,placement:dup}),/R1: repeated placement reference on lines 2, 7/);
 const report=refs.detailCsv({...x,placement:dup});
 assert.equal(report,'bom_tsv_lines,placement_csv_start_lines,issue_code\r\n3,5,dnp_in_placement\r\n4,,fit_missing\r\n2,2|7,repeated_placement\r\n,6,not_in_bom\r\n');
 assert.doesNotMatch(report,/C1|TP1|Fictional/);
 assert.equal(refs.isFictionalRun({bom:'',placement:multiline}),true);
 assert.throws(()=>refs.validateCsvFile('placement',csv.replace('Ref,','Designator,')),/exact KiCad placement/);
 assert.throws(()=>refs.validateCsvFile('placement',csv+'\n,,,,,,'),/explicit references/);
});
test('BOM membership pass does not imply a grouped footprint matches each placement',()=>{
 const input={
  bom:'designators\tintent\nC1,C2\tFIT',
  placement:'Ref,Val,Package,PosX,PosY,Rot,Side\n"C1","demo","Demo_NoSilkscreen",1,2,0,top\n"C2","demo","Demo",3,4,0,top'
 };
 refs.validateCsvFile('placement',input.placement);
 assert.match(refs.run(input),/FIT references present exactly once: 2/);
 assert.equal(refs.detailCsv(input),'bom_tsv_lines,placement_csv_start_lines,issue_code\r\n');
});
test('native KiCad POS compares membership without interpreting coordinates or shifting source lines',()=>{
 const raw='### Footprint positions - created on Fictional ###\r\n### Printed by KiCad version 9.0.0\r\n## Unit = inches, Angle = deg.\r\n## Side : All\r\n# Ref  Val  Package  PosX  PosY  Rot  Side\r\nR9  Demo_Value  Pkg  -0.5000  0.2500  0.0000  top\r\nC9              Pkg   0.5000  0.2500 90.0000  bottom\r\n## End\r\n';
 const input={bom:'designators\tintent\nR9\tFIT\nC9\tDNP',placement:raw};
 assert.doesNotThrow(()=>refs.validateCsvFile('placement',raw));
 assert.match(refs.run(input),/C9: marked DNP but present/);
 assert.equal(refs.detailCsv(input),'bom_tsv_lines,placement_pos_lines,issue_code\r\n3,7,dnp_in_placement\r\n');
 for(const bad of [raw.replace('## End',''), raw+'R8 Demo Pkg 1 1 0 top',raw.replace('0.2500','bad'),raw.replace('# Ref','## Ref')])
   assert.throws(()=>refs.validateCsvFile('placement',bad),/KiCad.*POS/);
});
test('BOM line-only CSV keeps physical positions even with blank lines and grouped repeats',()=>{
 const bom='designators\tintent\r\nR3,R3\tFIT\r\n\r\nU99\tDNP\r\nZ1\tFIT',placement='designator\nR3\n\nU99\nG2\nG2';
 const header='bom_tsv_lines,placement_tsv_lines,issue_code\r\n';
 assert.equal(refs.detailCsv({bom,placement}),header+'2|2,2,repeated_bom\r\n4,4,dnp_in_placement\r\n5,,fit_missing\r\n,5|6,not_in_bom\r\n,5|6,repeated_placement\r\n');
 assert.equal(refs.detailCsv({bom:'designators\tintent\nPRIVATE\tFIT',placement:'designator\nPRIVATE'}),header);
 assert.throws(()=>refs.detailCsv({bom,placement:'designator\n=R3'}),/explicit references/);
});
test('placement findings CSV labels board-side mismatch without inventing deltas',()=>{
 const x=sample(pos);
 assert.equal(pos.reviewCsv({...x,observed:x.plan}),'designator,issue,detail\r\n');
 const lines=pos.reviewCsv(x).split('\r\n');
 assert.equal(lines[1],'"U1","outside_tolerance","X change 0.15 mm"');
 assert.equal(lines[3],'"R1","side_differs","side differs (Bottom → Top); coordinates and rotation not compared"');
});
test('KiCad native CSV and TSV compare the same positions; quoting and numeric formatting do not affect the sample',()=>{
 const x=sample(pos),plan=pos.kicadFixture('plan'),observed=pos.kicadFixture('observed');
 const formatted='\uFEFF'+plan.replace('Fictional, only','Fictional, ""quoted""\r\ncontinued').replace('3.00','3.000000').replace(/(?<!\r)\n/g,'\r\n')+'\r\n';
 assert.equal(pos.run({...x,plan:formatted,observed}),pos.expected);
 assert.equal(pos.run({...x,observed}),pos.expected);
 assert.equal(pos.normalizeExample('plan',formatted),pos.normalizeExample('plan',x.plan));
 assert.equal(pos.clearExamplePeersWhen('plan',formatted),false);
 assert.equal(pos.clearExamplePeersWhen('plan',plan.replace('3.00','-3.00')),true);
 assert.equal(pos.reviewCsv({...x,plan,observed}),pos.reviewCsv(x));
});
test('KiCad CSV does not silently accept vendor headers, duplicate references, or altered sides',()=>{
 const plan=pos.kicadFixture('plan'),lines=plan.split('\n');
 assert.throws(()=>pos.validateCsvFile('plan',plan.replace('Rot,Side','Rotation,Side')),/exact KiCad placement CSV header/);
 assert.throws(()=>pos.validateCsvFile('plan',plan+'\n'+lines[1]),/line 5: use a unique reference/);
 assert.throws(()=>pos.validateCsvFile('plan',plan.replace(',bottom',',rear')),/top or bottom side/);
 assert.throws(()=>pos.validateCsvFile('plan',plan.replace('3.00','3e0')),/use decimal values/);
});

test('KiCad BOM CSV retains physical line numbers and explicit DNP semantics',()=>{
 const bom=refs.kicadBomFixture(),placement=refs.kicadMembershipFixture();
 refs.validateCsvFile('bom',bom);
 assert(refs.isFictionalRun({bom,placement:'designator\nR3'}));
 assert.match(refs.run({bom,placement}),/blank DNP treated as FIT/);
 assert.equal(refs.run({bom,placement}).split('\n').slice(1).join('\n'),refs.expected);
 const multi='\uFEFF'+bom.replace('Fictional, only','A ""quoted""\r\nname');
 const csv=refs.detailCsv({bom:multi,placement});
 assert.equal(csv,'bom_csv_start_lines,placement_csv_start_lines,issue_code\r\n5,4,dnp_in_placement\r\n6,,fit_missing\r\n,5,not_in_bom\r\n');
 assert.match(refs.run({bom:'Refs,Value,Footprint,Qty,DNP\nR1,,,1,',placement:'designator\nR1'}),/Findings: 0/);
 for(const bad of [bom.replace('Refs','Ref'),bom.replace('R1','R1,R2'),bom.replace('R1','R1-R3'),bom.replace('"1"','"2"'),bom.replace('"1","DNP"','"1","0"'),bom.replace('"1",""','"1"'),bom.replace('R1','=1')]){
  assert.throws(()=>refs.validateCsvFile('bom',bad));
  assert.throws(()=>refs.run({bom:bad,placement}));
 }
});

test('KiBot JLCPCB CPL is only accepted for membership, not coordinate comparison',()=>{
 const cpl='Designator,Val,Package,Mid X,Mid Y,Rotation,Layer\n"Q1","Test, only",Demo,1,2,3,top';
 refs.validateCsvFile('placement',cpl);
 const x={bom:'designators\tintent\nQ1,Q2\tFIT',placement:cpl};
 assert.equal(refs.detailCsv(x),'bom_tsv_lines,placement_csv_start_lines,issue_code\r\n2,,fit_missing\r\n');
 assert.throws(()=>refs.validateCsvFile('placement',cpl.replace('Mid X','Mid Y')),/exact KiCad/);
 assert.throws(()=>pos.validateCsvFile('plan',cpl),/exact KiCad placement/);
});

test('Grouped BOM checks every member and preserves the shared CSV start line',()=>{
 const bom=refs.kicadGroupedFixture(),placement=refs.kicadMembershipFixture();
 refs.validateCsvFile('bom',bom);
 assert.ok(refs.isFictionalRun({bom,placement:'designator\nX1'}));
 const text=refs.run({bom,placement});
 assert.match(text,/Grouped BOM:[\s\S]*BOM references: 5 \(unambiguous FIT 3, DNP 2\)[\s\S]*Findings: 3\nR3: marked FIT[\s\S]*C1: marked DNP[\s\S]*TP1:/);
 assert.equal(refs.detailCsv({bom:bom.replace('Demo','"a\nb"'),placement}),'bom_csv_start_lines,placement_csv_start_lines,issue_code\r\n2,,fit_missing\r\n4,4,dnp_in_placement\r\n,5,not_in_bom\r\n');
 assert.match(refs.run({bom:bom.replace('R3','R1'),placement}),/R1: repeated BOM reference on lines 2, 2/);
});
test('Grouped BOM rejects ambiguous ranges, wrong counts and oversized groups at file selection and run',()=>{
 const bom=refs.kicadGroupedFixture(),placement=refs.kicadMembershipFixture();
 for(const bad of [bom.replace('3,\n','2,\n'),bom.replace('R1, R2, R3','R1-R3'),bom.replace('R2',''),bom.replace('R2','R2\n'),bom.replace('"R1, R2, R3"','R1,R2,R3'),bom.replace('R1, R2, R3',Array(2000).fill('R1').join(',')).replace(',3,\n',',2000,\n')]){
  assert.throws(()=>refs.validateCsvFile('bom',bad));
  assert.throws(()=>refs.run({bom:bad,placement}));
 }
});

test('KiCad BOM preserves literal terminal IDs without accepting compressed ranges',()=>{
 const bom='Refs,Value,Footprint,Qty,DNP\n"SMB-19-A1, SMB-19-K1",Clip,Demo,2,';
 const placement='Ref,Val,Package,PosX,PosY,Rot,Side\nSMB-19-A1,Clip,Demo,0,0,0,top\nSMB-19-K1,Clip,Demo,1,0,0,top';
 refs.validateCsvFile('bom',bom);
 assert.match(refs.run({bom,placement}),/Findings: 0/);
 assert.match(refs.detailCsv({bom,placement:placement.split('\n').slice(0,2).join('\n')}),/2,,fit_missing/);
 assert.match(refs.detailCsv({bom:bom+'DNP',placement}),/2,3,dnp_in_placement/);
 assert.throws(()=>refs.validateCsvFile('bom',bom.replace(',2,',',1,')),/Qty/);
 for(const id of ['C3-C18','R1-3','SMB-19-A1-SMB-19-K1','SMB-19-A1-2','A'.repeat(60)+'-1-B1']){
  assert.throws(()=>refs.validateCsvFile('bom',bom.replace('SMB-19-A1',id)),/without ranges/);
 }
 assert.match(refs.run({bom:'designators\tintent\nC3-C18\tFIT',placement:'designator\nC3-C18'}),/Findings: 0/);
});

test('KiBot JLCPCB vendor groups are membership only, not fitted intent',()=>{
 const bom='\uFEFF"Comment","Designator","Footprint","LCSC Part #"\r\n"private\nvalue","J1, J2",Demo,C123\r\nDemo,R1,Test,';
 const placement='Designator,Val,Package,Mid X,Mid Y,Rotation,Layer\nJ1,a,b,1,2,0,top\nR1,a,b,1,2,0,top';
 const x={bom,placement};
 refs.validateCsvFile('bom',bom);
 assert.match(refs.run(x),/membership only[\s\S]*BOM references: 3[\s\S]*exactly once: 2\nFindings: 1\nJ2: listed/);
 for(const result of [refs.run(x),refs.reviewCsv(x),refs.detailCsv(x)])assert.doesNotMatch(result,/FIT|DNP|private|C123|fit_missing/);
 assert.equal(refs.detailCsv(x),'bom_csv_start_lines,placement_csv_start_lines,issue_code\r\n2,,listed_missing\r\n');
 assert.match(refs.run({...x,bom:bom.replace('J2','J1')}),/repeated BOM reference/);
 assert.match(refs.run({...x,placement:placement.replace('J1','j1')}),/Case-only difference/);
 for(const bad of [bom.replace('Designator','Refs'),bom.replace('J1, J2','J1-J2'),bom.replace('J1, J2',''),bom.replace('C123','C123,other'),bom.replace('J1, J2',Array(2001).fill('J1').join(','))]){
   assert.throws(()=>refs.validateCsvFile('bom',bad));
   assert.throws(()=>refs.run({bom:bad,placement}));
 }
 assert.throws(()=>refs.run({bom:'designators\tintent\nR1\tLISTED',placement}),/FIT or DNP/);
});

test('Shopify variant ambiguity shows bounded physical before lines without inventing a unique match',()=>{
 const t=tools.get('shopify-product-csv-variant-target-review');
 const {twoOriginals:a,oneOriginal:b}=t.quickDemos;
 assert.match(t.run(a),/DUPLICATE_BEFORE_TARGET\. Before lines: 2, 3\./);
 assert.equal(t.reviewCsv(a),'draft_line,unique_before_line,issue_code\r\n2,,DUPLICATE_BEFORE_TARGET\r\n');
 assert.match(t.run(b),/exact existing targets: 1; review: 0/);
 assert(t.isFictionalRun(a)&&t.isFictionalRun(b));
 const many={...a,before:a.before.replace('Mug','"Mug\nSample"')+'\nmug,,Color,Teal,A3'.repeat(5)};
 assert.match(t.run(many),/Before lines: 2, 4, 5, 6, 7 \(first 5 of 7\)/);
 assert.doesNotMatch(t.run(many)+t.reviewCsv(many),/Teal|Sample|A9/);
 assert.equal(t.run(sample(t)),t.expected);
});

test('Five-column JLCPCB placement accepts both documented layouts for membership only',()=>{
 for(const [end,row] of [['Layer,Rotation','Top,90'],['Rotation,Layer','90,Top']]){
  const placement='\uFEFFDesignator,Mid X,Mid Y,'+end+'\r\n"R1",1,2,'+row+'\r\nC1,1,2,'+row;
  refs.validateCsvFile('placement',placement);
  const x={bom:'designators\tintent\nR1,R2\tFIT\nC1\tDNP',placement};
  assert.equal(refs.detailCsv(x),'bom_tsv_lines,placement_csv_start_lines,issue_code\r\n2,,fit_missing\r\n3,3,dnp_in_placement\r\n');
  assert.throws(()=>pos.validateCsvFile('plan',placement),/exact KiCad/);
  for(const bad of [placement+',extra',placement.replace('Mid X','Mid Y'),placement.replace('R1','R1,R2'),placement.replace('C1,1','C1')]){
   assert.throws(()=>refs.validateCsvFile('placement',bad));
   assert.throws(()=>refs.run({...x,placement:bad}));
  }
 }
});
