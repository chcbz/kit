# Why does a BagIt checksum pass when a rights file is missing from the manifest?

A checksum command reads the names in its list. It cannot notice an extra file that a sender promised to include in that list. Conversely, a name can appear in the list even when the bytes have changed.

[Download the two fictional bags (ZIP, 2,833 bytes)](https://kit.chcbz.net/collections/media/bagit-tag-coverage-pair.zip) · [Repository copy](../public/collections/media/bagit-tag-coverage-pair.zip) · [Open the tag coverage checker](https://kit.chcbz.net/tools/bagit-custom-tag-coverage/)

## Exercise: accept or return?

The sender agreed to list all three paths in `inventory.txt`. Both folders contain the same payload and the same rights statement. Before opening the answer key, decide which handoff meets the agreement.

1. Unzip the download. In the checker, paste the contents of `inventory.txt` into **Custom tag paths**. Do not build this list from the manifest under review.
2. Choose **Raw SHA-256 tag manifest**. Paste the contents of `A/tagmanifest-sha256.txt`, not `A/manifest-sha256.txt`. Run and download the redacted CSV.
3. Repeat with B. Keep the inventory unchanged so the line numbers still refer to the same files.
4. Predict what each report would say if someone edited only `metadata/rights.xml` after packaging.

<details>
<summary>Answer key: two independent questions</summary>

| Folder and state | All listed SHA-256 digests match? | Agreed names missing from tag manifest |
| --- | --- | --- |
| A, original | Yes | Inventory line 3 |
| B, original | Yes | None |
| A, edited rights file | Yes | Inventory line 3 |
| B, edited rights file | No | None |

Only the original B passes both checks. The redacted CSV for A contains `3,not_listed`. B has only the header. Editing the XML does not change either CSV because the browser compares names, not file bytes.

</details>

## Reproduce all four cases without editing a file

Save the following as `exercise.py` beside the downloaded ZIP and run `python3 exercise.py` (Windows: `py -3 exercise.py`). In a Kit checkout you can also run it from the repository root. It uses only Python's standard library. The edit is one extra newline in memory.

```python
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile

archive = Path("bagit-tag-coverage-pair.zip")
if not archive.exists():
    archive = Path("public/collections/media") / archive
expected = "1480264c9cf58ee21b9c3068bb67d28101c07d134dc05e836dd800996fd97118"
if sha256(archive.read_bytes()).hexdigest() != expected:
    raise SystemExit("Use the unmodified exercise ZIP.")

with ZipFile(archive) as z:
    required = z.read("inventory.txt").decode().splitlines()
    for edit in (False, True):
        for folder in ("A/", "B/"):
            tags = set()
            failures = []
            for name in ("manifest-sha256.txt", "tagmanifest-sha256.txt"):
                for line in z.read(folder + name).decode().splitlines():
                    digest, path = line.split("  ", 1)
                    if name.startswith("tagmanifest-"):
                        tags.add(path)
                    content = z.read(folder + path)
                    if edit and path == "metadata/rights.xml":
                        content += b"\n"
                    if sha256(content).hexdigest() != digest:
                        failures.append(path)
            missing = [n for n, path in enumerate(required, 1) if path not in tags]
            print(folder, "edited" if edit else "original",
                  "digest failures:", failures, "unlisted lines:", missing)
```

This code handles only the supplied fixture, not arbitrary manifest syntax. It does not authenticate a sender or validate a bag. [RFC 8493 §2.2.1](https://www.rfc-editor.org/rfc/rfc8493.html#section-2.2.1) requires each tag manifest to list every payload manifest and excludes tag manifests themselves. Listing other tag files is a recommendation. The rights entry is mandatory **for this agreement**.

If the question is about files inside `data/`, [compare the payload inventory instead](https://kit.chcbz.net/tools/bagit-payload-manifest-inventory-review/).
