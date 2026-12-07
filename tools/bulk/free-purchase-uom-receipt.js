(() => {
'use strict';
const head='event\tqty\tbase_per_unit';
const demo=head+'\nbill\t1\t10\ndebit\t5\t1\nreceipt\t0\t1';
const control=head+'\nbill\t1\t10\ndebit\t5\t1\nreceipt\t5\t1';
const csvDemo=demo.split('\n').map(line=>line.split('\t').map(cell=>'"'+cell+'"').join(',')).join('\r\n');
const factor=1000000n,scale=factor*factor;
const norm=value=>String(value??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,'');
const render=n=>{
 const remainder=n%scale;
 return String(n/scale)+(remainder?'.'+remainder.toString().padStart(12,'0').replace(/0+$/,''):'');
};
const notes='Quantity reconciliation only. No value, tax, movement, payment, or document match is authorized.';
function decimal(raw,line){
 const m=/^(\d{1,12})(?:\.(\d{1,6}))?$/.exec(raw?.trim()??'');
 if(!m)throw Error('Line '+line+': use nonnegative decimal quantities and factors with up to six fractional digits.');
 return BigInt(m[1])*factor+BigInt((m[2]??'').padEnd(6,'0'));
}
// No worksheet text is needed: accept simple three-field rows, not multiline cells.
const csvCell='("(?:[^"]|"")*"|[^",]*)';
const csvRow=new RegExp('^'+[csvCell,csvCell,csvCell].join(',')+'$');
const packCsvRow=new RegExp('^'+[csvCell,csvCell].join(',')+'$');
const csvParts=(line,pattern)=>pattern.exec(line)?.slice(1).map(cell=>cell.startsWith('"')?cell.slice(1,-1).replace(/""/g,'"'):cell)??[];
const toPackCsv=tsv=>tsv.split('\n').map(line=>line.replace('\t',',')).join('\r\n');
function table(value){
 const raw=norm(value);
 if(raw.length>26000)throw Error('Use at most 26,000 characters.');
 const [header,...lines]=raw.split('\n');
 function parts(line,csv){
  if(!csv)return line.split('\t');
  return csvParts(line,csvRow);
 }
 const csv=!header.includes('\t');
 if(parts(header,csv).join('\t')!==head||!lines.length||lines.length>200)
  throw Error('Supply the exact comma-separated CSV or tab-separated header and 1–200 rows for one independently matched billed line.');
 return lines.map(line=>parts(line,csv));
}
function read(value){
 const lines=table(value);
 const sums={bill:0n,debit:0n,receipt:0n,return:0n},counts={bill:0,debit:0,receipt:0,return:0};
 let zeroReceipt=false;
 for(const [i,fields] of lines.entries()){
  const line=i+2,kind=fields[0];
  if(fields.length!==3||!Object.hasOwn(sums,kind))throw Error('Line '+line+': use bill, debit, receipt, or return with quantity and units per document unit.');
  const qty=decimal(fields[1],line),conversion=decimal(fields[2],line);
  if(!conversion||!qty&&kind!=='receipt')throw Error('Line '+line+': use a positive factor and positive quantity. Zero is only for a confirmed no-receipt row.');
  if(!qty){
   if(counts.receipt)throw Error('Line '+line+': a confirmed zero receipt cannot also have other receipt rows.');
   zeroReceipt=true;
  }else if(kind==='receipt'&&zeroReceipt)throw Error('Line '+line+': a confirmed zero receipt cannot also have other receipt rows.');
  sums[kind]+=qty*conversion;counts[kind]++;
 }
 if(counts.bill!==1)throw Error('Supply exactly one independently matched billed line.');
 if(zeroReceipt&&counts.return)throw Error('A confirmed zero receipt cannot also have a physical return.');
 return {sums,counts};
}
const packHead='observed_pack_qty\tprinted_label_qty';
const packDemo=packHead+'\n1000\t1000\n1000\t900\n1000\t1100\n300\t300';
const packControl=packHead+'\n1000\t1000\n1000\t1000\n1000\t1000\n300\t300';
const packBoundary='Quantity readback only. Use one receipt line, one snapshot and one stock unit. This does not create stock items, assign labels or approve put-away.';
const packRender=n=>render(n*factor);
const packFormat=value=>norm(value).split('\n',1)[0].includes('\t')?'TSV':'CSV';
const packIsExample=value=>{
 const normalized=norm(value);
 const tokens=packFormat(normalized)==='TSV'?normalized:normalized.split('\n').map(row=>csvParts(row,packCsvRow).join('\t')).join('\n');
 return [packDemo,packControl].includes(tokens);
};
function parsePhysicalPacks(value){
 const raw=norm(value),[header,...lines]=raw.split('\n');
 const format=packFormat(raw),parts=line=>format==='TSV'?line.split('\t'):csvParts(line,packCsvRow);
 if(raw.length>20000||parts(header).join('\t')!==packHead||!lines.length||lines.length>500)
   throw Error('Use the exact two-column CSV or TSV header and 1–500 physical pack rows.');
 const result=[];
 for(const [i,row] of lines.entries()){
   const cells=parts(row),line=i+2;
   if(cells.length!==2)throw Error(format+' line '+line+': expected two cells; keep the separator if the label is unreadable.');
   const observed=decimal(cells[0],line),printed=cells[1].trim()===''?null:decimal(cells[1],line);
   if(observed===0n||printed===0n)throw Error(format+' line '+line+': pack and label quantities must be positive; leave an unknown label blank.');
   result.push({line,observed,printed});
 }
 return result;
}
function packReview({packs,accepted}){
 const rows=parsePhysicalPacks(packs),acceptedValue=String(accepted??'').trim(),target=acceptedValue?decimal(acceptedValue,'accepted quantity'):null;
 if(target===0n)throw Error('Enter a positive accepted total or leave it blank for a pack-only comparison.');
 if(packIsExample(packs)&&target!==null&&target!==3300n*factor)throw Error('Use the fictional receipt total with the sample, or open your own pack tally.');
 let observed=0n,knownLabelTotal=0n,unknown=0;
 const findings=[];
 for(const row of rows){
   observed+=row.observed;
   if(row.printed===null){unknown++;findings.push([row.line,'label_unverified']);continue;}
   knownLabelTotal+=row.printed;
   if(row.printed!==row.observed)findings.push([row.line,row.printed<row.observed?'label_below_physical':'label_above_physical']);
 }
 const tie=target===null?'receipt_total_unverified':observed===target?'':observed<target?'physical_below_receipt':'physical_above_receipt';
 if(tie)findings.unshift(['',tie]);
 return {total:rows.length,observed,knownLabelTotal,unknown,findings,target,tie};
}
const packText={label_unverified:'label quantity unverified',label_below_physical:'label quantity below physical pack',label_above_physical:'label quantity above physical pack'};
function packReport(input){
 const {total,observed,knownLabelTotal,unknown,findings,target,tie}=packReview(input);
 const format=packFormat(input.packs);
 return ['Physical packs: '+total+'; observed stock quantity: '+packRender(observed)+'.',
   target===null?'Accepted receipt total not supplied.':tie?'Physical pack sum differs from accepted receipt total '+packRender(target)+'.':'Physical pack sum agrees with accepted receipt total '+packRender(target)+'.',
   unknown?'Unreadable or missing labels: '+unknown+'; label total not verified.':
    'Printed label total: '+packRender(knownLabelTotal)+(knownLabelTotal===observed?' (agrees in total).':' (differs from physical total).'),
   'Pack positions to review: '+(findings.length-(tie?1:0))+'.',
   ...findings.filter(([line])=>line).slice(0,60).map(([line,k])=>format+' line '+line+': '+packText[k]+'.'),
   ...(findings.length-(tie?1:0)>60?['Preview shows 60 positions; download all findings.']:[]),packBoundary].join('\n');
}
globalThis.KitPack=[{
 id:'purchase-uom-net-receipt-review',title:'Purchase bill and receipt unit check',zh:'采购票据与实收单位核对',
 desc:'Compare one billed purchase line with quantity debit notes, accepted receipts and physical returns. Normalize different pack and piece quantities before comparing; do not assume missing receipt evidence is zero.',
 zhDesc:'统一箱、包、件等单位后，核对一条采购计费行、数量冲减、实收和实物退回；缺收货凭证不当作零。',
 evidence:['https://github.com/frappe/erpnext/issues/67638','https://github.com/frappe/erpnext/pull/67696','https://learn.microsoft.com/en-us/dynamics365/business-central/inventory-how-setup-units-of-measure'],
 fields:[['rows','Matched purchase quantities (CSV or TSV)',demo,'area']],
 control,csvDemo,holdFailedFileInputs:true,
 validateTsvFile(_key,value){read(value);},
 isFictionalRun({rows}){
  try{return [demo,control].includes(head+'\n'+table(rows).map(cells=>cells.join('\t')).join('\n'));}
  catch{return false;}
 },
 run({rows}){
  const {sums:s,counts:c}=read(rows),out=['Billed: '+render(s.bill)+' base units.','Quantity debit notes: '+render(s.debit)+' base units.'];
  if(s.debit>s.bill)out.push('Stop: quantity debit notes exceed the bill. Verify the source scope.');
  else{
   const billed=s.bill-s.debit;
   out.push('Net billed: '+render(billed)+' base units.');
   if(!c.receipt)out.push('Receipt evidence not supplied; no gap calculated.'+(c.return?' Physical returns cannot establish net receipt by themselves.':''));
   else{
    out.push('Accepted receipts: '+render(s.receipt)+' base units.','Physical returns: '+render(s.return)+' base units.');
    if(s.return>s.receipt)out.push('Stop: physical returns exceed accepted receipts. Verify the source scope.');
    else{
     const accepted=s.receipt-s.return;
     out.push('Net accepted: '+render(accepted)+' base units.',
      billed===accepted?'Net billed and net accepted agree on quantity.':
      billed>accepted?'Net billed exceeds net accepted by '+render(billed-accepted)+' base units.':
       'Net accepted exceeds net billed by '+render(accepted-billed)+' base units.');
    }
   }
  }
  return out.concat(notes).join('\n');
 },
 expected:'Billed: 10 base units.\nQuantity debit notes: 5 base units.\nNet billed: 5 base units.\nAccepted receipts: 0 base units.\nPhysical returns: 0 base units.\nNet accepted: 0 base units.\nNet billed exceeds net accepted by 5 base units.\n'+notes
},{
 id:'purchase-receipt-pack-label-quantity-review',title:'Purchase receipt pack label quantity review',zh:'采购收货逐包标签数量核对',
 desc:'Compare the observed quantity in each physical box, canister or reel with its printed label and, optionally, the accepted receipt total. Find offsetting label errors even when the grand total matches.',
 zhDesc:'逐包比对箱、桶或卷的实物数量和标签，可选对照实收行的总数量；即使总数一致，也能发现逐包错标。',
 evidence:['https://github.com/inventree/InvenTree/issues/6221','https://github.com/inventree/InvenTree/issues/6221#issuecomment-3068276852',
  'https://github.com/inventree/InvenTree/issues/6221#issuecomment-4250036788','https://docs.inventree.org/en/latest/purchasing/purchase_order/#received-items',
  'https://docs.inventree.org/en/latest/report/labels/#label-templates'],
 fields:[['packs','Observed and label quantities (CSV or TSV)',packDemo,'area'],['accepted','Accepted receipt quantity, same stock unit (optional)','3300','text']],
 quickDemos:{packLabelControl:{packs:packControl,accepted:'3300'}},fixture:packDemo,repairedFixture:packControl,
 blankCsv:toPackCsv(packHead)+'\r\n',csvFixture:toPackCsv(packDemo)+'\r\n',
 validateTsvFile(_key,value){parsePhysicalPacks(value);},offlineInvalid:{key:'packs',value:packHead+'\n0\t1'},
 holdFailedFileInputs:true,discardPriorOnFile:true,preserveEditedExamplePeers:true,preserveImportedExamplePeers:true,
 examplePeerFields:['accepted'],examplePeerNotice:'The fictional receipt total was cleared. Enter the accepted quantity from your own receipt if available.',
 clearExamplePeersWhen:(key,raw)=>key==='packs'&&Boolean(raw.trim())&&!packIsExample(raw),
 isFictionalField:(key,raw)=>key==='accepted'&&String(raw).trim()==='3300',
 isFictionalRun({packs}){return packIsExample(packs);},
 run:packReport,
 reviewCsv(input){return [packFormat(input.packs).toLowerCase()+'_line,issue',...packReview(input).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
 expected:packReport({packs:packDemo,accepted:'3300'})
}];
})();
