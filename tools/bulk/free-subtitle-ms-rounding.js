(() => {
'use strict';
const sample='start_us\tend_us\n600\t1400\n250100\t250400\n100\t600\n2000\t2000';
const messages={rounding_collapses:'positive source interval becomes zero at millisecond precision',
  source_equal:'source start and end are already equal', source_reversed:'source end is earlier than start'};
function parsed(source){
  const text=String(source??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  if(text.length>90000)throw Error('Use at most 90,000 characters.');
  const lines=text.split('\n').map((line,i)=>[line,i+1]).filter(([line])=>line.trim());
  const first=lines.shift();
  if(!first||first[0].trim()!=='start_us\tend_us')throw Error('Use the TSV header start_us and end_us, separated by one tab.');
  if(lines.length<1||lines.length>2000)throw Error('Enter between 1 and 2,000 source intervals.');
  return lines.map(([line,i])=>{
    const cells=line.split('\t').map(v=>v.trim());
    if(cells.length!==2||cells.some(v=>!/^\d{1,15}$/.test(v)))throw Error('Line '+i+': enter two non-negative integer microsecond offsets.');
    return [i,...cells.map(BigInt)];
  });
}
function millisecond(us,mode){
 const quotient=us/1000n,remainder=us%1000n;
 return quotient+(mode!=='floor'&&(remainder>500n||(remainder===500n&&(mode==='half-up'||quotient%2n===1n)))?1n:0n);
}
function check({source,mode}){
  if(!['half-even','half-up','floor'].includes(mode))throw Error('Choose the rounding rule that the exporter uses.');
  const rows=parsed(source),issues=[];
  for(const [line,start,end] of rows){
    const issue=end<start?'source_reversed':end===start?'source_equal':
      millisecond(start,mode)===millisecond(end,mode)?'rounding_collapses':null;
    if(issue)issues.push([line,issue,issue==='rounding_collapses'&&end-start===1000n]);
  }
  return {count:rows.length,issues};
}
globalThis.KitPack=[{
 id:'subtitle-millisecond-rounding-collapse-review',
 title:'Subtitle millisecond rounding collapse review',
 zh:'字幕毫秒舍入零时长预检',
 desc:'Check which positive source intervals collapse when exported at millisecond precision. Choose the exporter’s rounding rule and supply source microsecond offsets. Does not repair SRT or WebVTT.',
 zhDesc:'输入原始微秒起止表并选定导出舍入方式，找出被压成零时长的字幕；区分源头已为零或倒序，不修复 SRT 或 WebVTT。',
 evidence:['https://github.com/fossasia/voxbento/issues/1466','https://github.com/clipy-recorder/clipy/issues/910','https://www.w3.org/TR/webvtt1/#webvtt-cue-timings'],
 fields:[['source','Source intervals in integer microseconds (TSV)',sample,'area'],['mode','Exporter rounding rule','half-even','text']],
 validateTsvFile(_key,raw){parsed(raw);},
 holdFailedFileInputs:true,
 isFictionalRun({source}){
   try{const pairs=text=>parsed(text).map(row=>row.slice(1).join('/')).join(',');
     const key=pairs(source);
     return key===pairs(sample)||key==='500/1500,1500/2500';}
   catch{return false;}
 },
 run(input){
   const {count,issues}=check(input);
   return ['Source intervals: '+count+'; findings: '+issues.length+'.',
     ...issues.slice(0,80).map(([line,issue,tie])=>'Line '+line+': '+messages[issue]+'.'+
       (tie?' Both half-millisecond endpoints round to the same even millisecond.':'')),
     ...(issues.length>80?['First 80 findings shown; download the CSV for all positions.']:[]),
     'Only models the selected rounding rule. Does not validate exported files, timing policy or playback.'].join('\n');
 },
 reviewCsv(input){
   return 'source_line,issue_code\r\n'+check(input).issues.map(([line,issue])=>[line,issue].join(',')+'\r\n').join('');
 },
 expected:'Source intervals: 4; findings: 3.\nLine 2: positive source interval becomes zero at millisecond precision.\nLine 3: positive source interval becomes zero at millisecond precision.\nLine 5: source start and end are already equal.\nOnly models the selected rounding rule. Does not validate exported files, timing policy or playback.'
}];
})();
