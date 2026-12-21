"""Rebuild the offline practice ZIP with fixed timestamps and explicit members."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
samples = 'public/collections/print/'
paths = ['LICENSE', 'docs/ifc-inventory.md', 'ops/ifc-inventory.cjs',
         'tools/bulk/free-csv-delivery-handoff.js', 'tools/bulk/ifc-inventory-cli.test.cjs']
paths += [samples + 'ifc-id-' + name + '.csv' for name in (
    'before', 'after', 'findings', 'inventory-template', 'review-template', 'review-example')]
if __name__ == '__main__':
    with ZipFile(root / samples / 'ifc-inventory-lab.zip', 'w') as archive:
        for path in paths + ['tools/ifc-lab/index.html','tools/ifc-lab/compare.js']:
            entry = ZipInfo(path.removeprefix("tools/ifc-lab/"))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, (root / path).read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=9)
