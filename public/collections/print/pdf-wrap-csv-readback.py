#!/usr/bin/env python3
"""Compare a CSV readback with the author-confirmed single-rule PDF fixture."""
import argparse
import csv
from pathlib import Path


HEADER = ['code', 'description', 'rate']


def read_rows(path):
    with path.open(encoding='utf-8-sig', newline='') as file:
        reader = csv.reader(file, strict=True)
        if next(reader, None) != HEADER:
            raise ValueError('Re-export with the exact header code,description,rate.')
        rows = []
        for number, row in enumerate(reader, 2):
            if len(row) != len(HEADER):
                raise ValueError(f'CSV record {number}: expected three fields.')
            rows.append(row)
        return rows


def compare(expected, delivered):
    target = {row[0]: tuple(row[1:]) for row in expected}
    if not target or '' in target or len(target) != len(expected):
        raise ValueError('Expected CSV must contain distinct, nonblank codes.')
    observed = {}
    unkeyed = 0
    for code, description, rate in delivered:
        if code:
            observed.setdefault(code, []).append((description, rate))
        else:
            unkeyed += 1
    missing = target.keys() - observed.keys()
    extra = observed.keys() - target.keys()
    duplicate = sum(len(values) > 1 for values in observed.values())
    comparable = sorted(code for code in target.keys() & observed.keys() if len(observed[code]) == 1)
    rate_changes = sum(target[code][1] != observed[code][0][1] for code in comparable)
    description_changes = sum(target[code][0] != observed[code][0][0] for code in comparable)
    keyed_ok = not (missing or extra or duplicate or rate_changes)
    reviewed_ok = keyed_ok and not (unkeyed or description_changes)
    print(f'Keys and rates: {"PASS" if keyed_ok else "FAIL"} '
          f'(missing {len(missing)}, unexpected {len(extra)}, duplicated {duplicate}, rate differences {rate_changes})')
    print(f'Reviewed table: {"PASS" if reviewed_ok else "NEEDS REVIEW"} '
          f'(description differences {description_changes}, unkeyed records {unkeyed})')
    return 0 if reviewed_ok else 1


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('expected', type=Path, help='the supplied author-confirmed CSV')
    parser.add_argument('delivered', type=Path, help='local raw or reviewed CSV in the same three columns')
    args = parser.parse_args()
    try:
        return compare(read_rows(args.expected), read_rows(args.delivered))
    except (csv.Error, OSError, ValueError) as error:
        if isinstance(error, ValueError) and not isinstance(error, UnicodeError):
            parser.exit(2, f'Invalid input: {error}\n')
        parser.exit(2, 'Could not read both files as UTF-8 CSV. Check the file paths and export.\n')


if __name__ == '__main__':
    raise SystemExit(main())
