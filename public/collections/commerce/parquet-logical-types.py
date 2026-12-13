"""Reproduce the Kit Parquet logical-type examples with PyArrow 21.0.0."""
from decimal import Decimal
from io import BytesIO
import json

import pyarrow as pa
import pyarrow.parquet as pq


def main():
    sample = pa.table({
        "p18": pa.array([Decimal("1.00")], pa.decimal128(18, 2)),
        "p19": pa.array([Decimal("1.00")], pa.decimal128(19, 2)),
        "instant": pa.array([-1], pa.timestamp("ns", tz="UTC")),
    })
    stream = BytesIO()
    pq.write_table(sample, stream, version="2.6", store_decimal_as_integer=False)
    reader = pq.ParquetFile(stream)
    for index, width in enumerate([8, 9]):
        column = reader.schema.column(index)
        assert column.physical_type == "FIXED_LEN_BYTE_ARRAY"
        assert (column.precision, column.scale, column.length) == (18 + index, 2, width)
        print(f"DECIMAL({column.precision},2): {width} bytes")
    column = reader.schema.column(2)
    logical = json.loads(column.logical_type.to_json())
    assert column.physical_type == "INT64" and logical["isAdjustedToUTC"] is True
    assert logical["timeUnit"] == "nanoseconds"
    value = reader.read().column("instant").cast(pa.int64()).to_pylist()
    assert value == [-1]
    print("UTC nanoseconds:", value[0])


if __name__ == "__main__":
    main()
