# Check two IFC GlobalId inventories before delivery

**Without Node.js:** download the [offline exercise](https://kit.chcbz.net/collections/print/ifc-inventory-lab.zip), extract the entire ZIP and open its top-level `index.html` in a browser. Select **Try five fictional findings**, or choose both revision CSVs and compare. Save the findings before clearing the inputs. The sample files are under `public/collections/print/`.

**Command line:** use Node.js 22 or newer in the extracted folder or a Kit checkout. No packages or connection needed. This compares selected element **CSVs**, not IFC files, geometry or the entire authoring model.

## Reproduce the five findings

Run from the folder containing `ops` and `public`:

```sh
node ops/ifc-inventory.cjs public/collections/print/ifc-id-before.csv public/collections/print/ifc-id-after.csv
```

Exit **1** is intentional. Compare the output with `public/collections/print/ifc-id-findings.csv`. The second slab inventory row changes ID despite an unchanged designation. Rows 3 and 4 in the second file share an ID, so hold both doors. One row appears only before and one only after; neither proves a model edit. The remaining stable pair is not a finding.

## Check a real pair

Use the inventory template in the same folder. Supply independently verified authoring keys, not step numbers or the GlobalId being tested. Preserve case and leading zeros. Use `unchanged` only when supported by the register; otherwise use `unconfirmed`. Do not mix an example and a real file.

```sh
node ops/ifc-inventory.cjs before.csv after.csv > review.csv
```

Choose a new output path, never either input. The shell truncates an existing output file. In automation, check the process status before consuming the CSV:

- **0**: no findings for the supplied scope. The output has just a header.
- **1**: keep the CSV and review data-row positions against the original files, counting from one after the header. Do not sort either inventory first.
- **2**: incomplete check. Do not treat an empty output as approval.

Other process failures also mean incomplete. Output omits file paths, keys and GlobalIds. Keep even the position-only findings private. Use UTF-8 comma-separated files with the four exact headings, at most 140,000 UTF-16 code units after a leading BOM and 5,000 logical records including the header per file. Pick the same review scope on both sides; splitting a model can hide duplicate IDs across subsets.

[Illustrated walkthrough and IfcOpenShell example](https://kit.chcbz.net/collections/print/ifc-revision-id-handoff.html#ifcopenshell-csv) · [Open the browser checker](https://kit.chcbz.net/tools/ifc-revision-globalid-inventory-review/) · [Source](https://github.com/chcbz/kit)
