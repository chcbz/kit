"""Reproduce a CSV label collision in memory; no dataset or network required."""
import csv
from io import StringIO

import pandas as pd


def check(prefixes, expected, observed):
    # Distinct headers, distinct input values. Two generated names can still coincide.
    source = pd.DataFrame({"sales": ["us_east", "west"], "sales_us": ["west", "east"]})
    encoded = pd.get_dummies(source, prefix=prefixes, dtype=int)
    text = encoded.to_csv(index=False, lineterminator="\n")
    raw = next(csv.reader(StringIO(text)))
    imported = pd.read_csv(StringIO(text))
    assert raw == expected and list(imported.columns) == observed
    assert imported.values.tolist() == [[1, 0, 0, 1], [0, 1, 1, 0]]
    print("Export:", ",".join(raw))
    print("Reload:", ",".join(imported.columns))


if __name__ == "__main__":
    print("pandas", pd.__version__)
    check(None, ["sales_us_east", "sales_west", "sales_us_east", "sales_us_west"],
          ["sales_us_east", "sales_west", "sales_us_east.1", "sales_us_west"])
    distinct = ["region_us_east", "region_west", "office_east", "office_west"]
    check(["region", "office"], distinct, distinct)
