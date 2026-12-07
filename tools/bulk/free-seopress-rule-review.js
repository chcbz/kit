(() => {
'use strict';
const id='seopress-shopify-redirect-rule-review';
const origin='https://shop.example';
const example=[
 '/old-rug;https://shop.example/products/rug;301;yes;without_param;;101,102;;both',
 '/old-news;https://shop.example/pages/news;302;yes;with_ignored_param;;;;both',
 '^old-(.*);https://shop.example/products/example;301;yes;without_param;;;yes;only_logged_in',
 '/old-terms;;410;yes;exact_match;;;;both',
 '/old-lamp;https://partner.example/new-lamp;301;;without_param;;;;both'
].join('\n');
const control=example.split('\n')[0];
const caveat='Candidate means a human can review a literal pair, not that Shopify preserves the rule. No conversion, URL requests or import file.';
const allowed=['exact_match','without_param','with_ignored_param'];
const norm=x=>String(x??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,'');
function parse(value,separator){
  const text=norm(value);
  if(!text||text.length>96000)throw Error('Choose a UTF-8 SEOPress list up to 96,000 characters.');
  let rows=[],row=[],cell='',quoted=false,closed=false;
  const invalid=()=>Error('Malformed CSV quotes at record '+(rows.length+1)+'.');
  function field(){row.push(cell);cell='';closed=false;if(row.length>20)throw Error('Unexpected extra columns in record '+(rows.length+1)+'.');}
  function finish(){field();rows.push(row);row=[];if(rows.length>1000)throw Error('Check up to 1,000 source records per run.');}
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(quoted){
      if(ch!=='"')cell+=ch;
      else if(text[i+1]==='"'){cell+='"';i++;}
      else{closed=true;quoted=false;}
    }else if(ch===separator)field();
    else if(ch==='\n')finish();
    else if(ch==='"'&&!cell&&!closed)quoted=true;
    else if(ch==='"'||closed)throw invalid();
    else cell+=ch;
  }
  if(quoted)throw invalid();
  finish();return rows;
}
const urlText=x=>typeof x==='string'&&!/[\\\s\u0000-\u001f\u007f]/.test(x);
const weirdPath=x=>/%(?![a-f0-9]{2})|%(?:00|0[1-9a-f]|1[0-9a-f]|2f|5c|7f)/i.test(x)||x.split('/').some(s=>/^\.{1,2}$/.test(s.replace(/%2e/gi,'.')));
function absolute(x){
  if(!urlText(x)||!/^https?:\/\/[^/]/i.test(x))return null;
  try{const u=new URL(x);return !u.username&&!u.password?u:null;}catch{return null;}
}
function findRows({rows,delimiter,approvedOrigin}){
  if(!['comma','semicolon'].includes(delimiter))throw Error('Choose comma or semicolon as the separator.');
  const base=absolute(approvedOrigin);
  if(!base||base.href!==base.origin+'/'||!/^https?:\/\/[^/?#]+\/?$/i.test(approvedOrigin))
    throw Error('Enter the approved new store origin: scheme and host only, with an optional port.');
  const data=parse(rows,delimiter==='comma'?',':';');
  const result=[];
  for(const [i,row] of data.entries()){
    if(row.length===1&&!row[0].trim())continue;
    const record=i+1,flags=[];
    if(row.length!==9){result.push({record,flags:['expected_nine_columns']});continue;}
    const [from,to,code,active,query,,,regex,audience]=row;
    if(!['301','302','307','410','451'].includes(code))flags.push('unknown_status');
    else if(['410','451'].includes(code))flags.push('response_not_redirect');
    else if(code!=='301')flags.push('temporary_redirect');
    if(active!=='yes')flags.push(active===''?'disabled_rule':'unknown_active_setting');
    if(regex!=='')flags.push(regex==='yes'?'regex_rule':'unknown_regex_setting');
    if(audience!=='both')flags.push(['only_logged_in','only_not_logged_in'].includes(audience)?'login_dependent':'unknown_audience');
    if(query!=='without_param')flags.push(allowed.includes(query)?'query_behavior':'unknown_query_setting');
    if(regex===''&&(!urlText(from)||!from||from[0]==='?'||/^[a-z][a-z0-9+.-]*:|^\/\/|[?#]/i.test(from)||weirdPath(from)))
      flags.push('source_not_literal_path');
    if(!['410','451'].includes(code)||to!==''){
      const target=absolute(to);
      const suffix=to.replace(/^https?:\/\/[^/?#]*/i,'');
      if(!target||/[?#]/.test(to)||weirdPath(suffix))flags.push('target_not_plain_absolute');
      else if(target.origin!==base.origin)flags.push('destination_other_origin');
    }
    result.push({record,flags});
  }
  if(!result.length)throw Error('No data records found. Use the documented headerless nine-column SEOPress layout.');
  return result;
}
function run(input){
  const result=findRows(input),candidates=result.filter(x=>!x.flags.length).length;
  return [candidates+' of '+result.length+' records are candidates for literal-pair review.',
    ...result.slice(0,90).map(({record,flags})=>'Record '+record+': '+(flags.join(', ')||'literal_pair_candidate')+'.'),
    ...(result.length>90?['Showing the first 90 records. The CSV includes all.']:[]),caveat].join('\n');
}
const quickDemos={mixed:{rows:example,delimiter:'semicolon',approvedOrigin:origin},literal:{rows:control,delimiter:'semicolon',approvedOrigin:origin}};
globalThis.KitPack=[{
 id,title:'SEOPress redirect rules before a Shopify move',zh:'迁移 Shopify 前核对 SEOPress 重定向规则',
 desc:'Review the documented SEOPress nine-column CSV without converting it. Separate literal 301 candidates from rules that depend on login, regex, query handling, status or another origin.',
 zhDesc:'按 SEOPress 九列 CSV 分离可人工审核的普通 301 和依赖登录、正则、查询参数、状态或不同域名的规则。不生成导入文件。',
 evidence:['https://www.seopress.org/support/guides/import-redirects-from-a-csv-file/#build-your-csv-file','https://www.seopress.org/wp-content/uploads/csv/seopress-redirections-example.csv','https://help.shopify.com/en/manual/online-store/menus-and-links/url-redirect','https://webmasters.stackexchange.com/questions/146109/redirect-woocommerce-site-to-shopify'],
 fields:[['rows','SEOPress source rules',example,'area'],['delimiter','File separator','semicolon','text'],['approvedOrigin','Approved new store origin',origin,'text']],
 quickDemos,maxInputChars:100000,
 isFictionalRun({rows}){return [example,control].includes(norm(rows));},
 validateTextFile(text){if(!text.trim()||text.length>96000)throw Error('Choose a nonempty UTF-8 CSV of up to 96,000 characters.');},
 run,
 reviewCsv(input){
   return 'record,result\r\n'+findRows(input).flatMap(({record,flags})=>(flags.length?flags:['literal_pair_candidate']).map(flag=>record+','+flag)).join('\r\n')+'\r\n';
 },
 expected:'1 of 5 records are candidates for literal-pair review.\nRecord 1: literal_pair_candidate.\nRecord 2: temporary_redirect, query_behavior.\nRecord 3: regex_rule, login_dependent.\nRecord 4: response_not_redirect, query_behavior.\nRecord 5: disabled_rule, destination_other_origin.\n'+caveat
}];
})();
