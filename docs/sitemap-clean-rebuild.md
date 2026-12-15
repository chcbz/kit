# Same 889 URLs, 117 dates at risk: testing a clean sitemap rebuild

15 December 2026 · Hugh Chen, Kit maintainer. Codex assisted with the implementation, reproduction and write-up.

A release check on Kit found no missing URLs. But a fresh build from the same source would have removed 101 previously published `lastmod` values and moved another 16 backward. This was a **staging discrepancy**, not a production outage. We did not infer that any page was deindexed.

| Local comparison with the saved production XML | Shared URLs | Dates removed | Older dates |
| --- | ---: | ---: | ---: |
| Clean build before the fix | 889 | 101 | 16 |
| Clean build after restoring the editorial history | 889 | 0 | 0 |

Both comparisons used the same captured XML, before the checker page itself was updated. A new snapshot of the live site is not the historical baseline.

## Why the ordinary build looked fine

The generator can read an existing output sitemap, preserve the nodes of retained tools and keep the later of two editorial dates. When an edit updated only the output XML, the next incremental build could carry the date forward. In a clean checkout, the old output was absent. The versioned data either had no date for the page or still recorded an older edit.

That is why checking URL totals, well-formed XML or two successive incremental builds would not have caught the missing history.

## Reproduce the failure mode

Save these as `published.xml` and `candidate.xml`. These two URLs are fictional, not a copy of Kit’s inventory.

```xml
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://example.org/a/</loc><lastmod>2026-12-14</lastmod></url>
  <url><loc>https://example.org/b/</loc><lastmod>2026-12-15</lastmod></url>
</urlset>
```

```xml
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://example.org/b/</loc><lastmod>2026-12-07</lastmod></url>
  <url><loc>https://example.org/a/</loc></url>
</urlset>
```

Compare by URL, not position. This Python 3 example assumes unique URLs and valid date-only values in the two small files. Do not use lexical ordering for timestamps with different offsets.

```python
from xml.etree import ElementTree as ET

def dates(path):
    return {node.findtext("{*}loc"): node.findtext("{*}lastmod")
            for node in ET.parse(path).getroot()}

old, new = dates("published.xml"), dates("candidate.xml")
for url in sorted(old.keys() & new.keys()):
    if old[url] and not new[url]:
        print("date removed", url)
    elif old[url] and new[url] < old[url]:
        print("older date", url)
```

Expected: a lost date for /a/ and an older one for /b/. Neither URL disappeared. For a browser alternative, [compare saved XML files or run a three-URL example](https://kit.chcbz.net/tools/sitemap-lastmod-change-review/#clean-rebuild). CSV rows refer to the extracted tables, not XML source lines.

## What if a sitemap contains time zones?

The date-only example above and Kit's release gate are for YYYY-MM-DD. Do not sort offset timestamps as strings or discard their time zones. [Try these three rows in the browser](https://kit.chcbz.net/tools/sitemap-lastmod-change-review/#lastmod-time-zones):

| Before | After | Expected result |
| --- | --- | --- |
| 2026-12-11T00:00:00+02:00 | 2026-12-10T22:00:00Z | Same instant; omitted from CSV |
| 2026-12-10T22:00:00.125000002Z | 2026-12-11T00:00:00.125000001+02:00 | One nanosecond earlier despite the later local date |
| 2026-12-10 | 2026-12-10T00:00:00Z | Not comparable; no midnight assumed |

The second row is a synthetic precision test, not a claim that crawlers use nanosecond resolution.

## What we changed

- Restored only dates already present in the published snapshot to the [versioned generator](../portal/build.py). We did not mark every page as changed today.
- Added a [clean rebuild check](../ops/check-sitemap-rebuild.py) that compares URL membership, dates and image associations and verifies that the next run produces identical bytes.
- Kept a [separate release check](../ops/check-sitemap-release.py) against a saved production baseline. Two builds can agree with each other and still both lose history.

An omitted date is not an XML error. Review removals against the editorial record; if a previously published date was wrong, correct it rather than preserving an inaccurate claim. [Google’s sitemap guidance](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap) calls for the last significant change to each page. Neither passing these checks nor submitting a sitemap guarantees crawling, indexing or ranking.

Related: [a split next-sitemap release with four entries but only three unique URLs](next-sitemap-split.md).
