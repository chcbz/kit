from pathlib import Path
from runpy import run_path
from tempfile import TemporaryDirectory
import unittest

check = run_path(str(Path(__file__).with_name('check-sitemap-robots.py')))['check']


class SitemapRobotsTests(unittest.TestCase):
    def policy(self, rules, extra='https://kit.chcbz.net/private/last'):
        with TemporaryDirectory() as folder:
            sitemap, robots = (Path(folder)/p for p in ('sitemap.xml','robots.txt'))
            urls = [f'https://kit.chcbz.net/tools/{i}/' for i in range(50)] + [extra]
            sitemap.write_text('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
                               + ''.join(f'<url><loc>{url}</loc></url>' for url in urls) + '</urlset>')
            robots.write_text('User-agent: *\n' + rules)
            return check(sitemap, robots)

    def test_global_row_and_rule_line(self):
        with self.assertRaisesRegex(ValueError, r'^sitemap URL 51: blocked by robots.txt line 2$'):
            self.policy('Disallow: /private/')

    def test_specific_allow_and_wrong_origin(self):
        self.assertEqual(self.policy('Disallow: /private/\nAllow: /private/last$'), 51)
        with self.assertRaisesRegex(ValueError, r'^sitemap URL 51: different_origin$'):
            self.policy('Disallow: /api/', 'https://other.example/')

    def test_googlebot_group_overrides_wildcard(self):
        self.assertEqual(self.policy('Disallow: /\nUser-agent: Googlebot\nAllow: /'), 51)
