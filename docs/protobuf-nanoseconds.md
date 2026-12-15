# How a JavaScript Number moves a Protobuf timestamp into the previous millisecond

A trace exporter hands you two Unix times as **decimal strings in nanoseconds**.
They are one nanosecond apart, just after midnight UTC on January 1, 2024.
Why does a dashboard sometimes put both events in the first millisecond instead of the second?

## Reproduce it in Node.js

Paste this block into Node.js (no packages needed):

```js
const assert = require('node:assert/strict');
const samples = ['1704067200001000000', '1704067200001000001'];
assert.equal(Number(samples[0]), Number(samples[1]));

for (const raw of samples) {
  const exact = BigInt(raw);
  const rounded = BigInt(Number(raw)); // deliberately lossy
  const nanos = exact % 1000000000n;   // positive samples only
  console.log({
    nanos,
    errorNs: rounded - exact,
    exactBucket: exact / 1000000n,
    roundedBucket: rounded / 1000000n,
  });
  assert.equal(rounded, 1704067200000999936n);
  assert.equal(exact / 1000000n, 1704067200001n);
  assert.equal(rounded / 1000000n, 1704067200000n);
}
```

| Original nanos field | Error after Number | Correct ProtoJSON suffix |
| ---: | ---: | --- |
| 1000000 | −64 ns | `.001Z` |
| 1000001 | −65 ns | `.001000001Z` |

The two integers collapse to the same binary64 value. The displayed decimal
`1704067200001000000` can look right even when the stored integer ends in
`999936`. Converting that Number to BigInt exposes the error; it cannot undo it.
These buckets use integer division **after** conversion to BigInt. Dividing a
Number directly introduces another rounding step and can give a different result.

## Check the boundary without rounding

[Open the Unix nanoseconds converter](https://kit.chcbz.net/tools/protobuf-timestamp-seconds-nanos-readback/#input-heading).
Paste each original string without quotes, select **Split seconds and nanos**,
then **Run**. Both seconds fields should be `1704067200`. The remainder after
flooring to milliseconds changes from 0 to 1 ns. The [ProtoJSON specification](https://protobuf.dev/programming-guides/json/)
uses 0, 3, 6 or 9 fractional digits for Timestamp output. Six more digits in
the second string do not mean the first instant lost precision.

For instants before 1970, use a nonnegative remainder. For example, −1 ns
has seconds −1 and nanos 999999999. JavaScript's signed remainder alone would
give −1. From this repository's root, check the [actual conversion](../tools/bulk/proto-epoch-ns.js):

```sh
node -e "console.log(require('./tools/bulk/proto-epoch-ns.js')('-1'))"
node --test tools/bulk/proto-epoch-ns.test.cjs
```

Keep the original integer as text until you can parse it exactly. If a JSON
parser has already turned it into a Number, fetch the original token or the
separate seconds and nanos fields. A UTC preview cannot recover missing digits.
