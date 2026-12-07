(() => {
'use strict';
const id='shopify-variant-id-drift-review';
const pairHeader='variant_key\tvariant_id',refHeader='variant_id';
const fixture={
 before:pairHeader+'\n001\t101\n002\tgid://shopify/ProductVariant/102\n003\t103\n004\t104',
 after:pairHeader+'\n001\t201\n002\t102\n005\t103\n006\t206',
 refs:refHeader+'\n101\n102\ngid://shopify/ProductVariant/103\n104\n201\n999',
};
const labels={before:'Before',after:'After',refs:'References'};
const norm=raw=>String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').replace(/\n$/,'');
const variant=raw=>/^(?:gid:\/\/shopify\/ProductVariant\/)?([1-9][0-9]{0,19})$/.exec(raw)?.[1];
function parse(k,raw){
 const text=norm(raw),label=labels[k],refs=k==='refs',keys=new Map(),ids=new Map(),rows=[];
 if(text.length>160000)throw Error(label+': limit input to 160,000 characters.');
 if(refs&&!text)return {rows};
 const lines=text.split('\n');
 if(lines[0]!==(refs?refHeader:pairHeader)||lines.length>1001||(k==='before'&&lines.length<2))
  throw Error(label+': use the exact header and at most 1,000 rows; Before needs at least one mapping.');
 for(let i=1;i<lines.length;i++){
  const parts=lines[i].split('\t'),n=i+1,key=refs?'':parts[0],value=variant(parts[refs?0:1]),prefix=label+' line '+n+': ';
  if(parts.length!==(refs?1:2)||!value||(!refs&&(!key||key.length>512||key.trim()!==key||/[\x00-\x1f\x7f]/.test(key))))
   throw Error(prefix+'use '+(refs?'':'an exact stable key and ')+'a numeric Shopify variant ID or ProductVariant GID.');
  if(!refs&&(keys.has(key)||ids.has(value)))throw Error(prefix+'duplicate stable key or variant ID; resolve ambiguity before comparing.');
  const row={n,key,value};rows.push(row);
  if(!refs){keys.set(key,row);ids.set(value,row);}
 }
 return {rows,keys,ids};
}
function run(input){
 const before=parse('before',input.before),after=parse('after',input.after),refs=parse('refs',input.refs),issues=[];
 let unchanged=0,changed=0,missing=0,added=0,refAligned=0,refReview=0,refOutside=0;
 for(const old of before.rows){
  const next=after.keys.get(old.key),prevId=after.ids.get(old.value);
  if(!next){missing++;issues.push('Before line '+old.n+': KEY_NOT_SEEN'+(prevId?' (old ID appears at after line '+prevId.n+' under a different key)':'')+'.');}
  else if(next.value!==old.value){changed++;issues.push('Before line '+old.n+' / after line '+next.n+': ID_CHANGED'+(prevId?' (old ID appears at after line '+prevId.n+' under a different key)':'')+'.');}
  else unchanged++;
 }
 for(const row of after.rows)if(!before.keys.has(row.key)){added++;issues.push('After line '+row.n+': KEY_NOT_IN_BEFORE.');}
 for(const r of refs.rows){
  const prior=before.ids.get(r.value),now=after.ids.get(r.value),p='Reference line '+r.n;
  if(!prior){refOutside++;issues.push(p+': ID_NOT_IN_BEFORE'+(now?' (present in after snapshot)':'')+'.');}
  else if(!now){refReview++;issues.push(p+': OLD_ID_NOT_SEEN_AFTER (before line '+prior.n+').');}
  else if(now.key!==prior.key){refReview++;issues.push(p+': ID_NOW_UNDER_DIFFERENT_KEY (before line '+prior.n+' / after line '+now.n+').');}
  else refAligned++;
 }
 return [`Stable keys: unchanged ID ${unchanged}; changed ID ${changed}; not seen after ${missing}; new to after snapshot ${added}.`,
  `References: checked ${refs.rows.length}; same key ${refAligned}; review old ID ${refReview}; outside before snapshot ${refOutside}.`,
  ...issues,'Snapshot evidence only: compare the same store and scope. Missing IDs may reflect export filters or timing. No links or integrations were opened or changed.'].join('\n');
}
globalThis.KitPack=[{
 id,title:'Shopify variant IDs before vs after import',zh:'Shopify 导入前后变体 ID 变更核对',
 desc:'Use a stable key to compare Shopify variant IDs before and after an import. Flag old IDs in saved dependency lists without fetching store data.',
 zhDesc:'按独立稳定键核对 Shopify 导入前后的变体 ID，并从已保存的引用清单找仍在用的旧 ID；不访问店铺。',
 evidence:['https://help.shopify.com/en/manual/products/import-export/using-csv','https://github.com/Coldboltage/productsbolt-worker/issues/27'],
 fields:[['before','Before import: stable key and Shopify variant ID',fixture.before,'area'],
 ['after','After import: stable key and Shopify variant ID',fixture.after,'area'],['refs','Optional referenced variant IDs',fixture.refs,'area']],
 validateTsvFile:parse,
 isFictionalRun:input=>Object.entries(fixture).some(([k,v])=>norm(input[k])===v),
 run,
 expected:'Stable keys: unchanged ID 1; changed ID 1; not seen after 2; new to after snapshot 2.\nReferences: checked 6; same key 1; review old ID 3; outside before snapshot 2.\nBefore line 2 / after line 2: ID_CHANGED.\nBefore line 4: KEY_NOT_SEEN (old ID appears at after line 4 under a different key).\nBefore line 5: KEY_NOT_SEEN.\nAfter line 4: KEY_NOT_IN_BEFORE.\nAfter line 5: KEY_NOT_IN_BEFORE.\nReference line 2: OLD_ID_NOT_SEEN_AFTER (before line 2).\nReference line 4: ID_NOW_UNDER_DIFFERENT_KEY (before line 4 / after line 4).\nReference line 5: OLD_ID_NOT_SEEN_AFTER (before line 5).\nReference line 6: ID_NOT_IN_BEFORE (present in after snapshot).\nReference line 7: ID_NOT_IN_BEFORE.\nSnapshot evidence only: compare the same store and scope. Missing IDs may reflect export filters or timing. No links or integrations were opened or changed.',
}];
})();
