"""Offline Python 3 reference for the four adjacent fictional catalog-three CSVs."""
import argparse
import csv
import sys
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

def compare_export(path, reference):
    """Compare a candidate CSV by exact text keys, never by row position."""
    required = ('sku', 'Image Src', 'title', 'alt')
    seen = set()
    with path.open(encoding='utf-8-sig', newline='') as stream:
        reader = csv.reader(stream, strict=True)
        header = next(reader, [])
        if len(header) != len(set(header)) or not set(required).issubset(header):
            return 'Use unique headers including sku, Image Src, title and alt.'
        indexes = [header.index(name) for name in required]
        for number, row in enumerate(reader, 1):
            if len(row) != len(header):
                return f'Data record {number}: wrong column count.'
            sku, url, title, alt = (row[i] for i in indexes)
            pair = (sku, url)
            if pair in seen:
                return f'Data record {number}: repeated key.'
            if pair not in reference:
                return f'Data record {number}: unexpected key. Check SKU precision and image URL.'
            seen.add(pair)
            for field, value, wanted in zip(('title', 'alt'), (title, alt), reference[pair]):
                if value != wanted:
                    return f'Data record {number}: {field} differs. Check supplier priority.'
    if len(seen) != len(reference):
        return f'Missing {len(reference) - len(seen)} expected key(s).'
    return None


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Check the fictional three-catalog benchmark only.')
    parser.add_argument('--result', type=Path, help='UTF-8 CSV output from this benchmark')
    parser.add_argument('--backup-first', action='store_true', help='rank backup ahead of primary, after store')
    args = parser.parse_args()
    if args.backup_first and args.result is None:
        parser.error('--backup-first requires --result')
    if args.result is not None:
        try:
            problem = compare_export(args.result, swapped if args.backup_first else expected)
        except (OSError, UnicodeError, csv.Error):
            print('Cannot read result. Use a readable UTF-8 CSV with valid quoting.', file=sys.stderr)
            sys.exit(2)
        if problem:
            print('Result mismatch: ' + problem, file=sys.stderr)
            sys.exit(1)
        print('Result matches all four keys and both fields per key.')
