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
  const flags = new Set();
  while (['--changes', '--require-coverage'].includes(args[0])) {
    if (flags.has(args[0])) return usage();
    flags.add(args.shift());
  }
  const changes = flags.has('--changes');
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
  if (rows.includes(null)) return 1;
  if (flags.has('--require-coverage')) {
    // Inclusive bounds: extra data outside the display is allowed.
    const first = rows.findIndex(({display, data}) => {
      const [x0,y0,x1,y1] = display.split(',').map(Number);
      const [left,top,right,bottom] = data.split(',').map(Number);
      return left > x0 || top > y0 || right < x1 || bottom < y1;
    });
    if (first !== -1) {
      console.error('Incomplete display coverage starting at position ' + (first + 1) + '. See the coverage CSV for counts.');
      return 3;
    }
  }
  return 0;
}

function usage() {
  console.error('Usage: node tools/bulk/exr-sequence.cjs [--changes] [--require-coverage] [--] reference.exr [frame.exr ...]');
  return 2;
}

process.exitCode = main(process.argv.slice(2));
