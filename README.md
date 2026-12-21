# Kit — Handoff checks before you deliver

[Kit](https://kit.chcbz.net/) is a directory of small tools for ecommerce, print production, and media delivery. The directory helps you find the right check; each tool runs on its own shareable page. When a tool accepts files, it processes them locally in your browser. English is the primary language; a [Chinese directory](https://kit.chcbz.net/zh/) is also available.

**Check a file:** [CSV and databases](#csv-and-databases) · [ZIP and electronics](#zip-and-electronics) · [EPUB and subtitles](#epub-and-subtitles) · [Images and print](#images-and-print) · [Code and web assets](#code-and-web-assets)

**Reproduce a problem:** [Store migrations and payouts](#store-migrations-and-payouts) · [Import and API errors](#import-and-api-errors) · [Podcasts and video](#podcasts-and-video) · [Books and captions](#books-and-captions) · [Design and file formats](#design-and-file-formats)

[Build locally](#build-and-preview-locally) · [Run CSV checks in CI](#csv-header-guard-for-shell-scripts) · [How Kit is tested](#how-kit-is-developed-and-tested)

## Start with your own file

### CSV and databases

- [Check a CSV or TSV for duplicate column names](https://kit.chcbz.net/tools/csv-import-header-collision-review/#csv-local-input). Inspect the first logical record before you import, including headers that wrap across lines.
- [Locate a CSV import error in the original file](https://kit.chcbz.net/tools/csv-record-physical-line-locator/#line-locator-file). Paste the final pandas field-count error or enter a number. [See why line 3 can point to record 3 on physical line 4](https://kit.chcbz.net/tools/csv-record-physical-line-locator/#pandas-parser-error). Export positions without cell values.
- [Check CSV column order before SQLite import](https://kit.chcbz.net/tools/sqlite-csv-destination-column-review/#sqlite-import-order). See why skipping the header can put a price in the SKU column, then compare a positional import with an explicit mapping.
- [Test a CSV importer with 16 fixtures and a negative control](https://kit.chcbz.net/collections/commerce/spreadsheet-export-readback.html#csv-parser-fixtures). Compare the same table across four delimiters, LF/CRLF and UTF-8 BOM variants. [Build the pack](ops/build-csv-import-pack.py) with Python 3, or [download the ZIP](https://kit.chcbz.net/collections/commerce/csv-import-fixtures-v1.zip).
- [Check a partial NDJSON or JSONL export](https://kit.chcbz.net/tools/bigquery-ndjson-physical-record-review/#billing-log-completeness). Find a truncated last line or compare up to 1,200 objects with an independent count for that same excerpt. [Reproduce three missing-record cases before a BigQuery load](docs/bigquery-ndjson-counts.md).

### ZIP and electronics

- [Why can a BagIt checksum pass with an unlisted rights file?](docs/bagit-tag-coverage.md) Check two sample bags, then change one byte in memory. Compare the checksum failures with the [tag coverage report](https://kit.chcbz.net/tools/bagit-custom-tag-coverage/).
- [Check a ZIP for filenames that collide on extraction](https://kit.chcbz.net/tools/zip-delivery-case-collision-review/#report-archive-case). Compare `orders/Day.csv` with `orders/day.csv` before handing the archive to a Windows user. [Check the final ZIP in CI](docs/zip-delivery.md) even if one file was already lost during staging. [Download the standalone Node.js 22 checker](https://github.com/chcbz/kit/releases/tag/zip-delivery-v1.0.0).
- [Check a BOM against a KiCad placement file](https://kit.chcbz.net/tools/pcb-bom-placement-designator-check/). See why `R1` and `r1` produce two findings, then export line numbers without sharing component names.
- [Three placements, two discrepancies](docs/pcb-placement/README.md). Compare a grouped BOM with two JLCPCB-style CPL files. Reproduce the missing FIT and unexpected DNP in a browser or offline with Node.js.

### EPUB and subtitles

- [Check a clickable EPUB table of contents](https://kit.chcbz.net/collections/print/epub-primary-reading-order.html#chapter-missing-from-toc). Compare two valid IDs that land on different headings. Keep source checks separate from reader observations in the downloadable CSV.
- [Check EPUB read-aloud timing in your browser](https://kit.chcbz.net/tools/epub-smil-audio-clip-continuity-review/). Export a CSV of gaps, overlaps and unverified boundaries. Unchecked rows are blank, not zero. The summary is not in the 1.0 ZIP.
- [Why 121 clips yield 99 comparisons](https://kit.chcbz.net/collections/print/epub-primary-reading-order.html#overlay-coverage). Check the public EPUBTest Media Overlays book, then [compare the downloaded CSV independently](ops/verify-overlay-reference.py) with Python 3.11.
- [Try Three Tones](https://kit.chcbz.net/tools/epub-smil-audio-clip-continuity-review/#three-tones). Both chapters last four seconds, but one skips half a second and repeats another half. [Compare three boundary types](https://kit.chcbz.net/tools/epub-smil-audio-clip-continuity-review/#clip-boundaries).
- [See a sample handoff for the two flagged transitions](https://kit.chcbz.net/tools/epub-smil-audio-clip-continuity-review/#smil-review-pilot). The checker and sample are free. The optional US$19 manual review pilot covers up to ten flagged transitions in one EPUB, not listening, device tests or repairs. Ask about availability without sending files.
- [Self-host EPUB SMIL Lab with Nginx](docs/smil-host/README.md). Serve the static checker to editors without uploading books. Includes a loopback configuration and a browser test for two CSV exports.
- [Run EPUB SMIL Lab 1.6.0 offline](https://github.com/chcbz/kit/releases/tag/epub-smil-lab-v1.6.0). Extract the ZIP and open `index.html` to check up to ten SMIL members at a time. Use the seek worksheet to compare omitted clip ends in three books. Filter checked members by gaps, overlaps or omitted ends. Export the full summary without file paths. To package a local build, run `python3 ops/build-smil-lab.py lab.zip` after building the site.
- [Compare an audio file with its EPUB entry](docs/epub-audio-export.md). Matching size and CRC-32 in the ZIP directory does not verify embedded bytes or playback. [Stop at five](https://kit.chcbz.net/collections/print/epub-primary-reading-order.html#switch-test) tests a recording change with a high note outside the selected interval.
- [Check one SRT subtitle file](https://kit.chcbz.net/caption-preflight/#caption-input-heading). See timing and layout findings without uploading the file. The check does not compare cues against audio.
- [Run the offline WebVTT lab](https://github.com/chcbz/kit/releases/tag/webvtt-lab-v1.1.0). Scan a whole file for visible italic tags or compare duplicate cue IDs without uploading your track. The [browser walkthrough](https://kit.chcbz.net/caption-preflight/webvtt-for-html-video.html#find-all-cue-matches) explains why matching text and timing are not enough.

### Images and print

- [Check an image for a target print size](https://kit.chcbz.net/print-size-check/#pixel-target). Compare its two dimensions to a print size and resolution; the pixel check is not a lab approval.
- [Check a wall art collection from Excel or Google Sheets](https://kit.chcbz.net/print-size-check/collection-guide-sample.html#worksheet-brief). Paste the six template columns to check up to 50 pieces locally. For an 8 × 10 inch print at 300 PPI, a 2399 × 3200 px file is one pixel short on width, even with 200 spare pixels in height. A 3000 × 3000 px image fills an 8 × 10 inch frame at 300 PPI but loses 600 px across the width.
- [Why can two 96 PPI scans have different PDF page sizes?](docs/pdf-image-placement.md) Generate three pages with one raster using fpdf2, then compare the [image placement report](https://kit.chcbz.net/tools/pdfimages-effective-ppi-review/#scan-size) with the actual page boxes.
- [Compare trim and bleed in two PDF proofs](https://kit.chcbz.net/tools/pdf-proof-final-trim-bleed-review/#local-proof-pdfs). Read one corresponding page from each file locally and compare the final page boxes against your printer's bleed requirement. This does not inspect artwork coverage.
- [Why a TIFF can look different in Pillow when opened by filename](docs/tiff-orientation.md). Check all eight orientations with one tiny multipage test image and compare decoded pixels with the expected corners.
- [Why two 400 × 300 EXR windows can miss 699 pixels](docs/exr-coverage.md). [Check a long EXR sequence from the terminal](docs/exr-coverage.md#check-a-long-openexr-sequence-from-the-terminal) and export coverage or header changes by position. [Stop on uncovered display pixels](docs/exr-coverage.md#stop-a-render-handoff-on-missing-display-coverage) even if every frame has the same crop. [Check an OpenEXR header locally](https://kit.chcbz.net/tools/openexr-display-data-window-check/#exr-trace) or verify all 16 reference files against the expected CSV.

### Code and web assets

- [Catch duplicate JSON keys before parsing](https://kit.chcbz.net/tools/json-i-json-duplicate-member-review/#unicode-names). [Download the standalone Node.js 22 CLI](https://github.com/chcbz/kit/releases/tag/json-members-v1.1.0) or build it with `node ops/build-json-members.cjs > check-json-members.cjs`. Run `node check-json-members.cjs < input.json`. For JSON Lines, run `node check-json-members.cjs --jsonl < events.jsonl` (up to 5 MiB, 50,000 UTF-16 units per record, no BOM or blank records). Each record has its own key scope. Invalid input suppresses partial results. For a single JSON document add `--lines` for editor-friendly `line:column` positions. Add `--nfc` before the redirect to flag distinct names that normalize together. Output: 1-based UTF-16 opening-quote positions after BOM removal, no keys or values. Exit 0: no findings; 1: findings; 2: invalid input or usage. Limit: 50,000 UTF-16 units per document, depth 70. [Check JSON examples in generated HTML docs](docs/html-json-examples.md) without reserializing them. [Check staged JSON with pre-commit](docs/json-pre-commit.md), including a test where the working copy is clean but the staged file still has a duplicate.
- [Locate a broken UTF-8 sequence in a CBOR text chunk](docs/cbor-chunks.md). Compare three encodings of the same payload with a short Python example and the browser checker.
- [Find duplicate OpenAPI operation IDs](https://kit.chcbz.net/tools/openapi-operation-id-uniqueness-review/). Open a local OpenAPI 3.0 or 3.1 JSON description. Two methods on the same path can share an ID by mistake. Compare inline paths, callbacks and 3.1 webhooks together. Referenced Path Items and Callback Objects are counted but not resolved.
- [Compare a WOFF2 download with the original build](https://kit.chcbz.net/tools/woff2-header-length-readback/). [Download the standalone WOFF2 checker](https://github.com/chcbz/kit/releases/tag/woff2-delivery-v1.0.0). [Check a WOFF2 build and saved response in CI](docs/woff2-ots.md#is-the-html-in-the-build-or-only-in-the-download) with Node.js 22. Equal sizes can hide a changed byte. Find the first differing offset or check the declared length when you only have the download. For an uncompressed TTF or OTF, [compare bold and italic flags](https://kit.chcbz.net/tools/opentype-style-flag-agreement-review/) instead. [Reproduce two Chromium OTS errors without downloading a font](docs/woff2-ots.md).
- [Calculate HTTP cache age](https://kit.chcbz.net/tools/http-cache-corrected-age-readback/). Paste the Date and Age headers from one response. Compare two RFC 9111 calculations when the clocks disagree.

## Try a worked example

### Store migrations and payouts

- [Shopify shows sold out with ten units in Admin](https://kit.chcbz.net/tools/shopify-variant-inventory-policy-readback/#sold-out-with-stock). Compare the selected variant, not the whole product. A sibling can still be available. [Use the two-row comparison log](https://kit.chcbz.net/collections/commerce/variant-media-and-catalog-prices.html#stock-vs-storefront) to record which flag disagreed without changing stock.
- [Resolve competing targets for one Shopify URL](https://kit.chcbz.net/redirect-desk/signoff/#run-title). Copy the header and rows from Excel or Google Sheets, choose **Spreadsheet cells (tabs)**, and download one question per conflicting path. The decision sheet is not an import file.
- [Check a migration against six local HTTP captures](https://kit.chcbz.net/collections/commerce/soft-404-after-migration.html#cutover-captures). Run `node public/collections/commerce/redirect-cutover-status-readback.cjs --captures` with Node.js 18+. Compare the final URL with the approved page, then check the content and hop count separately. No live website needed.
- [Find many old URLs pointing to one Shopify destination](https://kit.chcbz.net/redirect-desk/check.html#shared-help). Compare a homepage fallback with a product consolidation. Download a worksheet for recording the reason for each move, not for importing redirects.
- [Review a Shopify redirect CSV before migration](https://kit.chcbz.net/redirect-desk/sample-review.html#review-scope). Start with a fictional nine-row map, see the difference between a file finding and a merchant decision, then choose the free local checker or see what the optional manual review covers. Neither checks live HTTP responses.
- [Test commission matching with two $125 exports](docs/commission-matching/README.md). Download two CSV inputs and an answer key. Check short payments, unknown policies and repeated transaction IDs before clearing a statement.
- [Check invoice prepayments and rounding in Excel](https://kit.chcbz.net/collections/commerce/supplier-statement-ap-exception-handoff.html#payment-rounding). Compare the amount due against a separate payment allocation, then test two adjustments that cancel.
- [Find two wrong payout rows even when the bank deposit matches](https://kit.chcbz.net/collections/commerce/stripe-charge-amount-handoff.html#payout-total-matches-row-errors). Open the fictional four-column TSV in the browser-local checker, compare row net amounts, and export only line numbers and finding codes. No bank connection, account, or API key needed.

### Import and API errors

- [Trace two Python import errors](docs/python-error-paths.md). Locate an unexpected nested key with jsonschema or identify the cell behind an openpyxl shared string error. Includes runnable checks and a pair of workbooks.
- [Why can a pandas anti join drop both blank orders?](https://kit.chcbz.net/collections/commerce/csv-blank-records-pandas.html#pandas-anti-nulls) Try the [three CSV examples](https://kit.chcbz.net/tools/pandas-merge-null-key-preview/#null-anti-join), or run [the comparison script](docs/pandas-merge-check.py) with `uv run docs/pandas-merge-check.py` and Node.js 22. It checks missing-key counts, not total rows, across 75 cases and six join types.
- [Reproduce a JavaScript timestamp rounding error](docs/protobuf-nanoseconds.md). See how two adjacent nanosecond integers land in the previous millisecond, then check the exact Protobuf fields.
- [Compare missing, empty and nilled XML elements](docs/xsd-nil.md). See why one space can invalidate a nilled SKU. Run 64 offline checks against xmllint with Node.js 22.
- [Check XSD decimal digit limits](https://kit.chcbz.net/tools/xsd-decimal-digit-facet-review/#quantity-digits). With three total digits and zero fractional digits, `120.00` passes, `1200.00` fails the total limit and `12.50` fails the fractional limit. Download the small XSD and three XML controls to reproduce the distinction with `xmllint`.
- [Check OpenAPI 3.0.4 and 3.1.1 parameter overrides](https://kit.chcbz.net/tools/openapi-operation-parameter-override-review/#query-required). Compare two resolved arrays to see why a required query parameter becomes optional. [Test 404 vs 4XX vs default](https://kit.chcbz.net/tools/openapi-response-code-precedence-review/#status-range) on a list of response keys. These focused checks do not validate a whole API description or contact a server.
- [PostgreSQL COPY: why did a blank skip the column default?](docs/postgres-copy.md) Compare NULL and empty strings, then [test quoted vs doubled backslashes](docs/postgres-copy.md#does-doubling-a-backslash-escape-a-csv-default-marker) with five SQL checks.
- [Why did COPY load one row instead of three?](https://kit.chcbz.net/tools/postgres-copy-csv-end-marker-review/#copy-marker-case) Compare the same five CSV lines in PostgreSQL 17 and 18. The inline psql client stops on line 2, inside a quoted field.
- [Share a CSV importer error without sharing the data](https://kit.chcbz.net/collections/commerce/spreadsheet-export-readback.html#csv-position-only-handoff). Use the unchanged fictional CSV to trace original line 2404 to the record spanning lines 2403–2405, then share the position without cell values or filenames.
- [Reproduce a dropped CSV row in PHP 8.4](https://kit.chcbz.net/collections/commerce/spreadsheet-export-readback.html#php-csv-trailing-backslash). Run the same in-memory CSV through two explicit escape settings and compare the record count and exact fields. No input files or dependencies beyond PHP.

### Podcasts and video

- [Test how your editor displays non-square pixels](docs/sd-pixel-aspect/README.md). Compare four 720 × 576 MP4s with identical decoded frames. [Download the offline worksheet and clips](https://github.com/chcbz/kit/releases/tag/sd-pixel-aspect-v1.0.0) to compare browser dimensions with your editor and export width differences as CSV.

- [Which podcast episode is newest?](https://kit.chcbz.net/tools/podcast-rss-pubdate-order-check/#example) On the same day, 09:00 at UTC−04:00 comes after 12:00 UTC. [Compare two feeds by episode GUID](https://kit.chcbz.net/tools/podcast-rss-release-date-migration-diff/#guid-coverage) to separate a real change from a feed reorder.
- [Find missing RSS subscriptions when both OPML files have three feeds](https://kit.chcbz.net/tools/podcast-opml-feed-url-preflight/#opml-compare). Run the fictional comparison or download the [original](https://kit.chcbz.net/tools/podcast-opml-feed-url-preflight/three-before.opml) and [new export](https://kit.chcbz.net/tools/podcast-opml-feed-url-preflight/three-after.opml). Two URLs match. Before position 2 and after position 3 differ. A URL change can look like a removal and an addition; no feeds are contacted.
- [Reproduce a stale RSS length after adding an MP3 title](https://kit.chcbz.net/collections/media/podcast-migration-missing-episode.html#tagged-tone). Run `python3 ops/check-podcast-tone.py` from the repository root. Add `--live` to verify the public HEAD, full GET and two-byte range responses. No packages required.
- [Check two episodes that play the same audio](https://kit.chcbz.net/collections/media/podcast-migration-missing-episode.html#audio-recheck). Compare the two RSS exports and download a findings CSV without private media URLs.
- [A 96-frame cut plays but the VFX pull is short](https://kit.chcbz.net/tools/shot-handle-pull/#missing-handles). Check the four frames beyond the edit separately from the frames you see during playback.
- [Make an FFmpeg contact sheet from ten numbered PNGs](docs/ffmpeg-contact-sheet.md). Run the standalone Python example to generate the frames, verify the grid pixel by pixel and locate frame 10 despite two empty slots.
- [Reproduce a 1 ms approval gap in an FFmpeg blackdetect log](docs/ffmpeg-blackdetect.md). Generate 75 frames without a source file and compare three CSV outcomes.

### Books and captions

- [Did the EPUB export cut off the narration?](https://kit.chcbz.net/collections/print/epub-primary-reading-order.html#media-overlay-clip-continuity) Compare a book with two recordings. The 32 extra bytes in one MP3 are a title tag, not extra speech.
- [Reproduce EPUBCheck RSC-005 on line 7](https://kit.chcbz.net/collections/print/epub-container-and-isbn-handoff.html#rsc-005-meta). Compare two complete EPUBs. Only the XHTML encoding declaration changes; the manifest still uses `application/xhtml+xml`.
- [Read a three-cue SRT timeline](https://kit.chcbz.net/caption-preflight/worked-example.html#srt-overlap-report-scope). See why cues 1 and 3 overlap for two seconds while the three-way overlap lasts only one.
- [Separate zero-length SRT cues from reversed timestamps](https://kit.chcbz.net/caption-preflight/?example=duration-errors#results). In this three-cue example, line 6 has equal timestamps and line 10 ends 100 ms before it starts. Filter and export each group separately.
- [Teach subtitle reading speed and cue gaps offline](https://kit.chcbz.net/caption-preflight/srt-delivery-student.html#student-download). Give students two fictional SRT files, a printable worksheet and an editable answer sheet in one ZIP. Keep the [instructor key](https://kit.chcbz.net/caption-preflight/srt-delivery-classroom.html) separate.
- [Check an SRT revision against the same delivery brief](https://kit.chcbz.net/caption-preflight/checklist-sample.html#classroom). Reproduce three findings, then rerun the revised file without changing the limits. A clean file report still does not verify speech sync.
- [Find a WebVTT word timestamp hidden by a stray bracket](https://kit.chcbz.net/caption-preflight/webvtt-for-html-video.html#inline-timestamp-before-remux). Compare the raw and escaped forms and check the original position without uploading the track.
- [Find the extra folder in a SCORM ZIP](https://kit.chcbz.net/tools/scorm-zip-root-manifest-check/?via=kit-readme#example). Compare the wrapped and root-level layouts. This checks entry names, not LMS playback.

### Design and file formats

- [Why does Ø have two different heights?](docs/truetype-stored-bounds.md) Compare the stored TrueType glyph bounds with an unscaled FreeType control box, then [check both Windows clipping edges](https://kit.chcbz.net/tools/opentype-windows-glyph-clip-review/#input-heading) locally.
- [Check mirrored bleed on a book interior PDF](https://kit.chcbz.net/collections/print/book-interior-binding-bleed.html#export-size-before-bleed). Enter the printer's per-edge limits in inches or millimetres; page box geometry alone does not prove artwork coverage.
- [See why the same text colors can pass at one size but fail at another](https://kit.chcbz.net/tools/wcag-text-contrast-size-threshold/?via=kit-readme#worked-example). The color ratio stays the same; the WCAG AA threshold can change.
- [Find out whether an APNG's default image is part of the animation](https://kit.chcbz.net/tools/apng-animation-control-frame-count-review/?via=kit-readme#maintenance-workflow). The two files put `fcTL` on different sides of the first `IDAT`; the example does not test player behavior.
- [Compare IFC revision inventories by authoring key](https://kit.chcbz.net/tools/ifc-revision-globalid-inventory-review/). Select **Load example**, then **Run**. One pair keeps its GlobalId; five rows need review. The [CSV exercise](https://kit.chcbz.net/collections/print/ifc-revision-id-handoff.html) explains why a missing row is not proof of deletion. This does not open IFC models. [Run the inventory comparison from a shell](docs/ifc-inventory.md) or [download the offline exercise](https://kit.chcbz.net/collections/print/ifc-inventory-lab.zip) and open `index.html` in the extracted folder. The browser version needs no Node.js installation. To reproduce the checks locally, run `node --test ops/ifc-revision-inventory.test.cjs tools/bulk/ifc-inventory-cli.test.cjs`.
- [Why a 12 MP IIIF export can still exceed a download limit](docs/iiif-output.md). Compare a real service’s pixel budget with a separate 3,000 px client cap. [Try the two checks locally](https://kit.chcbz.net/tools/iiif-image-output-limit-check/#client-service-limit-proof).
- [Compare glTF and GLB extension requirements](https://kit.chcbz.net/tools/gltf-required-extension-receiver-check/#meshopt-names). [Compare two local exports](https://kit.chcbz.net/tools/gltf-required-extension-receiver-check/#compare-exports) to see what changed from optional to required. Switch between EXT-only and KHR-only receivers for two BrainStem models. A matching extension name is not a rendering test.
- [Check XLIFF 2.0 inline codes](https://kit.chcbz.net/tools/xliff20-segment-inline-code-review/#native-data-reference-example). A matching placeholder ID can still point to `{tax}` instead of `{subtotal}`. The control changes the reference but keeps the same text. Only the first segment is flagged. With Playwright and Chromium installed, run [the local checks](ops/check-xliff-inline-browser.cjs) using `node ops/check-xliff-inline-browser.cjs --local`.
- [Read a GeoPackage geometry type with SQLite](https://kit.chcbz.net/collections/print/map-delivery-coordinate-readback.html#gpkg-prefix). The [sample query](public/collections/print/gpkg-prefix.sql) replaces envelope values with zeros and omits the coordinate payload for standard, correctly encoded geometries.
- [Compare two rotated GeoTIFF crops](https://kit.chcbz.net/collections/print/map-delivery-coordinate-readback.html#rotated-crop-files). Reproduce a shifted bottom edge with identical pixel arrays. [Verify the archive using Rasterio](ops/check-rotated-crop.py).
- [Test whether a point lies on a GeoJSON bbox edge](https://kit.chcbz.net/tools/geojson-antimeridian-bbox-readback/). Compare latitudes `1e-7` and `101e-9` without rounding. This checks declared bounds, not polygon containment.

The examples use fictional data and require no account. [Subscribe to Field Notes](https://kit.chcbz.net/invitations/field-notes.rss) for more checks and downloadable examples. For a narrower reading list, follow [EPUB Production](https://kit.chcbz.net/invitations/epub-field-notes.rss) or [import six topic feeds](https://kit.chcbz.net/invitations/kit-topics.opml) in an RSS reader.

## When the row count matches but the delivery is wrong

| Symptom | What to compare |
| --- | --- |
| All four copper layers are declared but L2 is missing | [Compare Gerber Job paths with ZIP entries](https://kit.chcbz.net/tools/gerber-job-zip-layer-readback/). Choose **Move L2 into backup** to see why the same filename in another folder is not a match. |
| A listing marked MATCH looks identical to the label | [Check the label worksheet](https://kit.chcbz.net/tools/packaging-label-listing-log-review/). Choose **Run with a no-break space** to locate the mismatch in `50 mL` without exporting product text. |
| Two ZIP filenames look identical | [Inspect the first differing Unicode character](https://kit.chcbz.net/tools/zip-delivery-case-collision-review/#zip-unicode-compare). Open the pair locally; the exported report omits both paths. |
| A blank field changes after a spreadsheet save | [Compare PostgreSQL COPY classifications](https://kit.chcbz.net/tools/postgres-copy-csv-null-review/#spreadsheet-save). With the default CSV settings, an unquoted empty field is NULL and `""` is an empty string. |
| Two CSV files become one after unzipping | [Check the ZIP file list](https://kit.chcbz.net/tools/zip-delivery-case-collision-review/#example) for duplicate paths and case differences such as `orders/Day.csv` and `orders/day.csv`. A collision warning is not a simulation of your filesystem. |
| A long ID looks different after saving | [Compare the same rows by a separate key](https://kit.chcbz.net/tools/csv-identifier-roundtrip-review/#identifier-scientific-notation). `00012300` and `1.23E+4` represent the same number, but not the same text key. |
| Only some imported dates are four years off | [Run the three-row date example](https://kit.chcbz.net/tools/xlsx-import-epoch-shift-review/#example). Adding 1,462 days to every date would fix one row and break a correct one. |

## CSV header guard for shell scripts

Two columns called `price` can silently collapse into one dictionary key. CSV Header Guard checks the first record before you map values by name.

[![CSV Header Guard rejects sku,price,price at column 3 (exit 1). With sale_price as the last heading, the same command passes (exit 0).](docs/csv-header-guard.png)](https://kit.chcbz.net/collections/commerce/csv-duplicate-header-case.html#guard)

**[Try the offline SQLite exercise (ZIP)](https://github.com/chcbz/kit/releases/tag/csv-header-guard-v1.2.0)**. Extract the named ZIP, open the csv-header-guard folder and run `python3 csv-header-guard-lab.py`. See why SQLite rejects a case-only pair and how a price can land in two different columns, without installing packages or touching a database file.

[Download the Python script](https://kit.chcbz.net/collections/commerce/csv-exact-header-guard.py) or use the [source in this repository](public/collections/commerce/csv-exact-header-guard.py). No site build, database or external package is required. From the repository root, run these examples separately:

```sh
cd public/collections/commerce
python3 csv-exact-header-guard.py sqlite-import-reversed-header.csv --required-from sqlite-import-target-order.csv
python3 csv-exact-header-guard.py sqlite-import-reversed-header.csv --ordered-from sqlite-import-target-order.csv
```

The first command **passes** (exit 0): both required names are present. The second **rejects** the same file (exit 1): the price comes before the SKU. [Reproduce the swapped values in SQLite](https://kit.chcbz.net/collections/commerce/csv-duplicate-header-case.html#ordered-csv-headers).

- Without a template the guard rejects blank and duplicate headings. Names are case-sensitive; spaces are significant.
- The 1.2 ZIP and standalone script include `--reject-ascii-case-collisions`. This catches `Salinity,salinity` before a SQLite import without changing exact template matching. [Compare both commands](https://kit.chcbz.net/collections/commerce/csv-duplicate-header-case.html#normalized-header).
- Use `--required-from` for a name-based mapping that allows extra columns. Use `--exact-names-from` to allow reordering but reject extra and missing columns (version 1.1 or later). Use `--ordered-from` for an exact positional match. Both files must use the same separator: comma by default, or specify `--separator tab`, `--separator semicolon` or `--separator pipe`.
- If you know the input width, add `--expect-columns 3` for a three-column header. [See how an incorrect separator can hide a duplicate](https://kit.chcbz.net/collections/commerce/csv-duplicate-header-case.html#pipe-delimited-header).
- Only the first logical record is checked (UTF-8, optional BOM, quoted newlines allowed). Diagnostics identify positions instead of printing column names. Exit 2 means an invocation, file access, decoding or parsing error. Stop the import on either nonzero exit. A pass does not validate data rows.

From the repository root, run `python3.11 ops/check-required-csv-headers.py` for the regression tests.

## Check a Shopify redirect CSV in CI

[Redirect Desk](https://kit.chcbz.net/redirect-desk/check.html#local-redirect-summary) checks the map without fetching destinations. The same parser runs in the browser and in Node.js. To try the current checker after cloning this repository, no site build or npm install is needed:

```sh
cd public/redirect-desk
node summary.cjs < example-map.csv
# Exit 1: four errors (loop and competing targets), two reviews (extra hop and duplicate).
node summary.cjs < example-reviewed-map.csv
# Exit 0: no findings from these map checks.
```

Use Node.js 22 with a UTF-8 comma CSV (up to 2 MiB and 10,000 data records). Exit 1 includes review-only findings; exit 2 means no usable report. A record can have multiple findings. The JSON summary omits filenames, URLs and row numbers. Keep private maps out of public repositories, logs and artifacts. Inspect affected records with the [browser checker](https://kit.chcbz.net/redirect-desk/check.html); test live routes and coverage separately.

To run the browser version from the repository root, use `python3 -m http.server 8080 --bind 127.0.0.1 --directory public` and open `http://127.0.0.1:8080/redirect-desk/check.html`. This serves the checked-in redirect files only as part of the public tree; build the site below for the full directory.

## Build and preview locally

Requires Node.js 22 and Python 3.11. These commands rebuild the static site from your checkout without a server account or API keys. Run them in a development checkout, not in the production web root.

```sh
bash ops/build-site.sh
python3.11 -m http.server 8080 --directory public
```

Open [localhost:8080](http://localhost:8080/). Inquiry forms and production analytics are not part of the local static preview. Do not submit real customer information when testing the preview.

- `tools/bulk/`: tool definitions, examples, and browser-local processing.
- `portal/`: directory templates, search terms, static sitemap entries, and shared assets.
- `public/`: hand-maintained guides, standalone tools, and public sample files. The build generates the remaining tool pages and directory pages here.
- `ops/`: static build scripts and link checks. Production deployment configuration and runtime data are not part of this repository.

When changing a tool, edit its source and rebuild. Do not commit generated pages under `public/tools/`. Keep the original licenses for any third-party components used on other pages.

On pushes to `main` and pull requests, the **Check Kit** workflow rebuilds the site from a clean checkout and runs regression tests. It does not deploy the site or access production data.

To check public search delivery without signing in, run `node ops/check-search-public-serve.cjs`. It compares a small set of live pages, robots.txt, and the sitemap across ordinary and search crawler User-Agent headers. This does not check actual crawler visits, indexing, or rankings.

[Case study: how a clean build lost or rolled back 117 lastmod values without losing a URL](docs/sitemap-clean-rebuild.md).

Every build checks that a fresh sitemap and an incremental one agree on URLs,
editorial dates and image references. To run just this check after building,
use `python3.11 ops/check-sitemap-rebuild.py`. Record material changes in
`portal/build.py` rather than editing the generated sitemap alone. A clean CI
build cannot detect dates lost relative to production without a baseline.

Before replacing the production sitemap, save a fresh copy of
`https://kit.chcbz.net/sitemap.xml` outside the checkout and run
`KIT_SITEMAP_BASELINE=/absolute/path/published.xml bash ops/build-site.sh` in
an isolated staging checkout. The release check fails on lost URLs and
missing or older editorial dates. For a sitemap-only candidate, run
`python3.11 ops/check-sitemap-release.py /absolute/path/published.xml /absolute/path/candidate.xml`
before copying it to production. A reviewed retirement may be listed explicitly
with `--expect-removed <canonical-url>`; the option does not waive date checks.
For substantial content changes, record the actual revision date in
`editorial_updates` in `portal/build.py`. Append
`--expect-revision YYYY-MM-DD <canonical-url>` to the release check for
each changed page. This catches dates that stayed stale or absent across
both builds. A deploy or analytics change alone does not justify a new date.

To regression-test the built directory search with Playwright and Chromium installed, serve the rebuilt site on loopback and run `KIT_GUIDE_ORIGIN=http://127.0.0.1:8080 node portal/check-worked-guide-search.cjs`. This exercises both languages, exact guide links, offline typing, and searches that must not match.

## How Kit is developed and tested

Kit makes extensive use of generative AI (OpenAI Codex) to write and revise JavaScript tools, HTML and CSS, documentation, fictional examples, and tests. This includes Caption Preflight. The browser checks themselves use local code, not an AI service, to examine your files.

Development includes AI-assisted code review, checks against expected outputs, and browser tests for selected workflows. We do not claim independent human review of every change. The [CI workflow](.github/workflows/check.yml) rebuilds the site, checks links, and runs automated tests. For example, run `node --test tools/caption-preflight/test.cjs` to compare the published SRT fixtures with expected timing findings. The [browser check for pasted photo dimensions](ops/check-print-pair.cjs) is a separate manual test, not part of CI.

Passing tests only covers the cases exercised. Check the result against your own delivery brief: a subtitle timing report cannot confirm speech sync, and a pixel calculation cannot predict a printer’s output.

## Contributing

Use English for repository documentation and the default product copy, including tool titles, labels, help text, and examples. If a change affects a localized directory listing, keep the translation in sync. Keep existing tool URLs stable so bookmarked and shared links still work.

If a result or worked example is hard to reproduce, [report it as a public GitHub issue](https://github.com/chcbz/kit/issues/new?template=tool-feedback.yml). Include the tool's public URL without query parameters, the result you expected, and the smallest fictional example that shows the difference. Do not include real files, customer details, private URLs, credentials, or financial records. For a workflow suggestion that need not be public, use Kit's [private feedback form](https://kit.chcbz.net/inquire/?purpose=feedback) without attaching client material.

## Original prototype: Redirect Desk

[Redirect Desk](https://kit.chcbz.net/redirect-desk/) checks CSV redirect maps before a store migration. Try the [live checker](https://kit.chcbz.net/redirect-desk/check.html) or the [merchant sign-off example](https://kit.chcbz.net/redirect-desk/verify-signoff.html?example=launch-scope#launch-export). Compare an approved path missing from the revision with a path that leads to a loop. The original buyer hypothesis was freelancers handling WooCommerce-to-Shopify migrations. They could use the check on each new project, while an individual merchant might only need it once. The experiment therefore tested per-project pricing before a subscription.

To try the prototype, open the root `index.html` in a browser. Select **Try example** or open your own UTF-8 CSV. Keep `preflight.js` alongside `index.html`. No installation, internet connection, or store access is required. See `example-map.csv` for the sample input and `example-findings.csv` for the example report. Run `node --test preflight.test.cjs` to check the prototype's rules.

The prototype compares exact paths in the file. It does not crawl live pages or import redirects into Shopify. Record numbers include the header, and one record can have multiple findings. Absolute URLs, query strings, and conflicting destinations need human review. The findings report is not a corrected redirect map and should not be imported as one. Customer files are not uploaded by default.

## Original one-week pricing experiment

The following was a test plan, not current pricing or evidence of demand.

1. **Find people with a migration in progress.** Search Upwork for `WooCommerce to Shopify migration 301 redirects` or `Shopify URL redirect mapping`. Distinguish open buyer requests from seller ads. Look for ten active projects or migration providers. If the channel does not reach enough qualified people, try another one before drawing conclusions. Follow platform rules and do not send bulk messages.
2. **Show the inputs and findings together.** Start with the fictional example: rows 4 and 5 redirect `/uk-sale` and `/sale` to each other. Do not ask for store access. If a buyer is interested, use a redacted subset that preserves the source-to-destination relationships. A subset may miss chains that cross its boundaries.
3. **Test US$19 for one map of up to 500 rows and 20 flagged records.** The free example is a self-check. The proposed paid review covers flagged records and duplicate entries, with a row-numbered fix list and any destination decisions clearly left to the buyer. It excludes store edits, organic-traffic guarantees, and verification that destination pages exist. Confirm permission to process the file and an approved payment channel before accepting work.
4. **Track outcomes rather than opinions.** Record outreach, relevant replies, sample files offered, payments, and delivery time. A first payment justifies another test; it does not prove subscription demand. If three people provide samples but none buys, ask whether their existing tools suffice or the deliverable is wrong. If nobody responds, test the channel or wording before adding features.

Sample offer:

> I review redirect maps before a Shopify migration. In this sample, rows 4 and 5 point back to each other. For $19, I’ll review one CSV (up to 500 rows with up to 20 flagged records) and return a row-numbered fix list, with any destination choices left for you to confirm. No store access required. Would that be useful for your current migration?
