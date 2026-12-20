/* Commerce handoff tools: standalone, offline, no mutable cross-tool state. */
(()=>{
'use strict';
const fail=m=>{throw new Error(m)}, ok=(v,m)=>{if(!v)fail(m)}, string=v=>String(v??'').trim();
function n(v,label='Value'){const s=string(v);ok(/^\d+(?:\.\d+)?$/.test(s),label+' must be a non-negative decimal.');const a=Number(s);ok(Number.isFinite(a)&&a<=1e9,label+' exceeds the 1 billion input limit.');return a}
function pos(v,label){const a=n(v,label);ok(a>0,label+' must be positive.');return a}
function count(v,label,min=0){const s=string(v),a=n(s,label);ok(/^\d+(?:\.0+)?$/.test(s)&&a>=min,label+' must be a whole number ≥ '+min+'.');return a}
function money(v,label){ok(/^\d+(?:\.\d{1,2})?$/.test(string(v)),label+' must use at most two decimal places.');return Math.round(n(v,label)*100)}
const cash=a=>(a/100).toFixed(2), fmt=a=>Number(a.toFixed(4)).toString();
function csvRecords(raw,verbatim=false,positions=false,headerOnly=false){
 const s=String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');ok(s.length&&s.length<=180000,'Paste a CSV under 180,000 characters.');
 let rows=[],r=[],v='',quoted=false,closed=false,line=1,start=1;
 const cell=()=>{r.push(verbatim?v:v.trim());v='';closed=false};const row=()=>{cell();if(r.some(x=>x.trim())||r.length>1)rows.push(positions?{cells:r,line:start}:r);r=[]};
 for(let i=0;i<s.length;i++){const c=s[i];if(quoted){if(c==='"'){if(s[i+1]==='"'){v+='"';i++}else {quoted=false;closed=true}}else {v+=c;if(c==='\n')line++}continue}
 if(c===',')cell();else if(c==='\n'){row();start=++line}else if(c==='"'){ok(!closed&&!v,'Unexpected quote in CSV.');quoted=true}else{ok(!closed,'Unexpected text after a quoted CSV field.');v+=c}}
 ok(!quoted,'Unclosed CSV quote.');row();ok(rows.length>=(headerOnly?1:2)&&rows.length<=2001,headerOnly?'Provide a header and up to 2,000 data rows.':'Provide a header and 1–2,000 data rows.');return rows
}
function table(raw,header,identityColumns=0){
 const rows=csvRecords(raw,identityColumns>0),hdr=header.split(',');ok(rows.shift().map(s=>s.trim()).join('\u0000')===hdr.join('\u0000'),'Expected exact header: '+header);
 return rows.map((a,i)=>{ok(a.length===hdr.length,'Column count mismatch at data row '+(i+1));return identityColumns?a.map((v,j)=>j<identityColumns?v:v.trim()):a})
}
function lines(s){const l=String(s??'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);ok(l.length>0&&l.length<=2000&&String(s).length<=180000,'Paste 1–2,000 lines (180,000 characters max).');return l}
const req=(s,label)=>{ok(string(s),label+' is missing.');return string(s)}, field=(k,l,v,t='number')=>[k,l,v,t];
function singleLineId(value,label,index){
 const at=label+' at data row '+(index+1);
 req(value,at);
 ok(!/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(value),at+' must be on one line and contain no control characters.');
}
function unpaddedId(value,label,index){
 singleLineId(value,label,index);
 ok(value===value.trim(),label+' at data row '+(index+1)+' has leading or trailing whitespace. Verify the original identifier before editing it.');
}
function distinctRow(seen,key,index,kind){
 const earlier=seen.get(key);
 ok(earlier===undefined,'Duplicate '+kind+' at data rows '+earlier+' and '+(index+1)+'. Resolve the overlap before calculating.');
 seen.set(key,index+1);
}
function add(m,k,v){m.set(k,(m.get(k)||0)+v)}
function list(m,fn){return [...m].map(fn).join('\n')}
function date(s){ok(/^\d{4}-\d\d-\d\d$/.test(s),'Use YYYY-MM-DD dates.');const d=Date.parse(s+'T00:00:00Z');ok(Number.isFinite(d)&&new Date(d).toISOString().slice(0,10)===s,'Invalid calendar date: '+s);return d}
function url(s){let u;try{u=new URL(s)}catch{fail('Invalid absolute URL: '+s)}ok(/^https?:$/.test(u.protocol)&&!u.username&&!u.password,'Only absolute HTTP(S) URLs without credentials are supported.');return u}
const pack=[];
function tool(id,title,zh,desc,zhDesc,fields,run,expected){pack.push({id,title,zh,desc,zhDesc,fields,run,expected})}
function csv(id,title,zh,desc,zhDesc,header,sample,fn,expected,more=[],identityColumns=0){tool(id,title,zh,desc+(desc.includes('Max 300')?' Exact CSV header.':' Exact CSV header; up to 2,000 rows.'),zhDesc+(desc.includes('Max 300')?' 表头须与示例一致。':' 表头须与示例一致，最多 2,000 行。'),[field('csv','CSV: '+header,header+'\n'+sample,'area'),...more],v=>fn(table(v.csv,header,identityColumns),v),expected);pack.at(-1).inputCsvHeader=header}
// Shopify's official SKU guide distinguishes exact matches from case-only differences:
// https://help.shopify.com/en/manual/products/details/sku (verified 2026-12-03).
// Current product CSV: https://help.shopify.com/en/manual/products/import-export/using-csv
// Extra image rows may contain a handle and image URL only; never fill SKU down or infer a variant.
tool('sku-case-collision','SKU case-collision audit','SKU 大小写碰撞检查',
  'Paste a one-column sku list or a product CSV with SKU or Variant SKU. Blank SKU records are skipped, never filled from the previous product. Repeats are row observations, not proof of duplicate products. ASCII case variants matter only for case-insensitive systems. Outer spaces are trimmed; leading zeros are kept. Max 2,000 data rows / 160,000 characters.',
  '支持单列 sku 或含 SKU、Variant SKU 之一的商品 CSV。空 SKU 行跳过，不沿用上一行。重复是记录层面的，不代表同一商品；仅英文字母大小写不同的编码须按对接系统规则判断。去首尾空白、保留前导零。最多 2,000 行、16 万字符。',
  [field('csv','Product CSV or one-column sku list','Handle,Variant SKU,Image Src\nmug,Mug-Blue,front.jpg\nmug,,side.jpg\nmug-blue,MUG-BLUE,\nmug-copy,Mug-Blue,','area')],input=>skuCollision(input).text,
  'Repeated: "Mug-Blue" (data records 1, 4; source lines 2, 5)\nCase variants: "Mug-Blue" [records 1, 4; lines 2, 5] / "MUG-BLUE" [records 3; lines 4]\nBlank SKU data rows skipped: 1');
pack.at(-1).reviewCsv=input=>['data_record,source_start_line,issue',...skuCollision(input).findings.map(x=>x.join(','))].join('\r\n')+'\r\n';
const skuCaseHandoff={
  skuCaseConflict:{csv:'SKU\nLAMP-07\nlamp-07'},
  skuCaseDistinct:{csv:'SKU\nLAMP-07\nlamp-08'}
};
Object.assign(pack.at(-1),{
  quickDemos:skuCaseHandoff,
  validateCsvFile(_field,csv){skuCollision({csv});},
  isFictionalRun({csv}){
    const sample=String(csv??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,'');
    return Object.values(skuCaseHandoff).some(demo=>demo.csv===sample);
  }
});
function skuCollision({csv:input}){
    ok(String(input??'').length<=160000,'Limit the product CSV to 160,000 characters.');
    const rows=csvRecords(input,false,true),hdr=rows.shift().cells,groups=new Map;
    const indexes=hdr.flatMap((h,i)=>['sku','SKU','Variant SKU'].includes(h)?[i]:[]);
    ok(indexes.length===1,'Expected one SKU header (SKU or Variant SKU; sku for a one-column list).');
    const idx=indexes[0];ok(hdr.length===1||hdr[idx]!=='sku','Use header SKU or Variant SKU for a multi-column product CSV.');
    let skipped=0;
    rows.forEach(({cells:r,line},i)=>{
      ok(r.length===hdr.length,'Column count mismatch at data record '+(i+1)+' (source line '+line+').');const s=r[idx];if(!s){skipped++;return}
      const k=req(s,'SKU').replace(/[a-z]/g,c=>c.toUpperCase());
      if(!groups.has(k))groups.set(k,new Map);
      const spellings=groups.get(k);
      if(!spellings.has(s))spellings.set(s,[]);
      spellings.get(s).push([i+1,line]);
    });
    const out=[],findings=[],values=(ids,i)=>ids.map(x=>x[i]).join(', ');
    for(const spellings of groups.values()){
      for(const [s,ids] of spellings)if(ids.length>1){
       out.push('Repeated: '+JSON.stringify(s)+' (data records '+values(ids,0)+'; source lines '+values(ids,1)+')');
       for(const id of ids)findings.push([...id,'repeated_sku']);
      }
      if(spellings.size>1){
       out.push('Case variants: '+[...spellings].map(([s,ids])=>JSON.stringify(s)+' [records '+values(ids,0)+'; lines '+values(ids,1)+']').join(' / '));
       for(const ids of spellings.values())for(const id of ids)findings.push([...id,'ascii_case_variant']);
      }
    }
    if(!out.length)out.push(groups.size?'No repeated codes or ASCII case variants.':'No nonblank SKU values to compare.');
    if(skipped)out.push('Blank SKU data rows skipped: '+skipped);
    return {text:out.join('\n'),findings:findings.sort((a,b)=>a[0]-b[0])};
}
csv('variant-option-collisions','Variant option tuple audit','商品规格组合查重','Find distinct SKUs assigned the same product, color and size (case-insensitive fields, exact SKU).','规格字段忽略大小写；找出同一商品、颜色、尺码下的不同 SKU，SKU 按原文区分。','product,color,size,sku','tee,black,M,T1\ntee,Black,m,T2\ntee,red,M,T3',rows=>{
 const groups=new Map,assignments=new Map;
 rows.forEach(([product,color,size,sku],i)=>{
  const tuple=[product,color,size].map(x=>x.trim());
  unpaddedId(sku,'SKU',i);
  tuple.forEach((value,j)=>singleLineId(value,['Product','Color','Size'][j],i));
  const key=JSON.stringify(tuple.map(x=>x.toLowerCase()));
  if(!assignments.has(sku))assignments.set(sku,new Map());
  const options=assignments.get(sku);
  if(!options.has(key))options.set(key,[]);
  options.get(key).push(i+1);
  if(!groups.has(key))groups.set(key,{tuple,skus:new Map});
  const {skus}=groups.get(key);
  if(!skus.has(sku))skus.set(sku,[]);
  skus.get(sku).push(i+1);
 });
 const conflicts=[...groups.values()].filter(({skus})=>skus.size>1).map(({tuple,skus})=>
  'Product '+JSON.stringify(tuple[0])+' · Color '+JSON.stringify(tuple[1])+' · Size '+JSON.stringify(tuple[2])+
  ': '+[...skus].map(([sku,indices])=>JSON.stringify(sku)+' [data '+(indices.length===1?'row ':'rows ')+indices.join(', ')+']').join('; ')
 );
 for(const options of assignments.values()){
  if(options.size<2)continue;
  conflicts.push('One exact SKU spans '+options.size+' combinations. Data row groups: '+
   [...options.values()].map(indices=>'['+indices.join(', ')+']').join(' vs ')+'. Check whether reuse is intentional.');
 }
 return conflicts.join('\n')||'No conflicting variant assignments.';
},'Product "tee" · Color "black" · Size "M": "T1" [data row 1]; "T2" [data row 2]',[],4);
const tupleCases={
 reusedSku:{csv:'product,color,size,sku\ntee,red,M,001\ntee,red,L,001\ntee,RED,m,001'},
 distinctSku:{csv:'product,color,size,sku\ntee,red,M,001\ntee,red,L,1'},
 bothWays:{csv:'product,color,size,sku\ntee,red,M,001\ntee,red,M,002\ntee,red,L,001'}
};
pack.at(-1).quickDemos=tupleCases;
pack.at(-1).isFictionalRun=({csv})=>Object.values(tupleCases).some(x=>x.csv===String(csv).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd());
csv('catalog-price-direction','Sale price consistency check','促销价关系检查','Flag a current price that is not below its supplied comparison price; blank comparison prices are skipped.','检查现价是否低于已填写的划线价，忽略无划线价的条目。','sku,price,compare_at','BAG,18,25\nCAP,12,12\nPIN,4,',rows=>{
 const out=[];let compared=0;
 for(const [i,[sku,price,comparison]] of rows.entries()){
  singleLineId(sku,'SKU',i);
  const a=money(price,'Price at data row '+(i+1));
  if(!comparison)continue;
  compared++;
  if(money(comparison,'Comparison price at data row '+(i+1))<=a)
    out.push('Data row '+(i+1)+' · '+sku+': comparison price is not higher');
 }
 const summary='Compared '+compared+' of '+rows.length+' rows; blank comparison prices skipped: '+(rows.length-compared)+'.';
 if(!compared)return summary+'\nNo rows compared: all comparison prices are blank.';
 return [summary,...(out.length?out:['No price inversions in the compared rows.'])].join('\n');
},'Compared 2 of 3 rows; blank comparison prices skipped: 1.\nData row 2 · CAP: comparison price is not higher');
csv('catalog-gtin-check','Retail barcode check digits','零售条码校验位检查','Check the length and checksum of GTIN-8, 12, 13 or 14 in a catalog export. This does not verify assignment or ownership.','检查商品导出表中 GTIN 的位数与校验位，不核实号码分配或归属。','sku,gtin','P1,4006381333931\nP2,4006381333932',rows=>{
 const results=rows.map(([s,g],i)=>{
  const sku=req(s,'SKU at data row '+(i+1));
  const label='Data row '+(i+1)+' · '+JSON.stringify(sku)+': ';
  if(/^[+-]?\d+(?:[.,]\d+)?[eE][+-]?\d+$/.test(g)||/^\d+[.,]\d+$/.test(g))return label+'looks like a spreadsheet number; re-export the original GTIN as text without rounding or lost leading zeros';
  if(!/^(?:\d{8}|\d{12,14})$/.test(g))return label+'enter 8, 12, 13 or 14 digits; keep leading zeros';
  let sum=0;
  for(let i=g.length-2,w=3;i>=0;i--,w=4-w)sum+=(+g[i])*w;
  const digit=(10-sum%10)%10;
  return label+(+g.slice(-1)===digit?'checksum matches':'last digit '+g.slice(-1)+'; expected '+digit);
 });
 return ['Checksum only; GTIN assignment and ownership not checked.',...results].join('\n');
},'Checksum only; GTIN assignment and ownership not checked.\nData row 1 · "P1": checksum matches\nData row 2 · "P2": last digit 2; expected 1');
pack.at(-1).validateCsvFile=(_key,value)=>table(value,'sku,gtin');
pack.at(-1).discardPriorOnFile=true;
pack.at(-1).holdFailedFileInputs=true;
pack.at(-1).failedFileLabels={csv:'catalog CSV'};

const gtinSource='SKU,GTIN\nDEMO-001,01234565\nDEMO-002,4006381333931\nDEMO-003,084878490002\nDEMO-004,';
const gtinExport='Variant SKU,Variant Barcode\nDEMO-002,\nDEMO-001,1234565\nDEMO-004,\nDEMO-003,84878490002.0';
const gtinRepaired='Variant SKU,Variant Barcode\nDEMO-002,4006381333931\nDEMO-001,01234565\nDEMO-004,\nDEMO-003,084878490002';
const gtinNoColumn='SKU,Title\nDEMO-001,Demo one\nDEMO-002,Demo two\nDEMO-003,Demo three\nDEMO-004,Demo four';
const stockSyncSource='SKU,GTIN\nW-17,036000291452\nW-18,4006381333931';
const stockSyncControl='Barcode,Variant SKU\n4006381333931,W-18\n036000291452,W-17';
const stockSyncChanged=stockSyncControl.replace('036000291452,W-17','36000291452,W-17');
const caseSource='sku,gtin\nA-1,00123456',caseExport='SKU,Barcode\na-1,00123456';
const caseControl=caseExport.replace('a-1','A-1');
const gtinNorm=value=>String(value??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,'');
const gtinSharingSample='sku,gtin\nSample-A,036000291452\nSample-B,00036000291452\nSample-Case,10036000291459\nSample-Blank,\nSample-Invalid,3600029145';
const gtinSharingControl=gtinSharingSample.replace('Sample-B,00036000291452','Sample-B,4006381333931').replace('\nSample-Blank,\nSample-Invalid,3600029145','');
const gtinBarcodeDemos={
  upcEanDifferentSku:{csv:'sku,gtin\nDEMO-A,012345678905\nDEMO-B,0012345678905'},
  upcEanSameSku:{csv:'sku,gtin\nDEMO-A,012345678905\nDEMO-A,0012345678905'}
};
const gtinBarcodeSignatures=new Set(Object.values(gtinBarcodeDemos).map(d=>JSON.stringify(csvRecords(d.csv,true))));
const gtinSharingCodes={blank_sku:'blank SKU; row not compared',blank_gtin:'blank GTIN; row not compared',
  unsupported_gtin:'unsupported digit count or non-digit GTIN text',zero_placeholder:'all-zero placeholder; not compared',
  bad_check_digit:'check digit does not match',shared_after_padding:'different valid GTIN spellings share one comparison key across SKUs',
  shared_exact:'the same valid GTIN text appears under different SKUs'};
function gtinSharingAudit(csv){
  ok(String(csv??'').length<=160000,'Limit the inventory CSV to 160,000 characters.');
  const rows=csvRecords(csv,true,true);
  const header=rows.shift().cells.map(x=>x.trim());
  ok(header.length===2&&header.join(',')==='sku,gtin','Use exactly the header sku,gtin in that order.');
  const byGtin=new Map(),findings=[];
  let usable=0,groups=0;
  for(const {cells,line} of rows){
    ok(cells.length===2,'Column count mismatch at source line '+line+'.');
    const [sku,gtin]=cells;
    let error='';
    if(!sku.trim())error='blank_sku';
    else if(!gtin.trim())error='blank_gtin';
    else if(!/^(?:[0-9]{8}|[0-9]{12,14})$/.test(gtin))error='unsupported_gtin';
    else if(/^0+$/.test(gtin))error='zero_placeholder';
    else{
      let sum=0;
      for(let i=gtin.length-2,w=3;i>=0;i--,w=4-w)sum+=Number(gtin[i])*w;
      if((10-sum%10)%10!==Number(gtin.at(-1)))error='bad_check_digit';
    }
    if(error){findings.push(['',line,error]);continue;}
    ok(!/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(sku),'SKU must be a single line at source line '+line+'.');
    const key=gtin.padStart(14,'0');
    if(!byGtin.has(key))byGtin.set(key,[]);
    byGtin.get(key).push({sku,line,gtin});usable++;
  }
  for(const items of byGtin.values()){
    if(new Set(items.map(r=>r.sku)).size<2)continue;
    groups++;
    const code=new Set(items.map(r=>r.gtin)).size>1?'shared_after_padding':'shared_exact';
    for(const {line} of items)findings.push([groups,line,code]);
  }
  findings.sort((a,b)=>a[1]-b[1]);
  return {rows:rows.length,usable,groups,findings};
}
tool('catalog-gtin-normalized-sharing-review','Catalog GTIN sharing after zero-padding','商品 GTIN 补零后跨 SKU 共用核对',
  'Find valid retail GTINs that share a 14-digit comparison key across distinct SKUs in one catalog CSV. Invalid values are never repaired. No ownership check or merge recommendation.',
  '本地找出一个商品 CSV 中补齐至 14 位后由不同 SKU 共用的有效 GTIN；不修复无效值、不查询归属、不建议合并。',
  [field('csv','Catalog CSV: sku,gtin',gtinSharingSample,'area')],({csv})=>{
    const {rows,usable,groups,findings}=gtinSharingAudit(csv);
    return ['Data rows: '+rows+'; accepted GTIN rows: '+usable+'; shared groups across SKUs: '+groups+'.',
      ...findings.slice(0,80).map(([group,line,code])=>'Line '+line+(group?' (group '+group+')':'')+': '+gtinSharingCodes[code]+'.'),
      ...(findings.length>80?['First 80 shown; CSV includes every finding.']:[]),
      'Comparison only. Shared identifiers can be intentional; confirm catalog scope, assignment and packaging separately.'
    ].join('\n');
  },'Data rows: 5; accepted GTIN rows: 3; shared groups across SKUs: 1.\nLine 2 (group 1): different valid GTIN spellings share one comparison key across SKUs.\nLine 3 (group 1): different valid GTIN spellings share one comparison key across SKUs.\nLine 5: blank GTIN; row not compared.\nLine 6: unsupported digit count or non-digit GTIN text.\nComparison only. Shared identifiers can be intentional; confirm catalog scope, assignment and packaging separately.');
Object.assign(pack.at(-1),{
  evidence:['https://ref.gs1.org/standards/genspecs/','https://github.com/OlyForge3D/PrintFarmer/issues/1724','https://github.com/nickysemenza/cubby/issues/2562','https://github.com/OxyHQ/Mercaria/issues/296'],
  cleanFixture:gtinSharingControl,
  quickDemos:gtinBarcodeDemos,
  validateCsvFile(_key,value){gtinSharingAudit(value);},
  isFictionalRun({csv}){
    const raw=gtinNorm(csv);
    if([gtinSharingSample,gtinSharingControl].includes(raw))return true;
    try{return gtinBarcodeSignatures.has(JSON.stringify(csvRecords(raw,true)));}catch{return false;}
  },
  reviewCsv({csv}){return 'shared_group,source_line,issue_code\r\n'+gtinSharingAudit(csv).findings.map(r=>r.join(',')+'\r\n').join('');}
});
function gtinSnapshot(input,side){
  ok(String(input??'').length<=160000,side+': limit the CSV to 160,000 characters.');
  const rows=csvRecords(input,true,true),{cells:headers,line}=rows.shift();
  const find=labels=>headers.flatMap((cell,i)=>labels.includes(cell.trim())?[i]:[]);
  const sku=find(['sku','SKU','Variant SKU']),gtin=find(['gtin','GTIN','Barcode','Variant Barcode']);
  ok(sku.length===1,side+': expected exactly one SKU, sku or Variant SKU header.');
  ok(gtin.length<=1&&(side==='exported'||gtin.length===1),side+': expected '+(side==='source'?'exactly one':'at most one')+' GTIN, gtin, Barcode or Variant Barcode header.');
  const bySku=new Map(),blank=[];
  for(const {cells,line} of rows){
    ok(cells.length===headers.length,side+': column count mismatch at line '+line+'.');
    const key=cells[sku[0]],value=gtin.length?cells[gtin[0]]:'';
    if(!key.trim()){blank.push(line);continue;}
    ok(!/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(key)&&key===key.trim(),
      side+': invalid SKU whitespace or control characters at line '+line+'. Verify the original SKU without trimming or guessing.');
    if(!bySku.has(key))bySku.set(key,[]);
    bySku.get(key).push({line,value});
  }
  return {line,hasGtin:gtin.length===1,bySku,blank};
}
const gtinIssues={export_column_missing:'export has no recognized barcode column',source_row_missing:'SKU is present only in the export',export_row_missing:'source SKU has no export row',source_sku_blank:'source SKU is blank; row not paired',export_sku_blank:'export SKU is blank; row not paired',source_sku_repeated:'source SKU repeats; group not compared',export_sku_repeated:'export SKU repeats; group not compared',export_value_blank:'nonempty source barcode exported as blank',export_number_text:'changed export uses decimal or exponent notation',leading_zero_loss:'export equals source after removal of leading zeros',unexpected_export_value:'empty source barcode has a nonempty export value',barcode_text_changed:'barcode text differs'};
function gtinExportAudit({source,exported}){
  const a=gtinSnapshot(source,'source'),b=gtinSnapshot(exported,'exported'),issues=[];
  const put=(l,r,code)=>issues.push([l,r,code]);
  let compared=0;
  if(!b.hasGtin)put(0,b.line,'export_column_missing');
  a.blank.forEach(l=>put(l,0,'source_sku_blank'));
  b.blank.forEach(r=>put(0,r,'export_sku_blank'));
  for(const key of new Set([...a.bySku.keys(),...b.bySku.keys()])){
    const as=a.bySku.get(key)||[],bs=b.bySku.get(key)||[];
    if(as.length>1||bs.length>1){
      if(as.length>1)for(const x of as)put(x.line,bs.length===1?bs[0].line:0,'source_sku_repeated');
      if(bs.length>1)for(const y of bs)put(as.length===1?as[0].line:0,y.line,'export_sku_repeated');
      continue;
    }
    const [x]=as,[y]=bs;
    if(!x){put(0,y.line,'source_row_missing');continue;}
    if(!y){put(x.line,0,'export_row_missing');continue;}
    if(!b.hasGtin)continue;
    compared++;
    if(x.value===y.value)continue;
    const code=!y.value?'export_value_blank':!x.value?'unexpected_export_value':
      /^[+-]?\d+(?:\.\d+)?[eE][+-]?\d+$|^[+-]?\d+\.\d+$/.test(y.value)?'export_number_text':
      /^0+\d+$/.test(x.value)&&/^[0-9]+$/.test(y.value)&&x.value.replace(/^0+(?=\d)/,'')===y.value?'leading_zero_loss':'barcode_text_changed';
    put(x.line,y.line,code);
  }
  return {compared,issues:issues.sort((a,b)=>(a[0]||Infinity)-(b[0]||Infinity)||a[1]-b[1])};
}
tool('catalog-gtin-export-preservation-review','Catalog GTIN preservation across CSV export','商品 GTIN 导出保真核对',
  'Compare original and exported catalog CSVs by exact SKU. Find a missing barcode column, blank values, lost leading zeros and numeric notation without repairing the data. No upload, spreadsheet import or barcode ownership lookup.',
  '按精确 SKU 比较源表与导出 CSV：区分条码列缺失、值清空、前导零丢失和数值记法。不改文件、不上传、不查询号码归属。',
  [field('source','Original catalog CSV',gtinSource,'area'),field('exported','Exported catalog CSV',gtinExport,'area')],input=>{
    const {compared,issues}=gtinExportAudit(input);
    return ['Exact SKU pairs with both barcode columns: '+compared+'.','Findings: '+issues.length+'.',
      ...issues.slice(0,80).map(([l,r,code])=>'Source line '+(l||'—')+', export line '+(r||'—')+': '+gtinIssues[code]+'.'),
      ...(issues.length>80?['First 80 shown. Download the CSV for all positions.']:[]),
      'Exact barcode text comparison only; differences may be intentional. No checksum, assignment, ownership or feed approval is verified.'].join('\n');
  },'Exact SKU pairs with both barcode columns: 4.\nFindings: 3.\nSource line 2, export line 3: export equals source after removal of leading zeros.\nSource line 3, export line 2: nonempty source barcode exported as blank.\nSource line 4, export line 5: changed export uses decimal or exponent notation.\nExact barcode text comparison only; differences may be intentional. No checksum, assignment, ownership or feed approval is verified.');
Object.assign(pack.at(-1),{
  evidence:['https://github.com/MahoCommerce/maho/issues/2038','https://github.com/storytold/gridcraft/issues/1808','https://github.com/openotas/catalog-relay/discussions/1'],
  repairedExport:gtinRepaired,missingColumnExport:gtinNoColumn,
  quickDemos:{
    skuCaseShift:{source:caseSource,exported:caseExport},
    skuCaseSame:{source:caseSource,exported:caseControl},
    stockSyncControl:{source:stockSyncSource,exported:stockSyncControl},
    stockSyncChanged:{source:stockSyncSource,exported:stockSyncChanged}
  },
  demoReplacePrompt:'Replace both CSV inputs with the fictional barcode sample?',
  holdFailedFileInputs:true,discardPriorOnFile:true,failedFileLabels:{source:'original catalog CSV',exported:'exported catalog CSV'},
  clearExamplePeersOnCsv:true,preserveEditedExamplePeers:true,preserveImportedExamplePeers:true,
  examplePeerNotice:'The untouched fictional CSV was cleared. Supply its real counterpart before comparing.',
  validateCsvFile:(key,value)=>gtinSnapshot(value,key),
  isFictionalField(key,value){return (key==='source'?[gtinSource,stockSyncSource,caseSource]:[caseExport,caseControl,gtinExport,gtinRepaired,gtinNoColumn,stockSyncControl,stockSyncChanged]).includes(gtinNorm(value));},
  clearExamplePeersWhen(key,value){return !this.isFictionalField(key,value);},
  isFictionalRun({source,exported}){return this.isFictionalField('source',source)&&this.isFictionalField('exported',exported);},
  reviewCsv(input){return ['source_line,export_line,issue_code',...gtinExportAudit(input).issues.map(([l,r,c])=>[l||'',r||'',c].join(','))].join('\r\n')+'\r\n';}
});
function imageAltFindings(rows){
 const out=[];
 rows.forEach(([sku,file,decorative,alt],i)=>{
  singleLineId(sku,'SKU',i);singleLineId(file,'Filename',i);
  ok(['yes','no'].includes(decorative),'Decorative at data row '+(i+1)+' must be yes or no.');
  if(decorative==='no'&&!alt)out.push({sku,file,row:i+1});
 });
 return out;
}
function imageAltReport(rows){
 const seen=new Set(),repeated=new Set();
 // Count all placements, including ones that already have text.
 const key=(sku,file)=>JSON.stringify([sku,file]);
 for(const [sku,file] of rows){
  const id=key(sku,file);
  if(seen.has(id))repeated.add(id);
  seen.add(id);
 }
 return imageAltFindings(rows).map(({sku,file,row})=>sku+': '+file+
  (repeated.has(key(sku,file))?' (data row '+row+')':'')).join('\n');
}
csv('image-alt-backlog','Product image alt-text backlog','商品配图替代文本清单','List images marked non-decorative that are missing alt text in your export. Does not decide which images are decorative or test live pages.','找出导出表中已标记非装饰但缺少替代文本的商品图；不判断图片是否装饰，不检查线上页面。','sku,file,decorative,alt','K1,front.jpg,no,\nK1,divider.svg,yes,\nK2,side.jpg,no,Side view',rows=>imageAltReport(rows)||'No missing product-image alt text in rows marked non-decorative. Not an accessibility verdict.','K1: front.jpg');
const altPair='sku,file,decorative,alt\nP7,diagram.png,no,\nP7,diagram.png,no,';
pack.at(-1).quickDemos={bothPlacements:{csv:altPair},onePlacement:{csv:altPair+'Sizing diagram for P7'}};
pack.at(-1).isFictionalRun=({csv})=>Object.values(pack.find(t=>t.id==='image-alt-backlog').quickDemos)
 .some(d=>d.csv===String(csv).replace(/\r\n?/g,'\n').trim());
pack.at(-1).reviewCsv=({csv:raw})=>reviewTable([
 ['data_row','sku','file','proposed_alt_text','review_notes'],
 ...imageAltFindings(table(raw,'sku,file,decorative,alt')).map(r=>[r.row,r.sku,r.file,'',''])
]);
csv('catalog-category-remap','Category remap coverage','商品分类映射覆盖检查','Identify source categories without a destination or with conflicting destinations.','核查旧分类是否尚无新分类，或被分配给多个目标。','source_category,new_category','Outdoor,Camping\nHome,\nKitchen,Cookware\nKitchen,Utensils',rows=>{const m=new Map;for(const [s,d] of rows){req(s,'Source category');if(!m.has(s))m.set(s,new Set);if(d)m.get(s).add(d)}return [...m].filter(([,a])=>a.size!==1).map(([s,a])=>s+': '+(a.size?'conflict ('+[...a].join(' | ')+')':'unmapped')).join('\n')||'All categories have one destination.'},'Home: unmapped\nKitchen: conflict (Cookware | Utensils)');
pack.at(-1).akeneoExample={
 flagged:'source_category,new_category\nmaster,store_root\ntvs_projectors,televisions\ntvs_projectors,televisions\ntvs_projectors,video_equipment\ndemo_audio,',
 resolved:'source_category,new_category\nmaster,store_root\ntvs_projectors,televisions\ntvs_projectors,televisions\ndemo_audio,audio'
};
const availabilityHeader='sku,on_hand,reserved,safety';
function availabilityScope({pool,cutoff}){
 const p=string(pool),c=string(cutoff);
 if(!p&&!c)return null;
 ok(p&&c,'Enter both the stock pool and snapshot cutoff, or leave both blank.');
 ok(p.length<=120&&!/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(p),'Use a single stock pool label of up to 120 characters.');
 ok(/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\dZ$/.test(c),'Use a UTC snapshot cutoff such as 2026-12-04T06:00Z.');
 date(c.slice(0,10));
 return {pool:p,cutoff:c};
}
function availabilityRows(rows){
 const seen=new Map();
 return rows.map(([sku,h,r,b],i)=>{
  singleLineId(sku,'SKU',i);distinctRow(seen,sku,i,'SKU');
  const onHand=count(h,'On hand'),reserved=count(r,'Reserved'),safety=count(b,'Safety');
  return {sku,onHand,reserved,safety,net:onHand-reserved-safety};
 });
}
csv('inventory-available-units','Available-to-promise units','可售库存核算','Calculate on-hand less reserved and safety stock, reporting shortages rather than hiding them. Optionally label the stock pool and UTC cutoff on the handoff.','在同一库存池内按 SKU 从实存扣除预留与安全库存，保留负缺口；可记录本次库存池与 UTC 快照时点。',availabilityHeader,'TOTE,26,8,3\nLAMP,3,4,1',(rows,values)=>{
 const scope=availabilityScope(values);
 return [...(scope?['Stock pool: '+scope.pool,'Snapshot cutoff (UTC): '+scope.cutoff]:[]),...availabilityRows(rows).map(({sku,net})=>sku+': '+(net<0?'short '+(-net):'available '+net))].join('\n');
},'TOTE: available 15\nLAMP: short 2',[
 field('pool','Stock pool label (optional)','','text'),
 field('cutoff','Snapshot cutoff in UTC (optional, e.g. 2026-12-04T06:00Z)','','text')
]);
pack.at(-1).availabilityReview=values=>({
 scope:availabilityScope(values),rows:availabilityRows(table(values.csv,availabilityHeader))
});
pack.at(-1).exampleIgnoreFields=['pool','cutoff'];
function kitCapacity(rows){
 const seen=new Set();
 const parts=rows.map(([name,a,b],i)=>{
  req(name,'Component');ok(!seen.has(name),'Duplicate component: '+name);seen.add(name);
  const available=count(a,'Available'),per=count(b,'Per kit',1);
  return {row:i+1,name,available,per,limit:Math.floor(available/per)};
 });
 const kits=Math.min(...parts.map(p=>p.limit));
 const short=parts.filter(p=>p.limit===kits).map(p=>{
  const left=p.available-kits*p.per;
  return {...p,left,needed:p.per-left};
 });
 return {kits,short};
}
csv('bundle-build-capacity','Bundle assembly ceiling','套装可组装数量','Compute the number of identical kits possible from distinct component rows and identify bottlenecks.','从不重复的零件库存与每套用量算出最大套数及瓶颈。','component,available,per_kit','Soap,21,2\nPouch,8,1',rows=>{
 const {kits,short}=kitCapacity(rows);
 return 'Complete kits: '+kits+'\nLimiting: '+short.map(p=>p.name).join(', ')+
  '\nNext kit: '+short.map(p=>'add '+p.needed+' at row '+p.row).join('; ');
},'Complete kits: 8\nLimiting: Pouch\nNext kit: add 1 at row 2');
pack.at(-1).reviewCsv=function({csv}){
 const {short}=kitCapacity(table(csv,this.inputCsvHeader));
 return ['data_row,units_left,units_to_add',...short.map(p=>[p.row,p.left,p.needed].join(','))].join('\r\n')+'\r\n';
};
function stockCount(raw,label){
 const units=n(raw,label);
 ok(/^\d+(?:\.0+)?$/.test(string(raw)),label+' must be a whole number ≥ 0.');
 return units;
}
const stockVarianceHeader='bin,sku,system,counted';
function stockVarianceRows(rows){
 const findings=[],seen=new Map(),totals=new Map();
 rows.forEach(([bin,sku,q,c],i)=>{
  unpaddedId(bin,'Bin',i);unpaddedId(sku,'SKU',i);
  distinctRow(seen,JSON.stringify([bin,sku]),i,'bin/SKU');
  const row=i+1,at=' at data row '+row;
  ok(c!=='','Counted quantity'+at+' is blank. Enter 0 only for a confirmed zero count.');
  const system=stockCount(q,'System'+at),counted=stockCount(c,'Counted'+at),diff=counted-system;
  if(diff){findings.push({bin,sku,system,counted,diff,row});add(totals,sku,diff);}
 });
 return {findings,totals};
}
csv('stock-count-variance','Cycle count variance sheet','盘点差异清单','Compare counted with system units, one row per bin and SKU, and omit exact matches.','按库位和 SKU 对比实盘与系统库存，每个组合一行，只列差异。',stockVarianceHeader,'A1,CUP,10,8\nB1,CUP,4,4\nC1,PEN,5,6',rows=>{
 const {findings,totals}=stockVarianceRows(rows);
 const out=findings.map(({bin:b,sku:s,diff:v})=>{
  const label=(b+' / '+s).split(' / ').length===2?b+' / '+s:'Bin '+JSON.stringify(b)+' · SKU '+JSON.stringify(s);
  return label+': '+(v>0?'+':'')+v;
 });
 const zero=[...totals].filter(([,net])=>net===0);
 if(zero.length)out.push('', 'Zero net across entered bins; still recheck bin differences (not proof of transfer):', ...zero.map(([sku])=>JSON.stringify(sku)));
 return out.join('\n')||'No count variances.';
},'A1 / CUP: -2\nC1 / PEN: +1',[],2);
function pairedCsvDemos(t,demos){
 t.quickDemos=demos;
 t.isFictionalRun=({csv})=>Object.values(demos).some(x=>x.csv===String(csv).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd());
}
const stockCase=sku=>({csv:stockVarianceHeader+'\nA1,CUP,2,1\nB1,'+sku+',1,2'});
pairedCsvDemos(pack.at(-1),{differentCase:stockCase('cup'),sameCase:stockCase('CUP')});
pack.at(-1).stockVarianceReview=({csv:raw})=>stockVarianceRows(table(raw,stockVarianceHeader,2));
function pickWaveLine([order,bin,sku,qty],i){
  unpaddedId(order,'Order',i);unpaddedId(bin,'Bin',i);unpaddedId(sku,'SKU',i);
  const label='Qty at data row '+(i+1);
  ok(/^\d+(?:\.0+)?$/.test(qty),label+' must be a positive whole number.');
  return {order,bin,sku,units:count(qty,label,1),source:i+1};
}
function pickWaveRows(rows){
 const groups=new Map();
 rows.forEach((cells,i)=>{
  const {bin,sku,units}=pickWaveLine(cells,i),key=JSON.stringify([bin,sku]);
  const row=groups.get(key)||{bin,sku,units:0,sourceLines:0};
  row.units+=units;row.sourceLines++;groups.set(key,row);
 });
 return [...groups.values()];
}
csv('pick-wave-totals','Pick-wave consolidation','拣货波次汇总','Aggregate order-line units by bin and SKU for one pick wave; every row is a line.','按库位、SKU 合并一批订单行的待拣件数。','order,bin,sku,qty','A10,R2,PEN,3\nA11,R2,PEN,2\nA11,R1,MUG,1',rows=>pickWaveRows(rows).map(({bin,sku,units})=>{
 const label=[bin,sku].some(id=>id.includes('/'))?'Bin '+JSON.stringify(bin)+', SKU '+JSON.stringify(sku):bin+' / '+sku;
 return label+': '+units;
}).join('\n'),'R2 / PEN: 5\nR1 / MUG: 1',[],3);
const pickWaveInput=raw=>table(raw,'order,bin,sku,qty',3);
pack.at(-1).normalizeExample=(_key,raw)=>JSON.stringify(pickWaveInput(raw).map((cells,i)=>{
 const {order,bin,sku,units}=pickWaveLine(cells,i);
 return [order,bin,sku,units];
}));
pack.at(-1).reviewCsv=({csv:raw})=>reviewTable([
 ['bin','sku','units_to_pick','source_line_count','picked_qty','notes'],
 ...pickWaveRows(pickWaveInput(raw)).map(r=>[r.bin,r.sku,r.units,r.sourceLines,'',''])
]);
pack.at(-1).replenishmentBins=({csv:raw})=>[...new Set(pickWaveRows(pickWaveInput(raw)).map(r=>r.bin))];
pack.at(-1).replenishmentCsv=({csv:raw},bin)=>{
 const selected=pickWaveRows(pickWaveInput(raw)).filter(r=>r.bin===bin);
 ok(selected.length,'Choose one bin from the checked wave.');
 ok(selected.every(r=>r.units<=1000000000),'One SKU exceeds the replenishment checker’s 1 billion unit limit. Split the work into separate waves.');
 ok(selected.every(r=>!spreadsheetFormulaStart(r.sku)),'A SKU starts like a spreadsheet formula. Use your original SKU in the replenishment tool instead; this download would have to alter it.');
 return reviewTable([['sku','pick_stock','target','reserve'],...selected.map(r=>[r.sku,'',r.units,''])]);
};
function repeatedPickLines(raw){
 const groups=new Map(),rows=pickWaveInput(raw).map((cells,i)=>{
  const row=pickWaveLine(cells,i),key=JSON.stringify([row.order,row.bin,row.sku,row.units]);
  let group=groups.get(key);
  if(!group){group={first:row.source,count:0};groups.set(key,group);}
  group.count++;
  return {row,group};
 });
 return rows.filter(({group})=>group.count>1);
}
pack.at(-1).repeatLineCount=({csv:raw})=>repeatedPickLines(raw).length;
pack.at(-1).repeatLineCsv=({csv:raw})=>reviewTable([
 ['data_row','first_matching_row','bin','sku','units_on_line','matching_row_count','review_notes'],
 ...repeatedPickLines(raw).map(({row,group})=>[row.source,group.first,row.bin,row.sku,row.units,group.count,''])
]);
csv('order-shipment-balance','Open shipment balance','订单发货结余','Compare ordered and shipped units per order-line snapshot, including over-shipments.','按订单行快照核算未发数量及超发。','order,line,ordered,shipped','A,01,5,2\nA,02,2,3\nB,01,1,1',rows=>{
 const seen=new Map();
 return rows.map(([o,l,q,s],i)=>{
  singleLineId(o,'Order',i);singleLineId(l,'Line',i);distinctRow(seen,JSON.stringify([o,l]),i,'order line');
  const d=count(q,'Ordered')-count(s,'Shipped');
  const id=o.includes('/')||l.includes('/')?'Order '+JSON.stringify(o)+', line '+JSON.stringify(l):o+'/'+l;
  return id+': '+(d>0?'open '+d:d<0?'over-shipped '+(-d):'complete');
 }).join('\n');
},'A/01: open 3\nA/02: over-shipped 1\nB/01: complete');
const podHeaders={orders:'order,line,ordered,shipped,due',receipts:'order,line,receipt,received,received_on'};
const podOrders=podHeaders.orders+'\nDEMO-POD,01,12,12,2027-01-08\nDEMO-POD,02,10,10,2027-01-08\nDEMO-POD,03,60,60,2027-01-08\nDEMO-POD,04,20,20,2027-01-08';
const podReceipts=podHeaders.receipts+'\nDEMO-POD,01,R1,6,2027-01-08\nDEMO-POD,01,R2,6,2027-01-10\nDEMO-POD,02,R3,8,2027-01-07\nDEMO-POD,04,R4,20,2027-01-08';
const podControl=podHeaders.receipts+'\nDEMO-POD,01,R1,12,2027-01-08\nDEMO-POD,02,R2,10,2027-01-08\nDEMO-POD,03,R3,60,2027-01-08\nDEMO-POD,04,R4,20,2027-01-08';
pack.at(-1).dispatchExample={csv:'order,line,ordered,shipped\nDEMO-POD,01,12,12\nDEMO-POD,02,10,10\nDEMO-POD,03,60,60\nDEMO-POD,04,20,20'};
function podRows(value,kind){
 const rows=csvRecords(value,true,true,kind==='receipts'),header=podHeaders[kind],head=rows.shift(),seen=new Map();
 ok(head.cells.join(',')===header&&head.cells.length===5,kind+': expected exact header '+header+'.');
 return rows.map(({cells,line})=>{
  const at=kind+' line '+line,check=(id,label)=>ok(id.trim()&&id.trim()===id&&!/[\x00-\x1f\x7f-\x9f\u2028\u2029]/u.test(id),at+': use a nonempty, single-line '+label+' without outer spaces.');
  ok(cells.length===5,at+': expected exactly five columns.');
  const [order,item,a,b,c]=cells;
  check(order,'order ID');check(item,'line ID');
  const key=JSON.stringify([order,item]),quantity=(v,label,min)=>count(v,at+' '+label,min);
  let result,distinct=key;
  if(kind==='receipts'){
   check(a,'receipt event ID');distinct=JSON.stringify([order,item,a]);
   result={key,line,received:quantity(b,'received quantity',1),date:c};
  }else result={key,line,ordered:quantity(a,'ordered quantity',1),shipped:quantity(b,'shipped quantity',0),date:c};
  try{date(result.date);}catch{fail(at+': use a valid calendar date YYYY-MM-DD.');}
  ok(!seen.has(distinct),at+': duplicates '+kind+' line '+seen.get(distinct)+'. Resolve repeated facts before comparing.');
  seen.set(distinct,line);return result;
 });
}
const podLabels={receipt_without_order_line:'receipt has no matching order line',receipt_evidence_missing:'no matching receipt evidence',received_short:'recorded accepted quantity is short',
 full_only_after_due:'full accepted quantity is evidenced only after the due date',received_excess:'recorded accepted quantity exceeds the order',
 received_exceeds_shipped:'recorded accepted quantity exceeds the dispatch snapshot'};
function podAudit({orders,receipts}){
 const demands=podRows(orders,'orders'),facts=podRows(receipts,'receipts');
 const lines=new Map(demands.map(row=>[row.key,{...row,total:0,onTime:0,byDue:[],afterDue:[]}])),issues=[];
 let dispatched=0,confirmed=0,unknown=0;
 for(const fact of facts){
  const row=lines.get(fact.key);
  if(!row){issues.push([0,fact.line,'receipt_without_order_line']);continue;}
  row.total+=fact.received;
  if(fact.date<=row.date){row.onTime+=fact.received;row.byDue.push(fact.line);}
  else row.afterDue.push(fact.line);
 }
 for(const row of lines.values()){
  if(row.shipped===row.ordered)dispatched++;
  const put=code=>issues.push([row.line,0,code]);
  if(!row.total){unknown++;put('receipt_evidence_missing');continue;}
  if(row.total<row.ordered)put('received_short');
  if(row.total>row.ordered)put('received_excess');
  if(row.total>row.shipped)put('received_exceeds_shipped');
  if(row.total===row.ordered&&row.total<=row.shipped){
   if(row.onTime===row.ordered)confirmed++;
   else put('full_only_after_due');
  }
 }
 issues.sort((a,b)=>(a[0]||Infinity)-(b[0]||Infinity)||a[1]-b[1]);
 return {lines:demands.length,dispatched,confirmed,unknown,issues,receiptPositions:new Map(Array.from(lines.values(),row=>[row.line,row]))};
}
function podPositionText(lines){
 return lines.length ? lines.slice(0,5).join(', ')+(lines.length>5?' (+'+(lines.length-5)+' more)':'') : 'none';
}
const podNorm=value=>String(value??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,'');
tool('order-receipt-evidence-due-date-review','Order line receipt evidence by promised date','订单行按期签收证据核对',
 'Compare order lines and matched accepted receipt events. Distinguish complete dispatch, full receipt by the promised date, late or short receipt, and missing evidence. No carrier, customer or warehouse connection.',
 '比对订单行与已验收签收事件，区分已完整发货、按承诺日足量签收、迟到或少收，以及缺少证据。不连接承运商、客户或仓库。',
 [field('orders','Order-line dispatch and due-date CSV',podOrders,'area'),field('receipts','Accepted receipt-event CSV',podReceipts,'area')],input=>{
  const {lines,dispatched,confirmed,unknown,issues,receiptPositions}=podAudit(input),shown=new Set();
  return ['Order lines: '+lines+'; dispatch exactly filled: '+dispatched+'; on-time in-full receipt evidence: '+confirmed+'; no receipt evidence: '+unknown+'.',
   'Findings: '+issues.length+'.',...issues.slice(0,80).flatMap(([o,r,k])=>{
    const label=(o?'Order line '+o:'Receipt line '+r)+': '+podLabels[k]+'.',row=receiptPositions.get(o);
    if(!row?.total||shown.has(o))return [label];
    shown.add(o);
    return [label,'  Matched receipt CSV lines — by due date: '+podPositionText(row.byDue)+'; after due date: '+podPositionText(row.afterDue)+'.'];
   }),
   ...(issues.length>80?['First 80 shown. Download the CSV for all positions.']:[]),
   'Line-level readback only. Missing evidence is not a failed delivery, and these counts are not an OTIF rate.'].join('\n');
 },'Order lines: 4; dispatch exactly filled: 4; on-time in-full receipt evidence: 1; no receipt evidence: 1.\nFindings: 3.\nOrder line 2: full accepted quantity is evidenced only after the due date.\n  Matched receipt CSV lines — by due date: 2; after due date: 3.\nOrder line 3: recorded accepted quantity is short.\n  Matched receipt CSV lines — by due date: 4; after due date: none.\nOrder line 4: no matching receipt evidence.\nLine-level readback only. Missing evidence is not a failed delivery, and these counts are not an OTIF rate.');
Object.assign(pack.at(-1),{
 evidence:['https://github.com/maerskinua/loqmetra-datasets/discussions/1#discussioncomment-20170355','https://github.com/erp4us-org/erp4us/issues/124'],
 receiptEvidenceControl:{orders:podOrders,receipts:podControl},
 holdFailedFileInputs:true,discardPriorOnFile:true,failedFileLabels:{orders:'order-line CSV',receipts:'receipt-event CSV'},
 clearExamplePeersOnCsv:true,preserveEditedExamplePeers:true,preserveImportedExamplePeers:true,
 examplePeerNotice:'The untouched fictional companion table was cleared. Supply the matching real CSV.',
 validateCsvFile:(key,value)=>podRows(value,key),
 isFictionalField(key,value){return (key==='orders'?[podOrders]:[podReceipts,podControl]).includes(podNorm(value));},
 clearExamplePeersWhen(key,value){return !this.isFictionalField(key,value);},
 isFictionalRun({orders,receipts}){return this.isFictionalField('orders',orders)&&this.isFictionalField('receipts',receipts);},
 reviewCsv(input){return ['order_csv_line,receipt_csv_line,issue_code',...podAudit(input).issues.map(([o,r,k])=>[o||'',r||'',k].join(','))].join('\r\n')+'\r\n';}
});
function returnedStock(rows){
 const totals=new Map([['restock',0],['repair',0],['discard',0]]);
 const seen=new Map(), repeats=[];
 rows.forEach(([sku,action,raw],i)=>{
  req(sku,'SKU');
  ok(totals.has(action),'Use restock, repair or discard.');
  const units=count(raw,'Units',1);
  add(totals,action,units);
  const key=JSON.stringify([sku,action,units]);
  if(seen.has(key))repeats.push([seen.get(key),i+1]);
  else seen.set(key,i+1);
 });
 const summary=list(totals,([k,v])=>k+': '+v);
 const text=repeats.length?[summary,'Possible repeated rows: '+repeats.length+'. All units still counted.',
  ...repeats.slice(0,25).map(([a,b])=>'Data row '+b+' matches data row '+a+'.'),
  ...(repeats.length>25?['Download the CSV for all row pairs.']:[]),
  'Confirm against inspection records before removing anything.'].join('\n'):summary;
 return {text,repeats};
}
csv('returns-disposition','Returned stock disposition','退货库存去向汇总','Total inspected returns by disposition; accepts restock, repair or discard, no refund decisions.','按可入库、维修、报废三种处置汇总已检退货。','sku,disposition,units','S1,restock,3\nS2,repair,1\nS1,restock,2',rows=>returnedStock(rows).text,'restock: 5\nrepair: 1\ndiscard: 0',[],1);
const returnOnce='sku,disposition,units\nA1,repair,2';
const returnTwice=returnOnce+'\nA1,repair,2';
Object.assign(pack.at(-1),{
 quickDemos:{returnTwice:{csv:returnTwice},returnOnce:{csv:returnOnce}},
 isFictionalRun({csv}){return [this.fields[0][2],returnOnce,returnTwice].includes(gtinNorm(csv));},
 reviewCsv({csv}){
  const {repeats}=returnedStock(table(csv,this.inputCsvHeader,1));
  return ['first_data_row,repeated_data_row',...repeats.map(row=>row.join(','))].join('\r\n')+'\r\n';
 }
});
const receivingHeader='line,ordered,good,damaged';
function receivingQuantity(raw,label,row){
 const at=label+' at data row '+row;
 const quantity=n(raw,at);
 ok(/^\d+(?:\.0+)?$/.test(raw),at+' must be a whole number.');
 return quantity;
}
function receivingRows(rows){
 const seen=new Map();
 return rows.map(([line,oq,gq,dq],i)=>{
  const row=i+1;
  unpaddedId(line,'Purchase-order line ID',i);
  distinctRow(seen,line,i,'purchase-order line');
  const ordered=receivingQuantity(oq,'Ordered',row),good=receivingQuantity(gq,'Good',row),damaged=receivingQuantity(dq,'Damaged',row);
  const received=good+damaged,missing=Math.max(0,ordered-received),extra=Math.max(0,received-ordered);
  return {i:i+1,line,ordered,good,damaged,received,missing,extra};
 });
}
const receivingException=r=>r.missing||r.extra||r.damaged;
csv('purchase-order-receiving','Purchase order receiving exceptions','采购到货异常核对','Compare ordered units with received good and damaged quantities.','根据良品与破损到货数识别少到、超到及破损。',receivingHeader,'PO1-A,20,16,2\nPO1-B,8,8,0',rows=>
 receivingRows(rows).filter(receivingException).map(r=>r.line+': '+[r.missing&&'missing '+r.missing,r.extra&&'extra '+r.extra,r.damaged&&'damaged '+r.damaged].filter(Boolean).join('; ')).join('\n')
 ||'All lines received intact.','PO1-A: missing 2; damaged 2',[],1);
pack.at(-1).reviewCsv=({csv:raw})=>reviewTable([
 ['data_row','order_line','ordered','good','damaged','received_total','missing_vs_order','extra_vs_order','review_notes'],
 ...receivingRows(table(raw,receivingHeader,1)).filter(receivingException).map(r=>[r.i,r.line,r.ordered,r.good,r.damaged,r.received,r.missing,r.extra,''])
]);
pack.at(-1).reconciliationCsv=({csv:raw})=>reviewTable([
 ['data_row','order_line','ordered','good','damaged','received_total','missing_vs_order','extra_vs_order','snapshot_status','review_notes'],
 ...receivingRows(table(raw,receivingHeader,1)).map(r=>[r.i,r.line,r.ordered,r.good,r.damaged,r.received,r.missing,r.extra,receivingException(r)?'exception':'matched',''])
]);
function receivingGoodShortfalls(raw){
 return receivingRows(table(raw,receivingHeader,1)).filter(r=>r.good<r.ordered)
  .map(r=>({...r,goodShortfall:r.ordered-r.good}));
}
pack.at(-1).goodShortfallReview=({csv:raw})=>{
 const rows=receivingGoodShortfalls(raw);
 return {count:rows.length,physicallyShort:rows.filter(r=>r.missing>0).length,preview:rows.slice(0,10)};
};
pack.at(-1).goodShortfallCsv=({csv:raw})=>reviewTable([
 ['data_row','order_line','ordered','good','damaged','received_total','missing_vs_order','extra_vs_order','good_shortfall_vs_order','review_notes'],
 ...receivingGoodShortfalls(raw).map(r=>[r.i,r.line,r.ordered,r.good,r.damaged,r.received,r.missing,r.extra,r.goodShortfall,''])
]);
pack.at(-1).normalizeRawExample=(_key,raw)=>JSON.stringify(
 receivingRows(table(raw,receivingHeader,1)).map(r=>[r.line,r.ordered,r.good,r.damaged])
  .sort(([a],[b])=>a<b?-1:a>b?1:0)
);
const receivingTool=pack.at(-1);
receivingTool.quickDemos={overReceived:{csv:receivingHeader+'\nA,10,9,3\nB,10,10,2'}};
const overReceivedSample=receivingTool.normalizeRawExample('csv',receivingTool.quickDemos.overReceived.csv);
receivingTool.isFictionalRun=({csv})=>{
 try{return receivingTool.normalizeRawExample('csv',csv)===overReceivedSample;}
 catch{return false;}
};
const supplierCaseHeader='sku,needed,case_pack';
function supplierCaseRows(rows){
 return rows.map(([sku,a,b],i)=>{
  const row=i+1;
  unpaddedId(sku,'SKU',i);
  const needed=receivingQuantity(a,'Needed',row), packSize=receivingQuantity(b,'Case pack',row);
  ok(packSize>0,'Case pack at data row '+row+' must be at least one unit.');
  const cases=Math.ceil(needed/packSize), orderUnits=cases*packSize;
  return {row,sku,needed,packSize,cases,orderUnits,extra:orderUnits-needed};
 });
}
function supplierMixedPacks(input){
 const rows=supplierCaseRows(table(input,supplierCaseHeader,1)), packs=new Map();
 for(const {sku,packSize} of rows){
  if(!packs.has(sku))packs.set(sku,new Set());
  packs.get(sku).add(packSize);
 }
 return rows.filter(({sku})=>packs.get(sku).size>1);
}
function caseReview(rows){
 const requests=supplierCaseRows(rows),groups=new Map(),comparisons=[];
 for(const r of requests){
  if(!groups.has(r.sku))groups.set(r.sku,[]);
  groups.get(r.sku).push(r);
 }
 for(const group of groups.values()){
  const {packSize}=group[0];
  if(group.length<2||group.some(r=>r.packSize!==packSize))continue;
  const needed=group.reduce((total,r)=>total+r.needed,0);
  const separate=group.reduce((total,r)=>total+r.cases,0);
  const together=Math.ceil(needed/packSize);
  if(together===separate)continue;
  comparisons.push('Data rows '+group.map(r=>r.row).join(', ')+': '+separate+' cases separately vs '+together+
   (together===1?' case':' cases')+' together; extra units: '+(separate*packSize-needed)+' vs '+(together*packSize-needed)+'.');
 }
 const result=requests.map(r=>r.sku+': '+r.cases+(r.cases===1?' case; ':' cases; ')+r.extra+' extra units');
 if(comparisons.length)result.push('','What if these requests can share cases? Confirm supplier, destination and dates first. CSV rows remain separate.',...comparisons);
 return result.join('\n');
}
csv('supplier-case-order','Supplier case rounding','供应商整箱补货','Round each unit request up to whole supplier cases and show excess units.','将采购需求进位到供应商整箱，并列多余件数。',supplierCaseHeader,'MUG,25,12\nPIN,10,5',caseReview,'MUG: 3 cases; 11 extra units\nPIN: 2 cases; 0 extra units',[],1);
const caseExamples={splitRequests:{csv:supplierCaseHeader+'\nPEN,5,12\nPEN,7,12'},combinedRequest:{csv:supplierCaseHeader+'\nPEN,12,12'}};
pack.at(-1).quickDemos=caseExamples;
pack.at(-1).isFictionalRun=({csv})=>Object.values(caseExamples).some(x=>x.csv===String(csv).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd());
pack.at(-1).reviewCsv=({csv:raw},surplusOnly=false)=>reviewTable([
 ['data_row','sku','units_needed','units_per_case','cases_to_review','units_in_cases','extra_units','review_notes'],
 ...supplierCaseRows(table(raw,supplierCaseHeader,1)).filter(r=>!surplusOnly||r.extra>0)
   .map(r=>[r.row,r.sku,r.needed,r.packSize,r.cases,r.orderUnits,r.extra,''])
]);
pack.at(-1).mixedPackCount=({csv})=>new Set(supplierMixedPacks(csv).map(row=>row.sku)).size;
pack.at(-1).mixedPackCsv=({csv})=>reviewTable([
 ['data_row','sku','units_needed','units_per_case','review_notes'],
 ...supplierMixedPacks(csv).map(row=>[row.row,row.sku,row.needed,row.packSize,''])
]);
const moveHeader='sku,pick_stock,target,reserve';
function moveRows(rows){
 const seen=new Map();
 return rows.map(([sku,a,b,c],i)=>{
  unpaddedId(sku,'SKU',i);distinctRow(seen,sku,i,'SKU');
  const at=' at data row '+(i+1);
  const pick=stockCount(a,'Pick stock'+at),target=stockCount(b,'Target'+at),reserve=stockCount(c,'Eligible reserve'+at);
  const need=Math.max(0,target-pick),move=Math.min(need,reserve);
  return {row:i+1,sku,pick,target,reserve,need,move,shortage:need-move};
 });
}
csv('bin-replenishment-moves','Pick-face replenishment moves','拣货位补货建议','Plan transfers up to the target pick-face stock, limited by eligible reserve units. Use one pick face and one reserve quantity per SKU.','按目标拣货库存与可调拨后备库存计算缺口，每个 SKU 限一个拣货位和一份后备数量。',moveHeader,'CB-42,10,14,16\nCB-43,3,12,5\nCB-44,12,12,0\nCB-45,0,4,0',rows=>
 moveRows(rows).map(r=>r.sku+': move '+r.move+'; still short '+r.shortage).join('\n'),
 'CB-42: move 4; still short 0\nCB-43: move 5; still short 4\nCB-44: move 0; still short 0\nCB-45: move 0; still short 4',[],1);
pack.at(-1).reviewCsv=({csv:raw,pickBin=''})=>{
 ok(pickBin===''||(typeof pickBin==='string'&&pickBin.trim()&&pickBin.length<=120&&!/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(pickBin)),'Enter a pick bin on one line, up to 120 characters, or leave it blank.');
 ok(!spreadsheetFormulaStart(pickBin),'The pick bin starts like a spreadsheet formula. Leave it blank and enter it as text in the review sheet.');
 return reviewTable([
 ['data_row','sku','pick_before','target','eligible_reserve_before','proposed_move','pick_after_if_moved','eligible_reserve_after_if_moved','remaining_shortage','review_state','source_bin','pick_bin','approval_notes'],
 ...moveRows(table(raw,moveHeader,1)).filter(r=>r.need).map(r=>[r.row,r.sku,r.pick,r.target,r.reserve,r.move,r.pick+r.move,r.reserve-r.move,r.shortage,
  r.move?(r.shortage?'Review move and remaining shortage':'Review proposed move'):'Review shortage; no eligible move','',pickBin,''])
 ]);
};
const expiryHeader='lot,expires,units';
function expirySourceRows(rows,cutoff){
 return rows.map(([lot,expires,quantity],i)=>{
  try{
   req(lot,'Lot');ok(!/[\u0000-\u001f\u007f]/.test(lot),'Lot must not contain control characters.');
   return {row:i+1,lot,expires,units:count(quantity,'Units'),days:(date(expires)-cutoff)/86400000};
  }catch(error){fail('Data row '+(i+1)+': '+error.message);}
 });
}
function expiryRows(rows,{asof,days}){
 const cutoff=date(asof),horizon=count(days,'Horizon');
 return expirySourceRows(rows,cutoff).filter(r=>r.units>0&&r.days<=horizon).sort((a,b)=>a.days-b.days||a.row-b.row);
}
csv('lot-expiry-window','Lot expiry pull list','批次到期拣出清单','List stock expiring on or before an as-of date plus a whole-day horizon, including expired lots.','按基准日期和预警天数列出已过期及即将到期的有货批次。',expiryHeader,'B12,2026-05-12,4\nB09,2026-05-09,2\nB20,2026-05-20,9',(rows,v)=>
 expiryRows(rows,v).map(r=>r.lot+': '+r.units+' units; '+(r.days<0?'expired '+(-r.days)+'d ago':r.days===0?'expires today':'expires in '+r.days+'d')).join('\n')||'No lots due.',
 'B09: 2 units; expired 1d ago\nB12: 4 units; expires in 2d',[field('asof','As-of date (YYYY-MM-DD)','2026-05-10','text'),field('days','Days ahead','3')]);
pack.at(-1).reviewCsv=v=>reviewTable([
 ['data_row','lot','expiry_date','units','days_from_as_of','review_bucket','as_of_date','days_ahead','location_to_verify','review_notes'],
 ...expiryRows(table(v.csv,expiryHeader),v).map(r=>[r.row,r.lot,r.expires,r.units,r.days,r.days<0?'Past date':r.days===0?'Date is today':'Within window',v.asof,Number(v.days),'',''])
],true);
pack.at(-1).dateConflictReview=v=>{
 const cutoff=date(v.asof),horizon=count(v.days,'Horizon');
 const rows=expirySourceRows(table(v.csv,expiryHeader),cutoff).filter(r=>r.units>0);
 const dates=new Map();
 for(const {lot,expires} of rows){
  if(!dates.has(lot))dates.set(lot,new Set());
  dates.get(lot).add(expires);
 }
 const conflicts=new Set([...dates].filter(([,values])=>values.size>1).map(([lot])=>lot));
 return {count:conflicts.size,csv:reviewTable([
  ['data_row','lot','expiry_date','units','days_from_as_of','in_review_window','location_to_verify','review_notes'],
  ...rows.filter(r=>conflicts.has(r.lot)).map(r=>[r.row,r.lot,r.expires,r.units,r.days,r.days<=horizon?'Yes':'No','',''])
 ],true)};
};
tool('mailer-flat-fit','Flat mailer orientation check','平整件信封适配','Check a flat rigid item against usable inner dimensions in either orientation; ignores thickness.','判断平面硬片旋转前后能否放入信封内尺寸，不计算厚度。',[field('iw','Item width (mm)','210'),field('ih','Item height (mm)','148'),field('mw','Usable mailer width (mm)','160'),field('mh','Usable mailer height (mm)','220')],({iw,ih,mw,mh})=>{const [a,b,x,y]=[iw,ih,mw,mh].map(v=>pos(v,'Dimension'));const fit=(a,b)=>'fits; spare width '+fmt(x-a)+' mm, height '+fmt(y-b)+' mm';return a<=x&&b<=y?'As entered: '+fit(a,b):b<=x&&a<=y?'Rotated: '+fit(b,a):'Does not fit in either orientation.'},'Rotated: fits; spare width 12 mm, height 10 mm');
function cartonOrientations({item,box}){
 const dim=(s,label)=>{
  const a=String(s).split(/\s*[x×]\s*/i);
  ok(a.length===3,label+': enter three dimensions separated by x.');
  return a.map(v=>count(v,label+' dimension',1));
 };
 const inside=dim(box,'Carton'),piece=dim(item,'Item'),seen=new Set(),layouts=[];
 for(const indexes of [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]]){
  const oriented=indexes.map(i=>piece[i]),key=oriented.join(',');
  if(seen.has(key))continue;
  seen.add(key);
  const grid=inside.map((v,i)=>Math.floor(v/oriented[i]));
  const total=grid.reduce((p,v)=>p*BigInt(v),1n);
  ok(total<=BigInt(Number.MAX_SAFE_INTEGER),'Dimensions produce an unsupported capacity.');
  const spare=inside.map((v,i)=>v-grid[i]*oriented[i]);
  layouts.push({oriented,grid,spare,units:Number(total)});
 }
 layouts.sort((a,b)=>b.units-a.units);
 return {inside,layouts,best:layouts[0].units};
}
tool('carton-grid-pack','Uniform carton grid pack','单向网格装箱估算','Compare distinct axis-aligned item orientations, tied capacities and nominal spare space in the same carton. No mixed rows, padding, or load checks.','比较同一纸箱内的不同轴向、并列最大件数及各轴名义余量；不混排、不含缓冲、不检查承重。',
 [field('item','Item L × W × H in whole mm','100 x 75 x 50','text'),field('box','Internal carton L × W × H in whole mm','300 x 150 x 100','text')],
 values=>{
  const {inside,layouts,best}=cartonOrientations(values),axis=a=>a.join(' × ');
  return ['Best uniform grid capacity: '+best+' units.','Internal carton L × W × H: '+axis(inside)+' mm.',
   ...layouts.map(({oriented,grid,spare,units})=>axis(oriented)+' mm: '+(units
    ?axis(grid)+' = '+units+' units; nominal spare '+axis(spare)+' mm'+(units===best?' [best grid]':'')+'.'
    :'does not fit.'))].join('\n');
 },
 'Best uniform grid capacity: 12 units.\nInternal carton L × W × H: 300 × 150 × 100 mm.\n100 × 75 × 50 mm: 3 × 2 × 2 = 12 units; nominal spare 0 × 0 × 0 mm [best grid].\n75 × 50 × 100 mm: 4 × 3 × 1 = 12 units; nominal spare 0 × 0 × 0 mm [best grid].\n50 × 75 × 100 mm: 6 × 2 × 1 = 12 units; nominal spare 0 × 0 × 0 mm [best grid].\n100 × 50 × 75 mm: 3 × 3 × 1 = 9 units; nominal spare 0 × 0 × 25 mm.\n75 × 100 × 50 mm: 4 × 1 × 2 = 8 units; nominal spare 0 × 50 × 0 mm.\n50 × 100 × 75 mm: 6 × 1 × 1 = 6 units; nominal spare 0 × 50 × 25 mm.');
pack.at(-1).reviewCsv=values=>{
 const {inside,layouts,best}=cartonOrientations(values);
 return ['carton_l_mm,carton_w_mm,carton_h_mm,item_along_l_mm,item_along_w_mm,item_along_h_mm,count_l,count_w,count_h,units,spare_l_mm,spare_w_mm,spare_h_mm,status,approved_orientation_notes',
  ...layouts.map(({oriented,grid,units,spare})=>[...inside,...oriented,...grid,units,...(units?spare:['','','']),!units?'does_not_fit':units===best?'best_grid':'fits',''].join(','))].join('\r\n')+'\r\n';
};
pack.at(-1).normalizeExample=(_key,value)=>value.split(/\s*[x×]\s*/i).map(Number).join('x');
tool('parcel-billable-weight','Parcel chargeable-weight estimate','包裹计费重量估算','Estimate max(actual, dimensional) kg, then round up to a supplied billing increment; up to six decimal places, no carrier quote.','按自填材积除数及进位单位估算计费重，最多六位小数，不是承运商报价。',[field('l','Parcel length (cm)','40'),field('w','Parcel width (cm)','30'),field('h','Parcel height (cm)','20'),field('kg','Actual kg','3.2'),field('div','Dimensional divisor (cm³/kg)','5000'),field('inc','Billing increment (kg)','0.5')],({l,w,h,kg,div,inc})=>{
  const scale=1000000n;
  const fixed=(v,name)=>{
    pos(v,name);
    const [whole,fraction='']=string(v).split('.');
    ok(fraction.length<=6,name+' supports up to six decimals.');
    return BigInt(whole)*scale+BigInt(fraction.padEnd(6,'0'));
  };
  const [a,b,c,m,d,i]=[l,w,h,kg,div,inc].map((v,j)=>fixed(v,['Length','Width','Height','Actual kg','Divisor','Increment'][j]));
  const top=a*b*c,den=d*scale,actual=m*den;
  const basis=top>actual?'dimensional weight':top<actual?'actual weight':'both weights (equal)';
  const weight=top>actual?top:actual,step=den*i;
  const units=(weight+step-1n)/step*i;
  const dim=(top+den/2n)/den;
  const display=u=>(u/scale).toString()+((u%scale)?'.'+(u%scale).toString().padStart(6,'0').replace(/0+$/,''):'');
  const displayRounded=top!==dim*den?' (display rounded; exact value used)':'';
  const edge=top>actual&&top>dim*den&&dim%i===0n&&dim>0n
    ?'\nThe exact dimensional weight is above the displayed '+display(dim)+' kg boundary.':'';
  return 'Packed dimensions: '+[a,b,c].map(display).join(' × ')+' cm\nActual: '+display(m)+' kg; divisor '+display(d)+' cm³/kg.'+
    '\nDimensional: '+display(dim)+' kg'+displayRounded+
    '\nBilling basis: '+basis+'; increment '+display(i)+' kg.'+edge+
    '\nChargeable estimate: '+display(units)+' kg';
},'Packed dimensions: 40 × 30 × 20 cm\nActual: 3.2 kg; divisor 5000 cm³/kg.\nDimensional: 4.8 kg\nBilling basis: dimensional weight; increment 0.5 kg.\nChargeable estimate: 5 kg');
const supplyHeader='pack_type,orders,supply,per_order';
function supplyCount(value,label,index){
 const at=label+' at data row '+(index+1);
 ok(/^\d+(?:\.0+)?$/.test(value),at+' must be a non-negative whole number.');
 return count(value,at);
}
function supplyRows(rows){
 const totals=new Map();
 rows.forEach(([pack,orders,supply,per],i)=>{
  singleLineId(pack,'Pack type',i);singleLineId(supply,'Supply',i);
  const needed=supplyCount(orders,'Orders',i)*supplyCount(per,'Per order',i);
  if(!needed)return;
  const current=totals.get(supply)??{pieces:0,rows:[]};
  ok(Number.isSafeInteger(current.pieces+needed),'Supply total is too large at data row '+(i+1)+'.');
  current.pieces+=needed;current.rows.push(i+1);totals.set(supply,current);
 });
 return totals;
}
csv('order-packaging-materials','Packing supplies roll-up','打包耗材备料汇总','Total whole supply pieces across a packing plan and download a pick list with the contributing rows.','汇总打包方案的耗材件数，下载保留来源行的备料清单。',supplyHeader,'gift,5,tissue,2\nplain,7,tissue,1\ngift,5,ribbon,1',rows=>
 list(supplyRows(rows),([name,{pieces}])=>JSON.stringify(name)+': '+pieces+' pieces')||'No supplies needed.','"tissue": 17 pieces\n"ribbon": 5 pieces');
pack.at(-1).reviewCsv=({csv:raw})=>reviewTable([
 ['supply','pieces_needed','contributing_data_rows','picked_pieces','notes'],
 ...[...supplyRows(table(raw,supplyHeader))].map(([s,{pieces,rows}])=>[s,pieces,rows.join('; '),'',''])
]);
const transferHeader='transfer,sku,departed,allowed_days,sent,received';
function overdueTransfers(rows,{asof}){
 const today=date(asof),seen=new Map(),items=[];
 rows.forEach(([transfer,sku,departed,allow,sent,received],i)=>{
  singleLineId(transfer,'Transfer',i);singleLineId(sku,'SKU',i);
  distinctRow(seen,JSON.stringify([transfer,sku]),i,'transfer and SKU pair');
  const row=i+1;
  try{
   const age=(today-date(departed))/86400000;
   ok(age>=0,'Departure is after the as-of date.');
   const allowed=count(allow,'Route days'), shipped=count(sent,'Sent'), arrived=count(received,'Received');
   const overdue=age-allowed,remaining=shipped-arrived;
   ok(remaining>=0,'Received exceeds sent.');
   if(overdue>0&&remaining>0)items.push({row,transfer,sku,departed,allowed,shipped,arrived,overdue,remaining});
  }catch(error){fail('Data row '+row+': '+error.message);}
 });
 return items.sort((a,b)=>b.overdue-a.overdue||a.row-b.row);
}
csv('warehouse-transfer-check','Warehouse transfer ageing queue','仓间调拨逾期追踪','List overdue unreceived units by calendar day, longest overdue first. Use one cumulative row per transfer and SKU.','按自然日列出逾期未签收库存；优先处理最久的。每组调拨单与 SKU 只填一条累计记录。',transferHeader,'X01,T5,2026-05-01,3,18,17\nX02,B3,2026-05-05,2,4,0',(rows,v)=>
 overdueTransfers(rows,v).map(r=>'Data row '+r.row+' · Transfer '+JSON.stringify(r.transfer)+' · SKU '+JSON.stringify(r.sku)+': '+r.overdue+'d overdue; '+r.remaining+(r.remaining===1?' unit':' units')+' not received').join('\n')||'No overdue transfers.',
 'Data row 1 · Transfer "X01" · SKU "T5": 2d overdue; 1 unit not received',[field('asof','As-of date (YYYY-MM-DD)','2026-05-06','text')]);
pack.at(-1).reviewCsv=v=>reviewTable([
 ['data_row','transfer','sku','departed','as_of','allowed_calendar_days','sent','received','days_overdue','units_not_received','follow_up_notes'],
 ...overdueTransfers(table(v.csv,transferHeader),v).map(r=>[r.row,r.transfer,r.sku,r.departed,string(v.asof),r.allowed,r.shipped,r.arrived,r.overdue,r.remaining,''])
]);
csv('shipping-zone-overlaps','Postal prefix zone conflicts','邮编前缀配送区重叠','Find equal or nested literal postal prefixes assigned to different zones. Max 300 rules; no wildcard or country inference.','识别不同配送区使用相同或嵌套邮编前缀；最多 300 条，不推断国家。','prefix,zone','90,West\n902,Metro\n10,East',rows=>{ok(rows.length<=300,'Maximum 300 postal rules.');const a=rows.map(([p,z])=>{ok(/^[a-z0-9]+$/i.test(p),'Use literal letters and digits only.');return [p.toUpperCase(),req(z,'Zone')]});const out=[];for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++){const [p,z]=a[i],[q,y]=a[j];if(z!==y&&(p.startsWith(q)||q.startsWith(p)))out.push(p+' ('+z+') overlaps '+q+' ('+y+')')}return out.join('\n')||'No cross-zone prefix overlaps.'},'90 (West) overlaps 902 (Metro)');
csv('promo-window-clashes','Promotion date overlaps','促销时间冲突检查','Identify inclusive date overlaps for promotions on the same SKU. Max 300 rows; date-only.','查同一 SKU 促销起止日期重叠；最多 300 行，含边界日。','sku,promo,start,end','T1,Launch,2026-05-01,2026-05-08\nT1,Spring,2026-05-08,2026-05-10',rows=>{ok(rows.length<=300,'Maximum 300 promotions.');const a=rows.map(([s,p,x,y])=>{req(s,'SKU');req(p,'Promotion');const b=date(x),e=date(y);ok(e>=b,'End date precedes start.');return [s,p,b,e]});const out=[];for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++){const [s,p,b,e]=a[i],[t,q,c,f]=a[j];if(s===t&&b<=f&&c<=e)out.push(s+': '+p+' / '+q+' overlap '+((Math.min(e,f)-Math.max(b,c))/86400000+1)+'d')}return out.join('\n')||'No promotion date overlaps.'},'T1: Launch / Spring overlap 1d');
csv('wholesale-tier-order','Wholesale tier quote','批发阶梯价试算',
 'Use the highest attained all-units tier for one SKU and one currency. See whether the merchandise total drops when an extra unit crosses a tier. No graduated pricing, tax or freight.',
 '按单一 SKU 整单阶梯定价选择最高达标档，检查多买一件跨档时总价是否反而降低。不含分段累进价、税或运费。',
 'minimum,unit_price','1,9.50\n12,8.00\n48,7.25',(rows,{qty})=>{
  const q=count(qty,'Quantity',1);
  const tiers=rows.map(([m,p])=>[count(m,'Minimum',1),BigInt(money(p,'Unit price'))]).sort((a,b)=>a[0]-b[0]);
  ok(new Set(tiers.map(r=>r[0])).size===tiers.length,'Duplicate tier minimum.');
  const next=tiers.findIndex(([m])=>m>q),i=next<0?tiers.length-1:next-1;
  if(i<0)return 'No eligible tier.';
  const total=(units,cents)=>BigInt(units)*cents;
  const fmtCents=cents=>cents/100n+'.'+(cents%100n).toString().padStart(2,'0');
  const [minimum,price]=tiers[i];
  const out=['Tier '+minimum+'+: '+fmtCents(price)+' each','Merchandise total: '+fmtCents(total(q,price))];
  // With nonnegative all-units prices only a later tier minimum can beat
  // the requested total. Ascending order keeps the smaller quantity on ties.
  let best=total(q,price),units=q;
  for(let k=i+1;k<tiers.length;k++){
   const [at,cents]=tiers[k],cost=total(at,cents);
   if(cost<best){best=cost;units=at;}
  }
  if(units>q)out.push('Lower total at '+units+' units (+'+(units-q)+'): '+fmtCents(best)+'. Save '+fmtCents(total(q,price)-best)+' vs '+q+' requested. Verify stock and order multiples.');
  else if(i+1<tiers.length)out.push('No higher tier minimum costs less than '+q+' requested.');
  for(const j of [i,i+1]){
   if(j<1||j>=tiers.length)continue;
   const [at,newPrice]=tiers[j], before=total(at-1,tiers[j-1][1]),after=total(at,newPrice);
   out.push('Threshold '+at+': '+(at-1)+' units = '+fmtCents(before)+'; '+at+' units = '+fmtCents(after)+'.'+
     (after<before?' Total drops by '+fmtCents(before-after)+'.':after===before?' Total is unchanged.':''));
  }
  return out.join('\n');
 },'Tier 12+: 8.00 each\nMerchandise total: 160.00\nNo higher tier minimum costs less than 20 requested.\nThreshold 12: 11 units = 104.50; 12 units = 96.00. Total drops by 8.50.\nThreshold 48: 47 units = 376.00; 48 units = 348.00. Total drops by 28.00.',
 [field('qty','Order quantity','20')]);
csv('discount-stack-audit','Coupon stacking replay','优惠叠加复算','Apply percentage and fixed coupons in row order to one subtotal; round each step to cents and floor at zero.','按行顺序叠加百分比和固定额优惠，每步四舍五入到分，金额不低于零。','code,type,value','WELCOME,percent,10\nGIFT,fixed,5',(rows,{subtotal})=>{
 const start=money(subtotal,'Subtotal');
 const coupons=rows.map(([c,t,v])=>{
  req(c,'Code');
  ok(t==='percent'||t==='fixed','Use percent or fixed.');
  const amount=money(v,t==='percent'?'Percentage':'Discount');
  if(t==='percent')ok(amount<=10000,'Percentage must be ≤100.');
  return {code:c,type:t,amount};
 });
 function replay(order){
  let bal=start;
  const lines=[];
  for(const {code,type,amount} of order){
   const off=type==='percent'?Math.round(bal*amount/10000):amount;
   bal=Math.max(0,bal-off);
   lines.push(code+': remaining '+cash(bal));
  }
  return {bal,lines};
 }
 const entered=replay(coupons);
 if(rows.length===1)return entered.lines.join('\n');
 const reverse=replay(coupons.reverse());
 const diff=reverse.bal-entered.bal;
 return ['Entered: '+cash(entered.bal)+' | Reversed: '+cash(reverse.bal),
  diff===0?'Same final subtotal.':'Reversing the order makes the subtotal '+cash(Math.abs(diff))+(diff>0?' higher.':' lower.'),
  'Entered order',...entered.lines,'Reversed order',...reverse.lines,
  'Assumes every coupon applies in both orders. Excludes shipping and tax.'].join('\n');
},'Entered: 40.00 | Reversed: 40.50\nReversing the order makes the subtotal 0.50 higher.\nEntered order\nWELCOME: remaining 45.00\nGIFT: remaining 40.00\nReversed order\nGIFT: remaining 45.00\nWELCOME: remaining 40.50\nAssumes every coupon applies in both orders. Excludes shipping and tax.',[field('subtotal','Starting merchandise subtotal','50.00')]);
const returnsHeader='line,ordered,previously_returned,requested';
function returnGuardRows(rows){
 const seen=new Map();
 return rows.map(([line,o,p,r],i)=>{
  singleLineId(line,'Order line',i);distinctRow(seen,line,i,'order-line ID');
  const row=i+1,at=' at data row '+row;
  const ordered=count(o,'Ordered'+at),previous=count(p,'Previously returned'+at),requested=count(r,'Requested'+at);
  const available=ordered-previous;
  ok(available>=0,'Data row '+row+': prior returns exceed ordered units.');
  return {row,line,ordered,previous,requested,available,excess:Math.max(requested-available,0)};
 });
}
csv('refund-unit-ceiling','Return quantity guard','可退件数上限检查','Compare requested units with ordered units less earlier returns. Use one cumulative row per unique order-line ID. No approval or refund.','核对申请退货数量与扣除已退后的可退上限；每个唯一订单行只填一条累计记录。不批准或执行退款。',returnsHeader,'A-1,4,2,3\nA-2,2,0,1',rows=>
 returnGuardRows(rows).map(({row,line,requested,available,excess})=>{
  const prefix='Data row '+row+' · '+JSON.stringify(line)+': ';
  const counts=' (requested '+requested+'; available '+available;
  return prefix+(excess?'exceeds limit by '+excess+counts+')':
    (requested?'within quantity limit':'nothing requested')+counts+'; remaining if accepted '+(available-requested)+')');
 }).join('\n'),'Data row 1 · "A-1": exceeds limit by 1 (requested 3; available 2)\nData row 2 · "A-2": within quantity limit (requested 1; available 2; remaining if accepted 1)');
pack.at(-1).reviewCsv=({csv:raw})=>reviewTable([
 ['data_row','ordered','previously_returned','requested','available','excess','review_notes'],
 ...returnGuardRows(table(raw,returnsHeader)).filter(r=>r.excess>0).map(r=>[r.row,r.ordered,r.previous,r.requested,r.available,r.excess,''])
]);
pack.at(-1).quickDemos={spreePending:{csv:returnsHeader+'\nFAKE-L1,6,2,5\nFAKE-L2,3,1,2'}};
pack.at(-1).isFictionalRun=({csv:raw})=>{
 try{
  const rows=table(raw,returnsHeader);
  return rows.length>0&&rows.every(([line])=>line==='FAKE-L1'||line==='FAKE-L2');
 }catch{return false;}
};
csv('listing-image-slot-gaps','Gallery sequence gap check','商品图库序号缺口','Find missing and repeated image positions per SKU, starting at slot 1 through the highest supplied slot (max 100).','按 SKU 检查从首图到最大已填序号的空位和重复位，最多 100 位。','sku,slot','CUP,1\nCUP,3\nCUP,3',rows=>{const m=new Map;for(const [s,p] of rows){req(s,'SKU');const i=count(p,'Slot',1);ok(i<=100,'Max slot is 100.');if(!m.has(s))m.set(s,new Map);add(m.get(s),i,1)}return list(m,([s,slots])=>{const gap=[],dup=[];for(let i=1;i<=Math.max(...slots.keys());i++)if(!slots.has(i))gap.push(i);else if(slots.get(i)>1)dup.push(i);return s+': missing '+(gap.join(', ')||'none')+'; repeated '+(dup.join(', ')||'none')})},'CUP: missing 2; repeated 3');
const leadHeader='supplier,ordered,received';
function supplierLeadRows(rows,{receivedFrom='',receivedThrough=''}={}){
 const from=string(receivedFrom),through=string(receivedThrough);
 const bound=(value,label,fallback)=>{
  if(!value)return fallback;
  try{return date(value)}catch(error){fail(label+': '+error.message)}
 };
 const low=bound(from,'First receipt date',-Infinity),high=bound(through,'Last receipt date',Infinity);
 ok(low<=high,'First receipt date must not be after last receipt date.');
 const groups=new Map;
 let matched=0;
 rows.forEach(([s,a,b],i)=>{
  singleLineId(s,'Supplier',i);
  let elapsed,receipt;
  try{
   receipt=date(b);
   elapsed=(receipt-date(a))/86400000;
   ok(elapsed>=0,'Receipt precedes order.');
  }catch(error){fail('Data row '+(i+1)+': '+error.message);}
  if(receipt<low||receipt>high)return;
  matched++;
  if(!groups.has(s))groups.set(s,[]);
  groups.get(s).push({elapsed,row:i+1});
 });
 ok(matched,'No completed orders have a receipt date in the selected window.');
 const suppliers=[...groups].map(([supplier,items])=>{
  const ordered=items.map(item=>item.elapsed).sort((a,b)=>a-b);
  const count=ordered.length,i=Math.floor(count/2);
  return {supplier,count,median:count%2?ordered[i]:(ordered[i]+ordered[i-1])/2,
   min:ordered[0],max:ordered.at(-1),rows:items.map(item=>item.row)};
 });
 return {suppliers,from,through,matched};
}
const leadDays=v=>v===1?'1 day':v+' days';
csv('supplier-lead-time','Supplier receipt lead-time summary','供应商交货周期汇总','Report the observed calendar-day median and range by supplier. Use one row per completed PO, dated at its final receipt.','每张已完成采购单填一行，按最终收货日期统计各供应商交货日历天数的中位值和范围。',leadHeader,'Mill,2026-05-01,2026-05-06\nMill,2026-05-01,2026-05-09',(rows,filters)=>{
 const {suppliers,from,through,matched}=supplierLeadRows(rows,filters);
 const summary=suppliers.map(({supplier,median,count,min,max})=>JSON.stringify(supplier)+': median '+leadDays(median)+' · '+
  (count===1?'1 completed PO; no range with one observation':'observed '+min+'–'+leadDays(max)+' across '+count+' completed POs')).join('\n');
 return from||through?'Final receipts '+(from||'(no start)')+' through '+(through||'(no end)')+
  ': included '+matched+' of '+rows.length+' completed orders.\n'+summary:summary;
},'"Mill": median 6.5 days · observed 5–8 days across 2 completed POs',[
 field('receivedFrom','First final receipt date (optional, YYYY-MM-DD)','','text'),
 field('receivedThrough','Last final receipt date (optional, YYYY-MM-DD)','','text')]);
pack.at(-1).reviewCsv=values=>{
 const {suppliers,from,through}=supplierLeadRows(table(values.csv,leadHeader),values);
 return reviewTable([
  ['supplier','completed_orders','median_calendar_days','observed_min_days','observed_max_days','source_data_rows','review_notes','received_from','received_through'],
  ...suppliers.map(r=>[r.supplier,r.count,r.median,r.count>1?r.min:'',r.count>1?r.max:'',r.rows.join('; '),'',from,through])
 ]);
};
const campaignTags=['utm_source','utm_medium','utm_campaign'];
const campaignLinkSample='https://shop.example/s?utm_source=letter&utm_medium=email\nhttps://shop.example/p?utm_source=x&utm_medium=social&utm_campaign=launch';
const campaignCsvSample='Link,Title,Destination URL,,Status\nhttps://short.example/one,"First campaign\nnewsletter",https://shop.example/s?utm_source=letter&utm_medium=email,,Active\nhttps://short.example/two,Second campaign,https://shop.example/p?utm_source=x&utm_medium=social&utm_campaign=launch,,Active';
const umamiCampaignCsv='Link,Title,Destination URL\nhttps://short.example/one,"Two physical lines\nin the title",https://shop.example/a?utm_source=newsletter&utm_medium=email\nhttps://short.example/two,Another link,https://shop.example/b?utm_source=newsletter&utm_source=partner&utm_medium=email&utm_campaign=launch';
const umamiCampaignCorrected=umamiCampaignCsv.replace('utm_medium=email\n','utm_medium=email&utm_campaign=launch\n').replace('&utm_source=partner','');
const umamiCampaignDemo=links=>({format:'csv',links,utm_source:'newsletter',utm_medium:'email',utm_campaign:'launch'});
function campaignInput(raw,format){
 const src=String(raw??'');
 ok(src.length<=180000,'Use at most 180,000 characters.');
 if(format==='lines'){
  const entries=src.split(/\r\n?|\n/).map((s,i)=>[s.trim(),i+1]).filter(([s])=>s);
  ok(entries.length>0&&entries.length<=2000,'Paste 1–2,000 lines (180,000 characters max).');
  return entries;
 }
 ok(format==='csv','Choose one URL per line or a CSV export.');
 const [header,...rows]=csvRecords(src,true,true);
 const columns=header.cells.flatMap((s,i)=>['url','Destination URL','Long URL'].includes(s.trim())?[i]:[]);
 ok(columns.length===1,'Use exactly one destination column named url, Destination URL, or Long URL.');
 return rows.map(({cells,line})=>{
  ok(cells.length===header.cells.length,'Input line '+line+': CSV column count differs from the header.');
  return [cells[columns[0]],line];
 });
}
function campaignReview({links:raw,format='lines',...settings}){
 const entries=campaignInput(raw,format);
 const expected=campaignTags.map(key=>String(settings[key]??''));
 ok(expected.every(value=>value.length<=500&&(!value||value.trim()===value)&&!/[\u0000-\u001f\u007f]/u.test(value)),
  'Use up to 500 characters per expected tag, without surrounding whitespace or control characters.');
 return entries.map(([s,line])=>{
  let u;
  try{
   if(!/^https?:\/\//i.test(s)||/[\u0000-\u0020\u007f]/u.test(s))throw new Error();
   u=url(s);
  }catch{fail('Input line '+line+': use an absolute HTTP(S) URL without credentials or unescaped spaces.');}
  const issues=[];
  for(const [i,key] of campaignTags.entries()){
   const values=u.searchParams.getAll(key);
   if(!values.length)issues.push(['missing',key]);
   if(values.some(v=>!v.trim()))issues.push(['empty',key]);
   if(values.length>1)issues.push(['repeated',key]);
   if(expected[i]&&values.length===1&&values[0].trim()&&values[0]!==expected[i])issues.push(['unexpected_value',key]);
  }
  return {line,issues};
 });
}
tool('campaign-tag-coverage','Campaign tag coverage','活动链接标记完整性','Check missing, empty or repeated UTM tags in a pasted list or a CSV destination column, with optional exact approved values. Links are not fetched. Max 2,000 links.','离线核查活动链接列表或 CSV 目标链接列中的标记缺失、空值或重复，也可按批准值精确对照。最多 2,000 条。',[
 field('format','Input format','lines','text'),
 field('links','Campaign URL list or CSV export',campaignLinkSample,'area'),
 ...campaignTags.map(key=>field(key,'Expected '+key+' (optional)','','text'))
],settings=>campaignReview(settings).map(({line,issues})=>'Row '+line+': '+(issues.map(([kind,key])=>kind==='unexpected_value'?'unexpected value for '+key:kind+' '+key).join('; ')||'complete')).join('\n'),'Row 1: missing utm_campaign\nRow 2: complete');
pack.at(-1).reviewCsv=settings=>['source_line,parameter,issue',...campaignReview(settings).flatMap(({line,issues})=>issues.map(([kind,key])=>[line,key,kind].join(',')))].join('\r\n')+'\r\n';
Object.assign(pack.at(-1),{
 csvFixture:campaignCsvSample,
 quickDemos:{umamiBefore:umamiCampaignDemo(umamiCampaignCsv),umamiAfter:umamiCampaignDemo(umamiCampaignCorrected)},
 evidence:['https://github.com/AmoabaKelvin/ishortn.ink/issues/536','https://github.com/josecerv/search-costs-experiment/blob/059cfd507f25625385e7497b91a5b3d18e392efe/02_intervention_materials/email_campaigns/launch-prep/bitly-export.csv'],
 holdFailedFileInputs:true,
 validateTextFile(text){if(text.length>180000)fail('Use at most 180,000 characters.');},
 isFictionalRun({links}){return [campaignLinkSample,campaignCsvSample,umamiCampaignCsv,umamiCampaignCorrected].includes(String(links??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n$/,''));}
});
function canonicalTarget(host){
 const raw=string(host).toLowerCase();
 if(/^https?:\/\/(?:[a-z0-9.-]+|\[[0-9a-f:]+\])(?::[0-9]+)?\/?$/i.test(raw)){
  try{const target=new URL(raw);return {hostname:target.hostname,origin:target.origin};}catch{}
 }
 let valid=false;
 try{valid=/^[a-z0-9.-]+$/.test(raw)&&new URL('https://'+raw).hostname===raw}catch{}
 ok(valid,'Enter a hostname without a port, or an HTTP(S) origin without a path, query, credentials or fragment.');
 return {hostname:raw,origin:''};
}
function canonicalAudit(rows,{hostname:expected,origin:expectedOrigin}){
 return rows.map(([page,value],i)=>{
  const row=i+1, result=(issue,actual='',actualOrigin='')=>({row,page,issue,actual,expected,actualOrigin});
  if(!page)return result('missing page identifier');
  if(!value)return result('missing canonical');
  if(!/^[a-z][a-z0-9+.-]*:/i.test(value)&&!/[\x00-\x20\x7f\\]/u.test(value))
   return result('relative or protocol-relative canonical; host not checked');
  let parsed;
  try{
   if(/^https?:\/\/[^/\\]/i.test(value)&&!/[\x00-\x20\x7f\\]/u.test(value))parsed=new URL(value);
  }catch{}
  if(!parsed||parsed.username||parsed.password)return result('cannot read as an absolute HTTP(S) URL without credentials');
  const issue=parsed.hostname!==expected?'unexpected host '+parsed.hostname:
   expectedOrigin&&parsed.origin!==expectedOrigin?'unexpected origin '+parsed.origin:'';
  return result(issue,parsed.hostname,parsed.origin);
 });
}
const canonicalSample='page,canonical\n/p/a,https://shop.example/p/a\n/p/b,https://staging.example/p/b\n/p/c,\n/p/d,/p/d\n/p/e,https://[invalid';
csv('canonical-host-handoff','Canonical host handoff audit','规范链接主机交接检查','Check an exported page and canonical URL list for missing values, unresolved relative URLs and unexpected hosts. No live crawling or indexing checks.','核查导出的页面和 canonical 表：标记缺失、无法直接核对主机的相对地址及错误主机。不探测网站或搜索收录。','page,canonical',canonicalSample.split('\n').slice(1).join('\n'),(rows,{host})=>{
 const findings=canonicalAudit(rows,canonicalTarget(host)).filter(r=>r.issue);
 return rows.length+' rows checked · '+findings.length+' to review\n'+(findings.map(r=>'Data row '+r.row+' '+(r.page||'(no page identifier)')+': '+r.issue).join('\n')||'All checked canonical hostnames match.');
},'5 rows checked · 4 to review\nData row 2 /p/b: unexpected host staging.example\nData row 3 /p/c: missing canonical\nData row 4 /p/d: relative or protocol-relative canonical; host not checked\nData row 5 /p/e: cannot read as an absolute HTTP(S) URL without credentials',[field('host','Expected hostname or HTTP(S) origin','shop.example','text')]);
pack.at(-1).reviewCsv=({csv:raw,host})=>{
 const target=canonicalTarget(host),findings=canonicalAudit(table(raw,'page,canonical'),target).filter(r=>r.issue);
 return reviewTable([['data_row','page','finding','actual_hostname','expected_hostname',...(target.origin?['actual_origin','expected_origin']:[])],
  ...findings.map(r=>[r.row,r.page,r.issue,r.actual,r.expected,...(target.origin?[r.actualOrigin,target.origin]:[])])]);
};
function spreadsheetFormulaStart(v){return /^[\s\uFEFF]*[=+@＝＋＠−－-]|^[\t\r\n]/u.test(v);}
function reviewTable(rows,allowSignedNumbers=false){
 const quote=value=>{
  const v=String(value),safe=allowSignedNumbers&&typeof value==='number'&&Number.isSafeInteger(value)?v:
    spreadsheetFormulaStart(v)?"'"+v:v;
  return '"'+safe.replace(/"/g,'""')+'"';
 };
 return '\uFEFF'+rows.map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n';
}
csv('locale-return-links','Language alternate reciprocity','多语言替代链接回链核对','Check reciprocal page pairs in an exported alternate-link edge list; not a complete hreflang or live-tag validator.','核对已导出的语言替代链接是否有反向链接，不抓取网站或校验语言标记。','page,alternate','https://store.example/en/a,https://store.example/fr/a\nhttps://store.example/fr/a,https://store.example/en/a\nhttps://store.example/en/b,https://store.example/fr/b',rows=>{const m=new Set;for(const [p,a] of rows)m.add(JSON.stringify([url(p).href,url(a).href]));const out=[];for(const k of m){const [p,a]=JSON.parse(k);if(!m.has(JSON.stringify([a,p])))out.push('Missing reverse: '+a+' → '+p)}return out.join('\n')||'All alternate pairs are reciprocal.'},'Missing reverse: https://store.example/fr/b → https://store.example/en/b');
function feedAvailabilityDate(value){
 const parts=/^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d(?:Z|[+-](?:[01]\d|2[0-3]):?[0-5]\d)$/.exec(value);
 if(!parts)return false;
 try{date(parts[1]);return true}catch{return false}
}
const feedHeader='id,condition,availability,availability_date';
function feedFindings(rows){
 const out=[];
 for(const [i,[s,c,a,d]] of rows.entries()){
  const id=req(s,'ID at data row '+(i+1)),bad=[];
  const add=(field,issue,text)=>bad.push({field,issue,text});
  if(c&&!['new','used','refurbished'].includes(c))add('condition','unsupported_condition','invalid condition');
  if(!['in_stock','out_of_stock','preorder','backorder'].includes(a))add('availability','unsupported_availability','invalid availability');
  if(!d&&['preorder','backorder'].includes(a))add('availability_date','missing_date','missing availability date');
  if(d&&!feedAvailabilityDate(d)){
   let dateOnly=false;
   if(/^\d{4}-\d{2}-\d{2}$/.test(d)){try{date(d);dateOnly=true}catch{}}
   if(dateOnly)add('availability_date','timezone_not_explicit','date only: confirm the intended time and timezone; Google documents a midnight UTC default');
   else add('availability_date','invalid_date','invalid availability date; use YYYY-MM-DDThh:mmZ or a signed HHMM / HH:MM offset');
  }
  if(bad.length)out.push({row:i+1,id,bad});
 }
 return out;
}
csv('product-feed-enum-audit','Merchant feed attribute audit','商品 Feed 枚举值预检','Check condition, availability and explicit-timezone availability date syntax for ordinary retail products in a prepared review CSV. Not feed approval.','检查预处理普通零售商品表的商品成色、可售状态及带时区的到货日期格式，不代表平台审核。',feedHeader,'P1,new,in_stock,\nP2,used,preorder,\nP3,mint,in_stock,',rows=>{
 const out=feedFindings(rows).map(({row,id,bad})=>'Data row '+row+' · '+JSON.stringify(id)+': '+bad.map(b=>b.text).join('; '));
 return out.join('\n')||'No flags in the supported fields. Feed approval not checked.';
},'Data row 2 · "P2": missing availability date\nData row 3 · "P3": invalid condition');
const feedCase=condition=>({csv:feedHeader+'\nSAMPLE-7,'+condition+',in_stock,'});
pairedCsvDemos(pack.at(-1),{capitalNew:feedCase('New'),lowerNew:feedCase('new')});
pack.at(-1).reviewCsv=({csv:raw})=>['data_row,field,issue',...feedFindings(table(raw,feedHeader)).flatMap(({row,bad})=>
 bad.map(({field,issue})=>[row,field,issue].join(',')))].join('\r\n')+'\r\n';

globalThis.KitPack = [ ...pack ];
})();
