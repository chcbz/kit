#!/usr/bin/env python3
"""Read the four linked fictional CSV downloads with Python's csv parser.

Usage: python csv-parser-boundary-fixture.py [directory_with_downloads]
Use --normalize-newlines-control to reproduce two intentional failures.
Produces CSV to stdout; nonzero exit means one or more controls failed.
"""
import argparse
import csv
from pathlib import Path
import sys


CASES = (
    ("fictional-lf-before.csv", ("row_key", "notes"), "\n"),
    ("fictional-lf-after.csv", ("notes", "row_key"), "\n"),
    ("fictional-crlf-after.csv", ("notes", "row_key"), "\r\n"),
    ("fictional-bare-cr-after.csv", ("notes", "row_key"), "\r"),
)
ENDING_LABEL = {"\n": "LF", "\r\n": "CRLF", "\r": "CR"}


def read_case(filepath, expected_header, expected_ending, normalize_newlines=False):
    with filepath.open(encoding="utf-8-sig", newline=None if normalize_newlines else "") as stream:
        reader = csv.reader(stream, strict=True)
        header = next(reader, ())
        if tuple(header) != expected_header:
            return "fail", "header_mismatch"
        row = next(reader, None)
        if row is None or next(reader, None) is not None:
            return "fail", "data_record_count_mismatch"
        if len(row) != 2:
            return "fail", "field_count_mismatch"
    keyed = dict(zip(header, row))
    if keyed["row_key"] != "a":
        return "fail", "key_mismatch"
    expected = 'موعد, "east"' + expected_ending + "call ahead"
    if keyed["notes"] != expected:
        return "fail", "decoded_note_mismatch"
    return "pass", ENDING_LABEL[expected_ending]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", nargs="?", type=Path, default=Path("."))
    parser.add_argument("--normalize-newlines-control", action="store_true",
                        help="intentionally normalize CR and CRLF to LF to demonstrate strict readback failure")
    args = parser.parse_args()
    writer = csv.writer(sys.stdout, lineterminator="\n")
    writer.writerow(("fixture", "reference", "expected_records", "expected_note_ending", "status", "result"))
    reference = "Python csv " + ".".join(map(str, sys.version_info[:3]))
    if args.normalize_newlines_control:
        reference += " (normalizing reader control)"
    failures = 0
    for name, header, ending in CASES:
        try:
            status, result = read_case(args.directory / name, header, ending, args.normalize_newlines_control)
        except FileNotFoundError:
            status, result = "fail", "fixture_missing"
        except (OSError, UnicodeError, csv.Error):
            status, result = "fail", "read_or_parse_error"
        writer.writerow((name, reference, 1, ENDING_LABEL[ending], status, result))
        failures += status != "pass"
    return int(bool(failures))


if __name__ == "__main__":
    raise SystemExit(main())
