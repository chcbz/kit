'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const tool=vm.runInNewContext(fs.readFileSync(require.resolve('./free-http-delivery.js'),'utf8')+'\nglobalThis.KitPack',{URL,URLSearchParams}).find(t=>t.id==='redirect-utm-hop-check');
const run=(...rows)=>tool.run({capture:'status\trequest_url\n'+rows.map(([status,query])=>status+'\thttps://site.invalid/'+query).join('\n')});
test('finds the changed hop and does not expose original query values',()=>{
 assert.equal(tool.run({capture:tool.fields[0][2]}),tool.expected);
 const result=run([301,'?utm_source=DO_NOT_EXPORT&login=DO_NOT_EXPORT'],[302,'?other=test'],[200,'?utm_source=DO_NOT_EXPORT']);
 assert.match(result,/Hop 1 → 2: utm_source dropped/);
 assert.match(result,/Hop 2 → 3: utm_source added/);
 assert.doesNotMatch(result,/DO_NOT_EXPORT|login|site\.invalid/);
});
test('decodes UTM names and form-style values, not hashes or unrelated values',()=>{
 assert.match(run([301,'?utm%5Fterm=red+boat&other=%EE#utm_source=A'],[200,'?utm_term=red%20boat#utm_source=B']),/No changes/);
 assert.match(run([301,'?utm_term=%2B'],[200,'?utm_term=+']),/value\(s\) changed/);
 assert.match(run([301,'?UTM_TERM=not-supported'],[200,'#utm_term=still-not-a-query']),/No supported UTM/);
 assert.throws(()=>run([301,'?utm_term=%EE'],[200,'']),/Request 1.*UTF-8/);
});
test('reports empty values and duplicate order even when multiplicity is unchanged',()=>{
 const result=run([308,'?utm_content=first&utm_content=second&utm_source'],[200,'?utm_content=second&utm_content=first&utm_source=']);
 assert.match(result,/Request 1: utm_source has empty/);
 assert.match(result,/Request 2: utm_content has repeated/);
 assert.match(result,/utm_content value order changed/);
 assert.doesNotMatch(result,/utm_source value\(s\) changed/);
});
test('validates chain shape and distinguishes incomplete from failed landing',()=>{
 assert.throws(()=>run([200,''],[200,'']),/Request 1: preceding hop/);
 assert.throws(()=>run([301,'']),/between 2 and 40/);
 assert.throws(()=>run([301,'?utm_term=%xx'],[200,'']),/Request 1/);
 assert.throws(()=>tool.run({capture:'status\trequest_url\n301\thttps://user:secret@site.invalid/\n200\thttps://site.invalid/'}),/Request 1.*no credentials/);
 assert.match(run([301,''],[302,'']),/landing was not captured/);
 assert.match(run([301,''],[404,'']),/Final response is not 2xx/);
});
const har=entries=>JSON.stringify({log:{entries}});
const doc=(url,status,redirectURL='')=>({_resourceType:'document',
 request:{url,headers:[{name:'Cookie',value:'must-not-copy-this-cookie'}]},
 response:{status,redirectURL,content:{text:'must-not-copy-this-body'}}});
test('HAR drops non-document traffic, original URL and unrelated fields',()=>{
 const rows=[
  doc('https://private-shop.invalid/old?utm_source=red%20boat&order=private-order',301,'/next?utm_source=red+boat#section'),
  {...doc('https://private-shop.invalid/fetch',200),_resourceType:'fetch'},
  doc('https://private-shop.invalid/next?utm_source=red+boat',200)
 ];
 const projected=tool.readUtmHar(har(rows));
 assert.match(projected,/^status\trequest_url\n301\thttps:\/\/capture\.invalid\/request-1\?utm_source=red\+boat\n200\t/);
 assert.doesNotMatch(projected,/private-shop|private-order|must-not-copy|Cookie|section/);
 assert.match(tool.run({capture:projected}),/No changes/);
});
test('HAR requires a single consecutive linked document sequence',()=>{
 const a=doc('https://site.invalid/old',302,'/next'),b=doc('https://site.invalid/next',200);
 assert.throws(()=>tool.readUtmHar(har([a,doc('https://site.invalid/wrong',200),b])),/does not match/);
 assert.throws(()=>tool.readUtmHar(har([a,b,a,b])),/no usable redirect target/);
 assert.throws(()=>tool.readUtmHar(har([doc('https://site.invalid/old',302),b])),/no usable redirect target/);
 assert.throws(()=>tool.readUtmHar(har([{...a,_resourceType:'xhr'},{...b,_resourceType:'xhr'}])),/2–40 document/);
 assert.throws(()=>tool.readUtmHar('{bad'),/valid Chromium HAR/);
 assert.throws(()=>tool.readUtmHar(har(Array.from({length:4001},()=>null))),/4,000/);
});
test('HAR and TSV representations of the built-in demo are equivalent for analytics',()=>{
 const tsv=tool.fields[0][2],rows=tsv.split('\n').slice(1).map(line=>line.split('\t'));
 const projection=tool.readUtmHar(har(rows.map(([code,url],i)=>doc(url,Number(code),rows[i+1]?.[1]))));
 assert.notEqual(projection,tsv);
 assert.equal(tool.normalizeExample('capture',projection),tool.normalizeExample('capture',tsv));
 assert.equal(tool.run({capture:projection}),tool.expected);
});
test('CSV preserves hop context and final status without copying URLs or values',()=>{
 const capture='status\trequest_url\n301\thttps://private.invalid/secret?utm_source=PRIVATE&utm_source=&x=COOKIE\n404\thttps://private.invalid/hidden';
 assert.equal(tool.reviewCsv({capture}),'request,next_request,response_status,utm_key,finding\r\n1,,301,utm_source,repeated_value\r\n1,,301,utm_source,empty_value\r\n1,2,301,utm_source,dropped\r\n2,,404,,final_status_not_2xx\r\n');
 const absent='status\trequest_url\n301\thttps://site.invalid/a\n302\thttps://site.invalid/b';
 assert.match(tool.reviewCsv({capture:absent}),/2,,302,,landing_not_captured\r\n,,,,no_supported_utm\r\n$/);
 const clean='status\trequest_url\n301\thttps://site.invalid/a?utm_source=PRIVATE\n200\thttps://site.invalid/b?utm_source=PRIVATE';
 assert.equal(tool.reviewCsv({capture:clean}),'request,next_request,response_status,utm_key,finding\r\n');
});
test('CSV includes findings beyond the visible eighty-item cap',()=>{
 const params='utm_source=&utm_source=a&utm_medium=&utm_medium=b&utm_campaign=&utm_campaign=c';
 const capture='status\trequest_url\n'+Array.from({length:30},(_,i)=>(i===29?200:301)+'\thttps://site.invalid/'+i+'?'+params).join('\n');
 assert.match(tool.run({capture}),/Only the first 80 of 90 findings/);
 const rows=tool.reviewCsv({capture}).trimEnd().split('\r\n');
 assert.equal(rows.length,181);
 assert.equal(rows.at(-1),'30,,200,utm_campaign,empty_value');
});
test('a canonical redirect can keep source and lose three campaign detail keys',()=>{
 const {stripDetails,keepDetails}=tool.quickDemos;
 assert(tool.isFictionalRun(stripDetails)&&tool.isFictionalRun(keepDetails));
 assert.match(tool.run(keepDetails),/No changes/);
 const csv=tool.reviewCsv(stripDetails);
 assert.equal(csv.split('\r\n').length,5);
 for(const key of ['utm_source_platform','utm_creative_format','utm_marketing_tactic']){
  assert(csv.includes('2,3,301,'+key+',dropped\r\n'));
 }
 assert.doesNotMatch(csv,/partner|network|banner|prospecting|invalid/);
});
test('HAR retains platform, format and tactic for comparisons but not in exports',()=>{
 const next='https://site.invalid/b?utm_source_platform=NEW&utm_creative_format=AD+UNIT&utm_marketing_tactic=';
 const capture=tool.readUtmHar(har([
  doc('https://site.invalid/a?utm_source_platform=OLD&utm_creative_format=AD%20UNIT&private=SECRET',302,next),
  doc(next,200)
 ]));
 assert(!tool.isFictionalRun({capture}));
 assert.doesNotMatch(capture,/SECRET/);
 const csv=tool.reviewCsv({capture});
 assert.match(csv,/utm_source_platform,value_changed/);
 assert.match(csv,/utm_marketing_tactic,empty_value/);
 assert.doesNotMatch(csv,/utm_creative_format|OLD|NEW|SECRET|site\.invalid/);
});
