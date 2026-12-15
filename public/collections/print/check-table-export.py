"""Check a trusted local DOCX export of Kit's fictional text-proof-table.pdf.
Python 3.10+, standard library only. This is a narrow regression check, not a
general Word validator. It never launches an office suite or uploads a file.
"""
import sys
from xml.etree import ElementTree as ET
from zipfile import BadZipFile, ZipFile

W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
EXPECTED = (('Batch', 'Planned', 'Shipped'), ('A1', '12', '10'), ('B2', '07', '07'))


def check(data):
    root = ET.fromstring(data)
    if root.tag != W + 'document':
        raise ValueError
    body = root.find(W + 'body')
    if body is None:
        raise ValueError
    tables = list(body.iter(W + 'tbl'))
    if len(tables) != 1 or tables[0] not in body:
        return 'Structure: expected one top-level table; found %d table(s).' % len(tables)
    table = tables[0]
    grid = table.find(W + 'tblGrid')
    if grid is not None and len(grid.findall(W + 'gridCol')) != 3:
        return 'Structure: expected three grid columns.'
    rows = table.findall(W + 'tr')
    if len(rows) != 3:
        return 'Structure: expected a header and two data rows.'
    differences = []
    for row_index, row in enumerate(rows):
        cells = row.findall(W + 'tc')
        if len(cells) != 3:
            return 'Structure: expected three cells in row %d.' % (row_index + 1)
        for tag in ('gridBefore', 'gridAfter', 'gridSpan', 'hMerge', 'vMerge'):
            for prop in row.iter(W + tag):
                if tag.endswith('Merge') or prop.get(W + 'val') != ('1' if tag == 'gridSpan' else '0'):
                    return 'Structure: merged or offset cells require manual review.'
        for col, cell in enumerate(cells):
            where = 'ABC'[col] + str(row_index + 1)
            paragraphs = cell.findall(W + 'p')
            if len(paragraphs) != 1 or any(node.tag in UNSUPPORTED for node in cell.iter()):
                return 'Manual review: unsupported cell layout at ' + where + '.'
            text = ''.join(node.text or '' for node in paragraphs[0].iter(W + 't'))
            if text != EXPECTED[row_index][col]:
                differences.append(where)
    if differences:
        return 'Cell text differs at ' + ', '.join(differences) + '.'


UNSUPPORTED = {W + tag for tag in ('tab', 'br', 'cr', 'instrText', 'fldSimple',
                                   'drawing', 'del', 'ins', 'sdt', 'sym', 'vanish')}


def main(args):
    if len(args) != 1:
        print('Usage: python3 check-table-export.py exported.docx')
        return 2
    try:
        with ZipFile(args[0]) as book:
            name = 'word/document.xml'
            if book.namelist().count(name) != 1 or book.getinfo(name).file_size > 2_000_000:
                raise ValueError
            data = book.read(name)
        if b'<!doctype' in data.lower() or b'\x00' in data:
            raise ValueError
        issue = check(data)
    except (BadZipFile, ET.ParseError, ValueError, RuntimeError, OSError, LookupError):
        print('Cannot read the expected small UTF-8 Word document part.')
        return 2
    print(issue or 'Pass: one 3 x 3 table; all nine cell texts match.')
    return int(bool(issue))


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
