-- Run in a fresh psql session in a disposable database. No persistent writes.
BEGIN;
CREATE TEMP TABLE csv_plain (code text, nullable_col text, blank_col text, memo text);
CREATE TEMP TABLE csv_both (LIKE csv_plain);
CREATE TEMP TABLE csv_second (LIKE csv_plain);
COPY csv_plain FROM STDIN WITH (FORMAT csv);
XY,,"",note
"XY","","","note"
\.
COPY csv_both FROM STDIN WITH (FORMAT csv, FORCE_NULL (nullable_col, blank_col));
XY,,"",note
"XY","","","note"
\.
COPY csv_second FROM STDIN WITH (FORMAT csv, FORCE_NULL (nullable_col));
XY,,"",note
"XY","","","note"
\.
-- The two records represent the original and the saved version, not two invoices.
SELECT policy, count(*) AS records,
       count(*) FILTER (WHERE nullable_col IS NULL) AS null_in_col2,
       count(*) FILTER (WHERE blank_col = '') AS empty_text_in_col3
FROM (
  SELECT '1. defaults' AS policy, * FROM csv_plain
  UNION ALL SELECT '2. both', * FROM csv_both
  UNION ALL SELECT '3. second only', * FROM csv_second
) AS versions
GROUP BY policy ORDER BY policy;
ROLLBACK;
