'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const tool=vm.runInNewContext(fs.readFileSync(__dirname+'/free-http-delivery.js','utf8')+'\nglobalThis.KitPack',{URL})
  .find(t=>t.id==='robots-txt-user-agent-group-check');
const run=(source,agent='Googlebot')=>tool.run({source,agent});
test('finds a wildcard sharing rules across blank lines and ignored directives',()=>{
 assert.equal(run(tool.fields[1][2]),tool.expected);
 assert.match(run('User-agent: *\nCrawl-delay: 10\nUser-agent: OtherBot\nDisallow: /'),
  /Selected wildcard fallback: group at line 1[\s\S]*lines 1, 3; rule lines 4[\s\S]*Other directives on lines 2/);
 assert.match(run('User-agent: *\nContent-Signal: search=yes\nSitemap: https://secret.invalid\nUser-agent: __usage_ai-training\nDisallow: /'),
  /lines 1, 4; rule lines 5/);
});
test('combines separate explicit groups but not a separate wildcard',()=>{
 const report=run('\uFEFFUser-agent: *\r\nDisallow: /\r\nUser-agent: GOOGLEBOT/1.2\r\nDisallow: /path\r\nUser-agent: googlebot*\r\nAllow: /');
 assert.match(report,/Selected specific groups: group at line 3, group at line 5/);
 assert.match(report,/Wildcard fallback for an unnamed crawler: group at line 1/);
 assert.match(run('User-agent: *\nDisallow: /\nUser-agent: Googlebot'),/Group at line 3: user-agent lines 3; no Allow or Disallow/);
});
test('empty standard rules separate groups and source locations stay physical',()=>{
 const source='Disallow: /orphan\nUser-agent: *\nDisallow: # separator\n\n# note\nUser-agent: SpecialBot\nDisallow: /';
 const report=run(source,'SpecialBot');
 assert.match(report,/Selected specific groups: group at line 6[\s\S]*Wildcard fallback.*line 2[\s\S]*before any User-agent: 1/);
 assert.doesNotMatch(report,/Shared wildcard group contains/);
});
test('does not repeat paths or unknown directive values; invalid captures fail clearly',()=>{
 assert.doesNotMatch(run('User-agent: *\nSitemap: https://secret.invalid\nDisallow: /private-test'),/secret\.invalid|private-test/);
 assert.throws(()=>run('User-agent: *','Googlebot/2.0'),/product token/);
 assert.throws(()=>run('User-agent: *\nDisallow: nope'),/start with \//);
 assert.throws(()=>run('HTTP/2 200\nUser-agent: *'),/Line 1/);
 assert.throws(()=>run('User-agent: *\nDisalow: /'),/standard spelling/);
});

test('differentiate shared, separate and empty groups without echoing paths',()=>{
 const {sharedBot,separateBot,emptyBot}=tool.quickDemos;
 assert.match(tool.run(sharedBot),/Allow lines none; Disallow lines 4\.\nThe selected token and wildcard share/);
 assert.doesNotMatch(tool.run(sharedBot),/do not inherit/);
 assert.match(tool.run(separateBot),/Allow lines 4; Disallow lines none/);
 assert.match(tool.run(emptyBot),/Empty rule lines 4.*\nNo nonempty path rules/);
 for(const demo of Object.values(tool.quickDemos))assert.ok(tool.isFictionalRun({source:demo.source.replace(/\n/g,'\r\n')+'\r\n'}));
});
test('aggregate selected rule line numbers only, including mixed shared and separate groups',()=>{
 const out=run('User-agent: *\nDisallow: /private\nUser-agent: *\nUser-agent: Googlebot\nAllow: /x\nUser-agent: Googlebot\nDisallow: /y');
 assert.match(out,/Allow lines 5; Disallow lines 7/);
 assert.match(out,/share a group/);
 assert.match(out,/do not inherit/);
 assert.doesNotMatch(out,/private|\/x|\/y/);
 assert.throws(()=>tool.validateTsvFile('source','<html>error</html>'),/Line 1/);
});
