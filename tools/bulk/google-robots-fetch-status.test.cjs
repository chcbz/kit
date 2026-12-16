'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const tool=vm.runInNewContext(fs.readFileSync(__dirname+'/free-http-delivery.js','utf8')+'\nglobalThis.KitPack',{URL})
  .find(t=>t.id==='google-robots-txt-fetch-status-check');
const run=observations=>tool.run({observations});
test('checks the sample and separates ordinary 4xx from 429 or 5xx',()=>{
  assert.equal(run(tool.fields[0][2]),tool.expected);
  assert.match(run('401\r\n404\r\n410'),/^One robots.txt outcome/);
  assert.match(run('404\n429\n500'),/^Mixed[\s\S]*Line 1 \(404\): Google treats[\s\S]*Line 2 \(429\): Fetch error/);
});
test('preserves physical lines and does not confuse redirects and cached revalidation',()=>{
  assert.match(run('\n301\n304\n\n204'),/Line 2 \(301\): Unresolved[\s\S]*Line 3 \(304\): Not Modified[\s\S]*Line 5 \(204\): Successful/);
  assert.match(run('NETWORK-ERROR'),/does not fall back to cached/);
  assert.equal(run('HTTP/2 502\r\nHTTP/1.1 304 Not Modified'),run('502\n304'));
});
test('rejects invalid or potentially sensitive inputs without printing them',()=>{
  assert.throws(()=>run(' \n '),/1 to 100/);
  for(const bad of ['000','101','599 extra','Set-Cookie: secret','https://example.invalid/robots.txt'])
    assert.throws(()=>run('200\n'+bad),{message:'Line 2: use an HTTP status from 200 to 599, or network-error. Do not paste URLs or full headers.'});
  assert.throws(()=>run('200\n'.repeat(101)),/1 to 100/);
});

test('same 200 can carry HTML or plain text without proving the body',()=>{
 const pair=tool.quickDemos.htmlFallback;
 assert.ok(tool.isFictionalRun(pair));
 assert.match(run(pair.observations),/^Mixed[\s\S]*Line 1 \(200\): HTML content type[\s\S]*Line 2 \(200\): Plain text declared/);
 assert.match(run('200 TEXT/HTML ; Charset = "UTF-8"'),/HTML content type/);
 assert.match(run('200 application/xhtml+xml'),/HTML content type/);
 assert.match(run('200 application/json'),/Unexpected content type/);
 assert.doesNotMatch(run('200 application/private-code'),/private-code/);
});
test('error pages and cache validation retain the actual status semantics',()=>{
 for(const code of [204,205,301,304,403,404,429,503])
   assert.equal(run(code+' text/html'),run(String(code)));
 assert.throws(()=>run('200 text/html; session=PRIVATE'),e=>!e.message.includes('PRIVATE'));
 assert.throws(()=>run('200 https://example.org/robots.txt'),/Line 1/);
});
