# Failed to decode downloaded font: read the number before replacing a font

A request ending in `.woff2` can return HTTP 200 and still fail. In Chromium, look at the message after “Failed to decode downloaded font”. If it contains **OTS parsing error: invalid sfntVersion: 1008813135**, check the response body before changing the font converter.

![Chromium DevTools Console: Failed to decode downloaded font demo.woff2, followed by OTS parsing error: invalid sfntVersion: 1008813135](woff2-ots.png)

In this local reproduction the browser received HTML at a font URL. In DevTools, open **Network**, select **Font**, reload, and select the failed request. Check its final URL and the **Response** tab. If the body isn't shown, compare a saved copy with the build. The Console number can give you a clue even without a preview.

| First four bytes | Unsigned big-endian number | What to inspect |
| --- | ---: | --- |
| `<!DO` | 1008813135 | A document starting with `<!DOCTYPE html>`. Check redirects, static paths and app fallback routes. |
| `expo` | 1702391919 | A module starting with `export default`. Check the URL in the final CSS against the emitted binary file. |
| `wOF2` | 2001684018 | Expected WOFF2 signature. Still compare byte length and contents with the build. |

These are clues, not file type guarantees. The number identifies four bytes, not a response status or a particular server bug.

## Reproduce both errors without a font or external request

Open a blank tab and use the browser console. The two small blobs are just data; no script or HTML from a response is executed. Neither should load as a font.

```js
for (const text of ['<!DOCTYPE html><title>Not found</title>', 'export default "a.woff2";']) {
  const bytes = new TextEncoder().encode(text);
  console.log(bytes.length, new DataView(bytes.buffer).getUint32(0, false));
  const url = URL.createObjectURL(new Blob([bytes], {type: 'font/woff2'}));
  try {
    await new FontFace('Probe', 'url(' + url + ')').load();
  } catch (error) {
    console.log(error.name);
  } finally {
    URL.revokeObjectURL(url);
  }
}
```

The payloads are 39 and 25 bytes. Chromium 151 reported the two decimal values above when loading these bodies as font responses. Diagnostics vary by browser and version.

## What if the first four bytes are correct?

For a local copy of the [Roboto Latin 400 test input](https://cdn.jsdelivr.net/npm/@fontsource/roboto@5.2.5/files/roboto-latin-400-normal.woff2), run this Node.js example in the directory containing the file. It simulates a bad UTF-8 round trip **in memory**; it does not rewrite the file.

```sh
node --input-type=module <<'JS'
import { readFileSync } from 'node:fs';
const font = readFileSync('roboto-latin-400-normal.woff2');
const copy = Buffer.from(font.toString('utf8'), 'utf8');
console.log(font.length, copy.length, copy.subarray(0,4).toString('ascii'));
console.log('first changed offset:', font.findIndex((v, i) => copy[i] !== v));
JS
```

Our 20,612-byte file became 37,250 bytes and still began with `wOF2`. The first difference was at offset 11 (zero-based), **inside the length field**. The replacement sequence `EF BF BD` can occur in binary data by chance. Its presence is a reason to examine a text conversion step, not proof. Fix the pipeline and re-copy the original binary rather than editing the length field.

[Read the downloaded header and compare against the build locally](https://kit.chcbz.net/tools/woff2-header-length-readback/). Save the response body after HTTP content decoding; the transfer size shown by DevTools may differ. Byte equality only tells you whether the two files match. It does not validate glyphs, licensing, CORS or font selection.
