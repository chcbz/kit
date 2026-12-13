'use strict';
// Local CSV only. Never echo paths, input text or exception details in CI logs.
const {check, countSummary} = require('./preflight.js');

async function main() {
  if (process.argv.length !== 2 || process.stdin.isTTY) {
    console.error('Usage: node summary.cjs < redirects.csv');
    return 2;
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 2 * 1024 * 1024) {
      console.error('Input exceeds 2 MiB. No report generated.');
      return 2;
    }
    chunks.push(chunk);
  }
  const csv = new TextDecoder('utf-8', {fatal:true}).decode(Buffer.concat(chunks));
  const {count, issues} = check(csv);
  console.log(JSON.stringify(countSummary(count, issues)));
  return issues.length ? 1 : 0;
}

main().then(code => { process.exitCode = code; }, () => {
  console.error('Check failed. Use UTF-8 comma CSV with Redirect from and Redirect to headers. No report generated.');
  process.exitCode = 2;
});
