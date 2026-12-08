(() => {
'use strict';
const f=(k,l,v,t='text')=>[k,l,v,t];
const aws='https://docs.aws.amazon.com/AmazonS3/latest/userguide/';
const MIN=5242880n,MAX=5368709120n,PARTS=10000n;
function whole(raw,label,max=18446744073709551615n){
  const s=String(raw??'').trim();
  if(!/^\d{1,20}$/.test(s)||BigInt(s)>max)throw Error(label+' needs a nonnegative whole number up to '+max+'.');
  return BigInt(s);
}
function bytes(s){
  let n=0;
  for(const c of s){const x=c.codePointAt(0);n+=x<=127?1:x<=2047?2:x<=65535?3:4;}
  return n;
}
const ustarBoundary={fits:{path:'p'.repeat(155)+'/'+'é'.repeat(50)},misses:{path:'p'.repeat(154)+'/'+'é'.repeat(50)+'x'}};
globalThis.KitPack=[
  {id:'s3-multipart-uniform-part-plan',title:'S3 multipart uniform part plan',zh:'S3 分段大小与余段规划',
   desc:'Preview a uniform S3 multipart size choice against the 10,000-part ceiling, 5 MiB nonfinal minimum and 5 GiB maximum. Uses whole bytes. Does not upload or check client or account limits.',
   zhDesc:'按实际字节数检查 S3 均匀拆段：最多 10,000 段，非末段至少 5 MiB，每段最多 5 GiB。不上传或核对客户端及账户设置。',
   evidence:[aws+'qfacts.html'],
   fields:[f('total','Total object bytes','70000000000'),f('part','Planned uniform part bytes','5242880')],
   run({total,part}){
     const n=whole(total,'Object bytes'),p=whole(part,'Planned part bytes',MAX);
     if(!n||!p)throw Error('Supply a positive object size and part size.');
     if(n>MAX*PARTS)return 'Object exceeds the capacity of 10,000 maximum-size parts.';
     const count=(n+p-1n)/p,last=(n-1n)%p+1n,minimum=(n+PARTS-1n)/PARTS;
     const problems=[];
     if(count>PARTS)problems.push('Over 10,000 parts.');
     if(count>1n&&p<MIN)problems.push('Nonfinal parts fall below 5 MiB.');
     return 'Planned parts: '+count+'.\nFinal part: '+last+' bytes.\n'+
       (problems.length?problems.join(' ')+' Try at least '+(minimum>MIN?minimum:MIN)+' bytes for a uniform multipart plan.':'Within the checked part count and size bounds.');
   },
   expected:'Planned parts: 13352.\nFinal part: 2309120 bytes.\nOver 10,000 parts. Try at least 7000000 bytes for a uniform multipart plan.'},
  {id:'s3-checksummed-part-number-review',title:'S3 checksummed completion part number review',zh:'S3 带校验和完结请求段号核对',
   desc:'Before completing a checksummed multipart upload, inspect the part numbers in the intended completion order. They must start at 1 and be consecutive. This reports missing or misplaced positions; it does not check uploaded data, checksums or ETags.',
   zhDesc:'带校验和的分段上传提交完结前，核对清单段号是否从 1 开始且连续。不验上传数据、ETag 或校验和。',
   evidence:[aws+'mpuoverview.html'],
   fields:[f('parts','Intended part numbers in completion order','1,2,4,4,3')],
   run({parts}){
     const s=String(parts??'');
     if(!s.trim()||s.length>80000)throw Error('Paste a part number list within 80,000 characters.');
     const list=s.trim().split(/\s*,\s*|\s+/);
     if(list.length>10000)throw Error('At most 10,000 part numbers can be submitted.');
     const out=[],seen=new Map();
     list.forEach((v,i)=>{
       const slot=i+1,n=whole(v,'Position '+slot,PARTS);
       if(!n)throw Error('Position '+slot+' has part number zero.');
       if(n!==BigInt(slot))out.push('Position '+slot+': expected '+slot+', found '+n+'.');
       if(seen.has(n))out.push('Position '+slot+': repeats part from position '+seen.get(n)+'.');
       else seen.set(n,slot);
     });
     return out.join('\n')||'All '+list.length+' supplied part numbers are consecutive from 1.';
   },
   expected:'Position 3: expected 3, found 4.\nPosition 4: repeats part from position 3.\nPosition 5: expected 5, found 3.'},
  {id:'gzip-member-isize-readback',title:'Gzip member ISIZE trailer readback',zh:'Gzip 成员尾部 ISIZE 核对',
   desc:'Decode the four little-endian ISIZE bytes from the end of one gzip member. Compare to independently measured bytes of that member’s uncompressed payload modulo 2³². Not a total archive size, CRC, or decompression test.',
   zhDesc:'解读单个 gzip 成员最后四字节 ISIZE，与该成员实测解压长度按 2³² 取余比对。不测串接归档总长、CRC 或解压结果。',
   evidence:['https://www.rfc-editor.org/rfc/rfc1952.html#section-2.3.1'],
   fields:[f('trailer','Exactly four ISIZE hex bytes','08 00 00 00'),f('measured','Uncompressed bytes for that same member','4294967304')],
   run({trailer,measured}){
     const raw=String(trailer??'');
     if(raw.length>50)throw Error('Enter only the four ISIZE bytes.');
     const clean=raw.replace(/[ \t\r\n]/g,'');
     if(!/^[a-f0-9]{8}$/i.test(clean))throw Error('Supply four paired hex bytes.');
     const count=BigInt('0x'+clean.match(/../g).reverse().join('')),n=whole(measured,'Uncompressed bytes'),expected=n%4294967296n;
     return 'Trailer ISIZE: '+count+'.\nMeasured size modulo 2³²: '+expected+'.\n'+
       (expected===count?'Matches the modulo size field; this does not verify CRC.':'Mismatch for the supplied member size.');
   },
   expected:'Trailer ISIZE: 8.\nMeasured size modulo 2³²: 8.\nMatches the modulo size field; this does not verify CRC.'},
  {id:'ustar-path-field-split-review',title:'ustar path field split review',zh:'ustar 路径字段分拆核对',
   desc:'Check if one relative archive member path fits the plain ustar name field, or can be divided at a slash into 155-byte prefix and 100-byte name fields. Counts UTF-8 bytes only; does not pack, unpack or normalize the path.',
   zhDesc:'用 UTF-8 字节数检查相对成员路径能否直接存入 ustar name，或按斜杠切成 155 字节 prefix 与 100 字节 name。不打解包或规范化路径。',
   evidence:['https://pubs.opengroup.org/onlinepubs/9799919799/utilities/pax.html#tagtcjh_21'],
   fields:[f('path','Relative file member path','edition-2026/'+ 'a'.repeat(90)+'.png')],
   quickDemos:ustarBoundary,
   isFictionalRun({path}){return path===ustarBoundary.fits.path||path===ustarBoundary.misses.path;},
   run({path}){
     const s=String(path??'');
     if(!s||s.length>500||s.startsWith('/')||s.endsWith('/')||/[\x00-\x1f\\]/.test(s)||
       s.split('/').some(piece=>!piece||piece==='.'||piece==='..'))
       throw Error('Provide one relative file path with ordinary slash-separated components.');
     const total=bytes(s);
     if(total<=100)return 'UTF-8 bytes in the pathname: '+total+'.\nFits entirely in the name field.';
     for(let i=s.lastIndexOf('/');i>0;i=s.lastIndexOf('/',i-1)){
       const a=bytes(s.slice(0,i)),b=bytes(s.slice(i+1));
       if(a<=155&&b<=100)return 'UTF-8 bytes in the pathname: '+total+'.\nRepresentable as prefix '+a+' bytes and name '+b+' bytes at a slash.';
     }
     const tail=bytes(s.slice(s.lastIndexOf('/')+1));
     return 'UTF-8 bytes in the pathname: '+total+'.\nNo valid 155-byte prefix / 100-byte name split. Consider pax or a shorter archive path.'+
       (tail>100?'\nFinal component: '+tail+' bytes; a split cannot make it fit within 100 bytes.':'');
   },
   expected:'UTF-8 bytes in the pathname: 107.\nRepresentable as prefix 12 bytes and name 94 bytes at a slash.'},
  {id:'zip-dos-modified-time-readback',title:'ZIP DOS modification fields readback',zh:'ZIP DOS 修改日期与时间核对',
   desc:'Decode the legacy date and time words displayed by a ZIP inspector. Use 16-bit words in decimal or 0x-prefixed hex (not raw little-endian bytes). Seconds have two-second granularity; the fields do not give the timezone or extended timestamps.',
   zhDesc:'从 ZIP 检查器已读出的 16 位日期和时间字解读旧式 DOS 时间。填十进制或 0x 十六进制，不填原始字节；只有两秒精度，没有时区或扩展时间。',
   evidence:['https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT','https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-dosdatetimetofiletime'],
   fields:[f('date','Legacy packed DOS date word','0x5981'),f('time','Legacy packed DOS time word','0x4B10')],
   run({date,time}){
     function word(raw,label){
       const s=String(raw??'').trim();
       if(!/^(?:0x[\da-f]{1,4}|\d{1,5})$/i.test(s)||Number(s)>65535)throw Error(label+' needs a 16-bit word.');
       return Number(s);
     }
     const d=word(date,'Date'),t=word(time,'Time');
     const y=1980+(d>>9),m=(d>>5)&15,day=d&31,h=t>>11,min=(t>>5)&63,sec=2*(t&31);
     const check=new Date(Date.UTC(y,m-1,day));
     if(check.getUTCMonth()!==m-1||check.getUTCDate()!==day||h>23||min>59||sec>59)throw Error('Packed words do not encode a valid date and time.');
     const p=n=>String(n).padStart(2,'0');
     return 'Legacy local date/time: '+y+'-'+p(m)+'-'+p(day)+' '+p(h)+':'+p(min)+':'+p(sec)+'.\nTimezone unspecified; seconds are stored in two-second units.';
   },
   expected:'Legacy local date/time: 2024-12-01 09:24:32.\nTimezone unspecified; seconds are stored in two-second units.'}
];
})();
