import runpy
import unittest
from pathlib import Path

check = runpy.run_path(str(Path(__file__).with_name('check-public-links.py')))['tool_breadcrumb_failures']


class ToolBreadcrumbs(unittest.TestCase):
    def test_visible_and_structured_must_independently_match(self):
        url = 'https://kit.chcbz.net/tools/check/'
        nav = '<nav class="breadcrumbs" aria-label="Breadcrumb"><ol><li aria-current="page">A &amp; B</li></ol></nav>'
        schema = ('<script type="application/ld+json">{"@type":"BreadcrumbList","itemListElement":'
                  '[{"name":"A & B","item":"https://kit.chcbz.net/tools/check/"}]}</script>')
        self.assertEqual(list(check(nav + schema, 'A & B', url)), [])
        for source in (nav + nav + schema, nav + schema * 2, nav.replace('A ', 'Old ') + schema,
                       nav + schema.replace('A ', 'Old '), nav + schema.replace(url, '/'),
                       nav + schema.replace('{"@type"', '{bad'), nav, schema):
            with self.subTest(source=source):
                self.assertTrue(list(check(source, 'A & B', url)))
