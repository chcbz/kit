'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const packageRoot = process.argv[2] ? path.resolve(process.argv[2]) : 'papaparse';
const Papa = require(packageRoot);
assert.equal(require(packageRoot + '/package.json').version, '5.7.1');

const csv = fs.readFileSync(path.join(__dirname, 'papaparse-transform-header-suffix.csv'), 'utf8');
const settings = {
  header: true,
  skipEmptyLines: true,
  transformHeader: name => name.trim().toLowerCase(),
};
const observed = Papa.parse(csv, settings);
assert.deepEqual(observed.errors, []);
assert.deepEqual(observed.meta.fields, ['qty', 'qty_1', 'qty_1', 'qty_2']);
assert.deepEqual(observed.data, [{qty: '14', qty_1: '35', qty_2: '42'}]);

const positional = Papa.parse(csv, {header: false, skipEmptyLines: true});
assert.deepEqual(positional.errors, []);
assert.equal(new Set(positional.data[0]).size, 4);
assert.deepEqual(positional.data[1], ['14', '21', '35', '42']);
assert.equal(positional.data.length - 1, observed.data.length);

const alreadyNormalized = Papa.parse(csv.replace(/^.*\n/, 'qty,qty,qty_1,qty_2\n'), settings);
assert.deepEqual(alreadyNormalized.errors, []);
assert.deepEqual(alreadyNormalized.meta.fields, ['qty', 'qty_3', 'qty_1', 'qty_2']);
assert.deepEqual(alreadyNormalized.data, [{qty: '14', qty_3: '21', qty_1: '35', qty_2: '42'}]);

console.log(JSON.stringify({observed, positional: positional.data[1], alreadyNormalized}, null, 2));
