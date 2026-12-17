-- Run in a fresh psql session against a disposable PostgreSQL 17 or 18 database.
-- All five checks should be true. Do not run inside an existing transaction.
BEGIN;
SET LOCAL standard_conforming_strings = on;
CREATE TEMP TABLE kit_copy_slash (
    requested text DEFAULT 'applied',
    quoted_value text,
    doubled text,
    empty_value text,
    null_value text
);
COPY pg_temp.kit_copy_slash FROM STDIN WITH (FORMAT csv, DEFAULT '\D', NULL '\N');
\D,"\D",\\D,,\N
\.
SELECT requested = 'applied' AS used_default,
       quoted_value = '\D' AS kept_literal,
       doubled = '\\D' AS kept_both_slashes,
       empty_value = '' AS empty_string,
       null_value IS NULL AS sql_null
FROM pg_temp.kit_copy_slash;
ROLLBACK;
