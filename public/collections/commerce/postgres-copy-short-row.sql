-- Use a disposable PostgreSQL 16+ database: psql -X -v ON_ERROR_STOP=1 -f postgres-copy-short-row.sql
BEGIN;
CREATE TEMP TABLE pg_temp.kit_short (sku text, state text DEFAULT 'draft') ON COMMIT DROP;
COPY pg_temp.kit_short (sku) FROM STDIN WITH (FORMAT csv);
A
\.
COPY pg_temp.kit_short (sku, state) FROM STDIN WITH (FORMAT csv, DEFAULT '__DEFAULT__');
B,
C,""
D,__DEFAULT__
E,"__DEFAULT__"
\.
SELECT sku, quote_nullable(state) AS stored, length(state) AS chars
FROM pg_temp.kit_short ORDER BY sku;
-- A 'draft' 5 | B NULL (null length) | C '' 0 | D 'draft' 5 | E '__DEFAULT__' 11
ROLLBACK;
-- Negative control in a NEW disposable session: remove the comma after B.
-- Expect "missing data for column ...", not 'draft'. Roll back if still connected.
