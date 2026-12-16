import runpy
import tempfile
import unittest
from pathlib import Path

guard = runpy.run_path(str(Path(__file__).with_name('check-sitemap-release.py')))
SITE = 'https://kit.chcbz.net'


class SitemapReleaseTest(unittest.TestCase):
    def parse(self, body):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'sitemap.xml'
            path.write_text('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
                            + body + '</urlset>', encoding='utf-8')
            return guard['read_sitemap'](path)

    def row(self, route, stamp=''):
        return f'<url><loc>{SITE}{route}</loc>{stamp}</url>'

    def test_regression_and_removal(self):
        published = self.parse(self.row('/a/', '<lastmod>2026-12-11</lastmod>')
                               + self.row('/b/', '<lastmod>2026-12-09</lastmod>') + self.row('/c/'))
        candidate = self.parse(self.row('/a/', '<lastmod>2026-12-10</lastmod>') + self.row('/b/'))
        self.assertEqual(guard['compare'](published, candidate), [
            f'URL removed: {SITE}/c/',
            f'lastmod regressed: {SITE}/a/ (2026-12-11 -> 2026-12-10)',
            f'lastmod regressed: {SITE}/b/ (2026-12-09 -> missing)',
        ])

    def test_updates_new_urls_and_reviewed_retirement(self):
        published = self.parse(self.row('/a/', '<lastmod>2026-12-10</lastmod>') + self.row('/b/'))
        candidate = self.parse(self.row('/a/', '<lastmod>2026-12-11</lastmod>') + self.row('/new/'))
        self.assertEqual(guard['compare'](published, candidate, [SITE + '/b/']), [])
        self.assertTrue(guard['compare'](published, candidate, [SITE + '/new/']))

    def test_invalid_maps_fail_closed(self):
        row = self.row('/a/')
        for body in ('', row + row, self.row('/a/#sample'), self.row('/a/?via=rss'),
                     self.row('/a/', '<lastmod/>'), self.row('/a/', '<lastmod>2026-02-30</lastmod>'),
                     '<url><loc>https://other.example/</loc></url>'):
            with self.subTest(body=body), self.assertRaises(ValueError):
                self.parse(body)

    def test_explicit_revisions_catch_unchanged_stale_or_missing_dates(self):
        candidate = self.parse(self.row('/a/', '<lastmod>2026-12-11</lastmod>') + self.row('/b/'))
        check = guard['check_revisions']
        self.assertEqual(check(candidate, [('2026-12-11', SITE+'/a/')]), [])
        self.assertEqual(len(check(candidate, [('2026-12-12', SITE+p) for p in ['/a/','/b/','/c/']])), 3)
        with self.assertRaises(ValueError):
            check(candidate, [('20261211', SITE+'/a/')])
