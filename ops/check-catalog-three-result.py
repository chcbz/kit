"""Exercise both fictional priorities and fail-closed export comparison."""
import csv
from pathlib import Path
import subprocess
import sys
import tempfile

base = Path(__file__).resolve().parents[1] / 'public/collections/commerce'
cmd = [sys.executable, str(base / 'catalog-three-check.py')]
with (base / 'catalog-three-expected.csv').open(encoding='utf8', newline='') as f:
    header, *rows = list(csv.reader(f))

with tempfile.TemporaryDirectory() as d:
    result = Path(d) / 'PRIVATE.csv'

    def check(data, status, note, *flags):
        if isinstance(data, bytes):
            result.write_bytes(data)
        else:
            with result.open('w', encoding='utf-8-sig', newline='') as f:
                csv.writer(f).writerows(data)
        r = subprocess.run([*cmd, '--result', result, *flags], capture_output=True, text=True)
        out = r.stdout + r.stderr
        assert r.returncode == status and note in out and 'PRIVATE' not in out, out

    check([header, *rows], 0, 'matches all four')
    check([['extra', *header[::-1]], *[['PRIVATE', *r[::-1]] for r in rows[::-1]]], 0, 'matches all four')
    check([header, *rows, rows[0]], 1, 'repeated key')
    check([header, *rows[1:]], 1, 'Missing 1')
    check([header, ['9007199254740992', *rows[3][1:]]], 1, 'unexpected key')
    check([header, ['105', *rows[0][1:]], *rows[1:]], 1, 'differs')
    check([header, rows[0][:-1]], 1, 'wrong column count')
    check([header + ['alt']], 1, 'unique headers')
    check([header, *rows[:-1], rows[-1][:-1]+['PRIVATE']], 1, 'alt differs')
    check(b'\xffPRIVATE', 2, 'Cannot read')
    check(b'"PRIVATE', 2, 'Cannot read')
    check([header, *rows], 1, 'alt differs', '--backup-first')
    rows[0][3] = 'Handle left'
    rows[1][2] = 'Mug, large'
    check([header, *rows], 0, 'matches all four', '--backup-first')
    check([header, *rows], 1, 'alt differs')
print('14 export checks passed.')
