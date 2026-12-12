'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const rate = 48000, channels = 6, align = 12, slot = rate * 0.5;
const toneStart = rate * 0.05, toneFrames = rate * 0.25, ramp = rate * 0.01;
const payload = Buffer.alloc(slot * channels * align);
for (let position = 0; position < channels; position++) {
  const hz = position === 3 ? 60 : 500;
  for (let i = 0; i < toneFrames; i++) {
    const envelope = Math.min(1, i / ramp, (toneFrames - 1 - i) / ramp);
    const pcm = Math.round(4096 * envelope * Math.sin(2 * Math.PI * hz * i / rate));
    payload.writeInt16LE(pcm, (position * slot + toneStart + i) * align + position * 2);
  }
}
function wave(mask) {
  const header = Buffer.alloc(68);
  header.write('RIFF', 0); header.writeUInt32LE(header.length + payload.length - 8, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(40, 16);
  header.writeUInt16LE(0xfffe, 20); header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(rate, 24); header.writeUInt32LE(rate * align, 28);
  header.writeUInt16LE(align, 32); header.writeUInt16LE(16, 34);
  header.writeUInt16LE(22, 36); header.writeUInt16LE(16, 38);
  header.writeUInt32LE(mask, 40);
  Buffer.from('0100000000001000800000aa00389b71', 'hex').copy(header, 44);
  header.write('data', 60); header.writeUInt32LE(payload.length, 64);
  return Buffer.concat([header, payload]);
}

function verify(back, side) {
  assert.equal(back.length, 68 + 48000 * 3 * 6 * 2);
  assert.equal(side.length, back.length);
  const mismatches = [];
  for (let i = 0; i < back.length; i++) if (back[i] !== side[i]) mismatches.push(i);
  assert.deepEqual(mismatches, [40, 41], 'Only speaker-mask bytes may change');
  for (const [wav, mask] of [[back, 0x3f], [side, 0x60f]]) {
    assert.equal(wav.toString('ascii', 0, 12).slice(8), 'WAVE');
    assert.equal(wav.readUInt32LE(4), wav.length - 8);
    assert.equal(wav.readUInt16LE(22), 6);
    assert.equal(wav.readUInt32LE(24), 48000);
    assert.equal(wav.readUInt32LE(40), mask);
    assert.equal(wav.readUInt32LE(64), wav.length - 68);
    for (let s = 0; s < 6; s++) {
      const nonzeroPerChannel = [0, 0, 0, 0, 0, 0];
      for (let f = 0; f < 24000; f++) for (let c = 0; c < 6; c++) {
        const v = wav.readInt16LE(68 + ((s * 24000 + f) * 6 + c) * 2);
        assert.ok(Math.abs(v) <= 4096);
        if (!v) continue;
        assert.ok(f >= 2400 && f < 14400, 'Nonzero sample outside its tone window');
        nonzeroPerChannel[c]++;
      }
      assert.ok(nonzeroPerChannel[s] > 11000);
      assert.equal(nonzeroPerChannel.filter(Boolean).length, 1);
    }
  }
}

const [out, verifyOnly] = process.argv.slice(2);
assert.ok(out && path.isAbsolute(out), 'Use an absolute output directory');
const backName = path.join(out, 'fictional-back-channel-id.wav');
const sideName = path.join(out, 'fictional-side-channel-id.wav');
if (verifyOnly === '--verify') {
  verify(fs.readFileSync(backName), fs.readFileSync(sideName));
} else {
  assert.equal(verifyOnly, undefined);
  const back = wave(0x3f), side = wave(0x60f);
  verify(back, side);
  fs.writeFileSync(backName, back, {flag:'wx'});
  fs.writeFileSync(sideName, side, {flag:'wx'});
}
console.log('Verified six 0.5 s slots, one active channel per slot, and only two differing mask bytes.');
