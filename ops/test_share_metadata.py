from pathlib import Path
from tempfile import TemporaryDirectory
from runpy import run_path
import unittest

Page = run_path(str(Path(__file__).with_name('check-public-links.py')))['Page']


class PreviewTest(unittest.TestCase):
    def test_preview_requires_a_unique_local_card_in_the_head(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp).resolve()
            (root / 'card.png').write_bytes(b'image')
            url = 'https://kit.chcbz.net/guide'
            fields = {'title': 'Example', 'url': url, 'description': 'A useful sample',
                      'type': 'article', 'image': 'https://kit.chcbz.net/card.png', 'image:alt': 'Example preview'}
            tags = ''.join(f'<meta property="og:{key}" content="{value}">' for key, value in fields.items())
            twitter = '<meta name="twitter:card" content="summary_large_image">'
            head = tags + twitter
            self.assertEqual(list(Page(head).preview_failures(root, url)), [])
            for broken in (tags, head + twitter, tags + '<body>' + twitter, head.replace(url, url + '-other'),
                           head.replace('card.png', 'gone.png'), head.replace('card.png', 'card.png?private'),
                           head.replace('.net/card', '.net.example/card'), head.replace('Example preview', ' ')):
                with self.subTest(markup=broken):
                    self.assertTrue(list(Page(broken).preview_failures(root, url)))
