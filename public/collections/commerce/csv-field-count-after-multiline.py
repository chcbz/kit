#!/usr/bin/env python3
"""Compare CSV field counts and physical spans without reading any files."""
import csv
import io


BAD = 'id,note\na,"first\nsecond"\nb,plain,extra\n'
GOOD = BAD.replace("b,plain,extra", "b,plain")


def read_widths(text):
    reader = csv.reader(io.StringIO(text, newline=""), strict=True)
    header = next(reader)
    expected_width = len(header)
    spans, wrong_width = [], []
    while True:
        start_line = reader.line_num + 1
        row = next(reader, None)
        if row is None:
            return spans, wrong_width
        span = (start_line, reader.line_num, len(row))
        spans.append(span)
        if len(row) != expected_width:
            wrong_width.append(span)


def main():
    checks = [
        ("extra field", BAD, [(2, 3, 2), (4, 4, 3)], [(4, 4, 3)]),
        ("control", GOOD, [(2, 3, 2), (4, 4, 2)], []),
    ]
    for name, text, expected_spans, expected_errors in checks:
        spans, errors = read_widths(text)
        if (spans, errors) != (expected_spans, expected_errors):
            raise SystemExit(f"{name}: unexpected result {(spans, errors)!r}")
        print(f"{name}: (start line, end line, fields) = {spans!r}; wrong width = {errors!r}")


if __name__ == "__main__":
    main()
