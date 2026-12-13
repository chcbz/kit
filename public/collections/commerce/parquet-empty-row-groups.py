"""Fictional controls; uses a temporary directory unless --zip is requested.

Run with Python 3 after installing DuckDB 1.4.3 and PyArrow 21.0.0.
No input files or network access are needed when running this script.
"""

import argparse
from pathlib import Path
from zipfile import ZipFile, ZipInfo
from tempfile import TemporaryDirectory

import duckdb
import pyarrow as pa
import pyarrow.parquet as pq


README = """Parquet footer lab: how many groups are in an empty file?

Both fictional files have one INT32 field and no data rows. Other footer
details, including schema annotations, can differ between writers.
Inspect each file separately, not as partitions of a single dataset.
In DuckDB 1.4.3 run the following, then replace zero-groups.parquet
with one-empty-group.parquet and repeat:

SELECT num_rows, num_row_groups FROM parquet_file_metadata('zero-groups.parquet');
SELECT COUNT(*) FROM read_parquet('zero-groups.parquet');

Expected (rows, groups): DuckDB writer (0, 0); PyArrow 21.0.0 writer (0, 1).
Both counts from read_parquet are 0. The footer distinguishes the layouts.
Do not infer which writer created a file from its group count: versions
and writer settings can change this result. Do not infer missing metadata
from an empty result set alone.

To reproduce with Python 3.11, install duckdb==1.4.3 and pyarrow==21.0.0
and run python parquet-empty-row-groups.py. No input files are needed.
https://kit.chcbz.net/tools/parquet-row-group-count-tieout/#empty-row-groups
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--zip", type=Path, help="Save both controls to a new ZIP file")
    args = parser.parse_args()
    if args.zip and (duckdb.__version__, pa.__version__) != ("1.4.3", "21.0.0"):
        parser.error("The lab archive requires DuckDB 1.4.3 and PyArrow 21.0.0.")
    with TemporaryDirectory(prefix="kit-parquet-example-") as folder:
        base = Path(folder)
        with duckdb.connect(":memory:") as database:
            zero = base / "zero-groups.parquet"
            database.execute(
                "COPY (SELECT 42::INTEGER AS fictional_id WHERE FALSE) TO ? (FORMAT parquet)",
                [str(zero)],
            )
            one = base / "one-empty-group.parquet"
            pq.write_table(pa.table({"fictional_id": pa.array([], type=pa.int32())}), one)

            for file, wanted in ((zero, 0), (one, 1)):
                meta = pq.ParquetFile(file).metadata
                sizes = [meta.row_group(i).num_rows for i in range(meta.num_row_groups)]
                observed = database.execute(
                    "SELECT num_rows, num_row_groups FROM parquet_file_metadata(?)",
                    [str(file)],
                ).fetchone()
                assert observed == (meta.num_rows, meta.num_row_groups) == (0, wanted)
                assert sizes == [0] * wanted
                assert pq.read_table(file).num_rows == 0
                assert database.execute(
                    "SELECT count(*) FROM read_parquet(?)", [str(file)]
                ).fetchone() == (0,)
                print(f"{file.name}: num_rows=0; row_groups={wanted}; enter {'0' if wanted else '[]'}")

        if args.zip:
            with ZipFile(args.zip, "x") as archive:
                for name, data in (("README.txt", README.encode()),
                                   ("parquet-empty-row-groups.py", Path(__file__).read_bytes()),
                                   (zero.name, zero.read_bytes()), (one.name, one.read_bytes())):
                    info = ZipInfo(name)
                    info.create_system = 3
                    info.external_attr = 0o100644 << 16
                    archive.writestr(info, data)


if __name__ == "__main__":
    main()
