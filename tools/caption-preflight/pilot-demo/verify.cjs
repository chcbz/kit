'use strict';
// Run offline: node /home/isp/wsps/kit/tools/caption-preflight/pilot-demo/verify.cjs
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const qa=require('../build/checker.js');
const fixture=fs.readFileSync(path.join(__dirname,'two-failing-cues.srt'));
assert.equal(crypto.createHash('sha256').update(fixture).digest('hex'),'c2ab7dd96cb90276ee0bf8a037f12752b82b916f7ae6937cc7bdcee931952287');
const d=qa.readFileBytes(fixture);
assert.equal(d.encoding,'UTF-8');
const r=qa.check(d.text,30,16,d.encoding);
assert.equal(r.count,2);
assert.deepEqual(r.rows.map(x=>[x.id,x.rule,x.note]),[['1','Long line','Line 1: 35 characters (max 30).'],['2','Fast reading','12 characters / 0.600 s exceeds 16 CPS.']]);
assert.equal(qa.report(r),fs.readFileSync(path.join(__dirname,'actual-findings.csv'),'utf8'));
const cues=d.text.trim().split(/\r?\n\r?\n/).map(b=>b.split(/\r?\n/)[1].split(' --> ').map(t=>{
 const m=/^(\d+):(\d+):(\d+),(\d+)$/.exec(t);assert.ok(m);return ((+m[1]*60 + +m[2])*60 + +m[3])*1000 + +m[4];
}));
const gap=cues[1][0]-cues[0][1];assert.equal(gap,120);assert.ok(gap<150 && gap>=0);
console.log('Verified: 2 cues, 2 automatic findings, byte-identical CSV; separate gap check = 120 ms (<150 ms). Media checks remain unverified.');
