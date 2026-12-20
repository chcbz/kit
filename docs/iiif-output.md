# Why a 12 MP IIIF export can still exceed a download limit

A researcher needs a 3:4 detail from a digitized page. The proposed export is
3,000 × 4,000 px. An image service allows 20,250,000 pixels, but the researcher's
download software allows at most 3,000 pixels on either side. Which limit matters?

**The height.** The request uses only 12,000,000 pixels, but 4,000 is too tall.
A 2,250 × 3,000 detail keeps the exact 3:4 ratio. The next whole multiple,
2,253 × 3,004, is already too tall. This is a proposed crop size, not the
aspect ratio of the original.

## Reproduce without fetching the image

The [public Image API 3 metadata](https://iiif.micr.io/TZCqF/info.json) read on
2026-12-20 declared the following values. The client limit and research task are
illustrative, not policies of that service. The metadata may change. This excerpt
contains only the fields needed by the check and is not a complete service record.

```json
{"type":"ImageService3","width":6133,"height":8061,"maxArea":20250000}
```

1. Open the [IIIF output checker](https://kit.chcbz.net/tools/iiif-image-output-limit-check/).
   Paste the excerpt into the saved info.json box. Leave all three manual service limits empty.
2. Enter **3000** as the client limit per side. With manual output selected, enter
   **3000** for width and **4000** for height. Run. Check the service and client lines separately.
3. Repeat with **2250** and **3000**. Both numeric checks now pass.
4. Switch to **Full image from info.json**. Run without changing the client limit.

## Why does the full image have no exact smaller fit?

The original is 6,133 × 8,061 = 49,438,113 pixels. Its sides have no common
factor greater than one. No smaller integer rectangle keeps that exact ratio.
This does **not** mean the service cannot resize the image. A viewer can round
one dimension. If rounding is acceptable, check the dimensions actually
produced, not just the requested width. Do not assume the crop in step 2 is
a scaled version of the full page.

The [IIIF technical properties](https://iiif.io/api/image/3.0/#52-technical-properties)
describe the service, not what a client saves. Check region support and allowed
sizes separately. For a tiled viewer, compare a saved tile with its
[expected edge dimensions](https://kit.chcbz.net/tools/iiif-edge-tile-region-readback/);
a tile is not the final stitched export.
