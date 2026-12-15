# next-sitemap: four entries can still mean one missing page

Hugh Chen · Kit maintainer · Codex assisted with development, testing and writing.

A release changes the route list from **a b c d** to **b c d e**. With `sitemapSize: 2`, the first child now ends with **c**, which used to start the second child. Pairing the new first child with the old second child hides a missing page:

| Children served | Entries | Unique | Duplicate | Missing from the new release |
|---|---:|---:|---|---|
| New 0 + old 1 | 4 | 3 | /c | /e |
| New 0 + new 1 | 4 | 4 | — | — |

This is a deliberate mix of two valid outputs, **not a generator bug**. The fixture uses synthetic build manifests, not a full Next.js build or measurements of a live CDN.

## Generate both releases

Run in a new empty directory with Node, npm and a POSIX shell. The CLI reads a minimal Pages Router manifest. The peer dependency override is for this isolated fixture only.

```sh
set -e
npm init -y >/dev/null
npm install --legacy-peer-deps --ignore-scripts --no-fund --no-audit next-sitemap@4.2.3
mkdir .next
echo "module.exports={siteUrl:'https://example.com',sitemapSize:2,autoLastmod:false,generateRobotsTxt:false}" > next-sitemap.config.js
for routes in abcd bcde; do
  node -e 'console.log(JSON.stringify({pages:Object.fromEntries([...process.argv[1]].map(c=>["/"+c,[]]))}))' "$routes" > .next/build-manifest.json
  ./node_modules/.bin/next-sitemap
  mv public "$routes"
done
```

## Check identities, not just totals

Run this with Python 3 in the same directory. The expected inventory comes from the release plan, not the sitemap being tested. Only direct page locations count; image locations do not.

```python
from collections import Counter
from xml.etree import ElementTree as ET

expected = {"https://example.com/" + x for x in "bcde"}
ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
for second in ("abcd", "bcde"):
    paths = ["bcde/sitemap-0.xml", second + "/sitemap-1.xml"]
    counts = Counter(node.text.strip() for path in paths
                     for node in ET.parse(path).findall("s:url/s:loc", ns))
    print(second, "entries", sum(counts.values()), "unique", len(counts),
          "duplicates", sorted(url for url, n in counts.items() if n > 1),
          "missing", sorted(expected - counts.keys()),
          "unexpected", sorted(counts.keys() - expected))
```

For a visual check, open [Kit's child sitemap coverage review](https://kit.chcbz.net/tools/sitemap-child-url-coverage-review/). Supply the new first child and old second child, not the index. XML and gzip can be mixed (4 MiB total input and 4 MiB decoded). Paste this approved list:

```text
https://example.com/b
https://example.com/c
https://example.com/d
https://example.com/e
```

With the new first child loaded first, captured rows 2 and 3 collide. Approved row 4 is missing. Replace the old child with the new one and both flags clear.

## Release check

Publish the index and children together. If caches can serve different releases, use versioned child URLs, publish the new index last and retain old children until cached indexes expire. Compare the served files against the intended indexable routes after deployment. Passing this check says nothing about whether Google indexed the pages.

Related: [how a clean build changed 117 lastmod dates while preserving every URL](sitemap-clean-rebuild.md).
