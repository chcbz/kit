'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const env=vm.createContext({URL,URLSearchParams});
vm.runInContext(fs.readFileSync(require.resolve('./commerce.js'),'utf8'),env);
const tool=env.KitPack.find(t=>t.id==='canonical-host-handoff');
const input=(...rows)=>({csv:['page,canonical',...rows].join('\n'),host:'SHOP.EXAMPLE'});
test('one malformed row does not hide later missing or unexpected host findings',()=>{
 const report=tool.run(input('/first,https://[bad','/second,https://shop.example/a','/third,','/after,https://staging.example/final'));
 a.match(report,/^4 rows checked · 3 to review/);
 a.match(report,/Data row 1 \/first: cannot read/);
 a.doesNotMatch(report,/\/second|\[bad/);
 a.match(report,/Data row 3 \/third: missing canonical/);
 a.match(report,/Data row 4 \/after: unexpected host staging.example/);
});
test('relative types are unresolved; credentials and other protocols are not accepted as canonical HTTP(S) URLs',()=>{
 const report=tool.run(input('/r,p/item','/n,//shop.example/p','/f,#fragment','/bad,https:/shop.example','/ftp,ftp://shop.example/p','/secret,https://who:secret@shop.example/p'));
 a.equal(report.match(/host not checked/g).length,3);
 a.equal(report.match(/cannot read/g).length,3);
 a.doesNotMatch(report,/who:secret/);
 for(const host of ['', 'https://shop.example/path','shop.example:80','shop.example/path','https://shop.example?x=1','https://shop.example/#z','https://user@shop.example','https://shop.example:65536','https://shop.example\\x'])a.throws(()=>tool.run({...input('/a,'),host}),/Enter a hostname without a port, or an HTTP/);
});
test('origin mode detects scheme and non-default ports without exposing paths, credentials or queries',()=>{
 const data={...input('/a,https://shop.example:443/path-secret','/b,http://shop.example/resource-secret','/c,https://shop.example:8443/resource?token=value','/d,https://staging.example/private','/e,https://user:secret@shop.example/'),host:'https://SHOP.EXAMPLE/'};
 const report=tool.run(data);
 a.match(report,/^5 rows checked · 4 to review/);
 a.match(report,/Data row 2 \/b: unexpected origin http:\/\/shop.example/);
 a.match(report,/Data row 3 \/c: unexpected origin https:\/\/shop.example:8443/);
 a.match(report,/Data row 4 \/d: unexpected host staging.example/);
 a.match(report,/Data row 5 \/e: cannot read/);
 const csv=tool.reviewCsv(data);
 a.match(csv,/"actual_origin","expected_origin"/);
 a.match(csv,/"https:\/\/shop.example:8443","https:\/\/shop.example"/);
 a.doesNotMatch(report+csv,/path-secret|resource|token=value|user:secret|\/private/);
 a.match(tool.run({...input('/a,https://shop.example:8443/item','/b,https://shop.example/item'),host:'https://shop.example:8443'}),/^2 rows checked · 1 to review/);
});
test('CSV preserves the data-row index and spreadsheet-escapes page text without exporting the raw canonical URL',()=>{
 const data=input('=2+2,https://staging.example/secret?token=test','/match,https://shop.example/x','/blank,');
 a.equal(tool.reviewCsv(data),[
  '\uFEFF"data_row","page","finding","actual_hostname","expected_hostname"',
  '"1","\'=2+2","unexpected host staging.example","staging.example","shop.example"',
  '"3","/blank","missing canonical","","shop.example"','',
 ].join('\r\n'));
 a.throws(()=>tool.reviewCsv(input('/x,https://shop.example,extra')),/Column count mismatch/);
 a.match(tool.reviewCsv(input('/clean,https://shop.example/')),/expected_hostname"\r\n$/);
});
