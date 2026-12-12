#!/usr/bin/env python3
"""Read back the two fictional quoted-tab exports; uses only Python's standard library."""

import argparse
import csv
from pathlib import Path


EXPECTED = [["id", "note"], ["0007", "part\t5, rev 2"], ["0042", "plain"]]


def check(path, delimiter):
    try:
        with path.open(encoding="utf-8", newline="") as stream:
            rows = list(csv.reader(stream, delimiter=delimiter, strict=True))
    except (OSError, UnicodeError, csv.Error) as error:
        print(f"FAIL {path.name} ({delimiter!r}): {error}")
        return False
    if rows != EXPECTED:
        print(f"FAIL {path.name} ({delimiter!r}): expected the exact header and two sample rows")
        return False
    print(f"PASS {path.name} ({delimiter!r}): id={rows[1][0]}, note={rows[1][1]!r}")
    return True


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    folder = Path(__file__).resolve().parent
    parser.add_argument("--csv", type=Path, default=folder / "csv-quoted-tab-control.csv")
    parser.add_argument("--tsv", type=Path, default=folder / "tsv-quoted-tab-control.tsv")
    args = parser.parse_args()
    results = check(args.csv, ","), check(args.tsv, "\t")
    return 0 if all(results) else 1


if __name__ == "__main__":
    raise SystemExit(main())
