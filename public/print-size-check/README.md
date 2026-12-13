# Print Size Check

[Try a 3600 × 4800 photo in an 8 × 10 inch frame](https://kit.chcbz.net/print-size-check/?example=frame-crop#result) · [Check your own dimensions](https://kit.chcbz.net/print-size-check/#artwork)

Will a print lose part of the photograph even if it meets the lab’s resolution target? In the example, **both layouts exceed 300 PPI**. Only one preserves the whole composition.

| Layout | Effective resolution | What happens |
| --- | ---: | --- |
| Fill an 8 × 10 in opening | 450 PPI | A centered crop removes 150 source pixels at the top and 150 at the bottom. |
| Fit the whole photo | 480 PPI | The image measures 7.5 × 10 in. Centering leaves a quarter inch on each side. |

Choose **Preview fit without cropping** to switch layouts. For a mounted print, measure the visible opening, not the outer frame. These are geometric estimates, not a check of focus, bleed, printer margins or paper quality. No pixels are resampled.

## Check a collection without uploading artwork

Open the [batch worksheet](https://kit.chcbz.net/print-size-check/collection-guide-sample.html#worksheet-brief) and choose **Try three sample artworks**. All three pass the 300 PPI check, but line 4 is square. In an 8 × 10 inch opening, filling trims 300 pixels from each side; fitting leaves an inch above and below. The preview shows both choices.

For your own files, paste up to 50 rows from a spreadsheet or edit the [CSV template](collection-dimensions-template.csv). Keep the header and replace all three fictional rows. The downloadable findings identify rows by line number, not by filename.

## Run locally

From the root of a Kit checkout, start a local static server:

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory public
```

Open <http://127.0.0.1:8000/print-size-check/?example=frame-crop#result>. No build, account, API key or external AI service is needed for the calculator. The optional production analytics script is not part of a raw checkout; a missing analytics asset does not affect the local calculations. The hosted inquiry service is not part of this local preview.

[calc.js](calc.js) implements the math. [ui.js](ui.js) reads local JPEG, PNG or WebP images and renders the reports. Images are not uploaded. The [hosted privacy notice](https://kit.chcbz.net/privacy.html) explains usage measurement. For multiple photographs, [check a dimensions CSV](https://kit.chcbz.net/print-size-check/collection-guide-sample.html#worksheet-brief) against a 300 PPI target. The local worksheet is free; a separate manual buyer-guide service is optional.

## Check the math

Run from the repository root with Node.js 22, without installing packages:

```sh
node --test tools/print-size-check/test.cjs ops/print-collection-brief.test.cjs
```

[MIT license](../../LICENSE)
