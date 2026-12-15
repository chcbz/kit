# Before a BigQuery JSON load: which record went missing?

15 December 2026 · Hugh Chen, Kit maintainer. Codex helped develop the checker, write this exercise and verify its local examples.

An export job promises three events, each with a unique ID. Its Cloud Storage object ends with a perfectly good JSON object. Is it safe to load?

[BigQuery expects newline-delimited JSON](https://docs.cloud.google.com/bigquery/docs/loading-data-cloud-storage-json), with each JSON object on a separate line. That tells you how to frame a record. It cannot tell you how many records the producer meant to send.

## Three ways to lose event c

Run this Python 3 example locally. It works in memory, makes no network calls and does not need a Google Cloud account. The source manifest here is the list of expected IDs, **not** a count derived from the received file.

```python
import json
from collections import Counter

manifest = Counter(["a", "b", "c"])
a, b, c = [json.dumps({"id": key}) for key in ("a", "b", "c")]
cases = {
    "cut inside c": [a, b, c[:-1]],
    "cut before c": [a, b],
    "b replaces c": [a, b, b],
    "control": [a, b, c],
}

for label, records in cases.items():
    payload = "\n".join(records)  # no trailing newline in any case
    seen, bad = Counter(), []
    for line_no, line in enumerate(payload.split("\n"), start=1):
        try:
            event = json.loads(line)
        except json.JSONDecodeError:
            bad.append(line_no)
            continue
        seen[event["id"]] += 1  # known schema for this fixture only
    print(label, bad, sum(seen.values()), dict(manifest - seen), dict(seen - manifest))
```

The columns after the case name are invalid line numbers, decoded records, missing ID counts and excess ID counts:

```text
cut inside c [3] 2 {'c': 1} {}
cut before c [] 2 {'c': 1} {}
b replaces c [] 3 {'c': 1} {'b': 1}
control [] 3 {} {}
```

The second case has no offending line number. The third is harder: even the count agrees. Comparing sets alone would hide how often a key occurred. Use a stable, non-null key and compare multiplicities when retries can duplicate rows. This example does not detect changed fields under an unchanged key.

## Apply this to a load job

1. Before loading, tie the source count and file list to the same immutable batch. For a wildcard load, an individual shard's count is not a batch total. Never use a partial excerpt to certify the whole batch.
2. For the completed job, check for errors first. In the [BigQuery Job resource](https://docs.cloud.google.com/bigquery/docs/reference/rest/v2/Job), inspect `statistics.load.inputFiles`, `outputRows` and `badRecords`. These counts describe that job, not the producer's intent. A destination table count can include older appends.
3. For a batch loaded into a separate staging table, compare the expected and staged keys before publishing. For example, if both tables contain only this batch, with one non-null string ID per record:

```sql
WITH delta AS (
  SELECT id, 1 AS n FROM `my_project.staging.expected_ids`
  UNION ALL
  SELECT id, -1 AS n FROM `my_project.staging.loaded_events`
)
SELECT id, SUM(n) AS missing_copies
FROM delta
GROUP BY id
HAVING SUM(n) != 0
ORDER BY id;
```

Replace the table names with your own. Positive means missing; negative means extra. The replacement case should yield b = −1 and c = 1. This query reads both ID columns and may incur charges. The Python example was run locally; no BigQuery job was submitted.

For a browser-only check, [try the two-line and three-line examples](https://kit.chcbz.net/tools/bigquery-ndjson-physical-record-review/#manifest-gap). The checker reports framing and count differences, not ID reconciliation. To see the boundary, replace the third record with another copy of the second and enter 3 as the expected count. The count will still match.
