# /// script
# requires-python = ">=3.11"
# dependencies = ["pandas==3.1.2"]
# ///
"""Compare Kit's missing-key counts with real pandas joins on fictional CSVs.

From a Kit checkout with Node.js 22: uv run docs/pandas-merge-check.py
Or install pandas 3.1.2 and run python docs/pandas-merge-check.py.
This loads only the repository's JavaScript and the in-memory fixtures below.
"""
from io import StringIO
from itertools import product
import json
from pathlib import Path
import subprocess

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
JOINS = ("inner", "left", "right", "outer", "left_anti", "right_anti")
RUNNER = r"""
const fs = require('node:fs');
require('./tools/bulk/free-csv-delivery-handoff.js');
const tool = globalThis.KitPack.find(t => t.id === 'pandas-merge-null-key-preview');
const cases = JSON.parse(fs.readFileSync(0, 'utf8'));
const results = cases.map(input => {
  const report = tool.run(input);
  return Object.fromEntries(Array.from(
    report.matchAll(/\b(inner|left|right|outer|left_anti|right_anti): (\d+)/g),
    ([, name, n]) => [name, Number(n)]
  ));
});
process.stdout.write(JSON.stringify(results));
"""


def cases():
    # Keep a real match on both sides: total row counts are not null counts.
    for left, right, rule in product(range(5), range(5), ("default", '[""]', "[]")):
        yield {
            "left": "key,value\nreal,x\n" + ",x\n" * left,
            "right": "lookup,value\nreal,y\nNA,y\n" + ",y\n" * right,
            "key": "key", "rightKey": "lookup",
            "markers": "default", "rightMarkers": rule,
        }


def pandas_counts(case):
    markers = case["rightMarkers"]
    options = {} if markers == "default" else {
        "keep_default_na": False, "na_values": json.loads(markers)
    }
    left = pd.read_csv(StringIO(case["left"]), dtype="string")
    right = pd.read_csv(StringIO(case["right"]), dtype="string", **options)
    right = right.rename(columns={"lookup": "key"})
    return {
        how: int(left.merge(right, on="key", how=how)["key"].isna().sum())
        for how in JOINS
    }


def main():
    samples = list(cases())
    reports = json.loads(subprocess.check_output(
        ["node", "-e", RUNNER], cwd=ROOT, text=True, input=json.dumps(samples)
    ))
    for case, report in zip(samples, reports, strict=True):
        expected = pandas_counts(case)
        if report != expected:
            raise AssertionError((case, report, expected))
    print(f"pandas {pd.__version__}: {len(samples)} cases × {len(JOINS)} joins matched")


if __name__ == "__main__":
    main()
