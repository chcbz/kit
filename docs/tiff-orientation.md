# TIFF Orientation in Pillow: opening a filename vs BytesIO

A scan can look wrong even if the Orientation tag is correct. On page 6 of this test file, the stored image is 3 × 2 and the expected display is 2 × 3. With Pillow 13.0.0 on Linux, both input paths reported 2 × 3 after seeking to the page. **After decoding**, one returned 3 × 2 and put the wrong pixel in the upper left.

[Download the 1,160-byte TIFF](https://kit.chcbz.net/tools/tiff-scan-page-orientation-readback/orientation-1-to-8.tif) or generate it from the repository root:

```sh
node -e "require('node:fs').writeFileSync('orientation-1-to-8.tif',require('./ops/tiff-orientation-fixture.cjs')(false,true))"
```

Each page stores one uncompressed strip. The six grayscale levels are 0, 51, 102, 153, 204 and 255. Label them 0 through 5. The stored rows are always `012 / 345`; the Orientation value changes from 1 through 8. The asymmetric grid distinguishes a flip from a rotation even when the dimensions agree.

## Compare the actual decoded pixels

Run beside the downloaded file. Use the version in your conversion pipeline. To reproduce the historical result, use Python 3.11 and Pillow 13.0.0 in an isolated environment with this fixture only.

```python
from io import BytesIO
from pathlib import Path
from PIL import Image, __version__

path = Path("orientation-1-to-8.tif")
print("Pillow", __version__)
expected = ["012345", "210543", "543210", "345012",
            "031425", "304152", "524130", "251403"]
for label, source in [("path", path), ("memory", BytesIO(path.read_bytes()))]:
    with Image.open(source) as image:
        assert image.n_frames == len(expected)
        for i, order in enumerate(expected):
            image.seek(i)
            before = image.size
            image.load()
            pixels = image.tobytes()
            shape = (3, 2) if i < 4 else (2, 3)
            ok = image.size == shape and pixels == bytes(51 * int(x) for x in order)
            print(label, i + 1, before, image.size, list(pixels), "OK" if ok else "DIFF")
```

For page 6 in that run:

| Input | Before load | After load | Pixels in row order |
| --- | --- | --- | --- |
| Filename | 2 × 3 | 3 × 2 | 204, 102, 0, 255, 153, 51 |
| BytesIO | 2 × 3 | 2 × 3 | 153, 0, 204, 51, 255, 102 |

The filename path differed on pages 5–8. The memory path matched all eight. Pillow [merged a fix for mapping rotated TIFFs at stored size](https://github.com/python-pillow/Pillow/pull/10222) after [13.0.0](https://github.com/python-pillow/Pillow/releases/tag/13.0.0). A build with that fix may agree on all pages. This test does not generalize to every compression mode, decoder or PDF exporter. Loading an entire production scan into memory is not the recommended fix.

## Before converting a batch

1. [Read the TIFF tags locally](https://kit.chcbz.net/tools/tiff-scan-page-orientation-readback/#local-scan). The checker predicts corner placement from the main image directories without decoding the pixels.
2. For Orientation 6, the stored bottom left (153) should reach the displayed top left. For Orientation 2 the width stays the same, but the stored top right (102) should move there instead.
3. Run the fixture through the same input path as your actual converter. Check the **output** at high zoom. If it already honors the tag, another rotation or reflection will change a correct result.
