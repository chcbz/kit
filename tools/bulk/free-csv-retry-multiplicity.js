(() => {
'use strict';
const header='record_key';
const seeds={scope:'0001\n0002\n0003\n0004\n1',before:'0001\n0002\n0002\n0003\noutside',after:'1\n0001\n0001\n0002\n0002\noutside\nother'};
const fields=[['scope','Keys submitted in the retry'],['before','Saved keys before retry'],['after','Saved keys after retry']]
 .map(([k,label])=>[k,label,header+'\n'+seeds[k],'area']);
const norm=raw=>String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').replace(/\n$/,'');
function rows(raw,label){
 const text=norm(raw);
 if(text.length>160000)throw Error(label+': limit input to 160,000 characters.');
 const lines=text.split('\n'),groups=new Map();
 if(lines[0]!==header||lines.length>1001||(label==='Scope'&&lines.length<2))
  throw Error(label+': use a record_key header and at most 1,000 rows; Scope needs at least one key.');
 for(let i=1;i<lines.length;i++){
  const key=lines[i],line=i+1;
  if(!key||key.length>512||key!==key.trim()||/[\x00-\x1f\x7f]/.test(key))throw Error(label+' line '+line+': use one exact nonblank key.');
  if(groups.has(key))groups.get(key).count++;
  else groups.set(key,{line,count:1});
 }
 return groups;
}
const labels={scope:'Scope',before:'Before',after:'After'};
function run(input){
 const [scope,before,after]=Object.keys(labels).map(k=>rows(input[k],labels[k]));
 let increased=0,decreased=0,absent=0,unchanged=0,outside=0;
 const findings=[],count=(m,k)=>m.get(k)?.count||0;
 for(const [key,{line}] of scope){
  const a=count(before,key),b=count(after,key);
  if(a===b){
   if(!a){absent++;findings.push('Scope line '+line+': ABSENT_BOTH (0 → 0).');}
   else unchanged++;
   continue;
  }
  if(b>a)increased++;else decreased++;
  findings.push('Scope line '+line+': '+(b>a?'COUNT_INCREASED':'COUNT_DECREASED')+' ('+a+' → '+b+').');
 }
 for(const key of new Set([...before.keys(),...after.keys()]))if(!scope.has(key)&&count(before,key)!==count(after,key))outside++;
 return [
  'Distinct retry keys: '+scope.size+'; count increased: '+increased+'; decreased: '+decreased+'; unchanged and present: '+unchanged+'; absent in both: '+absent+'.',
  'Out-of-scope keys with a changed count: '+outside+'.',...findings,
  'Counts alone do not prove a write, duplicate transaction or no-op. Compare the same scope and key rule, and account for other writes and filters.'
 ].join('\n');
}
globalThis.KitPack=[{
 id:'csv-import-retry-key-multiplicity-review',title:'CSV retry check: saved row counts per key',
 zh:'CSV 重试核对：同键保存行数是否变化',
 desc:'Check whether saved row counts grew or shrank after retrying an import. Compare three local key lists, preserve repeats and keep private keys out of the report.',
 zhDesc:'用三份本地记录键清单对比重试前后同键行数，保留重复记录，报告不带原始键。',
 evidence:['https://github.com/hunterMotko/bdg/issues/26','https://github.com/DeusMaximus/plamotrack/issues/137'],
 fields,
 validateTsvFile(key,text){rows(text,labels[key]);},
 isFictionalRun:input=>fields.some(([k,,sample])=>norm(input[k])===sample),
 run,
 expected:'Distinct retry keys: 5; count increased: 2; decreased: 1; unchanged and present: 1; absent in both: 1.\nOut-of-scope keys with a changed count: 1.\nScope line 2: COUNT_INCREASED (1 → 2).\nScope line 4: COUNT_DECREASED (1 → 0).\nScope line 5: ABSENT_BOTH (0 → 0).\nScope line 6: COUNT_INCREASED (0 → 1).\nCounts alone do not prove a write, duplicate transaction or no-op. Compare the same scope and key rule, and account for other writes and filters.',
}];
})();
