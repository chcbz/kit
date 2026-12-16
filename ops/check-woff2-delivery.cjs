// Kit WOFF2 Delivery | MIT | https://github.com/chcbz/kit
// MIT License
//
// Copyright (c) 2026 chcbz
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in all
// copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
// SOFTWARE.
'use strict';
const fs = require('node:fs');
const limit = 64 * 1024 * 1024;
const usage = 'node check-woff2-delivery.cjs BUILD.woff2 [SAVED-RESPONSE]';

function read(path) {
  if (!fs.statSync(path).isFile()) throw Error();
  const fd = fs.openSync(path, 'r');
  try {
    const {size} = fs.fstatSync(fd);
    if (size > limit) throw Error();
    const bytes = Buffer.alloc(size);
    let n = 0;
    while (n < size) {
      const count = fs.readSync(fd, bytes, n, size - n, n);
      if (!count) throw Error();
      n += count;
    }
    if (fs.fstatSync(fd).size !== size) throw Error();
    return bytes;
  } finally {
    fs.closeSync(fd);
  }
}

function inspect(bytes) {
  if (bytes.length < 4) return 'too short for a signature';
  if (bytes.readUInt32BE(0) !== 0x774f4632) {
    const start = bytes.toString('utf8', 0, 256);
    let clue = 'not wOF2';
    if (/^\uFEFF?\s*<(?:!doctype\s+html|html\b)/i.test(start)) clue = 'HTML prefix; check the saved file and fallback routes';
    else if (/^version https:\/\/git-lfs\.github\.com\/spec\/v1\r?\n/.test(start)) clue = 'Git LFS pointer prefix; check asset checkout';
    else if (/^\s*export\s+default\b/.test(start)) clue = 'JavaScript export prefix; check the emitted asset URL';
    return 'first four bytes as uint32: ' + bytes.readUInt32BE(0) + '; ' + clue;
  }
  if (bytes.length < 48) return 'truncated WOFF2 header';
  const declared = bytes.readUInt32BE(8);
  return declared === bytes.length ? null : 'declared length ' + declared + ' differs from actual length';
}

function check(paths) {
  if (paths.length === 1 && paths[0] === '--help') {
    console.log(usage + '\nLocal files only, 64 MiB each. Checks signature and length, not font validity.');
    return 0;
  }
  if (!paths.length || paths.length > 2) { console.error(usage); return 2; }
  const inputs = [];
  let failed = false;
  for (const path of paths) {
    const label = inputs.length ? 'Response' : 'Build';
    let bytes;
    try { bytes = read(path); }
    catch { console.error(label + ': provide a readable regular file of at most 64 MiB.'); return 2; }
    const issue = inspect(bytes);
    console.log(label + ': ' + bytes.length + ' bytes; ' + (issue || 'wOF2 signature and length match'));
    if (issue) failed = true;
    inputs.push(bytes);
  }
  if (inputs.length === 2) {
    const [a,b] = inputs;
    const common = Math.min(a.length,b.length);
    let i = 0;
    while (i < common && a[i] === b[i]) i++;
    if (i === common && a.length === b.length) console.log('Identical bytes.');
    else {
      console.log('First difference at offset ' + i + ' (zero-based)' +
        (i === common ? '; ' + (a.length < b.length ? 'build' : 'response') + ' ends here.' : '.'));
      failed = true;
    }
  }
  return failed ? 1 : 0;
}

if (require.main === module) process.exitCode = check(process.argv.slice(2));
module.exports = {inspect};
