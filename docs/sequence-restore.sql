-- PostgreSQL identity restore regression: options and state are different.
-- Run in a fresh, disposable database session with permission to create temp
-- tables. No extensions needed. The sequence calls below affect only the new
-- temporary tables; rollback alone does NOT undo changes to existing sequences.
-- Expected: three rows, all matches_expected = true. Tested with PGlite PG 17.5.
-- For manual next-value arithmetic (not a database connection or a backup):
-- https://kit.chcbz.net/tools/postgres-sequence-setval-next-preview/

BEGIN;

CREATE TEMP TABLE kit_source (
    id integer GENERATED ALWAYS AS IDENTITY
        (START WITH 1000 INCREMENT BY 10 CACHE 1) PRIMARY KEY
);
CREATE TEMP TABLE kit_copy (
    id integer GENERATED ALWAYS AS IDENTITY
        (START WITH 1000 INCREMENT BY 10 CACHE 1) PRIMARY KEY
);
CREATE TEMP TABLE kit_results (
    trial integer, called boolean, catalog_last bigint,
    source_next integer, view_only_insert text, pair_next integer
);

DO $test$
DECLARE
    src regclass := pg_get_serial_sequence('pg_temp.kit_source', 'id')::regclass;
    dst regclass := pg_get_serial_sequence('pg_temp.kit_copy', 'id')::regclass;
    saved_value bigint;
    saved_called boolean;
    via_view bigint;
    actual integer;
    attempt text;
    restored integer;
BEGIN
    FOR i IN 1..3 LOOP
        TRUNCATE pg_temp.kit_source, pg_temp.kit_copy RESTART IDENTITY;
        -- Trial 1 is untouched. Trials 2 and 3 differ only in is_called.
        IF i > 1 THEN
            INSERT INTO pg_temp.kit_source DEFAULT VALUES;
            PERFORM setval(src, 1070, i = 3);
        END IF;
        SELECT last_value, is_called INTO STRICT saved_value, saved_called
            FROM pg_temp.kit_source_id_seq;
        SELECT last_value INTO STRICT via_view
            FROM pg_catalog.pg_sequences
            WHERE schemaname = (SELECT nspname FROM pg_namespace WHERE oid = pg_my_temp_schema())
              AND sequencename = 'kit_source_id_seq';

        INSERT INTO pg_temp.kit_copy OVERRIDING SYSTEM VALUE
            SELECT id FROM pg_temp.kit_source;
        INSERT INTO pg_temp.kit_source DEFAULT VALUES RETURNING id INTO actual;

        -- Model a restore that skips NULL and otherwise assumes is_called=true.
        IF via_view IS NOT NULL THEN
            PERFORM setval(dst, via_view, true);
        END IF;
        BEGIN
            INSERT INTO pg_temp.kit_copy DEFAULT VALUES RETURNING id::text INTO attempt;
        EXCEPTION WHEN unique_violation THEN
            attempt := SQLSTATE;
        END;

        -- Independent next-value comparison, not a second insert.
        PERFORM setval(dst, saved_value, saved_called);
        restored := nextval(dst);
        INSERT INTO pg_temp.kit_results VALUES
            (i, saved_called, via_view, actual, attempt, restored);
    END LOOP;
END
$test$;

SELECT r.*, (r.called, r.catalog_last, r.source_next, r.view_only_insert, r.pair_next)
    IS NOT DISTINCT FROM (e.called, e.catalog_last, e.source_next, e.view_only_insert, e.pair_next)
    AS matches_expected
FROM pg_temp.kit_results AS r
JOIN (VALUES
    (1, false, NULL::bigint, 1000, '1000', 1000),
    (2, false, NULL::bigint, 1070, '23505', 1070),
    (3, true,  1070::bigint, 1080, '1080', 1080)
) AS e(trial, called, catalog_last, source_next, view_only_insert, pair_next)
USING (trial)
ORDER BY trial;

ROLLBACK;
