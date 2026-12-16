(() => {
'use strict';
const field=(key,label,value,type='text')=>[key,label,value,type];
const positive=(s,limit)=>/^\d{1,7}$/.test(s)&&BigInt(s)>0n&&BigInt(s)<=limit;
function gcd(a,b){while(b)[a,b]=[b,a%b];return a;}
function millis(n,d,signed=false){
  const isNegative=n<0n,value=isNegative?-n:n;
  const ms=(value*2000n+d)/(2n*d);
  return (ms&&isNegative?'-':ms&&signed?'+':'')+(ms/1000n)+'.'+String(ms%1000n).padStart(3,'0');
}
function timingParameters({base,rate,multiplier}){
  if(String(base??'').trim()!=='media')throw Error('This check requires ttp:timeBase=media. SMPTE and clock time bases are out of scope.');
  const nominal=String(rate??'').trim();
  if(!positive(nominal,1000n))throw Error('Enter an explicit integer ttp:frameRate from 1 to 1,000.');
  const legacy=/^(\d{1,7}):(\d{1,7})$/.exec(String(multiplier??'').trim());
  if(legacy&&positive(legacy[1],1000000n)&&positive(legacy[2],1000000n))
    throw Error('The 2006 DFXP draft allowed a colon. TTML2 requires two positive integers separated by whitespace. To test this ratio in TTML2, enter '+legacy[1]+' '+legacy[2]+'. Check the source profile before editing.');
  const ratio=/^(\d{1,7})[ \t]+(\d{1,7})$/.exec(String(multiplier??'').trim());
  if(!ratio||!positive(ratio[1],1000000n)||!positive(ratio[2],1000000n))
    throw Error('Enter the TTML2 multiplier as two positive integers separated by whitespace (e.g. 1000 1001, or 1 1 for no scaling).');
  return {rateN:BigInt(nominal),numer:BigInt(ratio[1]),denom:BigInt(ratio[2])};
}
const hourDemos=Object.fromEntries([24,30].map(rate=>['hour'+rate,{
  base:'media',rate:String(rate),multiplier:'1000 1001',times:(rate*3600)+'f\n01:00:00:00'
}]));
function run({base,rate,multiplier,times},checkPairs=false){
  const {rateN,numer,denom}=timingParameters({base,rate,multiplier}),effective=rateN*numer;
  const input=String(times??'').replace(/^\uFEFF/,'').trimEnd();
  if(input.length>12000)throw Error('Enter time expressions within 12,000 characters.');
  const lines=input.split(/\r?\n/);
  if(lines.length>100)throw Error('Use at most 100 time expressions.');
  const divisor=gcd(effective,denom);
  const label='Effective frame rate: '+effective/divisor+'/'+denom/divisor+' fps.';
  const scaled=(effective*2000000n+denom)/(2n*denom);
  const fps='Decimal rate (rounded): '+scaled/1000000n+'.'+String(scaled%1000000n).padStart(6,'0')+' fps.';
  if(!input.trim())return [label,fps,'Rate only. No time expressions checked.'].join('\n');
  const results=[];
  let start,shortest;
  if(checkPairs&&(lines.length%2||lines.some(line=>!line.trim())))throw Error('Each paragraph needs a begin and end.');
  for(const [i,line] of lines.entries()){
    const value=line.trim();
    if(!value)continue;
    const offset=/^(\d{1,10})(?:\.(\d{1,6}))?f$/.exec(value);
    const clock=/^(\d{2,5}):([0-5]\d):([0-5]\d):(\d{2,4})$/.exec(value);
    const error=reason=>{throw Error('Line '+(i+1)+': '+reason);};
    let seconds=0n,frames,scale=1n;
    if(offset){
      scale=10n**BigInt(offset[2]?.length??0);
      frames=BigInt(offset[1])*scale+BigInt(offset[2]||'0');
    }else if(clock){
      seconds=BigInt(clock[1])*3600n+BigInt(clock[2])*60n+BigInt(clock[3]);
      frames=BigInt(clock[4]);
      if(frames>=rateN)error('frame index must be less than the nominal frame rate.');
    }else error('use a frame offset such as 36f or a frame clock such as 00:00:01:12; ticks, subframes and drop-frame labels are not supported.');
    const divided=scale*effective;
    const correct=seconds*divided+frames*denom;
    if(checkPairs){
      // All frame fractions have at most six places. Compare on one
      // exact clock before rounding; rounded endpoints can hide a reversal.
      const at=correct*(1000000n/scale);
      if(i%2===0)start=at;
      else{
        const span=at-start,paragraph=(i+1)/2;
        if(span<=0n)throw Error('Paragraph '+paragraph+': this preview requires end after begin.');
        if(!shortest||span<shortest.span)shortest={paragraph,span};
      }
    }
    const change=frames*(denom-numer);
    results.push('Line '+(i+1)+': '+millis(correct,divided)+' s relative to its time container; '+millis(change,divided,true)+' s vs ignoring multiplier.');
  }
  if(checkPairs){
    const seconds=millis(shortest.span,1000000n*effective);
    return 'Shortest end minus begin: paragraph '+shortest.paragraph+', '+(seconds==='0.000'?'under 0.001':seconds)+' s (before parent timing or dur).';
  }
  return [label,fps,...results,'Rounded to milliseconds; ancestor timing is not included.'].join('\n');
}
function tickParameters({base,tick,rate,multiplier,subframe}){
  if(String(base??'').trim()!=='media')throw Error('This check requires ttp:timeBase=media.');
  const declared=String(tick??'').trim(),frame=String(rate??'').trim();
  const integer=(s,label,max)=>{
    if(!/^\d{1,10}$/.test(s)||BigInt(s)<=0n||BigInt(s)>max)throw Error(label+' must be a positive integer up to '+max+'.');
    return BigInt(s);
  };
  if(declared)return {n:integer(declared,'ttp:tickRate',1000000000n),d:1n,source:'explicit tickRate'};
  if(!frame)return {n:1n,d:1n,source:'no tickRate or frameRate declared'};
  const {rateN,numer,denom}=timingParameters({base,rate:frame,multiplier:String(multiplier??'').trim()||'1 1'});
  const sub=integer(String(subframe??'').trim()||'1','ttp:subFrameRate',1000000n);
  const n=rateN*numer*sub,common=gcd(n,denom);
  return {n:n/common,d:denom/common,source:'effective frame rate × sub-frame rate'};
}
function tickPairs({pairs,...params}){
  const {n,d,source}=tickParameters(params);
  const input=String(pairs??'').replace(/^\uFEFF/,'').trimEnd();
  if(!input.trim()||input.length>12000)throw Error('Enter tick pairs within 12,000 characters.');
  const lines=input.split(/\r?\n/);
  if(lines.length>100)throw Error('Use at most 100 tick pairs.');
  const parse=(value,row)=>{
    const token=/^(\d{1,14})(?:\.(\d{1,6}))?t$/.exec(value.trim());
    if(!token)throw Error('Line '+row+': enter two nonnegative TTML tick offsets, such as 100t,160t.');
    return BigInt(token[1])*1000000n+BigInt((token[2]||'').padEnd(6,'0'));
  };
  const list=['Computed tick rate: '+n+(d===1n?'':'/'+d)+' ticks/s ('+source+').'];
  for(const [i,line] of lines.entries()){
    if(!line.trim())continue;
    const cols=line.split(',');
    if(cols.length!==2)throw Error('Line '+(i+1)+': enter begin,end, using two tick offsets.');
    const start=parse(cols[0],i+1),end=parse(cols[1],i+1),scale=n*1000000n;
    if(end<=start)throw Error('Line '+(i+1)+': end must be greater than begin.');
    list.push('Line '+(i+1)+': '+millis(start*d,scale)+' → '+millis(end*d,scale)+' s; duration '+millis((end-start)*d,scale)+' s.');
  }
  return [...list,'Relative to the same time container; rounded to milliseconds.'].join('\n');
}
globalThis.KitPack=[
  {id:'ttml-media-tick-cue-readback',title:'TTML media tick cue timing check',zh:'TTML 字幕 tick 时值核对',
   desc:'Check begin and end offsets written in TTML2 ticks. Preview the cue duration with an explicit tickRate or its standards-based fallback. No subtitle text or uploads.',
   zhDesc:'校核 TTML2 media 的 tick 起止值：区分明确声明的 tickRate 和标准回退，预览每行的实际时长。不处理字幕文本、不上传文件。',
   evidence:['https://www.w3.org/TR/ttml2/#parameter-attribute-tickRate','https://www.w3.org/TR/ttml2/#semantics-media-timing',
     'https://github.com/pbs/pycaption/issues/281','https://github.com/fishloa/rust-broadcast/issues/1110'],
   fields:[field('base','ttp:timeBase (media only)','media'),field('tick','Declared ttp:tickRate (blank if absent)',''),
     field('rate','Declared ttp:frameRate (blank if absent)','24'),field('multiplier','ttp:frameRateMultiplier (blank if absent)','1000 1001'),
     field('subframe','ttp:subFrameRate (blank if absent)','2'),field('pairs','One begin,end tick pair per line','0t,48t\n48t,96t','area')],
   normalizeExample:(key,value)=>key==='pairs'?value.split('\n').filter(line=>line.trim()).map(line=>line.split(',').map(s=>s.trim()).join(',')).join('\n')
     :key==='multiplier'?value.replace(/[ \t]+/g,' '):value,
   run:tickPairs,
   expected:'Computed tick rate: 48000/1001 ticks/s (effective frame rate × sub-frame rate).\nLine 1: 0.000 → 1.001 s; duration 1.001 s.\nLine 2: 1.001 → 2.002 s; duration 1.001 s.\nRelative to the same time container; rounded to milliseconds.'},
  {id:'ttml-media-frame-multiplier-readback',title:'TTML media frame-rate multiplier check',zh:'TTML 帧率倍率与时值核对',
   desc:'Check a TTML2 media-time frame clock or frame offset against its declared rate and multiplier. See the difference if a reader ignores the multiplier. Not a TTML-to-SRT converter.',
   zhDesc:'按 TTML2 media 时间基准复核帧偏移和帧时钟，显示忽略帧率倍率时会差多少；不转换字幕或推断全局时轴。',
   evidence:['https://www.w3.org/TR/ttml2/#parameter-attribute-frameRateMultiplier','https://www.w3.org/TR/ttml2/#semantics-media-timing',
     'https://github.com/AryanKansagara/caption-qa/issues/5','https://github.com/will1971/google-cast-sdk/issues/742'],
   fields:[field('base','ttp:timeBase (media only)','media'),field('rate','Nominal ttp:frameRate','24'),
     field('multiplier','ttp:frameRateMultiplier: numerator denominator','1000 1001'),
     field('times','One TTML2 time expression per line','36f\n00:00:01:12\n24000f','area')],
   quickDemos:hourDemos,
   isFictionalRun({base,rate,multiplier,times}){
     const norm=s=>String(s??'').trim().replace(/\s+/g,' ');
     const sample=hourDemos['hour'+norm(rate)];
     return !!sample && norm(base)===sample.base && norm(multiplier)===sample.multiplier &&
       (!norm(times)||norm(times)===norm(sample.times));
   },
   checkParagraphPairs:values=>run(values,true),
   validateTimingParameters:timingParameters,
   run:values=>run(values),
   expected:'Effective frame rate: 24000/1001 fps.\nDecimal rate (rounded): 23.976024 fps.\nLine 1: 1.502 s relative to its time container; +0.002 s vs ignoring multiplier.\nLine 2: 1.501 s relative to its time container; +0.001 s vs ignoring multiplier.\nLine 3: 1001.000 s relative to its time container; +1.000 s vs ignoring multiplier.\nRounded to milliseconds; ancestor timing is not included.'}
];
})();
