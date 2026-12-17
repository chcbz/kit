'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

test('sequence preserves argument positions and bounds reads across a long shot', t => {
  const cwd = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'kit-frames-'));
  t.after(() => fs.rmSync(cwd, { recursive:true, force:true }));
  const run = (...args) => spawnSync(process.execPath, [require.resolve('./exr-sequence.cjs'), ...args], {cwd, encoding:'utf8'});
  function fixture(name, size) {
    const length = Buffer.alloc(4);
    length.writeInt32LE(size);
    const box = Buffer.alloc(20);
    box.writeInt32LE(16);
    const bytes = Buffer.concat([Buffer.from('762f310102000000','hex'),
      Buffer.from('pad\0opaque\0'), length, Buffer.alloc(size),
      Buffer.from('dataWindow\0box2i\0'), box, Buffer.from('displayWindow\0box2i\0'), box, Buffer.from([0])]);
    fs.writeFileSync(path.join(cwd, name), bytes);
  }
  fixture('private.exr', 5000);
  fixture('oversize.exr', 1024*1024);
  const shifted = fs.readFileSync(path.join(cwd, 'private.exr'));
  const start = shifted.indexOf(Buffer.from('displayWindow\0box2i\0')) + Buffer.byteLength('displayWindow\0box2i\0') + 4;
  shifted.writeInt32LE(-1, start);
  fs.writeFileSync(path.join(cwd, 'crop.exr'), shifted);
  const gate = '--require-coverage';
  assert.equal(run('crop.exr').status, 0);
  assert.equal(run(gate, 'private.exr').status, 0);
  const crop = run(gate, 'private.exr', 'crop.exr');
  assert.equal(crop.status, 3);
  assert.match(crop.stderr, /position 2/);
  assert.match(crop.stdout, /2,read,1,1,0/);
  for (const flags of [[gate,'--changes'], ['--changes',gate]]) {
    const same = run(...flags,'--','crop.exr','crop.exr');
    assert.equal(same.status, 3);
    assert.match(same.stderr, /position 1/);
    assert.match(same.stdout, /2,read,same,same/);
  }
  assert.equal(run(gate,'crop.exr','missing.exr').status, 1);
  assert.equal(run(gate,gate,'private.exr').status, 2);
  assert.equal(run(gate,'missing.exr').status, 2);
  shifted.writeInt32LE(0, start);
  shifted.writeInt32LE(-1, shifted.indexOf(Buffer.from('dataWindow\0box2i\0')) + Buffer.byteLength('dataWindow\0box2i\0') + 4);
  fs.writeFileSync(path.join(cwd, 'overscan.exr'), shifted);
  assert.equal(run(gate,'overscan.exr').status, 0);
  const result = run(...Array(101).fill('private.exr'), 'oversize.exr', 'missing.exr', 'private.exr');
  assert.equal(result.status, 1);
  assert.doesNotMatch(result.stdout+result.stderr, /private|oversize|missing/);
  assert.match(result.stdout, /101,read,1,0,0\r\n102,unreadable,,,\r\n103,unreadable,,,\r\n104,read,1,0,0\r\n$/);
  const changes = run('--changes','--','private.exr','private.exr');
  assert.equal(changes.status, 0);
  assert.match(changes.stdout, /2,read,same,same,unknown/);
  for (const args of [[], ['--bad'], ['missing.exr','private.exr']]) {
    const bad = run(...args);
    assert.equal(bad.status, 2);
    assert.equal(bad.stdout, '');
  }
});
