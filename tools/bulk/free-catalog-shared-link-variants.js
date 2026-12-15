(() => {
'use strict';
const id='catalog-shared-product-url-variant-review';
const header='product_url\tvariant_key';
const demo=header+'\nhttps://example.invalid/p/mug\t001\nhttps://example.invalid/p/mug\t1\nhttps://example.invalid/p/shirt\tblue\nhttps://example.invalid/p/shirt\tblue\nhttps://example.invalid/p/shirt\t\nhttps://example.invalid/p/bag?variant=7\t\nhttps://example.invalid/p/bag?variant=8\t';
const choices={
 queryKeys:{source:header+'\nhttps://example.invalid/mug?variant=7\t001\nhttps://example.invalid/mug?variant=8\t1'},
 fragmentKeys:{source:header+'\nhttps://example.invalid/mug#blue\tblue\nhttps://example.invalid/mug#red\tred'},
 pathKeys:{source:header+'\nhttps://example.invalid/mug/blue\tblue\nhttps://example.invalid/mug/red\tred'}
};
const normalize=raw=>String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').replace(/\n$/,'');
function parse(raw){
 const text=normalize(raw);
 if(text.length>160000)throw Error('Use at most 160,000 characters.');
 const lines=text.split('\n'),urls=new Map();
 if(lines[0]!==header||lines.length<2||lines.length>1001)throw Error('Use product_url and variant_key separated by a tab, followed by 1–1,000 rows.');
 for(let i=1;i<lines.length;i++){
  const row=i+1,columns=lines[i].split('\t'),[link,key]=columns;
  let url;
  try{url=new URL(link);}catch{}
  if(columns.length!==2||!url||!/^https?:\/\//i.test(link)||!url.hostname||url.username||url.password||link.includes('\\')||/\s|[\x00-\x1f\x7f]/.test(link))
   throw Error('Line '+row+': use a full HTTP(S) URL without whitespace, backslashes or credentials, followed by a tab.');
  if(key!==key.trim()||key.length>512||/[\x00-\x1f\x7f]/.test(key))throw Error('Line '+row+': use an exact variant key or leave it blank.');
  if(!urls.has(link))urls.set(link,[]);
  urls.get(link).push({key,row});
 }
 return urls;
}
function audit({source}){
 const groups=parse(source),findings=[];
 let repeated=0,complete=0,ambiguous=0,repeatedKey=0;
 for(const entries of groups.values()){
  if(entries.length===1)continue;
  repeated++;
  const positions=[],keys=new Map();
  for(const {key,row} of entries){
   if(!key){positions.push(row);continue;}
   if(!keys.has(key))keys.set(key,[]);
   keys.get(key).push(row);
  }
  const start=entries[0].row;
  const conflicts=[...keys.values()].filter(group=>group.length>1);
  if(!positions.length&&!conflicts.length){complete++;findings.push([start,'DISTINCT_SUPPLIED_KEYS',entries.map(r=>r.row)]);}
  if(positions.length){ambiguous++;findings.push([start,'NO_VARIANT_KEY',positions]);}
  for(const rows of conflicts){repeatedKey++;findings.push([start,'REPEATED_VARIANT_KEY',rows]);}
 }
 // Simulate a lossy import key separately; never change exact grouping or CSV codes.
 const bases=new Map(),collisions=[];
 for(const [link,entries] of groups){
  const base=link.split(/[?#]/,1)[0];
  if(!bases.has(base))bases.set(base,[]);
  bases.get(base).push(entries);
 }
 for(const sets of bases.values()){
  if(sets.length<2)continue;
  const rows=sets.flat().sort((a,b)=>a.row-b.row);
  const keys=new Set(rows.map(r=>r.key).filter(Boolean));
  collisions.push({links:sets.length,keys:keys.size,lines:rows.map(r=>r.row)});
 }
 return {size:groups.size,repeated,complete,ambiguous,repeatedKey,findings,collisions};
}
function run(input){
 const {size,repeated,complete,ambiguous,repeatedKey,findings,collisions}=audit(input);
 return [`Exact URLs: ${size}; repeated URL groups: ${repeated}; groups with all keys distinct: ${complete}; groups with keys missing: ${ambiguous}; repeated key groups: ${repeatedKey}.`,
  ...findings.map(([start,code,rows])=>'URL group starting on line '+start+': '+code+' at lines '+rows.join(', ')+'.'),
  'URL groups that collapse after dropping queries and fragments: '+collisions.length+'.',
  ...collisions.slice(0,25).map(({links,keys,lines})=>'Lines '+lines.slice(0,20).join(', ')+(lines.length>20?' (first 20)':'')+': '+links+' exact URLs, '+keys+' distinct nonblank keys.'),
  ...(collisions.length>25?['First 25 base groups shown.']:[]),
  'A shared URL or repeated key is not proof of duplication. Confirm the supplied variant keys and capture scope before merging any rows. No pages were fetched.'].join('\n');
}
globalThis.KitPack=[{
 id,title:'Product capture: shared URLs and variant keys',zh:'商品采集：同链接变体键核对',
 desc:'Separate distinct variant keys, missing keys and repeated keys within exact product URL groups. Review before deduplicating a captured catalog.',
 zhDesc:'在完全相同的商品链接内区分不同变体键、空键和重复键，避免按链接贸然去重。',
 evidence:['https://github.com/Mr04Nazmul/Halal-japan/issues/66','https://shopify.dev/docs/storefronts/themes/product-merchandising/variants'],
 fields:[['source','Captured product URLs and independent variant keys',demo,'area']],
 validateTsvFile(_key,raw){parse(raw);},
 holdFailedFileInputs:true,failedFileLabels:{source:'product URL worksheet'},
 quickDemos:choices,
 isFictionalRun:({source})=>normalize(source)===demo||Object.values(choices).some(x=>normalize(source)===x.source),
 run,
 reviewCsv(input){
  const rows=audit(input).findings.flatMap(([start,code,lines])=>lines.map(line=>[start,line,code]));
  rows.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  return ['url_group_start_line,source_line,finding_code',...rows.map(row=>row.join(','))].join('\r\n')+'\r\n';
 },
 expected:'Exact URLs: 4; repeated URL groups: 2; groups with all keys distinct: 1; groups with keys missing: 1; repeated key groups: 1.\nURL group starting on line 2: DISTINCT_SUPPLIED_KEYS at lines 2, 3.\nURL group starting on line 4: NO_VARIANT_KEY at lines 6.\nURL group starting on line 4: REPEATED_VARIANT_KEY at lines 4, 5.\nURL groups that collapse after dropping queries and fragments: 1.\nLines 7, 8: 2 exact URLs, 0 distinct nonblank keys.\nA shared URL or repeated key is not proof of duplication. Confirm the supplied variant keys and capture scope before merging any rows. No pages were fetched.',
}];
})();
