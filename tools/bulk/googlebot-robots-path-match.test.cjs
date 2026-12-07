'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const tool=vm.runInNewContext(fs.readFileSync(require.resolve('./free-http-delivery.js'),'utf8')+'\nglobalThis.KitPack',{URL}).find(t=>t.id==='googlebot-robots-path-match');
const origin='https://shop.example';
const run=(source,urls)=>tool.run({origin,source,urls});
test('standard specificity, query, tie and separate fallback',()=>{
 const fixture=Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]));
 assert.equal(tool.run(fixture),tool.expected);
 const merged=run('User-agent: Googlebot\nDisallow: /store\nUser-agent: *\nDisallow: /\nUser-agent: GOOGLEBOT\nAllow: /store/widget', '/store/widget\n/store/rug\n/catalog');
 assert.match(merged,/specific \(line\(s\) 1, 5\)/);
 assert.match(merged,/allowed: 2; blocked: 1/);
});
test('wildcards, slash, terminal dollar, fragments and case are distinct',()=>{
 const result=run('User-agent: *\nDisallow: /a*b*c$\nDisallow: /*.zip$\nDisallow: /special$part','/abc\n/a---bccc\n/ABC\n/report.zip?lang=en\n/report.zip#ignored\n/special$part-2');
 assert.match(result,/allowed: 2; blocked: 4/);
 assert.match(result,/URL row 4: no matching restriction/);
 assert.match(result,/URL row 5: blocked by Disallow on line 3/);
});
test('normalizes escapes without decoding encoded slashes or other metacharacters',()=>{
 const result=run('User-agent: *\nDisallow: /裁切/%2f\nDisallow: /name/%2A$\nAllow: /empty/index.html\nDisallow: /empty/',
 '/%e8%a3%81%e5%88%87/%2F\n/裁切//\n/name/%2a\n/name/*\n/empty/');
 assert.match(result,/allowed: 3; blocked: 2/);
 assert.match(result,/URL row 5: allowed by Allow on line 4/);
});
test('origin safety, default no restriction, invalid syntax and output limits',()=>{
 const result=run('User-agent: *\nDisallow:\nSitemap: https://shop.example/sitemap.xml','/one\nhttp://shop.example/secret?session=private\nhttps://shop.example:8080/no');
 assert.match(result,/Checked: 1; allowed: 1; blocked: 0; different origin: 2/);
 assert.doesNotMatch(result,/private|shop\.example|\/one/);
 assert.throws(()=>run('User-agent: *\nDisallow: /bad%FAi%Z1','/one'),/Rule line 2/);
 assert.throws(()=>tool.run({origin:origin+'/robots.txt',source:'User-agent: *',urls:'/'}),/exact robots.txt origin/);
});
test('release comparison reports both transitions, not unchanged access or input URLs',()=>{
 const fixture=Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]));
 const {before,...single}=fixture;
 assert.equal(tool.run(single),tool.expected);
 const input={...single,before:tool.fictionalBaseline,urls:single.urls+'\nhttps://other.example/private'};
 const result=tool.run(input);
 assert.match(result,/Checked: 4; newly blocked: 1; newly allowed: 1; still blocked: 0; still allowed: 2; different origin: 1\./);
 assert.match(result,/row 2: newly blocked \(before: allowed by Allow on line 7; current: blocked by Disallow on line 7\)/);
 assert.match(result,/row 3: newly allowed \(before: blocked by Disallow on line 8; current: allowed by Allow on line 9/);
 assert.match(result,/row 5: not checked/);
 assert.doesNotMatch(result,/example|private/);
 assert.equal(tool.reviewCsv(input),'url_row,finding,before_rule_line,current_rule_line\r\n2,newly_blocked,7,7\r\n3,newly_allowed,8,9\r\n5,different_origin,,\r\n');
});
test('line shifts do not change access; malformed baseline is labeled separately',()=>{
 const source='User-agent: *\nDisallow: /private';
 const input={origin,source,before:'# extra line\n'+source,urls:'/private\n/public'};
 assert.match(tool.run(input),/newly blocked: 0; newly allowed: 0; still blocked: 1; still allowed: 1/);
 assert.equal(tool.reviewCsv(input),'url_row,finding,before_rule_line,current_rule_line\r\n');
 assert.throws(()=>tool.run({...input,before:'User-agent: *\nDisallow: /bad%ZZ'}),/Before robots.txt: Rule line 2/);
 assert.throws(()=>tool.run({...input,source:'User-agent: *\nDisallow: /bad%ZZ'}),/Current robots.txt: Rule line 2/);
});
test('CSV retains findings beyond the screen cap without URL text',()=>{
 const input={origin,source:'User-agent: *\nDisallow: /secret',before:'User-agent: *\nDisallow:',urls:Array.from({length:125},(_,i)=>'/secret?token='+i).join('\n')};
 const result=tool.run(input),csv=tool.reviewCsv(input);
 assert.match(result,/first 100 findings/);
 assert.doesNotMatch(result,/URL row 101:/);
 assert.equal(csv.trimEnd().split('\r\n').length,126);
 assert.match(csv,/125,newly_blocked,,2/);
 assert.doesNotMatch(csv,/secret|token|example/);
});
