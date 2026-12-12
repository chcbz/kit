-- Run locally with DuckDB. Edit this path before running.
-- Pass one file, not a wildcard or a list of files. No data rows are read.
SET VARIABLE parquet_path = 'export.parquet';

SELECT num_rows, num_row_groups
FROM parquet_file_metadata(getvariable('parquet_path'));

-- Metadata reports column chunks. Keep distinct group/count pairs.
-- If one group ID still shows multiple counts, stop and review the footer.
SELECT DISTINCT row_group_id, row_group_num_rows
FROM parquet_metadata(getvariable('parquet_path'))
ORDER BY row_group_id;
