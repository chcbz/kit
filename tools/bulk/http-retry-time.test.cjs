'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-http-delivery.js');
const t=globalThis.KitPack.find(t=>t.id==='http-retry-after-wait-readback');
const run=(retry,receipt)=>t.run({retry,receipt});
const date='Fri, 04 Dec 2026 08:02:00 GMT',stamp='2026-12-04T08:00:15.250Z';
test('header name, whitespace and a missing optional receipt',()=>{
 assert.equal(run('rEtRy-AfTeR:\t0090'), 'Delay form.\nWait after receipt: 90 s.');
 assert.match(run('Retry-After: 90',stamp),/08:01:45\.250Z/);
 assert.match(run('120','2024-02-29T23:59:00Z'),/2024-03-01T00:01:00Z/);
 assert(t.isFictionalRun({retry:date,receipt:stamp}));
 assert(!t.isFictionalRun({retry:'120',receipt:stamp}));
});
test('fractional and elapsed waits',()=>{
 assert.match(run('Retry-After: '+date,stamp),/104\.750 s\.\nWhole-second wait \(rounded up\): 105 s/);
 assert.match(run(date,'2026-12-04T08:01:59.999Z'),/0\.001 s\.[\s\S]*1 s\./);
 assert.match(run(date,'2026-12-04T08:03:00.1Z'),/0 s\.\nWait ends: 2026-12-04T08:03:00\.100Z/);
 assert.match(run(date,'2026-12-04T08:02:00Z'),/0 s\./);
});
test('do not normalize invalid dates or conflate multiple headers',()=>{
 for(const stamp of ['2026-02-29T00:00:00Z','2026-01-02T24:00:00Z','2026-01-02T00:00:00',''])assert.throws(()=>run(date,stamp));
 for(const value of ['Thu, 04 Dec 2026 08:02:00 GMT','Retry-After: 1\nRetry-After: 2','1.5','-1','Retry-After:'])assert.throws(()=>run(value,stamp));
});
test('exact large delays do not overflow the calendar',()=>{
 assert.match(run('999999999999999999',stamp),/999999999999999999 s\.\nWait ends: outside/);
});
