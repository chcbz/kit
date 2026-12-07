-- DuckDB exercise: a successful decimal cast can change the value.
-- Fictional inline strings only. No files, imports, or database writes.
-- Policy for this exercise: signed point decimals, up to two fractional
-- digits, within DECIMAL(12,2) range. Other source formats need their own policy.
WITH fixture(row_no, amount_text) AS (
    VALUES (1, '12.50'), (2, '-1.234'), (3, 'bad'), (4, '5,25'), (5, '')
), parsed AS (
    SELECT row_no, amount_text,
           TRY_CAST(amount_text AS DECIMAL(12,2)) AS raw_amount,
           -- This wider cast is an exact reference only for these fixture strings.
           TRY_CAST(amount_text AS DECIMAL(18,6)) AS fixture_reference,
           CASE WHEN regexp_full_match(amount_text, '[+-]?[0-9]+([.][0-9]{1,2})?')
                THEN TRY_CAST(amount_text AS DECIMAL(12,2)) END AS strict_amount
    FROM fixture
)
-- To inspect each row, replace this final SELECT with:
-- SELECT * FROM parsed ORDER BY row_no;
SELECT COUNT(*) AS input_rows,
       COUNT(*) - COUNT(raw_amount) AS raw_null_rows,
       COUNT(*) - COUNT(strict_amount) AS strict_rejected_rows,
       COUNT(*) FILTER (WHERE raw_amount <> fixture_reference) AS rounded_rows,
       SUM(raw_amount) AS raw_sum,
       SUM(strict_amount) AS strict_sum
FROM parsed;
