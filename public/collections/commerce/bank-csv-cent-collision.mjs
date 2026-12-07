// Run with Node: node bank-csv-cent-collision.mjs
// Keep the three Kit downloads in the same folder. Only the included, simple
// fictional CSV is supported. No database, network, or output files.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const input = new URL('./bank-csv-cent-collision.csv', import.meta.url);
const rows = readFileSync(input, 'utf8').trimEnd().split(/\r?\n/);
assert.deepEqual(rows, [
  'Date,Description,Amount',
  '2026-03-12,Fixture debit,-90071992547409.90',
  '2026-03-12,Fixture debit,-90071992547409.91',
  '2026-03-12,Ordinary control,-12.34',
  '2026-03-12,Ordinary control,-12.35',
], 'Expected the four unmodified Kit exercise rows.');

function exactCents(amount) {
  const [, sign, whole, fraction] = /^(-?)([0-9]+)\.([0-9]{2})$/.exec(amount);
  return (sign ? -1n : 1n) * (BigInt(whole) * 100n + BigInt(fraction));
}

const exactKeys = new Set(), approximateKeys = new Set();
const after = [rows[0]];
for (const line of rows.slice(1)) {
  const [date, memo, amount] = line.split(',');
  const exact = exactCents(amount);
  const approximate = Math.round(Number(amount) * 100);
  assert.ok(Number.isSafeInteger(approximate));
  exactKeys.add(JSON.stringify([date, memo, String(exact)]));
  approximateKeys.add(JSON.stringify([date, memo, String(approximate)]));
  const cents = BigInt(approximate);
  const magnitude = cents < 0n ? -cents : cents;
  after.push(`${date},${memo},${cents < 0n ? '-' : ''}${magnitude / 100n}.${String(magnitude % 100n).padStart(2,'0')}`);
  console.log(`${amount}: exact ${exact}; binary64 path ${approximate}`);
}
assert.equal(exactKeys.size, 4);
assert.equal(approximateKeys.size, 3);
const readback = new URL('./bank-csv-cent-collision-readback.csv', import.meta.url);
assert.equal(readFileSync(readback, 'utf8').trimEnd().replace(/\r\n/g, '\n'), after.join('\n'));
console.log('Distinct date/description/cents keys: exact 4, binary64 path 3.');
