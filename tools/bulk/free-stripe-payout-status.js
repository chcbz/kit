(() => {
'use strict';
const id='stripe-payout-status-snapshot-review';
const sample={object:'payout',id:'po_KitStatusDemo',livemode:false,currency:'usd',amount:7725,arrival_date:1770076800};
const fixtureBefore=JSON.stringify({...sample,status:'paid'},null,2);
const fixtureAfter=JSON.stringify({...sample,status:'failed',arrival_date:1770249600},null,2);
const statuses=new Set(['pending','in_transit','paid','failed','canceled']);
function payout(text,label){
  if(typeof text!=='string'||text.length>64000)throw Error(label+': use a JSON object of at most 64,000 characters.');
  let item;
  try{item=JSON.parse(text.replace(/^\ufeff/,''));}catch{throw Error(label+': supply a saved Payout JSON object.');}
  if(!item||Array.isArray(item)||item.object!=='payout'||typeof item.id!=='string'||!/^po_[A-Za-z0-9_]{1,92}$/.test(item.id)||item.id.trim()!==item.id)
    throw Error(label+': open the Payout object itself, not a webhook envelope, API list, or thin event.');
  if(typeof item.livemode!=='boolean'||typeof item.currency!=='string'||!(/^[a-z]{3}$/.test(item.currency)&&item.currency.length===3)||
     !Number.isSafeInteger(item.amount)||item.amount<1||!Number.isSafeInteger(item.arrival_date)||item.arrival_date<1)
    throw Error(label+': use a Payout object with live/test mode, lowercase currency, integer amount and integer arrival_date.');
  if(!statuses.has(item.status))throw Error(label+': missing or unrecognized payout status.');
  return item;
}
const fictional=value=>{
  try{return payout(value,'Snapshot').id===sample.id;}catch{return false;}
};
globalThis.KitPack=[{
  id,title:'Stripe payout status snapshot review',zh:'Stripe 打款状态快照复核',
  desc:'Compare two saved Stripe Payout objects for a status or expected-arrival change. Catch a previously paid payout that now says failed; confirm actual receipt independently.',
  zhDesc:'对照同一笔 Stripe 打款的两份已保存对象，查状态或预计到账时间是否变化，发现早期显示已打款、后来显示失败的情况。实际到账另行确认。',
  evidence:['https://docs.stripe.com/api/payouts/object#payout_object-status','https://docs.stripe.com/payouts#payout-failures','https://github.com/Mingla-LLC/mingla-main/issues/3649'],
  fields:[['before','Earlier saved Payout JSON',fixtureBefore,'area'],['after','Later saved Payout JSON',fixtureAfter,'area']],
  validateJsonFile(key,value){payout(value,key==='before'?'Earlier snapshot':'Later snapshot');},
  discardPriorOnFile:true,
  isFictionalRun:({before,after})=>fictional(before)||fictional(after),
  isFictionalField:(_key,value)=>fictional(value),
  clearExamplePeersWhen:(_key,value)=>!fictional(value),
  examplePeerNotice:'The other fictional snapshot was cleared. Supply the saved object for the same payout.',
  run({before,after}){
    const a=payout(before,'Earlier snapshot'),b=payout(after,'Later snapshot');
    if(a.id!==b.id||a.livemode!==b.livemode)throw Error('Use the same payout ID and live/test mode in both snapshots. Verify the Stripe account independently.');
    if(a.currency!==b.currency||a.amount!==b.amount)throw Error('Currency or amount differs between captures. Confirm the raw payout before comparing status.');
    const lines=['Status: '+a.status+' → '+b.status+(a.status===b.status?' (unchanged).':'.'),
      'Expected arrival timestamp: '+(a.arrival_date===b.arrival_date?'unchanged.':'changed.'),
      a.status==='paid'&&b.status==='failed'?'The later supplied object says failed despite the earlier paid status.':
      ['failed','canceled'].includes(b.status)?'The later supplied object does not indicate a completed payout.':
      'These are reported statuses, not a bank deposit confirmation.',
      'Check the current Stripe payout and actual bank receipt separately. The comparison does not verify capture order or account.'];
    return lines.join('\n');
  },
  expected:'Status: paid → failed.\nExpected arrival timestamp: changed.\nThe later supplied object says failed despite the earlier paid status.\nCheck the current Stripe payout and actual bank receipt separately. The comparison does not verify capture order or account.'
}];
})();
