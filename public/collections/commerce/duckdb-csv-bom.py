"""Compare two tiny CSVs on your installed DuckDB. Does not read user files."""
from codecs import BOM_UTF8
from pathlib import Path
from tempfile import TemporaryDirectory

import duckdb

DATA = b'"a,",b\n1,2\n3,4\n'
EXPECTED = [(1, 2), (3, 4)]
OPTIONS = [
    ("inferred", ""),
    ("quote only", """, quote='"'"""),
    ("escape only", """, escape='"'"""),
    ("both", """, quote='"', escape='"'"""),
]

print("DuckDB", duckdb.__version__, "expected", EXPECTED)
with TemporaryDirectory() as folder, duckdb.connect(":memory:") as db:
    for label, prefix in [("plain", b""), ("bom", BOM_UTF8)]:
        path = Path(folder) / (label + ".csv")
        path.write_bytes(prefix + DATA)
        for mode, extra in OPTIONS:
            # ignore_errors is intentional here to test for silent row loss.
            sql = ("SELECT * FROM read_csv(?, delim=',', header=false, "
                   "skip=1, ignore_errors=true" + extra + ")")
            try:
                rows = db.execute(sql, [str(path)]).fetchall()
            except duckdb.Error as error:
                print(label, mode, type(error).__name__)
                continue
            status = "match" if rows == EXPECTED else "MISMATCH"
            print(label, mode, status, len(rows), "rows", rows)
