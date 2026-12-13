"""Reproduce the fictional two-source catalog merge. No requests or Actor needed."""
import csv
from pathlib import Path

base = Path(__file__).resolve().parents[1] / 'public/collections/commerce'


def read(name):
    with (base / f'catalog-key-priority-{name}.csv').open(encoding='utf-8', newline='') as f:
        return list(csv.DictReader(f))


def merge(rows, numeric=False):
    groups = {}
    for row in rows:
        sku = str(int(row['sku'])) if numeric else row['sku']
        sources = groups.setdefault((sku, row['Image Src']), {})
        assert row['source'] not in sources or numeric
        sources[row['source']] = row
    result = {}
    for key, sources in groups.items():
        assert set(sources) == {'store', 'supplier'}
        result[key] = tuple(sources['store'][col] or sources['supplier'][col] for col in ('title', 'alt'))
    return result


rows, expected = read('input'), read('expected')
reference = {(r['sku'], r['Image Src']): (r['title'], r['alt']) for r in expected}
assert (len(rows), len(reference), len(expected)) == (12, 6, 6)
assert merge(rows) == merge(reversed(rows)) == reference
assert len(merge(rows, numeric=True)) == 4
assert len({r['sku'] for r in rows}) == 5
print('12 input rows; 6 exact keys in both orders; 5 SKU-only; 4 numeric SKU + image.')
