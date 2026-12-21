# PostgreSQL COPY CSV: why did a blank skip the column default?

A value missing from the **column list** and an empty field in the **record** are different. In PostgreSQL 18, an omitted column gets its default. An included column with an unquoted empty CSV field normally gets SQL NULL, even if the column has a default.

## Three fields, three outcomes

[Open the DEFAULT checker](https://kit.chcbz.net/tools/postgres-copy-csv-default-marker-review/#input-heading). Use the record below, DEFAULT marker `__DEFAULT__`, a blank NULL marker, and column defaults `yes,no,yes,no`. The third column has a default so you can see that it is **not** used.

```csv
__DEFAULT__,"__DEFAULT__",,ordinary
```

| COPY position | What the [temporary table](../public/collections/commerce/postgres-copy-default-fixture.sql) receives |
| --- | --- |
| 1 | The column default, `configured` |
| 2 | The literal text `__DEFAULT__` because it was quoted |
| 3 | SQL NULL, not the default `not used` |
| 4 | The text `ordinary` |

Change only the final field to unquoted `__DEFAULT__`. Position 4 now requests a default its target does not have. This explains **unexpected default marker in COPY data**. Quoting it stores text instead; that is only a fix if the marker itself is the intended value.

## Does doubling a backslash escape a CSV default marker?

No. In this example the CSV quote and escape characters are both `"`. The backslash has no special escaping role in the CSV field. With `DEFAULT '\D'` and `NULL '\N'`, compare this one row:

```csv
\D,"\D",\\D,,\N
```

| Field | Stored value | Why |
| --- | --- | --- |
| `\D` | `applied` | The unquoted marker requests the first column's default. |
| `"\D"` | `\D` | CSV quotes keep the marker as text. |
| `\\D` | `\\D` | Both backslashes remain, so this is not the marker. |
| Unquoted blank | Empty string | The NULL marker is now `\N`, not a blank. |
| `\N` | SQL NULL | The unquoted NULL marker matches. |

[Open the two examples](https://kit.chcbz.net/tools/postgres-copy-csv-default-marker-review/#copy-default-reproduce) and choose **Check the five fields**. Then try the other button. Removing only the quotes in column 2 requests a default on `quoted_value`, which has none. If you meant to store a single backslash followed by D, quote the marker rather than doubling the slash.

To check the stored values, run [copy-backslash.sql](copy-backslash.sql) from the repository root in a fresh session against a disposable database:

```sh
psql -X -v ON_ERROR_STOP=1 -f docs/copy-backslash.sql
```

Expect five `t` values and a rollback. The script sets `standard_conforming_strings` locally for the SQL literals; that setting does not rewrite the CSV row. We verified the five comparisons and the missing-default error with PostgreSQL 17.5 and 18.3 in PGlite using its file adapter, not the inline psql client.

## Can quoting all CSV fields silently replace a column default?

Yes. [Compare both records in Kit](https://kit.chcbz.net/tools/postgres-copy-csv-default-marker-review/#copy-quote-all). With text columns and the default CSV NULL marker, both records in [the SQL fixture](copy-quote-all.sql) import without error. Only the quoting changed.

| Record | Status | Label | Comment |
| --- | --- | --- | --- |
| Original | pending | `__DEFAULT__` (literal) | SQL NULL |
| Rewritten | `__DEFAULT__` (literal) | `__DEFAULT__` (literal) | Empty string |

Reproduce the rewrite with Python's standard library:

~~~python
import csv
import io

source = '__DEFAULT__,"__DEFAULT__",'
row = next(csv.reader([source]))
out = io.StringIO(newline="")
csv.writer(out, quoting=csv.QUOTE_ALL).writerow(row)
print(out.getvalue().rstrip("\r\n"))  # "__DEFAULT__","__DEFAULT__",""
~~~

The two marker strings are identical after reading. The reader did not retain the original quoting. Minimal quoting is not a general fix either: removing the second marker's quotes requests a default the second column does not have. Preserve the original record or rebuild it from the intended column semantics.

Run this in a disposable PostgreSQL 18 session from the repository root:

~~~sh
psql -X -v ON_ERROR_STOP=1 -f docs/copy-quote-all.sql
~~~

Expect the last two columns to read t, f and then f, t. The table rolls back. The browser compares marker classifications, not default expressions or ordinary text edits. See [PostgreSQL COPY CSV](https://www.postgresql.org/docs/18/sql-copy.html#SQL-COPY-CSV-FORMAT).

## Why did quoted NA become NULL?

Use the [NULL checker](https://kit.chcbz.net/tools/postgres-copy-csv-null-review/#input-heading) for this separate import. Set the NULL marker to `NA` and paste `NA,"NA",ordinary`. The [FORCE fixture](../public/collections/commerce/postgres-copy-force-null-fixture.sql) declares the quoted column first but puts it **second** in the COPY list. PostgreSQL takes column names; the checker takes positions in that list.

| FORCE_NULL | FORCE_NOT_NULL | Position 1 | Position 2 |
| --- | --- | --- | --- |
| blank | blank | SQL NULL | text NA |
| 2 | 1 | text NA | SQL NULL |
| 1 | 2 | SQL NULL | text NA |

The last row looks like the first. This one input cannot distinguish swapped options from no options. To tell them apart, reverse the quotes: use `"NA",NA,ordinary`. With no options the first field is text; with FORCE_NULL on position 1 it becomes SQL NULL.

## Why can zero CSV changes still lose an empty string?

[Run all three spreadsheet comparisons](https://kit.chcbz.net/tools/postgres-copy-csv-null-review/#spreadsheet-save) one at a time. The original row has an unquoted blank in column 2 and a quoted empty string in column 3. The saved row quotes both. If the column contract requires NULL in the second column and empty text in the third, compare these results across the two records:

| COPY policy | Rows with NULL in column 2 | Rows with empty text in column 3 |
| --- | ---: | ---: |
| CSV defaults | 1 | 2 |
| FORCE_NULL on both columns | 2 | 0 |
| FORCE_NULL on column 2 only | 2 | 2 |

Both forced policies report zero classification changes between versions. Only the last policy preserves the intended values here. If column 2 sometimes needs a real empty string, keep the original export instead of forcing that whole column.

[Download the three-policy SQL comparison](copy-save.sql) and run it from the repository root with `psql -X -v ON_ERROR_STOP=1 -d disposable_db -f docs/copy-save.sql`. It uses temporary tables and rolls back. The example models a particular quoting change, not every spreadsheet export.

## Verify without production data

From the repository root, run the checker cases in Node.js 22. This reads the actual example rows and does not start PostgreSQL.

```sh
node --test tools/bulk/copy-fixtures.test.cjs
```

For an independent check, point psql at a **disposable PostgreSQL 18 database** and run the unmodified scripts. Each creates a temporary table and rolls back.

```sh
psql -X -v ON_ERROR_STOP=1 -f public/collections/commerce/postgres-copy-default-fixture.sql
psql -X -v ON_ERROR_STOP=1 -f public/collections/commerce/postgres-copy-force-null-fixture.sql
```

Look for `configured | __DEFAULT__ | t | ordinary` and `NA | t | ordinary`. Each `t` comes from an explicit `IS NULL` test. An empty-looking cell alone doesn't distinguish NULL from an empty string.

These checks preview one standard CSV record, not type conversions, constraint checks or the result of a default expression. See [PostgreSQL 18 COPY](https://www.postgresql.org/docs/18/sql-copy.html) for other formats and options.
