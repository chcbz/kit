"""Run locally against built fixtures with openpyxl==3.1.5. Never upload a workbook."""
from pathlib import Path
from zipfile import ZipFile
from openpyxl import load_workbook, __version__

assert __version__ == '3.1.5', 'These observations are version-specific'
base = Path(__file__).resolve().parents[1] / 'public/tools/xlsx-sheet-dimension-bounds-review'
sheet = 'xl/worksheets/sheet1.xml'
a, c = (f'<c r="{cell}"><v>{n}</v></c>'.encode() for cell, n in [('A1',11),('C1',13)])
all_values = [11, 13, 32]
for name in ('full', 'short', 'reverse'):
    path = base / f'fictional-{name}.xlsx'
    with ZipFile(path) as archive:
        parts = {key: archive.read(key) for key in archive.namelist()}
    if name == 'full':
        original = parts
        assert a+c in original[sheet] and b'A1:C3' in original[sheet]
    else:
        old, new = (b'A1:C3', b'A1:A1') if name == 'short' else (a+c, c+a)
        assert parts == {**original, sheet: original[sheet].replace(old, new)}
    book = load_workbook(path, read_only=True)
    try:
        ws = book.active
        def values():
            return [v for row in ws.values for v in row if v is not None]
        ref, before = ws.calculate_dimension(), values()
        ws.reset_dimensions()
        after = values()
        assert before == ([11] if name == 'short' else all_values)
        assert after == ([11, 32] if name == 'reverse' else all_values)
        print(name, ref, before, after)
    finally:
        book.close()
