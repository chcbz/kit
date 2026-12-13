#!/usr/bin/env python3
"""Fictional bank import exercise. No input, writes, network, or ledger access."""

import csv
import io
import re
from datetime import date
from typing import NamedTuple


FIXTURE = (
    'date,description,amount\r\n'
    '2026-01-03,"Groceries\r\ncredit",12.50\r\n'
    '2026-01-04,Bus,bad\r\n'
)
AMOUNT = re.compile(r"[+-]?[0-9]+(?:\.[0-9]{1,2})?")


class SourceRow(NamedTuple):
    record: int
    first_line: int
    last_line: int
    day: date
    amount_ok: bool


def read_fixture():
    reader = csv.reader(io.StringIO(FIXTURE, newline=""), strict=True)
    if next(reader) != ["date", "description", "amount"]:
        raise ValueError("Unexpected fixture header")
    rows = []
    previous_end = reader.line_num
    for record, (day, _description, amount) in enumerate(reader, 2):
        rows.append(SourceRow(record, previous_end + 1, reader.line_num,
                              date.fromisoformat(day), bool(AMOUNT.fullmatch(amount))))
        previous_end = reader.line_num
    return rows


def preview(rows, since):
    findings = []
    visible_rows = 0
    for row in rows:
        if row.day < since:
            continue
        visible_rows += 1
        if not row.amount_ok:
            findings.append((visible_rows, row.record, row.first_line, row.last_line))
    return visible_rows, findings


def main():
    rows = read_fixture()
    if [(row.record, row.first_line, row.last_line) for row in rows] != [(2, 2, 3), (3, 4, 4)]:
        raise AssertionError("Unexpected source addresses")
    before = preview(rows, date(2026, 1, 3))
    after = preview(rows, date(2026, 1, 4))
    if before != (2, [(2, 3, 4, 4)]) or after != (1, [(1, 3, 4, 4)]):
        raise AssertionError("Unexpected preview results")
    for label, (count, findings) in (("Both days", before), ("January 4 only", after)):
        for visible_row, record, first, last in findings:
            lines = str(first) if first == last else f"{first}-{last}"
            print(f"{label}: {count} visible; preview row {visible_row}; "
                  f"source record {record}, physical line {lines}: invalid amount")


if __name__ == "__main__":
    main()
