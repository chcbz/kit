# Three fitted parts, three placements, two discrepancies

A row count can pass even when an assembler is about to place the wrong part. These fictional KiCad-style BOM and JLCPCB-style component placement (CPL) files differ by one reference between runs. No customer board or EDA software is needed.

## Try it in the browser

1. Download the [grouped BOM](grouped-bom.csv) and the [first placement CSV](../../public/collections/commerce/fictional-cpl-swap.csv) using GitHub’s **Download raw file**. The quoted list on BOM line 2 expands to three fitted references. The two capacitors on line 3 are marked do not populate (DNP).
2. Open the [BOM and placement checker](https://kit.chcbz.net/tools/pcb-bom-placement-designator-check/#input-heading). Load the BOM and placement files, then run the comparison. Check the line-only export against the [answer key](../../public/collections/commerce/fictional-cpl-expected.csv). Line numbers include the header.
3. Run again with the same BOM and the [control placement CSV](../../public/collections/commerce/fictional-cpl-control.csv). Only the designator on line 4 changes.

| Placement references | Missing FIT | DNP present | Findings |
| --- | --- | --- | ---: |
| R1, R2, C1 | R3 (BOM line 2) | C1 (BOM line 3, CPL line 4) | 2 |
| R1, R2, R3 | — | — | 0 |

## Split placement exports

Keep both headers. For this example, put the R1 and R2 records from the control in file A and the R3 record in B. With only A, R3 appears missing. [Open both files](https://kit.chcbz.net/tools/pcb-bom-placement-designator-check/) to clear that finding. Copy R1 into B as well: the line-only report now points to A line 2 and B line 3. A and B are input order, not inferred sides. This checks membership only; do not combine different variants or load the same parts twice.

## Reproduce offline

From the repository root with Node.js 22, no package installation:

```sh
node --test --test-name-pattern="three placements" tools/bulk/pcb-runtime.test.cjs
```

The test runs both the full source and the standalone browser logic. It checks the input files, finding codes, CSV line references and exclusion of these samples from real-run counts. For a negative control, change only the rotation in the second file: membership still passes. A clean result does **not** validate angles, coordinates, footprints or the build variant. Ask whether the assembly partner expects DNP rows before editing an export.

[Browser exercise and handoff notes](https://kit.chcbz.net/collections/commerce/pcb-bom-and-placement-handoff.html#jlcpcb-cpl-count)
