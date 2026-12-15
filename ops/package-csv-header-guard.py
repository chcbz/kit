"""Build a deterministic, self-contained CLI exercise from an explicit allowlist."""
import argparse
from pathlib import Path
from zipfile import ZipFile, ZipInfo

README = """CSV Header Guard 1.2.0 | Kit | MIT
Extract all files together. Run with Python 3.11 (Windows: py -3.11).
No pip dependencies. The optional exercise needs the standard sqlite3 module.

  python3 csv-header-guard-lab.py

Both names are present (exit 0), but their order differs (exit 1). The lab
deliberately continues with two fictional in-memory SQLite INSERTs to show why:
  By position: sku=12.50, retail_price=MUG-A
  By name: sku=MUG-A, retail_price=12.50
This is not the sqlite3 shell. It creates no database file.

Case-only collision exercise:
  python3 csv-exact-header-guard.py sqlite-case-pair.csv
  python3 csv-exact-header-guard.py sqlite-case-pair.csv --reject-ascii-case-collisions

The first command accepts both headings (exit 0). The second flags columns
2 and 1 (exit 1). The lab also tries those column names in SQLite in memory.
The flag checks each header separately. It does not change template matching,
trim whitespace, fold non-ASCII letters, drop columns or compare data values.

For real files use only csv-exact-header-guard.py. Examples:
  python3 csv-exact-header-guard.py export.csv
  python3 csv-exact-header-guard.py export.csv --required-from required.csv
  python3 csv-exact-header-guard.py export.csv --exact-names-from schema.csv
  python3 csv-exact-header-guard.py export.csv --ordered-from schema.csv

Stop an import on any nonzero status: 1 rejects a header, 2 indicates an
invocation, file, decoding or parsing error. Exact, case-sensitive names;
not SQLite identifier comparison. Required names permit extra columns;
exact names permit reordering but not extras; ordered mode requires the full sequence. Use --help for separators and width.
Only the first logical UTF-8 record is checked, not data rows or database types.
https://kit.chcbz.net/collections/commerce/csv-duplicate-header-case.html#guard
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    entries = {"README.txt": README.encode(), "LICENSE": (root / "LICENSE").read_bytes()}
    for name in ("csv-exact-header-guard.py", "csv-header-guard-lab.py",
                 "sqlite-import-reversed-header.csv", "sqlite-import-target-order.csv",
                 "sqlite-case-pair.csv"):
        entries[name] = (root / "public/collections/commerce" / name).read_bytes()
    with ZipFile(args.output, "x") as archive:
        for name, data in entries.items():
            info = ZipInfo("csv-header-guard/" + name)
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, data)


if __name__ == "__main__":
    main()
