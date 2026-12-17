# How can a ZIP with no duplicate names still be missing a file?

Check the final archive against a list made **before** staging. A case-insensitive staging folder may already have combined two files by the time the archiver runs. Listing the ZIP twice cannot detect the lost file.

Two different reports illustrate the distinction: [OpenZCAD #2368](https://github.com/esaueng/OpenZCAD/issues/2368) describes two entries in the exported archive; [SecureCore #51](https://github.com/addiscorp/securecore/issues/51) describes a name lost during local staging. The examples below use fictional CSVs, not either project's files.

## Reproduce both outcomes

From the root of a Kit checkout, run this Python 3 snippet. It creates a new `zip-demo` directory, writes entries directly to three ZIPs and never extracts them.

```python
from pathlib import Path
from zipfile import ZipFile

out = Path("zip-demo")
out.mkdir()
planned = ["orders/Day.csv", "orders/day.csv"]
fixed = ["orders/day-a.csv", "orders/day-b.csv"]
for name, paths in [("planned", planned), ("fixed", fixed)]:
    (out / (name + ".txt")).write_text("\n".join(paths) + "\n", encoding="utf-8")
for name, paths in [("both", planned), ("lost", planned[:1]), ("fixed", fixed)]:
    with ZipFile(out / (name + ".zip"), "x") as archive:
        for n, path in enumerate(paths, 1):
            archive.writestr(path, f"day\n{n}\n")
```

Run the commands separately with Node.js 22 or newer. The first two intentionally exit with status 1.

```sh
node ops/zip-delivery.cjs zip-demo/both.zip zip-demo/planned.txt
node ops/zip-delivery.cjs zip-demo/lost.zip zip-demo/planned.txt
node ops/zip-delivery.cjs zip-demo/fixed.zip zip-demo/fixed.txt
```

| Build | Finding | Next action |
| --- | --- | --- |
| Both entries | `folded_file_path` | Rename one or both source files and update references. |
| First entry only | `expected_alias_only` | Checklist line 2 only matches archive entry 1 after folding. Check the staging folder and rebuild from the original files. |
| Fixed | Header only | Both planned names occur exactly once. Contents still need separate verification. |

Prefer a browser? Open the [ZIP filename checker](https://kit.chcbz.net/tools/zip-delivery-case-collision-review/#expected-archive-paths), choose the archive and paste the corresponding checklist into the expected paths field. No upload required.

## Add a release check

Run after packaging and before publishing. Redirect the CSV outside the build directory. A pipeline should stop on either nonzero status. Do not pipe the command through another command that masks its exit code.

```sh
node ops/zip-delivery.cjs dist/client.zip release/required-paths.txt > findings.csv
```

- **0**: no findings. Extra unrelated files are allowed; the checklist names required files, not every permitted file.
- **1**: review the CSV. It contains positions and issue codes, not member names, input paths or file contents.
- **2**: incorrect arguments or incomplete check. Do not interpret an empty output file as success.

To make a portable copy from this checkout without installing packages:

```sh
cat tools/bulk/free-zip-handoff.js ops/zip-delivery.cjs > zip-delivery.cjs
node zip-delivery.cjs zip-demo/fixed.zip zip-demo/fixed.txt
```

Keep the [license](../LICENSE) with redistributed copies. The CLI uses the same comparison as the browser. It reads ZIP directory metadata, not payloads. It supports ordinary single-disk archives with up to 2,000 entries and a central directory up to 1 MiB. Non-ASCII names must be marked UTF-8. Use a nonempty UTF-8 checklist, one exact file path per line with forward slashes, not directory names. Each list is limited to 2,000 lines and 140,000 characters. Comparison uses Unicode NFC and ASCII case folding, not the rules of every filesystem. This is not an extraction safety test or an archive integrity check.
