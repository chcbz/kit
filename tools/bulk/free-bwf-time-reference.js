'use strict';
(()=>{
 const fixtures={
  baseline:{rate:48000,time:'172800000',position:'before data',example:true},
  delivered:{rate:44100,time:'172800000',position:'after data',example:true}
 };
 const parse=raw=>{
  let x;try{x=JSON.parse(raw);}catch{throw Error('Open both WAVs or load the example first.');}
  if(!x||!Number.isInteger(x.rate)||x.rate<1||x.rate>0xffffffff||
   !(x.time===null&&x.position===null||typeof x.time==='string'&&/^\d{1,20}$/.test(x.time)&&
     BigInt(x.time)<=0xffffffffffffffffn&&['before data','after data'].includes(x.position)))
   throw Error('Invalid WAV metadata capture.');
  return x;
 };
 const format=(side,x)=>side+': '+x.rate+' Hz; '+(x.time===null?'no bext chunk.':'TimeReference '+x.time+' samples; bext '+x.position+'.');
 const abs=n=>n<0n?-n:n;
 const seconds=(delta,denom)=>{
  const n=(abs(delta)*1000000n+denom/2n)/denom;
  return (delta<0n?'-':'+')+(n/1000000n)+'.'+(n%1000000n).toString().padStart(6,'0')+' s';
 };
 const scope='Compares the bext sample clock only. No audio samples, iXML, XMP, dates, timecode frame rates or importer behavior were checked.';
 function run(input){
  const a=parse(input.baseline),b=parse(input.delivered),summary=[format('Original',a),format('Delivered',b)];
  if(a.time===null||b.time===null)
   return [...summary,a.time!==null?'The delivered file is missing the original bext clock.':'Original bext clock unavailable; no position comparison.',scope].join('\n');
  const expectedNumerator=BigInt(a.time)*BigInt(b.rate),actualNumerator=BigInt(b.time)*BigInt(a.rate);
  const delta=actualNumerator-expectedNumerator;
  const denominator=BigInt(a.rate)*BigInt(b.rate);
  const time=delta===0n?'Exact same bext clock position.':
   (abs(delta)<BigInt(a.rate)?'Clock differs by less than one delivered sample.':'Clock moved by at least one delivered sample.')+
   ' Delivered minus original: '+seconds(delta,denominator)+' (rounded to microseconds).';
  return [...summary,time,scope].join('\n');
 }
 globalThis.KitPack=[{
  id:'bwf-bext-time-reference-handoff',title:'Broadcast WAV TimeReference handoff check',zh:'广播 WAV TimeReference 交付核对',
  desc:'Compare before and after WAV headers to find a missing Broadcast Wave time reference, a moved sample clock, or a bext chunk placed after audio data. Files stay in the browser.',
  zhDesc:'对比转码前后的 WAV 文件头，识别广播音频 TimeReference 缺失、采样时钟偏移和 bext 块放到音频数据之后的情况。',
  evidence:['https://tech.ebu.ch/docs/tech/tech3285.pdf','https://mediaarea.net/BWFMetaEdit/bext','https://github.com/MediaArea/MediaConch_SourceCode/issues/788','https://github.com/storytold/soundcraft/issues/1313'],
  fields:[['baseline','Original WAV',JSON.stringify(fixtures.baseline),'area'],['delivered','Delivered WAV',JSON.stringify(fixtures.delivered),'area']],
  isFictionalRun(input){try{return Object.values(input).some(x=>parse(x).example===true);}catch{return false;}},
  run,
  expected:'Original: 48000 Hz; TimeReference 172800000 samples; bext before data.\nDelivered: 44100 Hz; TimeReference 172800000 samples; bext after data.\nClock moved by at least one delivered sample. Delivered minus original: +318.367347 s (rounded to microseconds).\n'+scope
 }];
})();
