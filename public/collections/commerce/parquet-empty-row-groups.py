"""Fictional controls; writes only to a temporary directory.

Run with Python 3 after installing DuckDB 1.4.3 and PyArrow 21.0.0.
No input files or network access are needed when running this script.
"""

from pathlib import Path
from tempfile import TemporaryDirectory

import duckdb
import pyarrow as pa
import pyarrow.parquet as pq


def main():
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


if __name__ == "__main__":
    main()
