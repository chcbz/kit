'use strict';
// Compare the same frames interactively: https://kit.chcbz.net/tools/openexr-display-data-window-check/
const fs = require('node:fs');
const windows = require('./exr-windows-local.js');

function header(file, buffer) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
  try {
    if (!fs.fstatSync(fd).isFile()) return null;
    let used = 0;
    for (let end = 4096; end <= buffer.length; end *= 2) {
      while (used < end) {
        const n = fs.readSync(fd, buffer, used, end - used, used);
        if (!n) break;
        used += n;
      }
      try {
        return windows(buffer.subarray(0, used));
      } catch (error) {
        if (used < end || !error.message.startsWith('Incomplete EXR header')) throw error;
      }
    }
    return null;
  } finally {
    fs.closeSync(fd);
  }
}

function main(args) {
  const changes = args[0] === '--changes';
  if (changes) args.shift();
  if (args[0] === '--') args.shift();
  else if (args.some(arg => arg.startsWith('-'))) return usage();
  if (!args.length) return usage();
  const buffer = Buffer.alloc(1024 * 1024);
  const rows = [];
  for (const file of args) {
    let row;
    try { row = header(file, buffer); }
    catch { row = null; } // Do not leak local paths to logs.
    if (!row && !rows.length) {
      console.error('Unreadable reference at position 1. No CSV written.');
      return 2;
    }
    rows.push(row);
  }
  const report = windows.compare(rows);
  process.stdout.write(changes ? report.csv : report.coverageCsv);
  console.error(report.summary);
  return rows.includes(null) ? 1 : 0;
}

function usage() {
  console.error('Usage: node tools/bulk/exr-sequence.cjs [--changes] [--] reference.exr [frame.exr ...]');
  return 2;
}

process.exitCode = main(process.argv.slice(2));
