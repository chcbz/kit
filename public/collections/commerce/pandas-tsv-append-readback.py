"""Read back exact strings after an in-memory pandas TSV rewrite."""

import csv
from io import StringIO

import pandas as pd

ORIGINAL = "key\tcode\tnote\nA\t001\tNA\n"
INCOMING = "key\tcode\tnote\nB\t002\tnew\n"
TEXT = {"dtype": str, "keep_default_na": False}
CASES = [
    ("default", {}, ["A", "1", ""]),
    ("strings only", {"dtype": str}, ["A", "001", ""]),
    ("strings and literal NA", TEXT, ["A", "001", "NA"]),
]


def main():
    print(f"pandas {pd.__version__}")
    addition = pd.read_csv(StringIO(INCOMING), sep="\t", **TEXT)
    for label, options, expected in CASES:
        baseline = pd.read_csv(StringIO(ORIGINAL), sep="\t", **options)
        combined = pd.concat([baseline, addition], ignore_index=True)
        exported = combined.to_csv(index=False, sep="\t")
        rows = list(csv.reader(StringIO(exported, newline=""), delimiter="\t"))
        if rows != [["key", "code", "note"], expected, ["B", "002", "new"]]:
            raise SystemExit(f"Unexpected {label} readback: {rows!r}")
        print(f"{label}: 2 rows; existing={rows[1]!r}; exact={rows[1] == ['A', '001', 'NA']}")


if __name__ == "__main__":
    main()
