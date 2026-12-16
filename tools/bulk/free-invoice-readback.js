(() => {
'use strict';
const base='https://docs.peppol.eu/poacc/billing/3.0/rules/ubl-tc434/';
const field=(k,l,v,type='text')=>[k,l,v,type];
function money(raw,label,optional=false){
  const s=String(raw??'').trim();
  if(!s&&optional)return 0n;
  const m=/^(-?)(\d{1,14})(?:\.(\d{1,2}))?$/.exec(s);
  if(!m)throw Error(label+' needs a signed decimal with 1–14 whole digits and up to two decimal places.');
  return (m[1]?-1n:1n)*(100n*BigInt(m[2])+BigInt((m[3]||'').padEnd(2,'0')));
}
function fmt(n){const a=n<0n?-n:n;return (n<0n?'-':'')+a/100n+'.'+String(a%100n).padStart(2,'0');}
function review(label,expected,observed){
  const delta=observed-expected;
  return 'Expected '+label+': '+fmt(expected)+'.\nReadback minus expected: '+(delta>0n?'+':'')+fmt(delta)+(delta===0n?' (matches).':'.');
}
function rows(raw){
  const s=String(raw??'');
  if(s.length>70000)throw Error('Paste text within 70,000 characters.');
  const lines=s.replace(/^\uFEFF/,'').split(/\r\n?|\n/).map((v,i)=>[v,i+1]).filter(([v])=>v.trim());
  if(!lines.length||lines.length>1000)throw Error('Supply 1–1,000 data lines.');
  return lines;
}
function rate(raw,label){
  const m=/^(\d{1,4})(?:\.(\d{1,4}))?$/.exec(String(raw??'').trim());
  if(!m)throw Error(label+' needs a percent without the % sign (up to four decimals).');
  return BigInt(m[1])*10000n+BigInt((m[2]||'').padEnd(4,'0'));
}
const settlementRows='kind\tamount';
const plugSample='kind\tamount\nline\t120.00\nline\t60.00\nrounding\t20.00';
function roundingRows(raw){
  const [[header,headerLine],...entries]=rows(raw);
  if(headerLine!==1||header!==settlementRows)throw Error('Use the exact TSV header on line 1: kind, then amount.');
  const parsed=entries.map(([line,index])=>{
    const cells=line.split('\t');
    if(cells.length!==2||!['line','rounding'].includes(cells[0]))
      throw Error('Line '+index+': use line or rounding and a signed amount in two tab-separated fields.');
    return {index,kind:cells[0],value:money(cells[1],'Line '+index)};
  });
  if(!parsed.some(entry=>entry.kind==='line'))throw Error('Provide at least one ordinary line.');
  return parsed;
}
const abs=n=>n<0n?-n:n;
function roundingTieout({data,total,limit}){
  const max=money(limit,'Rounding limit'),reported=money(total,'Reported total'),input=roundingRows(data);
  if(max<0n)throw Error('The rounding limit must be nonnegative.');
  let ordinary=0n,net=0n,gross=0n;
  const findings=[];
  for(const {index,kind,value} of input){
    if(kind==='line')ordinary+=value;
    else{
      const magnitude=abs(value);
      net+=value;gross+=magnitude;
      if(magnitude>max)findings.push([index,'adjustment_row_above_limit']);
    }
  }
  const residual=reported-ordinary,difference=residual-net;
  if(abs(residual)>max)findings.push(['','unadjusted_residual_above_limit']);
  if(gross>max)findings.push(['','absolute_adjustments_above_limit']);
  if(difference!==0n)findings.push(['','export_total_mismatch']);
  return {ordinary,net,gross,residual,difference,max,findings};
}
const roundingNames={
  adjustment_row_above_limit:'rounding row exceeds the limit',
  unadjusted_residual_above_limit:'difference before rounding exceeds the limit',
  absolute_adjustments_above_limit:'absolute rounding total exceeds the limit',
  export_total_mismatch:'exported total differs even after all listed adjustments'
};
const prepaidExamples={
 omittedPaid:{gross:'120.00',prepaid:'',rounding:'',found:'120.00',recorded:'120.00'},
 includedPaid:{gross:'120.00',prepaid:'120.00',rounding:'',found:'0.00',recorded:'120.00'},
 partialPaid:{gross:'120.00',prepaid:'25.00',rounding:'-0.02',found:'94.98',recorded:'30.00'}
};
globalThis.KitPack=[
  {id:'export-rounding-adjustment-guard',title:'Export rounding adjustment guard',zh:'导出补差舍入金额复核',
   desc:'Check whether rounding rows are hiding a difference between the exported total and ordinary line amounts. Use one currency, signed decimals and an explicit maximum. The checker does not change the export or determine accounting policy.',
   zhDesc:'对照导出总额与普通明细，检查舍入补差是否掩盖差异。使用单一币种、有符号金额及明确的上限；不修改数据、不判断会计政策。',
   evidence:['https://github.com/leonarduk/allotmint/issues/11614','https://github.com/Open-LEG-ch/openleg/issues/684'],
   fields:[field('data','TSV: kind and amount (line or rounding)',plugSample,'area'),
    field('total','Total reported by the export','200.00'),field('limit','Maximum acceptable rounding magnitude, inclusive','0.05')],
   offlineInvalid:{key:'limit',value:'-0.01'},
   normalizeRawExample(key,value){
    return key==='data'?roundingRows(value).map(r=>r.kind+':'+r.value).sort().join('\n'):money(value,key).toString();
   },
   isFictionalRun({data,total}){
    try{return money(total,'Total')===20000n&&this.normalizeRawExample('data',data)===this.normalizeRawExample('data',plugSample);}
    catch{return false;}
   },
   validateTsvFile(_key,text){roundingRows(text);},
   run(input){
    const {ordinary,net,gross,residual,difference,max,findings}=roundingTieout(input);
    return ['Ordinary lines: '+fmt(ordinary)+'.','Reported minus ordinary lines: '+fmt(residual)+'.',
      'Rounding net: '+fmt(net)+'; sum of absolute rounding rows: '+fmt(gross)+'.',
      'Residual after rounding rows: '+fmt(difference)+' ('+(difference===0n?'adds up':'does not add up')+').',
      'Rounding limit: '+fmt(max)+' (inclusive).','Findings: '+findings.length+'.',
      ...findings.slice(0,50).map(([row,code])=>(row?'Line '+row+': ':'Summary: ')+roundingNames[code]+'.'),
      ...(findings.length>50?['The findings CSV includes all flagged rows.']:[]),
      'Arithmetic only. This does not verify missing items, currency or policy.'].join('\n');
   },
   reviewCsv(input){
    return 'input_tsv_line,issue_code\r\n'+roundingTieout(input).findings.map(([row,code])=>row+','+code+'\r\n').join('');
   },
   expected:'Ordinary lines: 180.00.\nReported minus ordinary lines: 20.00.\nRounding net: 20.00; sum of absolute rounding rows: 20.00.\nResidual after rounding rows: 0.00 (adds up).\nRounding limit: 0.05 (inclusive).\nFindings: 3.\nLine 4: rounding row exceeds the limit.\nSummary: difference before rounding exceeds the limit.\nSummary: absolute rounding total exceeds the limit.\nArithmetic only. This does not verify missing items, currency or policy.'},
  {id:'peppol-payable-amount-readback',title:'Peppol payable amount readback',zh:'Peppol 应付金额核对',
   desc:'Compare one exported BT-115 payable amount to tax-inclusive total minus prepaid amount plus rounding under BR-CO-16. All values must already be in the same invoice currency with at most two decimal places. No XML, exchange or payment.',
   zhDesc:'按 BR-CO-16 对照含税总额减预付加舍入差额。所有金额须已使用同一发票币种且最多两位小数；不处理 XML、换汇或付款。',
   evidence:[base+'BR-CO-16/'],
   fields:[field('gross','BT-112 Invoice total with VAT','118.40'),field('prepaid','BT-113 Prepaid amount (blank = 0)','10'),
     field('rounding','BT-114 Rounding adjustment (blank = 0)','-0.05'),field('found','BT-115 Exported payable','108.40'),
     field('recorded','Independent amount already paid at invoice issue (optional; blank skips comparison)','')],
   quickDemos:prepaidExamples,
   isFictionalRun(input){return Object.values(prepaidExamples).some(example=>Object.keys(example).every(key=>input[key]===example[key]));},
   run({gross,prepaid,rounding,found,recorded}){
     const total=money(gross,'Total with VAT'),paid=money(prepaid,'Prepaid',true),
       adjust=money(rounding,'Rounding',true),due=money(found,'Exported payable');
     const report=review('payable',total-paid+adjust,due);
     if(!String(recorded??'').trim())return report;
     const ledger=money(recorded,'Independent paid amount');
     return report+'\nBT-113 minus independent paid amount: '+fmt(paid-ledger)+
       (paid===ledger?' (matches).':' (differs).')+
       '\n'+review('payable using independent amount',total-ledger+adjust,due)+
       '\nComparison only. Check the invoice date, currency and payment allocation before changing either record.';
   },
   expected:'Expected payable: 108.35.\nReadback minus expected: +0.05.'},
  {id:'peppol-tax-exclusive-total-readback',title:'Peppol tax-exclusive invoice total readback',zh:'Peppol 未税发票总额核对',
   desc:'Compare header BT-109 with the sum of supplied BT-131 line net amounts minus document allowances plus document charges under BR-CO-13. Use all lines in a single currency; do not re-enter allowances already reflected in line net amounts.',
   zhDesc:'按 BR-CO-13 比对 BT-109：行净额合计减文档级折让加文档级收费。须录同一币种全部行，已计入行净额的折让不要重录。',
   evidence:[base+'BR-CO-13/'],
   fields:[field('lines','BT-131 Line net amounts (one per line)','20.25\n47.75\n-2.00','area'),
     field('allow','BT-107 Total document allowances (blank = 0)','5'),field('charge','BT-108 Total document charges (blank = 0)','2.25'),
     field('found','BT-109 Exported tax-exclusive total','63.00')],
   run({lines,allow,charge,found}){
     const sum=rows(lines).reduce((acc,[v,i])=>acc+money(v,'Line '+i),0n);
     return review('tax-exclusive total',sum-money(allow,'Allowances',true)+money(charge,'Charges',true),money(found,'Exported total'));
   },
   expected:'Expected tax-exclusive total: 63.25.\nReadback minus expected: -0.25.'},
  {id:'peppol-document-adjustment-reason-review',title:'Peppol document adjustment reason review',zh:'Peppol 文档级折让与收费原因核对',
   desc:'Find document-level allowance or charge rows that lack both a reason and a reason code (BR-CO-21/22). Paste three tab-separated columns with no header. Does not validate the code list, approve accounting treatment, or check line-level adjustments.',
   zhDesc:'按 BR-CO-21/22 找出原因与原因代码均为空的文档级折让或收费。粘贴三列无表头 TSV；不验证代码表、会计处理或行级折让收费。',
   evidence:[base+'BR-CO-21/',base+'BR-CO-22/'],
   fields:[field('adjustments','TSV per row: allowance or charge, reason, code','allowance\tVolume discount\t\ncharge\t\t\ncharge\t\tFC','area')],
   run({adjustments}){
     const input=rows(adjustments),findings=[];
     for(const [line,i] of input){
       const a=line.split('\t').map(x=>x.trim()),kind=a[0].toLowerCase();
       if(a.length!==3||!['allowance','charge'].includes(kind))throw Error('Line '+i+' needs three tab-separated columns beginning allowance or charge.');
       if(!a[1]&&!a[2])findings.push('Line '+i+': '+kind+' has no reason or reason code ('+(kind==='allowance'?'BR-CO-21':'BR-CO-22')+').');
     }
     return findings.join('\n')||'All '+input.length+' supplied adjustments have reason text or a code. Codes were not validated.';
   },
   expected:'Line 2: charge has no reason or reason code (BR-CO-22).'},
  {id:'peppol-standard-vat-base-readback',title:'Peppol standard-rated VAT base readback',zh:'Peppol 标准税率计税基数核对',
   desc:'Reconcile one standard-rated VAT breakdown amount (BT-116) using lines, document allowances and document charges at the selected rate under BR-S-08. Supply an S-category subset only. Compares the taxable base, not the VAT owed or a schema validation.',
   zhDesc:'按 BR-S-08 汇总指定税率的标准税率（S）行净额与文档级收费／折让，复核一条 BT-116。仅录 S 类别，不计算应纳税额或验证 XML。',
   evidence:[base+'BR-S-08/'],
   fields:[field('target','Breakdown rate, without %','20'),
     field('entries','TSV: line / charge / allowance, rate, amount','line\t20\t100.00\nline\t21\t25.00\ncharge\t20.0\t5.00\nallowance\t20\t2.50','area'),
     field('found','Exported taxable base BT-116','105.00')],
   run({target,entries,found}){
     const selected=rate(target,'Breakdown rate'),observed=money(found,'Exported taxable base');
     if(selected<=0n)throw Error('Use a positive standard VAT rate.');
     let sum=0n,included=0;
     for(const [line,i] of rows(entries)){
       const a=line.split('\t').map(x=>x.trim()),kind=a[0].toLowerCase();
       if(a.length!==3||!['line','charge','allowance'].includes(kind))throw Error('Line '+i+' needs line, charge or allowance, a rate and an amount in three TSV columns.');
       const r=rate(a[1],'Line '+i+' rate'),v=money(a[2],'Line '+i+' amount');
       if(r<=0n)throw Error('Line '+i+': only positive S-category rates belong in this list.');
       if(r!==selected)continue;
       included++;sum+=kind==='allowance'?-v:v;
     }
     if(!included)return 'No supplied entry matches the selected rate. Confirm the source lines before comparing.';
     return 'Included entries at the selected rate: '+included+'.\n'+review('taxable base',sum,observed);
   },
   expected:'Included entries at the selected rate: 3.\nExpected taxable base: 102.50.\nReadback minus expected: +2.50.'}
];
})();
