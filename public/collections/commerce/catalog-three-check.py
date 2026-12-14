"""Offline Python 3 reference for the four adjacent fictional catalog-three CSVs."""
import csv
from itertools import permutations
from pathlib import Path


def read(name):
    path = Path(__file__).with_name('catalog-three-' + name + '.csv')
    with path.open(encoding='utf-8-sig', newline='') as f:
        return list(csv.DictReader(f, strict=True))


def key(row):
    return row['sku'], row['Image Src']


def resolve(rows, priority):
    groups = {}
    for row in rows:
        group = groups.setdefault(key(row), {})
        source = row['source']
        if source not in priority or source in group:
            raise ValueError('Expected at most one row per source and exact key')
        group[source] = row
    return {pair: tuple(next((group[s][field] for s in priority
                              if s in group and group[s][field]), '')
                        for field in ('title', 'alt'))
            for pair, group in groups.items()}


priority = ('store', 'primary', 'backup')
files = [read(s) for s in priority]
expected = {key(r): (r['title'], r['alt']) for r in read('expected')}
if len(expected) != 4 or sum(map(len, files)) != 10:
    raise ValueError('Expected four keys from ten rows')
for order in permutations(files):
    rows = [row for file in order for row in file]
    if resolve(rows, priority) != expected:
        raise ValueError('File order affected the result or a field differs')
    swapped = resolve(rows, ('store', 'backup', 'primary'))
    changes = {(sku, url, field, new) for (sku, url), values in expected.items()
               for field, old, new in zip(('title', 'alt'), values, swapped[sku, url])
               if old != new}
    if changes != {('00105', 'https://example.invalid/front.jpg', 'alt', 'Handle left'),
                   ('00105', 'https://example.invalid/back.jpg', 'title', 'Mug, large')}:
        raise ValueError('Unexpected changes after swapping supplier priority')
print('6 file orders: 10 rows -> 4 exact keys. Swapping supplier priority changes 2 fields.')
