# Same 96 PPI scan, two different PDF page sizes

A PDF viewer clips a scan on page 2 and shows it in full on page 3. Both placements report **96 × 96 PPI**. Which one has the wrong paper size?

[Try the three-row listing](https://kit.chcbz.net/tools/pdfimages-effective-ppi-review/scan-placement-list.txt) in the [PDF image PPI checker](https://kit.chcbz.net/tools/pdfimages-effective-ppi-review/#scan-size). Set the minimum to **300** and run. Page 1 is at the displayed threshold, not below it. Compare the estimated image sizes with the page boxes below.

| Page | Stored pixels | Reported PPI | Full image, inches | MediaBox, points |
| --- | --- | --- | --- | --- |
| 1 | 2550 × 3300 | 300 | 8.5 × 11 | 612 × 792 |
| 2 | 2550 × 3300 | 96 | 26.56 × 34.38 | 612 × 792 |
| 3 | 2550 × 3300 | 96 | 26.56 × 34.38 | 1912.5 × 2475 |

For a Letter job, **page 2 has the right paper but the image overflows**. Change the image placement. **Page 3 fits the image on oversized paper**. Set both the page and the image dimensions. The same grayscale image object appears on all three pages. Replacing the scan would not fix either layout.

## Reproduce locally

With Python 3.11+, [uv](https://docs.astral.sh/uv/) and Poppler's pdfimages and pdfinfo on PATH, run from the repository root in a POSIX shell. Choose a fresh output filename.

```sh
uv run docs/pdf-image-placement.py > images.txt
```

[The script](pdf-image-placement.py) uses fpdf2 and Pillow to draw a border and a diagonal on a synthetic scan. It writes the PDF in a temporary directory, prints page boxes to stderr and sends only the image listing to stdout. It takes no customer files. To inspect the PDF visually, call the script's make_pdf function with an unused output path instead of main.

In this test, one point is 1/72 inch. The width at 96 PPI is 2550 / 96 × 72 = 1912.5 points. With your own file, check the CropBox as well as the MediaBox. Displayed PPI can be rounded; clipping, transforms and a non-default UserUnit need separate inspection. The image listing alone cannot distinguish pages 2 and 3 by paper size.

[Poppler pdfimages manual](https://manpages.debian.org/bookworm/poppler-utils/pdfimages.1.en.html) · [Poppler pdfinfo manual](https://manpages.debian.org/bookworm/poppler-utils/pdfinfo.1.en.html) · [fpdf2 image sizing](https://py-pdf.github.io/fpdf2/Images.html)
