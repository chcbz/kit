(() => {
'use strict';
const field=(key,label,value,type='text')=>[key,label,value,type];
const docs='https://docs.stripe.com/';
const balanceSpec=docs+'api/balance_transactions/object';
const balanceTool='stripe-balance-transaction-fee-tieout';
const demoBalance=(id,amount,fee,net,fees)=>({id:'txn_KitDemo'+id,object:'balance_transaction',currency:'usd',amount,fee,net,
  ...(fees===undefined?{}:{fee_details:fees.map(amount=>({amount,currency:'usd'}))})});
const balanceExample=JSON.stringify([demoBalance('A',10000,320,9680,[290,30]),demoBalance('B',-10000,-290,-9710,[-290]),
  demoBalance('C',10000,320,9680,[290]),demoBalance('D',10000,320,9700)],null,2);
const zeroFee=demoBalance('ZeroFee',700,0,700,[]);
const zeroFeeEmpty=JSON.stringify(zeroFee,null,2);
const zeroFeeNull=JSON.stringify({...zeroFee,fee_details:null},null,2);
const disputeBalanceRows=[
  {...demoBalance('DisputeDebit',-6500,1500,-8000,[1500]),reporting_category:'dispute'},
  {...demoBalance('DisputeReversal',6500,0,6500,[]),reporting_category:'dispute_reversal'}
];
const disputeBalanceControl=JSON.stringify(disputeBalanceRows,null,2);
const disputeBalanceMismatch=JSON.stringify([disputeBalanceRows[0],{...disputeBalanceRows[1],net:8000}],null,2);
const balanceObject=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function balanceBatch(raw){
  const text=String(raw??'').replace(/^\uFEFF/,'');
  if(text.length>160000)throw Error('Use at most 160,000 characters.');
  let data;
  try{data=JSON.parse(text);}catch{throw Error('Use saved Stripe Balance Transaction JSON.');}
  const list=data?.object==='list';
  if(list&&(!Array.isArray(data.data)||typeof data.has_more!=='boolean'))
    throw Error('Use a saved Stripe list response with a data array and boolean has_more.');
  const rows=list?data.data:Array.isArray(data)?data:[data];
  if(!rows.length||rows.length>100||!rows.some(row=>row?.object==='balance_transaction'))
    throw Error('Supply 1–100 Stripe Balance Transactions, not Charge, Refund or Event objects.');
  return {rows,more:list?data.has_more:undefined};
}
function balanceReview(raw){
  const {rows,more}=balanceBatch(raw),counts=new Map();
  for(const row of rows)if(row?.object==='balance_transaction'&&typeof row.id==='string')
    counts.set(row.id,(counts.get(row.id)||0)+1);
  const all=rows.map((row,i)=>{
    const issues=[];
    const add=(side,state,code,message)=>issues.push({pos:i+1,side,state,code,message});
    if(row?.object!=='balance_transaction'||typeof row.id!=='string'||!/^txn_[A-Za-z0-9_]+$/.test(row.id)){
      add('record','unchecked','invalid_balance_transaction','not a balance transaction with a transaction ID.');
      return issues;
    }
    if(counts.get(row.id)>1){
      add('record','unchecked','duplicate_transaction','transaction ID repeats in the supplied records.');
      return issues;
    }
    if(typeof row.currency!=='string'||!/^[a-z]{3}$/.test(row.currency)||!Number.isSafeInteger(row.fee)){
      add('record','unchecked','invalid_currency_or_fee','currency or signed integer fee is missing or invalid.');
      return issues;
    }
    const fee=BigInt(row.fee);
    if(![row.amount,row.net].every(Number.isSafeInteger))
      add('net','unchecked','invalid_amount_or_net','amount or net is missing or not a safe JSON integer.');
    else if(BigInt(row.amount)-fee!==BigInt(row.net))
      add('net','different','net_mismatch','amount minus fee does not equal reported net.');
    if(!Object.hasOwn(row,'fee_details')||row.fee_details===null)
      add('details','unchecked','fee_details_missing','fee detail is missing or null; do not infer zero.');
    else if(!Array.isArray(row.fee_details)||row.fee_details.length>250||
      row.fee_details.some(x=>!balanceObject(x)||!Number.isSafeInteger(x.amount)||typeof x.currency!=='string'||!/^[a-z]{3}$/.test(x.currency)))
      add('details','unchecked','invalid_fee_details','fee detail needs up to 250 rows with signed integer amounts and lowercase currencies.');
    else if(row.fee_details.some(x=>x.currency!==row.currency))
      add('details','unchecked','fee_detail_currency_mismatch','a fee detail uses a different currency; no conversion attempted.');
    else if(row.fee_details.reduce((n,x)=>n+BigInt(x.amount),0n)!==fee)
      add('details','different','fee_details_mismatch','sum of supplied fee details does not equal the reported fee.');
    return issues;
  });
  return {total:rows.length,more,passed:all.filter(a=>!a.length).length,issues:all.flat()};
}
function balanceSummary({data}){
  const review=balanceReview(data);
  return ['Records: '+review.total+'; both checks agree: '+review.passed+'; findings: '+review.issues.length+'.',
    ...review.issues.map(r=>'Record '+r.pos+' ('+r.side+'): '+r.message),
    ...(review.more?['This list reports has_more=true. Only the supplied records were checked.']:[]),
    'Arithmetic only. Not a fee-policy, payout completeness or bank deposit check.'].join('\n');
}
function balanceExampleSignature(_key,raw){
  try{
    const {rows}=balanceBatch(raw);
    return JSON.stringify(rows.map(x=>[x?.id,x?.object,x?.currency,x?.amount,x?.fee,x?.net,
      Object.hasOwn(x??{},'fee_details')?(Array.isArray(x.fee_details)?x.fee_details.map(y=>[y?.amount,y?.currency]):x.fee_details):false]));
  }catch{return raw;}
}
function whole(value,label,min=0n,max=999999999999999999n){
  const s=String(value??'').trim();
  if(!/^\d{1,18}$/.test(s)||BigInt(s)<min||BigInt(s)>max)throw Error(label+' must be a whole number between '+min+' and '+max+'.');
  return BigInt(s);
}
function rows(value,kind){
  const s=String(value??'').trim();
  if(!s||s.length>50000)throw Error('Supply '+kind+' within 50,000 characters.');
  return s.split(/\r?\n/).map(line=>line.trim().split(/\s*,\s*/));
}
const stripeZero=new Set('BIF CLP DJF GNF JPY KMF KRW MGA PYG RWF VND VUV XAF XOF XPF'.split(' '));
const stripeTwo=new Set('USD EUR GBP CAD AUD HUF TWD'.split(' '));
const stripeCompat=new Set(['ISK','UGX']);
function chargeReadback(input){
  const text=String(input??'').replace(/^\uFEFF/,'').replace(/(?:\r?\n)+$/,'');
  if(text.length>50000)throw Error('Use at most 50,000 characters.');
  const lines=text.split(/\r?\n/);
  const cells=line=>line.split(sep).map(s=>{
    const cell=s.trim();
    return sep===','&&/^"[^"]*"$/.test(cell)?cell.slice(1,-1):cell;
  });
  const sep=lines[0].includes('\t')?'\t':',';
  const header=cells(lines[0]);
  if(header.length!==3||!['currency','display_amount','api_amount'].every((name,i)=>header[i].toLowerCase()===name))
    throw Error('Use the header currency,display_amount,api_amount (CSV or tab-separated).');
  lines.shift();
  if(!lines.length||lines.length>250)throw Error('Supply 1–250 amount rows.');
  let matches=0,mismatches=0,unchecked=0;
  const findings=[],exceptions=[];
  for(const [i,line] of lines.entries()){
    const row=i+2, parts=cells(line);
    const [code,display,api]=parts, currency=code.toUpperCase();
    const bad=(issue,reason)=>{unchecked++;exceptions.push([row,'unchecked',issue]);findings.push('Row '+row+': '+reason);};
    if(parts.length!==3||!(/^[A-Z]{3}$/i.test(code))){bad('invalid_columns_or_currency','expected currency, display amount and API amount.');continue;}
    const compatibility=stripeCompat.has(currency),zero=stripeZero.has(currency);
    if(!compatibility&&!zero&&!stripeTwo.has(currency)){bad('unsupported_currency','currency not covered by this checker.');continue;}
    const money=/^(\d{1,15})(?:\.(\d{1,2}))?$/.exec(display);
    if(!money||!/^[0-9]{1,18}$/.test(api)){bad('invalid_amount','use an ungrouped nonnegative display amount and integer API amount.');continue;}
    const fraction=BigInt((money[2]||'').padEnd(2,'0')),base=BigInt(money[1]);
    if((zero||compatibility)&&fraction!==0n){bad('fraction_not_supported',currency+' requires a whole display amount; not rounded.');continue;}
    const expected=zero?base:base*100n+fraction,observed=BigInt(api);
    if(expected===observed){matches++;continue;}
    mismatches++;
    const factor=expected&&observed===expected*100n?'100x':observed&&expected===observed*100n?'1_100':'';
    exceptions.push([row,'mismatch',factor?'amount_'+factor+'_expected':'amount_mismatch']);
    findings.push('Row '+row+' '+currency+': expected '+expected+'; observed '+observed+(factor==='100x'?' (100× expected)':factor?' (1/100 of expected)':'')+'.');
  }
  return {report:['Rows: '+lines.length+'. Matched: '+matches+'. Mismatched: '+mismatches+'. Not checked: '+unchecked+'.',...findings].join('\n'),exceptions};
}
const chargeExample='currency,display_amount,api_amount\nJPY,500,50000\nISK,5,5\nUSD,10.99,1099\nUGX,5,500';
function chargeExampleText(value){return String(value??'').replace(/^\uFEFF/,'').trim().split(/\r?\n/).map(line=>line.split(/[,\t]/).map(s=>s.trim().replace(/^"([^"]*)"$/,'$1').toUpperCase()).join(',')).join('\n');}
const captureId='stripe-charge-captured-amount-review';
const demoCapture=(id,amount,amount_captured,amount_refunded)=>({object:'charge',id:'ch_KitCapture'+id,currency:'usd',amount,amount_captured,amount_refunded});
const captureExample=JSON.stringify([demoCapture('A',10000,6000,1000),demoCapture('B',7500,0,0),
  demoCapture('C',5000,5000,0),demoCapture('D',5000,3000,3500),demoCapture('E',5000,undefined,0)],null,2);
const captureCodeText={partial_capture:'captured amount is less than the intended amount',no_capture_shown:'no positive capture recorded in this snapshot',
  capture_above_intended:'capture exceeds the intended amount in this snapshot; verify overcapture or source scope',
  refund_above_capture:'refund exceeds the captured amount; verify field and snapshot scope',
  invalid_charge:'not a saved Charge with a supported identifier and lowercase currency code',
  repeated_charge:'the same Charge ID occurs more than once; compare snapshots separately',
  missing_or_invalid_amounts:'one or more amount fields are missing or not safe nonnegative JSON integers'};
function parseCaptureRows(raw){
  const text=String(raw??'').replace(/^\uFEFF/,'');
  if(!text||text.length>50000)throw Error('Use a saved Charge JSON file of up to 50,000 characters.');
  let data;try{data=JSON.parse(text);}catch{throw Error('Use valid JSON with Charge objects.');}
  const isList=data?.object==='list';
  if(isList&&(!Array.isArray(data.data)||typeof data.has_more!=='boolean'))throw Error('The saved list needs a data array and a boolean has_more.');
  const rows=isList?data.data:Array.isArray(data)?data:[data];
  if(rows.length<1||rows.length>100||!rows.some(row=>row?.object==='charge'))
    throw Error('Use 1–100 saved Charge objects, not PaymentIntent, Event or Balance Transaction objects.');
  return {rows,more:isList&&data.has_more};
}
function readCapturedAmounts(raw){
  const {rows,more}=parseCaptureRows(raw),counts={intended_capture:0,partial_capture:0,no_capture_shown:0,capture_above_intended:0,unchecked:0},
    ids=new Map(),findings=[];
  const validId=row=>row?.object==='charge'&&typeof row.id==='string'&&/^ch_[A-Za-z0-9_]+$/.test(row.id);
  for(const row of rows)if(validId(row))ids.set(row.id,(ids.get(row.id)||0)+1);
  for(const [i,row] of rows.entries()){
    const pos=i+1,add=(code)=>findings.push([pos,code]);
    const invalid=!validId(row)||typeof row.currency!=='string'||!/^[a-z]{3}$/.test(row.currency)?'invalid_charge':
      ids.get(row.id)>1?'repeated_charge':
      ![row.amount,row.amount_captured,row.amount_refunded].every(x=>Number.isSafeInteger(x)&&x>=0)?'missing_or_invalid_amounts':'';
    if(invalid){counts.unchecked++;add(invalid);continue;}
    const state=row.amount_captured===0?'no_capture_shown':row.amount_captured<row.amount?'partial_capture':
      row.amount_captured===row.amount?'intended_capture':'capture_above_intended';
    counts[state]++;
    if(state!=='intended_capture')add(state);
    if(row.amount_refunded>row.amount_captured)add('refund_above_capture');
  }
  return {total:rows.length,counts,more,findings};
}
function capturedReport({data}){
  const r=readCapturedAmounts(data),c=r.counts;
  return ['Charge records: '+r.total+'; captured as intended: '+c.intended_capture+'; partial: '+c.partial_capture+'; no capture shown: '+c.no_capture_shown+'; above intended: '+c.capture_above_intended+'; unchecked: '+c.unchecked+'.',
    ...r.findings.map(([pos,key])=>'Record '+pos+': '+captureCodeText[key]+'.'),
    ...(r.more?['The supplied list reports has_more=true. This report is not complete for the account.']:[]),
    'Snapshot only. A zero capture is not a failure diagnosis. Does not verify settlement, fees, disputes, order state or a bank deposit.'
  ].join('\n');
}
const refundExample=(id,total)=>JSON.stringify({
  id:'evt_KitExample'+id,object:'event',type:'charge.refunded',livemode:false,
  data:{object:{id:'ch_KitExample',object:'charge',currency:'usd',amount:5000,amount_refunded:total}}
},null,2);
function refundSnapshot(input,label){
  const fail=reason=>{throw Error(label+' snapshot: '+reason);};
  const source=String(input??'').replace(/^\uFEFF/,'');
  if(source.length>160000)fail('use at most 160,000 characters.');
  let event;
  try{event=JSON.parse(source);}catch{fail('use valid event JSON.');}
  const charge=event?.data?.object;
  if(event?.type!=='charge.refunded'||charge?.object!=='charge')
    fail('use a charge.refunded snapshot with a charge in data.object.');
  const id=(value,re)=>typeof value==='string'&&re.test(value);
  if(!id(event.id,/^evt_[a-zA-Z0-9_]+$/)||!id(charge.id,/^ch_[a-zA-Z0-9_]+$/))
    fail('include valid event and charge IDs for comparison.');
  if(!id(charge.currency,/^[a-z]{3}$/))fail('include the three-letter lowercase currency.');
  if(![charge.amount,charge.amount_refunded].every(n=>Number.isSafeInteger(n)&&n>=0))
    fail('amount and amount_refunded must be safe nonnegative JSON integers.');
  if(charge.amount_refunded>charge.amount)fail('the cumulative refund exceeds the charge amount.');
  for(const value of [event.livemode,charge.livemode])
    if(value!==undefined&&typeof value!=='boolean')fail('livemode must be a boolean when supplied.');
  if(event.livemode!==undefined&&charge.livemode!==undefined&&event.livemode!==charge.livemode)
    fail('the event and charge disagree about test/live mode.');
  if(event.account!==undefined&&!id(event.account,/^acct_[a-zA-Z0-9_]+$/))
    fail('account must be a Stripe account ID when supplied.');
  if(event.context!==undefined&&(typeof event.context!=='string'||!event.context.trim()))
    fail('context must be a nonempty string when supplied.');
  return {event:event.id,charge:charge.id,currency:charge.currency,amount:charge.amount,total:charge.amount_refunded,
    livemode:event.livemode??charge.livemode,account:event.account,context:event.context};
}
function compareRefundSnapshots({before,after}){
  const a=refundSnapshot(before,'Before'),b=refundSnapshot(after,'After');
  const scope=['charge','currency','amount','livemode','account','context'];
  const mismatch=scope.some(key=>a[key]!==b[key]);
  if(a.event===b.event){
    return mismatch||a.total!==b.total
      ?'Conflicting copies of the same event ID: compared fields differ. No difference reported.'
      :'Same event ID and compared fields. Treat this pair as a repeat, not additional refund evidence.';
  }
  if(mismatch)throw Error('Compare the same charge, currency, amount and account/context; test/live mode must also match when supplied.');
  const delta=b.total-a.total;
  if(delta<0)return 'Cumulative amount decreased in the supplied order. Verify snapshot order or source consistency. No positive difference reported.';
  if(delta===0)return 'Different event IDs; cumulative refund amount unchanged. This does not establish a new refund.';
  return 'Cumulative snapshot difference: +'+delta+' '+a.currency.toUpperCase()+
    ' (API integer units).\nThis is not proof of one refund. Verify individual refund records separately.';
}
const invoicePageExample=(has_more,ids)=>JSON.stringify({
  object:'list',url:'/v1/invoices/in_KitDemo/lines',has_more,
  data:ids.map(id=>({id:'il_KitDemo'+id,object:'line_item',invoice:'in_KitDemo'}))
},null,2);
function invoicePage(input,label,embeddedAllowed){
  const fail=reason=>{throw Error(label+' page: '+reason);};
  const source=String(input??'').replace(/^\uFEFF/,'');
  if(source.length>160000)fail('use at most 160,000 characters.');
  let inputObject;
  try{inputObject=JSON.parse(source);}catch{fail('use valid JSON.');}
  const embedded=embeddedAllowed&&inputObject?.object==='invoice';
  const list=embedded?inputObject.lines:inputObject;
  if(list?.object!=='list'||!Array.isArray(list.data)||typeof list.has_more!=='boolean')
    fail('expected a Stripe lines list with data and a boolean has_more.');
  const invoice=typeof list.url==='string'&&/^\/v1\/invoices\/(in_[a-zA-Z0-9_]+)\/lines$/.exec(list.url)?.[1];
  if(!invoice||(embedded&&inputObject.id!==invoice))fail('the list URL must identify the same Stripe invoice.');
  if(list.data.length>100||(!list.data.length&&list.has_more))fail('invalid line count for a Stripe list page.');
  const seen=new Set();
  for(const [i,line] of list.data.entries()){
    if(line?.object!=='line_item'||typeof line.id!=='string'||!/^il_[a-zA-Z0-9_]+$/.test(line.id))
      fail('invalid line item at position '+(i+1)+'.');
    if(line.invoice!=null&&line.invoice!==invoice)fail('line item '+(i+1)+' belongs to a different invoice.');
    if(seen.has(line.id))fail('repeated line ID at position '+(i+1)+'.');
    seen.add(line.id);
  }
  return {invoice,ids:[...seen],more:list.has_more};
}
function invoicePageReport({before,cursor,after}){
  const first=invoicePage(before,'Earlier',true),next=invoicePage(after,'Following',false);
  if(first.invoice!==next.invoice)throw Error('The two lists identify different invoices.');
  if(!first.more)return {code:'earlier_final',text:'Earlier page says has_more=false. Do not treat another list as its continuation.'};
  if(String(cursor??'').trim()!==first.ids.at(-1))return {code:'cursor_mismatch',text:'Saved starting_after does not match the last line ID on the earlier page. Continuation not verified.'};
  const positions=new Map(first.ids.map((id,i)=>[id,i+1]));
  const pairs=next.ids.flatMap((id,i)=>positions.has(id)?[[positions.get(id),i+1]]:[]);
  const overlap=pairs.length;
  if(overlap)return {code:'overlap',pairs,text:'Pages overlap: '+overlap+' repeated line ID(s) across the two pages. Continuation not verified.'};
  if(!next.ids.length)return {code:'empty_following',text:'The following page is empty despite the earlier has_more=true. Verify the capture; continuation not verified.'};
  return {code:next.more?'no_overlap_more':'no_overlap_last',text:'Cursor matches the earlier final line; '+next.ids.length+' following line(s) with no overlap.\n'+
    (next.more?'Following page says more lines remain.':'Following page says there is no further page in that response.')+
    '\nThis does not prove a complete or unchanged invoice snapshot.'};
}
function invoicePageCsv(input){
  const {code,pairs}=invoicePageReport(input);
  const rows=pairs?pairs.map(([a,b])=>[code,a,b].join(',')):[code+',,'];
  return ['transition,earlier_position,following_position',...rows].join('\r\n')+'\r\n';
}
function invoiceDemo(more,ids){
  return {before:invoicePageExample(more,['A','B']),cursor:'il_KitDemoB',after:invoicePageExample(false,ids)};
}
const subscriptionCaptureExample=(modern)=>JSON.stringify({
  id:'in_KitSubscription',object:'invoice',livemode:false,
  ...(modern?{parent:{type:'subscription_details',subscription_details:{subscription:'sub_KitExample'}}}
    :{subscription:'sub_KitExample'})
},null,2);
function subscriptionCapture(value,label){
  const fail=msg=>{throw Error(label+' capture: '+msg);};
  const raw=String(value??'').replace(/^\uFEFF/,'');
  if(raw.length>160000)fail('use at most 160,000 characters.');
  let root;
  try{root=JSON.parse(raw);}catch{fail('use valid JSON.');}
  const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  const stripeId=(x,pattern)=>typeof x==='string'&&pattern.test(x);
  const wrapper=root?.object==='event'&&typeof root.type==='string'&&/^invoice\.[a-z0-9_]+$/.test(root.type);
  const invoice=wrapper?root.data?.object:root;
  if(invoice?.object!=='invoice'||!stripeId(invoice.id,/^in_[a-zA-Z0-9_]+$/))
    fail('use an invoice object or an invoice.* snapshot event with an invoice in data.object.');
  function reference(owner){
    if(!Object.hasOwn(owner,'subscription'))return {state:'missing'};
    const val=owner.subscription;
    if(val===null)return {state:'null'};
    if(stripeId(val,/^sub_[a-zA-Z0-9_]+$/))return {state:'present',id:val};
    if(val?.object==='subscription'&&stripeId(val.id,/^sub_[a-zA-Z0-9_]+$/))
      return {state:'present (expanded)',id:val.id};
    fail('a supplied subscription reference must be null, a subscription ID, or an expanded subscription object.');
  }
  let modern;
  const parent=invoice.parent;
  if(!Object.hasOwn(invoice,'parent'))modern={state:'parent missing'};
  else if(parent===null)modern={state:'parent is null'};
  else if(!object(parent)||typeof parent.type!=='string'||!parent.type.trim())fail('parent must contain a type or be null.');
  else if(parent.type!=='subscription_details'){
    if(parent.subscription_details!=null)fail('parent type conflicts with subscription_details.');
    modern={state:'different parent type'};
  }else if(!object(parent.subscription_details))fail('subscription_details parent requires a details object.');
  else modern=reference(parent.subscription_details);
  const eventMode=wrapper?root.livemode:undefined;
  for(const flag of [eventMode,invoice.livemode])
    if(flag!==undefined&&typeof flag!=='boolean')fail('livemode must be a boolean when supplied.');
  if(eventMode!==undefined&&invoice.livemode!==undefined&&eventMode!==invoice.livemode)
    fail('the event and invoice disagree about test/live mode.');
  const account=wrapper?root.account:undefined,context=wrapper?root.context:undefined;
  if(account!==undefined&&!stripeId(account,/^acct_[a-zA-Z0-9_]+$/))fail('account must be a Stripe account ID when supplied.');
  if(context!==undefined&&(typeof context!=='string'||!context.trim()))fail('context must be nonempty when supplied.');
  return {id:invoice.id,legacy:reference(invoice),modern,mode:eventMode??invoice.livemode,account,context};
}
function compareSubscriptionCaptures({before,after}){
  const a=subscriptionCapture(before,'Before'),b=subscriptionCapture(after,'After');
  if(a.id!==b.id)throw Error('Compare captures of the same invoice.');
  for(const key of ['mode','account','context'])
    if(a[key]!==undefined&&b[key]!==undefined&&a[key]!==b[key])throw Error('The supplied account, context or test/live evidence differs.');
  const report=(c,label)=>label+': legacy subscription '+c.legacy.state+'; parent subscription '+c.modern.state+'.';
  const all=[a.legacy.id,a.modern.id,b.legacy.id,b.modern.id].filter(Boolean);
  const comparable=a.legacy.id||a.modern.id;
  const verdict=new Set(all).size>1?'Conflicting subscription references. Do not select one automatically.'
    :!b.legacy.id&&b.modern.id?'After capture has a parent subscription reference but no usable legacy reference.'
    :!b.legacy.id&&!b.modern.id?'After capture supplies no usable reference. Missing or null does not establish a non-subscription invoice.'
    :'After capture has a usable legacy reference; do not assume every invoice includes it.';
  const comparison=comparable&&(b.legacy.id||b.modern.id)&&new Set(all).size===1?' The supplied references agree.':'';
  return [report(a,'Before'),report(b,'After'),verdict+comparison,
    'This is a field readback, not proof of payment or entitlement.'].join('\n');
}
function tierReview({quantity,tiers}){
     const q=whole(quantity,'Quantity'),list=rows(tiers,'a tier table');
     if(list.length>100||list.at(-1)[0]!=='inf')throw Error('Use at most 100 tiers and end with an inf tier.');
     const edges=[];
     let lastVolume=0n,through=0n,prev=0n,graduated=0n,volume=null;
     for(const [i,row] of list.entries()){
       if(row.length!==3)throw Error('Tier '+(i+1)+' needs limit, unit amount and flat amount.');
       const high=i===list.length-1?null:whole(row[0],'Tier '+(i+1)+' limit',prev+1n);
       const unit=whole(row[1],'Unit amount'),flat=whole(row[2],'Flat amount');
       if(i>0){
         const next=(prev+1n)*unit+flat;
         edges.push([prev,prev+1n,lastVolume,next,next-lastVolume,through,through+unit+flat,unit+flat]);
       }
       if(high!==null){
         lastVolume=high*unit+flat;
         through+=(high-prev)*unit+flat;
       }
       const upto=high===null||q<high?q:high;
       if(upto>prev||(i===0&&q===0n))graduated+=(upto-prev)*unit+flat;
       if(volume===null&&(high===null||q<=high))volume=q*unit+flat;
       if(high!==null)prev=high;
     }
     return {volume,graduated,edges};
}
const anchorDemos={
 february:{start:'2027-02',day:'30',months:'2',compare:'31'},
 leap:{start:'2028-02',day:'28',months:'2',compare:'31'},
 april:{start:'2027-04',day:'30',months:'1',compare:'31'}
};
function monthlyRows({start,day,months,compare}){
 const m=/^([1-9]\d{3})-(0[1-9]|1[0-2])$/.exec(start);
 if(!m)throw Error('Start month must be YYYY-MM with a four-digit year from 1000.');
 const a=Number(whole(day,'Anchor day',1n,31n)),n=Number(whole(months,'Months',1n,24n));
 const b=String(compare??'').trim()?Number(whole(compare,'Second anchor day',1n,31n)):null;
 const pad=x=>String(x).padStart(2,'0');
 const rows=Array.from({length:n},(_,i)=>{
   const first=new Date(Date.UTC(+m[1],+m[2]-1+i,1)),y=first.getUTCFullYear(),mon=first.getUTCMonth();
   if(y>9999)throw Error('Calendar preview exceeds year 9999.');
   const last=new Date(Date.UTC(y,mon+1,0)).getUTCDate(),month=y+'-'+pad(mon+1);
   const date=d=>month+'-'+pad(Math.min(d,last));
   return {month,last,left:date(a),right:b===null?'':date(b)};
 });
 return {a,b,rows};
}
globalThis.KitPack=[
  {id:balanceTool,title:'Stripe balance transaction fee and net tie-out',zh:'Stripe 余额交易手续费与净额核对',
   desc:'Open saved Stripe Balance Transaction JSON. Check amount minus fee against net, and compare signed fee details with the total fee. No Stripe requests, credentials or bank reconciliation.',
   zhDesc:'打开已保存的 Stripe Balance Transaction JSON，核对金额减手续费是否等于净额，以及带符号的手续费明细合计。不会请求 Stripe、使用密钥或核验银行到账。',
   evidence:[balanceSpec,'https://github.com/stripe-ruby-mock/stripe-ruby-mock/issues/611',docs+'api/disputes/object',docs+'reports/reporting-categories'],
   fields:[field('data','Saved balance transaction object, array or list response JSON',balanceExample,'area')],
   acceptsJsonArray:true,validateJsonFile:(_key,value)=>{balanceBatch(value);},
   normalizeExample:balanceExampleSignature,
   quickDemos:{zeroFeeNull:{data:zeroFeeNull},zeroFeeEmpty:{data:zeroFeeEmpty},disputeBalanceControl:{data:disputeBalanceControl},disputeBalanceMismatch:{data:disputeBalanceMismatch}},
   isFictionalRun({data}){
     const signature=balanceExampleSignature('data',data);
     return [zeroFeeNull,zeroFeeEmpty,disputeBalanceControl,disputeBalanceMismatch].some(sample=>signature===balanceExampleSignature('data',sample));
   },
   run:balanceSummary,
   reviewCsv:({data})=>['record_position,check,status,issue',...balanceReview(data).issues.map(r=>[r.pos,r.side,r.state,r.code].join(','))].join('\r\n')+'\r\n',
   expected:'Records: 4; both checks agree: 2; findings: 3.\nRecord 3 (details): sum of supplied fee details does not equal the reported fee.\nRecord 4 (net): amount minus fee does not equal reported net.\nRecord 4 (details): fee detail is missing or null; do not infer zero.\nArithmetic only. Not a fee-policy, payout completeness or bank deposit check.'},
  {id:'stripe-invoice-subscription-field-readback',title:'Stripe invoice subscription field check',zh:'Stripe 发票订阅字段迁移核对',
   desc:'Compare two saved captures of one Stripe invoice. Detect missing or null legacy subscription fields, nested parent references, and conflicting IDs after a schema change. Browser-only.',
   zhDesc:'对比同一张 Stripe 发票的两份保存数据，区分旧订阅字段缺失或为 null、新版 parent 引用存在及两者冲突。仅浏览器本地处理。',
   evidence:[docs+'changelog/basil/2025-03-31/adds-new-parent-field-to-invoicing-objects','https://github.com/airbytehq/airbyte/issues/85818','https://github.com/frapplive/Frapp/issues/3204'],
   fields:[field('before','Before invoice or invoice event JSON',subscriptionCaptureExample(false),'area'),
     field('after','After invoice or invoice event JSON',subscriptionCaptureExample(true),'area')],
   validateJsonFile:(key,value)=>{subscriptionCapture(value,key==='before'?'Before':'After');},
   normalizeExample:(key,value)=>JSON.stringify(subscriptionCapture(value,key==='before'?'Before':'After')),
   run:compareSubscriptionCaptures,
   expected:'Before: legacy subscription present; parent subscription parent missing.\nAfter: legacy subscription missing; parent subscription present.\nAfter capture has a parent subscription reference but no usable legacy reference. The supplied references agree.\nThis is a field readback, not proof of payment or entitlement.'},
  {id:'stripe-invoice-line-page-handoff',title:'Stripe invoice line pagination check',zh:'Stripe 发票行分页衔接核对',
   desc:'Check two saved Stripe invoice lines pages and the actual starting_after cursor. Flag a wrong cursor, repeated lines or a surprising empty response without sending any requests.',
   zhDesc:'用两份已保存的 Stripe 发票行分页和实际 starting_after 核对衔接，标出游标错位、重复或意外空页。不调用 Stripe。',
   evidence:[docs+'api/invoices/invoice_lines',docs+'api/pagination','https://github.com/solrenning-llc/marktmorgen/issues/4684','https://github.com/Bates-Solutions/stripe/issues/23'],
   fields:[field('before','Earlier invoice or lines list JSON',invoicePageExample(true,['A','B']),'area'),
     field('cursor','Actual starting_after used for the following request','il_KitDemoB'),
     field('after','Following lines list JSON',invoicePageExample(false,['C']),'area')],
   overlapExample:invoicePageExample(false,['B','C']),
   emptyExample:invoicePageExample(false,[]),
   isFictionalRun:({before,after})=>invoicePage(before,'Earlier',true).invoice==='in_KitDemo' &&
     invoicePage(after,'Following',false).invoice==='in_KitDemo',
   validateJsonFile:(key,value)=>{invoicePage(value,key==='before'?'Earlier':'Following',key==='before');},
   normalizeExample:(key,value)=>{
     if(key==='cursor')return value.trim();
     const page=invoicePage(value,key==='before'?'Earlier':'Following',key==='before');
     return JSON.stringify(page);
   },
   quickDemos:{
     earlierFinal:invoiceDemo(false,['C']),earlierMore:invoiceDemo(true,['C']),
     repeatedLines:invoiceDemo(true,['B','A','C'])
   },
   reviewCsv:invoicePageCsv,
   run:input=>invoicePageReport(input).text,
   expected:'Cursor matches the earlier final line; 1 following line(s) with no overlap.\nFollowing page says there is no further page in that response.\nThis does not prove a complete or unchanged invoice snapshot.'},
  {id:'stripe-charge-refund-cumulative-readback',title:'Stripe cumulative refund snapshot check',zh:'Stripe 累计退款快照核对',
   desc:'Compare two saved charge.refunded events for one charge. Separate repeat deliveries, conflicting copies, zero change and cumulative increases or decreases. No Stripe requests or refund actions.',
   zhDesc:'对同一笔收款的两份 charge.refunded 快照，区分重复投递、相同事件的冲突副本、累计金额不变或变化。只在本地验证，不发起退款。',
   evidence:[docs+'webhooks#event-ordering',docs+'api/refunds/list','https://github.com/evershopcommerce/evershop/issues/1112','https://github.com/donapulse/payfanout/issues/302'],
   fields:[field('before','Before snapshot: charge.refunded JSON',refundExample('Before',1000),'area'),
     field('after','After snapshot: charge.refunded JSON',refundExample('After',3000),'area')],
   validateJsonFile:(key,value)=>{refundSnapshot(value,key==='before'?'Before':'After');},
   clearExamplePeersWhen:(key,value)=>refundSnapshot(value,key==='before'?'Before':'After').charge!=='ch_KitExample',
   normalizeExample:(key,value)=>JSON.stringify(refundSnapshot(value,key==='before'?'Before':'After')),
   run:compareRefundSnapshots,
   expected:'Cumulative snapshot difference: +2000 USD (API integer units).\nThis is not proof of one refund. Verify individual refund records separately.'},
  {id:captureId,title:'Stripe Charge captured amount snapshot review',zh:'Stripe Charge 实际扣款与计划金额核对',
   desc:'Read saved Charge JSON to separate intended amounts, partial capture, zero capture and refund-versus-capture exceptions. Do not infer settlement from a Charge snapshot.',
   zhDesc:'本地核对 Stripe Charge 快照中的计划金额、部分扣款、零扣款和退款超出扣款等情况，不推断结算或银行到账。',
   evidence:[docs+'api/charges/object',docs+'payments/place-a-hold-on-a-payment-method','https://github.com/Jaal-Yantra-Textiles/v2/issues/1456'],
   fields:[field('data','Saved Stripe Charge JSON',captureExample,'area')],validateJsonFile:(_key,data)=>{parseCaptureRows(data);},
   acceptsJsonArray:true,
   isFictionalRun({data}){
     try{
       const signature=s=>parseCaptureRows(s).rows.map(x=>JSON.stringify([x?.id,x?.object,x?.currency,x?.amount,x?.amount_captured,x?.amount_refunded])).sort().join('\n');
       return signature(data)===signature(captureExample);
     }catch{return false;}
   },
   run:capturedReport,
   reviewCsv({data}){return 'record_position,issue_code\r\n'+readCapturedAmounts(data).findings.map(row=>row.join(',')+'\r\n').join('');},
   expected:'Charge records: 5; captured as intended: 1; partial: 2; no capture shown: 1; above intended: 0; unchecked: 1.\nRecord 1: captured amount is less than the intended amount.\nRecord 2: no positive capture recorded in this snapshot.\nRecord 4: captured amount is less than the intended amount.\nRecord 4: refund exceeds the captured amount; verify field and snapshot scope.\nRecord 5: one or more amount fields are missing or not safe nonnegative JSON integers.\nSnapshot only. A zero capture is not a failure diagnosis. Does not verify settlement, fees, disputes, order state or a bank deposit.'},
  {id:'stripe-charge-api-amount-readback',title:'Stripe charge amount scale check',zh:'Stripe 收款金额单位核对',
   desc:'Compare intended display prices with saved integer Stripe charge amount fields. Catch 100× mistakes for zero-decimal currencies and the ISK/UGX exceptions. Paste CSV or spreadsheet columns; no keys, requests or payments.',
   zhDesc:'批量核对标价与 Stripe 收款的整数 amount，检查 JPY 等零位币种及 ISK、UGX 特殊倍率。可粘贴 CSV 或表格列，不联网、不发起交易。',
   evidence:[docs+'currencies#special-cases','https://github.com/InvoicePlane/InvoicePlane/issues/1677','https://github.com/konradre/open-marketing-warehouse/issues/48'],
   fields:[field('src','CSV or TSV: currency,display_amount,api_amount',chargeExample,'area')],
   normalizeExample:(_key,value)=>chargeExampleText(value),
   validateCsvFile:(_key,src)=>{chargeReadback(src);},
   run:({src})=>chargeReadback(src).report,
   reviewCsv:({src})=>['source_row,status,issue',...chargeReadback(src).exceptions.map(row=>row.join(','))].join('\r\n')+'\r\n',
   expected:'Rows: 4. Matched: 2. Mismatched: 2. Not checked: 0.\nRow 2 JPY: expected 500; observed 50000 (100× expected).\nRow 3 ISK: expected 500; observed 5 (1/100 of expected).'},
  {id:'stripe-billing-quantity-transform-preview',title:'Stripe billing quantity transform preview',zh:'Stripe 计费数量换算预览',
   desc:'Convert a source subscription quantity into per-unit price blocks with divide_by and round. Preview the subtotal in integer minor units. No tiered pricing, prorations, taxes, or requests to Stripe.',
   zhDesc:'用 divide_by 和 round 将原始订阅数量换成计价块，按整数最小货币单位算小计。不包含阶梯、按比例折算或税，不请求 Stripe。',
   evidence:[docs+'billing/subscriptions/quantities'],
   fields:[field('quantity','Original quantity','17'),field('size','divide_by','5'),field('round','Round (up or down)','up'),field('price','Price per block (minor units)','1500')],
   run({quantity,size,round,price}){
     const n=whole(quantity,'Quantity'),d=whole(size,'Divisor',1n),c=whole(price,'Block price');
     if(round!=='up'&&round!=='down')throw Error('Round must be up or down.');
     const blocks=round==='up'?(n+d-1n)/d:n/d;
     return 'Billable blocks: '+blocks+'.\nSource units outside complete blocks: '+n%d+'.\nSubtotal: '+blocks*c+' minor units.';
   },expected:'Billable blocks: 4.\nSource units outside complete blocks: 2.\nSubtotal: 6000 minor units.'},
  {id:'stripe-volume-graduated-tier-comparison',title:'Stripe volume vs graduated tier comparison',zh:'Stripe 整量与累进阶梯计价对照',
   desc:'Apply the same tier table to volume and graduated pricing, including flat charges. Enter each tier as upper limit, unit price, flat charge; use inf for the last limit. A preview in integer minor units, not an invoice.',
   zhDesc:'对同一阶梯表分别算整量与累进价格，包含固定费。每行输入上限、单价、固定费，末行上限用 inf。只预览整数最小货币单位，不生成发票。',
   evidence:[docs+'subscriptions/pricing-models/tiered-pricing#add-a-flat-rate'],
   fields:[field('quantity','Quantity','12'),field('tiers','One tier per line: limit, unit amount, flat amount','5,500,1000\n10,400,2000\n15,300,3000\ninf,100,5000','area')],
   run(input){
     const {volume,graduated,edges}=tierReview(input);
     const summary='Volume subtotal: '+volume+' minor units.\nGraduated subtotal: '+graduated+' minor units.\nGraduated minus volume: '+(graduated-volume)+' minor units.';
     if(!edges.length)return summary+'\nOne tier: no quantity thresholds.';
     return summary+'\nAll tier crossings: '+edges.length+'. Volume subtotal drops: '+edges.filter(e=>e[4]<0n).length+'.\n'+
       edges.map(([a,b,v,w,d,g,h])=>a+' → '+b+': volume '+v+' → '+w+(d<0n?' (drop '+(-d)+')':'')+'; graduated '+g+' → '+h+'.').join('\n');
   },
   reviewCsv(input){
     const {edges}=tierReview(input);
     return ['quantity_before,quantity_after,volume_before_minor,volume_after_minor,volume_delta_minor,graduated_before_minor,graduated_after_minor,graduated_delta_minor,volume_drops',
       ...edges.map(e=>e.join(',')+','+(e[4]<0n?'yes':'no'))].join('\r\n')+'\r\n';
   },
   expected:'Volume subtotal: 6600 minor units.\nGraduated subtotal: 11100 minor units.\nGraduated minus volume: 4500 minor units.\nAll tier crossings: 3. Volume subtotal drops: 1.\n5 → 6: volume 3500 → 4400; graduated 3500 → 5900.\n10 → 11: volume 6000 → 6300; graduated 7500 → 10800.\n15 → 16: volume 7500 → 6600 (drop 900); graduated 12000 → 17100.'},
  {id:'stripe-monthly-anchor-day-preview',title:'Stripe monthly billing anchor day preview',zh:'Stripe 月度账单锚定日预览',
   desc:'Preview nominal renewal dates from a calendar month and a fixed day_of_month, retaining the requested day after shorter months. Not a first-invoice, UTC time, trial, or proration calculator.',
   zhDesc:'按起始月份和固定 day_of_month 预览续费日，短月取末日，长月恢复原锚定日。不计算首次账单、UTC 具体时间、试用或按比例折算。',
   evidence:[docs+'billing/subscriptions/billing-cycle'],
   fields:[field('start','First month to display (YYYY-MM)','2028-01'),field('day','Anchor day of month','31'),field('months','Months to display (1–24)','4'),field('compare','Compare with another anchor day (optional, 1–31)','')],
   quickDemos:anchorDemos,
   isFictionalRun(v){
     return Object.values(anchorDemos).some(d=>Object.keys(d).every(k=>String(v[k]??'').trim()===d[k]));
   },
   run(input){
     const {a,b,rows}=monthlyRows(input);
     const label=(date,d,last)=>date+(d>last?' (clamped to month end)':'');
     if(b===null)return rows.map(r=>label(r.left,a,r.last)).join('\n');
     const diff=rows.filter(r=>r.left!==r.right);
     return ['Anchor A: '+a+'. Anchor B: '+b+'. Different dates: '+diff.length+' of '+rows.length+'.',
       diff.length?'First difference: '+diff[0].month+'.':
       a===b?'The selected anchor days are identical.':'Same dates in this window only. Extend the preview to a 31-day month.',
       ...rows.map(r=>label(r.left,a,r.last)+' | '+label(r.right,b,r.last)+(r.left===r.right?' [same]':' [different]'))
     ].join('\n');
   },
   reviewCsv(input){
     const {a,b,rows}=monthlyRows(input);
     return ['month,anchor_a,date_a,clamped_a,anchor_b,date_b,clamped_b,comparison',
       ...rows.map(r=>[r.month,a,r.left,a>r.last,b??'',r.right,b===null?'':b>r.last,
         b===null?'':r.left===r.right?'same':'different'].join(','))].join('\r\n')+'\r\n';
   },expected:'2028-01-31\n2028-02-29 (clamped to month end)\n2028-03-31\n2028-04-30 (clamped to month end)'},
  {id:'stripe-raw-meter-aggregation-preview',title:'Stripe raw billing meter event aggregation preview',zh:'Stripe 原始计量事件汇总预览',
   desc:'Compare sum, count and last for raw meter events already selected for one customer and one billing period. Enter Unix seconds and a nonnegative integer value per row. Equal timestamps are retained; tied latest times with different values are not resolved. No invoice, ingestion, adjustments or API access.',
   zhDesc:'对已选定的单客户单账期原始计量事件比较 sum、count 和 last。每行填 Unix 秒和非负整数用量；同时间戳都计入，最新时刻有不同值则不猜测。不处理发票、入库、更正或 API。',
   evidence:[docs+'billing/subscriptions/usage-based/meters/create'],
   fields:[field('events','One raw event per line: Unix seconds, value','1796083200,4\n1796083200,7\n1796169600,3','area')],
   run({events}){
     const list=rows(events,'raw event rows');
     if(list.length>1000)throw Error('Preview at most 1,000 events.');
     let sum=0n,latest=-1n,last=0n,tied=false;
     for(const [i,row] of list.entries()){
       if(row.length!==2)throw Error('Event '+(i+1)+' needs Unix seconds and value.');
       const time=whole(row[0],'Event timestamp',0n,253402300799n),value=whole(row[1],'Event value');
       sum+=value;
       if(time>latest){latest=time;last=value;tied=false;}
       else if(time===latest&&value!==last)tied=true;
     }
     return 'Sum: '+sum+'.\nCount: '+list.length+'.\nLast: '+(tied?'ambiguous (latest timestamp has different values).':last+'.');
   },expected:'Sum: 14.\nCount: 3.\nLast: 3.'}
];
})();
