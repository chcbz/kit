(() => {
'use strict';
const id='shopify-variant-link-id-readback';
const header='expected_variant_id\tproduct_url\tobserved_variant_id';
const root='https://shop.example.invalid/products/board';
const terminal=[
 ['7101',root+'?variant=7101','7101'],['7103',root+'?variant=7101','7101'],
 ['7101',root+'?variant=7101','7103'],['7101',root+'?variant=7101&variant=7101','7101'],
 ['7103',root+'?option_values=4,22',''],['7103',root+'?variant=7103',''],
 ['7101',root+'?variant=7101&option_values=22','7101'],
];
const demo=[header,...terminal.map(r=>r.join('\t'))].join('\n');
const norm=raw=>String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').replace(/\n$/,'');
const variant=value=>/^[1-9][0-9]{0,19}$/.test(value);
const evidenceId=value=>/^(?:gid:\/\/shopify\/ProductVariant\/)?([1-9][0-9]{0,19})$/.exec(value)?.[1];
const selection='9007199254740993';
const captureExample=param=>({capture:header+'\n'+selection+'\t'+root+'?variant='+param+'\tgid://shopify/ProductVariant/'+selection});
const quickDemos={lastDigit:captureExample('9007199254740992'),sameId:captureExample(selection)};
function rows(raw){
 const text=norm(raw);
 if(text.length>160000)throw Error('Use at most 160,000 characters.');
 const lines=text.split('\n');
 if(lines[0]!==header||lines.length<2||lines.length>1001)throw Error('Use the exact three-column header and 1–1,000 rows.');
 return lines.slice(1).map((line,i)=>{
  const at=i+2,cols=line.split('\t'),[expected,link,observed]=cols;
  if(cols.length!==3||!evidenceId(expected)||(observed!==''&&!evidenceId(observed)))
   throw Error('Line '+at+': use numeric IDs or ProductVariant GIDs; only the observed ID may be blank.');
  let url;
  try{url=new URL(link);}catch{}
  if(!url||!/^https?:\/\/[^/?#]/i.test(link)||url.username||url.password||/[\s\\\x00-\x1f\x7f]/.test(link)||
    !/\/products\/[^/]+\/?$/.test(url.pathname))throw Error('Line '+at+': use a full HTTP(S) Shopify-style product URL without credentials or whitespace.');
  return {at,expected:evidenceId(expected),observed:evidenceId(observed),variants:url.searchParams.getAll('variant'),options:url.searchParams.has('option_values')};
 });
}
function run({capture},report=[]){
 const entries=rows(capture),issues=[];
 let matches=0,selectorIssues=0,selectionMismatch=0,noObserved=0;
 for(const {at,expected,observed,variants,options} of entries){
  const codes=[];
  const linkIssue=variants.length>1?'REPEATED_VARIANT_PARAMETER':
    !variants.length?(options?'OPTION_VALUES_ONLY':'NO_VARIANT_PARAMETER'):
    options?'MULTIPLE_SELECTOR_TYPES':
    !variant(variants[0])?'INVALID_VARIANT_PARAMETER':
    variants[0]!==expected?'LINK_ID_DIFFERS':'';
  if(linkIssue){selectorIssues++;codes.push(linkIssue);}
  if(!observed){noObserved++;codes.push('NO_OBSERVED_ID');}
  else if(observed!==expected){selectionMismatch++;codes.push('OBSERVED_ID_DIFFERS');}
  for(const code of codes)report.push([at,code]);
  if(codes.length)issues.push('Line '+at+': '+codes.join('; ')+'.');else matches++;
 }
 return [`Rows: ${entries.length}; link and observed ID both agree: ${matches}; link issues: ${selectorIssues}; observed ID differs: ${selectionMismatch}; observed ID absent: ${noObserved}.`,
  ...issues,'Agreement describes supplied evidence only. No product page was opened, and price, availability and cart behavior were not checked.'].join('\n');
}
globalThis.KitPack=[{
 id,title:'Shopify variant URL vs expected and observed ID',zh:'Shopify 变体链接与预期／实测 ID 核对',
 desc:'Compare a supplied Shopify-style product URL and separately observed variant ID against an expected ID. Find missing, mixed or repeated selectors without opening product pages.',
 zhDesc:'离线对比商品链接的变体参数、独立实测 ID 与预期 ID，区分缺失、混用、重复与不符。',
 evidence:['https://shopify.dev/docs/storefronts/themes/product-merchandising/variants','https://github.com/telegraphprotocol/bounties/issues/239','https://github.com/Shopify/hydrogen-v1/issues/2282'],
 fields:[['capture','Expected IDs, product URLs and observed IDs',demo,'area']],
 validateTsvFile(_key,raw){rows(raw);},
 quickDemos,
 isFictionalRun:({capture})=>norm(capture)===demo||Object.values(quickDemos).some(x=>norm(capture)===x.capture),
 run(input){return run(input);},
 reviewCsv(input){
  const report=[];
  run(input,report);
  return ['capture_line,issue',...report.map(row=>row.join(','))].join('\r\n')+'\r\n';
 },
 expected:'Rows: 7; link and observed ID both agree: 1; link issues: 4; observed ID differs: 2; observed ID absent: 2.\nLine 3: LINK_ID_DIFFERS; OBSERVED_ID_DIFFERS.\nLine 4: OBSERVED_ID_DIFFERS.\nLine 5: REPEATED_VARIANT_PARAMETER.\nLine 6: OPTION_VALUES_ONLY; NO_OBSERVED_ID.\nLine 7: NO_OBSERVED_ID.\nLine 8: MULTIPLE_SELECTOR_TYPES.\nAgreement describes supplied evidence only. No product page was opened, and price, availability and cart behavior were not checked.',
}];
})();
