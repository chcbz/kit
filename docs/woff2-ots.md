# Failed to decode downloaded font: read the number before replacing a font

A request ending in `.woff2` can return HTTP 200 and still fail. In Chromium, look at the message after “Failed to decode downloaded font”. If it contains **OTS parsing error: invalid sfntVersion: 1008813135**, check the response body before changing the font converter.

![Chromium DevTools Console: Failed to decode downloaded font demo.woff2, followed by OTS parsing error: invalid sfntVersion: 1008813135](woff2-ots.png)

In this local reproduction the browser received HTML at a font URL. In DevTools, open **Network**, select **Font**, reload, and select the failed request. Check its final URL and the **Response** tab. If the body isn't shown, compare a saved copy with the build. The Console number can give you a clue even without a preview.

| First four bytes | Unsigned big-endian number | What to inspect |
| --- | ---: | --- |
| `<!DO` | 1008813135 | A document starting with `<!DOCTYPE html>`. Check redirects, static paths and app fallback routes. |
| `<!do` | 1008821359 | Lowercase doctype. Check CSS asset paths on sites mounted below the origin root. |
| `expo` | 1702391919 | A module starting with `export default`. Check the URL in the final CSS against the emitted binary file. |
| `vers` | 1986359923 | Look for a Git LFS pointer in the package before debugging the font converter. |
| `wOF2` | 2001684018 | Expected WOFF2 signature. Still compare byte length and contents with the build. |

These are clues, not file type guarantees. The number identifies four bytes, not a response status or a particular server bug.

## Is the HTML in the build or only in the download?

A font response with status 200 can still be the site's home page. But changing routes cannot fix a file that already contains HTML in the build. Two reports illustrate the difference: [a saved error page](https://github.com/aasish-r/jarvis/issues/440) and [an inline stylesheet resolving to the SPA fallback](https://github.com/argoproj/argo-workflows/issues/17986).

Use the [standalone script](../ops/check-woff2-delivery.cjs) with Node.js 22. It opens local files only. No install or project checkout is required if you save just the script.

~~~sh
# Before publishing, check the file that will actually ship.
node check-woff2-delivery.cjs dist/fonts/site.woff2

# After publishing, save the decoded response at the URL requested by the browser.
# Substitute your own public font URL. Stop if the download fails.
curl --fail --location --compressed --output response.bin https://example.org/fonts/site.woff2 &&
  node check-woff2-delivery.cjs dist/fonts/site.woff2 response.bin
~~~

| Build | Response | Next check |
| --- | --- | --- |
| HTML prefix | Same HTML | Replace the source asset and verify the build input. Identical non-font files still fail. |
| Signature and length match | HTML prefix | Check the final CSS URL, redirects and fallback routing. Do not assume the font converter is broken. |
| Signature and length match | Same size, different bytes | Compare the exact release, variant and first differing byte offset. |
| Signature and length match | Identical bytes | Investigate decoding, CORS and CSS selection separately. |

Exit **0** means each file starts with the WOFF2 signature, has at least 48 bytes and matches its declared length, and any supplied pair is identical. Exit **1** means a failed check or unequal bytes. Exit **2** means usage or file error. Limit: 64 MiB per file. No paths or body excerpts are printed. This is not a full font validator. Prefer the [browser comparison](https://kit.chcbz.net/tools/woff2-header-length-readback/#compare-download) if you do not use Node.

## My WOFF2 length matches. Why can the directory still be too short?

[Check minimum table directory space](https://kit.chcbz.net/tools/woff2-header-length-readback/#woff-directory-space) in the browser. Read a local file, or try 148 bytes for both declared and measured length. With 97 bytes of compressed data and two tables, only **3 bytes** remain: 148 − 48 − 97. Each [table entry](https://www.w3.org/TR/WOFF2/#table_dir_format) needs a flags byte and at least one byte for origLength. Two entries cannot fit. Change only the compressed size to 96: four bytes remain, enough for the lower bound but not necessarily the actual directory.

The standalone delivery CLI checks signature, length and byte identity, not this directory lower bound. Neither test decompresses a font.

## Why does Chromium report invalid sfntVersion: 1986359923?

The decimal number is `0x76657273`, or `vers`. A version string alone is not proof of a pointer. Check for the complete first line `version https://git-lfs.github.com/spec/v1`. In a same-origin Chromium 151 test with HTTP 200 and `font/woff2` for both responses, a 130-byte pointer failed with that exact message. The corresponding 20,612-byte Roboto Latin 400 file loaded.

Check the build workspace and packaged file separately. Make sure the build fetched the LFS object before copying the font. Compare the packaged file with the [expected size and SHA-256](https://kit.chcbz.net/tools/git-lfs-release-artifact-readback/). If those match, [compare the deployed download to the packaged file](https://kit.chcbz.net/tools/woff2-header-length-readback/#compare-download). The [Git LFS pointer specification](https://github.com/git-lfs/git-lfs/blob/main/docs/spec.md) describes the text format.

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

## Eleventy: a correct stylesheet link can still request the wrong font

In an empty test directory with Node 22 and `@11ty/eleventy@3.1.8`, put a known working WOFF2 at `src/fonts/a.woff2`. Use the following `eleventy.config.cjs`:

```js
const { HtmlBasePlugin } = require("@11ty/eleventy");
module.exports = function (config) {
  config.addPlugin(HtmlBasePlugin);
  config.addPassthroughCopy("src/css");
  config.addPassthroughCopy("src/fonts");
  return { dir: { input: "src" }, pathPrefix: "/demo/" };
};
```

Put this in `src/index.html`:

```html
<!doctype html><link rel="stylesheet" href="/css/site.css"><p>Test</p>
```

And this in `src/css/site.css`:

```css
@font-face{font-family:Demo;src:url("/fonts/a.woff2")}p{font-family:Demo}
```

Run `npx @11ty/eleventy@3.1.8 --config=eleventy.config.cjs`. The [HTML Base plugin](https://www.11ty.dev/docs/plugins/html-base/) rewrites the HTML link to `/demo/css/site.css`. Passthrough copy leaves the external CSS alone. Check the URL against the **stylesheet**, not the page:

```js
const css = 'https://example.org/demo/css/site.css';
for (const ref of ['/fonts/a.woff2', '../fonts/a.woff2']) {
  console.log(new URL(ref, css).pathname);
}
// /fonts/a.woff2
// /demo/fonts/a.woff2
```

In Chromium 151, a simulated host mounted the output at `/demo/` and returned the 76-byte generated index for the missing root URL with HTTP 200. Chromium reported 1008821359. Changing the copied CSS to `url("../fonts/a.woff2")` and rebuilding loaded all 20,612 bytes of the test font. The fallback was part of the test host, not Eleventy behavior. A root URL may be correct if the font really is hosted at the origin root.
