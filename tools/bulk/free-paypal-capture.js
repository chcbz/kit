(() => {
'use strict';
const id='paypal-capture-net-fee-readback';
const statuses=new Set(['COMPLETED','DECLINED','PARTIALLY_REFUNDED','PENDING','REFUNDED','FAILED']);
const has=(obj,key)=>Object.hasOwn(obj,key),record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const money=(value,currency='USD')=>({currency_code:currency,value});
const capture=(suffix,fee,net,platform)=>({
  id:'KITDEMO'+suffix,status:'COMPLETED',amount:money('25.00'),
  seller_receivable_breakdown:{gross_amount:money('25.00'), ...(fee===null?{}:{paypal_fee:money(fee)}),
    net_amount:money(net),...(platform?{platform_fees:[{amount:money(platform)}]}:{})}
});
const example=JSON.stringify([
  capture('01','1.29','23.21','0.50'),capture('02','0.00','24.99'),capture('03',null,'25.00'),
  {id:'KITDEMO04',status:'PENDING',amount:money('25.00')}
],null,2);
const fxCapture=capture('FX','1.29','23.71');
Object.assign(fxCapture.seller_receivable_breakdown,{
  receivable_amount:money('21.34','EUR'),
  exchange_rate:{source_currency:'USD',target_currency:'EUR',value:'0.9000'}
});
const fxExample=JSON.stringify(fxCapture,null,2);
const scale=1000000000n;
function parseCaptures(raw){
  const data=String(raw??'').replace(/^\uFEFF/,'');
  if(data.length>160000)throw Error('Limit input to 160,000 characters.');
  let parsed;
  try{parsed=JSON.parse(data);}catch{throw Error('Paste valid PayPal capture JSON.');}
  const items=Array.isArray(parsed)?parsed:[parsed];
  if(!items.length||items.length>100)throw Error('Supply 1–100 capture objects.');
  if(items.some(c=>!record(c)||typeof c.id!=='string'||!/^[A-Za-z0-9_-]{1,64}$/.test(c.id)||!statuses.has(c.status)))
    throw Error('Each item needs a PayPal capture ID and a Payments v2 capture status. Use capture objects, not orders, refunds or webhook envelopes.');
  return items;
}
class UncheckedCapture extends Error{
  constructor(code,message){super(message);this.code=code;}
}
function readMoney(obj,key,label,issueField=key){
  if(!has(obj,key))throw new UncheckedCapture(issueField+'_missing',label+' is not supplied; do not infer zero.');
  const x=obj[key];
  if(x===null)throw new UncheckedCapture(issueField+'_null',label+' is null; do not infer zero.');
  const code=x?.currency_code;
  const m=typeof x?.value==='string'&&/^(\d{1,22})(?:\.(\d{1,9}))?$/.exec(x.value);
  if(!record(x)||typeof code!=='string'||!/^[A-Z]{3}$/.test(code)||!m)
    throw new UncheckedCapture(issueField+'_invalid',label+' needs a currency code and a nonnegative decimal string.');
  return {code,n:BigInt(m[1])*scale+BigInt((m[2]||'').padEnd(9,'0'))};
}
function fmt(n){
  const sign=n<0n?'-':'',a=n<0n?-n:n;
  const fraction=String(a%scale).padStart(9,'0').replace(/0+$/,'');
  return sign+a/scale+(fraction?'.'+fraction:'');
}
function verifyCapture(c){
  if(c.status!=='COMPLETED')return ['unchecked',c.status==='PENDING'
    ?'capture_pending':'capture_not_completed',c.status==='PENDING'
    ?'pending capture; fee breakdown not expected yet.':'only completed captures are compared.'];
  const b=c.seller_receivable_breakdown;
  if(!has(c,'seller_receivable_breakdown'))return ['unchecked','breakdown_missing','seller receivable breakdown is not supplied.'];
  if(!record(b))return ['unchecked','breakdown_invalid','seller receivable breakdown is null or malformed.'];
  if(['paypal_fee_in_receivable_currency','receivable_amount','exchange_rate'].some(key=>has(b,key)))
    return ['unchecked','review_fx_separately','receivable-currency or exchange-rate fields are present; review FX separately.'];
  try{
    const paid=readMoney(c,'amount','Capture amount','capture_amount'),gross=readMoney(b,'gross_amount','Gross amount'),
      fee=readMoney(b,'paypal_fee','PayPal fee'),net=readMoney(b,'net_amount','Reported net amount');
    let platform={code:gross.code,n:0n};
    if(has(b,'platform_fees')){
      const fees=b.platform_fees;
      if(!Array.isArray(fees)||fees.length>1||fees.some(entry=>!record(entry)))
        throw new UncheckedCapture('platform_fee_list_invalid','Platform fee data must be a list with zero or one fee.');
      if(fees.length)platform=readMoney(fees[0],'amount','Platform fee','platform_fee');
    }
    if([paid,fee,net,platform].some(x=>x.code!==gross.code))
      return ['unchecked','currency_mismatch','currencies differ; no conversion attempted.'];
    if(paid.n!==gross.n)return ['unchecked','capture_gross_mismatch','capture amount and breakdown gross differ. Verify snapshot scope.'];
    const expected=gross.n-fee.n-platform.n;
    if(expected<0n)return ['unchecked','fees_exceed_gross','the supplied fees exceed gross. Review the capture breakdown.'];
    if(expected===net.n)return ['balanced'];
    return ['different','net_mismatch','reported net minus calculated net: '+(net.n>expected?'+':'')+fmt(net.n-expected)+' '+gross.code+'.'];
  }catch(error){
    if(!(error instanceof UncheckedCapture))throw error;
    return ['unchecked',error.code,error.message];
  }
}
function captureReview(data){
  const items=parseCaptures(data),ids=new Map();
  for(const {id} of items)ids.set(id,(ids.get(id)||0)+1);
  return items.map((c,i)=>{
    const [kind,code,reason]=ids.get(c.id)>1?['unchecked','duplicate_capture','capture ID repeats in this batch; review the copies separately.']:verifyCapture(c);
    return {pos:i+1,kind,code,reason};
  });
}
const normalizedMoney=(obj,key)=>{
  if(!has(obj,key))return ['missing'];
  try{const m=readMoney(obj,key,key);return [m.code,m.n.toString()];}
  catch{return obj[key]===null?['null']:['invalid'];}
};
const refundId='paypal-refund-capture-total-check';
const refundStates=new Set(['COMPLETED','PENDING','CANCELLED','FAILED']);
const refundedCaptureStates=new Set(['COMPLETED','PARTIALLY_REFUNDED','REFUNDED']);
const completedRefund=(id,capture,amount,total)=>({id,status:'COMPLETED',amount:money(amount),
  seller_payable_breakdown:{total_refunded_amount:money(total)},
  links:[{rel:'up',href:'https://api-m.sandbox.paypal.com/v2/payments/captures/'+capture}]});
const refundExample=[
  JSON.stringify([['KitCAP1','60.00'],['KitCAP2','40.00']].map(([id,value])=>({id,status:'REFUNDED',amount:money(value)})),null,2),
  JSON.stringify([completedRefund('KitRF1','KitCAP1','20.00','20.00'),completedRefund('KitRF2','KitCAP2','40.00','40.00'),
    completedRefund('KitRF3','KitCAP1','40.00','60.00')],null,2)
];
function captureLink(r){
  const up=Array.isArray(r.links)?r.links.filter(x=>x?.rel==='up'):[];
  if(up.length!==1||typeof up[0].href!=='string')return null;
  const m=/^https:\/\/api(?:-m)?(\.sandbox)?\.paypal\.com\/v2\/payments\/captures\/([A-Za-z0-9_-]{1,64})$/.exec(up[0].href);
  return m?[m[2],m[1]?'sandbox':'live']:null;
}
function refundObjects(raw,kind){
  if(kind==='captures')return parseCaptures(raw);
  const text=String(raw??'').replace(/^\uFEFF/,'');
  if(text.length>160000)throw Error('Limit refund input to 160,000 characters.');
  let parsed;
  try{parsed=JSON.parse(text);}catch{throw Error('Paste valid PayPal Payments v2 refund JSON.');}
  const rows=Array.isArray(parsed)?parsed:[parsed];
  if(!rows.length||rows.length>100||rows.some(r=>!record(r)||typeof r.id!=='string'||!/^[A-Za-z0-9_-]{1,64}$/.test(r.id)||!refundStates.has(r.status)))
    throw Error('Supply 1–100 Payments v2 refund objects with refund ID and status.');
  return rows;
}
function refundReview({captures,refunds}){
  const caps=refundObjects(captures,'captures'),rs=refundObjects(refunds,'refunds');
  const capMap=new Map(),knownRefunds=new Set(),env=new Set(),issues=[];
  caps.forEach((c,i)=>{
    if(capMap.has(c.id))throw Error('A capture ID is repeated. Supply one snapshot per capture.');
    capMap.set(c.id,{i,r:[]});
  });
  rs.forEach((r,i)=>{
    if(knownRefunds.has(r.id))throw Error('A refund ID is repeated. Supply one snapshot per refund.');
    knownRefunds.add(r.id);
    const link=captureLink(r);
    if(link)env.add(link[1]);
    if(!link||!capMap.has(link[0]))issues.push('Refund '+(i+1)+': not linked to a supplied capture via one supported PayPal up link.');
    else capMap.get(link[0]).r.push([r,i+1]);
  });
  if(env.size>1)throw Error('Supply snapshots from only one PayPal environment (live or sandbox).');
  const counts={full:0,lower:0,over:0,unchecked:0},lines=[];
  for(const {i,r} of capMap.values()){
    let highest=null,reason='';
    try{
      if(!refundedCaptureStates.has(caps[i].status))throw Error('capture is not in a completed or refunded state.');
      const amount=readMoney(caps[i],'amount','Capture amount');
      for(const [refund,pos] of r){
        if(refund.status!=='COMPLETED'){issues.push('Refund '+pos+': not completed; excluded.');continue;}
        let total,single;
        try{
          if(!record(refund.seller_payable_breakdown))throw Error();
          total=readMoney(refund.seller_payable_breakdown,'total_refunded_amount','Cumulative refunded amount');
          single=readMoney(refund,'amount','Single refund amount');
        }catch{throw Error('refund '+pos+' lacks valid refund and cumulative amounts.');}
        if(amount.code!==total.code||amount.code!==single.code)throw Error('refund '+pos+' uses a different currency; no conversion attempted.');
        if(total.n<single.n)throw Error('refund '+pos+' exceeds its stated cumulative total.');
        if(highest===null||total.n>highest)highest=total.n;
      }
      if(highest===null)throw Error('no usable completed refund snapshot.');
      if(highest===amount.n){counts.full++;reason='highest supplied cumulative refund matches capture amount.';}
      else if(highest<amount.n){counts.lower++;reason='highest supplied cumulative refund is below capture amount.';}
      else{counts.over++;reason='highest supplied cumulative refund exceeds capture amount; inspect the snapshots.';}
    }catch(error){counts.unchecked++;reason='not checked; '+error.message;}
    lines.push('Capture '+(i+1)+': '+reason);
  }
  return ['Captures: '+caps.length+'. Match: '+counts.full+'. Below: '+counts.lower+'. Over: '+counts.over+'. Not checked: '+counts.unchecked+'.',
    ...lines,...issues,'Snapshot check only. No order-level refund status or bank settlement is inferred.'].join('\n');
}
function normalizeExample(key,value){
  try{return JSON.stringify(parseCaptures(value).map(c=>{
    const b=c.seller_receivable_breakdown;
    return [c.id,c.status,normalizedMoney(c,'amount'),record(b)?[
      ...['gross_amount','paypal_fee','net_amount'].map(name=>normalizedMoney(b,name)),
      ['paypal_fee_in_receivable_currency','receivable_amount','exchange_rate'].map(name=>has(b,name)),
      has(b,'platform_fees')?(Array.isArray(b.platform_fees)?b.platform_fees.map(f=>record(f)?normalizedMoney(f,'amount'):['invalid']):['invalid']):[]
    ]:has(c,'seller_receivable_breakdown')?['invalid']:['missing']];
  }));}catch{return value;}
}
globalThis.KitPack=[{
  id,title:'PayPal capture fee and net readback',zh:'PayPal 收款捕获手续费与净额核对',
  desc:'Check saved PayPal Payments v2 capture JSON. Distinguish a missing PayPal fee from zero, apply any supplied platform fee, and flag gross-to-net differences. Completed, same-currency records only; no payouts, refunds, FX or bank reconciliation.',
  zhDesc:'本地核对已保存的 PayPal Payments v2 收款捕获，区分缺失手续费、平台费和净额差异。只检查已完成的同币种记录，不核对打款、退款、换汇或银行到账。',
  evidence:['https://developer.paypal.com/docs/api/payments/v2/#captures_get','https://github.com/paypal/paypal-rest-api-specifications/blob/main/openapi/payments_payment_v2.json','https://github.com/woocommerce/woocommerce-paypal-payments/issues/4768'],
  fields:[['data','PayPal capture object or array of capture objects',example,'area']],
  fxExample,
  acceptsJsonArray:true,validateJsonFile:(_key,text)=>parseCaptures(text),normalizeExample,
  isFictionalRun:({data})=>normalizeExample('data',data)===normalizeExample('data',fxExample),
  reviewCsv({data}){
    return ['record_index,status,issue_code',...captureReview(data).filter(row=>row.code).map(({pos,kind,code})=>[pos,kind,code].join(','))].join('\r\n')+'\r\n';
  },
  run({data}){
    const rows=captureReview(data),counts={balanced:0,different:0,unchecked:0};
    const details=[];
    for(const {pos,kind,reason} of rows){
      counts[kind]++;
      if(reason)details.push('Record '+pos+': '+reason);
    }
    return ['Records: '+rows.length+'. Balanced: '+counts.balanced+'. Different: '+counts.different+'. Not checked: '+counts.unchecked+'.',
      ...details,'Scope: capture snapshots only; no proof of settlement or bank deposit.'].join('\n');
  },
  expected:'Records: 4. Balanced: 1. Different: 1. Not checked: 2.\nRecord 2: reported net minus calculated net: -0.01 USD.\nRecord 3: PayPal fee is not supplied; do not infer zero.\nRecord 4: pending capture; fee breakdown not expected yet.\nScope: capture snapshots only; no proof of settlement or bank deposit.'
},{
  id:refundId,title:'PayPal Fully Refunded but Shows Partial? Capture Refund Check',zh:'PayPal 退款完成却显示部分退款：逐笔捕获核对',
  desc:'For PayPal orders with multiple captures, check each refund’s cumulative total against its own capture, not the order total. Open saved Payments v2 JSON locally without uploading it.',
  zhDesc:'逐笔比较 PayPal 已完成退款的累计金额与所属捕获，不把单笔捕获累计额当成订单合计。保存的 Payments v2 JSON 在浏览器本地处理。',
  evidence:['https://developer.paypal.com/docs/api/payments/v2/#refunds_get','https://github.com/shopware/SwagPayPal/issues/840','https://github.com/craftcms/commerce-paypal-checkout/issues/65'],
  fields:[['captures','Capture object or array (same order and environment)',refundExample[0],'area'],
    ['refunds','Refund object or array with PayPal up links',refundExample[1],'area']],
  acceptsJsonArray:true,validateJsonFile:(key,text)=>refundObjects(text,key),
  clearExamplePeersWhen:(key,text)=>refundObjects(text,key).some(o=>!/^Kit(?:CAP[12]|RF[123])$/.test(o.id)),
  preserveEditedExamplePeers:true,
  examplePeerNotice:'The other fictional input was cleared. Open the matching capture or refund JSON for this order.',
  normalizeExample(key,text){
    try{return JSON.stringify(refundObjects(text,key).map(o=>[o.id,o.status,normalizedMoney(o,'amount'),
      ...(key==='refunds'?[captureLink(o),record(o.seller_payable_breakdown)?normalizedMoney(o.seller_payable_breakdown,'total_refunded_amount'):null]:[])]));}
    catch{return text;}
  },
  run:refundReview,
  expected:'Captures: 2. Match: 2. Below: 0. Over: 0. Not checked: 0.\nCapture 1: highest supplied cumulative refund matches capture amount.\nCapture 2: highest supplied cumulative refund matches capture amount.\nSnapshot check only. No order-level refund status or bank settlement is inferred.'
}];
})();
