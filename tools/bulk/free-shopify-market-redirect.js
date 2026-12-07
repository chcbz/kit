(() => {
'use strict';
const doc='https://help.shopify.com/en/manual/online-store/menus-and-links/url-redirect#redirects-and-subfolders';
const f=(id,label,sample,type='text')=>[id,label,sample,type];
const prefixPattern=/^\/[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/;
const pathPattern=/^\/(?:[A-Za-z0-9._~!$&'()*+,;=:@/-]|%[\dA-Fa-f]{2})*$/;
const twoCsvFields=/^("(?:[^"]|"")*"|[^",]*),("(?:[^"]|"")*"|[^",]*)$/;
function csvPair(line){
  return twoCsvFields.exec(line)?.slice(1).map(s=>s.startsWith('"')?s.slice(1,-1).replace(/""/g,'"'):s);
}
function marketPrefixes(raw){
  const text=String(raw??'').trim();
  const parts=text.length<=1200?text.split(/\s*,\s*/):[];
  if(!parts.length||parts.length>40||parts.some(p=>!prefixPattern.test(p)))throw Error('Enter 1–40 actual market subfolders, like /en-ca, /fr-ca. Do not guess a prefix from a path.');
  if(new Set(parts.map(p=>p.toLowerCase())).size!==parts.length)throw Error('Enter each market subfolder once, using the configured case.');
  return parts;
}
function pairs(raw,label,allowEmpty=false,requireCsv=false){
  const text=String(raw??'').replace(/^\uFEFF/,'');
  if(text.length>100000)throw Error(label+' is limited to 100,000 characters.');
  if(!text.trim()&&allowEmpty&&!requireCsv)return [];
  if(!text.trim())throw Error(label+' needs two-column TSV or a Shopify redirect CSV.');
  const lines=text.split(/\r\n?|\n/),result=[];
  const first=lines.findIndex(line=>line.trim());
  const csv=csvPair(lines[first])?.map(s=>s.trim().toLowerCase()).join(',')==='redirect from,redirect to';
  if(!csv&&(requireCsv||!lines[first].includes('\t')))
    throw Error(label+' needs the CSV header Redirect from,Redirect to, or two tab-separated columns without a header for pasted input.');
  for(const [i,line] of lines.entries()){
    if(!line.trim()||(csv&&i===first))continue;
    const pair=(csv?csvPair(line):line.split('\t'))?.map(s=>s.trim());
    if(pair?.length!==2||pair.some(p=>p.length>2048||p.startsWith('//')||!pathPattern.test(p)||p.split('/').some(segment=>/^(?:\.|%2e){1,2}$/i.test(segment))))
      throw Error(label+' line '+(i+1)+' needs two same-store paths. No hosts, queries, fragments or dot segments.');
    result.push({from:pair[0],to:pair[1],line:i+1});
    if(result.length>1000)throw Error(label+' is limited to 1,000 pairs.');
  }
  if(!result.length&&!allowEmpty)throw Error(label+' must contain at least one redirect after the header.');
  return result;
}
function compare({prefixes,approved,planned}){
  const locales=marketPrefixes(prefixes),requirements=pairs(approved,'Approved pairs'),entries=pairs(planned,'Planned pairs',true),seen=new Set();
  const groups=new Map();
  for(const row of entries){
    if(!groups.has(row.from))groups.set(row.from,[]);
    groups.get(row.from).push(row);
  }
  const counts={matched:0,different:0,rootOnly:0,missing:0,repeated:0,conflict:0};
  const lines=requirements.map(({from,to,line})=>{
    const prefix=locales.find(p=>from.startsWith(p+'/'));
    if(!prefix||from===prefix+'/')throw Error('Approved pairs line '+line+' needs a source path below an entered market subfolder.');
    if(seen.has(from))throw Error('Approved pairs line '+line+' repeats an approved source path.');
    if(from===to)throw Error('Approved pairs line '+line+' points back to its own source.');
    seen.add(from);
    const explicit=groups.get(from)||[],root=groups.get(from.slice(prefix.length))||[];
    const pos=rows=>rows.map(x=>x.line).join(', ');
    let message;
    if(explicit.length>1&&new Set(explicit.map(x=>x.to)).size>1){
      counts.conflict++;message='conflicting explicit targets on planned lines '+pos(explicit)+'.';
    }else if(explicit.length>1){
      counts.repeated++;message='repeated explicit rows on planned lines '+pos(explicit)+(explicit[0].to===to?' (target agrees).':' (target also differs).');
    }else if(explicit.length===1&&explicit[0].to===to){
      counts.matched++;message='explicit match on planned line '+explicit[0].line+'.';
    }else if(explicit.length===1){
      counts.different++;message='explicit target differs on planned line '+explicit[0].line+'.';
    }else if(root.length){
      counts.rootOnly++;message='root-path row only on planned '+(root.length===1?'line ':'lines ')+pos(root)+'; no explicit override.';
    }else{
      counts.missing++;message='no matching explicit or root-path row in this plan.';
    }
    return 'Approved line '+line+': '+message;
  });
  return 'Explicit matches: '+counts.matched+'. Target differs: '+counts.different+'. Root only: '+counts.rootOnly+
    '. Missing: '+counts.missing+'. Repeated: '+counts.repeated+'. Conflicts: '+counts.conflict+'.\n'+lines.join('\n')+
    '\nOnly explicit market overrides are compared. A root-path row can apply to configured subfolders; verify actual storefront behavior separately.';
}
globalThis.KitPack=[{
  id:'shopify-market-redirect-override-review',title:'Shopify market redirect override review',zh:'Shopify 市场子目录跳转覆盖核对',
  desc:'Compare approved locale-specific redirects with the planned from/to rows. Find explicit matches, conflicting rows and root-only entries before importing. This is a local file-plan check, not a live storefront check.',
  zhDesc:'导入前核对要求单独覆盖的市场子目录跳转，找出显式匹配、目标冲突和仅有根路径规则的记录。不访问或修改店铺。',
  evidence:[doc,'https://github.com/Weaverse/forward/pull/83'],
  fields:[f('prefixes','Actual market subfolders, comma-separated','/en-ca, /fr-ca, /fr-fr'),
    f('approved','Approved overrides (Shopify CSV or two pasted sheet columns)','/en-ca/pages/old\t/en-ca/pages/new\n/fr-ca/pages/old\t/fr-ca/pages/nouveau\n/fr-fr/pages/old\t/fr-fr/pages/nouveau','area'),
    f('planned','Planned rows (Shopify CSV or two pasted sheet columns)','/pages/old\t/pages/new\n/en-ca/pages/old\t/en-ca/pages/new\n/fr-fr/pages/old\t/fr-fr/pages/ancien\n/fr-fr/pages/old\t/fr-fr/pages/nouveau','area')],
  validateCsvFile(key,text){pairs(text,key==='approved'?'Approved pairs':'Planned pairs',key==='planned',true);},
  normalizeExample(key,value){
    try{
      if(key==='prefixes')return marketPrefixes(value).join(',');
      return pairs(value,'Input',true).map(({from,to})=>[from,to].join('\t')).join('\n');
    }catch{return value;}
  },
  run:compare,
  expected:'Explicit matches: 1. Target differs: 0. Root only: 1. Missing: 0. Repeated: 0. Conflicts: 1.\nApproved line 1: explicit match on planned line 2.\nApproved line 2: root-path row only on planned line 1; no explicit override.\nApproved line 3: conflicting explicit targets on planned lines 3, 4.\nOnly explicit market overrides are compared. A root-path row can apply to configured subfolders; verify actual storefront behavior separately.'
}];
})();
