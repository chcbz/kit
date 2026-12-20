# Why can two 400 × 300 OpenEXR windows miss 699 pixels?

[Open the local header checker](https://kit.chcbz.net/tools/openexr-display-data-window-check/#exr-trace) and select **Shift by one pixel**. The data runs from (0, 0) through (399, 299). The display starts at (1, 1) and ends at (400, 300). Both maxima are inclusive.

The intersection is 399 × 299 = 119,301 pixels. The last column and last row of the display extend beyond the data: 300 + 400 − 1 = **699**. Subtract the corner once. Another 699 data pixels lie outside the display. Neither count says anything about transparency.

## Download a controlled four-frame test

[Open the sample EXR comparison](https://kit.chcbz.net/tools/openexr-display-data-window-check/#sample-exr) or run the command below from the repository root. These original single-part scanline files use ZIP compression and the same 400 × 300 RGB half-float grid. They are complete images, not header stubs. All data windows run from (0, 0) through (399, 299).

| Sample | Display origin | Pixel aspect | Shared pixels | Uncovered |
| --- | --- | ---: | ---: | ---: |
| [Aligned](fictional-aligned.exr) | 0, 0 | 1 | 120000 | 0 |
| [Disjoint](fictional-edge.exr) | 400, 0 | 1 | 0 | 120000 |
| [Shifted](fictional-shifted.exr) | 1, 1 | 1 | 119301 | 699 |
| [Wide](fictional-wide.exr) | 0, 0 | 1.5 | 120000 | 0 |

```sh
node tools/bulk/exr-sequence.cjs -- docs/fictional-aligned.exr docs/fictional-edge.exr docs/fictional-shifted.exr docs/fictional-wide.exr
```

Add `--changes` before `--` to see the aspect change. If the disjoint image looks identical to the aligned one, check whether the viewer fits the data window rather than clipping to the display. An unchanged coverage count alone cannot tell you whether the image will look stretched.

## Reproduce with real headers

1. Save [t02.exr](https://raw.githubusercontent.com/AcademySoftwareFoundation/openexr-images/e38ffb0790f62f05a6f083a6fa4cac150b3b7452/DisplayWindow/t02.exr) from the Academy Software Foundation's [DisplayWindow set](https://github.com/AcademySoftwareFoundation/openexr-images/tree/e38ffb0790f62f05a6f083a6fa4cac150b3b7452/DisplayWindow). Open the file in the checker and choose **Download pixel coverage CSV**. The first row should read `1,read,119301,699,699`.
2. Compare two copies of that file together. **Header changes** reports no change between them. **Pixel coverage** still reports 699 uncovered display pixels on each row. A consistent crop is invisible to a change-only report.
3. For a boundary test, try t09 and t13. In t09 the display starts at x = 400, just past the last data column. In t13 both rectangles include (399, 299). Expect zero and one shared pixel respectively.

[Expected coverage CSV for all 16 files](exr-coverage.csv) assumes picker order t01 through t16. Position means selection order, not frame number. Unreadable rows have blank counts, not zero. The checker reads at most 1 MiB per single-part flat file. Check the delivery specification before treating a crop or overscan as an error.

## Check a long OpenEXR sequence from the terminal

Use Node.js 22 in the repository root. No dependencies, uploads or browser picker. For a zero-padded sequence in a POSIX shell, run these commands with fresh output paths. Shell redirection truncates existing files.

```sh
node tools/bulk/exr-sequence.cjs -- shot/*.exr > coverage.csv
node tools/bulk/exr-sequence.cjs --changes -- shot/*.exr > changes.csv
```

The shell supplies the order. Position 1 is the reference; no frame numbers are inferred. Unlike the browser picker, the command accepts more than 100 files, subject to the OS argument limit. It reads one regular file at a time, starting at 4 KiB and stopping at a complete header or 1 MiB. The CSV and summary omit paths. The summary goes to stderr.

- Exit 0: all window pairs read, **not** a pass on crop, aspect or delivery rules.
- Exit 1: at least one later input unreadable. Keep its row; never interpret blanks as zero.
- Exit 2: invalid arguments or unreadable reference. No report. Do not silently switch reference frames.

To verify against the 16 reference files, put only t01 through t16 in DisplayWindow and run:

```sh
node tools/bulk/exr-sequence.cjs -- DisplayWindow/t??.exr > observed.csv
node -e "const read = p => require('node:fs').readFileSync(p,'utf8').replace(/\r\n/g,'\n'); require('node:assert/strict').equal(read('observed.csv'), read('docs/exr-coverage.csv'))"
```

Against t01: 15 display changes, one data change, two aspect changes. Across the set: 12 files with uncovered display pixels, 10 with data outside the display, four with no intersection. These groups overlap.

## Stop a render handoff on missing display coverage

If the delivery requires every display pixel to lie inside the data window, add `--require-coverage`. With a fresh output path:

```sh
node tools/bulk/exr-sequence.cjs --require-coverage -- shot/*.exr > coverage.csv
```

Exit **3** means at least one readable header has uncovered display area and all headers were readable. The first affected position goes to stderr; check every nonzero `display_outside_data` row in the CSV. Errors 1 and 2 take precedence. With `--changes`, the same gate applies but the CSV reports differences from the first frame, not pixel counts.

Try t02 twice: both headers agree but each misses 699 pixels, so the gate returns 3. Try t03 alone: 16,400 extra pixels outside the display are allowed, so it returns 0. Do not enable this rule for intentionally cropped layers. This checks rectangles, not missing tiles, alpha or image integrity. [Inspect one frame in your browser](https://kit.chcbz.net/tools/openexr-display-data-window-check/).
