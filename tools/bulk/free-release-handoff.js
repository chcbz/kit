(() => {
'use strict';
const pack='https://packaging.python.org/en/latest/specifications/';
const f=(key,label,value,type='text')=>[key,label,value,type];
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const digits=s=>/^\d+$/.test(s);
const dotted='[0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*';
const semverRe=new RegExp('^(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)(?:-('+dotted+'))?(?:\\+('+dotted+'))?$');
function semver(v){
  const s=String(v??'').trim(),m=s.length<=256?semverRe.exec(s):null;
  if(!m)throw Error('Enter exact MAJOR.MINOR.PATCH SemVer, with optional prerelease/build metadata.');
  const pre=m[4]?.split('.')||[];
  if(pre.some(x=>digits(x)&&x.length>1&&x[0]==='0'))throw Error('Numeric prerelease identifiers must not have leading zeros.');
  return {core:m.slice(1,4).map(BigInt),pre,build:m[5]};
}
const triple=(a,b)=>cmp(a[0],b[0])||cmp(a[1],b[1])||cmp(a[2],b[2]);
function precedence(left,right){
  const a=semver(left),b=semver(right);
  for(let i=0;i<3;i++){
    const order=cmp(a.core[i],b.core[i]);
    if(order)return [order,'First difference: '+['major','minor','patch'][i]+' version.'];
  }
  if((a.pre.length===0)!==(b.pre.length===0))
    return [a.pre.length?-1:1,'For the same core version, a release outranks a prerelease.'];
  for(let i=0;i<Math.min(a.pre.length,b.pre.length);i++){
    const x=a.pre[i],y=b.pre[i];
    if(x===y)continue;
    const nx=digits(x),ny=digits(y),at='Prerelease identifier '+(i+1)+': ';
    if(nx&&ny)return [cmp(BigInt(x),BigInt(y)),at+'compare as whole numbers.'];
    if(nx!==ny)return [nx?-1:1,at+'numeric identifiers sort below nonnumeric identifiers.'];
    return [cmp(x,y),at+'compare in ASCII order, not natural sort order.'];
  }
  if(a.pre.length!==b.pre.length)return [cmp(a.pre.length,b.pre.length),'Matching prerelease prefix: the longer identifier list has higher precedence.'];
  return [0,a.build===b.build?'The version labels match after trimming outer whitespace.':
    'Only the build metadata differs. Equal precedence does not imply identical artifacts.'];
}
const versionPairs={
  numericRC:{left:'1.0.0-rc.2',right:'1.0.0-rc.10'},
  joinedRC:{left:'1.0.0-rc2',right:'1.0.0-rc10'},
  buildTie:{left:'1.0.0+ci.2',right:'1.0.0+ci.10'},
  largeRC:{left:'1.0.0-rc.9007199254740992',right:'1.0.0-rc.9007199254740993'}
};
const screenshotSample='desktop-001.png\nmobile-001.png\ndesktop-002.png\ndesktop-003.png\nmobile-003.pdf\nmobile-003.png\nmobile-004.png\nnotes.txt';
function captureCoverage({steps,files}){
  const total=String(steps??'').trim(),raw=String(files??'');
  if(!/^[1-9]\d{0,2}$/.test(total)||+total>150)throw Error('Enter 1 to 150 expected states for one agreed path.');
  if(raw.length>80000)throw Error('Use up to 80,000 characters of file names.');
  const rows=raw.split(/\r\n?|\n/),used=rows.filter(s=>s.trim()).length;
  if(used>600)throw Error('Use up to 600 file names per review.');
  const devices=['desktop','mobile'],counts={desktop:new Uint16Array(+total+1),mobile:new Uint16Array(+total+1)},extras=[];
  rows.forEach((row,i)=>{
    if(!row.trim())return;
    const m=/^(desktop|mobile)-(\d{3})\.(png|pdf)$/i.exec(row);
    if(!m){extras.push([i+1,'','','unrecognized_name']);return;}
    const device=m[1].toLowerCase(),position=+m[2];
    if(position<1||position>+total){extras.push([i+1,device,position,'outside_expected_range']);return;}
    counts[device][position]++;
  });
  const lines=[`Expected states per device: ${total}. File names supplied: ${used}.`],findings=[];
  for(const device of devices){
    const missing=[],duplicates=[];let single=0;
    for(let i=1;i<=+total;i++){
      const count=counts[device][i];
      if(count===1){single++;continue;}
      (count?duplicates:missing).push(i);
      findings.push(['',device,i,count?'duplicate_state':'missing_state']);
    }
    lines.push(`${device}: ${single} exactly once; missing: ${missing.join(', ')||'none'}; duplicate: ${duplicates.join(', ')||'none'}.`);
  }
  for(const [row,device,position,code] of extras)
    lines.push(`Line ${row}: ${code==='unrecognized_name'?'not a supported capture file name':`${device} state ${position} is outside the expected range`}.`);
  lines.push('File names only. Images, page content, stitch quality and device capture were not verified.');
  return {text:lines.join('\n'),csv:['source_line,device,state,finding',...[...findings,...extras].map(row=>row.join(','))].join('\r\n')+'\r\n'};
}
const linuxWheel='demo-2.3.0-cp312-cp312-manylinux_2_28_x86_64.whl';
const linuxTags=arch=>'cp312-cp312-manylinux_2_28_'+arch;
function targetTags(text){
  const raw=String(text??'').trim();
  if(!raw||raw.length>160000)throw Error('Supply a target tag list up to 160,000 characters.');
  const list=raw.split(/\r\n?|\n/).map(x=>x.trim());
  const header=/^Compatible tags:\s*(\d{1,6})(?:\s+\(target: .*\))?$/.exec(list[0]);
  if(header){
    list.shift();
    if(list.length!==Number(header[1])||!list.length)
      throw Error('Incomplete or extra rows: expected '+header[1]+', received '+list.length+'. Copy the complete Compatible tags section from pip debug --verbose.');
  }
  if(list.length>6000||list.some(x=>!/^\w+-\w+-\w+$/.test(x)))
    throw Error('Use up to 6,000 expanded python-abi-platform tags, one per line. Omit pip diagnostics before Compatible tags and use --verbose.');
  return list;
}
globalThis.KitPack=[
  {id:'questionnaire-screenshot-coverage-check',title:'Desktop and mobile questionnaire screenshot coverage',zh:'桌面与手机问卷截图交付覆盖核对',
   desc:'Check a numbered PNG or PDF index for missing, duplicate and outside-range states across desktop and mobile captures. Reads file names locally, not screenshots or pages.',
   zhDesc:'核对桌面与手机两套编号 PNG 或 PDF 文件名，找漏拍、重复或超出约定编号的步骤。只读取本地文件名，不读取截图内容。',
   evidence:['https://www.freelancer.com/projects/content-verification/Full-Page-Questionnaire-Screenshot','https://github.com/Biggemott/Biggemott.github.io/issues/1','https://playwright.dev/docs/screenshots#full-page-screenshots'],
   fields:[f('steps','Expected states per device, including confirmation','3'),f('files','Capture file names, one per line',screenshotSample,'area')],
   offlineInvalid:{key:'steps',value:'0'},
   run:data=>captureCoverage(data).text,reviewCsv:data=>captureCoverage(data).csv,
   expected:'Expected states per device: 3. File names supplied: 8.\ndesktop: 3 exactly once; missing: none; duplicate: none.\nmobile: 1 exactly once; missing: 2; duplicate: 3.\nLine 7: mobile state 4 is outside the expected range.\nLine 8: not a supported capture file name.\nFile names only. Images, page content, stitch quality and device capture were not verified.'},
  {id:'semver-release-precedence-readback',title:'SemVer release precedence readback',zh:'SemVer 发布版本优先级核对',
   desc:'Compare two strict SemVer 2.0.0 labels with numeric prerelease identifiers and ignored build metadata. Useful for deciding whether a migration or release set actually advances a version. Not a package manager range evaluator.',
   zhDesc:'按 SemVer 2.0.0 比较两个严格版本：预发布数字标识按数字比较，构建元数据不参与排序。用于判断迁移或发布是否真正推进版本；不解依赖范围。',
   evidence:['https://semver.org/#semantic-versioning-specification-semver'],
   fields:[f('left','First released version','2.0.0-rc.10+build.3'),f('right','Second released version','2.0.0-rc.2+build.9')],
   quickDemos:versionPairs,
   isFictionalRun:({left,right})=>Object.values(versionPairs).some(p=>p.left===String(left).trim()&&p.right===String(right).trim()),
   run({left,right}){
     const [order,reason]=precedence(left,right);
     return (order?'First version has '+(order<0?'lower':'higher')+' precedence.':'Both versions have equal precedence.')+
       '\n'+reason+'\nBuild metadata does not affect precedence.';
   },expected:'First version has higher precedence.\nPrerelease identifier 2: compare as whole numbers.\nBuild metadata does not affect precedence.'},
  {id:'npm-full-caret-stable-window',title:'npm full-version caret stable window',zh:'npm 完整版本脱字符范围核对',
   desc:'Expand one full caret range such as ^0.4.2 and test a stable candidate against its bounds. Supports only full stable version triples (optional build metadata), not partials, prereleases, range unions or package resolution.',
   zhDesc:'展开 ^0.4.2 这类完整脱字符约束，并核对一个稳定候选版本。仅支持完整稳定三段版（可带构建元数据），不解部分版、预发布、组合范围或依赖。',
   evidence:['https://github.com/npm/node-semver#caret-ranges-123-025-004'],
   fields:[f('range','Caret plus full stable version','^0.4.2'),f('candidate','Stable candidate','0.5.0')],
   run({range,candidate}){
     const s=String(range??'').trim();
     if(!s.startsWith('^'))throw Error('Start with ^ followed by a full stable version.');
     const from=semver(s.slice(1)),to=semver(candidate);
     if(from.pre.length||to.pre.length)throw Error('Only stable triples are supported.');
     const [a,b,c]=from.core,upper=a?[a+1n,0n,0n]:b?[0n,b+1n,0n]:[0n,0n,c+1n];
     const inside=triple(to.core,from.core)>=0&&triple(to.core,upper)<0;
     return 'Stable window: >= '+from.core.join('.')+' and < '+upper.join('.')+'.\n'+
       (inside?'Candidate is inside this stable window.':'Candidate is outside this stable window.');
   },expected:'Stable window: >= 0.4.2 and < 0.5.0.\nCandidate is outside this stable window.'},
  {id:'python-compatible-release-prefix-review',title:'Python compatible-release prefix review',zh:'Python 兼容版本子句匹配前缀核对',
   desc:'Expand a final-release Python ~= clause into its lower floor and dotted prefix. Compare the effect of keeping or dropping a trailing zero. Supports normalized final release segments only; no epochs, suffixes, prereleases or package resolution.',
   zhDesc:'把仅含稳定发布段的 Python ~= 子句展开成下限与点号前缀。对照是否省略末尾零造成的匹配范围变化。不做 epoch、后缀、预发布或依赖解析。',
   evidence:[pack+'version-specifiers/#compatible-release'],
   fields:[f('clause','Compatible-release clause','~= 2.2.0'),f('other','Clause to compare','~= 2.2'),
           f('candidate','Candidate final release (optional)','2.3.0')],
   run({clause,other,candidate}){
     function parse(raw){
       const s=String(raw??'').trim();
       if(s.length>160)throw Error('Use a short normalized final release.');
       const m=/^~=\s*((?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*))+)$/.exec(s);
       if(!m)throw Error('Use ~= and at least two normalized numeric release segments.');
       return [m[1],m[1].split('.').slice(0,-1)];
     }
     const [a,p]=parse(clause),[b,q]=parse(other);
     const prefix=(p,q)=>p.length<q.length&&p.every((n,i)=>n===q[i]);
     const value=String(candidate??'').trim();
     let verdict='';
     if(value){
       if(value.length>160||!/^(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*))*$/.test(value))
         throw Error('Use a normalized numeric final release such as 2.3.0, or leave the candidate blank.');
       const parts=value.split('.');
       function check(floor,branch){
         const lower=floor.split('.');
         for(let i=0;i<Math.max(parts.length,lower.length);i++){
           const order=cmp(BigInt(parts[i]??0),BigInt(lower[i]??0));
           if(order<0)return 'no (below floor)';
           if(order>0)break;
         }
         return branch.every((n,i)=>n===(parts[i]??'0'))?'yes':'no (outside prefix)';
       }
       verdict='\nCandidate '+value+' — first: '+check(a,p)+'; second: '+check(b,q)+'.';
     }
     return 'First: >= '+a+', == '+p.join('.')+'.*\nSecond: >= '+b+', == '+q.join('.')+'.*\n'+
       (p.join('.')===q.join('.')?'Matching prefixes are the same. Floors may differ.':prefix(q,p)?'First prefix is narrower.':prefix(p,q)?'Second prefix is narrower.':'Prefixes select different release branches.')+verdict;
   },expected:'First: >= 2.2.0, == 2.2.*\nSecond: >= 2.2, == 2.*\nFirst prefix is narrower.\nCandidate 2.3.0 — first: no (outside prefix); second: yes.'},
  {id:'python-wheel-filename-tag-match',title:'Python wheel filename tag match',zh:'Python wheel 文件名兼容标签核对',
   desc:'Expand the compressed tags in one wheel filename and compare them with an ordered list of target environment tags. Reports the first exact match. Does not infer the target environment or validate metadata, dependencies or wheel content.',
   zhDesc:'展开单个 wheel 文件名的压缩兼容标签，并与目标环境按优先级给出的标签逐条比对，返回首个精确匹配。不推断环境，不验元数据、依赖或文件内容。',
   evidence:[pack+'platform-compatibility-tags/#compressed-tag-sets',pack+'binary-distribution-format/#file-name-convention'],
   fields:[f('wheel','Wheel filename','tiny_export-2.0.0-py2.py3-none-any.whl'),
     f('tags','Target tags in order, or the Compatible tags section','cp312-cp312-manylinux_2_28_x86_64\npy3-none-any','area')],
   quickDemos:{
     linuxArm:{wheel:linuxWheel,tags:linuxTags('aarch64')},
     linuxX86:{wheel:linuxWheel,tags:linuxTags('x86_64')}
   },
   isFictionalRun({wheel,tags}){
     return wheel.trim()===linuxWheel&&Object.values(this.quickDemos).some(d=>tags.trim()===d.tags);
   },
   discardPriorOnFile:true,
   validateTextFile(text){targetTags(text);},
   run({wheel,tags}){
     const s=String(wheel??'').trim(),raw=String(tags??'').trim();
     if(s.length>300||!s.endsWith('.whl')||/[\/\\]/.test(s))throw Error('Use one wheel basename and an ordered tag list.');
     const bits=s.slice(0,-4).split('-');
     if(![5,6].includes(bits.length)||!/^[A-Za-z0-9_]+$/.test(bits[0])||
       !/^[A-Za-z0-9_.!+]+$/.test(bits[1])||(bits.length===6&&!/^\d[A-Za-z0-9_]*$/.test(bits[2])))
       throw Error('Wheel filename needs distribution, version, optional build, and three tag components.');
     const parts=bits.slice(-3).map(x=>x.split('.'));
     if(parts.flat().some(x=>!/^\w+$/.test(x)))throw Error('Invalid wheel tag component.');
     const [p,a,k]=parts.map(x=>new Set(x)),list=targetTags(raw);
     let python=false,abi=false;
     const match=list.find(row=>{
       const [pp,aa,kk]=row.split('-');
       if(!p.has(pp))return false;
       python=true;
       if(!a.has(aa))return false;
       abi=true;
       return k.has(kk);
     });
     const reason=!python?'No row shares the Python tag.':
       !abi?'No row shares both Python and ABI tags.':
       'Python and ABI match on at least one row, but its platform does not. Check architecture and platform policy.';
     return 'Distinct filename tag combinations: '+p.size*a.size*k.size+'.\n'+
       (match?'First matching target tag: '+match+'.':'No exact match in the supplied target tag list.\n'+reason);
   },expected:'Distinct filename tag combinations: 2.\nFirst matching target tag: py3-none-any.'},
  {id:'python-wheel-install-scheme-readback',title:'Python wheel archive install scheme readback',zh:'Python wheel 归档安装目录核对',
   desc:'Map a relative wheel archive member to its logical install scheme from Root-Is-Purelib and the known wheel .data directory name. Reports a scheme-relative path only. Does not extract archives, install packages, or determine local filesystem destinations.',
   zhDesc:'根据 Root-Is-Purelib 和已知的 wheel .data 目录，核对归档成员对应的逻辑安装目录与相对路径。不解包、安装或推断本机绝对路径。',
   evidence:[pack+'binary-distribution-format/#file-contents'],
   fields:[f('member','Relative archive member','tiny_export-2.0.0.data/scripts/tiny-export'),
     f('datadir','Expected wheel .data root','tiny_export-2.0.0.data'),f('isPure','Root-Is-Purelib (true or false)','true')],
   run({member,datadir,isPure}){
     const s=String(member??''),root=String(datadir??''),parts=s.split('/');
     if(!['true','false'].includes(isPure)||!/^[A-Za-z0-9_][A-Za-z0-9_.!+\-]*\.data$/.test(root))
       throw Error('Set true or false and provide the expected .data directory basename.');
     if(!s||s.length>4000||/[\\\x00-\x1f]/.test(s)||parts.some(x=>!x||x==='.'||x==='..'))
       throw Error('Supply one relative non-directory member without ambiguous path components.');
     let scheme=isPure==='true'?'purelib':'platlib',rel=s;
     if(parts[0]===root){
       scheme=parts[1];
       if(parts.length<3||!['purelib','platlib','headers','scripts','data'].includes(scheme))
         throw Error('Expected .data/<known scheme>/<member path>.');
       rel=parts.slice(2).join('/');
     }else if(parts[0].endsWith('.data')&&parts.length>1)throw Error('Archive starts with a different .data directory than expected.');
     return 'Logical install scheme: '+scheme+'.\nPath relative to that scheme: '+rel;
   },expected:'Logical install scheme: scripts.\nPath relative to that scheme: tiny-export'}
];
})();
