# Why can two 400 × 300 OpenEXR windows miss 699 pixels?

[Open the local header checker](https://kit.chcbz.net/tools/openexr-display-data-window-check/#exr-trace) and select **Shift by one pixel**. The data runs from (0, 0) through (399, 299). The display starts at (1, 1) and ends at (400, 300). Both maxima are inclusive.

The intersection is 399 × 299 = 119,301 pixels. The last column and last row of the display extend beyond the data: 300 + 400 − 1 = **699**. Subtract the corner once. Another 699 data pixels lie outside the display. Neither count says anything about transparency.

## Reproduce with real headers

1. Save [t02.exr](https://raw.githubusercontent.com/AcademySoftwareFoundation/openexr-images/e38ffb0790f62f05a6f083a6fa4cac150b3b7452/DisplayWindow/t02.exr) from the Academy Software Foundation's [DisplayWindow set](https://github.com/AcademySoftwareFoundation/openexr-images/tree/e38ffb0790f62f05a6f083a6fa4cac150b3b7452/DisplayWindow). Open the file in the checker and choose **Download pixel coverage CSV**. The first row should read `1,read,119301,699,699`.
2. Compare two copies of that file together. **Header changes** reports no change between them. **Pixel coverage** still reports 699 uncovered display pixels on each row. A consistent crop is invisible to a change-only report.
3. For a boundary test, try t09 and t13. In t09 the display starts at x = 400, just past the last data column. In t13 both rectangles include (399, 299). Expect zero and one shared pixel respectively.

[Expected coverage CSV for all 16 files](exr-coverage.csv) assumes picker order t01 through t16. Position means selection order, not frame number. Unreadable rows have blank counts, not zero. The checker reads at most 1 MiB per single-part flat file. Check the delivery specification before treating a crop or overscan as an error.

## Verify locally with Node.js 22

From this repository's root, set the last argument to your local DisplayWindow directory. No packages or network access required.

```sh
node - /path/to/DisplayWindow <<'JS'
const fs = require('node:fs');
const path = require('node:path');
const windows = require('./tools/bulk/exr-windows-local.js');
const rows = Array.from({length:16}, (_, i) => {
  const name = 't' + String(i+1).padStart(2,'0') + '.exr';
  return windows(fs.readFileSync(path.join(process.argv[2], name)));
});
const report = windows.compare(rows);
const lf = text => text.replace(/\r\n/g, '\n');
require('node:assert/strict').equal(lf(report.coverageCsv), lf(fs.readFileSync('docs/exr-coverage.csv', 'utf8')));
console.log(report.summary);
JS
```

Against t01: 15 display changes, one data change, two aspect changes. Across the set: 12 files with uncovered display pixels, 10 with data outside the display, four with no intersection. These groups overlap.
