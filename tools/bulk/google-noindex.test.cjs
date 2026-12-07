'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const tool=vm.runInNewContext(fs.readFileSync(path.join(__dirname,'free-http-delivery.js'),'utf8')+'\nglobalThis.KitPack')
  .find(x=>x.id==='google-noindex-header-meta-check');
const run=(lines,meta='')=>tool.run({headers:['HTTP/2 200',...lines].join('\r\n'),meta});
test('robots restriction honors header scope and reports source even when HTML says index',()=>{
  assert.match(run(['x-robots-tag: Googlebot: nofollow, noindex'],'robots: index'),/^Explicit noindex[\s\S]*Response line 2/);
  assert.match(run(['x-robots-tag: otherbot: none','x-robots-tag: none']),/^Explicit noindex[\s\S]*Response line 3[\s\S]*ignored: 1/);
  assert.match(run(['X-Robots-Tag: otherbot: nofollow, noindex'],'googlebot-news: noindex'),/^No explicit noindex[\s\S]*ignored: 2/);
  assert.match(run([],'googlebot: NONE'),/^Explicit noindex[\s\S]*Meta line 1/);
});
test('snippet parameters and unrelated headers do not count as noindex',()=>{
  assert.match(run(['X-Robots-Tag: max-image-preview:none','X-Robots-Tag: googlebot: max-image-preview: none','Set-Cookie: noindex=none'],'robots: max-image-preview:none'),/^No explicit/);
  assert.match(run(['X-Robots-Tag: unavailable_after: Wed, 03 Dec 2025 10:00:00 GMT']),/^No explicit[\s\S]*date was not evaluated/);
  assert.match(run(['X-Robots-Tag: unavailable_after: Wed, 03 Dec 2025 10:00:00 GMT, noindex']),/^Explicit noindex/);
});
test('reject chains, non-200 responses, raw meta HTML and non-header lines',()=>{
  assert.throws(()=>tool.run({headers:'HTTP/1.1 301\nlocation: https://example.invalid',meta:''}),/final HTTP 200/);
  assert.throws(()=>run(['HTTP/2 200']),/expected one HTTP header/);
  assert.throws(()=>run([],'<meta name="robots" content="noindex">'),/Do not paste raw HTML/);
});
