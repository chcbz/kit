"""Run with Python 3 beside the two fictional catalog-key-priority CSV files."""
import csv
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
PHOTO = 'https://example.invalid/front.jpg'
KEY = ('00105', PHOTO)
EXTRA = {'source': 'store', 'sku': KEY[0], 'Image Src': PHOTO,
         'title': 'Travel mug', 'alt': ''}


def read(kind):
    with (HERE / f'catalog-key-priority-{kind}.csv').open(
            encoding='utf-8-sig', newline='') as stream:
        return list(csv.DictReader(stream))


def key(row):
    return row['sku'], row['Image Src']


def merge(rows):
    """First nonempty per field and source. Record ties before picking a value."""
    groups = defaultdict(list)
    for row in rows:
        groups[key(row)].append(row)
    output, conflicts = {}, set()
    for pair, group in groups.items():
        values = []
        for field in ('title', 'alt'):
            for source in ('store', 'supplier'):
                choices = [r[field] for r in group if r['source'] == source and r[field]]
                if choices:
                    if len(set(choices)) > 1:
                        conflicts.add((pair, field))
                    values.append(choices[0])
                    break
            else:
                values.append('')
        output[pair] = tuple(values)
    return output, conflicts


def check():
    rows, expected = read('input'), read('expected')
    target = {key(r): (r['title'], r['alt']) for r in expected}
    if len(rows) != 12 or len(target) != 6 or len(expected) != 6:
        raise ValueError('Use the original 12 input rows and six expected rows.')
    for label, records in [('original', rows), ('with extra store row', rows + [EXTRA])]:
        forward, ties = merge(records)
        reverse, other = merge(reversed(records))
        changes = {(pair, name) for pair in target for i, name in enumerate(('title', 'alt'))
                   if forward[pair][i] != reverse[pair][i]}
        wanted = set() if label == 'original' else {(KEY, 'title')}
        if not (forward == target and forward.keys() == reverse.keys()
                and ties == other == changes == wanted):
            raise ValueError('Unexpected key set, field value or tie.')
        print(label, '| keys:', len(forward), '| changed fields:', len(changes))
        print('00105 front, title and alt:', forward[KEY], 'vs', reverse[KEY])


if __name__ == '__main__':
    check()
