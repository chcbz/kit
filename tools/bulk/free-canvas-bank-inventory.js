'use strict';
globalThis.KitPack=(()=>{
 const fixture='manifest\tshape\titems\nyes\tbank\t2\nyes\tassessment\t0\nno\tbank\t1\nyes\tmissing\t0';
 const kinds=new Set(['bank','mixed','assessment','other','missing','unreadable']);
 function inventory(src){
  const lines=String(src??'').trim().split(/\r?\n/);
  if(lines.shift()!=='manifest\tshape\titems'||lines.length>80)throw Error('Open a local Canvas cartridge or load the example.');
  return lines.map((line,i)=>{
   const [declared,kind,count,...rest]=line.split('\t');
   if(rest.length||!['yes','no'].includes(declared)||!kinds.has(kind)||!/^\d{1,6}$/.test(count)||
      (!['bank','mixed'].includes(kind)&&count!=='0')||(kind==='missing'&&declared!=='yes'))
     throw Error('Position '+(i+1)+': unsupported projected row.');
   return [i+1,declared,kind,Number(count)];
  });
 }
 return [{
   id:'canvas-imscc-question-bank-inventory',title:'Canvas IMSCC question bank inventory',zh:'Canvas IMSCC 独立题库清点',
   desc:'Check a saved Canvas cartridge for QTI object banks, assessment copies, undeclared files and missing manifest targets. Counts direct bank item elements, not imported questions.',
   zhDesc:'本地检查 Canvas 导出中的 QTI 题库、测验副本、未声明文件和缺失的清单目标。只数题库内直接题目节点，不代表导入成功。',
   evidence:['https://github.com/verzog/moodle-tool_courseuplift/issues/146','https://github.com/ntderosu-code/QuizEditor/pull/82'],
   fields:[['src','Local inventory (positions and counts only)',fixture,'area']],
   normalizeExample:(_key,s)=>String(s).trim().replace(/\r\n/g,'\n'),
   run({src}){
    const rows=inventory(src);
    const banks=rows.filter(([, ,k])=>k==='bank'),mixed=rows.filter(([, ,k])=>k==='mixed');
    return ['Scoped positions: '+rows.length+'; bank-only files: '+banks.length+'; direct items in bank-only files: '+banks.reduce((n,x)=>n+x[3],0)+'.',
     'Mixed bank and assessment: '+mixed.length+'; assessment-only: '+rows.filter(x=>x[2]==='assessment').length+'.',
     ...rows.map(([i,d,k,c])=>'Position '+i+': '+k+'; manifest '+(d==='yes'?'listed':'not listed')+
       (['mixed','bank'].includes(k)?'; direct bank items: '+c:'')+'.')].join('\n');
   },
   reviewCsv({src}){return ['position,manifest_listed,shape,direct_bank_items',...inventory(src).map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'Scoped positions: 4; bank-only files: 2; direct items in bank-only files: 3.\nMixed bank and assessment: 0; assessment-only: 1.\nPosition 1: bank; manifest listed; direct bank items: 2.\nPosition 2: assessment; manifest listed.\nPosition 3: bank; manifest not listed; direct bank items: 1.\nPosition 4: missing; manifest listed.'
 }];
})();
