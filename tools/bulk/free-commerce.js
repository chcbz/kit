(() => {
'use strict';
const field=(id,label,sample)=>[id,label,sample,'text'];
const requireThat=(value,message)=>{if(!value)throw new Error(message)};
function fixed(value,label,places){
  const match=/^(\d{1,9})(?:\.(\d+))?$/.exec(String(value??'').trim());
  requireThat(match&&(match[2]||'').length<=places,label+' must be a non-negative decimal with up to '+places+' decimal places.');
  return BigInt(match[1]+(match[2]||'').padEnd(places,'0'));
}
const amount=cents=>cents/100n+'.'+String(cents%100n).padStart(2,'0');
const supplierActivityKinds=['invoice','credit','payment'];
const activityColumns=['activity','statement_count','statement_gross_amount','ap_count','ap_gross_amount'];
const supplierActivitySample='invoice\t1\t120.00\t1\t120.00\ncredit\t1\t30.00\t0\t0.00\npayment\t1\t90.00\t1\t120.00';
const supplierActivityControl='invoice\t1\t120.00\t1\t120.00\ncredit\t1\t30.00\t1\t30.00\npayment\t1\t90.00\t1\t90.00';
const supplierActivityText=s=>String(s??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
const activityIssues={count_differs:'document count differs',total_differs:'gross amount differs'};
function supplierActivity(rows){
  const source=String(rows??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  requireThat(source.length<=1200,'Use three summary rows (up to 1,200 characters).');
  const lines=source.split('\n');
  let firstLine=1;
  while(lines.length&&!lines[0].trim()){lines.shift();firstLine++;}
  while(lines.length&&!lines.at(-1).trim())lines.pop();
  const csv=Boolean(lines.length&&!lines[0].includes('\t')&&lines[0].includes(','));
  const split=line=>line.split(csv?',':'\t').map(v=>csv?v.trim().replace(/^"([^"]*)"$/,'$1').trim():v.trim());
  const header=lines.length?split(lines[0]):[];
  let order=activityColumns.map((_,i)=>i);
  if(csv||lines.length===4||header.includes('activity')){
    order=activityColumns.map(name=>header.indexOf(name));
    requireThat(header.length===5&&order.every(i=>i>=0),'Line '+firstLine+': use the five exact activity summary column names; CSV requires headers.');
    lines.shift();firstLine++;
  }
  requireThat(lines.length===3,'Enter all three summary rows: invoice, credit, and payment.');
  const byKind=new Map(),findings=[],checks=[];
  let statementNet=0n,apNet=0n;
  for(const [i,line] of lines.entries()){
    const n=firstLine+i,values=split(line),[kind,countS,amountS,countA,amountA]=order.map(j=>values[j]);
    requireThat(values.length===5&&supplierActivityKinds.includes(kind)&&!byKind.has(kind),
      'Line '+n+': use a unique invoice, credit or payment row and exactly five fields.');
    const count=v=>{requireThat(/^\d{1,7}$/.test(v),'Line '+n+': each count must be a non-negative integer up to 9,999,999.');return +v;};
    const [nS,nA]=[count(countS),count(countA)];
    const [s,a]=[fixed(amountS,'Line '+n+' statement gross amount',2),fixed(amountA,'Line '+n+' AP gross amount',2)];
    requireThat((nS!==0||s===0n)&&(nA!==0||a===0n),'Line '+n+': zero documents cannot have a positive gross amount.');
    const direction=kind==='invoice'?1n:-1n;
    statementNet+=direction*s;apNet+=direction*a;byKind.set(kind,[nS,String(s),nA,String(a)]);
    checks.push([n,kind,'document_count',nS===nA?'agrees':'differs'],
      [n,kind,'gross_amount',s===a?'agrees':'differs']);
    if(nS!==nA)findings.push([n,kind,'count_differs']);
    if(s!==a)findings.push([n,kind,'total_differs']);
  }
  return {netsAgree:statementNet===apNet,findings,checks,signature:JSON.stringify(supplierActivityKinds.map(kind=>byKind.get(kind)))};
}
const activityFixtureSignatures=[supplierActivitySample,supplierActivityControl].map(rows=>supplierActivity(rows).signature);
const activityCsv=tsv=>activityColumns.join(',')+'\n'+tsv.replace(/\t/g,',');
function supplierActivityReport({rows}){
 const {netsAgree,findings}=supplierActivity(rows);
 return ['Net activity: '+(netsAgree?'agrees':'differs')+'. Count or gross amount findings: '+findings.length+'.',
   ...findings.map(([n,kind,code])=>'Line '+n+' ('+kind+'): '+activityIssues[code]+'.'),
   'Compares only the supplied summaries. Equal totals do not match individual documents or reconcile the account.'
 ].join('\n');
}
const bridgeColumns='source,currency,opening,invoices_gross,credits_gross,payments_gross,other_signed,calculated_closing,reported_closing,calculated_minus_reported'.split(',');
const bridgeFixture=bridgeColumns.join(',')+'\nsupplier_statement,USD,1000.00,120.00,30.00,90.00,0.00,1000.00,1000.00,0.00\nap_ledger,USD,1000.00,120.00,0.00,120.00,0.00,1000.00,1000.00,0.00';
const bridgeBalanced=bridgeFixture.replace('ap_ledger,USD,1000.00,120.00,0.00,120.00,','ap_ledger,USD,1000.00,120.00,30.00,90.00,');
const bridgeStale=bridgeFixture.replace('90.00,0.00,1000.00,1000.00,0.00','90.00,0.00,970.00,1000.00,-30.00');
function supplierBridge(input){
  const text=supplierActivityText(input);
  requireThat(text.length<=3000,'Use the two-source worksheet only (up to 3,000 characters).');
  const lines=text.split('\n');
  const split=line=>line.split(',').map(s=>s.trim().replace(/^"([^"]*)"$/,'$1'));
  const header=split(lines[0]);
  requireThat(lines.length===3&&header.length===10&&header.every((v,i)=>v===bridgeColumns[i]),'Use the exact worksheet header and two data rows.');
  const sources=new Map();
  const parseMoney=(value,limit=12)=>{
    const match=/^(-?)(\d{1,13})(?:\.(\d{1,2}))?$/.exec(value);
    return match&&match[2].length<=limit?(match[1]?-1n:1n)*BigInt(match[2]+(match[3]||'').padEnd(2,'0')):null;
  };
  const money=(value,label,signed)=>{
    const parsed=parseMoney(value);
    requireThat(parsed!==null&&(signed||!value.startsWith('-')),label+' needs an explicit '+(signed?'signed decimal':'non-negative decimal')+' with at most two places.');
    return parsed;
  };
  for(const [i,line] of lines.slice(1).entries()){
    const cols=split(line),[side,currency]=cols,label='Line '+(i+2)+': ';
    requireThat(cols.length===10&&['supplier_statement','ap_ledger'].includes(side)&&!sources.has(side),label+'use ten columns and one row per source.');
    requireThat(/^[A-Z]{3}$/.test(currency),label+'enter a three-letter uppercase currency code.');
    const values=[2,3,4,5,6,8].map(j=>money(cols[j],label+bridgeColumns[j],[2,6,8].includes(j)));
    const [opening,invoice,credit,payment,other,closing]=values;
    const computed=opening+invoice-credit-payment+other;
    const readback=[[7,computed],[9,computed-closing]].flatMap(([j,expected])=>{
      if(!cols[j])return [];
      const parsed=parseMoney(cols[j],13);
      return parsed===expected?[]:[[bridgeColumns[j],parsed===null?'unreadable':'does not match recomputation']];
    });
    sources.set(side,{currency,values,computed,row:i+1,readback});
  }
  const a=sources.get('supplier_statement'),b=sources.get('ap_ledger');
  requireThat(a.currency===b.currency,'Both source rows must use the same currency.');
  return [a,b];
}
// Comparisons are of the gross fields as entered, not their signed effects on closing.
const bridgeValueFields=['opening','invoices_gross','credits_gross','payments_gross','other_signed','reported_closing'];
const bridgeSignature=rows=>JSON.stringify(supplierBridge(rows).map(row=>row.values.map(String)));
const bridgeSamples=new Set([bridgeFixture,bridgeBalanced].map(bridgeSignature));
function bridgeExceptions(pair){
  const issues=[];
  for(const [i,{values,computed,readback}] of pair.entries()){
    const side=i?'ap_ledger':'supplier_statement';
    if(computed!==values[5])issues.push([side,'reported_closing',computed>values[5]?'computed_higher':'computed_lower']);
    for(const [field,issue] of readback)
      issues.push([side,field,issue==='unreadable'?'unreadable':'stale_calculation']);
  }
  bridgeValueFields.forEach((field,j)=>{
    const a=pair[0].values[j],b=pair[1].values[j];
    if(a!==b)issues.push(['between_sources',field,a>b?'supplier_higher':'ap_higher']);
  });
  return issues;
}
function bridgeCsv({rows}){
  return ['scope,field,finding',...bridgeExceptions(supplierBridge(rows)).map(r=>r.join(','))].join('\r\n')+'\r\n';
}
function supplierBridgeReport({rows}){
  const pair=supplierBridge(rows);
  const labels=['opening balance','invoice gross','credit gross','payment gross','other signed activity','reported closing balance'];
  const differs=labels.filter((_,i)=>pair[0].values[i]!==pair[1].values[i]);
  return [...pair.map(({values,computed},i)=>
    (i?'AP ledger':'Supplier statement')+' roll-forward: '+(computed===values[5]?'matches its reported close.':'does not match its reported close.')),
    'Between sources: '+(differs.length?differs.join(', ')+' differ.':'no listed fields differ.'),
    ...bridgeExceptions(pair).filter(([,field])=>bridgeValueFields.includes(field)).map(([scope,field,code])=>{
      if(scope==='between_sources')return 'Higher '+labels[bridgeValueFields.indexOf(field)]+': '+(code==='supplier_higher'?'supplier statement.':'AP ledger.');
      return (scope==='ap_ledger'?'AP ledger':'Supplier statement')+': recomputed close is '+(code==='computed_higher'?'above':'below')+' the reported close.';
    }),
    ...(pair[0].computed===pair[1].computed&&differs.some(label=>label!==labels[5])?
      ['The differences offset in the recomputed close. Check the underlying documents before treating the balances as reconciled.']:[]),
    ...pair.flatMap(({row,readback})=>readback.map(([field,issue])=>'CSV data row '+row+': '+field+' '+issue+'; not used in the balance check.')),
    'Uses supplied summaries only. Not a transaction match or confirmation of scope.'].join('\n');
}
const units={mg:['weight',1n],g:['weight',1000n],kg:['weight',1000000n],ml:['volume',1n],l:['volume',1000n]};
function measure(input,label){
  const match=/^(\d+(?:\.\d+)?)\s*(mg|g|kg|ml|l)$/i.exec(String(input??'').trim());
  requireThat(match,label+' must be a number followed by mg, g, kg, ml or l.');
  const code=match[2].toLowerCase(),[dimension,scale]=units[code],value=fixed(match[1],label,6);
  requireThat(value>0n,label+' must be greater than zero.');
  return {dimension,base:value*scale,label:match[1]+' '+code};
}
globalThis.KitPack=[
  {id:'supplier-ap-balance-bridge-review',title:'Supplier statement and AP balance bridge review',zh:'供应商对账单与应付期初期末余额核对',
    desc:'Check both opening-to-closing roll-forwards and find offsetting gross differences from one two-source CSV worksheet. No ledger access or transaction matching.',
    zhDesc:'本地复算两份期初至期末余额，并从双来源 CSV 找出相互抵消的分项差异。不访问账务系统，不逐笔配对。',
    evidence:['https://www.freelancer.com/projects/sap/Supplier-Reconciliation-Project-SAP-HANA','https://github.com/DT-09/LedgerTrace/issues/11'],
    fields:[['rows','Two-source balance bridge worksheet (CSV)',bridgeFixture,'area']],
    holdFailedFileInputs:true,discardPriorOnFile:true,failedFileLabels:{rows:'balance bridge worksheet'},
    validateTsvFile(_key,rows){supplierBridge(rows);},
    isFictionalRun({rows}){
      try{return bridgeSamples.has(bridgeSignature(rows));}
      catch{return false;}
    },
    quickDemos:{bridgeOffset:{rows:bridgeFixture},bridgeAligned:{rows:bridgeBalanced},bridgeStale:{rows:bridgeStale}},
    reviewCsv:bridgeCsv,
    run:supplierBridgeReport,
    expected:'Supplier statement roll-forward: matches its reported close.\nAP ledger roll-forward: matches its reported close.\nBetween sources: credit gross, payment gross differ.\nHigher credit gross: supplier statement.\nHigher payment gross: AP ledger.\nThe differences offset in the recomputed close. Check the underlying documents before treating the balances as reconciled.\nUses supplied summaries only. Not a transaction match or confirmation of scope.'},
  {id:'supplier-ap-activity-summary-tieout',title:'Supplier statement vs AP activity summary',zh:'供应商对账单与应付分项汇总核对',
    desc:'Compare invoice, credit note, and payment counts and gross amounts in two prepared summaries. Flag offsetting differences even when net activity agrees, without opening supplier transaction files.',
    zhDesc:'核对同一供应商两份已汇总的发票、贷项和付款笔数及金额；净额相同也显示抵消的差异，不读取交易明细。',
    evidence:['https://www.freelancer.com/projects/sap/Supplier-Reconciliation-Project-SAP-HANA','https://github.com/DT-09/LedgerTrace/issues/11'],
    fields:[['rows','Three prepared activity summary rows (CSV or TSV)',supplierActivitySample,'area']],
    cleanFixture:supplierActivityControl,
    csvFixtures:{offset:activityCsv(supplierActivitySample),matching:activityCsv(supplierActivityControl)},
    quickDemos:{offset:{rows:activityCsv(supplierActivitySample)},matching:{rows:activityCsv(supplierActivityControl)}},
    holdFailedFileInputs:true,discardPriorOnFile:true,failedFileLabels:{rows:'activity summary'},
    isFictionalRun({rows}){try{return activityFixtureSignatures.includes(supplierActivity(rows).signature);}catch{return false;}},
    validateTextFileForField(rows){supplierActivity(rows);},
    run:supplierActivityReport,
    reviewCsv({rows}){return 'input_line,activity_type,issue_code\r\n'+supplierActivity(rows).findings.map(r=>r.join(',')+'\r\n').join('');},
    detailExportSuffix:'summary',
    detailCsv({rows}){
      const {netsAgree,checks}=supplierActivity(rows);
      return ['input_line,activity_type,check,status',',,signed_net_activity,'+(netsAgree?'agrees':'differs'),
        ...checks.map(r=>r.join(','))].join('\r\n')+'\r\n';
    },
    expected:'Net activity: agrees. Count or gross amount findings: 3.\nLine 2 (credit): document count differs.\nLine 2 (credit): gross amount differs.\nLine 3 (payment): gross amount differs.\nCompares only the supplied summaries. Equal totals do not match individual documents or reconcile the account.'},
  {id:'merchant-metric-unit-price',title:'Merchant metric unit price preview',zh:'商品公制单位价预览',
    desc:'Check the arithmetic behind a merchant feed unit price per stated weight or volume. Supports mg, g, kg, ml and l and a price with up to two decimals. Rounds half up for this preview; does not validate allowed base quantities, tax or storefront display.',
    zhDesc:'按商品净重或净容量与基准用量计算单位价，支持 mg、g、kg、ml 和 l。仅预览算术，不判断基准用量是否被平台接受、税费或实际展示。',
    evidence:['https://support.google.com/merchants/answer/6324455?hl=en','https://support.google.com/merchants/answer/6324490?hl=en'],
    fields:[field('price','Whole item price (no currency symbol)','65.00'),field('quantity','Total measure in the item (for example 7.5 l)','7.5 l'),field('reference','Base measure to display (for example 750 ml)','750 ml')],
    run({price,quantity,reference}){
      const a=measure(quantity,'Item measure'),b=measure(reference,'Base measure'),p=fixed(price,'Item price',2);
      requireThat(a.dimension===b.dimension,'Item and base must both be weight or both be volume.');
      const numerator=p*b.base;
      return 'Preview: '+amount((2n*numerator+a.base)/(2n*a.base))+' per '+b.label+' (same currency as input).';
    },
    expected:'Preview: 6.50 per 750 ml (same currency as input).'},
  {id:'stripe-manual-payout-remainder',title:'Stripe HUF/TWD manual payout remainder',zh:'Stripe 福林与新台币手动打款余数',
    desc:'From an available HUF or TWD balance, show the largest whole-unit manual payout amount and fractional remainder. This is an API amount preview, not a payout initiation or eligibility check.',
    zhDesc:'把可用福林或新台币余额换算为最大整单位手动打款参数，显示剩余零头。不发起打款、不验证账户资格。',
    evidence:['https://docs.stripe.com/currencies#special-cases'],
    fields:[field('currency','Currency (HUF or TWD)','HUF'),field('balance','Available balance in displayed units','10.45')],
    run({currency,balance}){
      const code=String(currency??'').trim().toUpperCase();
      requireThat(code==='HUF'||code==='TWD','This check only supports HUF and TWD.');
      const cents=fixed(balance,'Available balance',2),payout=cents/100n*100n;
      return (payout?'Manual payout amount field: '+payout:'No positive whole-unit payout from this balance.')+
        '\nFractional remainder: '+code+' '+amount(cents-payout);
    },
    expected:'Manual payout amount field: 1000\nFractional remainder: HUF 0.45'}
];
})();
