'use strict';
// In a scratch directory: npm install --save-exact bwip-js@4.11.4 pngjs@7.0.0
// Then: NODE_PATH="$PWD/node_modules" node /path/to/this-script.cjs /path/to/output
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const bwip = require('bwip-js');
const { PNG } = require('pngjs');

async function main() {
  assert.equal(process.argv.length, 3, 'Supply an existing output directory.');
  assert.match(bwip.BWIPJS_VERSION, /^4\.11\.4(?:\s|$)/);
  assert.equal(require('pngjs/package.json').version, '7.0.0');
  const fixtures = [];
  for (const [paddingleft, paddingright, expectedLeft, expectedRight] of [[9, 9, 27, 28], [11, 7, 33, 22]]) {
    const png = await bwip.toBuffer({
      bcid: 'ean13', text: '5901234123457', scale: 3, height: 12,
      includetext: false, backgroundcolor: 'FFFFFF', paddingleft, paddingright,
    });
    const { width, height, data } = PNG.sync.read(png);
    const y = Math.floor(height / 2);
    const row = Array.from({ length: width }, (_, x) => data[4 * (y * width + x)] < 128);
    const left = row.indexOf(true);
    const right = width - 1 - row.lastIndexOf(true);
    const module = Math.min(...row.map(ink => ink ? '1' : '0').join('').match(/1+/g).map(run => run.length));
    assert.deepEqual([width, left, right, module], [340, expectedLeft, expectedRight, 3]);
    assert.equal(left >= 11 * module && right >= 7 * module, paddingleft === 11);
    fixtures.push({ file: `fictional-ean13-padding-${paddingleft}-${paddingright}.png`, png, left, right });
  }
  for (const { file, png, left, right } of fixtures) {
    fs.writeFileSync(path.join(process.argv[2], file), png, { flag: 'wx' });
    console.log(`${file}: 340 px, margins ${left}/${right} px, 3 px module`);
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
