(() => {
'use strict';
const id='stl-binary-facet-length-review',header='Kit fictional STL length sample';
const caveat='File-length evidence only. Not a check of triangle coordinates, mesh closure, units or printability.';
const demo={bytes:134,count:2,solid:false,fictional:true};
function inspect({capture}){
  let r;try{r=JSON.parse(capture);}catch{throw Error('Open a local binary STL before running.');}
  if(!r||!Number.isSafeInteger(r.bytes)||r.bytes<84||!Number.isInteger(r.count)||r.count<0||r.count>0xffffffff||typeof r.solid!=='boolean')
    throw Error('No supported STL header capture is available.');
  const needed=84+50*r.count,delta=r.bytes-needed;
  return {...r,needed,delta,complete:Math.floor((r.bytes-84)/50),remainder:(r.bytes-84)%50,
    finding:delta<0?'shorter_than_declaration':delta>0?'longer_than_declaration':'exact_length'};
}
function headerLabel(r){
  return !r.solid?'other_prefix':r.countLF?'solid_prefix_count_lf':'solid_prefix';
}
function batch({capture}){
  if(!String(capture).trimStart().startsWith('['))return null;
  const files=JSON.parse(capture);
  if(files.length<2||files.length>50)throw Error('Use 2 to 50 files for a batch.');
  return files.map((x,i)=>{
   if(['short_header','looks_like_text','read_failed'].includes(x?.error))
    return [i+1,'not_checked',x.error,'not_checked'];
   const r=inspect({capture:JSON.stringify(x)});
   return [i+1,r.finding,headerLabel(r),r.count?'nonzero_triangles':'zero_triangles'];
  });
}
function show(input){
  const rows=batch(input);
  if(rows){
   const count=kind=>rows.filter(row=>row[1]===kind).length;
   return ['Files: '+rows.length+'. Exact length: '+count('exact_length')+'. Short: '+count('shorter_than_declaration')+
    '. Extra bytes: '+count('longer_than_declaration')+'. Not checked: '+count('not_checked')+'.',
    ...(rows.some(row=>row[2]==='solid_prefix_count_lf')?['Count LF: a line feed in the triangle count can end a solid header before any NUL.']:[]),
    ...rows.map(([pos,...fields])=>'File '+pos+': '+fields.join('; ').replaceAll('_',' ')+'.'),caveat].join('\n');
  }
  const r=inspect(input);
  return ['Declared triangles: '+r.count+'. Expected file length: '+r.needed+' bytes.',
    'Observed file length: '+r.bytes+' bytes ('+r.complete+' full record slot'+(r.complete===1?'':'s')+'; '+r.remainder+' remainder bytes).',
    r.delta<0?'Result: '+(-r.delta)+' bytes shorter than the header declares.':r.delta>0?
      'Result: '+r.delta+' bytes beyond the declared end. Their meaning is not inferred.':
      'Result: file length matches the binary declaration.',
    ...(r.solid?['Header begins with “solid”; some readers may mistake it for text.']:[]),
    ...(r.countLF?['The count contains a line feed (0x0A) at byte offset '+r.countLF+' before any NUL. A first-line detector may read this as an ASCII solid.']:[]),
    ...(r.count===0?['The header declares no triangles.']:[]),caveat].join('\n');
}
globalThis.KitPack=[{
 id,title:'Binary STL declared facet length check',zh:'二进制 STL 三角面记录长度核对',
 desc:'Read a local binary STL header and compare its triangle count with the file length. Separate a short file, extra tail bytes and a solid-prefix compatibility warning.',
 zhDesc:'只读本地二进制 STL 开头 84 字节，核对三角面声明与文件长度，区分记录不足、额外尾部数据和 solid 开头兼容提示。',
 evidence:['https://www.loc.gov/preservation/digital/formats/fdd/fdd000505.shtml','https://github.com/gbionics/idyntree/issues/1308','https://github.com/owenpkent/markcopy/issues/323'],
 fields:[['capture','Local binary STL header',JSON.stringify(demo),'area']],
 fixture:{header},
 isFictionalRun({capture}){try{const x=JSON.parse(capture);return Array.isArray(x)?x.every(r=>r.fictional===true):x?.fictional===true;}catch{return false;}},
 async readLocal(file,canceled){
   if(file.size<84)throw Object.assign(Error('This file has fewer than the 84 bytes needed for a binary STL header and count.'),{code:'short_header'});
   const data=new Uint8Array(await file.slice(0,84).arrayBuffer());
   if(canceled())throw Error('Reading superseded by a different file.');
   const prefix=String.fromCharCode(...data.subarray(0,5)).toLowerCase();
   const solid=prefix==='solid';
   if(solid&&data.every(n=>n===9||n===10||n===13||(n>=32&&n<=126)))
     throw Object.assign(Error('The first 84 bytes look like text beginning with “solid”. Confirm the export was binary; ASCII STL is outside this check.'),{code:'looks_like_text'});
   const count=new DataView(data.buffer).getUint32(80,true);
   const signature=String.fromCharCode(...data.subarray(0,80)).replace(/\u0000+$/,'');
   const fictional=(signature===header&&count===2&&[134,184,187].includes(file.size))||
     (signature==='solid '+header&&count===2&&file.size===184);
   // A line-based detector can hit LF in the little-endian count before any NUL.
   const lf=data.indexOf(10);
   const lineBreak=solid&&/\s/.test(signature[5]||'')&&lf>=80&&!data.subarray(0,lf).includes(0);
   return JSON.stringify({bytes:file.size,count,solid,fictional,...(lineBreak?{countLF:lf}:{})});
 },
 run:show,
 reviewCsv(input){
   const rows=batch(input);
   if(rows)return ['file_position,length,header,declaration',...rows.map(row=>row.join(','))].join('\r\n')+'\r\n';
   const r=inspect(input);
   return 'check,result\r\nlength,'+r.finding+'\r\nheader,'+(headerLabel(r))+
     '\r\ndeclaration,'+(r.count===0?'zero_triangles':'nonzero_triangles')+'\r\n';
 },
 expected:'Declared triangles: 2. Expected file length: 184 bytes.\nObserved file length: 134 bytes (1 full record slot; 0 remainder bytes).\nResult: 50 bytes shorter than the header declares.\n'+caveat
}];
})();
