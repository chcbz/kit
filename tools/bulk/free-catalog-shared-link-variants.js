(() => {
'use strict';
const id='catalog-shared-product-url-variant-review';
const header='product_url\tvariant_key';
const demo=header+'\nhttps://example.invalid/p/mug\t001\nhttps://example.invalid/p/mug\t1\nhttps://example.invalid/p/shirt\tblue\nhttps://example.invalid/p/shirt\tblue\nhttps://example.invalid/p/shirt\t\nhttps://example.invalid/p/bag?variant=7\t\nhttps://example.invalid/p/bag?variant=8\t';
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
function run({source}){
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
  if(!positions.length&&!conflicts.length){complete++;findings.push('URL group starting on line '+start+': DISTINCT_SUPPLIED_KEYS at lines '+entries.map(r=>r.row).join(', ')+'.');}
  if(positions.length){ambiguous++;findings.push('URL group starting on line '+start+': NO_VARIANT_KEY at lines '+positions.join(', ')+'.');}
  for(const rows of conflicts){repeatedKey++;findings.push('URL group starting on line '+start+': REPEATED_VARIANT_KEY at lines '+rows.join(', ')+'.');}
 }
 return [`Exact URLs: ${groups.size}; repeated URL groups: ${repeated}; groups with all keys distinct: ${complete}; groups with keys missing: ${ambiguous}; repeated key groups: ${repeatedKey}.`,
  ...findings,'A shared URL or repeated key is not proof of duplication. Confirm the supplied variant keys and capture scope before merging any rows. No pages were fetched.'].join('\n');
}
globalThis.KitPack=[{
 id,title:'Product capture: shared URLs and variant keys',zh:'商品采集：同链接变体键核对',
 desc:'Separate distinct variant keys, missing keys and repeated keys within exact product URL groups. Review before deduplicating a captured catalog.',
 zhDesc:'在完全相同的商品链接内区分不同变体键、空键和重复键，避免按链接贸然去重。',
 evidence:['https://github.com/Mr04Nazmul/Halal-japan/issues/66','https://shopify.dev/docs/storefronts/themes/product-merchandising/variants'],
 fields:[['source','Captured product URLs and independent variant keys',demo,'area']],
 validateTsvFile(_key,raw){parse(raw);},
 isFictionalRun:({source})=>normalize(source)===demo,
 run,
 expected:'Exact URLs: 4; repeated URL groups: 2; groups with all keys distinct: 1; groups with keys missing: 1; repeated key groups: 1.\nURL group starting on line 2: DISTINCT_SUPPLIED_KEYS at lines 2, 3.\nURL group starting on line 4: NO_VARIANT_KEY at lines 6.\nURL group starting on line 4: REPEATED_VARIANT_KEY at lines 4, 5.\nA shared URL or repeated key is not proof of duplication. Confirm the supplied variant keys and capture scope before merging any rows. No pages were fetched.',
}];
})();
