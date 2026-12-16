-- Fictional data only. Run with psql in a disposable PostgreSQL 18 session.
BEGIN;
-- Table order differs from COPY order. The preview positions still follow COPY.
CREATE TEMP TABLE kit_force_null_demo (quoted_marker text, unquoted_marker text, other_literal text);
COPY kit_force_null_demo (unquoted_marker, quoted_marker, other_literal) FROM STDIN
  WITH (FORMAT csv, NULL 'NA', FORCE_NULL (quoted_marker), FORCE_NOT_NULL (unquoted_marker));
NA,"NA",ordinary
\.
SELECT unquoted_marker, quoted_marker IS NULL AS quoted_is_null, other_literal FROM kit_force_null_demo;
ROLLBACK;
