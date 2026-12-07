-- Fictional PostgreSQL 18 example. Run only in a disposable database session
-- using psql -X -v ON_ERROR_STOP=1 -f postgres-copy-default-fixture.sql.
-- Nothing from your real database or CSV belongs in this file.
BEGIN;
CREATE TEMP TABLE pg_temp.kit_copy_default_demo (
  request_default text DEFAULT 'configured',
  quoted_marker text,
  empty_field text DEFAULT 'not used',
  no_default text
) ON COMMIT DROP;

COPY pg_temp.kit_copy_default_demo (request_default, quoted_marker, empty_field, no_default)
FROM STDIN WITH (FORMAT csv, DEFAULT '__DEFAULT__');
__DEFAULT__,"__DEFAULT__",,ordinary
\.

SELECT request_default, quoted_marker, empty_field IS NULL AS empty_is_null, no_default
FROM pg_temp.kit_copy_default_demo;
-- Expected: configured | __DEFAULT__ | true | ordinary
ROLLBACK;

-- To reproduce the blocked case in a new disposable session, replace only
-- the final field "ordinary" on the CSV line with an unquoted __DEFAULT__.
-- Expected error: unexpected default marker in COPY data (column no_default).
