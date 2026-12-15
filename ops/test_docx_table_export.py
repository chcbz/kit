import contextlib
import io
from pathlib import Path
import runpy
import unittest
from zipfile import ZipFile

DIR = Path(__file__).resolve().parents[1] / 'public/collections/print'
checker = runpy.run_path(str(DIR / 'check-table-export.py'))


class WordTable(unittest.TestCase):
    def test_controls(self):
        for name, code, expected in [('intact', 0, 'all nine'), ('flattened', 1, '0 table'),
                                     ('unpadded', 1, 'B3, C3'), ('absent', 2, 'Cannot read')]:
            with self.subTest(name=name), contextlib.redirect_stdout(io.StringIO()) as out:
                result = checker['main']([DIR / f'docx-table-readback-{name}.docx'])
                self.assertEqual(result, code)
                self.assertIn(expected, out.getvalue())

    def test_split_runs_and_wrong_cell(self):
        with ZipFile(DIR / 'docx-table-readback-intact.docx') as f:
            data = f.read('word/document.xml')
        split = data.replace(b'>07<', b'>0</w:t></w:r><w:r><w:t>7<')
        self.assertNotEqual(data, split)
        self.assertIsNone(checker['check'](split))
        bad = checker['check'](data.replace(b'>07<', b'>private<', 1))
        self.assertEqual(bad, 'Cell text differs at B3.')

    def test_merge(self):
        with ZipFile(DIR / 'docx-table-readback-intact.docx') as f:
            data = f.read('word/document.xml')
        merged = data.replace(b'<w:tcPr>', b'<w:tcPr><w:vMerge/>', 1)
        self.assertIn('merged', checker['check'](merged))
