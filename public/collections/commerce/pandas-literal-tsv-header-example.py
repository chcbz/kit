"""Run with pandas 2.3.3. Uses only synthetic TSV text."""
import csv
from io import StringIO

import pandas as pd


def labels_as_data(text, **kwargs):
    return pd.read_csv(
        StringIO(text), sep="\t", header=None, nrows=1, **kwargs
    ).iloc[0]


def duplicate_positions(row):
    return [i for i, repeated in enumerate(row.duplicated(), 1) if repeated]


cases = [
    ("NA\tNULL\t001\t1\n", [2, 4], []),
    ("NA\tNA\t001\t1\n", [2, 4], [2]),
    ('"Part\tname"\t"Part\tname"\t1\n', [2], [2]),
]
for text, expected_default, expected_literal in cases:
    exact = next(csv.reader(StringIO(text), delimiter="\t", strict=True))
    default = labels_as_data(text)
    literal = labels_as_data(text, dtype=str, keep_default_na=False)
    assert literal.tolist() == exact
    assert duplicate_positions(default) == expected_default
    assert duplicate_positions(literal) == expected_literal
    print(f"default: {expected_default}; literal: {expected_literal}")
