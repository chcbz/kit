-- Fictional data. Use psql -X -v ON_ERROR_STOP=1 in a disposable PostgreSQL 18 session.
BEGIN;
CREATE TEMP TABLE pg_temp.kit_quote_all (
  status text DEFAULT 'pending', label text, comment_text text,
  seq integer GENERATED ALWAYS AS IDENTITY
) ON COMMIT DROP;
COPY pg_temp.kit_quote_all (status,label,comment_text)
FROM STDIN WITH (FORMAT csv, DEFAULT '__DEFAULT__');
__DEFAULT__,"__DEFAULT__",
"__DEFAULT__","__DEFAULT__",""
\.
SELECT seq, status, label, comment_text IS NULL AS is_null,
       comment_text IS NOT DISTINCT FROM '' AS is_empty
FROM pg_temp.kit_quote_all ORDER BY seq;
ROLLBACK;
