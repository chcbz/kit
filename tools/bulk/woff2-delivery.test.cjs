'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {inspect} = require('../../ops/check-woff2-delivery.cjs');
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');

test('recognizes signature clues without assuming a full font decode', () => {
  for (const [prefix, clue] of [
    ['<!DOCTYPE html>', /1008813135; HTML/], ['<!doctype html>', /1008821359; HTML/],
    ['version https://git-lfs.github.com/spec/v1\r\n', /1986359923; Git LFS/],
    ['version only', /not wOF2/], ['export default "/"', /JavaScript/],
    ['wOF2', /truncated/], ['', /too short/], ['wOF2'.padEnd(48), /declared length/]
  ]) assert.match(inspect(Buffer.from(prefix)), clue);
});

test('compares both sides, identifies a missing suffix and does not expose paths', t => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'woff2-'));
  t.after(() => fs.rmSync(dir,{recursive:true,force:true}));
  const a = path.join(dir,'private-a'), b = path.join(dir,'private-b');
  const bytes = Buffer.alloc(65537);
  bytes.write('wOF2'); bytes.writeUInt32BE(bytes.length,8);
  const run = (status,...args) => {
    const r = spawnSync(process.execPath,[require.resolve('../../ops/check-woff2-delivery.cjs'),...args],{encoding:'utf8'});
    assert.equal(r.status,status,r.stderr);
    assert.doesNotMatch(r.stdout+r.stderr,/private-|secret-body/);
    return r.stdout;
  };
  run(2); run(2,a);
  fs.writeFileSync(a,bytes);
  run(0,a);
  assert.match(run(0,a,a),/Identical/);
  fs.writeFileSync(b,bytes.subarray(0,-1));
  assert.match(run(1,a,b),/65536 .*response ends/);
  bytes[65536]++;
  fs.writeFileSync(b,bytes);
  assert.match(run(1,a,b),/offset 65536/);
  fs.writeFileSync(b,'<!DOCTYPE html>secret-body');
  assert.match(run(1,b,b),/Build: .*HTML[\s\S]+Response: .*HTML/);
  fs.truncateSync(b,64*1024*1024+1);
  run(2,a,b);
});
