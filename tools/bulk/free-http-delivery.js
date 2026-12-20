(() => {
'use strict';
const f=(key,label,value)=>[key,label,value,'text'];
const utmKeys=['utm_source','utm_medium','utm_campaign','utm_id','utm_term','utm_content','utm_source_platform','utm_creative_format','utm_marketing_tactic'];
const redirectCodes=new Set(['301','302','303','307','308']);
const utmHeader='status\trequest_url';
const utmFixture=utmHeader+'\n301\thttps://old-store.invalid/sale?utm_source=newsletter&utm_medium=email&utm_campaign=launch\n302\thttps://new-store.invalid/sale?utm_source=newsletter&utm_medium=email&utm_campaign=launch\n200\thttps://new-store.invalid/sale/?utm_source=newsletter&utm_campaign=summer';
const campaign='utm_source=partner&utm_medium=display&utm_campaign=launch';
const details='&utm_source_platform=network&utm_creative_format=banner&utm_marketing_tactic=prospecting';
const redirectExample=extra=>({capture:[utmHeader,
 '302\thttps://promo.invalid/?'+campaign+details,
 '301\thttps://store.invalid/deals?'+campaign+details,
 '200\thttps://store.invalid/deals/?'+campaign+extra].join('\n')});
const campaignCases={stripDetails:redirectExample(''),keepDetails:redirectExample(details)};
function parseUtmCapture(capture){
 const raw=String(capture??'').replace(/^\uFEFF/,'');
 if(raw.length>40000)throw Error('Limit the TSV to 40,000 characters.');
 const [header,...records]=raw.replace(/(?:\r\n?|\n)+$/,'').split(/\r\n?|\n/);
 if(header!==utmHeader)throw Error('Use the status and request_url TSV columns in that order.');
 if(records.length<2||records.length>40)throw Error('Include between 2 and 40 captured document requests.');
 return records.map((line,i)=>{
  const [code,href,...extra]=line.split('\t'),position=i+1;
  if(extra.length||!/^[1-5][0-9]{2}$/.test(code)||!href||!launchUrl(href))throw Error('Request '+position+': expected a status code and absolute HTTP(S) URL with no credentials.');
  if(i<records.length-1&&!redirectCodes.has(code))throw Error('Request '+position+': preceding hop must be a 301, 302, 303, 307 or 308; use one HTTP redirect chain.');
  const params=new Map(utmKeys.map(key=>[key,[]]));
  const query=new URL(href).search.slice(1);
  const decode=value=>decodeURIComponent(value.replace(/\+/g,' '));
  try{
   for(const pair of query.split('&')){
    const at=pair.indexOf('=');
    const name=decode(at<0?pair:pair.slice(0,at));
    if(params.has(name))params.get(name).push(decode(at<0?'':pair.slice(at+1)));
   }
  }catch{throw Error('Request '+position+': query parameter names or UTM values contain invalid UTF-8 escapes.');}
  return {code,params};
 });
}
function projectUtmCapture(capture){
 return [utmHeader,...parseUtmCapture(capture).map(({code,params},index)=>{
  const query=new URLSearchParams();
  for(const [key,values] of params)for(const value of values)query.append(key,value);
  const suffix=query.toString();
  return code+'\thttps://capture.invalid/request-'+(index+1)+(suffix?'?'+suffix:'');
 })].join('\n');
}
function readUtmHar(source){
 let data;
 try{data=JSON.parse(source);}catch{throw Error('Choose a valid Chromium HAR JSON export.');}
 const entries=data?.log?.entries;
 if(!Array.isArray(entries)||entries.length>4000)throw Error('Use a HAR export with no more than 4,000 network entries.');
 const documentRows=entries.filter(entry=>entry?._resourceType==='document');
 if(documentRows.length<2||documentRows.length>40)throw Error('Capture 2–40 document requests in one Chromium redirect chain, or use the manual TSV.');
 function comparable(url){
  if(typeof url!=='string'||!launchUrl(url))return '';
  const u=new URL(url);u.hash='';return u.href;
 }
 const rows=documentRows.map((entry,index)=>{
  const href=entry.request?.url,code=entry.response?.status,position=index+1;
  if(!comparable(href)||!Number.isInteger(code)||code<100||code>599)
   throw Error('Document request '+position+': missing or unsupported URL or status.');
  return {href,code,location:entry.response.redirectURL};
 });
 for(const [i,row] of rows.slice(0,-1).entries()){
  if(!redirectCodes.has(String(row.code))||typeof row.location!=='string'||!row.location||
    /[\s\\\x00-\x1f\x7f]/u.test(row.location)||/%(?![\da-f]{2})/i.test(row.location))
   throw Error('Document request '+(i+1)+': no usable redirect target. Export only one chain, or use the manual TSV.');
  let resolved='';
  try{resolved=comparable(new URL(row.location,row.href).href);}catch{}
  if(!resolved||resolved!==comparable(rows[i+1].href))
   throw Error('Document request '+(i+1)+': the redirect target does not match the next request. Export only one chain, or use the manual TSV.');
 }
 return projectUtmCapture([utmHeader,...rows.map(({href,code})=>code+'\t'+href)].join('\n'));
}
function utmRedirectReport({capture}){
 const rows=parseUtmCapture(capture);
 const result=['Captured requests: '+rows.length+'.'];
 const findings=[];
 const exportRows=[];
 const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
 for(const [i,{params}] of rows.entries()){
  for(const key of utmKeys){
   const values=params.get(key);
   if(values.length>1||values.includes('')){
    const detail=[values.length>1?'repeated':'',values.includes('')?'empty':''].filter(Boolean).join(' and ');
    findings.push('Request '+(i+1)+': '+key+' has '+detail+' value(s).');
    if(values.length>1)exportRows.push([i+1,'',rows[i].code,key,'repeated_value']);
    if(values.includes(''))exportRows.push([i+1,'',rows[i].code,key,'empty_value']);
   }
   if(i===0)continue;
   const before=rows[i-1].params.get(key);
   if(same(before,values))continue;
   const change=!values.length?'dropped':!before.length?'added':
    same([...before].sort(),[...values].sort())?'value_order_changed':
    'value_changed';
   const label={value_order_changed:'value order changed',value_changed:'value(s) changed'}[change]||change;
   findings.push('Hop '+i+' → '+(i+1)+': '+key+' '+label+'.');
   exportRows.push([i,i+1,rows[i-1].code,key,change]);
  }
 }
 const end=rows.at(-1).code;
 if(redirectCodes.has(end)){
  result.push('Last response still redirects; the landing was not captured.');
  exportRows.push([rows.length,'',end,'','landing_not_captured']);
 }else if(!/^2/.test(end)){
  result.push('Final response is not 2xx; check the destination separately.');
  exportRows.push([rows.length,'',end,'','final_status_not_2xx']);
 }
 if(!rows.some(row=>utmKeys.some(key=>row.params.get(key).length))){
  result.push('No supported UTM tags appeared in these captures.');
  exportRows.push(['','','','','no_supported_utm']);
 }
 else if(!findings.length)result.push('No changes, empty values or duplicate UTM tags in the supplied sequence.');
 else result.push(...findings.slice(0,80),...(findings.length>80?['Only the first 80 of '+findings.length+' findings are shown; download the CSV for all.']:[]));
 return {text:result.join('\n'),exportRows};
}
function utmRedirectReadback(input){return utmRedirectReport(input).text;}
const missingPageText='Title: Page not found\nH1: Page not found\n\nWe could not find this document. Check the address or go back to the support directory.';
const goodPageText='Title: Returns guide\nH1: Returns guide\n\nLog in to view your order, select the relevant item and request a return before sending the parcel.';
const soft404Match='HTTP 200: The main text matches the missing page, but not the working page. Inspect the route or fallback.';
function capturedText(value){
 const raw=String(value??'').replace(/\r\n?/g,'\n');
 if(raw.length>10000)throw Error('Keep each capture at 10,000 characters or fewer. Compare sections that include the relevant page content.');
 const match=/^Title: ([^\n]*)\nH1: ([^\n]*)\n\n([\s\S]*)$/i.exec(raw);
 const normalize=s=>s.normalize('NFC').toLowerCase().replace(/\s+/g,' ').trim();
 return {
  main:normalize(match?match[3]:raw),
  heading:(match?match.slice(1,3):raw.split('\n',1)).some(s=>/^(?:(?:error\s+)?404(?:\s*[-:–—]\s*|\s+))?(?:(?:the )?(?:page|tool|item|product|resource|document) )?not found[.!]?$/i.test(s.trim())||/^404$/i.test(s.trim()))
 };
}
function soft404Evidence({status,suspect,missing,working}){
 const code=String(status??'').trim();
 if(!/^[1-5][0-9]{2}$/.test(code))throw Error('Enter the final three-digit HTTP status of the document GET, such as 200 or 404.');
 if(code==='404'||code==='410')return 'HTTP '+code+': The response itself reports a missing resource. This is not a successful-status fallback.';
 if(code!=='200')return 'HTTP '+code+': Outside this HTTP 200 content check. Inspect the final document GET separately.';
 const a=capturedText(suspect),b=capturedText(missing),c=capturedText(working);
 const substantial=s=>s.length>=40&&/\p{L}/u.test(s);
 if(substantial(a.main)&&a.main===b.main&&a.main===c.main)
  return 'HTTP 200: The suspect page matches both controls. A shared shell or repeated text makes this capture inconclusive.';
 if(substantial(a.main)&&a.main===b.main)
  return substantial(c.main)?soft404Match:'HTTP 200: The main text matches the missing page. Add a working page capture to rule out a shared shell.';
 if(a.heading)return 'HTTP 200: The capture has a not-found title or heading. Compare the main text with a missing and a working page.';
 if(!substantial(a.main)||!substantial(b.main))
  return 'HTTP 200: Insufficient main text. Compare longer excerpts, or copy the rendered text if the saved source only contains an app shell.';
 return 'HTTP 200: No exact main-text match with the missing page in these captures. Different text does not rule out a soft 404.';
}
const rfc=n=>'https://www.rfc-editor.org/rfc/rfc'+n+'.html#section-';
function resumeField(raw,field){
  const s=String(raw??'');
  if(/[\r\n]/.test(s))throw Error('Paste one '+field+' field or its value.');
  return s.replace(new RegExp('^'+field+':','i'),'').replace(/^[ \t]+|[ \t]+$/g,'');
}
function seconds(value,label){
  const s=String(value??'').trim();
  if(!/^\d{1,18}$/.test(s))throw Error(label+' requires a nonnegative integer of at most 18 digits.');
  return BigInt(s);
}
function httpDate(value,label){
  const s=String(value??'').trim();
  const n=Date.parse(s);
  if(!Number.isFinite(n)||new Date(n).toUTCString()!==s)
    throw Error(label+' requires an IMF-fixdate such as Fri, 04 Dec 2026 08:00:00 GMT.');
  return BigInt(n)/1000n;
}
const positive=n=>n>0n?n:0n;
const launchHeader='source_url,approved_destination_url,observed_first_status_or_behavior,observed_final_url,result,checked_at_utc,next_action';
const launchColumns=launchHeader.split(',');
const signoffLaunchColumns=['old_path_from_file','approved_target_from_file',...launchColumns];
const launchLocaleColumns=['approved_language','observed_language'];
function launchCsv(input){
 const text=String(input??'').replace(/^\uFEFF/,'');
 if(!text.trim()||text.length>40000)throw Error('Paste a comma-delimited checklist of up to 40,000 characters.');
 const cell=/(?:"((?:[^"]|"")*)"|([^",\r\n]*))([,\r\n]|$)/gy,rows=[];let row=[],p=0;
 do{
   cell.lastIndex=p;const m=cell.exec(text);
   if(!m)throw Error('Invalid CSV quoting on record '+(rows.length+1)+'.');
   row.push(m[1]===undefined?m[2]:m[1].replace(/""/g,'"'));
   p=cell.lastIndex;
   if(m[3]===',')continue;
   if(m[3]==='\r'&&text[p]==='\n')p++;
   rows.push(row);row=[];
 }while(p<text.length||row.length);
 const layout=[[launchColumns,0],[signoffLaunchColumns,2]].flatMap(([base,offset])=>[[base,offset],[[...base,...launchLocaleColumns],offset]])
   .find(([expected])=>rows[0].length===expected.length&&expected.every((name,i)=>rows[0][i]===name));
 if(!layout)throw Error('Use the original seven-column launch worksheet or nine-column Redirect Desk export, with headers in order. Optionally append approved_language and observed_language together.');
 const [columns,offset]=layout;
 const records=rows.slice(1);
 for(const [i,row] of records.entries())if(row.some(v=>v.trim())&&row.length!==columns.length)throw Error('Record '+(i+2)+' must have '+columns.length+' columns to match its header.');
 // Drop the file-only trace columns, not rows: verdicts and record positions
 // depend only on the review columns and the original CSV record order.
 return offset?records.map(row=>row.slice(offset)):records;
}
function launchUrl(v){
 if(!/^https?:\/\//i.test(v)||/[\s\\\x00-\x1f\x7f]/u.test(v)||/%(?![\da-f]{2})/i.test(v))return false;
 try{const u=new URL(v);return Boolean(u.hostname&&!u.username&&!u.password);}catch{return false;}
}
const launchExample=launchHeader+'\nhttps://old-store.invalid/old-rug,https://new-store.invalid/products/rug,301 then final 200,https://new-store.invalid/products/rug,PASS,2026-01-15T14:30:00Z,\nhttps://old-store.invalid/old-lighting?ref=postcard,https://new-store.invalid/collections/lighting,301 then final 200,https://new-store.invalid/,PASS,2026-01-15T14:31:00Z,';
const launchIssues={
  source_or_approval_invalid:'source or approved destination is not a full HTTP(S) URL',
  observation_incomplete:'observation incomplete',
  final_url_invalid:'observed destination is not a full HTTP(S) URL',
  final_url_mismatch:'observed destination differs from approval',
  status_unstructured:'status evidence needs manual review (use 301 then final 200)',
  status_not_redirect_then_200:'recorded statuses do not show a redirect ending in 200',
  first_hop_not_permanent:'the recorded first response is not a permanent redirect (301 or 308 required)',
  checked_time_missing:'no UTC check time was recorded for the retest',
  checked_time_invalid:'recorded check time is not a valid UTC time in YYYY-MM-DDTHH:MM:SSZ format',
  checked_before_cutoff:'recorded check predates the retest cutoff',
  locale_evidence_incomplete:'expected and observed languages must both be recorded',
  locale_evidence_invalid:'use language tags such as en, de or fr-CA, not prose',
  locale_mismatch:'observed page language differs from approval',
  human_decision_open:'consistent URL/status evidence; keep the human decision under review'
};
const launchLocaleTag=/^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/i;
function launchUTC(value){
  if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(value)||value.startsWith('0000-'))return null;
  const n=Date.parse(value);
  return Number.isFinite(n)&&new Date(n).toISOString()===value.slice(0,-1)+'.000Z'?n:null;
}
function launchReport({csv,policy='',cutoff=''}){
  if(!['','any','permanent'].includes(policy))throw Error('Choose the expected first-hop policy.');
  const cutoffText=String(cutoff??'').trim(),minimum=launchUTC(cutoffText);
  if(cutoffText&&minimum===null)throw Error('Enter a valid retest cutoff in UTC (YYYY-MM-DDTHH:MM:SSZ) or leave it blank.');
  const rows=launchCsv(csv),findings=[];let checked=0,consistent=0,localeRows=0;
  for(const [i,row] of rows.entries()){
    if(row.every(v=>!v.trim()))continue;
    checked++;
    const [source,expected,note,observed,decision,checkedAt,,expectedLocale='',observedLocale='']=row.map(x=>x.trim());
    const checkLocale=Boolean(expectedLocale||observedLocale);
    if(checkLocale)localeRows++;
    const status=/^(\d{3}) then final (\d{3})$/i.exec(note),pass=decision.toUpperCase()==='PASS';
    const checkedTime=minimum===null?null:launchUTC(checkedAt);
    let issue='';
    if(!launchUrl(source)||!launchUrl(expected))issue='source_or_approval_invalid';
    else if(!observed||!note)issue='observation_incomplete';
    else if(!launchUrl(observed))issue='final_url_invalid';
    else if(observed!==expected)issue='final_url_mismatch';
    else if(!status)issue='status_unstructured';
    else if(![301,302,303,307,308].includes(Number(status[1]))||Number(status[2])!==200)issue='status_not_redirect_then_200';
    else if(policy==='permanent'&&![301,308].includes(Number(status[1])))issue='first_hop_not_permanent';
    else if(minimum!==null&&!checkedAt)issue='checked_time_missing';
    else if(minimum!==null&&checkedTime===null)issue='checked_time_invalid';
    else if(minimum!==null&&checkedTime<minimum)issue='checked_before_cutoff';
    else if(checkLocale&&(!expectedLocale||!observedLocale))issue='locale_evidence_incomplete';
    else if(checkLocale&&(!launchLocaleTag.test(expectedLocale)||!launchLocaleTag.test(observedLocale)))issue='locale_evidence_invalid';
    else if(checkLocale&&expectedLocale.toLowerCase()!==observedLocale.toLowerCase())issue='locale_mismatch';
    else if(!pass)issue='human_decision_open';
    else consistent++;
    if(issue)findings.push({record:i+2,issue,pass});
  }
  if(!checked)throw Error('Include at least one checklist record.');
  return {checked,consistent,findings,hasCutoff:minimum!==null,localeRows};
}
function launchExampleKey(csv){
  const select=rows=>rows.map(row=>[...row.slice(0,5),...row.slice(7,9)].map(value=>value.trim()));
  try{
    const demo=select(launchCsv(launchExample)),input=select(launchCsv(csv));
    const observed=JSON.stringify(input),primary=JSON.stringify(demo);
    demo[1][4]='FAIL'; // Downloadable guide example already marks the incorrect landing.
    return observed===primary||observed===JSON.stringify(demo)?primary:observed;
  }catch(_){return String(csv);}
}
const robotsDocs='https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag';
const robotsHttpDocs='https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt#http-status-codes';
const robotsGroupDocs='https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt#grouping-of-rules';
const robotsGroupFixture={
 agent:'Googlebot',
 source:'User-agent: Googlebot\nAllow: /\n\nUser-agent: *\nSitemap: https://shop.example/sitemap.xml\nCrawl-delay: 10\n\nUser-agent: AuditBot\nDisallow: /'
};
function parseRobotsGroups(source){
 const body=String(source??'').replace(/^\uFEFF/,'');
 if(!body.trim()||body.length>60000||body.split(/\r\n?|\n/).length>1500)throw Error('Paste the saved robots.txt body only, up to 60,000 characters and 1,500 lines.');
 const groups=[],orphans=[];
 let group;
 for(const [offset,line] of body.split(/\r\n?|\n/).entries()){
  const n=offset+1,s=line.split('#',1)[0].trim();
  if(!s)continue;
  const part=/^([a-z][a-z0-9_-]*)[ \t]*:[ \t]*(.*)$/i.exec(s);
  if(!part||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(s))throw Error('Line '+n+': expected a standard name: value directive in the robots.txt body.');
  const [,name,value]=part,kind=name.toLowerCase();
  if(kind==='user-agent'){
   const wildcard=/^\*(?:$|[ \t])/.test(value);
   const product=wildcard?'*':/^[a-z_-]+/i.exec(value)?.[0]?.toLowerCase();
   if(!product)throw Error('Line '+n+': use a valid User-agent token.');
   if(!group||group.rules.length){group={agents:[],rules:[],between:[],pending:[]};groups.push(group);}
   group.between.push(...group.pending);group.pending=[];
   group.agents.push({product,n});
  }else if(kind==='allow'||kind==='disallow'){
   if(value&&!value.startsWith('/'))throw Error('Line '+n+': standard Allow and Disallow patterns start with / or are empty.');
   if(group)group.rules.push({kind,n,value});
   else orphans.push(n);
  }else{
   if(/^(?:useragent|user-agent.+|allow.+|disallow.+|dissallow|dissalow|disalow|diasllow|disallaw)$/i.test(name))
    throw Error('Line '+n+': use the standard spelling User-agent, Allow or Disallow.');
   if(group&&!group.rules.length)group.pending.push(n);
  }
 }
 return {groups,orphans};
}
const robotsGroupDemos={
 repeatedBot:{agent:'GPTBot',source:'User-agent: GPTBot\nDisallow: /\n\nUser-agent: gptbot\nAllow: /\nDisallow: /draft/'},
 wildcardTie:{agent:'ExampleBot',source:'User-agent: *\nAllow: /shop/\nUser-agent: *\nDisallow: /shop/\nUser-agent: OtherBot\nDisallow: /'},
 sharedBot:{agent:'Googlebot',source:'User-agent: *\nSitemap: https://example.org/sitemap.xml\nUser-agent: Googlebot\nDisallow: /'},
 separateBot:{agent:'Googlebot',source:'User-agent: *\nDisallow: /\nUser-agent: Googlebot\nAllow: /'},
 emptyBot:{agent:'Googlebot',source:'User-agent: *\nDisallow: /\nUser-agent: Googlebot\nDisallow:'}
};
function robotsGroupReview({agent,source}){
 const token=String(agent??'').trim().toLowerCase();
 if(!/^[a-z_-]{1,100}$/.test(token))throw Error('Enter one crawler product token, such as Googlebot, not a full User-Agent header or wildcard.');
 const {groups,orphans}=parseRobotsGroups(source);
 const specific=groups.filter(g=>g.agents.some(a=>a.product===token));
 const fallback=groups.filter(g=>g.agents.some(a=>a.product==='*'));
 const describe=(kind,chosen)=>kind+(chosen.length?': '+chosen.map(g=>'group at line '+g.agents[0].n).join(', ')+'.':': none.');
 const lines=[describe(specific.length?'Selected specific groups':'Selected wildcard fallback',specific.length?specific:fallback),
  describe('Wildcard fallback for an unnamed crawler',fallback)];
 const selected=specific.length?specific:fallback;
 const chosen=selected.flatMap(g=>g.rules);
 const positions=rules=>rules.map(r=>r.n).join(', ')||'none';
 if(selected.length){
  lines.push('Selected nonempty rules: Allow lines '+positions(chosen.filter(r=>r.kind==='allow'&&r.value))+
    '; Disallow lines '+positions(chosen.filter(r=>r.kind==='disallow'&&r.value))+'.');
  const empty=chosen.filter(r=>!r.value);
  if(empty.length)lines.push('Empty rule lines '+positions(empty)+' supply no path pattern.');
  if(!chosen.some(r=>r.value))lines.push('No nonempty path rules in the selected groups.');
  // Compare only selected nonempty literals. Paths remain case-sensitive and private.
  const patterns=new Map();
  for(const rule of chosen){
   if(!rule.value)continue;
   if(!patterns.has(rule.value))patterns.set(rule.value,{allow:[],disallow:[]});
   patterns.get(rule.value)[rule.kind].push(rule);
  }
  const ties=[...patterns.values()].filter(pair=>pair.allow.length&&pair.disallow.length);
  if(ties.length){
   lines.push('Identical patterns with both Allow and Disallow: '+ties.length+'.');
   for(const pair of ties)lines.push('Same pattern: Allow lines '+positions(pair.allow)+'; Disallow lines '+positions(pair.disallow)+'.');
   lines.push('RFC 9309 recommends Allow for equivalent rules. A more specific matching rule can still win.');
  }
 }
 if(specific.some(g=>fallback.includes(g)))lines.push('The selected token and wildcard share a group. Its rules apply to both.');
 if(specific.length&&fallback.some(g=>!specific.includes(g)))lines.push('Specific groups do not inherit rules from a separate wildcard group.');
 for(const g of new Set([...specific,...fallback])){
  const nums=g.agents.map(a=>a.n),seen=new Set(g.agents.map(a=>a.product));
  lines.push('Group at line '+nums[0]+': user-agent lines '+nums.join(', ')+'; '+(g.rules.length?'rule lines '+g.rules.map(r=>r.n).join(', '):'no Allow or Disallow lines')+'.');
  if(seen.size>1&&g.between.length)lines.push('Other directives on lines '+g.between.join(', ')+' did not split this shared group.');
  const rootBlocks=g.rules.filter(r=>r.kind==='disallow'&&r.value==='/').map(r=>r.n);
  if(seen.has('*')&&seen.size>1&&rootBlocks.length)
   lines.push('Shared wildcard group contains Disallow: / on line(s) '+rootBlocks.join(', ')+'. Check whether the block was intended for every agent in this group.');
 }
 if(orphans.length)lines.push('Ignored rule lines before any User-agent: '+orphans.join(', ')+'.');
 return [...lines,'Group review only. Does not match a URL path, check rule precedence for a path, fetch robots.txt, or predict indexing.'].join('\n');
}
const robotsPathFixture={
 origin:'https://shop.example',
 source:'User-agent: *\nDisallow: /\n\nUser-agent: Googlebot\nDisallow: /preview/\nAllow: /preview/public$\nDisallow: /*?draft=*\nDisallow: /sale\nAllow: /sale',
 urls:'/preview/public\n/preview/public?draft=yes\n/sale\n/catalog',
 before:''
};
const robotsBeforeFixture=robotsPathFixture.source.replace('Disallow: /*?draft=*','Allow: /*?draft=*').replace('Allow: /sale','Disallow: /sale');
function repBytes(value){
 return value.replace(/%[a-fA-F\d]{2}|[^\x00-\x7F]/gu,token=>token.startsWith('%')?token.toUpperCase():encodeURIComponent(token));
}
function compileRep(pattern){
 const anchored=pattern.endsWith('$'),body=anchored?pattern.slice(0,-1):pattern;
 const parts=body.split(/\*+/),prefix=parts.shift(),wild=parts.length>0,suffix=anchored&&wild?parts.pop():'';
 return {
  length:pattern.length,
  match(path){
   if(!path.startsWith(prefix))return false;
   if(!wild)return !anchored||path===prefix;
   const end=path.length-suffix.length;
   if(end<prefix.length||!path.endsWith(suffix))return false;
   let cursor=prefix.length;
   for(const part of parts){
    const at=path.indexOf(part,cursor);
    if(at<0||at+part.length>end)return false;
    cursor=at+part.length;
   }
   return true;
  }
 };
}
function compileRobotsPolicy(source){
 const {groups}=parseRobotsGroups(source);
 const specific=groups.filter(g=>g.agents.some(a=>a.product==='googlebot'));
 const selected=specific.length?specific:groups.filter(g=>g.agents.some(a=>a.product==='*'));
 const rules=selected.flatMap(g=>g.rules).filter(r=>r.value);
 if(rules.length>500)throw Error('The selected groups contain more than 500 nonempty rules.');
 const compiled=rules.map(r=>{
  if(r.value.length>2048||/[\s\\]/u.test(r.value)||/%(?![\da-f]{2})/i.test(r.value))
   throw Error('Rule line '+r.n+': use a valid path pattern of up to 2,048 characters, with spaces encoded.');
  let value;
  try{value=repBytes(r.value);}catch{throw Error('Rule line '+r.n+': invalid character in path pattern.');}
  const last=value.lastIndexOf('/');
  const alias=r.kind==='allow'&&value.slice(last).startsWith('/index.htm')?compileRep(value.slice(0,last+1)+'$'):null;
  return {...r,main:compileRep(value),alias};
 });
 const summary=selected.length?(specific.length?'specific':'wildcard')+' (line(s) '+selected.map(g=>g.agents[0].n).join(', ')+').':'none.';
 return {summary,compiled};
}
function matchRobotsPolicy(policy,path){
 let best=0,winner=null,tie=false;
 for(const rule of policy.compiled){
  const matched=rule.main.match(path)?rule.main:rule.alias?.match(path)?rule.alias:null;
  if(!matched||matched.length<best)continue;
  if(matched.length===best&&rule.kind!==winner?.kind)tie=true;
  else if(matched.length>best)tie=false;
  if(matched.length>best||matched.length===best&&rule.kind==='allow'&&winner?.kind!=='allow'){
   winner=rule;best=matched.length;
  }
 }
 return {line:winner?.n,blocked:winner?.kind==='disallow',tie};
}
function evaluateRobotsPaths({origin,source,urls,before}){
 const rawOrigin=String(origin??'').trim(),root=launchUrl(rawOrigin)?new URL(rawOrigin):null;
 if(!root||rawOrigin!==root.origin&&rawOrigin!==root.origin+'/')
  throw Error('Enter the exact robots.txt origin (scheme, host and optional port), with no path or query.');
 const read=(content,label)=>{
  try{return compileRobotsPolicy(content);}catch(error){throw Error(label+': '+error.message);}
 };
 const current=read(source,'Current robots.txt');
 const baseline=String(before??'').replace(/^\uFEFF/,'').trim()?read(before,'Before robots.txt'):null;
 const raw=String(urls??'').replace(/^\uFEFF/,'');
 const list=raw.replace(/(?:\r\n?|\n)+$/,'').split(/\r\n?|\n/);
 if(!raw.trim()||raw.length>160000||list.length>1000)throw Error('Supply up to 1,000 URL rows and 160,000 characters.');
 const results=[];
 for(const [index,item] of list.entries()){
  const href=item.trim(),row=index+1;
  if(!href)continue;
  const absolute=href.startsWith('/')?root.origin+href:href;
  if(absolute.length>4096||!launchUrl(absolute))throw Error('URL row '+row+': use an absolute HTTP(S) URL or slash-led request path without credentials.');
  const url=new URL(absolute);
  if(url.origin!==root.origin){results.push({row,change:'different_origin'});continue;}
  const path=repBytes(url.href.slice(url.origin.length).split('#',1)[0]);
  const after=matchRobotsPolicy(current,path),prior=baseline?matchRobotsPolicy(baseline,path):null;
  const change=prior?(after.blocked===prior.blocked?(after.blocked?'still_blocked':'still_allowed'):
   after.blocked?'newly_blocked':'newly_allowed'):after.blocked?'blocked':'allowed';
  results.push({row,change,after,prior});
 }
 if(!results.length)throw Error('Enter at least one URL or request path.');
 return {results,current,baseline};
}
function robotsPathReview(input){
 const {results,current,baseline}=evaluateRobotsPaths(input);
 const describe=match=>match.line?(match.blocked?'blocked by Disallow on line ':'allowed by Allow on line ')+match.line+
  (match.tie?' (equal-length Allow wins)':''):'no matching restriction';
 const skipped=results.filter(r=>r.change==='different_origin'),checked=results.length-skipped.length;
 const skippedRows=skipped.map(r=>'URL row '+r.row+': not checked (different origin).');
 if(baseline){
  const blocked=results.filter(r=>r.change==='newly_blocked'),allowed=results.filter(r=>r.change==='newly_allowed');
  const stillBlocked=results.filter(r=>r.change==='still_blocked').length;
  const changes=[...blocked,...allowed].map(r=>'URL row '+r.row+': '+r.change.replace('_',' ')+
   ' (before: '+describe(r.prior)+'; current: '+describe(r.after)+').');
  const shown=[...changes,...skippedRows];
  return ['Before Googlebot groups: '+baseline.summary,'Current Googlebot groups: '+current.summary,
   'Checked: '+checked+'; newly blocked: '+blocked.length+'; newly allowed: '+allowed.length+
   '; still blocked: '+stillBlocked+'; still allowed: '+(checked-blocked.length-allowed.length-stillBlocked)+'; different origin: '+skipped.length+'.',
   ...shown.slice(0,100),...(shown.length>100?['Only the first 100 findings are shown. Download the CSV for all findings.']:[])].join('\n');
 }
 const allowed=results.filter(r=>r.change==='allowed'),blocked=results.filter(r=>r.change==='blocked');
 const format=r=>'URL row '+r.row+': '+describe(r.after)+'.';
 const rows=[...results.filter(r=>r.change!=='allowed').map(r=>r.after?format(r):'URL row '+r.row+': not checked (different origin).'),...allowed.map(format)];
 return ['Googlebot groups: '+current.summary,'Checked: '+checked+'; allowed: '+allowed.length+'; blocked: '+blocked.length+'; different origin: '+skipped.length+'.',
  ...rows.slice(0,100),...(rows.length>100?['Only the first 100 rows are shown (blocked and skipped first).']:[])].join('\n');
}
function robotsPathCsv(input){
 const {results}=evaluateRobotsPaths(input);
 const retained=new Set(['blocked','newly_blocked','newly_allowed','different_origin']);
 return ['url_row,finding,before_rule_line,current_rule_line',
  ...results.filter(r=>retained.has(r.change)).map(r=>[r.row,r.change,r.prior?.line??'',r.after?.line??''].join(','))].join('\r\n')+'\r\n';
}
const robotsFetchFixture='200\n403\n429\n502\nnetwork-error';
const robotsMimePair='200 text/html; charset=utf-8\n200 text/plain; charset=utf-8';
function robotsFetchReview({observations}){
 const source=String(observations??'').trimEnd(),lines=source.split(/\r?\n/),results=[],kinds=new Set();
 if(!source.trim()||lines.length>100||source.length>4000)throw Error('Enter 1 to 100 saved robots.txt observations, one per line.');
 for(const [i,raw] of lines.entries()){
  const value=raw.trim().toLowerCase();
  const typed=/^([2-5]\d\d)[ \t]+([a-z][a-z0-9.+_-]*\/[a-z0-9][a-z0-9.+_-]*)(?:[ \t]*;[ \t]*charset[ \t]*=[ \t]*(?:"[a-z0-9._-]+"|[a-z0-9._-]+))?$/.exec(value);
  const s=typed?typed[1]:value.replace(/^http\/(?:1\.[01]|[23](?:\.0)?) ([2-5]\d\d)(?: [^\r\n]*)?$/,'$1');
  if(!s)continue;
  let kind,note;
  if(s==='network-error'){kind='network';note='No HTTP response. Google generally pauses crawling for DNS or network fetch failures and does not fall back to cached rules.';}
  else if(typed&&s[0]==='2'&&s!=='204'&&s!=='205'){
   if(['text/html','application/xhtml+xml'].includes(typed[2])){
    kind='html';note='HTML content type. Check for a fallback page or a rewrite to index.html. Inspect the saved body before treating this as a rules file.';
   }else if(typed[2]==='text/plain'){
    kind='success';note='Plain text declared. Confirm that the body is the intended robots.txt; the media type does not verify the rules.';
   }else{
    kind='unexpected';note='Unexpected content type for robots.txt. Check for a plain-text response and inspect the saved body.';
   }
  }
  else if(/^2\d\d$/.test(s)){kind='success';note='Successful response. Review the actual received body; status alone does not prove a valid or permissive robots.txt.';}
  else if(s==='304'){kind='revalidation';note='Not Modified. Check the cached response this request validated; do not treat it as a new rules file or redirect.';}
  else if(/^3\d\d$/.test(s)){kind='redirect';note='Unresolved 3xx response. Capture the final response and verify the redirect chain separately.';}
  else if(s==='429'||/^5\d\d$/.test(s)){kind='temporary';note='Fetch error. Google may pause crawling, then rely on a previous good copy depending on failure duration and cache.';}
  else if(/^4\d\d$/.test(s)){kind='missing';note='Google treats this as no valid robots.txt; this is not evidence of a Disallow rule.';}
  else throw Error('Line '+(i+1)+': use an HTTP status from 200 to 599, or network-error. Do not paste URLs or full headers.');
  kinds.add(kind);
  results.push('Line '+(i+1)+' ('+s+'): '+note);
 }
 return [kinds.size>1?'Mixed robots.txt fetch outcomes. Compare the same scheme, host, and port from each observation.':'One robots.txt outcome class in the supplied observations.',
  ...results,'Saved responses only. This cannot tell which response Google fetched, which rules are cached, or whether a URL is indexed.'].join('\n');
}
const canonicalDocs='https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls';
const canonicalExample={
 url:'https://shop.example/products/rug',
 html:'https://shop.example/\nhttps://shop.example/products/rug',
 links:'Link: <https://shop.example/products/rug>; rel="canonical", </style.css>; rel=preload; title="CSS, stable"'
};
const normalizeCanonicalExample=(key,value)=>String(value).trim().replace(/\r\n/g,'\n');
const enquiry='https://shop.example/product-enquiry',withProduct=enquiry+'?product=abc';
const enquiryLink='<'+enquiry+'>; rel="canonical"';
const canonicalDemos={
  queryConflict:{url:withProduct,html:withProduct,links:enquiryLink},
  queryAligned:{url:withProduct,html:enquiry,links:enquiryLink}
};
const canonicalSamples=[canonicalExample,...Object.values(canonicalDemos)];
const isCanonicalSample=(key,value)=>canonicalSamples.some(sample=>normalizeCanonicalExample(key,value)===sample[key]);
const httpToken="[!#$%&'*+.^_`|~0-9A-Za-z-]+";
const relationParam=new RegExp('^;[ \\t]*('+httpToken+')(?:[ \\t]*=[ \\t]*("(?:[^"\\\\\\r\\n]|\\\\[^\\r\\n])*"|'+httpToken+'))?');
function webTarget(ref,base){
 if(!ref||/[\s<>"\\\x00-\x1f\x7f]/u.test(ref)||/%(?![0-9a-f]{2})/i.test(ref)||
    ((!base||/^[a-z][a-z0-9+.-]*:/i.test(ref))&&!/^https?:\/\/[^/]/i.test(ref))||ref.startsWith('///'))return null;
 try{const u=new URL(ref,base);return /^https?:$/.test(u.protocol)&&!u.username&&!u.password?u:null;}catch{return null;}
}
const sitemapAuditSample={
 urls:'https://shop.example/products/rug\nhttps://shop.example/old-lamp\nhttps://shop.example/collections/duplicate\nhttps://shop.example/uncaptured',
 capture:'listed_url\tfirst_status\tfinal_url\tcanonical_url\nhttps://shop.example/products/rug\t200\t\thttps://shop.example/products/rug\nhttps://shop.example/old-lamp\t301\thttps://shop.example/products/lamp\t\nhttps://shop.example/collections/duplicate\t200\t\thttps://shop.example/collections/all'
};
const sitemapListHeader='listed_url\tfirst_status\tfinal_url\tcanonical_url';
const migrationNew='https://docs.example/guides/setup/',migrationOld='https://docs.example/2024/setup/',
 migrationControl='https://docs.example/guides/control/';
const sitemapMigration={
 urls:migrationNew+'\n'+migrationControl,
 capture:sitemapListHeader+'\n'+migrationOld+'\t301\t'+migrationNew+'\t\n'+
   migrationNew+'\t200\t\t'+migrationOld+'\n'+migrationControl+'\t200\t\t'+migrationControl
};
sitemapMigration.fixed=sitemapMigration.capture.replace(migrationNew+'\t200\t\t'+migrationOld,migrationNew+'\t200\t\t'+migrationNew);
const expectedStatic='https://bakery.example/menu',expectedDynamic=expectedStatic+'/rye',
 expectedRedirect='https://bakery.example/old-menu';
const sitemapCoverage={
 urls:expectedStatic,
 capture:sitemapListHeader+'\n'+expectedStatic+'\t200\t\t'+expectedStatic
  +'\n'+expectedDynamic+'\t200\t\t'+expectedDynamic+'\n'+expectedRedirect+'\t301\t'+expectedStatic+'\t',
 required:expectedStatic+'\n'+expectedDynamic,
};
const sitemapCoverageFixed={...sitemapCoverage,urls:sitemapCoverage.required};
const sitemapAuditNormalize=value=>String(value??'').replace(/^\uFEFF/,'').trimEnd().replace(/\r\n/g,'\n');
const isSitemapAuditExample=(key,value)=>({
 urls:[sitemapAuditSample.urls,sitemapMigration.urls,sitemapCoverage.urls,sitemapCoverageFixed.urls],
 capture:[sitemapAuditSample.capture,sitemapMigration.capture,sitemapMigration.fixed,sitemapCoverage.capture].map(sitemapAuditNormalize),
 required:['',sitemapCoverage.required],
}[key]??[]).includes(sitemapAuditNormalize(value));
function readSitemapEntries(xml,kind){
 if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('Use standard sitemap XML without a document type or custom entities.');
 const doc=new DOMParser().parseFromString(xml,'application/xml'),root=doc.documentElement,ns='http://www.sitemaps.org/schemas/sitemap/0.9';
 const index=kind==='sitemapindex',entry=index?'sitemap':'url',label=index?'index':'urlset';
 if(root?.localName!==kind||root.namespaceURI!==ns)throw Error(index?'Choose a well-formed sitemapindex XML, not an individual sitemap.':'Choose a well-formed sitemap urlset XML, not a sitemap index. Download a child sitemap if needed.');
 const values=[];
 for(const url of root.children){
  if(url.namespaceURI!==ns)continue;
  if(url.localName!==entry)throw Error('Unexpected sitemap element in the '+label+'.');
  const locs=[...url.children].filter(node=>node.namespaceURI===ns&&node.localName==='loc');
  if(locs.length!==1||locs[0].childElementCount)throw Error('Each sitemap entry must have one text-only loc.');
  const value=locs[0].textContent.trim();
  if(!webTarget(value)||value.includes('#'))throw Error('Sitemap entry '+(values.length+1)+': use an absolute HTTP(S) loc without credentials or a fragment.');
  if(values.length>=2000)throw Error('Use up to 2,000 entries. For a larger sitemap paste the URL subset you want to audit.');
  values.push(value);
 }
 if(!values.length)throw Error('No sitemap URL entries were found.');
 return values.join('\n');
}
const readSitemapUrlset=xml=>readSitemapEntries(xml,'urlset');
const lastmodHeader='url\tlastmod';
const lastmodExample={
 before:lastmodHeader+'\nhttps://shop.example/a\t2026-10-01\nhttps://shop.example/b\t2026-10-02\nhttps://shop.example/c\t2026-10-03',
 after:lastmodHeader+'\nhttps://shop.example/a\t2026-12-01\nhttps://shop.example/b\t2026-12-01\nhttps://shop.example/c\t2026-12-01',
 unchanged:'https://shop.example/a\nhttps://shop.example/b'
};
function parseSitemapLastmod(value){
 const match=/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:\d{2}))?$/.exec(value);
 if(!match)return null;
 const [,yr,mo,day,h,min,sec,frac,tz]=match,y=Number(yr),m=Number(mo),d=Number(day);
 const max=[31,y%4===0&&(y%100!==0||y%400===0)?29:28,31,30,31,30,31,31,30,31,30,31];
 if(!y||!max[m-1]||d<1||d>max[m-1])return null;
 if(!tz)return {kind:'day',value:value.slice(0,10)};
 if(+h>23||+min>59||Number(sec??0)>59||tz!=='Z'&&(Number(tz.slice(1,3))>23||Number(tz.slice(4))>59))return null;
 const epoch=Date.parse(value.slice(0,16)+':'+(sec||'00')+tz);
 if(!Number.isFinite(epoch))return null;
 return {kind:'time',value:BigInt(epoch)*1000000n+BigInt((frac||'').padEnd(9,'0'))};
}
function readLastmodRows(text,source){
 const raw=String(text??'').replace(/^\uFEFF/,''),lines=raw.split(/\r?\n/);
 if(raw.length>160000||lines.length>2002||lines.shift()!==lastmodHeader)
  throw Error(source+': use the example TSV header and up to 2,000 URL rows.');
 const map=new Map();
 for(const [i,row] of lines.entries()){
  if(!row.trim())continue;
  const line=i+2,cells=row.split('\t').map(s=>s.trim());
  const loc=cells[0],url=webTarget(loc);
  if(cells.length!==2||!url||loc.length>4096||loc.includes('#'))throw Error(source+' line '+line+': use an absolute HTTP(S) URL and a lastmod cell, which may be empty.');
  if(map.has(url.href))throw Error(source+' line '+line+': repeated URL.');
  map.set(url.href,{line,value:cells[1]});
 }
 if(!map.size)throw Error(source+': supply at least one URL row.');
 return map;
}
function readLastmodSitemap(xml){
 if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('Use standard sitemap XML without a document type or custom entities.');
 const root=new DOMParser().parseFromString(xml,'application/xml').documentElement,ns='http://www.sitemaps.org/schemas/sitemap/0.9';
 if(root?.localName!=='urlset'||root.namespaceURI!==ns)throw Error('Open a well-formed child sitemap urlset, not a sitemap index.');
 const rows=[lastmodHeader];
 for(const entry of root.children){
  if(entry.namespaceURI!==ns)continue;
  if(entry.localName!=='url')throw Error('Unexpected sitemap element in the urlset.');
  const children=[...entry.children].filter(el=>el.namespaceURI===ns);
  const locs=children.filter(el=>el.localName==='loc'),mods=children.filter(el=>el.localName==='lastmod');
  if(locs.length!==1||mods.length>1||[...locs,...mods].some(el=>el.childElementCount))throw Error('Each URL entry must have one text-only loc and at most one text-only lastmod.');
  const values=[locs[0].textContent.trim(),mods[0]?.textContent.trim()||''];
  if(values.some(s=>/[\r\n\t]/.test(s)))throw Error('Loc and lastmod must be single-line values.');
  rows.push(values.join('\t'));
  if(rows.length>2001)throw Error('Use a subset of up to 2,000 URL entries.');
 }
 const out=rows.join('\n');
 readLastmodRows(out,'Sitemap extract');
 return out;
}
const rebuildDates=(a,b)=>[lastmodHeader,'https://snapshot.example/one\t'+a,'https://snapshot.example/two\t'+b,'https://snapshot.example/three\t2026-12-10'].join('\n');
const publishedDates=rebuildDates('2026-12-14','2026-12-15');
function lastmodRollback(first,last){
 if(first.kind==='day'){
  const days=(Date.parse(first.value)-Date.parse(last.value))/86400000;
  return days+(days===1?' calendar day':' calendar days');
 }
 const ns=first.value-last.value;
 const fraction=String(ns%1000000000n).padStart(9,'0').replace(/0+$/,'');
 return String(ns/1000000000n)+(fraction?'.'+fraction:'')+(ns===1000000000n?' second':' seconds');
}
const rebuildTrials={
 offsets:{
  before:rebuildDates('2026-12-11T00:00:00+02:00','2026-12-10T22:00:00.125000002Z'),
  after:rebuildDates('2026-12-10T22:00:00Z','2026-12-11T00:00:00.125000001+02:00').replace(/2026-12-10$/,'2026-12-10T00:00:00Z'),
  unchanged:''
 },
 rollback:{before:publishedDates,after:rebuildDates('','2026-12-07'),unchanged:''},
 restored:{before:publishedDates,after:publishedDates,unchanged:''}
};
function reviewLastmod({before,after,unchanged},changes=[]){
 const old=readLastmodRows(before,'Before'),next=readLastmodRows(after,'After'),same=new Set();
 const notes=String(unchanged??'');
 if(notes.length>160000||notes.split(/\r?\n/).length>2001)throw Error('Use up to 2,000 independently verified unchanged URLs.');
 for(const [i,row] of notes.split(/\r?\n/).entries()){
  const s=row.trim();if(!s)continue;
  const u=webTarget(s);
  if(!u||s.length>4096||s.includes('#'))throw Error('Unchanged line '+(i+1)+': expected an absolute HTTP(S) URL.');
  same.add(u.href);
 }
 let shared=0,changed=0,unverified=0,unchangedChanged=0,advanced=0,absentBoth=0;
 const findings=[],newValues=new Set();
 let lost=0,gained=0,older=0;
 for(const [key,a] of old)if(!next.has(key))changes.push([a.line,'','url_removed']);
 for(const [key,b] of next){
  const a=old.get(key);
  if(!a){changes.push(['',b.line,'url_added']);continue;}
  const record=code=>changes.push([a.line,b.line,code]);
  shared++;
  const label='Before line '+a.line+' / after line '+b.line+': ';
  if(!a.value&&!b.value){absentBoth++;continue;}
  const first=parseSitemapLastmod(a.value),last=parseSitemapLastmod(b.value);
  if(!first||!last||first.kind!==last.kind){
   unverified++;
   if(first&&!b.value){lost++;record('lastmod_removed');findings.push(label+'lastmod removed; URL still present.');}
   else if(!a.value&&last){gained++;record('lastmod_added');findings.push(label+'lastmod added to an existing URL.');}
   else if(first&&last){record('not_comparable');findings.push(label+'date vs timestamp: no time zone or time of day for the date; direction unknown.');}
   else {record('not_comparable');findings.push(label+'unsupported or different-precision lastmod; change direction not verified.');}
   continue;
  }
  if(first.value===last.value)continue;
  changed++;
  if(last.value>first.value){advanced++;record('lastmod_advanced');}
  else {older++;record('lastmod_older');findings.push(label+'lastmod moved backward by '+lastmodRollback(first,last)+'.');}
  newValues.add(last.kind+':'+last.value);
  if(same.has(key)){unchangedChanged++;record('changed_on_unchanged_page');findings.push(label+'lastmod changed on a URL supplied as content-unchanged.');}
 }
 const out=['Shared URLs: '+shared+'; changed comparable dates: '+changed+'; not comparable: '+unverified+'; changed despite unchanged evidence: '+unchangedChanged+'.',
  'Before-only URLs: '+(old.size-shared)+'; after-only URLs: '+(next.size-shared)+'.'];
 if(lost||gained||older)out.push('Shared URLs: dates removed: '+lost+'; dates added: '+gained+'; moved backward: '+older+'.');
 if(absentBoth)out.push('Shared URLs without lastmod in either snapshot: '+absentBoth+'.');
 if(advanced>=3&&advanced===shared&&newValues.size===1)
  out.push('Every shared URL advanced to one lastmod value. Check for a deploy timestamp; uniform dates alone are not proof.');
 return [...out,...findings,'Compares saved snapshots only. Change significance and index behavior are not inferred.'].join('\n');
}
const hreflangHeader='page_url\threflang\talternate_url';
const hreflangSample=hreflangHeader+'\n'+[
 ['https://example.invalid/en/','en','https://example.invalid/en/'],
 ['https://example.invalid/en/','zh-CN','https://example.invalid/zh/'],
 ['https://example.invalid/en/','fr','https://example.invalid/fr/'],
 ['https://example.invalid/zh/','zh-CN','https://example.invalid/zh/']
].map(row=>row.join('\t')).join('\n');
function fallbackSample(split){
 const en='https://example.invalid/en/',es='https://example.invalid/es/';
 const rows=[en,es].flatMap(page=>[[page,'en',en],[page,'es',es],[page,'x-default',split?page:en]]);
 return {urls:hreflangHeader+'\n'+rows.map(row=>row.join('\t')).join('\n')};
}
function absoluteHreflangUrl(value,where){
 const url=webTarget(value);
 if(!url||value.length>4096||value.includes('#'))throw Error(where+': expected an absolute HTTP(S) URL without credentials or a fragment.');
 return url.href;
}
function auditHreflang({urls}){
 const raw=String(urls??'').replace(/^\uFEFF/,'');
 const lines=raw.split(/\r?\n/);
 if(raw.length>160000||lines.length>2002||lines.shift()!==hreflangHeader)
  throw Error('Use the example TSV header and up to 2,000 declaration rows (160,000 characters).');
 const pages=new Map();
 for(const [i,row] of lines.entries()){
  if(!row.trim())continue;
  const line='TSV line '+(i+2),cells=row.split('\t').map(s=>s.trim());
  if(cells.length!==3)throw Error(line+': expected three tab-separated fields.');
  const [page,lang,dest]=cells,url=absoluteHreflangUrl(page,line);
  if(!pages.has(url))pages.set(url,{index:pages.size+1,byTarget:new Map(),byLabel:new Map()});
  const group=pages.get(url);
  if(!lang&&!dest)continue;
  const key=lang.toLowerCase();
  if(!/^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$|^x-default$/.test(key))
   throw Error(line+': supply a language tag or x-default; full language-code validation is outside this check.');
  const target=absoluteHreflangUrl(dest,line);
  if(!group.byTarget.has(target))group.byTarget.set(target,new Set());
  if(!group.byLabel.has(key))group.byLabel.set(key,new Set());
  const targetLabels=group.byTarget.get(target);
  targetLabels.add(key);group.byLabel.get(key).add(target);
 }
 if(!pages.size)throw Error('Supply at least one saved page in the extract.');
 const referenced=new Set();
 for(const group of pages.values())for(const to of group.byTarget.keys())referenced.add(to);
 let selfMissing=0,noReturn=0,wrongLabel=0,unverified=0,conflicting=0;
 const findings=[];
 if(!referenced.size)findings.push('No hreflang alternates in the supplied pages. There are no return links to assess.');
 for(const [url,group] of pages){
  const where='Page '+group.index,self=group.byTarget.get(url);
  if(!self&&(group.byTarget.size||referenced.has(url))){selfMissing++;findings.push(where+': no self-reference in the supplied annotations.');}
  for(const targets of group.byLabel.values())if(targets.size>1){
   conflicting++;findings.push(where+': one hreflang label points to several targets.');
  }
  for(const [target,labels] of group.byTarget){
   if(target===url)continue;
   const peer=pages.get(target);
   if(!peer){unverified++;findings.push(where+': alternate not present in this capture; return not verified.');continue;}
   const back=peer.byTarget.get(url);
   if(!back){noReturn++;findings.push(where+' → page '+peer.index+': no return link in the supplied annotations.');continue;}
   // A fallback is optional. Compare only reciprocal pages, once per pair;
   // don't infer one default across unrelated language sets in the same file.
   if(group.index<peer.index){
    const left=group.byLabel.get('x-default'),right=peer.byLabel.get('x-default');
    if(left?.size===1&&right?.size===1&&!right.has(left.values().next().value))
     findings.push(where+' ↔ page '+peer.index+': different x-default targets. Check which fallback this pair should share.');
    else if((left?.size===1&&!right)||(right?.size===1&&!left))
     findings.push(where+' ↔ page '+peer.index+': only page '+(left?group:peer).index+' declares x-default. Check whether this is intentional.');
   }
   const selfLanguages=self?[...self].filter(label=>label!=='x-default'):[];
   const peerLanguages=[...(peer.byTarget.get(target)||[])].filter(label=>label!=='x-default');
   if((selfLanguages.length&&![...back].some(label=>selfLanguages.includes(label)))||
      ([...labels].some(label=>label!=='x-default')&&peerLanguages.length&&
       ![...labels].some(label=>peerLanguages.includes(label)))){
    wrongLabel++;findings.push(where+' ↔ page '+peer.index+': a link to the peer exists but its language label differs from the target’s language self-reference.');
   }
  }
 }
 return ['Pages: '+pages.size+'; missing self: '+selfMissing+'; missing return: '+noReturn+'; return/target label review: '+wrongLabel+'; not verified: '+unverified+'; conflicting labels: '+conflicting+'.',
  ...findings,'Saved annotations only. Page numbers follow first appearance. Does not fetch targets or verify indexing.'].join('\n');
}
async function readHreflangBatch(files,stale=()=>false){
 const limit=2097152;
 if(!files.length||files.length>20||files.some(f=>!f.size)||files.reduce((n,f)=>n+f.size,0)>limit)
  throw Error('Choose 1–20 nonempty sitemap files totaling at most 2 MiB.');
 const seen=new Set(),rows=[hreflangHeader];
 let remaining=limit;
 for(const [i,file] of files.entries()){
  const bytes=await file.arrayBuffer();
  if(stale())return '';
  const magic=new Uint8Array(bytes,0,Math.min(bytes.byteLength,2));
  let stream=new Blob([bytes]).stream();
  if(magic[0]===31&&magic[1]===139){
   if(!globalThis.DecompressionStream)throw Error('Decompress gzip locally before opening these files.');
   stream=stream.pipeThrough(new DecompressionStream('gzip'));
  }
  const reader=stream.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
  let xml='';
  try{
   for(;;){
    const {done,value}=await reader.read();
    if(stale())return '';
    if(done)break;
    remaining-=value.byteLength;
    if(remaining<0)throw Error();
    xml+=decoder.decode(value,{stream:true});
   }
   xml+=decoder.decode();
  }catch{
   throw Error(remaining<0?'Combined XML exceeds 2 MiB after decompression.':'File '+(i+1)+': check UTF-8 encoding and gzip integrity.');
  }finally{void reader.cancel().catch(()=>{});}
  try{appendHreflangUrlset(xml,rows,seen);}
  catch(error){throw Error('File '+(i+1)+': '+error.message);}
 }
 return checkedHreflangRows(rows);
}
function checkedHreflangRows(rows){
 const result=rows.join('\n');
 auditHreflang({urls:result});
 return result;
}
function readHreflangUrlset(xml){
 const rows=[hreflangHeader];
 appendHreflangUrlset(xml,rows,new Set());
 return checkedHreflangRows(rows);
}
function appendHreflangUrlset(xml,rows,seen){
 if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('Use standard sitemap XML without a document type or custom entities.');
 const doc=new DOMParser().parseFromString(xml,'application/xml'),root=doc.documentElement;
 const ns='http://www.sitemaps.org/schemas/sitemap/0.9',xhtml='http://www.w3.org/1999/xhtml';
 if(root?.localName!=='urlset'||root.namespaceURI!==ns)throw Error('Open one well-formed sitemap urlset file, not a sitemap index.');
 const before=seen.size;
 for(const entry of root.children){
  if(entry.namespaceURI!==ns)continue;
  if(entry.localName!=='url')throw Error('Unexpected sitemap element in the urlset.');
  const locs=[...entry.children].filter(el=>el.namespaceURI===ns&&el.localName==='loc');
  if(locs.length!==1||locs[0].childElementCount)throw Error('Each sitemap entry must have one text-only loc.');
  const url=locs[0].textContent.trim(),key=absoluteHreflangUrl(url,'Sitemap page '+(seen.size+1));
  if(seen.has(key))throw Error('The sitemap repeats a page loc. Separate duplicate page records before checking reciprocal annotations.');
  seen.add(key);
  let links=0;
  for(const el of entry.children){
   if(el.namespaceURI!==xhtml||el.localName!=='link'||el.getAttribute('rel')?.toLowerCase()!=='alternate')continue;
   const lang=el.getAttribute('hreflang')?.trim(),href=el.getAttribute('href')?.trim();
   if(!lang||!href||/[\t\r\n]/.test(lang)||/[\t\r\n]/.test(href))throw Error('Sitemap page '+seen.size+': alternate links need both hreflang and href.');
   rows.push([url,lang,href].join('\t'));links++;
   if(rows.length>2001)throw Error('Use a set of related pages with up to 2,000 declaration rows.');
  }
  if(!links)rows.push(url+'\t\t');
  if(rows.length>2001)throw Error('Use a set of related pages with up to 2,000 declaration rows.');
 }
 if(seen.size===before)throw Error('Supply at least one page in each sitemap.');
}
const sitemapIndexSample={
 index:'https://shop.example/sitemaps/index.xml',
 urls:'https://shop.example/sitemaps/products.xml.gz\nhttps://shop.example/archive/sitemap.xml\nhttps://other.example/products.xml\nhttps://shop.example/sitemaps/sections-index.xml\nhttps://shop.example/sitemaps/products.xml.gz',
 nested:'https://shop.example/sitemaps/sections-index.xml'
};
function sitemapIndexPlacement({index,urls,nested}){
 const parse=input=>{
  const value=input.trim();
  return value.length<=4096&&!value.includes('#')?webTarget(value):null;
 };
 const parent=parse(String(index??'')),list=String(urls??''),known=String(nested??'');
 if(!parent)throw Error('Enter the final absolute sitemap index URL, without credentials or a fragment.');
 if(!list.trim()||list.length>160000||known.length>160000||[list,known].some(s=>s.split(/\r?\n/).length>2001))
  throw Error('Use 1–2,000 child sitemap locs and up to 2,000 known index URLs.');
 const dir=parent.pathname.slice(0,parent.pathname.lastIndexOf('/')+1),indexChildren=new Set(),seen=new Map(),findings=[];
 let reviewed=0;
 for(const [i,line] of known.split(/\r?\n/).entries()){
  if(!line.trim())continue;
  const u=parse(line);
  if(!u)throw Error('Known index row '+(i+1)+': use an absolute HTTP(S) URL without credentials or a fragment.');
  indexChildren.add(u.href);
 }
 for(const [i,line] of list.split(/\r?\n/).entries()){
  if(!line.trim())continue;
  const at='Child row '+(i+1),u=parse(line);
  if(!u){reviewed++;findings.push(at+': invalid absolute HTTP(S) location.');continue;}
  const flags=[];
  if(seen.has(u.href))flags.push('duplicate of row '+seen.get(u.href));
  else seen.set(u.href,i+1);
  if(u.href===parent.href)flags.push('index references itself');
  else if(indexChildren.has(u.href))flags.push('confirmed nested index from the supplied list');
  if(u.origin!==parent.origin)flags.push('different scheme, host, or port; review cross-site submission');
  else if(!u.pathname.startsWith(dir))flags.push('outside the index directory');
  if(flags.length){reviewed++;findings.push(at+': '+flags.join('; ')+'.');}
 }
 const extra=[...indexChildren].filter(u=>!seen.has(u)).length;
 return ['Review: '+reviewed+' child row(s); supplied index URL(s) not listed as children: '+extra+'.',...findings,
  'Checks saved references only. A .xml or .gz name does not prove a child is a sitemap, and cross-site authorization is not verified.'].join('\n');
}
function sitemapCaptureURL(input,where){
 const value=input.trim(),url=webTarget(value);
 if(value.length>4096||!url||value.includes('#'))throw Error(where+': use an absolute HTTP(S) URL without credentials or a fragment.');
 return url.href;
}
function sitemapRequiredRows(raw){
 const text=String(raw??'').replace(/^\uFEFF/,'').replace(/\r?\n$/,'');
 if(text.length>160000)throw Error('Limit the approved URL list to 160,000 characters.');
 const rows=text.split(/\r?\n/);
 if(rows.length>2000)throw Error('Use at most 2,000 lines in the approved URL list.');
 const approved=new Map();
 for(const [i,row] of rows.entries()){
  if(!row.trim())continue;
  const at='Required line '+(i+1),key=sitemapCaptureURL(row,at);
  if(approved.has(key))throw Error(at+': repeated required URL; keep one line per approved URL.');
  approved.set(key,i+1);
 }
 return approved;
}
function reviewSitemapCapture({urls,capture,required}){
 const [list,table,expect]=[urls,capture,required].map(value=>String(value??'').replace(/^\uFEFF/,''));
 if(!list.trim()||[list,table,expect].some(value=>value.length>160000))throw Error('Enter one sitemap URL extract and one tab-separated response extract, up to 160,000 characters per input.');
 const urlRows=list.split(/\r?\n/),captureRows=table.split(/\r?\n/);
 if(urlRows.length>2001||captureRows.length>2002)throw Error('Use a batch of up to 2,000 rows from each source; keep matching URLs in the extracts.');
 if(captureRows.shift()!==sitemapListHeader)throw Error('Use the four TSV columns shown in the example, in the same order.');
 const exact=sitemapCaptureURL;
 const seen=new Map(),observed=new Map();
 for(const [i,row] of captureRows.entries()){
  if(!row.trim())continue;
  const at='Capture line '+(i+2),cols=row.split('\t');
  if(cols.length!==4||!/^[2-5]\d\d$/.test(cols[1].trim()))throw Error(at+': expected four tab-separated cells and HTTP status 200–599.');
  const [url,code,final,canonical]=cols;
  const key=exact(url,at);
  if(observed.has(key))throw Error(at+': repeated listed URL in capture. Use one observation per listed URL.');
  observed.set(key,{code:code.trim(),final:final.trim()?exact(final,at):'',canonical:canonical.trim()?exact(canonical,at):'',line:i+2});
 }
 let match=0,attention=0,missing=0;
 const details=[],findings=[];
 const emit=(sitemapRow,captureLine,code,detail)=>{findings.push([sitemapRow,captureLine,code]);details.push(detail);};
 for(const [i,row] of urlRows.entries()){
  if(!row.trim())continue;
  const at='Sitemap row '+(i+1),key=exact(row,at);
  if(seen.has(key)){attention++;emit(i+1,'','duplicate_sitemap_url',at+': duplicate of sitemap row '+seen.get(key)+'.');continue;}
  seen.set(key,i+1);
  const item=observed.get(key);
  if(!item){missing++;emit(i+1,'','missing_capture',at+': no matching capture.');continue;}
  const from=at+' / capture line '+item.line+': ';
  if(/^(?:301|302|303|307|308)$/.test(item.code)||(item.final&&item.final!==key)){
   attention++;emit(i+1,item.line,'redirect_or_changed_final',from+'redirect or changed final URL.');continue;
  }
  if(item.code!=='200'){attention++;emit(i+1,item.line,'non_200',from+'first response was HTTP '+item.code+', not 200.');continue;}
  if(!item.canonical){missing++;emit(i+1,item.line,'missing_canonical',from+'no canonical URL supplied; not verified.');continue;}
  if(item.canonical!==key){attention++;emit(i+1,item.line,'canonical_mismatch',from+'declared canonical differs from the sitemap URL.');continue;}
  match++;
 }
 const approved=sitemapRequiredRows(expect);
 const extras=[...observed].filter(([url])=>!seen.has(url)&&!approved.has(url));
 for(const [,item] of extras)findings.push(['',item.line,'capture_only']);
 let unlisted=0;
 for(const [key,line] of approved){
  if(seen.has(key))continue;
  unlisted++;
  const observation=observed.get(key);
  findings.push(['',observation?.line??'','required_url_not_listed',line]);
  details.push('Required line '+line+(observation?' / capture line '+observation.line:' (no saved capture)')+': not listed in the supplied sitemap.');
 }
 return {findings,hasRequired:approved.size>0,text:['Match: '+match+'; review: '+attention+'; not verified: '+missing+'; capture-only URLs: '+extras.length+'.',
  ...(approved.size?['Required URLs: '+approved.size+'; listed: '+(approved.size-unlisted)+'; not listed: '+unlisted+'.']:[]),...details,
  'Saved evidence only. Does not fetch URLs, validate index coverage, or pick the canonical Google uses.'].join('\n')};
}
function canonicalHeaders(text){
 const out=[];
 for(const [line,raw] of text.split(/\r?\n/).entries()){
  let source=raw.trim().replace(/^link:[ \t]*/i,'');if(!source)continue;
  let k=0;
  const bad=()=>{throw Error('Link line '+(line+1)+' is not a supported Link field value. Copy only Link headers, one per line.');};
  while(source){
   const target=/^<([^<>]*)>[ \t]*/.exec(source);if(!target)bad();
   source=source.slice(target[0].length);
   const params=new Map();
   while(source.startsWith(';')){
    const p=relationParam.exec(source);if(!p)bad();
    const key=p[1].toLowerCase(),v=p[2];
    if(['anchor','rel'].includes(key)&&(params.has(key)||v===undefined))bad();
    params.set(key,v?.startsWith('"')?v.slice(1,-1).replace(/\\(.)/g,'$1'):v);
    source=source.slice(p[0].length).trimStart();
   }
   k++;
   if((params.get('rel')||'').toLowerCase().split(/[ \t]+/).includes('canonical'))
    out.push({source:'link',line:line+1,entry:k,label:'Link line '+(line+1)+', entry '+k,ref:target[1],anchor:params.has('anchor'),alternate:['hreflang','lang','media','type'].some(key=>params.has(key))});
   if(!source)break;
   if(!source.startsWith(','))bad();
   source=source.slice(1).trimStart();
   if(!source)bad();
  }
 }
 return out;
}
function canonicalEvidence({url,html,links}){
 const captured=String(url??'').trim(),htmlText=String(html??''),headers=String(links??'');
 const request=webTarget(captured);
 if(captured.length>4096||!request||captured.includes('#'))throw Error('Enter the final absolute HTTP(S) document URL, without a fragment or credentials.');
 if(htmlText.length>20000||headers.length>40000||htmlText.split('\n').length>100||headers.split('\n').length>100)
  throw Error('Use at most 100 lines per input, with up to 20,000 HTML href and 40,000 Link characters.');
 const candidates=htmlText.split(/\r?\n/).flatMap((raw,i)=>raw.trim()?[{source:'html',line:i+1,entry:'',label:'HTML line '+(i+1),ref:raw.trim()}]:[])
  .concat(canonicalHeaders(headers));
 const groups=new Map(),findings=[],rows=[];
 let accepted=0;
 for(const {source,line,entry,label,ref,anchor,alternate} of candidates){
  const skip=(code,reason)=>{rows.push([source,line,entry,'',code,'']);findings.push(label+': skipped ('+reason+').');};
  if(anchor){skip('anchor_context','anchor changes the link context');continue;}
  if(alternate){skip('alternate_attributes','alternate-style attributes on the canonical link');continue;}
  const target=webTarget(ref,request);
  if(!target||ref.includes('#')){skip('invalid_target','invalid HTTP(S) target or fragment');continue;}
  const notes=[];
  if(!/^https?:\/\//i.test(ref))notes.push('relative reference resolved against the supplied URL');
  if(target.origin!==request.origin)notes.push('different origin');
  if(!groups.has(target.href))groups.set(target.href,groups.size+1);
  accepted++;
  rows.push([source,line,entry,groups.get(target.href),'comparable',target.href===request.href?'yes':'no']);
  findings.push(label+': target '+groups.get(target.href)+(target.href===request.href?' (final document)':'')+(notes.length?' — '+notes.join('; '):'')+'.');
 }
 const result=groups.size>1?'Conflicting canonical targets in the supplied declarations.':
  !groups.size?'No comparable canonical target in the supplied inputs.':
  accepted>1?'Several declarations agree on one target. Review redundant declarations.':'One comparable canonical target in the supplied inputs.';
 return {text:[result,'Comparable declarations: '+accepted+'; distinct targets: '+groups.size+'.',...findings,
  'Capture comparison only. Does not fetch targets, inspect HTML <base>, or predict Google’s selected canonical.'].join('\n'),rows};
}
const argumentsRules=new Set(['max-snippet','max-image-preview','max-video-preview','unavailable_after']);
const robotsExample={
  headers:'HTTP/2 200\ncontent-type: text/html\nx-robots-tag: max-image-preview:none\nx-robots-tag: Googlebot: nofollow, noindex\nx-robots-tag: otherbot: none',
  meta:'robots: index, follow, max-snippet:37'
};
function normalizeRobotsExample(key,value){
  const text=String(value).trim().replace(/\r\n/g,'\n');
  if(key==='headers'){
    const [status,...rest]=text.split('\n');
    return [status?.match(/^[^ ]+ +\d{3}/)?.[0]||status,...rest.filter(line=>/^x-robots-tag:/i.test(line))]
      .map(line=>line.trim().toLowerCase().replace(/\s+/g,' ')).join('\n');
  }
  return text.toLowerCase().split('\n').map(line=>line.trim().replace(/\s+/g,' ')).join('\n');
}
function googleNoindexEvidence({headers,meta}){
  const h=String(headers??'').trimEnd(),m=String(meta??'').trimEnd();
  if(!h||h.length>40000||m.length>10000)throw Error('Supply one saved response header block (up to 40,000 characters), plus optional meta values (up to 10,000).');
  const rows=h.split(/\r?\n/),status=/^HTTP\/(?:1\.[01]|[23](?:\.0)?) ([1-5]\d{2})(?: [^\r\n]*)?$/.exec(rows.shift());
  if(!status||status[1]!=='200')throw Error('Use the final HTTP 200 response header block only, without a redirect chain or body.');
  if(rows.length>250)throw Error('Supply at most 250 lines of response headers.');
  const blocked=[],notes=[];
  let ignored=0,headersSeen=0,metaSeen=0,expiry=false;
  function inspect(value,label,initial,scoped){
    let agent=initial,found=false,expiryArgument=false;
    for(const raw of value.toLowerCase().split(',')){
      let token=raw.trim();
      const named=/^([a-z][a-z0-9_-]*)\s*:\s*(.*)$/.exec(token);
      if(named){
        if(argumentsRules.has(named[1])){
          if(named[1]==='unavailable_after'&&(!agent||agent==='googlebot'))expiry=true;
          expiryArgument=named[1]==='unavailable_after';
          continue;
        }
        if(!scoped)continue;
        agent=named[1]; token=named[2].trim();expiryArgument=false;
        const arg=/^([a-z][a-z0-9_-]*)\s*:/.exec(token)?.[1];
        if(arg){
          if(arg==='unavailable_after'&&agent==='googlebot')expiry=true;
          expiryArgument=arg==='unavailable_after';
          continue;
        }
      }
      // The first comma in a date such as "Wed, 03 Dec ..." does not introduce another rule.
      if(expiryArgument&&/^\d/.test(token)){expiryArgument=false;continue;}
      expiryArgument=false;
      if(!/^(?:noindex|none)$/.test(token))continue;
      if(agent&&agent!=='googlebot')ignored++;
      else found=true;
    }
    if(found)blocked.push(label);
  }
  rows.forEach((line,i)=>{
    const kv=/^([!#$%&'*+.^_`|~0-9A-Za-z-]+):[\t ]*([^\r\n]*)$/.exec(line);
    if(!kv)throw Error('Response line '+(i+2)+': expected one HTTP header per line, without bodies or status lines.');
    if(kv[1].toLowerCase()==='x-robots-tag'){
      headersSeen++;
      inspect(kv[2],'Response line '+(i+2)+' (X-Robots-Tag)',null,true);
    }
  });
  const metaRows=m?m.split(/\r?\n/):[];
  if(metaRows.length>100)throw Error('Supply at most 100 meta value lines.');
  metaRows.forEach((line,i)=>{
    const kv=/^(robots|googlebot(?:-[a-z]+)?):[\t ]*([^<>\r\n]+)$/i.exec(line);
    if(!kv)throw Error('Meta line '+(i+1)+': use a name and its content, such as robots: noindex, follow. Do not paste raw HTML.');
    const name=kv[1].toLowerCase();
    metaSeen++;
    inspect(kv[2],'Meta line '+(i+1)+' ('+name+')',name==='robots'?null:name,false);
  });
  if(ignored)notes.push('Noindex directive(s) for other crawler scopes ignored: '+ignored+'.');
  if(expiry)notes.push('A relevant unavailable_after directive exists; its date was not evaluated.');
  return {blocked,notes,headersSeen,metaSeen};
}
function googleNoindex(input){
  const {blocked,notes,headersSeen,metaSeen}=googleNoindexEvidence(input);
  return [blocked.length?'Explicit noindex restriction found for standalone Google Search.':'No explicit noindex or none directive found for ordinary Googlebot in the supplied values.',
    'X-Robots-Tag lines: '+headersSeen+'; provided meta lines: '+metaSeen+'.',
    ...blocked.map(s=>s+' declares noindex or none.'),...notes,
    'Capture review only. Does not fetch the page or check robots.txt, rendering, canonicals, expiry, or whether Google indexed it.'].join('\n');
}
const crawlNoindexFixture={
 origin:'https://public-demo.example',
 page:'https://public-demo.example/archive/draft-guide',
 source:'User-agent: *\nAllow: /\n\nUser-agent: Googlebot\nDisallow: /archive/',
 headers:'HTTP/2 200\ncontent-type: text/html\nx-robots-tag: Googlebot: noindex',
 meta:'robots: follow',
};
function crawlNoindexReview(input){
 const page=String(input.page??'').trim();
 if(!launchUrl(page)||page.includes('#')||/[\r\n]/.test(page))
  throw Error('Enter one exact final HTTP(S) document URL without a fragment or credentials.');
 const {results}=evaluateRobotsPaths({origin:input.origin,source:input.source,urls:page});
 if(!results[0]?.after)throw Error('The page URL must use the exact same origin as the saved robots.txt.');
 const {blocked,notes}=googleNoindexEvidence(input),result=results[0].after;
 const path=result.blocked?'Googlebot path: blocked by Disallow on robots.txt line '+result.line+'.':
  result.line?'Googlebot path: allowed by Allow on robots.txt line '+result.line+'.':
   'Googlebot path: no matching restriction in the supplied rules.';
 const header=blocked.length?'Saved page: explicit Googlebot noindex in '+blocked.join('; ')+'.':
  'Saved page: no explicit Googlebot noindex in supplied values.';
 const context=result.blocked?(blocked.length?
  'Blocked crawling can prevent discovery of the saved noindex. This is not evidence of removal from search.':
  'A crawl block is not a noindex instruction. This is not evidence of removal from search.'):
  blocked.length?'The saved path rules do not block discovery of this noindex; actual processing is unverified.':
   'These two checks do not establish eligibility or inclusion in search.';
 return [path,header,context,...notes,'Saved public-page evidence only. No live crawl or index check. For private content, use authentication or access control.'].join('\n');
}
globalThis.KitPack=[
  {id:'sitemap-lastmod-change-review',title:'Sitemap Lastmod Change Checker for Rebuilds',zh:'站点地图 lastmod 变更核对：识别全站重写',
   desc:'Compare two sitemap snapshots to see whether rebuilding changed lastmod on unchanged pages. Finds uniform timestamp churn without assuming it is incorrect.',
   zhDesc:'比对两份 sitemap 快照，查找内容未改但 lastmod 被重写的页面。提示全站同一时间戳，但不会仅凭同日期下结论。',
   evidence:['https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap','https://github.com/zivl/djzivlevy/issues/21','https://github.com/rafters-studio/shingle/issues/202'],
   fields:[['before','Before: URL and lastmod TSV',lastmodExample.before,'area'],['after','After: URL and lastmod TSV',lastmodExample.after,'area'],
    ['unchanged','Optional: URLs verified to have no significant content change, one per line',lastmodExample.unchanged,'area']],
   readSitemapUrlset:readLastmodSitemap,
   validateLastmod:value=>Boolean(parseSitemapLastmod(value)),
   normalizeExample:(_key,value)=>String(value).trimEnd().replace(/\r\n/g,'\n'),
   clearExamplePeersWhen(key,value){return this.normalizeExample(key,value)!==this.normalizeExample(key,lastmodExample[key]);},
   preserveEditedExamplePeers:true,
   examplePeerNotice:'Untouched fictional fields were cleared. Use two captured versions of the same sitemap.',
   quickDemos:rebuildTrials,
   isFictionalRun(values){return Object.values(rebuildTrials).some(x=>Object.keys(x).every(k=>this.normalizeExample(k,values[k])===x[k]));},
   run:values=>reviewLastmod(values),
   reviewCsv(values){
    const changes=[];reviewLastmod(values,changes);
    return ['before_row,after_row,change_code',...changes.map(row=>row.join(','))].join('\r\n')+'\r\n';
   },
   expected:'Shared URLs: 3; changed comparable dates: 3; not comparable: 0; changed despite unchanged evidence: 2.\nBefore-only URLs: 0; after-only URLs: 0.\nEvery shared URL advanced to one lastmod value. Check for a deploy timestamp; uniform dates alone are not proof.\nBefore line 2 / after line 2: lastmod changed on a URL supplied as content-unchanged.\nBefore line 3 / after line 3: lastmod changed on a URL supplied as content-unchanged.\nCompares saved snapshots only. Change significance and index behavior are not inferred.'},
  {id:'sitemap-hreflang-return-link-check',title:'Sitemap Hreflang Return Link Checker',zh:'Sitemap hreflang 双向回链检查',
   desc:'Open a saved multilingual sitemap to find missing hreflang return links, missing self-references, and alternate targets not included in the capture.',
   zhDesc:'打开多语言 sitemap，区分 hreflang 缺少双向回链、缺少自引用与目标不在当前核对范围。不请求网页。',
   evidence:['https://developers.google.com/search/docs/specialty/international/localized-versions','https://github.com/GSA/px-benefit-finder/issues/1032','https://github.com/wagtail/guide/issues/525'],
   fields:[['urls','Saved annotation TSV: page_url, hreflang, alternate_url',hreflangSample,'area']],
   quickDemos:{splitDefault:fallbackSample(true),sharedDefault:fallbackSample(false)},
   // The picker accepts 2 MiB XML; auditHreflang separately bounds the extracted TSV.
   isFictionalRun:({urls})=>{
    const [header,...rows]=String(urls).trim().split(/\r?\n/);
    if([true,false].some(split=>fallbackSample(split).urls===[header,...rows].join('\n')))return true;
    const sample=new Set(hreflangSample.split('\n').slice(1));
    return header===hreflangHeader&&rows.length>0&&rows.every(row=>sample.has(row));
   },
   readSitemapUrlset:readHreflangUrlset,readSitemapBatch:readHreflangBatch,maxInputChars:524288,holdFailedFileInputs:true,
   run:auditHreflang,
   expected:'Pages: 2; missing self: 0; missing return: 1; return/target label review: 0; not verified: 1; conflicting labels: 0.\nPage 1 → page 2: no return link in the supplied annotations.\nPage 1: alternate not present in this capture; return not verified.\nSaved annotations only. Page numbers follow first appearance. Does not fetch targets or verify indexing.'},
  {id:'sitemap-index-child-placement-check',title:'Sitemap Index Child Placement and Nested Index Check',zh:'站点地图索引：子文件目录与嵌套核对',
   desc:'Check a saved sitemap index for child URLs outside its directory, duplicates, cross-origin links and known nested indexes. No URLs are fetched.',
   zhDesc:'核对 sitemap 索引的子文件目录、重复和跨站地址，并对照已知子索引找出嵌套。不请求任何 URL。',
   evidence:['https://developers.google.com/search/docs/crawling-indexing/sitemaps/large-sitemaps','https://github.com/Automattic/jetpack/issues/7828','https://github.com/Yoast/wordpress-seo/issues/299'],
   fields:[f('index','Final sitemap index URL',sitemapIndexSample.index),['urls','Child sitemap locs, one per line',sitemapIndexSample.urls,'area'],
    ['nested','Optional: known child URLs whose XML root is sitemapindex, one per line',sitemapIndexSample.nested,'area']],
   readSitemapUrlset:xml=>readSitemapEntries(xml,'sitemapindex'),
   normalizeExample:(_key,value)=>String(value).trimEnd().replace(/\r\n/g,'\n'),
   clearExamplePeersWhen(key,value){return this.normalizeExample(key,value)!==this.normalizeExample(key,sitemapIndexSample[key]);},
   preserveEditedExamplePeers:true,
   examplePeerNotice:'Untouched fictional fields were cleared. Enter your index URL and matching child information.',
   run:sitemapIndexPlacement,
   expected:'Review: 4 child row(s); supplied index URL(s) not listed as children: 0.\nChild row 2: outside the index directory.\nChild row 3: different scheme, host, or port; review cross-site submission.\nChild row 4: confirmed nested index from the supplied list.\nChild row 5: duplicate of row 1.\nChecks saved references only. A .xml or .gz name does not prove a child is a sitemap, and cross-site authorization is not verified.'},
  {id:'sitemap-redirect-canonical-capture-check',title:'Sitemap Redirect and Canonical Capture Checker',zh:'站点地图跳转与 canonical 实测核对',
   desc:'Compare sitemap URLs with a saved crawl capture. Locate redirects, non-200 responses, conflicting canonicals, and unverified rows without fetching links.',
   zhDesc:'比对站点地图 URL 和本地抓取表，定位跳转、非 200、canonical 不一致或缺少证据的条目。不请求链接。',
   evidence:['https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap','https://github.com/brighterwebsites/wp-scos-strategic-content-operating-system/issues/285','https://github.com/izdrail/2025.izdrail.com/issues/68'],
   fields:[['urls','Sitemap URL entries, one per line',sitemapAuditSample.urls,'area'],
    ['capture','Tab-separated capture: listed_url, first_status, final_url, canonical_url',sitemapAuditSample.capture,'area'],
    ['required','Optional: approved URLs that should appear in this sitemap, one per line','','area']],
   readSitemapUrlset,
   validateTsvFile(key,raw){
    if(key==='required'){
     if(!sitemapRequiredRows(raw).size)throw Error('Open an approved list with at least one URL, or clear the optional field.');
    }else reviewSitemapCapture({urls:'https://placeholder.invalid/',capture:raw});
   },
   migrationFixture:sitemapMigration,
   quickDemos:{coverage:sitemapCoverage,coverageFixed:sitemapCoverageFixed},
   holdFailedFileInputs:true,
   failedFileLabels:{urls:'sitemap URL list',capture:'crawl capture',required:'approved URL list'},
   normalizeExample:(_key,value)=>sitemapAuditNormalize(value),
   isFictionalField:isSitemapAuditExample,
   isFictionalRun:({urls,capture,required})=>isSitemapAuditExample('urls',urls)&&isSitemapAuditExample('capture',capture)&&isSitemapAuditExample('required',required),
   clearExamplePeersWhen(key,value){return !isSitemapAuditExample(key,value);},
   preserveEditedExamplePeers:true,preserveImportedExamplePeers:true,
   examplePeerNotice:'The other fictional input was cleared. Use a sitemap and capture covering the same URLs.',
   run(input){return reviewSitemapCapture(input).text;},
   reviewCsv(input){
    const {findings,hasRequired}=reviewSitemapCapture(input);
    return ['sitemap_row,capture_line,issue_code'+(hasRequired?',required_line':''),
     ...findings.map(row=>(hasRequired&&row.length===3?[...row,'']:row).join(','))].join('\r\n')+'\r\n';
   },
   expected:'Match: 1; review: 2; not verified: 1; capture-only URLs: 0.\nSitemap row 2 / capture line 3: redirect or changed final URL.\nSitemap row 3 / capture line 4: declared canonical differs from the sitemap URL.\nSitemap row 4: no matching capture.\nSaved evidence only. Does not fetch URLs, validate index coverage, or pick the canonical Google uses.'},
  {id:'robots-txt-user-agent-group-check',title:'Robots.txt Group Checker for Googlebot and Wildcard Rules',zh:'robots.txt 分组检查：Googlebot 与通配爬虫',
   desc:'See which robots.txt groups apply to Googlebot and unnamed crawlers. Find when Sitemap or Crawl-delay fails to separate User-agent lines.',
   zhDesc:'查看 robots.txt 中 Googlebot 与通配爬虫选中哪些组，定位被 Sitemap 或 Crawl-delay 隔开的 User-agent 为何仍合并。',
   evidence:[robotsGroupDocs,'https://www.rfc-editor.org/rfc/rfc9309.html#name-the-allow-and-disallow-line','https://github.com/google/robotstxt/issues/90','https://github.com/crawler-commons/crawler-commons/issues/631'],
   fields:[f('agent','Crawler product token (e.g. Googlebot)',robotsGroupFixture.agent),['source','Saved robots.txt body, not a URL',robotsGroupFixture.source,'area']],
   quickDemos:robotsGroupDemos,
   validateTsvFile(_key,text){parseRobotsGroups(text);},
   isFictionalRun({source}){
    const body=String(source??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd();
    return [robotsGroupFixture,...Object.values(robotsGroupDemos)].some(x=>x.source===body);
   },
   run:robotsGroupReview,
   expected:'Selected specific groups: group at line 1.\nWildcard fallback for an unnamed crawler: group at line 4.\nSelected nonempty rules: Allow lines 2; Disallow lines none.\nSpecific groups do not inherit rules from a separate wildcard group.\nGroup at line 1: user-agent lines 1; rule lines 2.\nGroup at line 4: user-agent lines 4, 8; rule lines 9.\nOther directives on lines 5, 6 did not split this shared group.\nShared wildcard group contains Disallow: / on line(s) 9. Check whether the block was intended for every agent in this group.\nGroup review only. Does not match a URL path, check rule precedence for a path, fetch robots.txt, or predict indexing.'},
  {id:'googlebot-robots-path-match',title:'Robots.txt Allow or Disallow Checker for Googlebot',zh:'Googlebot robots.txt 路径匹配核对',
   desc:'Find which robots.txt rule wins for Googlebot, or compare before and after a release to catch newly blocked sitemap URLs. Opens saved files locally.',
   zhDesc:'离线匹配 Googlebot 规则，或比较发布前后两份 robots.txt，找出新挡住的站点地图网址。',
   evidence:[robotsGroupDocs,'https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt#order-of-precedence-for-rules','https://github.com/google/robotstxt','https://github.com/anaimx/master-seo-stack/issues/42'],
   fields:[f('origin','Origin of the saved robots.txt',robotsPathFixture.origin),['source','Current robots.txt body',robotsPathFixture.source,'area'],['urls','URLs or request paths, one per line',robotsPathFixture.urls,'area'],['before','Before robots.txt body (optional)',robotsPathFixture.before,'area']],
   fictionalBaseline:robotsBeforeFixture,
   readSitemapUrlset,
   validateTsvFile(_key,text){compileRobotsPolicy(text);},
   normalizeExample(key,value){
    const text=String(value).replace(/^\uFEFF/,'').trimEnd().replace(/\r\n/g,'\n');
    if(key==='before'&&text===robotsBeforeFixture)return '';
    return key==='urls'?text.split('\n').map(url=>url.startsWith(robotsPathFixture.origin+'/')?url.slice(robotsPathFixture.origin.length):url).join('\n'):text;
   },
   clearExamplePeersWhen(key,value){return this.normalizeExample(key,value)!==this.normalizeExample(key,robotsPathFixture[key]);},
   preserveEditedExamplePeers:true,examplePeerNotice:'Unused fictional inputs were cleared. Provide the origin, robots.txt and target URLs from the same site.',
   run:robotsPathReview,reviewCsv:robotsPathCsv,
   expected:'Googlebot groups: specific (line(s) 4).\nChecked: 4; allowed: 3; blocked: 1; different origin: 0.\nURL row 2: blocked by Disallow on line 7.\nURL row 1: allowed by Allow on line 6.\nURL row 3: allowed by Allow on line 9 (equal-length Allow wins).\nURL row 4: no matching restriction.'},
  {id:'google-robots-txt-fetch-status-check',title:'Robots.txt Fetch Failure? Compare Google’s HTTP Outcomes',zh:'robots.txt 抓取失败：Google HTTP 状态核对',
   desc:'Compare observed robots.txt responses: 403, 429, 5xx, redirects and network failures. Distinguish a fetch problem from a robots rule without sending URLs.',
   zhDesc:'比对 robots.txt 的 403、429、5xx、重定向和网络失败，区分抓取异常与规则限制，不上传 URL。',
   evidence:[robotsHttpDocs,'https://github.com/jwwoody/DAT-Angle-Ranking/issues/3','https://github.com/benjamincanac/whichcodingtools/issues/174'],
   fields:[['observations','Observed robots.txt status codes or HTTP status lines (one per line; use network-error if no HTTP response)',robotsFetchFixture,'area']],
   quickDemos:{htmlFallback:{observations:robotsMimePair}},
   isFictionalRun({observations}){return observations.trim().replace(/\r\n/g,'\n')===robotsMimePair;},
   run:robotsFetchReview,
   expected:'Mixed robots.txt fetch outcomes. Compare the same scheme, host, and port from each observation.\nLine 1 (200): Successful response. Review the actual received body; status alone does not prove a valid or permissive robots.txt.\nLine 2 (403): Google treats this as no valid robots.txt; this is not evidence of a Disallow rule.\nLine 3 (429): Fetch error. Google may pause crawling, then rely on a previous good copy depending on failure duration and cache.\nLine 4 (502): Fetch error. Google may pause crawling, then rely on a previous good copy depending on failure duration and cache.\nLine 5 (network-error): No HTTP response. Google generally pauses crawling for DNS or network fetch failures and does not fall back to cached rules.\nSaved responses only. This cannot tell which response Google fetched, which rules are cached, or whether a URL is indexed.'},
  {id:'canonical-header-html-conflict-check',title:'Conflicting Canonicals? Compare HTML and HTTP Link Headers',zh:'Canonical 冲突检查：HTML 与 HTTP Link 响应头',
   desc:'Find duplicate or conflicting rel=canonical targets across HTML and HTTP Link headers, without fetching a page. Reports positions instead of private URLs.',
   zhDesc:'核对 HTML 与 HTTP Link 响应头的 rel=canonical 是否重复或指向不同目标；不请求网页，报告只列位置，不回显 URL。',
   evidence:[canonicalDocs,'https://www.rfc-editor.org/rfc/rfc8288.html#section-3','https://github.com/hi02102002/probe/issues/7','https://github.com/masontuft/KOR-Website/issues/142'],
   fields:[f('url','Final document URL (after any redirects)',canonicalExample.url),['html','HTML head canonical href values only, one per line',canonicalExample.html,'area'],
    ['links','Optional HTTP Link field values only, one per line',canonicalExample.links,'area']],
   normalizeExample:normalizeCanonicalExample,
   quickDemos:canonicalDemos,
   isFictionalRun:values=>canonicalSamples.some(sample=>Object.keys(sample).every(k=>normalizeCanonicalExample(k,values[k])===sample[k])),
   isFictionalField:isCanonicalSample,
   clearExamplePeersWhen:(key,value)=>!isCanonicalSample(key,value),
   preserveEditedExamplePeers:true,
   examplePeerNotice:'Untouched fictional fields were cleared. Use the final URL and matching files from the same response.',
   run:values=>canonicalEvidence(values).text,
   reviewCsv:values=>['source,input_line,link_entry,target_group,status,is_final_document',...canonicalEvidence(values).rows.map(row=>row.join(','))].join('\r\n')+'\r\n',
   expected:'Conflicting canonical targets in the supplied declarations.\nComparable declarations: 3; distinct targets: 2.\nHTML line 1: target 1.\nHTML line 2: target 2 (final document).\nLink line 1, entry 1: target 2 (final document).\nCapture comparison only. Does not fetch targets, inspect HTML <base>, or predict Google’s selected canonical.'},
  {id:'google-noindex-header-meta-check',title:'Excluded by Noindex? Check X-Robots-Tag and Meta Robots',zh:'Google 未收录：核对响应头和 Meta 的 noindex',
   desc:'Troubleshoot Search Console “Excluded by noindex”. Open saved HTTP headers and HTML to find Googlebot noindex in X-Robots-Tag or meta robots. No uploads.',
   zhDesc:'排查 Search Console「被 noindex 排除」：在浏览器本地打开响应头与 HTML，检查 X-Robots-Tag 和 meta robots 是否给 Googlebot 下了 noindex 指令。无需上传。',
   evidence:[robotsDocs,'https://github.com/CT2689-Tech/DeclutrMail/issues/1237','https://github.com/croco-dev/framework/issues/4193'],
   fields:[['headers','Final HTTP 200 status and response headers (one header per line)',robotsExample.headers,'area'],
    ['meta','Optional HTML robots values, one name: content per line',robotsExample.meta,'area']],
   normalizeExample:normalizeRobotsExample,
   clearExamplePeersWhen:(key,value)=>normalizeRobotsExample(key,value)!==normalizeRobotsExample(key,robotsExample[key]),
   preserveEditedExamplePeers:true,
   examplePeerNotice:'The other fictional input was cleared. Use the matching capture from the same response.',
   run:googleNoindex,
   expected:'Explicit noindex restriction found for standalone Google Search.\nX-Robots-Tag lines: 3; provided meta lines: 1.\nResponse line 4 (X-Robots-Tag) declares noindex or none.\nNoindex directive(s) for other crawler scopes ignored: 1.\nCapture review only. Does not fetch the page or check robots.txt, rendering, canonicals, expiry, or whether Google indexed it.'},
  {id:'googlebot-crawl-noindex-evidence-check',title:'Can Googlebot see a saved noindex? Crawl and page evidence',zh:'Googlebot 能否读到 noindex：抓取与页面证据核对',
   desc:'Look for a crawl block that can hide noindex on one public page. Compare saved robots.txt and the same final page’s response headers or meta, without fetching a URL.',
   zhDesc:'离线比对同源 robots.txt 与同一公开页面的最终响应，判断抓取限制是否可能遮住 noindex；不请求网址。',
   evidence:[robotsDocs,'https://developers.google.com/search/docs/crawling-indexing/block-indexing',
    'https://github.com/CaQuick/caquick-seller-fe/issues/97','https://github.com/devlargs/battlerapph/issues/4'],
   fields:[f('origin','Origin of the successful robots.txt capture',crawlNoindexFixture.origin),
    f('page','Same-origin final public page URL',crawlNoindexFixture.page),
    ['source','Saved robots.txt body only',crawlNoindexFixture.source,'area'],
    ['headers','Saved final HTTP 200 status and headers for this page',crawlNoindexFixture.headers,'area'],
    ['meta','Optional robots meta values from the same response',crawlNoindexFixture.meta,'area']],
   isFictionalRun:({origin,page})=>[origin,page].some(v=>typeof v==='string'&&/^https:\/\/public-demo\.example(?:\/|$)/.test(v.trim())),
   run:crawlNoindexReview,
   expected:'Googlebot path: blocked by Disallow on robots.txt line 5.\nSaved page: explicit Googlebot noindex in Response line 3 (X-Robots-Tag).\nBlocked crawling can prevent discovery of the saved noindex. This is not evidence of removal from search.\nSaved public-page evidence only. No live crawl or index check. For private content, use authentication or access control.'},
  {id:'shopify-redirect-launch-evidence-review',title:'Shopify Migration Redirect Check (301, 308 & Final URL)',zh:'Shopify 迁站跳转检查：301、308 与最终网址',
   desc:'Review Shopify migration redirects from your completed launch CSV. Flag wrong destinations, mismatched recorded languages and inconsistent PASS labels; export findings without URLs.',
   zhDesc:'核对 Shopify 迁站上线表，标出错落地和证据不足的 PASS；可要求首跳永久重定向，下载不含网址的异常表。',
   evidence:['https://help.shopify.com/en/manual/online-store/menus-and-links/url-redirect',rfc(9110)+'15.4'],
   inputCsvHeader:launchHeader,
   validateLocalCsv:launchCsv,
   fields:[['csv','Completed Redirect Desk launch worksheet CSV (literal URL comparison)',launchExample,'area'],
     ['policy','Expected first redirect','','text'],['cutoff','Retest cutoff in UTC, optional (YYYY-MM-DDTHH:MM:SSZ)','','text']],
   normalizeExample:(_key,csv)=>launchExampleKey(csv),exampleIgnoreFields:['policy','cutoff'],
   run(input){
     const {checked,consistent,findings,hasCutoff,localeRows}=launchReport(input);
     const lines=findings.slice(0,60).map(x=>'Record '+x.record+': '+launchIssues[x.issue]+(x.pass?' (PASS needs review)':'')+'.');
     return ['Records: '+checked+'. PASS with consistent URL/status'+(hasCutoff?'/retest-time':'')+' evidence: '+consistent+'. Needs review: '+findings.length+'.',
       ...(localeRows?['Recorded page language was compared on '+localeRows+' row(s); blank language pairs were not checked.']:[]),
       ...lines,...(findings.length>60?['Only the first 60 findings are shown; download the CSV for all findings.']:[])].join('\n');
   },
   reviewCsv(input){return ['worksheet_record,finding,contradicts_pass',
     ...launchReport(input).findings.map(x=>x.record+','+x.issue+','+(x.pass?'yes':'no'))].join('\r\n')+'\r\n';},
   expected:'Records: 2. PASS with consistent URL/status evidence: 1. Needs review: 1.\nRecord 3: observed destination differs from approval (PASS needs review).'},
  {id:'http-redirect-captured-hop-linkage-review',title:'HTTP redirect chain check from captured requests',zh:'HTTP 重定向链核对（已捕获请求）',
   desc:'Check a saved HTTP redirect chain for a missing hop, a mismatched Location, or a return to an earlier URL. Runs locally without visiting URLs or reading HAR.',
   zhDesc:'本地核对已记录的 HTTP 重定向链，区分缺下一跳、Location 与下个请求不符、实际返回旧网址。不访问网址或读取 HAR。',
   evidence:[rfc(9110)+'10.2.2',rfc(9110)+'15.4'],
   fields:[['data','JSON array: {url,status,location}; location may be omitted for the final response',JSON.stringify([{url:'https://old-store.invalid/old-rug',status:301,location:'https://new-store.invalid/products/rug'},{url:'https://new-store.invalid/products/rug',status:200}],null,2),'area'],['approved','Approved final HTTP(S) URL (optional, fragment ignored)','','text']],
   quickDemos:{
     approvedProduct:{data:'[{"url":"https://shop.invalid/old-rug","status":301,"location":"/products/rug"},{"url":"https://shop.invalid/products/rug","status":200}]',approved:'https://shop.invalid/products/rug'},
     wrongHome:{data:'[{"url":"https://shop.invalid/old-rug","status":301,"location":"/"},{"url":"https://shop.invalid/","status":200}]',approved:'https://shop.invalid/products/rug'}
   },
   isFictionalRun({data}){
     if(Object.values(this.quickDemos).some(example=>example.data===data))return true;
     try{
       const rows=JSON.parse(data);
       return Array.isArray(rows) && rows.length===2 && rows[0].url==='https://demo.invalid/search?q=blue&tag=a&tag=b' &&
         ['https://demo.invalid/search/','https://demo.invalid/search/?q=blue&tag=a&tag=b'].includes(rows[1].url);
     }catch{return false;}
   },
   run({data,approved=''}){
     if(approved!==''&&(typeof approved!=='string'||approved.length>8192||!launchUrl(approved)))
       throw Error('Use an approved HTTP(S) URL without credentials (up to 8,192 characters).');
     if(typeof data!=='string'||!data.trim()||data.length>40000)throw Error('Paste a JSON capture of up to 40,000 characters.');
     const rows=JSON.parse(data),redirect=new Set([301,302,303,307,308]);
     if(!Array.isArray(rows)||!rows.length||rows.length>100)throw Error('Use one to 100 document request records.');
     const requestKey=value=>{const u=new URL(value);u.hash='';return u.href;};
     for(const [i,r] of rows.entries())if(!r||typeof r.url!=='string'||!launchUrl(r.url)||!Number.isInteger(r.status)||r.status<100||r.status>599)throw Error('Hop '+(i+1)+' needs an absolute HTTP(S) URL and a numeric HTTP status.');
     const issues=[],firstRequest=new Map(),queryNotes=[];
     for(const [i,r] of rows.entries()){
       const next=rows[i+1],prefix='Hop '+(i+1)+': ';
       const current=requestKey(r.url);
       if(!firstRequest.has(current))firstRequest.set(current,i+1);
       if(!redirect.has(r.status)){if(next)issues.push(prefix+'non-redirect response is followed by another request.');continue;}
       if(typeof r.location!=='string'||!r.location||/[\s\\\x00-\x1f\x7f]/u.test(r.location)||/%(?![\da-f]{2})/i.test(r.location)){issues.push(prefix+'missing or unsupported Location.');continue;}
       let resolved;try{resolved=new URL(r.location,r.url).href;}catch{}
       if(!resolved||!launchUrl(resolved)){issues.push(prefix+'Location does not resolve to a supported HTTP(S) URL.');continue;}
       const destination=requestKey(resolved),earlier=firstRequest.get(destination);
       if(!next)issues.push(prefix+'next request was not captured'+(earlier?'; Location points back to request '+earlier:'')+'.');
       else if(destination!==requestKey(next.url))issues.push(prefix+'next request differs from the resolved Location.');
       else {
         if(earlier)issues.push(prefix+'next request '+(i+2)+' returns to an earlier request URL (request '+earlier+').');
         const from=new URL(current),to=new URL(destination);
         const slashOnly=from.pathname+'/'===to.pathname || to.pathname+'/'===from.pathname;
         if(slashOnly && from.origin===to.origin && from.search && from.search!==to.search){
           queryNotes.push(prefix+'trailing-slash redirect '+(to.search?'changed':'dropped')+
             ' the query string. Check whether this was intended; values are not shown.');
         }
       }
     }
     const approval=approved===''?'':issues.length?'\nApproved destination: not checked because the sequence needs review.':
       requestKey(rows.at(-1).url)===requestKey(approved)?'\nApproved destination: final request URL matches. Check response status and content separately.':
       '\nApproved destination: final request URL differs.';
     return 'Captured requests: '+rows.length+'.\n'+(issues.length?'Sequence needs review:\n'+issues.join('\n'):
       'Captured requests link in order.\n'+(rows.length>1?'Worksheet status text: '+rows[0].status+' then final '+rows.at(-1).status+'.':'Single response status: '+rows[0].status+'.'))+
       approval+(queryNotes.length?'\nQuery review (separate from linkage):\n'+queryNotes.join('\n'):'');
   },expected:'Captured requests: 2.\nCaptured requests link in order.\nWorksheet status text: 301 then final 200.'},
  {id:'redirect-utm-hop-check',title:'UTM Redirect Hop Checker',zh:'跳转链 UTM 参数丢失核对',
   desc:'Find which HTTP redirect drops or changes UTM tags. Open one Chromium HAR or a local TSV and export findings to CSV without request URLs or tag values.',
   zhDesc:'打开 Chromium HAR 或本地 TSV，定位哪一跳丢失或改写 UTM；导出不含网址或参数值的异常 CSV。',
   evidence:['https://support.google.com/analytics/answer/10917952','https://github.com/magento/magento2/issues/41880','https://github.com/litespeedtech/lscache_wp/issues/960'],
   fields:[['capture','Captured request TSV',utmFixture,'area']],run:utmRedirectReadback,
   reviewCsv(input){return ['request,next_request,response_status,utm_key,finding',...utmRedirectReport(input).exportRows.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   quickDemos:campaignCases,
   isFictionalRun({capture}){
    const raw=String(capture).replace(/\r\n?/g,'\n').trim();
    return Object.values(campaignCases).some(pair=>pair.capture===raw);
   },
   readUtmHar,normalizeExample:(_key,capture)=>projectUtmCapture(capture),
   validateTsvFile(_key,capture){utmRedirectReadback({capture});},
   expected:'Captured requests: 3.\nHop 2 → 3: utm_medium dropped.\nHop 2 → 3: utm_campaign value(s) changed.'},
  {id:'http-cache-corrected-age-readback',title:'HTTP cache corrected age readback',zh:'HTTP 缓存修正响应年龄核对',
   desc:'Reconstruct the response age from one cache hop. Paste Date and Age headers or enter Unix seconds; see both corrected initial age options from RFC 9111. Does not inspect a URL or decide cacheability.',
   zhDesc:'用单个缓存节点的收发时间读回缓存年龄，时间填 Unix 秒，Age 填秒；同时输出 RFC 9111 的两种初始修正方式。不访问 URL 或判断能否缓存。',
   evidence:[rfc(9111)+'4.2.3'],
   fields:[f('origin','Response Date header, GMT date or Unix seconds','1796371195'),f('request','Request sent, GMT date or Unix seconds','1796371199'),f('response','Response received, GMT date or Unix seconds','1796371201'),f('now','Inspection time, GMT date or Unix seconds','1796371221'),f('age','Received Age header or seconds','2')],
   run({origin,request,response,now,age}){
     const clock=(input,label)=>{
       const s=String(input??'').trim();
       if(/^\d+$/.test(s))return seconds(s,label);
       if(!/^[A-Z][a-z]{2}, \d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} GMT$/.test(s))
         throw Error(label+' requires Unix seconds or a GMT date such as Fri, 04 Dec 2026 08:00:00 GMT.');
       return httpDate(s,label);
     };
     const raw=String(origin??'').trim();
     const d=/^Date:/i.test(raw)?httpDate(raw.slice(5),'Date'):clock(raw,'Date');
     const q=clock(request,'Request time'),r=clock(response,'Response time'),t=clock(now,'Inspection time');
     const a=seconds(String(age??'').trim().replace(/^Age:/i,''),'Age');
     if(q>r||r>t)throw Error('Expected request time ≤ response time ≤ inspection time.');
     const apparent=positive(r-d),corrected=a+r-q,resident=t-r,conservative=corrected>apparent?corrected:apparent;
     return 'Apparent age: '+apparent+' s.\nCorrected age value: '+corrected+' s.\nResident time: '+resident+' s.\nCurrent age using corrected value: '+(corrected+resident)+' s.\nCurrent age using conservative initial age: '+(conservative+resident)+' s.';
   },expected:'Apparent age: 6 s.\nCorrected age value: 4 s.\nResident time: 20 s.\nCurrent age using corrected value: 24 s.\nCurrent age using conservative initial age: 26 s.'},
  {id:'http-shared-cache-freshness-precedence',title:'HTTP shared and private cache freshness precedence',zh:'HTTP 共享及私有缓存新鲜度优先级',
   desc:'Compare explicit freshness lifetimes using valid s-maxage, max-age and an optional Expires offset. Enter a separately measured current age. This does not decide storage, forced validation, heuristics or stale reuse.',
   zhDesc:'用有效 s-maxage、max-age 和可选 Expires 时间差，比较共享与私有缓存的显式新鲜度。输入已核实的当前年龄。不决定是否保存、强制再验证、启发式或陈旧复用。',
   evidence:[rfc(9111)+'4.2.1',rfc(9111)+'4.2'],
   fields:[f('age','Current age, seconds','90'),f('shared','s-maxage, seconds (blank if absent)','60'),f('all','max-age, seconds (blank if absent)','120'),f('expires','Expires minus Date, seconds (blank if absent)','300')],
   run({age,shared,all,expires}){
     const a=seconds(age,'Current age'),optional=(s,l)=>String(s).trim()===''?null:seconds(s,l);
     const x=String(expires).trim();
     const expiry=x===''?null:positive(x.startsWith('-')?-seconds(x.slice(1),'Expires offset'):seconds(x,'Expires offset'));
     const sm=optional(shared,'s-maxage'),mx=optional(all,'max-age');
     function describe(label,value,source){
       return label+': '+(value===null?'no explicit lifetime.':value+' s via '+source+'; '+(value>a?'fresh by age.':'stale by age.'));
     }
     return describe('Shared cache',sm??mx??expiry,sm!==null?'s-maxage':mx!==null?'max-age':'Expires')+'\n'+
       describe('Private cache',mx??expiry,mx!==null?'max-age':'Expires');
   },expected:'Shared cache: 60 s via s-maxage; stale by age.\nPrivate cache: 120 s via max-age; fresh by age.'},
  {id:'http-single-content-range-byte-count',title:'HTTP single Content-Range byte count check',zh:'HTTP 单区间 Content-Range 字节核对',
   desc:'Check a single 206 byte Content-Range against the measured selected content byte count. Last byte is inclusive; known full length must exceed it. No requests, multipart bodies, 416 replies or content transformations.',
   zhDesc:'按首末字节均计入的规则，将单区间 206 Content-Range 与实测响应区间长度比对。完整长度若已知须大于末位。不发请求，不查多区间、416 或内容转换。',
   evidence:[rfc(9110)+'14.4'],
   fields:[f('range','Content-Range field value','bytes 400-799/1000'),f('observed','Measured content bytes','399')],
   quickDemos:{
     unknownTotal:{range:'Content-Range: bytes 7-9/*',observed:'3'},
     knownTotal:{range:'Content-Range: bytes 7-9/10',observed:'3'}
   },
   run({range,observed}){
     const m=/^bytes (\d{1,18})-(\d{1,18})\/(\d{1,18}|\*)$/i.exec(resumeField(range,'Content-Range'));
     if(!m)throw Error('Enter one satisfied byte range such as bytes 400-799/1000.');
     const first=BigInt(m[1]),last=BigInt(m[2]),n=seconds(observed,'Measured content length');
     if(first>last||m[3]!=='*'&&BigInt(m[3])<=last)throw Error('Invalid offsets or full length; do not recombine this range.');
     const expected=last-first+1n;
     return 'Declared inclusive interval: '+expected+' bytes.\nMeasured: '+n+' bytes.\n'+(n===expected?'Byte counts agree.':'Byte count mismatch: measured minus declared = '+(n-expected)+'.');
   },expected:'Declared inclusive interval: 400 bytes.\nMeasured: 399 bytes.\nByte count mismatch: measured minus declared = -1.'},
  {id:'http-if-range-strong-etag-review',title:'HTTP If-Range strong ETag review',zh:'HTTP If-Range 强 ETag 比对',
   desc:'Compare a proposed If-Range entity-tag to the current ETag for a resource that supports Range. Distinguishes an invalid weak request tag from a strong comparison mismatch. No date validators or HTTP requests.',
   zhDesc:'对于支持 Range 的资源，比较拟发送的 If-Range 实体标签与当前 ETag，区分请求标签非法和强比较不通过。不处理日期验证器或发 HTTP 请求。',
   evidence:[rfc(9110)+'13.1.5',rfc(9110)+'8.8.3.2'],
   fields:[f('saved','Proposed If-Range ETag','"release-17"'),f('current','Current representation ETag','W/"release-17"')],
   quickDemos:{
     bothWeak:{saved:'If-Range: W/"sample"',current:'ETag: W/"sample"'},
     bothStrong:{saved:'If-Range: "sample"',current:'ETag: "sample"'}
   },
   run({saved,current}){
     saved=resumeField(saved,'If-Range');
     current=resumeField(current,'ETag');
     const tag=/^(?:W\/)?"[\x21\x23-\x7e\x80-\xff]*"$/;
     if(!tag.test(saved)||!tag.test(current)||saved.length>4096||current.length>4096)throw Error('Use one quoted tag per field, optionally prefixed with If-Range: and ETag: respectively. No lists or dates.');
     if(saved.startsWith('W/'))return 'Invalid If-Range request tag: a client must not send a weak entity-tag here.';
     if(saved!==current)return 'Strong comparison fails. If other preconditions allow, ignore Range and return the full representation.';
     return 'Strong comparison matches. The request can proceed to normal Range processing.';
   },expected:'Strong comparison fails. If other preconditions allow, ignore Range and return the full representation.'},
  {id:'soft-404-evidence-check',title:'Soft 404 Evidence Checker',zh:'HTTP 200 找不到页面（Soft 404）核对',
   desc:'Does an HTTP 200 page actually show “not found”? Compare a saved response with missing and working pages from the same site. Local check; not a Google indexing verdict.',
   zhDesc:'页面返回 HTTP 200 却显示找不到？对比同一站点的缺页和正常页面。本地核对，不代替 Google 收录诊断。',
   evidence:['https://developers.google.com/search/docs/crawling-indexing/http-network-errors#2xx-success','https://github.com/ganjasan/mapsurvey/issues/788','https://github.com/massimodeluisa/sidus-tools/issues/200'],
   fields:[f('status','Final HTTP status of the document GET','200'),['suspect','Suspect page text',missingPageText,'area'],['missing','Known missing page text',missingPageText,'area'],['working','Known working page text (optional)',goodPageText,'area']],
   normalizeExample:(key,v)=>String(v).trim().replace(/\s+/g,' '),
   clearExamplePeersWhen:(key,v)=>String(v).trim()!==({status:'200',suspect:missingPageText,missing:missingPageText,working:goodPageText})[key],
   preserveEditedExamplePeers:true,examplePeerNotice:'Unedited fictional comparison fields were cleared. Use your own status and controls.',
   run:soft404Evidence,expected:soft404Match},
  {id:'http-retry-after-wait-readback',title:'HTTP Retry-After wait readback',zh:'HTTP Retry-After 等待秒数核对',
   desc:'Read a Retry-After delay or preferred-format HTTP date relative to a chosen response receipt time. Past absolute dates have no remaining wait. Does not retry requests, inspect a URL or interpret obsolete HTTP-date formats.',
   zhDesc:'从 Retry-After 秒数或首选格式的 HTTP 日期计算收到响应后剩余等待。已过时刻返回零。不发送重试、不访问网址或解读旧式日期。',
   evidence:[rfc(9110)+'10.2.3',rfc(9110)+'5.6.7'],
   fields:[f('retry','Retry-After value or one header line','Fri, 04 Dec 2026 08:02:00 GMT'),f('receipt','Receipt time: IMF-fixdate or ISO UTC (optional for a delay)','Fri, 04 Dec 2026 08:00:15 GMT')],
   isFictionalRun({retry,receipt}){
     return String(receipt).trim()==='2026-12-04T08:00:15.250Z'&&
       /^(?:retry-after:[ \t]*)?(?:90|Fri, 04 Dec 2026 08:02:00 GMT)$/i.test(String(retry).trim());
   },
   run({retry,receipt}){
     const raw=String(retry??'').trim(),stamp=String(receipt??'').trim();
     if(/[\r\n]/.test(raw))throw Error('Enter only one Retry-After header.');
     const s=raw.replace(/^retry-after:[ \t]*/i,''),delay=/^\d+$/.test(s);
     const value=delay?seconds(s,'Delay'):httpDate(s,'Retry-After');
     if(delay&&!stamp)return 'Delay form.\nWait after receipt: '+value+' s.';
     let received;
     if(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(stamp)){
       const ms=Date.parse(stamp);
       const canonical=stamp.slice(0,19)+'.'+stamp.slice(19,-1).slice(1).padEnd(3,'0')+'Z';
       if(!Number.isFinite(ms)||new Date(ms).toISOString()!==canonical)throw Error('Invalid UTC receipt timestamp.');
       received=BigInt(ms);
     }else received=httpDate(stamp,'Receipt time')*1000n;
     const wait=delay?value*1000n:positive(value*1000n-received);
     const end=received+wait;
     const when=end>8640000000000000n?'outside the supported calendar range':
       new Date(Number(end)).toISOString().replace('.000Z','Z');
     const shown=wait%1000n===0n?String(wait/1000n):wait/1000n+'.'+String(wait%1000n).padStart(3,'0');
     return (delay?'Delay':'Absolute date')+' form.\nWait after receipt: '+shown+' s.'+
       (wait%1000n?'\nWhole-second wait (rounded up): '+((wait+999n)/1000n)+' s.':'')+
       '\nWait ends: '+when+'.';
   },expected:'Absolute date form.\nWait after receipt: 105 s.\nWait ends: 2026-12-04T08:02:00Z.'}
];
})();
