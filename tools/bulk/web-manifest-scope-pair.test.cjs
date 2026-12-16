'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
require('./free-web-manifest-handoff.js');
const t=globalThis.KitPack.find(x=>x.id==='web-manifest-navigation-prefix-boundary');
const run=(targets,compareScope='https://app.example/shop/')=>t.run({data:JSON.stringify({scope:'https://app.example/shop',targets,compareScope})});
test('slash changes and restored membership are examples, not real runs',()=>{
 const {scopeSlash,scopeWiden}=t.quickDemos;
 assert.match(t.run(scopeSlash),/left scope: 2; entered scope: 0; unchanged membership: 2/);
 assert.match(t.run(scopeWiden),/left scope: 0; entered scope: 2; unchanged membership: 2/);
 for(const d of [scopeSlash,scopeWiden])assert.ok(t.isFictionalRun(d));
 assert.equal(t.run({data:t.fields[0][2]}),t.expected);
});
test('resolve links once, not against the replacement scope',()=>{
 assert.match(run(['item']),/example\/item: out of scope → out of scope/);
 assert.match(run(['/shop?x=1','/shopping','/shop/i','https://cdn.example/shop/i']),/left scope: 2; entered scope: 0/);
 assert.throws(()=>run(['/shop'],'/shop/'),/HTTP/);
});
test('summary includes targets beyond the first 60',()=>{
 assert.match(run(Array(62).fill('/shopping')),/left scope: 62;[\s\S]*Only the first 60/);
});
